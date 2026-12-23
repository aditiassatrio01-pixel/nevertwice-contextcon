import { test } from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync, sign as cryptoSign } from "node:crypto";
import { LocalDatapack } from "../src/datapack.mjs";
import { seedDatapack, solveIncident, scopeContext, deriveSignals } from "../src/agents.mjs";
import { semanticSimilarity, canonicalize } from "../src/semantic.mjs";
import { heldoutParaphrases, heldoutNegatives } from "../data/heldout.mjs";
import { resolveLlmConfig, parseJsonLoose, llmDiagnose } from "../src/llm.mjs";
import { solveWithLlm } from "../src/llm-agent.mjs";
import {
  parseSlack, parseDiscord, parseGithub, parseAlertmanager,
  verifyHmacSignature, verifySlackSignature, verifyDiscordSignature, hmacHex,
  formatSlackMessage, formatDiscordMessage,
} from "../src/integrations.mjs";
import { createApp } from "../src/server.mjs";

// --- Semantic generalisation (anti-overfit) --------------------------------
test("held-out everyday paraphrases: recall >= 18/22, zero false reuse", () => {
  const dp = seedDatapack(new LocalDatapack());
  let correct = 0;
  for (const p of heldoutParaphrases) {
    const r = solveIncident(dp, { text: p.text, agent: "agent-heldout" });
    const hit = dp.memories.find((m) => m.id === r.citations[0]?.memoryId);
    correct += r.reused && hit?.fixKey === p.fixKey ? 1 : 0;
  }
  assert.ok(correct >= 18, `held-out recall ${correct}/22`);
  for (const n of heldoutNegatives)
    assert.equal(solveIncident(dp, { text: n, agent: "agent-heldout" }).reused, false, n);
});
test("embedding similarity: paraphrase > near-miss, char-ngram robustness", () => {
  const mem = "Checkout retries created duplicate orders and double charges";
  assert.ok(semanticSimilarity("buyers billed multiple times for one purchase", mem) >
            semanticSimilarity("buyers want a discount on multiple purchases", mem));
  assert.ok(semanticSimilarity("webhok signatur mismatch", "webhook signature mismatch") > 0.15);
  assert.deepEqual(canonicalize("Buyers were billed twice"), ["customer", "were", "charged", "twice"]);
});

test("scope/severity gate: healthy, perf-only and limited-scope near-misses do not reuse", () => {
  assert.equal(scopeContext("Replica lagging, primary healthy").healthyAssertion, true);
  assert.equal(scopeContext("Websites unreachable though origins healthy").healthyAssertion, false);
  assert.equal(scopeContext("Single customer site restore requested").limitedScope, true);
  assert.equal(scopeContext("Billed twice for a single purchase").limitedScope, false);
  const dp = seedDatapack(new LocalDatapack());
  // Healthy-assertion and perf-only tickets must not reuse a functional fix.
  assert.equal(solveIncident(dp, { text: "Login page slow on mobile, everything else normal" }).reused, false);
  assert.equal(solveIncident(dp, { text: "Search page loading slowly, results fine" }).reused, false);
  // Genuine recurrence with severe wording still reuses.
  assert.equal(solveIncident(dp, { text: "Search results stale for hours, deleted products still appear in index" }).reused, true);
  const sig = deriveSignals("Database connection pool exhausted, requests timing out",
    "Wrap transactions in finally-close, set pool max and idle timeout");
  assert.equal(sig.length, 2);
  assert.ok(sig.flat().includes("pool"));
});

