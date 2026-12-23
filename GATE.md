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
