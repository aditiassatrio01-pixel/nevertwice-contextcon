import { createDatapack } from "../src/datapack.mjs";
import { seedDatapack, solveIncident } from "../src/agents.mjs";
const dp = seedDatapack(createDatapack());
console.log("Datapack:", dp.stats());
for (const [agent, text] of [
  ["agent-citra", "Payment callbacks failing signature check after we changed the secret, orders not confirmed"],
  ["agent-dodi", "Database requests timing out, connection pool exhausted under load"],
  ["agent-citra", "Pool exhausted again, database timeouts at peak traffic"],
  ["agent-dodi", "Quantum flux capacitor overheating in the warp core"],
]) {
  const r = solveIncident(dp, { text, agent });
  console.log(`\n[${agent}] ${text}\n -> ${r.reused ? "REUSED" : r.learned ? "LEARNED" : "ESCALATED"}: ${r.resolution}\n    tokens ${r.tokens.slice} vs stuff-all ${r.tokens.baselineStuffAll} (${r.tokens.savedPct}% saved) citations=${JSON.stringify(r.citations)}`);
}
