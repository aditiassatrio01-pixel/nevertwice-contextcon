// HTTP surface: demo UI + incident intake API + platform webhooks.
//   GET  /                      demo UI
//   GET  /health                liveness + backend
//   GET  /api/capabilities      honest capability report (LLM configured?
//                               which provider/model, integrations, gates)
//   GET  /api/state             memories / traces / artifacts for the UI
//   POST /api/solve             {text, agent} (demo UI)
//   POST /api/incidents         generic intake {text|title+description,id}
//   POST /webhooks/slack        slash command + Events API
//   POST /webhooks/discord      interactions (ping + slash command)
//   POST /webhooks/github       issues.opened
//   POST /webhooks/alertmanager firing alerts
// Intake is idempotent per (source, externalId): a redelivered webhook
// returns the original decision instead of solving twice — the product
// promise, applied to its own API. Signature verification per platform
// (see integrations.mjs); NEVERTWICE_REQUIRE_SIGNATURE=1 rejects
// unverified intake.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { createDatapack } from "./datapack.mjs";
import { seedDatapack } from "./agents.mjs";
import { solveWithLlm } from "./llm-agent.mjs";
import { resolveLlmConfig } from "./llm.mjs";
import {
  parseGeneric, parseSlack, parseDiscord, parseGithub, parseAlertmanager,
  verifyHmacSignature, verifySlackSignature, verifyDiscordSignature,
  formatSlackMessage, formatDiscordMessage, formatDiscordInteractionReply,
  notifyOutbound,
} from "./integrations.mjs";

const json = (res, code, body) => {
  res.writeHead(code, { "content-type": "application/json" });
  res.end(JSON.stringify(body));
};
async function readBody(req, limit = 256 * 1024) {
  let body = "", size = 0;
  for await (const c of req) {
    size += c.length;
    if (size > limit) throw Object.assign(new Error("body too large"), { status: 413 });
    body += c;
  }
  return body;
}