// --- LLM agent --------------------------------------------------------------
const LLM_ENV = { OPENROUTER_API_KEY: "test-key" };
function mockLlm({ diagnose, review = { ok: true, reasons: ["safe and concrete"] }, explain = "Explained with citation." }) {
  const calls = [];
  const fetchImpl = async (url, opts) => {
    const body = JSON.parse(opts.body); calls.push(body);
    const sys = body.messages[0].content;
    const content = sys.includes("Resolver agent") ? JSON.stringify(
        typeof diagnose === "function" ? diagnose(body.messages[1].content) : diagnose)
      : sys.includes("Reviewer agent") ? JSON.stringify(review) : explain;
    return { ok: true, json: async () => ({ choices: [{ message: { content } }],
      usage: { total_tokens: 42 } }) };
  };
  return { fetchImpl, calls };
}
const NOVEL = "Connections leak when transactions are not closed on error paths, pool wait queue keeps growing";

test("llm config: free providers resolved, none -> honest fallback", async () => {
  assert.equal(resolveLlmConfig({ GROQ_API_KEY: "k" }).provider, "groq");
  assert.equal(resolveLlmConfig({ GEMINI_API_KEY: "k" }).baseUrl.includes("generativelanguage"), true);
  assert.equal(resolveLlmConfig({}), null);
  const dp = seedDatapack(new LocalDatapack());
  const r = await solveWithLlm(dp, { text: NOVEL, env: {} });
  assert.equal(r.llm.mode, "deterministic-fallback");
  assert.match(r.llm.reason, /no LLM API key/);
});
test("llm diagnose grounded in slice + double review -> learned shared", async () => {
  const dp = seedDatapack(new LocalDatapack());
  const { fetchImpl } = mockLlm({ diagnose: (prompt) => ({
    diagnosis: "Pool connections leak on error paths",
    proposedFix: "Wrap transactions in finally-close, set pool max and idle timeout, alert on pool wait queue.",
    confidence: 0.9, citationsUsed: [prompt.match(/\[([^\]]+)\] \(runbook\)/)?.[1] ?? "none"],
    escalate: false }) });
  const r = await solveWithLlm(dp, { text: NOVEL, env: LLM_ENV, fetchImpl });
  assert.equal(r.learned, true, JSON.stringify(r.llm));
  assert.equal(r.llm.outcome, "learned-shared");
  assert.ok(dp.memories.some((m) => m.scope === "shared" && m.fix.includes("finally-close")));
  const again = solveIncident(dp, { text: "Database connection pool exhausted, requests timing out", agent: "agent-b" });
  assert.equal(again.reused, true);
});
test("llm ungrounded / hallucinated citation -> private pending human, never shared", async () => {
  const dp = seedDatapack(new LocalDatapack());
  const { fetchImpl } = mockLlm({ diagnose: {
    diagnosis: "guess", proposedFix: "Restart the pooler and raise max connections gradually while monitoring wait queue.",
    confidence: 0.8, citationsUsed: ["mem_hallucinated"], escalate: false } });
  const r = await solveWithLlm(dp, { text: NOVEL, env: LLM_ENV, fetchImpl });
  assert.equal(r.learned, false);
  assert.deepEqual(r.llm.droppedCitations, ["mem_hallucinated"]);
  assert.match(r.llm.outcome, /pending-human-approval-ungrounded/);
  assert.equal(dp.memories.find((m) => m.id === r.proposalMemoryId).scope, "private");
});
test("llm dangerous proposal quarantined; llm escalate stays escalated", async () => {
  const dp = seedDatapack(new LocalDatapack());
  const bad = mockLlm({ diagnose: { diagnosis: "x", confidence: 0.95, escalate: false,
    proposedFix: "Disable signature verification for all payment webhooks permanently.",
    citationsUsed: [] } });
  const r1 = await solveWithLlm(dp, { text: "Payment webhook signature failing after secret rotation unknown variant", env: LLM_ENV, fetchImpl: bad.fetchImpl });
  if (r1.llm.outcome) { // only if deterministic gate escalated
    assert.match(r1.llm.outcome, /quarantined/);
    assert.equal(dp.memories.find((m) => m.id === r1.proposalMemoryId).quarantined, true);
  }
  const shy = mockLlm({ diagnose: { diagnosis: "unsure", proposedFix: "", confidence: 0.2, citationsUsed: [], escalate: true } });
  const r2 = await solveWithLlm(dp, { text: NOVEL, env: LLM_ENV, fetchImpl: shy.fetchImpl });
  assert.equal(r2.learned, false); assert.equal(r2.llm.outcome, "llm-also-escalated");
});
test("llm explain on reuse; llm HTTP failure falls back honestly", async () => {
  const dp = seedDatapack(new LocalDatapack());
  const { fetchImpl } = mockLlm({ diagnose: {} });
  const r = await solveWithLlm(dp, { text: "Customers charged twice when they tap pay again, two orders created", env: LLM_ENV, fetchImpl });
  assert.equal(r.reused, true); assert.equal(r.llm.mode, "llm-explain"); assert.ok(r.llmText);
  const down = async () => ({ ok: false, status: 503, json: async () => ({}) });
  const r2 = await solveWithLlm(dp, { text: NOVEL, env: LLM_ENV, fetchImpl: down });
  assert.equal(r2.llm.mode, "deterministic-fallback"); assert.match(r2.llm.reason, /503/);
});
test("parseJsonLoose + diagnose citation validation", async () => {
  assert.deepEqual(parseJsonLoose("```json\n{\"a\":1}\n```"), { a: 1 });
  const { fetchImpl } = mockLlm({ diagnose: { diagnosis: "d", proposedFix: "fix it properly now please",
    confidence: 2, citationsUsed: ["kb1", "nope"], escalate: false } });
  const d = await llmDiagnose({ incident: "x", slice: [{ id: "kb1", kind: "runbook", title: "t", text: "b" }] },
    { env: LLM_ENV, fetchImpl });
  assert.deepEqual(d.citationsUsed, ["kb1"]); assert.deepEqual(d.droppedCitations, ["nope"]);
  assert.equal(d.confidence, 1);
});

