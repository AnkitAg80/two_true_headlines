import { fileURLToPath } from "node:url";
import { openDatabase, type Db } from "./db.js";
import { loadContentFromDisk, type LoadedContent } from "./content.js";
import { engine as defaultEngine } from "./engine.js";
import { silentLogger, type Logger } from "./util.js";
import type { DemoRunBucket, EngineApi } from "./types.js";

export interface RateLimitConfig {
  windowMs: number;
  max: number;
}

export interface ServerConfig {
  /** SQLite path (`:memory:` for tests); a connection may be injected instead. */
  dbPath?: string;
  db?: Db;
  /** Pre-loaded content pack (tests). Otherwise loaded from `contentDir`. */
  content?: LoadedContent;
  contentDir?: string;
  adminToken?: string;
  /** Allow public anonymous study enrollment (issues a random resume code once). */
  studyOpen?: boolean;
  /** SHA-256 hex hashes of pre-issued invitation codes (hash-only allowlist). */
  inviteHashes?: Iterable<string>;
  now?: () => number;
  /** Deterministic RNG for permutation tests (assignment, order, option display). */
  rng?: () => number;
  cookieSecure?: boolean;
  logger?: Logger;
  bodyLimitBytes?: number;
  demoRunTtlMs?: number;
  rateLimit?: RateLimitConfig | false;
  sessionCreateRateLimit?: RateLimitConfig | false;
  sessionCookieName?: string;
  gameCookieName?: string;
  demoCookieName?: string;
  engine?: EngineApi;
}

/** In-memory state for anonymous demo/judge_demo runs (never persisted; lost on restart). */
export interface DemoStore {
  demo_sessions: Map<string, "demo" | "judge_demo">;
  runs: Map<string, DemoRunBucket>;
  receipts: Map<string, { digest: string; receipt_json: string }>;
  run_requests: Map<string, { digest: string; response_json: string }>;
}

export interface AppContext {
  db: Db;
  content: LoadedContent;
  engine: EngineApi;
  config: Required<
    Pick<
      ServerConfig,
      | "cookieSecure"
      | "bodyLimitBytes"
      | "demoRunTtlMs"
      | "sessionCookieName"
      | "gameCookieName"
      | "demoCookieName"
      | "rateLimit"
      | "sessionCreateRateLimit"
    >
  > & {
    adminToken: string | undefined;
    studyOpen: boolean;
    logger: Logger;
  };
  inviteHashes: ReadonlySet<string>;
  now: () => number;
  rng: () => number;
  demo: DemoStore;
}

function defaultContentDir(): string {
  return fileURLToPath(new URL("../../content", import.meta.url));
}

function parseEnvBool(value: string | undefined): boolean {
  if (!value) return false;
  return /^(1|true|yes|on)$/i.test(value.trim());
}

export function createContext(config: ServerConfig = {}): AppContext {
  let db: Db;
  if (config.db) {
    db = config.db;
  } else {
    db = openDatabase(config.dbPath ?? process.env.DB_PATH ?? process.env.TTH_DB_PATH ?? ":memory:");
  }

  const content = config.content ?? loadContentFromDisk(config.contentDir ?? defaultContentDir());
  const inviteHashes = new Set<string>();
  if (config.inviteHashes) {
    for (const h of config.inviteHashes) inviteHashes.add(h);
  } else if (process.env.TTH_INVITE_HASHES) {
    for (const h of process.env.TTH_INVITE_HASHES.split(",")) {
      const trimmed = h.trim();
      if (trimmed) inviteHashes.add(trimmed);
    }
  }
  const adminToken = config.adminToken ?? process.env.ADMIN_TOKEN ?? process.env.TTH_ADMIN_TOKEN;
  const studyOpen = config.studyOpen ?? parseEnvBool(process.env.STUDY_OPEN);

  return {
    db,
    content,
    engine: config.engine ?? defaultEngine,
    config: {
      cookieSecure: config.cookieSecure ?? false,
      bodyLimitBytes: config.bodyLimitBytes ?? 32 * 1024,
      demoRunTtlMs: config.demoRunTtlMs ?? 2 * 60 * 60 * 1000,
      sessionCookieName: config.sessionCookieName ?? "tth_session",
      gameCookieName: config.gameCookieName ?? "tth_game",
      demoCookieName: config.demoCookieName ?? "tth_demo",
      rateLimit: config.rateLimit ?? { windowMs: 60_000, max: 600 },
      sessionCreateRateLimit: config.sessionCreateRateLimit ?? { windowMs: 60_000, max: 60 },
      adminToken: adminToken && adminToken.length > 0 ? adminToken : undefined,
      studyOpen,
      logger: config.logger ?? silentLogger,
    },
    inviteHashes,
    now: config.now ?? (() => Date.now()),
    rng: config.rng ?? Math.random,
    demo: {
      demo_sessions: new Map<string, "demo" | "judge_demo">(),
      runs: new Map<string, DemoRunBucket>(),
      receipts: new Map<string, { digest: string; receipt_json: string }>(),
      run_requests: new Map<string, { digest: string; response_json: string }>(),
    },
  };
}
