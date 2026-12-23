// Real integrations: incident intake from the tools teams already use,
// and answers formatted back into those tools.
//
// Inbound (all normalised to {text, agent, source, externalId}):
//   generic JSON          POST /api/incidents        {text|title+description}
//   Slack slash command   POST /webhooks/slack       form: text, user_name
//   Slack Events API      POST /webhooks/slack       url_verification + app_mention/message
//   Discord interactions  POST /webhooks/discord     ping + slash command
//   GitHub issues         POST /webhooks/github      issues.opened
//   Alertmanager          POST /webhooks/alertmanager alerts[] (one incident per alert)
// Signature verification where the platform defines it:
//   generic/GitHub  HMAC-SHA256 hex, secret NEVERTWICE_WEBHOOK_SECRET /
//                   GITHUB_WEBHOOK_SECRET (x-hub-signature-256)
//   Slack           v0 HMAC over "v0:timestamp:body", SLACK_SIGNING_SECRET,
//                   5-minute replay window
//   Discord         Ed25519 over timestamp+body, DISCORD_PUBLIC_KEY
// If a secret is not configured the request is accepted but labelled
// verified:false — never silently claimed verified. Set
// NEVERTWICE_REQUIRE_SIGNATURE=1 to reject unverified intake outright.
// Outbound: Slack Block Kit + Discord embed formatters, optionally
// posted to SLACK_WEBHOOK_URL / DISCORD_WEBHOOK_URL when configured;
// delivery failures are reported in the response, never swallowed.
import { createHmac, createPublicKey, timingSafeEqual, verify as cryptoVerify } from "node:crypto";

export function hmacHex(secret, body) {
  return createHmac("sha256", secret).update(body).digest("hex");
}
function safeEqual(a, b) {
  const A = Buffer.from(String(a)), B = Buffer.from(String(b));
  return A.length === B.length && timingSafeEqual(A, B);
}
export function verifyHmacSignature({ secret, body, signature }) {
  if (!secret) return { verified: false, verification: "not-configured" };
  if (!signature) return { verified: false, verification: "missing-signature" };
  const given = signature.replace(/^sha256=/, "");
  return safeEqual(given, hmacHex(secret, body))
    ? { verified: true, verification: "hmac-sha256" }
    : { verified: false, verification: "bad-signature" };
}
export function verifySlackSignature({ secret, body, signature, timestamp, now = Date.now() }) {
  if (!secret) return { verified: false, verification: "not-configured" };
  if (!signature || !timestamp) return { verified: false, verification: "missing-signature" };
  if (Math.abs(now / 1000 - Number(timestamp)) > 300)
    return { verified: false, verification: "stale-timestamp" };
  const expected = "v0=" + hmacHex(secret, `v0:${timestamp}:${body}`);
  return safeEqual(signature, expected)
    ? { verified: true, verification: "slack-v0-hmac" }
    : { verified: false, verification: "bad-signature" };
}
export function verifyDiscordSignature({ publicKeyHex, body, signatureHex, timestamp }) {
  if (!publicKeyHex) return { verified: false, verification: "not-configured" };
  if (!signatureHex || !timestamp) return { verified: false, verification: "missing-signature" };
  try {
    // Raw 32-byte Ed25519 key -> SPKI DER with the standard prefix.
    const der = Buffer.concat([Buffer.from("302a300506032b6570032100", "hex"),
      Buffer.from(publicKeyHex, "hex")]);
    const key = createPublicKey({ key: der, format: "der", type: "spki" });
    const ok = cryptoVerify(null, Buffer.from(timestamp + body), key,
      Buffer.from(signatureHex, "hex"));
    return ok ? { verified: true, verification: "discord-ed25519" }
              : { verified: false, verification: "bad-signature" };
  } catch (e) { return { verified: false, verification: `verify-error:${e.message}` }; }
}

