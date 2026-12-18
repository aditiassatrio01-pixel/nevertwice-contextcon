# NeverTwice demo v2 — motion graphic + VO (18 Dec 2026)
- File: ../nevertwice-demo-v2.mp4 — 110.7s, 1280x720@30, H.264+AAC, 14MB (<5min rule OK)
- 8 animated scenes (PIL renderer render_motion.py): duplicate-incident hook + kinetic title, 4 agents orbiting Meko datapack, paraphrase->REUSED stamp + real UI screenshot, learn flow, governance shield/quarantine, honest escalation, animated benchmark counters/bars, 5-context-parts orbit close.
- English VO per scene (vo/vo1-8.mp3, synced to scene durations), synth backing track (make_music.py, regenerated on demand), loudnorm measured on final MP4: -16.12 LUFS, TP -3.39 dBTP.
- QA: contact sheet qa/contact-final.png, per-scene audio mean volume -19.1..-17.5 dB (VO present every scene).
- Rebuild: python3 render_motion.py render; python3 make_music.py; mux VO at vo-starts.txt delays + music, loudnorm two-pass.