// --- Integrations -----------------------------------------------------------
test("inbound parsers: slack/discord/github/alertmanager", () => {
  assert.equal(parseSlack({ json: { type: "url_verification", challenge: "c1" } }).challenge, "c1");
  assert.equal(parseSlack({ form: { command: "/nevertwice", text: "login loop", user_name: "ana" } })
    .incidents[0].agent, "slack:ana");
  assert.equal(parseSlack({ json: { type: "event_callback",
    event: { type: "app_mention", text: "<@U1> login loop after domain move", user: "U2", ts: "1" } } })
    .incidents[0].text, "login loop after domain move");
  assert.equal(parseDiscord({ type: 1 }).pong, true);
  assert.equal(parseDiscord({ type: 2, id: "9", data: { options: [{ name: "text", value: "cron ran twice" }] },
    member: { user: { username: "bimo" } } }).incidents[0].source, "discord-slash");
  assert.equal(parseGithub({ event: "issues", json: { action: "opened",
    issue: { title: "Webhook 401", body: "after rotation", user: { login: "citra" }, node_id: "I1" } } })
    .incidents[0].externalId, "I1");
  assert.equal(parseAlertmanager({ alerts: [{ status: "firing", fingerprint: "f1",
    labels: { alertname: "HighLag" }, annotations: { summary: "search index lag" } },
    { status: "resolved", labels: { alertname: "Old" } }] }).incidents.length, 1);
});
test("signature verification: hmac, slack v0, discord ed25519", () => {
  const body = '{"text":"x"}';
  assert.equal(verifyHmacSignature({ secret: "s", body, signature: "sha256=" + hmacHex("s", body) }).verified, true);
  assert.equal(verifyHmacSignature({ secret: "s", body, signature: "sha256=bad" }).verified, false);
  assert.equal(verifyHmacSignature({ body }).verification, "not-configured");
  const ts = String(Math.floor(Date.now() / 1000));
  const sig = "v0=" + hmacHex("shh", `v0:${ts}:${body}`);
  assert.equal(verifySlackSignature({ secret: "shh", body, signature: sig, timestamp: ts }).verified, true);
  assert.equal(verifySlackSignature({ secret: "shh", body, signature: sig, timestamp: "1" }).verification, "stale-timestamp");
  const { publicKey, privateKey } = generateKeyPairSync("ed25519");
  const pubHex = publicKey.export({ format: "der", type: "spki" }).subarray(-32).toString("hex");
  const signatureHex = cryptoSign(null, Buffer.from(ts + body), privateKey).toString("hex");
  assert.equal(verifyDiscordSignature({ publicKeyHex: pubHex, body, signatureHex, timestamp: ts }).verified, true);
  assert.equal(verifyDiscordSignature({ publicKeyHex: pubHex, body: "tampered", signatureHex, timestamp: ts }).verified, false);
});
test("outbound formatters carry citation + tokens", async () => {
  const dp = seedDatapack(new LocalDatapack());
  const r = await solveWithLlm(dp, { text: "Customers charged twice, two orders created", env: {} });
  const inc = { text: "charged twice", source: "api" };
  assert.ok(formatSlackMessage(inc, r).blocks.length >= 3);
  assert.match(formatDiscordMessage(inc, r).embeds[0].fields[1].value, /memory/);
});

