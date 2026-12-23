# Gate juri — NeverTwice (18 Dec 2026, v1)

Panel 2 juri ketat, verifikasi sendiri (test/benchmark/demo dijalankan juri):
- Juri 1: sekarang **4,0/10**, skenario Meko live+video+repo publik **6,1/10**, peluang 5 pemenang ~3–7%.
- Juri 2: sekarang **4,2/10**, skenario sama **6,5/10**.
- **Di bawah gate 8/10 — TIDAK submit apa adanya.** Deadline masih 18 Jan 2027 14:59 WIB, jadi ini v1, bukan final.

Kelemahan penahan skor (sepakat dua juri): Meko belum live (rubrik 30%, syarat wajib), agen deterministik tanpa LLM, corpus/benchmark kecil & sirkular, belum registrasi/video/repo publik.

## Sudah diperbaiki setelah penilaian juri (malam yang sama)
- Signal gate anti false-reuse: benchmark kini 10/10 paraphrase **dan 0/3 near-miss negatif** (sebelumnya 3/3 salah reuse — ketahuan dari probe sendiri).
- Reviewer benar-benar menolak fix berbahaya/vague (test baru, total 9/9).
- Skor relevansi di-clamp ≤1. README disinkronkan (10/10, 148 vs 1084, 86%).
- MekoDatapack me-mirror kelima bagian konteks (conversation/memory/knowledge/promote/artifact/trace) + `searchAsync` mencoba `context_search` Meko dengan fallback jujur `servedBy`.
- XSS di UI ditutup (escape output). Repo git lokal dibuat (2 commit).

## Jalur ke 8/10 (estimasi juri 2: ~8,1 bila semua beres)
1. Registrasi HackerEarth + datapack Meko gratis (butuh browser parent + data user: nama/email/company/LinkedIn/GitHub), jadikan Meko primary bukan mirror, buktikan di video.
2. Satu LLM agent nyata (model gratis) reasoning dari slice + sitasi; reviewer terpisah yang bisa menolak.
3. Benchmark jujur 50–100 insiden, paraphrase buta + negasi, laporkan precision/false-reuse.
4. Repo publik GitHub + video demo <5 menit (skrip siap di VIDEO-SCRIPT.md).
5. Nilai ulang panel sebelum submit; submit hanya ≥8/10 atau override eksplisit bos.

## v2 (18 Dec 2026 malam, setelah registrasi)
- HackerEarth ContextCon terdaftar; akun Meko gratis + datapack `meko_default_datapack` jadi.
- Adapter Meko ditulis ulang ke kontrak MCP resmi (docs.mekodata.ai): context_search buckets, conversation_create/add_message, memory_add/promote, knowledgebase_upload_document presigned, artifact_put. Test kontrak mock 11/11.
- Benchmark diperluas: 46 paraphrase 46/46, negatif 0/15 false-reuse, slice 151 vs 1084 (86%).
- LLM voice opsional OpenAI-compatible, hanya rephrase ber-sitasi.
- Sisa: API key Meko dari portal (browser parent) -> `npm run meko:verify` live; repo publik; video <5 mnt; nilai ulang panel.

## Panel v2 (18 Dec 2026 malam)
- Juri 1: sekarang 4,5/10; live+repo+video 6,2/10.
- Juri 2: sekarang 4,1/10; skenario sama 5,5/10. Temuan: Meko mirror bukan primary, PII mirror mentah, LLM dead code, benchmark sirkular.
- Perbaikan setelah panel: reuse Meko-primary dari bucket context_search (proses fresh tanpa seed lokal), LLM terhubung ke server, redaksi PII sebelum mirror, seed remote opt-in (anti duplikat), blind probe jujur 2/8 (sinonim miss lokal -> escalate aman, negasi terblokir), VIDEO-SCRIPT angka diperbarui.
- Tetap di bawah gate 8/10. Jalur: API key -> meko:verify live + read-back lintas proses, repo publik, video, LLM nyata di demo, nilai ulang.

## Panel v3 (18 Dec 2026 23:17 WIB, Meko live tulis + video)
- Juri 1: 5,1/10. Juri 2: 5,0/10, skenario repo publik+semantic hijau+VO 6,6/10.
- Video demo 2:50 caption tanpa VO jadi; semantic context_search masih kosong (indexing lag, memory_get_all total 1).
- Repo publik belum ada: GitHub App 403 create_repository. Perlu bos buat repo publik kosong nevertwice-contextcon, lalu push.
- README disinkronkan + default datapack UUID setelah panel. Tetap di bawah gate 8, jangan submit.

## Panel v4 (23 Dec 2026 malam, semantic layer + 11 topik)
- Juri 1: 5,4/10 sekarang, skenario push+upload+semantic hijau+submit ~6,4/10. Top100 ~40% bila submit, 5 pemenang 3-6%.
- Juri 2 skeptis: 4,8/10, skenario beres ~6,0, +LLM nyata+benchmark eksternal ~6,9. Probe buta juri sendiri cuma 2/8 (sinonim overfit ke benchmark sendiri). Top100 35-55%, pemenang 2-5%.
- Gate 8,5 TIDAK realistis (<15%) tanpa: LLM agent nyata, Meko semantic terbukti end-to-end di video, benchmark eksternal, integrasi nyata. Rekomendasi: kejar top100/shared-memory dengan gate sadar ~7,0 atau investasi LLM+Meko dulu.
- README angka sudah disinkronkan 61/61 setelah panel. Belum submit, menunggu preview bos.

