# Meko live verification — 18 Dec 2026 23:08 WIB

Route: Muse custom connector `custom.meko` (Secure Vault API key, bearer header,
host `mcp.mekodata.ai`). The key value was never displayed, copied to a file, or
put in an environment variable. Helper:
`~/workspace/custom-connectors/custom.meko/bin/client.py`.

Verified live against the real account and datapack:

1. `list-tools` — authenticated, 49 tools returned.
2. `conversation_create` — conversation `e9da2da9a4fa4348bcab7a29b784074d`
   titled "NeverTwice ContextCon verify".
3. `datapack_list` — 1 datapack, `meko_default_datapack`,
   UUID `8b587652-1a3c-498e-83da-fffea4ae83c0`, grant owner,
   owner Aditias Satrio Putra (aditiassatrio01@gmail.com), created 18 Dec 2026.
4. `context_search` (before seeding) — buckets knowledge_base/memory/conversation
   all empty, match_quality low, honest no-match hint. No guessing.
5. `memory_add` — verified webhook fix written by agent-triage,
   memory id `3772da86-51df-4c3d-84f8-b3504d3068a5`, event ADD.
6. `memory_promote` — inserted_ids contains the memory id (private to shared).
7. `memory_get_all` promoted=true — total 1, the promoted memory read back live
   with agent_id, data, promoted_to_kb_at and promoter identity.

Honest limitation: `context_search` and `memory_search` still returned empty
about a minute after promotion (semantic indexing lag or match floor), while
`memory_get_all` proved the promoted memory exists. Re-check semantic
read-back later; do not re-add duplicates. `npm run meko:verify` still needs a
raw MEKO_API_KEY in env and was not run; the connector route above is the
verified live path and keeps the key in Secure Vault.

Local tests: 11/11 pass.

## Semantic read-back re-check — 18 Dec 2026 23:12 WIB

Via `custom.meko` helper, reusing conversation
`e9da2da9a4fa4348bcab7a29b784074d` and datapack UUID
`8b587652-1a3c-498e-83da-fffea4ae83c0`. No memory was re-added (no duplicate).

- `context_search` (paraphrase: payment callbacks failing signature check
  after secret change) — knowledge_base/memory/conversation all empty,
  `match_quality: low`.
- `context_search` (exact promoted text, force_source=memory) — memory
  still empty, `match_quality: low`.
- `memory_search` (webhook signature mismatch dual-accept) — results [].
- `memory_get_all` promoted=true — total still 1, id
  `3772da86-51df-4c3d-84f8-b3504d3068a5`, promoted 2026-12-18T16:08:40Z.

Conclusion: promoted memory exists and is listable, but semantic search
read-back had still not indexed it ~4 minutes after promotion. Raw evidence:
`video/meko-context_search.json`, `video/meko-context_search-exact.json`,
`video/meko-memory_search.json`, `video/meko-memory_get_all.json`.

## Demo video

`video/nevertwice-demo.mp4` — 170s (2:50), 1280x720, h264+aac, 4.5MB.
Real local UI screenshots (headless Chrome driving localhost app:
REUSED webhook 189 vs 1084, LEARNED DB pool, REUSED pool, ESCALATED)
plus governance/benchmark/Meko-honest-status slides, burned captions,
soft generated pad audio (no TTS voice available in VM). Frame QA:
`video/qa-contact-sheet.png` (11 timestamps, all scenes correct; first
render had a black opening scene from the fade filter — re-rendered
without it and re-verified).