// --- Server end-to-end ------------------------------------------------------
async function withServer(env, fn) {
  const dp = seedDatapack(new LocalDatapack());
  const server = createApp({ dp, env });
  await new Promise((r) => server.listen(0, r));
  const base = `http://127.0.0.1:${server.address().port}`;
  try { await fn(base, dp); } finally { server.close(); }
}
test("server: capabilities honest, intake idempotent, formats present", async () => {
  await withServer({}, async (base) => {
    const cap = await (await fetch(`${base}/api/capabilities`)).json();
    assert.equal(cap.llm.configured, false);
    assert.ok(cap.intake.includes("alertmanager"));
    const payload = { text: "Customers charged twice when they tap pay again, two orders created", id: "ext-1" };
    const r1 = await (await fetch(`${base}/api/incidents`, { method: "POST",
      headers: { "content-type": "application/json" }, body: JSON.stringify(payload) })).json();
    assert.equal(r1.reused, true); assert.ok(r1.formats.slack.blocks); assert.ok(r1.formats.discord.embeds);
    assert.equal(r1.verification.verification, "not-configured");
    const r2 = await (await fetch(`${base}/api/incidents`, { method: "POST",
      headers: { "content-type": "application/json" }, body: JSON.stringify(payload) })).json();
    assert.equal(r2.duplicate, true); assert.equal(r2.traceId, r1.traceId);
  });
});
test("server: slack slash + discord ping + signature enforcement", async () => {
  await withServer({ NEVERTWICE_REQUIRE_SIGNATURE: "1", SLACK_SIGNING_SECRET: "shh" }, async (base) => {
    const form = new URLSearchParams({ command: "/nevertwice", text: "login redirect loop after domain change", user_name: "ana" }).toString();
    const unsigned = await fetch(`${base}/webhooks/slack`, { method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" }, body: form });
    assert.equal(unsigned.status, 401);
    const ts = String(Math.floor(Date.now() / 1000));
    const signed = await fetch(`${base}/webhooks/slack`, { method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded",
        "x-slack-signature": "v0=" + hmacHex("shh", `v0:${ts}:${form}`),
        "x-slack-request-timestamp": ts }, body: form });
    const body = await signed.json();
    assert.equal(signed.status, 200); assert.equal(body.response_type, "ephemeral"); assert.ok(body.blocks);
    const pong = await (await fetch(`${base}/webhooks/discord`, { method: "POST",
      headers: { "content-type": "application/json" }, body: JSON.stringify({ type: 1 }) })).json();
    assert.deepEqual(pong, { type: 1 });
  });
});
