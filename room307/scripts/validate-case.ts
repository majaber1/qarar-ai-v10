/** CLI: validate every registered case (consistency + solvability). Exit 1 on errors. */
import { listCases } from "../src/engine/registry";
import { validateCase } from "../src/engine/validator";

let failed = false;
for (const idx of listCases()) {
  const id = idx.def.id;
  const r = validateCase(idx.def);
  console.log(`\n== ${id}: ${r.ok ? "OK" : "FAILED"}`);
  console.log(JSON.stringify(r.stats, null, 2));
  for (const w of r.warnings) console.log("  warn:", w);
  for (const e of r.errors) console.log("  ERROR:", e);
  if (!r.ok) failed = true;
}
process.exit(failed ? 1 : 0);
