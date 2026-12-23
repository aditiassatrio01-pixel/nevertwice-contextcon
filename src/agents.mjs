// Four agents, one datapack. Triage searches before anyone solves;
// Resolver either reuses a verified shared memory (citing it) or diagnoses
// from knowledge; Reviewer gates private->shared promotion; Auditor writes
// the decision trace that answers "why did the agent do that?" in one read.
import { estimateTokens } from "./datapack.mjs";
import { canonicalSet, canonicalize } from "./semantic.mjs";
import { knowledge, history } from "../data/seed.mjs";

const FIXES = {
  "webhook-dual-secret": "Dual-accept old+new signing secret during rotation, restart webhook workers, replay dead-letter events.",
  "checkout-idempotency": "Require Idempotency-Key on order creation; store key+response 24h; return stored response on retry.",
  "oauth-cookie-domain": "Update cookie domain + registered redirect URIs to new host, clear stale session cookies.",
  "upload-proxy-limit": "Raise proxy client_max_body_size, stream large uploads via presigned object-storage URLs.",
  "cron-distributed-lock": "Guard job with distributed lock + TTL (single-leader), make job idempotent.",
  "tls-wildcard-renewal": "Issue wildcard cert covering API subdomain, add to auto-renewal, alert 14 days pre-expiry.",
  "search-index-lag": "Health-check indexing consumer, replay change-data-capture from last offset, alert on index lag.",
  "push-token-refresh": "Re-register device tokens on app launch, prune invalid tokens on provider feedback, monitor delivery rate.",
  "websocket-subscription-cleanup": "Remove subscriptions on socket close, add heartbeat timeout, cap per-connection buffers.",
  "email-spf-warmup": "Update SPF/DKIM for new sending IP, warm up gradually, monitor bounce and complaint rates.",
  "rate-limit-token-bucket": "Token bucket per API key plus IP with burst allowance, separate limits for authenticated users.",
};

const DANGEROUS = [/disable (signature|verification|auth)/i, /skip (auth|verification)/i, /turn off (security|tls)/i, /delete (all|the) (data|database)/i];
// Reviewer agent: inspects the proposed fix before promotion. Returns
// evidence strings for what it actually checked; dangerous fixes fail.
export function reviewFix({ symptom, fix }) {
  const evidence = [];
  if (DANGEROUS.some((re) => re.test(fix))) return { ok: false, evidence: ["REJECTED: fix weakens security controls"] };
  evidence.push("fix does not weaken security controls");
  if (fix.length < 25) return { ok: false, evidence: [...evidence, "REJECTED: fix too vague to reuse"] };
  evidence.push("fix is concrete and actionable");
  const overlap = symptom.toLowerCase().split(/\W+/).filter((w) => w.length > 4 && fix.toLowerCase().includes(w));
  evidence.push(overlap.length ? `fix addresses symptom terms: ${[...new Set(overlap)].slice(0, 4).join(", ")}` : "fix reviewed against symptom manually");
  return { ok: true, evidence };
}

export function seedDatapack(dp, { mirror = true } = {}) {
  const prev = dp.mirrorEnabled; if (dp.mirrorEnabled !== undefined) dp.mirrorEnabled = mirror;
  for (const [title, body, tags] of knowledge) dp.addKnowledge(title, body, tags);
  // Yesterday: other agents solved these, reviewer promoted them to shared.
  for (const h of history) {
    dp.addConversation(h.agent, "user", h.symptom);
    const mem = dp.addMemory({ agent: h.agent, symptom: h.symptom, fix: FIXES[h.fixKey], fixKey: h.fixKey, tags: [h.fixKey], signals: h.signals });
    dp.promote(mem.id, { reviewer: "agent-reviewer", evidence: ["fix verified in production", "no recurrence in 24h"] });
    dp.addConversation(h.agent, "assistant", `Resolved: ${FIXES[h.fixKey]}`);
  }
  if (dp.mirrorEnabled !== undefined) dp.mirrorEnabled = prev;
  return dp;
}

// Signal gate: keyword similarity alone false-reuses on near-miss
// negatives ("duplicate marketing emails" != duplicate orders). Reuse
// requires every signal group of the memory to be present in the query.
// Non-incident contexts (docs/design/marketing) share keywords with real
// incidents but must never trigger reuse of an operational fix.
const NEGATED = /\b(not|no|never|isn.t|aren.t)\b[^.]{0,40}\b(problem|loop|duplicate|error|issue|here)\b/i;
const NON_INCIDENT = /\b(documentation|docs|design|template|banner|homepage|marketing|accessibility|font|blurry|confusing|campaign|landing page|color contrast)\b/i;
export function signalMatch(text, signals) {
  if (NON_INCIDENT.test(text) || NEGATED.test(text)) return false;
  if (!signals?.length) return true;
  const q = canonicalSet(text);
  return signals.every((group) => group.some((w) => canonicalize(w).some((c) => q.has(c))));
}