## v5 upgrade (23 Dec 2026 malam, perintah bos: kejar gate 9,5)
- Semantic overfit diperbaiki: concept groups sinonim umum + stemming + embedding TF-IDF word/bigram/char-ngram, reuse gate dua jalur (signal / embedding+margin). Held-out bahasa sehari-hari baru: 4/22 -> 21/22, false-reuse 0/12. Benchmark 61/61 0/20, blind 8/8, token saving 84% (slice 210 vs 1332).
- External postmortem (commit paralel e7a15e0) dengan semantic baru: retrieval-only recall 34/36 prec 60,7% false 20/24; governed recall 33/36 prec 78,6% false 9/24 wrong-fix 0 (sebelumnya 27/36, 81,8%, 6/24 — recall naik, precision turun sedikit, dilaporkan apa adanya).
- LLM agent nyata: OpenAI-compatible (OpenRouter/Groq/Gemini free tier / LLM_* generik), explain+diagnose+review ter-governance, sitasi divalidasi, ungrounded -> private pending human, dangerous -> quarantine, tanpa key/error -> deterministic-fallback berlabel. BELUM terverifikasi live: tidak ada key LLM di env VM saat pengerjaan; jalur dibuktikan mock-fetch test. Perlu key gratis bos/parent untuk bukti live + video.
- Integrasi nyata: intake /api/incidents idempotent + webhook Slack (slash+events, v0 HMAC), Discord interactions (Ed25519), GitHub issues, Alertmanager; outbound Slack Block Kit + Discord embed; /api/capabilities jujur. Test 26/26.
- Gate 9,5 TIDAK diklaim tercapai: panel v4 bilang 8,5 saja tidak realistis tanpa LLM nyata terbukti live + Meko semantic end-to-end di video + benchmark eksternal. Sekarang LLM+integrasi+benchmark eksternal ada di kode, tapi bukti live LLM, Meko semantic read-back, push repo, dan video baru belum. Nilai ulang panel wajib sebelum submit; jangan submit di bawah gate tanpa override bos.

## Panel v5 (23 Dec 2026 malam, upgrade LLM+integrasi+benchmark eksternal)
- Upgrade: LLM agent OpenAI-compatible + webhook/Slack/Discord intake, semantic anti-overfit, benchmark eksternal 12 postmortem nyata (governed recall 91,7%, precision 78,6%, false-reuse 9/24), test 26/26, internal 61/61.
- Juri 1: 6,4/10. Juri 2 skeptis probe buta: 5,9/10.
- Target bos 9,5 TIDAK tercapai, tidak realistis tanpa bukti Meko semantic live end-to-end (connector 403 di sandbox, parent cek), pengguna nyata, LLM terbukti di video. TIDAK submit di bawah 9,5 sesuai perintah bos.

## v6 benchmark eksternal + false-reuse (23 Dec 2026 malam)
- Corpus eksternal 12 -> 26 insiden postmortem nyata (tambah Knight 2012, DynamoDB 2015, Kinesis 2020, Azure 2018, OVH 2021, Rogers 2022, BA 2017, left-pad 2016, Salesforce 2019, Dyn 2016, Akamai 2021, Roblox 2021, OpenAI 2024, CenturyLink 2020), parafrase sendiri, 78 paraphrase + 52 negatif, ditulis sebelum run pertama corpus baru.
- Baseline gate lama di corpus 26: governed recall 67/78 (85,9%), precision 73,6%, false-reuse 18/52 (34,6%), wrong 6; retrieval-only recall 69/78, precision 54,8%, false 48/52 (jalur signal lemah lolos untuk signals=null — strawman).
- Perbaikan gate (src/agents.mjs): scope/severity context (healthy-assertion tanpa severe -> blokir; perf-only hanya reuse memori lag via signal; limited-scope noun menaikkan bar sim>=0,12 kecuali signal kuat), ranking bukti terbaik (sim+bonus signal) bukan first-by-score, signals=null tidak lolos jalur signal lemah (embedding bar sama), LLM-learned memory deklarasi signals saat learn-time (deriveSignals). Ekspansi kosakata ops di semantic DICOBA dan DITOLAK data: governed wrong 6->13, precision turun — di-revert.
- Hasil gate baru corpus 26: governed recall 66/78 (84,6%, -1), precision 84,6%, false-reuse 6/52 (11,5%), wrong 6; retrieval-only recall 41/78 (52,6%), precision 97,6%, false 1/52, wrong 0. Token slice 288 vs 2684 (89%).
- Regresi: test 27/27, internal 61/61 0/20, heldout 21/22 0/12, blind 8/8. Caveat tetap: paraphrase/negatif satu penulis, signal governed same-author (upper bound), negatif near-miss memang bergaya limited/mild sehingga gate scope terbantu gaya itu. Gate 9,5 TIDAK diklaim; tidak submit/push.

## v6 upgrade (23 Dec 2026 malam, perintah bos lanjut upgrade jangan submit)
- LLM live terbukti free: gemma-4-31b diagnose governed (escalate benar, cost 0), nemotron explain ber-sitasi. LLM-LIVE.md + scripts/llm-live-proof.mjs. Grounded diagnose->learned live masih pending window non-429.
- Benchmark eksternal 12->26 postmortem, scope/severity gate: governed recall 84,6% precision 84,6% false-reuse 6/52 (11,5%), token saving 89%. Test 27/27, internal 61/61 0/20.
- .gitignore aman push (zip/mp4/deck/env.* dikecualikan).
- Meko semantic live: connector custom.meko 403 dari sandbox subagent (terverifikasi ulang) — parent wajib seed 11 memori + context_search + read-back lintas proses.
- Video v3: builder berhenti security notice, butuh persetujuan bos spesifik ffmpeg/edit/git lokal. Repo publik masih versi lama, push belum.
- Estimasi gate v6 ~6,5-7,0 (panel independen terhalang notice, belum nilai ulang resmi). Target 9,5 belum tercapai. TIDAK submit.
