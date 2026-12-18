// Optional real-LLM resolver voice. Any OpenAI-compatible endpoint via
// LLM_BASE_URL / LLM_API_KEY / LLM_MODEL (free tiers work). The LLM may
// only rephrase the governed resolution with its citations — it never
// invents a fix: without a verified memory/runbook the answer stays the
// honest escalation. No key configured -> deterministic text, no fake AI.
export async function explainResolution({ incident, resolution, citations, reused, learned }, env = process.env, fetchImpl = fetch) {
  if (!env.LLM_API_KEY || !env.LLM_MODEL) return { text: resolution, llm: null };
  const base = (env.LLM_BASE_URL || "https://api.openai.com/v1").replace(/\/$/, "");
  const cite = citations.map((c) => c.memoryId ? `memory ${c.memoryId} learned by ${c.learnedBy}` : `runbook "${c.title}"`).join("; ") || "none";
  const res = await fetchImpl(`${base}/chat/completions`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${env.LLM_API_KEY}` },
    body: JSON.stringify({ model: env.LLM_MODEL, temperature: 0.2, messages: [
      { role: "system", content: "You are a support agent. Answer ONLY from the verified resolution and citations given. Do not add steps, causes, or fixes not present. Cite the source. If resolution is an escalation, say so plainly." },
      { role: "user", content: `Incident: ${incident}\nVerified resolution: ${resolution}\nCitations: ${cite}\nReused shared memory: ${reused}. Newly learned: ${learned}.` },
    ] }),
  });
  if (!res.ok) throw new Error(`LLM HTTP ${res.status}`);
  const j = await res.json();
  return { text: j.choices?.[0]?.message?.content?.trim() || resolution, llm: env.LLM_MODEL };
}
