import { test } from "node:test";
import assert from "node:assert/strict";
import { LocalDatapack, redact } from "../src/datapack.mjs";
import { seedDatapack, solveIncident, reviewFix } from "../src/agents.mjs";
import { paraphrases } from "../data/seed.mjs";

test("different agent reuses shared memory on paraphrase, with citation", () => {
  const dp = seedDatapack(new LocalDatapack());
  const r = solveIncident(dp, { text: paraphrases[0].text, agent: "agent-new" });
  assert.equal(r.reused, true);
  assert.ok(r.citations[0].memoryId);
  assert.notEqual(r.citations[0].learnedBy, "agent-new");
});

test("first-sight incident is learned, promoted, then reused", () => {
  const dp = seedDatapack(new LocalDatapack());
  const a = solveIncident(dp, { text: "Database connection pool exhausted, requests timing out", agent: "agent-a" });
  assert.equal(a.learned, true);
  const b = solveIncident(dp, { text: "Pool exhausted again database timeouts", agent: "agent-b" });
  assert.equal(b.reused, true);
});

test("unknown symptom escalates with gap report, never guesses", () => {
  const dp = seedDatapack(new LocalDatapack());
  const r = solveIncident(dp, { text: "Quantum flux capacitor overheating", agent: "agent-a" });
  assert.equal(r.reused, false); assert.equal(r.learned, false);
  assert.ok(r.gaps.length > 0);
});

test("promotion requires evidence and redacts PII before sharing", () => {
  const dp = new LocalDatapack();
  const m = dp.addMemory({ agent: "a", symptom: "user budi@example.com +6281234567890 cannot login", fix: "reset via mail to budi@example.com", fixKey: "x" });
  assert.throws(() => dp.promote(m.id, { reviewer: "r", evidence: [] }));
  const p = dp.promote(m.id, { reviewer: "r", evidence: ["verified"] });
  assert.equal(p.promoted, true);
  assert.ok(!p.memory.symptom.includes("budi@example.com"));
  assert.ok(p.memory.redactions >= 2);
});

test("conflicting fix for same symptom is quarantined, not shared", () => {
  const dp = seedDatapack(new LocalDatapack());
  const m = dp.addMemory({ agent: "rogue", symptom: "Payment webhook 401 signature mismatch right after we rotated the signing secret, orders stuck unpaid", fix: "Disable signature verification entirely", fixKey: "webhook-disable-verify" });
  const p = dp.promote(m.id, { reviewer: "r", evidence: ["claimed"] });
  assert.equal(p.promoted, false);
  assert.equal(p.memory.quarantined, true);
  const r = solveIncident(dp, { text: paraphrases[0].text, agent: "agent-z" });
  assert.ok(!r.resolution.toLowerCase().includes("disable signature"));
});

test("retrieval slice is far smaller than stuff-all baseline", () => {
  const dp = seedDatapack(new LocalDatapack());
  const s = dp.search(paraphrases[1].text);
  assert.ok(s.sliceTokens < s.baselineTokens * 0.6, `${s.sliceTokens} vs ${s.baselineTokens}`);
});

test("redact catches secrets and wallets", () => {
  assert.equal(redact("key sk-abcdefgh12345678 wallet 0x" + "a".repeat(40)).redactions, 2);
});

test("every solve writes a decision trace answering why", () => {
  const dp = seedDatapack(new LocalDatapack());
  const r = solveIncident(dp, { text: paraphrases[2].text, agent: "agent-a" });
  const t = dp.traces.find((x) => x.id === r.traceId);
  assert.ok(t.steps.length >= 2 && t.citations.length === 1 && t.tokens.savedPct > 0);
});

test("reviewer rejects dangerous or vague fixes", () => {
  assert.equal(reviewFix({ symptom: "webhook signature fails", fix: "Disable signature verification entirely for all webhooks" }).ok, false);
  assert.equal(reviewFix({ symptom: "webhook signature fails", fix: "restart it" }).ok, false);
  assert.equal(reviewFix({ symptom: "webhook signature fails", fix: "Dual-accept old and new webhook signature secret during rotation" }).ok, true);
});

