// Held-out probe v5: everyday-language paraphrases that avoid the seed
// wording, plus plausible near-miss tickets. This is the anti-overfit
// measurement: the previous semantic layer scored 4/22 here while
// scoring 8/8 on the blind probe it was tuned against. Misses escalate
// honestly (never false-reuse); both numbers are reported.
import { LocalDatapack } from "../src/datapack.mjs";
import { seedDatapack, solveIncident } from "../src/agents.mjs";
import { heldoutParaphrases, heldoutNegatives } from "../data/heldout.mjs";

const dp = seedDatapack(new LocalDatapack());
let correct = 0;
for (const p of heldoutParaphrases) {
  const r = solveIncident(dp, { text: p.text, agent: "agent-heldout" });
  const hit = dp.memories.find((m) => m.id === r.citations[0]?.memoryId);
  const ok = r.reused && hit?.fixKey === p.fixKey;
  correct += ok;
  console.log(`${ok ? "PASS" : "MISS"} via=${r.citations[0]?.via ?? "-"} want=${p.fixKey} :: ${p.text.slice(0, 64)}...`);
}
let falseReuse = 0;
for (const n of heldoutNegatives) {
  const r = solveIncident(dp, { text: n, agent: "agent-heldout" });
  falseReuse += r.reused ? 1 : 0;
  console.log(`${r.reused ? "FALSE-REUSE" : "OK-NO-REUSE"} :: ${n}`);
}
const precision = correct + falseReuse ? correct / (correct + falseReuse) : 1;
console.log(JSON.stringify({
  heldout: heldoutParaphrases.length, correctReuse: correct,
  recall: Number((correct / heldoutParaphrases.length).toFixed(3)),
  negatives: heldoutNegatives.length, falseReuse,
  precision: Number(precision.toFixed(3)),
}, null, 2));
