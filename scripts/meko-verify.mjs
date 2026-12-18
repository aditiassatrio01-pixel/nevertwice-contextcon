// Live Meko verification — run once MEKO_API_KEY is set (Settings > API
// Keys in cloud.mekodata.ai; never commit the key):
//   MEKO_API_KEY=mko_tkn_... npm run meko:verify
// Proves, against the real datapack: datapack_list, conversation_create +
// conversation_add_message, memory_add, memory_promote (private->shared),
// knowledgebase upload, artifact_put, context_search buckets, decision
// trace. Prints evidence JSON; the key is never printed.
import { MekoDatapack } from "../src/datapack.mjs";
import { seedDatapack, solveIncidentAsync } from "../src/agents.mjs";

if (!process.env.MEKO_API_KEY) {
  console.error("MEKO_API_KEY not set. Create one at cloud.mekodata.ai > Settings > API Keys, then: MEKO_API_KEY=... npm run meko:verify");
  process.exit(2);
}
const dp = new MekoDatapack({
  url: process.env.MEKO_MCP_URL || "https://mcp.mekodata.ai/mcp",
  apiKey: process.env.MEKO_API_KEY,
  datapackId: process.env.MEKO_DATAPACK_ID || "meko_default_datapack",
});
const packs = await dp.callTool("datapack_list", {});
console.log("datapacks:", JSON.stringify(packs).slice(0, 400));
seedDatapack(dp);
const r = await solveIncidentAsync(dp, {
  text: "Webhooks from the payment provider are rejected with invalid signature since yesterday's secret change",
  agent: "agent-verify",
});
console.log(JSON.stringify({
  servedBy: r.servedBy, reused: r.reused, citations: r.citations,
  remoteBucketSizes: r.remoteBuckets && Object.fromEntries(Object.entries(r.remoteBuckets).map(([k, v]) => [k, Array.isArray(v) ? v.length : typeof v])),
  mirrorErrors: r.mirrorErrors, stats: dp.stats(),
}, null, 2));
if (r.servedBy !== "meko") { console.error("FAIL: context_search not served by Meko"); process.exit(1); }
if (r.mirrorErrors?.length) { console.error("FAIL: mirror errors above"); process.exit(1); }
console.log("MEKO LIVE OK");
