// Backend PASS 2 (kiro): in-process real server harness for sim/src/run.ts (SIM_HARNESS).
import { createApp } from "../../server/src/app.js";
import { sha256Hex } from "../../server/src/util.js";
import { createServer } from "node:http";
import type { Simulation } from "../src/run.js";

/** sim/src/client.ts predates the final wire shape. This proxy only reshapes GET /api/cases/:id and events state; no server logic. */
function reshape(path: string, j: any): any {
  if (j && j.commit?.headlineOptions && path.startsWith("/api/cases/")) {
    const lab = (o: { token: string; label: string }) => ({ token: o.token, text: o.label });
    return {
      public: j, state: { cells: j.table }, last_seq: j.last_seq,
      options: { headline: j.commit.headlineOptions.map(lab), limitation: j.commit.evidenceOptions.map(lab) },
      ...(j.controlEnd ? { worked_example: { controlEnd: j.controlEnd } } : {}),
    };
  }
  if (j && Array.isArray(j.rejected) && j.state && !j.state.cells) return { ...j, state: { cells: j.state } };
  return j;
}

export async function start(count: number): Promise<Simulation & { close: () => Promise<void> }> {
  const clock = { t: Date.parse("2026-12-20T12:00:00Z") };
  let seed = 20261220;
  const rng = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  const codes = Array.from({ length: count }, (_, i) => `sim-${i}`);
  const adminToken = "sim-admin-token-0123456789";
  const { app, ctx } = createApp({
    dbPath: ":memory:", adminToken, inviteHashes: codes.map(sha256Hex), now: () => clock.t, rng,
    rateLimit: false, sessionCreateRateLimit: false,
  });
  const server = await new Promise<import("node:http").Server>((r) => { const s = app.listen(0, "127.0.0.1", () => r(s)); });
  const upstream = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  const proxy = createServer(async (req, res) => {
    const chunks: Buffer[] = [];
    for await (const c of req) chunks.push(c as Buffer);
    const body = Buffer.concat(chunks);
    const headers: Record<string, string> = {};
    for (const [k, v] of Object.entries(req.headers)) if (typeof v === "string" && !["host", "connection", "content-length"].includes(k)) headers[k] = v;
    if (headers.origin) headers.origin = upstream;
    const r = await fetch(upstream + req.url, { method: req.method, headers, body: body.length ? body : undefined });
    const buf = Buffer.from(await r.arrayBuffer());
    const sc = r.headers.getSetCookie();
    if (sc.length) res.setHeader("set-cookie", sc);
    const type = r.headers.get("content-type") ?? "";
    res.statusCode = r.status;
    if (type.includes("application/json")) {
      res.setHeader("content-type", type);
      res.end(JSON.stringify(reshape((req.url ?? "").split("?")[0]!, JSON.parse(buf.toString("utf8")))));
    } else {
      if (type) res.setHeader("content-type", type);
      res.end(buf);
    }
  });
  await new Promise<void>((r) => proxy.listen(0, "127.0.0.1", () => r()));
  const port = (proxy.address() as { port: number }).port;
  return {
    base: `http://127.0.0.1:${port}`, codes, adminToken, consentVersion: ctx.content.manifest.consent_version,
    advanceTo: (at) => { clock.t = Math.max(clock.t, at + 1000); },
    close: async () => { await new Promise<void>((r) => proxy.close(() => r())); await new Promise<void>((r) => server.close(() => r())); },
  };
}
