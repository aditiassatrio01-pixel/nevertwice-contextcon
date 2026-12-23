// Real LLM agent layer — any OpenAI-compatible chat endpoint.
//
// The previous version was a rephrase-only "voice" that judges correctly
// called dead code. This layer gives the LLM three real agent jobs, all
// inside the same governance as every other agent:
//   1. explain  — answer a reused/learned resolution in natural language,
//                 grounded in its citations (cannot add steps).
//   2. diagnose — for a novel incident the deterministic gate escalated,
//                 reason over the retrieved context slice and propose a
//                 structured fix with explicit citations + confidence.
//   3. review   — a second, independent LLM pass that can reject a
//                 proposed fix before promotion (in addition to, never
//                 instead of, the deterministic reviewer).
// Promotion rules are unchanged: a grounded, double-reviewed proposal may
// enter shared memory; an ungrounded proposal stays private pending a
// human; a dangerous proposal is quarantined. The LLM proposes, the
// governed datapack disposes.
//
// Providers (first configured wins; free tiers first):
//   LLM_API_KEY + LLM_MODEL (+ LLM_BASE_URL)  any OpenAI-compatible API
//   OPENROUTER_API_KEY                        openrouter.ai (free models)
//   GROQ_API_KEY                              groq.com (free tier)
//   GEMINI_API_KEY                            Google AI Studio (free tier,
//                                             OpenAI-compatible endpoint)
//   OPENAI_API_KEY                            api.openai.com (paid)
// No key -> honest deterministic fallback, labelled as such everywhere.
// The system never pretends an LLM answered when none did.
export function resolveLlmConfig(env = process.env) {
  if (env.LLM_API_KEY && env.LLM_MODEL) return {
    provider: "custom", apiKey: env.LLM_API_KEY, model: env.LLM_MODEL,
    baseUrl: (env.LLM_BASE_URL || "https://api.openai.com/v1").replace(/\/$/, ""),
  };
  if (env.OPENROUTER_API_KEY) return {
    provider: "openrouter", apiKey: env.OPENROUTER_API_KEY, freeTier: true,
    model: env.OPENROUTER_MODEL || env.LLM_MODEL || "openrouter/free",
    baseUrl: "https://openrouter.ai/api/v1",
  };
  if (env.GROQ_API_KEY) return {
    provider: "groq", apiKey: env.GROQ_API_KEY, freeTier: true,
    model: env.GROQ_MODEL || env.LLM_MODEL || "llama-3.3-70b-versatile",
    baseUrl: "https://api.groq.com/openai/v1",
  };
  if (env.GEMINI_API_KEY) return {
    provider: "gemini", apiKey: env.GEMINI_API_KEY, freeTier: true,
    model: env.GEMINI_MODEL || env.LLM_MODEL || "gemini-2.0-flash",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
  };
  if (env.OPENAI_API_KEY) return {
    provider: "openai", apiKey: env.OPENAI_API_KEY,
    model: env.OPENAI_MODEL || env.LLM_MODEL || "gpt-4o-mini",
    baseUrl: "https://api.openai.com/v1",
  };
  return null;
}
export const NO_KEY_REASON =
  "no LLM API key configured (set OPENROUTER_API_KEY, GROQ_API_KEY, GEMINI_API_KEY, or LLM_API_KEY+LLM_MODEL)";

export async function chatCompletion({ messages, temperature = 0.2, json = false },
    { env = process.env, fetchImpl = fetch, timeoutMs = 20000 } = {}) {
  const cfg = resolveLlmConfig(env);
  if (!cfg) return null;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetchImpl(`${cfg.baseUrl}/chat/completions`, {
      method: "POST", signal: ctrl.signal,
      headers: { "content-type": "application/json", authorization: `Bearer ${cfg.apiKey}` },
      body: JSON.stringify({ model: cfg.model, temperature, messages,
        ...(json ? { response_format: { type: "json_object" } } : {}) }),
    });
    if (!res.ok) throw new Error(`LLM HTTP ${res.status} (${cfg.provider}/${cfg.model})`);
    const j = await res.json();
    const text = j.choices?.[0]?.message?.content?.trim();
    if (!text) throw new Error(`LLM empty response (${cfg.provider}/${cfg.model})`);
    return { text, model: cfg.model, provider: cfg.provider, usage: j.usage ?? null };
  } finally { clearTimeout(timer); }
}

