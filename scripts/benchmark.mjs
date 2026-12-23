// Token-efficiency + quality benchmark (Theme 08 method, applied to 02):
// baseline = stuff the whole datapack into every prompt;
// NeverTwice = send only the relevance-scored slice. Quality = the reused
// memory carries the correct fixKey for held-out paraphrases.
import { LocalDatapack } from "../src/datapack.mjs";
import { seedDatapack, solveIncident } from "../src/agents.mjs";
import { paraphrases, paraphrasesV2, paraphrasesV3, negativesV2, negativesV3 } from "../data/seed.mjs";

const dp = seedDatapack(new LocalDatapack());
let correct = 0, slice = 0, baseline = 0;
const all=[...paraphrases,...paraphrasesV2,...paraphrasesV3];
for (const p of all) {
  const r = solveIncident(dp, { text: p.text, agent: "agent-benchmark" });
  const hit = dp.memories.find((m) => m.id === r.citations[0]?.memoryId);
  const ok = r.reused && hit?.fixKey === p.fixKey;
  correct += ok; slice += r.tokens.slice; baseline += r.tokens.baselineStuffAll;
  console.log(`${ok ? "PASS" : "FAIL"} score=${r.topScore} slice=${r.tokens.slice} baseline=${r.tokens.baselineStuffAll} :: ${p.text.slice(0, 64)}...`);
}
// Near-miss negatives: similar words, different root cause. Correct
// behaviour is NOT reusing a wrong fix (learn/escalate instead).
const negatives = [...negativesV2, ...negativesV3,
  "Payment page design signature font looks wrong after rebrand",
  "Duplicate emails sent to customers from marketing campaign",
  "Login page slow to load on mobile after domain change",
];
let falseReuse = 0;
for (const n of negatives) {
  const r = solveIncident(dp, { text: n, agent: "agent-benchmark" });
  falseReuse += r.reused ? 1 : 0;
  console.log(`${r.reused ? "FALSE-REUSE" : "OK-NO-REUSE"} :: ${n}`);
}
console.log(JSON.stringify({
  paraphrases: all.length, falseReuse, negatives: negatives.length, correctReuse: correct,
  accuracy: correct / all.length,
  avgSliceTokens: Math.round(slice / all.length),
  avgBaselineTokens: Math.round(baseline / all.length),
  tokenSavingPct: Math.round(100 * (1 - slice / baseline)),
}, null, 2));