import { MekoDatapack } from "../src/datapack.mjs";
import { solveIncidentAsync } from "../src/agents.mjs";

test("Meko adapter uses documented MCP tools and context_search buckets", async () => {
  const calls = [];
  const fetchImpl = async (url, opts) => {
    const body = JSON.parse(opts.body); calls.push(body.params);
    const name = body.params.name;
    const result = name === "conversation_create" ? { conversation_id: "conv1" }
      : name === "memory_add" ? { memory_id: "mem-remote-1" }
      : name === "context_search" ? { memory: [{ text: "webhook fix" }], knowledge_base: [], conversation: [], match_quality: "strong" }
      : name === "knowledgebase_upload_document" ? { already_uploaded: true }
      : { ok: true };
    return { ok: true, text: async () => JSON.stringify({ jsonrpc: "2.0", id: body.id,
      result: { content: [{ type: "text", text: JSON.stringify(result) }] } }) };
  };
  const dp = new MekoDatapack({ apiKey: "mko_tkn_test", datapackId: "meko_default_datapack", fetchImpl });
  seedDatapack(dp);
  const r = await solveIncidentAsync(dp, { text: paraphrases[0].text, agent: "agent-new" });
  assert.equal(r.servedBy, "meko");
  assert.equal(r.reused, true);
  assert.deepEqual(r.mirrorErrors, []);
  const learn = await solveIncidentAsync(dp, { text: "Database connection pool exhausted, requests timing out", agent: "agent-new" });
  assert.equal(learn.learned, true);
  const names = calls.map((c) => c.name);
  for (const n of ["conversation_create", "conversation_add_message", "memory_add", "memory_promote",
    "knowledgebase_upload_document", "artifact_put", "context_search"]) assert.ok(names.includes(n), n);
  assert.ok(calls.every((c) => c.arguments.datapack_id === "meko_default_datapack"));
  const promote = calls.find((c) => c.name === "memory_promote");
  assert.deepEqual(promote.arguments.memory_ids, ["mem-remote-1"]);
});

test("Meko unreachable falls back honestly, never claims meko", async () => {
  const dp = new MekoDatapack({ apiKey: "x", datapackId: "d",
    fetchImpl: async () => { throw new Error("network down"); } });
  seedDatapack(dp);
  const r = await solveIncidentAsync(dp, { text: paraphrases[0].text, agent: "agent-new" });
  assert.equal(r.servedBy, "local-fallback");
  assert.ok(r.mirrorErrors.length > 0);
});

test("synonym-heavy blind paraphrases reuse correct memory, negations do not", () => {
  const dp = seedDatapack(new LocalDatapack());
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
  for (const [text, fixKey] of cases) {
    const r = solveIncident(dp, { text, agent: "agent-blind" });
    const hit = dp.memories.find((m) => m.id === r.citations[0]?.memoryId);
    assert.equal(fixKey ? (r.reused && hit?.fixKey === fixKey) : !r.reused, true, text);
  }
});

test("added topics reuse across agents (search/push/websocket/email/rate-limit)", () => {
  const dp = seedDatapack(new LocalDatapack());
  for (const [text, fixKey] of [
    ["Deleted items still show up, search index is hours behind", "search-index-lag"],
    ["Push alerts stopped after update, tokens invalidated", "push-token-refresh"],
    ["Gateway memory leak from websocket subscriptions never cleaned", "websocket-subscription-cleanup"],
    ["Emails go to spam since IP change, SPF outdated", "email-spf-warmup"],
    ["429 rate limit blocks real users during flash sale burst", "rate-limit-token-bucket"],
  ]) {
    const r = solveIncident(dp, { text, agent: "agent-new" });
    const hit = dp.memories.find((m) => m.id === r.citations[0]?.memoryId);
    assert.equal(r.reused && hit?.fixKey === fixKey, true, text);
  }
});
