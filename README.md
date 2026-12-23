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
npm test            # 27/27 (Meko MCP contract, semantic, LLM agent, integrations, server)
npm run demo        # reuse -> learn -> reuse -> escalate
npm run benchmark   # held-out paraphrases (synthetic corpus)
npm run benchmark:external  # 26 real public postmortems, held-out tickets
npm run benchmark:heldout   # everyday-language paraphrases (anti-overfit probe)
```

Benchmark on **61 held-out paraphrases across 11 incident topics** (different words, same root cause, solved by a different agent than the one who learned it): **61/61 correct reuse, 0/20 false reuse on near-miss negatives** (similar words, different root cause — signal + non-incident gates block keyword-only matches), **avg slice 210 tokens vs 1332 stuff-all baseline = 84% fewer tokens at equal quality.** Synonym-heavy blind probe (`npm run benchmark:blind`): **8/8**. Everyday-language held-out probe (`npm run benchmark:heldout`, paraphrases avoiding seed wording — the previous semantic layer scored 4/22 here): **21/22 correct reuse, 0/12 false reuse**, via concept-group synonyms + stemming + TF-IDF embedding over word unigrams/bigrams/char 3-5-grams (`src/semantic.mjs`), with a two-path reuse gate (signal concepts, or embedding similarity with margin). Meko `context_search` is the production semantic path. Honest caveat: that corpus is synthetic and self-authored, so we also ran an external benchmark (`npm run benchmark:external`, `data/external.mjs`): **26 real public postmortems** (GitHub 2018, Cloudflare 2019/2020/2025, GitLab 2017, AWS S3/DynamoDB/Kinesis, Facebook 2021, Atlassian 2022, Fastly 2021, CrowdStrike 2024, Datadog 2023, Slack 2021, Knight Capital 2012, Azure 2018, OVH 2021, Rogers 2022, British Airways 2017, npm left-pad 2016, Salesforce 2019, Dyn 2016, Akamai 2021, Roblox 2021, OpenAI 2024, CenturyLink 2020; source URL per incident), 78 held-out ticket-style paraphrases + 52 operational near-miss negatives, fresh datapack per query. Results are deliberately not cherry-picked: **retrieval-only (TF-IDF embedding at the same bar as governed mode, no signal gate): recall 41/78 (52.6%), precision 97.6%, false-reuse 1/52, 0 wrong-fix** — a strict similarity bar is precise but misses half the recurrences. **Governed mode (root-cause signal groups as authored at learn time plus a scope/severity gate — healthy-assertion, performance-only and limited-scope tickets need stronger evidence; same-author signals, so an upper bound, not blind): recall 66/78 (84.6%), precision 84.6%, false-reuse 6/52, wrong-fix reuse 6/78**, avg slice ~288 vs 2684 stuff-all tokens (89% fewer). Governance buys back most of the recall at a measured precision cost; symptom-only tickets that never name the mechanism are the main misses and wrong-fix cases, and they escalate to a human instead of guessing. Paraphrase wording is ours (single author, not a third-party labelled set) — incidents and root causes are external, ticket text is not.

## Run

```
npm start           # http://localhost:4173  (zero dependencies, Node >= 20)
```

## Using real Meko

The datapack interface (`src/datapack.mjs`) has two backends with identical semantics — conversations, private→shared memory, knowledge, versioned artifacts, decision traces:

- **Local** (default): runs anywhere, no account, for judges and offline demo.
- **Meko** (real MCP, contracts per docs.mekodata.ai/reference/mcp-server): set `MEKO_API_KEY` (cloud.mekodata.ai → Settings → API Keys) and optionally `MEKO_MCP_URL` (default `https://mcp.mekodata.ai/mcp`) / `MEKO_DATAPACK_ID` (default `meko_default_datapack`). Retrieval is served by Meko `context_search` (memory / knowledge_base / conversation buckets); conversations go through `conversation_create` + `conversation_add_message`, memories through `memory_add` then governed `memory_promote` (private → shared), runbooks through `knowledgebase_upload_document` (presigned upload), artifacts through `artifact_put`, decision traces as auditor memories. Mirror failures are recorded, never swallowed.
- **Real LLM agent** (`src/llm.mjs`, `src/llm-agent.mjs`): any OpenAI-compatible endpoint — free tiers first (`OPENROUTER_API_KEY`, `GROQ_API_KEY`, `GEMINI_API_KEY`, or generic `LLM_API_KEY`+`LLM_MODEL`+`LLM_BASE_URL`). Three governed jobs: *explain* a reused/learned resolution grounded in citations; *diagnose* a novel incident the deterministic gate escalated, reasoning only over the retrieved slice and proposing a structured fix with citations + confidence; *review* as an independent second pass that can reject promotion. Grounded + double-reviewed proposals are learned into shared memory; ungrounded/hallucinated-citation proposals stay private pending human approval; dangerous proposals are quarantined. No key or LLM failure → deterministic result labelled `deterministic-fallback` with the reason (no fake AI). `GET /api/capabilities` reports honestly whether an LLM is configured.

```
MEKO_API_KEY=mko_tkn_... npm run meko:verify   # live proof against your datapack
```

## Integrations (real intake, not a demo form)

Incidents arrive from the tools teams already use, and answers go back in those tools' native formats (`src/integrations.mjs`, `src/server.mjs`):

- `POST /api/incidents` — generic JSON intake `{text|title+description, id}`; idempotent per `(source, externalId)`, so a redelivered webhook returns the original decision instead of solving twice.
- `POST /webhooks/slack` — slash command + Events API (`url_verification`, `app_mention`); replies as ephemeral Block Kit. Slack v0 HMAC signature verification with replay window.
- `POST /webhooks/discord` — interactions (ping + slash command, Ed25519 signature verification); replies as a Discord embed interaction response.
- `POST /webhooks/github` — `issues.opened` becomes an incident (HMAC `x-hub-signature-256`).
- `POST /webhooks/alertmanager` — firing alerts become incidents (one per alert, resolved alerts ignored).
- Outbound: Slack Block Kit + Discord embed formatters with citation/tokens/trace; posted to `SLACK_WEBHOOK_URL` / `DISCORD_WEBHOOK_URL` when configured, delivery result reported per channel.
- Signature secrets unset → intake accepted but labelled `verified:false`; `NEVERTWICE_REQUIRE_SIGNATURE=1` rejects unverified intake with 401.

In the live Meko path a fresh process with no local seed reuses verified fixes read back from Meko `context_search` buckets.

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

Demo incident data is synthetic; the external benchmark paraphrases public postmortems in our own words with sources cited. No real customer data anywhere.
