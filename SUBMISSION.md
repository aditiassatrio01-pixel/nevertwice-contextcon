# ContextCon submission packet — NeverTwice

- Event: ContextCon: Remember Everything (Yugabyte, HackerEarth) — https://www.hackerearth.com/lp/challenges/contextcon
- Theme: 02 Agentic Support "Never Solve It Twice" (+ traces 07, token method 08)
- Prizes: $4,000 / $2,500 / $1,500 / $1,000 shared-memory / $1,000 people's choice
- Deadline: 17 Jan 2027 23:59 PT = 18 Jan 2027 14:59 WIB. Judging 18–24 Jan, finalists live demo, winners Feb 2027.
- Rules verified 18 Dec 2026 on official page: free, solo or team 1–4, 18+, worldwide, Meko required as context layer, any model/MCP client. Submit: demo video <5 min + public GitHub repo with setup + optional docs/metrics. Registration needs name, email, company, LinkedIn, GitHub.
- Rubric: Use of Meko 30 / Impact 25 / Technical 20 / Innovation 15 / Presentation 10.

## Done locally (18 Dec 2026)
- Working app, zero deps: `npm start`, `npm run demo`, `npm run benchmark`, tests 26/26.
- Benchmark: 61/61 paraphrase reuse (11 topics), 0/20 false-reuse, blind 8/8, held-out everyday 21/22 (was 4/22), 84% token saving. External postmortems (26 incidents) governed: recall 66/78, precision 84.6%, false-reuse 6/52, wrong-fix 6/78; retrieval-only recall 41/78, precision 97.6%, false-reuse 1/52.
- LLM agent (OpenAI-compatible, free tiers) + Slack/Discord/GitHub/Alertmanager intake with signature verification; LLM live proof pending a free key in env.
- README with architecture + honest Meko status.

## Remaining before submit (needs parent/browser + user)
1. ~~Register on HackerEarth~~ DONE 18 Dec 2026. ~~Provision free Meko datapack~~ DONE (`meko_default_datapack`, FREE tier).
2. Create Meko API key in portal (Settings > API Keys, browser parent — key shown once, never in chat), run `MEKO_API_KEY=... npm run meko:verify`, paste evidence (no key) into README/GATE.
3. ~~Push public GitHub repo~~ DONE: https://github.com/aditiassatrio01-pixel/nevertwice-contextcon (push latest local commits before submit).
4. ~~Record demo video <5 min~~ DONE locally: video/nevertwice-demo-v2.mp4 (110.7s, VO); upload public (YouTube unlisted) and paste link in form.
5. Re-check Meko semantic context_search read-back (indexing lag on 18 Dec) via connector; seed datapack with 11 verified memories if empty.
6. Submit on HackerEarth before deadline after bos preview; gate re-check panel v4.
