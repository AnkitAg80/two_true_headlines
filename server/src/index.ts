import { pathToFileURL } from "node:url";
import { createApp } from "./app.js";

export * from "./types.js";
export * from "./context.js";
export * from "./content.js";
export * from "./db.js";
export * from "./engine.js";
export * from "./study.js";
export * from "./game.js";
export * from "./export.js";
export * from "./app.js";
export * from "./csv.js";
export * from "./zip.js";
export * from "./util.js";

const invokedDirectly =
  process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href;

if (invokedDirectly) {
  const port = Number(process.env.PORT ?? 3001);
  const dbPath = process.env.DB_PATH ?? process.env.TTH_DB_PATH ?? ":memory:";
  const adminToken = process.env.ADMIN_TOKEN ?? process.env.TTH_ADMIN_TOKEN;
  const studyOpen = /^(1|true|yes|on)$/i.test((process.env.STUDY_OPEN ?? "").trim());
  const cookieSecure =
    process.env.COOKIE_SECURE !== undefined
      ? /^(1|true|yes|on)$/i.test(process.env.COOKIE_SECURE.trim())
      : process.env.TTH_COOKIE_SECURE === "true" || process.env.NODE_ENV === "production";
  const { app } = createApp({
    dbPath,
    adminToken,
    studyOpen,
    cookieSecure,
    logger: {
      info: (m) => console.log(`[server] ${m}`),
      warn: (m) => console.warn(`[server] ${m}`),
      error: (m) => console.error(`[server] ${m}`),
    },
  });
  app.listen(port, "0.0.0.0", () => {
    console.log(
      `[server] Two True Headlines listening on http://0.0.0.0:${port} (db=${dbPath}, study_open=${studyOpen})`,
    );
  });
}