export function createApp({ dp, env = process.env, fetchImpl = fetch } = {}) {
  const seen = new Map(); // (source:externalId) -> stored response
  const requireSig = env.NEVERTWICE_REQUIRE_SIGNATURE === "1";

  async function handleIncident(incident, verification) {
    const key = incident.externalId ? `${incident.source}:${incident.externalId}` : null;
    if (key && seen.has(key)) return { ...seen.get(key), duplicate: true };
    const r = await solveWithLlm(dp, { text: incident.text, agent: incident.agent, env, fetchImpl });
    const notifications = await notifyOutbound(incident, r, { env, fetchImpl });
    const out = { incident, verification, ...r, notifications,
      formats: { slack: formatSlackMessage(incident, r), discord: formatDiscordMessage(incident, r) } };
    if (key) seen.set(key, out);
    return out;
  }
  function gate(res, verification) {
    if (requireSig && !verification.verified) {
      json(res, 401, { error: "signature verification required", verification });
      return false;
    }
    return true;
  }

  return createServer(async (req, res) => {
    try {
      const url = new URL(req.url, "http://localhost");
      if (url.pathname === "/" && req.method === "GET") {
        res.writeHead(200, { "content-type": "text/html" });
        return res.end(await readFile(new URL("../public/index.html", import.meta.url)));
      }
      if (url.pathname === "/health") return json(res, 200, { ok: true, backend: dp.backend });
      if (url.pathname === "/api/capabilities") {
        const llm = resolveLlmConfig(env);
        return json(res, 200, {
          datapack: dp.backend,
          llm: llm ? { configured: true, provider: llm.provider, model: llm.model, freeTier: Boolean(llm.freeTier) }
                   : { configured: false, mode: "deterministic-fallback" },
          semantic: "tfidf word+bigram+char-ngram embedding + concept groups (local); Meko context_search when configured",
          intake: ["api", "slack-slash", "slack-event", "discord-slash", "github-issue", "alertmanager"],
          outbound: { slack: Boolean(env.SLACK_WEBHOOK_URL), discord: Boolean(env.DISCORD_WEBHOOK_URL) },
          signatureRequired: requireSig,
          stats: dp.stats(),
        });
      }
      if (url.pathname === "/api/state") return json(res, 200, {
        stats: { ...dp.stats(), mirrorErrors: dp.mirrorErrors ?? [] },
        memories: dp.memories.map(({ id, agent, scope, symptom, fix, verified, quarantined, uses, successes }) =>
          ({ id, agent, scope, symptom, fix, verified, quarantined, uses, successes })),
        traces: dp.traces.slice(-12).reverse(),
        artifacts: dp.artifacts.slice(-6).reverse(),
      });
      if (req.method !== "POST") return json(res, 404, { error: "not found" });
      const raw = await readBody(req);
      const isForm = (req.headers["content-type"] ?? "").includes("application/x-www-form-urlencoded");
      const form = isForm ? Object.fromEntries(new URLSearchParams(raw)) : null;
      const body = !isForm && raw ? JSON.parse(raw) : {};

      if (url.pathname === "/api/solve" || url.pathname === "/api/incidents") {
        const verification = verifyHmacSignature({ secret: env.NEVERTWICE_WEBHOOK_SECRET,
          body: raw, signature: req.headers["x-nevertwice-signature"] });
        if (url.pathname === "/api/incidents" && !gate(res, verification)) return;
        const { incidents } = parseGeneric(body);
        return json(res, 200, await handleIncident(incidents[0], verification));
      }
      if (url.pathname === "/webhooks/slack") {
        const verification = verifySlackSignature({ secret: env.SLACK_SIGNING_SECRET, body: raw,
          signature: req.headers["x-slack-signature"], timestamp: req.headers["x-slack-request-timestamp"] });
        const parsed = parseSlack({ json: body, form });
        if (parsed.challenge !== undefined) return json(res, 200, { challenge: parsed.challenge });
        if (!gate(res, verification)) return;
        if (!parsed.incidents.length) return json(res, 200, { ok: true, ignored: true });
        const out = await handleIncident(parsed.incidents[0], verification);
        // Slash commands expect an ephemeral message; events expect 200.
        if (parsed.reply) return json(res, 200, { response_type: "ephemeral", ...out.formats.slack });
        return json(res, 200, { ok: true, traceId: out.traceId, duplicate: Boolean(out.duplicate) });
      }
      if (url.pathname === "/webhooks/discord") {
        const verification = verifyDiscordSignature({ publicKeyHex: env.DISCORD_PUBLIC_KEY, body: raw,
          signatureHex: req.headers["x-signature-ed25519"], timestamp: req.headers["x-signature-timestamp"] });
        const parsed = parseDiscord(body);
        if (parsed.pong) return json(res, 200, { type: 1 });
        if (!gate(res, verification)) return;
        const out = await handleIncident(parsed.incidents[0], verification);
        return json(res, 200, formatDiscordInteractionReply(parsed.incidents[0], out));
      }
      if (url.pathname === "/webhooks/github") {
        const verification = verifyHmacSignature({
          secret: env.GITHUB_WEBHOOK_SECRET || env.NEVERTWICE_WEBHOOK_SECRET,
          body: raw, signature: req.headers["x-hub-signature-256"] });
        if (!gate(res, verification)) return;
        const parsed = parseGithub({ json: body, event: req.headers["x-github-event"] ?? "" });
        if (parsed.pong) return json(res, 200, { ok: true, pong: true });
        if (!parsed.incidents.length) return json(res, 200, { ok: true, ignored: parsed.ignored });
        const out = await handleIncident(parsed.incidents[0], verification);
        return json(res, 200, { ok: true, reused: out.reused, learned: out.learned, traceId: out.traceId, duplicate: Boolean(out.duplicate) });
      }
      if (url.pathname === "/webhooks/alertmanager") {
        const verification = verifyHmacSignature({ secret: env.NEVERTWICE_WEBHOOK_SECRET,
          body: raw, signature: req.headers["x-nevertwice-signature"] });
        if (!gate(res, verification)) return;
        const { incidents } = parseAlertmanager(body);
        const results = [];
        for (const inc of incidents) {
          const out = await handleIncident(inc, verification);
          results.push({ externalId: inc.externalId, reused: out.reused, learned: out.learned,
            traceId: out.traceId, duplicate: Boolean(out.duplicate) });
        }
        return json(res, 200, { ok: true, results });
      }
      json(res, 404, { error: "not found" });
    } catch (e) { json(res, e.status ?? 400, { error: e.message }); }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dp = seedDatapack(createDatapack(), { mirror: process.env.NEVERTWICE_SEED_REMOTE === "1" });
  const port = process.env.PORT || 4173;
  const llm = resolveLlmConfig();
  createApp({ dp }).listen(port, () => console.log(
    `NeverTwice on http://localhost:${port} (datapack: ${dp.backend}, llm: ${llm ? `${llm.provider}/${llm.model}` : "deterministic-fallback, no key"})`));
}
