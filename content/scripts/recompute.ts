/**
 * Independent recompute. Does not import the engine or the content checker.
 * Reads the JSON cases and re-derives pooled totals, strict winners, and build distances.
 */
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

interface Cell { passes: number; size: number }
interface Level { id: string }
interface CaseFile {
  id: string;
  kind: string;
  levels: Level[];
  start?: { A: Record<string, Cell>; B: Record<string, Cell> };
  table?: { A: Record<string, Cell>; B: Record<string, Cell> };
  min_swaps?: number;
  analysis?: { build?: { reachable: number; wins: number; min_swaps: number } };
}

function cmp(ap: number, as: number, bp: number, bs: number): number {
  const left = ap * bs;
  const right = bp * as;
  return left === right ? 0 : left > right ? 1 : -1;
}

function dists(sizes: number[], total: number): number[][] {
  const out: number[][] = [];
  function rec(i: number, left: number, cur: number[]): void {
    if (i === sizes.length - 1) {
      const cap = sizes[i] ?? 0;
      if (left >= 0 && left <= cap) out.push([...cur, left]);
      return;
    }
    const rest = sizes.slice(i + 1).reduce((s, n) => s + n, 0);
    const cap = sizes[i] ?? 0;
    for (let p = Math.max(0, left - rest); p <= Math.min(cap, left); p++) rec(i + 1, left - p, [...cur, p]);
  }
  rec(0, total, []);
  return out;
}

function rise(start: number[], end: number[]): number {
  return start.reduce((sum, value, i) => sum + Math.max(0, (end[i] ?? 0) - value), 0);
}

const dir = join(dirname(fileURLToPath(import.meta.url)), "..", "cases");
const files = readdirSync(dir).filter((name) => name.endsWith(".json"));
let failed = 0;
for (const name of files) {
  const item = JSON.parse(readFileSync(join(dir, name), "utf8")) as CaseFile;
  const cells = item.kind === "build" ? item.start : item.table;
  if (!cells) {
    console.error(`${item.id} missing cells`);
    failed += 1;
    continue;
  }
  const ids = item.levels.map((level) => level.id);
  let ap = 0;
  let asize = 0;
  let bp = 0;
  let bsize = 0;
  for (const id of ids) {
    const a = cells.A[id];
    const b = cells.B[id];
    if (!a || !b) {
      failed += 1;
      console.error(`${item.id} missing ${id}`);
      continue;
    }
    ap += a.passes;
    asize += a.size;
    bp += b.passes;
    bsize += b.size;
  }
  const overall = cmp(ap, asize, bp, bsize);
  if (item.kind === "build") {
    if (overall !== -1) {
      failed += 1;
      console.error(`${item.id} overall`);
    }
    const sizesA = ids.map((id) => cells.A[id]?.size ?? 0);
    const sizesB = ids.map((id) => cells.B[id]?.size ?? 0);
    const startA = ids.map((id) => cells.A[id]?.passes ?? 0);
    const startB = ids.map((id) => cells.B[id]?.passes ?? 0);
    const spaceA = dists(sizesA, ap);
    const spaceB = dists(sizesB, bp);
    let wins = 0;
    let min = Number.POSITIVE_INFINITY;
    for (const a of spaceA) {
      for (const b of spaceB) {
        let groups = true;
        for (let i = 0; i < ids.length; i++) {
          if (cmp(a[i] ?? 0, sizesA[i] ?? 0, b[i] ?? 0, sizesB[i] ?? 0) <= 0) groups = false;
        }
        if (!groups || cmp(ap, asize, bp, bsize) !== -1) continue;
        wins += 1;
        const dist = rise(startA, a) + rise(startB, b);
        if (dist < min) min = dist;
      }
    }
    const expect = item.analysis?.build;
    if (!expect || expect.reachable !== spaceA.length * spaceB.length || expect.wins !== wins || expect.min_swaps !== min || item.min_swaps !== min) {
      failed += 1;
      console.error(`${item.id} recompute ${spaceA.length * spaceB.length} ${wins} ${min}`);
    } else {
      console.log(`${item.id} ${wins} wins, min ${min}`);
    }
  } else {
    console.log(`${item.id} pooled ${ap}/${asize} vs ${bp}/${bsize}`);
  }
}
if (files.length !== 24) {
  console.error(`file count ${files.length}`);
  failed += 1;
}
if (failed) process.exit(1);
console.log("recompute ok");
