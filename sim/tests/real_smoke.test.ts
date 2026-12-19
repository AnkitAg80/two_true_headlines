import { it } from "vitest";
import { start } from "./harness_real.js";
import { simulate, schedule } from "../src/run.js";
it("smoke: one block per bot against the real server", async () => {
  const blocks = schedule().filter((b, i, a) => a.findIndex((x) => x.bot === b.bot) === i);
  const s = await start(blocks.length * 4);
  try { console.log((await simulate(s, blocks)).slice(0, 1500)); } finally { await s.close(); }
}, 300000);
