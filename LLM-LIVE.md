# LLM live proof — 23 Dec 2026 malam WIB

Free models via OpenRouter connector helper (key held by connector,
never in repo/env). Script: `scripts/llm-live-proof.mjs` shims fetch
so the real `solveWithLlm` pipeline runs against a live model.

## Diagnose (live, governed)
- Model `google/gemma-4-31b-it:free`, cost 0, 373 tokens.
- Incident: "checkout page throws 502 whenever the payment gateway
  times out, users see a blank screen"
- LLM diagnosis: slice does not contain 502/gateway-timeout info,
  confidence 0, citationsUsed [] → outcome `llm-also-escalated`.
  Correct governed behaviour: no invented fix, escalated to human.

## Explain (live, grounded)
- Model `nvidia/nemotron-3-ultra-550b-a55b:free`, cost 0, 115 tokens.
- Output cited [mem_x] and added no steps beyond the resolution.

## Honest limits
- Free upstream pools rate-limit (HTTP 429) intermittently:
  glm-5.3:free and a second gemma call both 429'd; pipeline fell
  back to labelled deterministic-fallback, never pretending.
- A grounded diagnose→review→learned live run is still pending a
  non-rate-limited window; retry script with OPENROUTER_MODEL set.
