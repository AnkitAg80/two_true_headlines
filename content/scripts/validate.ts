import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { CASES } from "../src/cases.js";
import { validateLibrary } from "../src/check.js";
import { MANIFEST } from "../src/manifest.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dir = join(root, "cases");
mkdirSync(dir, { recursive: true });
for (const item of CASES) writeFileSync(join(dir, `${item.id}.json`), `${JSON.stringify(item, null, 2)}\n`);
writeFileSync(join(root, "manifest.json"), `${JSON.stringify(MANIFEST, null, 2)}\n`);

const report = validateLibrary(CASES, MANIFEST);
for (const attack of report.attacks) {
  const fields = ["comparison", "numbers", "headline", "limitation"] as const;
  const parts = fields.map((field) => `${field} ${attack[field].hits}/${attack[field].expected}`);
  console.log(
    `${attack.name} ${parts.join(" ")} subgroup-headlines ${attack.subgroupHeadlines}/4 subgroup-numbers ${attack.subgroupNumbers.hits}/${attack.subgroupNumbers.trials} expected ${attack.subgroupNumbers.expected}`,
  );
}
if (report.errors.length) {
  for (const line of report.errors) console.error(line);
  process.exit(1);
}
console.log(`content ok: ${CASES.length} cases, blind ${report.blindMax}`);