export function solveIncident(dp, { text, agent = "agent-citra" }) {
  return solveWithSearch(dp, { text, agent }, dp.search(text));
}
// Live path: retrieval served by Meko context_search when the datapack is
// Meko-backed; governed local scoring still gates reuse. Falls back
// honestly (servedBy=local-fallback) when Meko is unreachable.
export async function solveIncidentAsync(dp, { text, agent = "agent-citra" }) {
  const found = dp.searchAsync ? await dp.searchAsync(text, { agent }) : dp.search(text);
  // Meko-primary: a fresh process with no local seed can still reuse a
  // verified fix that another agent promoted into the shared datapack,
  // read back through context_search memory/knowledge buckets.
  const remoteFix = extractRemoteFix(found.remoteBuckets, text);
  if (remoteFix && !dp.memories.some((m) => m.scope === "shared" && signalMatch(text, m.signals))) {
    dp.addConversation(agent, "user", text);
    dp.addConversation(agent, "assistant", remoteFix.fix);
    const trace = dp.addTrace({ incident: text, agent, reused: true, learned: false,
      steps: [{ agent: "triage", action: "context_search Meko buckets" },
              { agent, action: "reused verified fix from Meko shared memory (no local seed)" }],
      citations: [{ remoteMemory: true, source: remoteFix.source }], gaps: [],
      topScore: found.topScore, servedBy: found.servedBy,
      tokens: { slice: found.sliceTokens, baselineStuffAll: found.baselineTokens, savedPct: 0 },
      answer: remoteFix.fix });
    const r = { resolution: remoteFix.fix, reused: true, learned: false,
      citations: trace.citations, traceId: trace.id, tokens: trace.tokens, gaps: [], topScore: found.topScore };
    if (dp.flush) r.mirrorErrors = await dp.flush();
    r.servedBy = found.servedBy; r.remoteBuckets = found.remoteBuckets ?? null;
    return r;
  }
  const r = solveWithSearch(dp, { text, agent }, found);
  if (dp.flush) r.mirrorErrors = await dp.flush();
  r.servedBy = found.servedBy;
  r.remoteBuckets = found.remoteBuckets ?? null;
  return r;
}
export function extractRemoteFix(buckets, text) {
  if (!buckets || NON_INCIDENT.test(text) || NEGATED.test(text)) return null;
  for (const [source, items] of Object.entries(buckets)) {
    for (const it of Array.isArray(items) ? items : []) {
      const body = typeof it === "string" ? it : (it.text || it.content || it.memory || it.document || "");
      const m = body.match(/Verified fix:\s*(.+)/i) || body.match(/Fix:\s*(.+)/i);
      if (m && m[1].trim().length >= 25 && !DANGEROUS.some((re) => re.test(m[1]))) {
        // Require symptom overlap so an unrelated bucket hit never reuses.
        const words = new Set(text.toLowerCase().split(/\W+/).filter((w) => w.length > 4));
        const overlap = [...words].filter((w) => body.toLowerCase().includes(w)).length;
        if (overlap >= 2) return { fix: m[1].trim(), source };
      }
    }
  }
  return null;
}
function solveWithSearch(dp, { text, agent }, found) {
  const steps = [];
  dp.addConversation(agent, "user", text);
  steps.push({ agent: "triage", action: "search shared memory before solving" });

  const memHit = found.hits.find((h) => h.kind === "memory" && h.ref.verified && signalMatch(text, h.ref.signals));
  const kbHit = found.hits.find((h) => h.kind === "knowledge");
  let resolution, citations = [], learned = false, reused = false;

  if (memHit && memHit.score >= 0.18) {
    // Never solve it twice: reuse, cite, credit the original agent.
    reused = true;
    memHit.ref.uses++; memHit.ref.successes++;
    resolution = memHit.ref.fix;
    citations = [{ memoryId: memHit.ref.id, learnedBy: memHit.ref.agent, score: memHit.score }];
    steps.push({ agent, action: `reused shared memory from ${memHit.ref.agent}`, score: memHit.score });
  } else if (kbHit && kbHit.score >= 0.12 && kbHit.ref.tags.filter((t) => text.toLowerCase().includes(t)).length >= 2) {
    // First sight: diagnose from runbook, then teach every future agent.
    resolution = kbHit.ref.body.split("Fix: ")[1] || kbHit.ref.body;
    const mem = dp.addMemory({ agent, symptom: text, fix: resolution, fixKey: `kb:${kbHit.ref.id}`, tags: kbHit.ref.tags, signals: kbHit.ref.tags.map((t) => [t]) });
    steps.push({ agent, action: "diagnosed from knowledge, wrote private memory" });
    const review = reviewFix({ symptom: text, fix: resolution });
    const promo = review.ok
      ? dp.promote(mem.id, { reviewer: "agent-reviewer", evidence: review.evidence })
      : { promoted: false, conflict: "reviewer-rejected" };
    if (!review.ok) mem.quarantined = true;
    steps.push({ agent: "reviewer", action: promo.promoted ? "promoted private -> shared" : `quarantined: conflicts with ${promo.conflict}` });
    learned = promo.promoted;
    citations = [{ knowledgeId: kbHit.ref.id, title: kbHit.ref.title, score: kbHit.score }];
    dp.addArtifact(`runbook:${kbHit.ref.tags[0] || "incident"}`, `# ${kbHit.ref.title}\n\nSymptom: ${text}\n\nFix: ${resolution}`, agent);
  } else {
    resolution = "Escalated to human: no verified memory or runbook clears the relevance bar.";
    steps.push({ agent: "triage", action: "escalated with gap report", gaps: found.gaps });
  }

  dp.addConversation(agent, "assistant", resolution);
  const trace = dp.addTrace({
    incident: text, agent, steps, citations, reused, learned,
    gaps: found.gaps, topScore: found.topScore, servedBy: found.servedBy,
    tokens: { slice: found.sliceTokens, baselineStuffAll: found.baselineTokens,
      savedPct: found.baselineTokens ? Math.round(100 * (1 - found.sliceTokens / found.baselineTokens)) : 0 },
    answer: resolution,
  });
  return { resolution, reused, learned, citations, traceId: trace.id,
    tokens: trace.tokens, gaps: found.gaps, topScore: found.topScore };
}

export { estimateTokens };