// --- Inbound normalisers ---------------------------------------------------
// Each returns {incidents:[{text,agent,source,externalId}], reply?} or
// {challenge} / {pong:true} for platform handshakes.
export function parseGeneric(body) {
  const text = body.text || [body.title, body.description].filter(Boolean).join(": ");
  if (!text?.trim()) throw new Error("text (or title+description) required");
  return { incidents: [{ text: text.trim(), agent: body.agent || "agent-api",
    source: body.source || "api", externalId: body.id ?? body.externalId ?? null }] };
}
export function parseSlack({ json, form }) {
  if (json?.type === "url_verification") return { challenge: json.challenge, incidents: [] };
  if (json?.type === "event_callback") {
    const ev = json.event ?? {};
    if (!["app_mention", "message"].includes(ev.type) || ev.bot_id) return { incidents: [] };
    const text = String(ev.text ?? "").replace(/<@[^>]+>/g, "").trim();
    if (!text) return { incidents: [] };
    return { incidents: [{ text, agent: `slack:${ev.user ?? "unknown"}`,
      source: "slack-event", externalId: ev.client_msg_id ?? ev.ts ?? null }] };
  }
  if (form?.command || form?.text) { // slash command, form-encoded
    if (!form.text?.trim()) throw new Error("slash command text required");
    return { incidents: [{ text: form.text.trim(), agent: `slack:${form.user_name ?? "unknown"}`,
      source: "slack-slash", externalId: form.trigger_id ?? null }],
      reply: "ephemeral-ack" };
  }
  throw new Error("unrecognised Slack payload");
}
export function parseDiscord(json) {
  if (json?.type === 1) return { pong: true, incidents: [] };
  if (json?.type === 2) { // application (slash) command
    const opts = json.data?.options ?? [];
    const text = opts.find((o) => o.name === "text")?.value ?? opts[0]?.value;
    if (!text?.trim()) throw new Error("discord command text option required");
    return { incidents: [{ text: text.trim(),
      agent: `discord:${json.member?.user?.username ?? json.user?.username ?? "unknown"}`,
      source: "discord-slash", externalId: json.id ?? null }] };
  }
  throw new Error("unrecognised Discord interaction");
}
export function parseGithub({ json, event }) {
  if (event === "ping") return { pong: true, incidents: [] };
  if (event === "issues" && json.action === "opened") {
    const i = json.issue ?? {};
    return { incidents: [{ text: [i.title, i.body].filter(Boolean).join(": ").slice(0, 2000),
      agent: `github:${i.user?.login ?? "unknown"}`, source: "github-issue",
      externalId: i.node_id ?? String(i.id ?? "") }] };
  }
  return { incidents: [], ignored: `${event}/${json.action ?? ""}` };
}
export function parseAlertmanager(json) {
  const alerts = (json.alerts ?? []).filter((a) => a.status !== "resolved");
  return { incidents: alerts.map((a) => ({
    text: [a.labels?.alertname, a.annotations?.summary, a.annotations?.description]
      .filter(Boolean).join(": ").slice(0, 2000),
    agent: "alertmanager", source: "alertmanager",
    externalId: a.fingerprint ?? null })) };
}

// --- Outbound formatters ---------------------------------------------------
function statusLine(r) {
  return r.reused ? "♻️ Reused shared memory — not solved twice"
    : r.learned ? "🧠 New fix learned & promoted to shared memory"
    : "🙋 Escalated to human with gap report";
}
function citationLine(r) {
  const c = r.citations?.[0];
  if (!c) return r.gaps?.length ? `gaps: ${r.gaps.join("; ")}` : "no citation";
  if (c.memoryId) return `memory ${c.memoryId} learned by ${c.learnedBy} (via ${c.via ?? "signal"} gate)`;
  if (c.llmProposal) return `LLM proposal (${c.model}) grounded in ${c.groundedIn.join(", ")}`;
  if (c.title) return `runbook "${c.title}"`;
  return JSON.stringify(c);
}
export function formatSlackMessage(incident, r) {
  return { text: `${statusLine(r)}: ${r.resolution}`, blocks: [
    { type: "header", text: { type: "plain_text", text: statusLine(r) } },
    { type: "section", text: { type: "mrkdwn", text: `*Incident:* ${incident.text}\n*Resolution:* ${r.llmText ?? r.resolution}` } },
    { type: "context", elements: [{ type: "mrkdwn",
      text: `source: ${incident.source} · citation: ${citationLine(r)} · tokens slice ${r.tokens.slice} vs stuff-all ${r.tokens.baselineStuffAll} (${r.tokens.savedPct}% saved) · trace ${r.traceId} · llm: ${r.llm?.mode ?? "none"}` }] },
  ] };
}
export function formatDiscordMessage(incident, r) {
  return { embeds: [{ title: statusLine(r), color: r.reused ? 0x2ecc71 : r.learned ? 0xf1c40f : 0xe74c3c,
    description: r.llmText ?? r.resolution,
    fields: [
      { name: "Incident", value: incident.text.slice(0, 1024) },
      { name: "Citation", value: citationLine(r).slice(0, 1024) },
      { name: "Tokens", value: `slice ${r.tokens.slice} vs stuff-all ${r.tokens.baselineStuffAll} (${r.tokens.savedPct}% saved)`, inline: true },
      { name: "Trace", value: String(r.traceId), inline: true },
    ],
    footer: { text: `NeverTwice · source ${incident.source} · llm ${r.llm?.mode ?? "none"}` } }] };
}
// Discord interaction response (type 4 = channel message with source).
export function formatDiscordInteractionReply(incident, r) {
  return { type: 4, data: { embeds: formatDiscordMessage(incident, r).embeds } };
}
export async function notifyOutbound(incident, r, { env = process.env, fetchImpl = fetch } = {}) {
  const results = {};
  const targets = [
    ["slack", env.SLACK_WEBHOOK_URL, formatSlackMessage(incident, r)],
    ["discord", env.DISCORD_WEBHOOK_URL, formatDiscordMessage(incident, r)],
  ];
  for (const [name, url, payload] of targets) {
    if (!url) { results[name] = "not-configured"; continue; }
    try {
      const res = await fetchImpl(url, { method: "POST",
        headers: { "content-type": "application/json" }, body: JSON.stringify(payload) });
      results[name] = res.ok ? "delivered" : `http-${res.status}`;
    } catch (e) { results[name] = `error:${e.message}`; }
  }
  return results;
}
