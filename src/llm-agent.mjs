// LLM agent orchestration: the governed deterministic decision runs
// first; the LLM then does real agent work around it without ever
// bypassing governance.
//   reused/learned -> LLM explains, grounded in citations.
//   escalated      -> LLM diagnoses from the retrieved slice, proposes a
//                     structured fix; deterministic reviewer + independent
//                     LLM reviewer both gate promotion. Grounded +
//                     approved = learned into shared memory. Ungrounded
//                     = private proposal pending human approval.
//                     Dangerous/vague = quarantined. Low confidence or
//                     LLM-escalate = stays escalated, honestly.
//   no key / error -> deterministic result, labelled fallback + reason.
import { solveIncidentAsync, reviewFix, deriveSignals } from "./agents.mjs";
import { resolveLlmConfig, explainResolution, llmDiagnose, llmReview, NO_KEY_REASON } from "./llm.mjs";

export function sliceForLlm(found) {
  return found.hits.map((h) => h.kind === "memory"
    ? { id: h.ref.id, kind: "memory", title: `shared memory learned by ${h.ref.agent}`,
        text: `Symptom: ${h.ref.symptom} Fix: ${h.ref.fix}` }
    : { id: h.ref.id, kind: "runbook", title: h.ref.title, text: h.ref.body });
}

export async function solveWithLlm(dp, { text, agent = "agent-citra", env = process.env, fetchImpl = fetch } = {}) {
  const found = dp.searchAsync ? await dp.searchAsync(text, { agent }) : dp.search(text);
  const base = await solveIncidentAsync(dp, { text, agent });
  const cfg = resolveLlmConfig(env);
  if (!cfg) return { ...base, llm: { mode: "deterministic-fallback", model: null, reason: NO_KEY_REASON } };

  try {
    if (base.reused || base.learned) {
      const e = await explainResolution(
        { incident: text, resolution: base.resolution, citations: base.citations,
          reused: base.reused, learned: base.learned }, env, fetchImpl);
      return { ...base, llmText: e.text,
        llm: { mode: e.mode, model: e.llm, provider: e.provider, usage: e.usage } };
    }
    // Escalated by the deterministic gate: LLM Resolver gets its turn,
    // reasoning only over the slice Triage retrieved.
    const slice = sliceForLlm(found);
    const diag = await llmDiagnose({ incident: text, slice }, { env, fetchImpl });
    const llmInfo = { mode: "llm-diagnose", model: diag.model, provider: diag.provider,
      diagnosis: diag.diagnosis, confidence: diag.confidence,
      citationsUsed: diag.citationsUsed, droppedCitations: diag.droppedCitations, usage: diag.usage };
    if (diag.escalate || !diag.proposedFix || diag.confidence < 0.6) {
      return { ...base, llm: { ...llmInfo, outcome: "llm-also-escalated" } };
    }
    const det = reviewFix({ symptom: text, fix: diag.proposedFix });
    let rev = null, revError = null;
    try { rev = await llmReview({ symptom: text, fix: diag.proposedFix, diagnosis: diag.diagnosis }, { env, fetchImpl }); }
    catch (err) { revError = err.message; }
    const grounded = diag.citationsUsed.length > 0;
    const approved = det.ok && rev?.ok === true;
    const mem = dp.addMemory({ agent, symptom: text, fix: diag.proposedFix,
      fixKey: `llm:${agent}`, tags: ["llm-proposal"],
      signals: deriveSignals(text, diag.proposedFix),
      evidence: [`LLM diagnosis (${diag.model}, confidence ${diag.confidence}): ${diag.diagnosis}`] });
    let learned = false, outcome;
    if (!det.ok) { mem.quarantined = true; outcome = "quarantined-reviewer-rejected"; }
    else if (grounded && approved) {
      const promo = dp.promote(mem.id, { reviewer: "agent-reviewer", evidence: [
        ...det.evidence, `LLM reviewer approved: ${rev.reasons.join("; ") || "ok"}`,
        `grounded in slice citations: ${diag.citationsUsed.join(", ")}`] });
      learned = promo.promoted;
      outcome = learned ? "learned-shared" : `quarantined-conflict:${promo.conflict}`;
      if (!learned) mem.quarantined = true;
    } else {
      // Ungrounded, unreviewed, or reviewer-rejected: stays private.
      // A human can approve it later; no other agent will reuse it yet.
      outcome = !grounded ? "private-pending-human-approval-ungrounded"
        : revError ? "private-pending-human-approval-reviewer-unavailable"
        : "private-pending-human-approval-reviewer-rejected";
    }
    const trace = dp.addTrace({ incident: text, agent, reused: false, learned,
      steps: [
        { agent: "triage", action: "deterministic gate escalated; slice handed to LLM Resolver" },
        { agent, action: `LLM diagnosis (${diag.model}) confidence ${diag.confidence}, grounded=${grounded}` },
        { agent: "reviewer", action: `deterministic=${det.ok} llm=${rev ? rev.ok : "unavailable"} -> ${outcome}` },
      ],
      citations: diag.citationsUsed.map((id) => ({ sliceId: id })),
      gaps: base.gaps, topScore: base.topScore, servedBy: base.servedBy ?? dp.backend,
      tokens: base.tokens, answer: learned ? diag.proposedFix : base.resolution });
    if (dp.flush) await dp.flush();
    return { ...base, learned,
      resolution: learned ? diag.proposedFix : base.resolution,
      citations: learned ? [{ llmProposal: true, model: diag.model, groundedIn: diag.citationsUsed }] : base.citations,
      traceId: trace.id, proposalMemoryId: mem.id,
      llm: { ...llmInfo, outcome, deterministicReview: det, llmReview: rev, llmReviewError: revError } };
  } catch (err) {
    // LLM failure never breaks the governed answer; it is reported.
    return { ...base, llm: { mode: "deterministic-fallback", model: cfg.model,
      provider: cfg.provider, reason: `LLM call failed: ${err.message}` } };
  }
}
