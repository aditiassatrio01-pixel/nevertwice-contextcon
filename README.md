# NeverTwice — agents that never solve it twice

**ContextCon: Remember Everything (Yugabyte × HackerEarth), Theme 02 — Agentic Support: "Never Solve It Twice"**, with decision traces (Theme 07) and measured token savings (Theme 08 method).

Four agents — Triage, Resolver, Reviewer, Auditor — share **one governed Meko datapack**. What one agent learns, every agent reuses, with a citation to who learned it, a trace explaining why, and a token bill that shrinks instead of growing.

## The loop

1. **Search before solving.** Triage queries shared memory + knowledge and gets a relevance-scored slice, plus a *gap report* naming what context is missing.
2. **Reuse with citation.** A verified shared memory above the bar is applied directly — the answer names the memory and the agent who learned it. No agent re-derives a known fix.
3. **Learn on first sight.** A novel incident is diagnosed from runbooks, written as a *private* memory, and only promoted to *shared* after Reviewer evidence, PII redaction, and a conflict check. The Reviewer actually inspects fixes — dangerous ones ("just disable signature verification") are rejected/quarantined, never silently shared.
4. **Escalate honestly.** Nothing above the bar → human escalation with the gap report. The system never guesses.
5. **Trace everything.** Every decision records steps, citations, scores, which backend served it, and slice-vs-stuff-all token counts. "Why did the agent do that?" is one trace read.
6. **Learn from reuse.** Successful reuses boost a memory's future relevance; stale memories decay.

## Measured (reproduce it)

```
npm test            # 13/13 (incl. mocked-Meko MCP contract + blind synonym tests)
npm run demo        # reuse -> learn -> reuse -> escalate
npm run benchmark   # held-out paraphrases
```

Benchmark on **61 held-out paraphrases across 11 incident topics** (different words, same root cause, solved by a different agent than the one who learned it): **61/61 correct reuse, 0/20 false reuse on near-miss negatives** (similar words, different root cause — signal + non-incident gates block keyword-only matches), **avg slice 183 tokens vs 1332 stuff-all baseline = 86% fewer tokens at equal quality.** Synonym-heavy blind probe (`npm run benchmark:blind`): **8/8** via deterministic semantic canonicalization (`src/semantic.mjs`); Meko `context_search` is the production semantic path. Honest caveat: corpus and paraphrases are synthetic and self-authored; an external postmortem benchmark is the next credibility step.

## Run

```
npm start           # http://localhost:4173  (zero dependencies, Node >= 20)
```

## Using real Meko

The datapack interface (`src/datapack.mjs`) has two backends with identical semantics — conversations, private→shared memory, knowledge, versioned artifacts, decision traces:

- **Local** (default): runs anywhere, no account, for judges and offline demo.
- **Meko** (real MCP, contracts per docs.mekodata.ai/reference/mcp-server): set `MEKO_API_KEY` (cloud.mekodata.ai → Settings → API Keys) and optionally `MEKO_MCP_URL` (default `https://mcp.mekodata.ai/mcp`) / `MEKO_DATAPACK_ID` (default `meko_default_datapack`). Retrieval is served by Meko `context_search` (memory / knowledge_base / conversation buckets); conversations go through `conversation_create` + `conversation_add_message`, memories through `memory_add` then governed `memory_promote` (private → shared), runbooks through `knowledgebase_upload_document` (presigned upload), artifacts through `artifact_put`, decision traces as auditor memories. Mirror failures are recorded, never swallowed.
- **Optional LLM voice**: any OpenAI-compatible endpoint via `LLM_BASE_URL`/`LLM_API_KEY`/`LLM_MODEL` rephrases the governed resolution with citations only — it cannot invent a fix, and without a key the deterministic text is used (no fake AI).

```
MEKO_API_KEY=mko_tkn_... npm run meko:verify   # live proof against your datapack
```

Blind probe (`npm run benchmark:blind`): synonym-only phrasings avoiding the signal vocabulary resolve locally through semantic canonicalization (credentials→secret, billed a pair of times→charged twice, handset/trust validation→mobile/certificate), negations still blocked, zero false reuse. In the live path a fresh process with no local seed reuses verified fixes read back from Meko `context_search` buckets.

> Honest status (23 Dec 2026): public repo live; demo video v2 (110s, VO) recorded; HackerEarth ContextCon registration done; free Meko account + `meko_default_datapack` provisioned. Adapter implements the documented MCP contracts and is covered by mocked-contract tests; live verification done 18 Dec 2026 (see MEKO-LIVE.md): authenticated MCP, memory_add/promote and memory_get_all read-back on the real datapack; semantic context_search indexing was still lagging at last check and is re-checked before submit. The trace's `servedBy` field always states which backend actually answered — no fake "powered by" claims.

## Architecture

```
incident ─> Triage ──search──> ┌─ shared memory (verified, cited) ─┐
                               ├─ knowledge runbooks               ├─> Resolver ─> answer + citation
                               └─ gap report (what's missing)      ┘        │
   novel fix ─> private memory ─> Reviewer gate (evidence+PII+conflict) ─> shared memory
   every step ─> Auditor decision trace (steps, scores, tokens, backend)
```

## Why this wins on the rubric

- **Use of Meko (30%)** — all five context parts used as designed: conversations, private→shared memory with governed promotion, knowledge, versioned artifacts (runbooks), decision traces; one datapack shared by four agents.
- **Impact (25%)** — support/incident teams re-solve known problems daily; reuse-with-citation is directly deployable.
- **Technical (20%)** — working demo, tests, benchmark, conflict quarantine, PII redaction, staleness decay, honest escalation.
- **Innovation (15%)** — governance as the product: promotion gates + quarantine + gap reports, not just "RAG but shared".
- **Presentation (10%)** — live UI showing reuse/learn/escalate and token savings per decision.

All incident data is synthetic. No real customer data anywhere.
