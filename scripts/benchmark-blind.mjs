// Blind-ish probe: synonym-heavy phrasings that avoid the hand-written
// signal vocabulary, plus negations. Reported honestly — this measures
// the deterministic gate's limits; Meko semantic context_search is the
// production path for these.
import { LocalDatapack } from "../src/datapack.mjs";
import { seedDatapack, solveIncident } from "../src/agents.mjs";
const cases = [
  ["Gateway notifications are being turned away since credentials changed", "webhook-dual-secret"],
  ["Shoppers get billed a pair of times when resubmitting payment", "checkout-idempotency"],
  ["Handset cannot reach the service endpoint, trust validation fails", "tls-wildcard-renewal"],
  ["People keep getting bounced at sign-on since the hostname moved", "oauth-cookie-domain"],
  ["Sending sizable attachments gets refused by the intermediary", "upload-proxy-limit"],
  ["The overnight batch executed a pair of times post-release", "cron-distributed-lock"],
  ["It is not a duplicate order problem, the receipt PDF is blank", null],
  ["No login loop here, the logo is just stretched", null],
];
const dp = seedDatapack(new LocalDatapack());
let ok = 0;
for (const [text, fixKey] of cases) {
  const r = solveIncident(dp, { text, agent: "agent-blind" });
  const hit = dp.memories.find((m) => m.id === r.citations[0]?.memoryId);
  const good = fixKey ? (r.reused && hit?.fixKey === fixKey) : !r.reused;
  ok += good;
  console.log(`${good ? "PASS" : "MISS"} reused=${r.reused} :: ${text}`);
}
console.log(JSON.stringify({ blind: cases.length, correct: ok, accuracy: ok / cases.length }));
