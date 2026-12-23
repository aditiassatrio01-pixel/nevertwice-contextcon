// External benchmark: 26 real public postmortem incidents (data/external.mjs).
// Held-out ticket-style paraphrases + operational near-miss negatives,
// solved by a different agent than the one who learned each fix.
// Fresh datapack per query: no order effects, no learning from earlier
// test items, no reuse-success boost accumulation.
//
// Mode A (primary): signals=null — TF-IDF retrieval + threshold only,
//   no gate tuned to the test set. This is the held-out number.
// Mode B (governed): root-cause signal groups as authored at learn time
//   in production. Same-author caveat (see data/external.mjs): upper
//   bound, not blind evidence.
import { LocalDatapack } from "../src/datapack.mjs";
import { solveIncident } from "../src/agents.mjs";
import { externalIncidents } from "../data/external.mjs";

function seeded(mode) {
  const dp = new LocalDatapack();
  for (const inc of externalIncidents) {
    const mem = dp.addMemory({
      agent: "agent-external-history", symptom: inc.symptom, fix: inc.fix,
      fixKey: inc.id, tags: [inc.id], signals: mode === "governed" ? inc.signals : null,
    });
    dp.promote(mem.id, { reviewer: "agent-reviewer", evidence: ["public postmortem", inc.source] });
  }
  return dp;
}

function run(mode) {
  let correct = 0, wrongReuse = 0, missed = 0, falseReuse = 0;
  let slice = 0, baseline = 0, paraphraseCount = 0, negativeCount = 0;
  const failures = [];
  for (const inc of externalIncidents) {
    for (const text of inc.paraphrases) {
      paraphraseCount++;
      const dp = seeded(mode);
      const r = solveIncident(dp, { text, agent: "agent-benchmark-external" });
      const hit = dp.memories.find((m) => m.id === r.citations[0]?.memoryId);
      slice += r.tokens.slice; baseline += r.tokens.baselineStuffAll;
      if (r.reused && hit?.fixKey === inc.id) correct++;
      else if (r.reused) { wrongReuse++; failures.push(`WRONG-REUSE want=${inc.id} got=${hit?.fixKey} :: ${text}`); }
      else { missed++; failures.push(`MISS want=${inc.id} score=${r.topScore} :: ${text}`); }
    }
    for (const text of inc.negatives) {
      negativeCount++;
      const dp = seeded(mode);
      const r = solveIncident(dp, { text, agent: "agent-benchmark-external" });
      const hit = dp.memories.find((m) => m.id === r.citations[0]?.memoryId);
      if (r.reused) { falseReuse++; failures.push(`FALSE-REUSE got=${hit?.fixKey} :: ${text}`); }
    }
  }
  const totalReuse = correct + wrongReuse + falseReuse;
  console.log(`\n=== Mode ${mode} ===`);
  for (const f of failures) console.log(" - " + f);
  const summary = {
    mode, incidents: externalIncidents.length,
    paraphrases: paraphraseCount, correctReuse: correct, wrongReuse, missed,
    recall: +(correct / paraphraseCount).toFixed(4),
    negatives: negativeCount, falseReuse,
    falseReuseRate: +(falseReuse / negativeCount).toFixed(4),
    precision: totalReuse ? +(correct / totalReuse).toFixed(4) : null,
    avgSliceTokens: Math.round(slice / paraphraseCount),
    avgBaselineTokens: Math.round(baseline / paraphraseCount),
    tokenSavingPct: Math.round(100 * (1 - slice / baseline)),
  };
  console.log(JSON.stringify(summary, null, 2));
  return summary;
}

run("retrieval-only");
run("governed");
