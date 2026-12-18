# ContextCon submission packet — NeverTwice

- Event: ContextCon: Remember Everything (Yugabyte, HackerEarth) — https://www.hackerearth.com/lp/challenges/contextcon
- Theme: 02 Agentic Support "Never Solve It Twice" (+ traces 07, token method 08)
- Prizes: $4,000 / $2,500 / $1,500 / $1,000 shared-memory / $1,000 people's choice
- Deadline: 17 Jan 2027 23:59 PT = 18 Jan 2027 14:59 WIB. Judging 18–24 Jan, finalists live demo, winners Feb 2027.
- Rules verified 18 Dec 2026 on official page: free, solo or team 1–4, 18+, worldwide, Meko required as context layer, any model/MCP client. Submit: demo video <5 min + public GitHub repo with setup + optional docs/metrics. Registration needs name, email, company, LinkedIn, GitHub.
- Rubric: Use of Meko 30 / Impact 25 / Technical 20 / Innovation 15 / Presentation 10.

## Done locally (18 Dec 2026)
- Working app, zero deps: `npm start`, `npm run demo`, `npm run benchmark`, tests 11/11.
- Benchmark: 46/46 paraphrase reuse, 0/15 false-reuse, 86% token saving vs stuff-all.
- README with architecture + honest Meko status.

## Remaining before submit (needs parent/browser + user)
1. ~~Register on HackerEarth~~ DONE 18 Dec 2026. ~~Provision free Meko datapack~~ DONE (`meko_default_datapack`, FREE tier).
2. Create Meko API key in portal (Settings > API Keys, browser parent — key shown once, never in chat), run `MEKO_API_KEY=... npm run meko:verify`, paste evidence (no key) into README/GATE.
3. Push public GitHub repo.
4. Record demo video <5 min per VIDEO-SCRIPT.md, upload public.
5. Submit on HackerEarth before deadline; gate re-check after live Meko + video.