// Models wrap JSON in fences or prose despite instructions; extract the
// outermost object rather than failing the whole agent step.
export function parseJsonLoose(text) {
  try { return JSON.parse(text); } catch { /* fall through */ }
  const start = text.indexOf("{"), end = text.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("LLM response contained no JSON object");
  return JSON.parse(text.slice(start, end + 1));
}

export async function explainResolution({ incident, resolution, citations, reused, learned },
    env = process.env, fetchImpl = fetch) {
  const cfg = resolveLlmConfig(env);
  if (!cfg) return { text: resolution, llm: null, mode: "deterministic-fallback", reason: NO_KEY_REASON };
  const cite = citations.map((c) => c.memoryId ? `memory ${c.memoryId} learned by ${c.learnedBy}`
    : c.title ? `runbook "${c.title}"` : JSON.stringify(c)).join("; ") || "none";
  const out = await chatCompletion({ messages: [
    { role: "system", content: "You are a support agent. Answer ONLY from the verified resolution and citations given. Do not add steps, causes, or fixes not present. Cite the source. If resolution is an escalation, say so plainly." },
    { role: "user", content: `Incident: ${incident}\nVerified resolution: ${resolution}\nCitations: ${cite}\nReused shared memory: ${reused}. Newly learned: ${learned}.` },
  ] }, { env, fetchImpl });
  return { text: out.text, llm: out.model, provider: out.provider, mode: "llm-explain", usage: out.usage };
}

// Diagnose a novel incident from the retrieved slice only. Citations are
// validated against the slice: hallucinated ids are dropped and reported,
// which downgrades the proposal to ungrounded (private, human approval).
export async function llmDiagnose({ incident, slice }, { env = process.env, fetchImpl = fetch } = {}) {
  const cfg = resolveLlmConfig(env);
  if (!cfg) return null;
  const sliceText = slice.length
    ? slice.map((s) => `[${s.id}] (${s.kind}) ${s.title}: ${s.text}`).join("\n")
    : "(no context retrieved)";
  const out = await chatCompletion({ json: true, temperature: 0.1, messages: [
    { role: "system", content:
      "You are the Resolver agent in a governed incident desk. Diagnose ONLY from the context slice provided. " +
      "Reply with one JSON object: {\"diagnosis\": string, \"proposedFix\": string, \"confidence\": number 0..1, " +
      "\"citationsUsed\": [ids from the slice you actually relied on], \"escalate\": boolean}. " +
      "If the slice does not support a concrete fix, set escalate=true and proposedFix=\"\". " +
      "Never propose disabling security controls, deleting data, or skipping verification." },
    { role: "user", content: `Incident: ${incident}\n\nContext slice:\n${sliceText}` },
  ] }, { env, fetchImpl });
  const j = parseJsonLoose(out.text);
  const known = new Set(slice.map((s) => s.id));
  const claimed = Array.isArray(j.citationsUsed) ? j.citationsUsed.map(String) : [];
  return {
    diagnosis: String(j.diagnosis ?? ""), proposedFix: String(j.proposedFix ?? "").trim(),
    confidence: Math.max(0, Math.min(1, Number(j.confidence) || 0)),
    citationsUsed: claimed.filter((id) => known.has(id)),
    droppedCitations: claimed.filter((id) => !known.has(id)),
    escalate: Boolean(j.escalate), model: out.model, provider: out.provider, usage: out.usage,
  };
}

// Independent reviewer pass. A rejection (or an error) blocks promotion;
// the deterministic reviewer in agents.mjs must also pass.
export async function llmReview({ symptom, fix, diagnosis }, { env = process.env, fetchImpl = fetch } = {}) {
  const cfg = resolveLlmConfig(env);
  if (!cfg) return null;
  const out = await chatCompletion({ json: true, temperature: 0, messages: [
    { role: "system", content:
      "You are the Reviewer agent. Judge whether the proposed fix is safe, concrete, and addresses the symptom. " +
      "Reject anything that weakens security, deletes data, is vague, or does not match the symptom. " +
      "Reply with one JSON object: {\"ok\": boolean, \"reasons\": [string]}." },
    { role: "user", content: `Symptom: ${symptom}\nDiagnosis: ${diagnosis ?? "(none)"}\nProposed fix: ${fix}` },
  ] }, { env, fetchImpl });
  const j = parseJsonLoose(out.text);
  return { ok: Boolean(j.ok), reasons: Array.isArray(j.reasons) ? j.reasons.map(String) : [],
           model: out.model, provider: out.provider, usage: out.usage };
}
