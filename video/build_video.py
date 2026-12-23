from PIL import Image, ImageDraw, ImageFont
import textwrap, math, wave, struct, os
V="/home/hatch/workspace/contextcon-nevertwice/video/"
W,H=1280,720; BG=(11,16,32); CARD=(20,27,51); LINE=(38,50,92); TX=(232,236,248); MUT=(159,176,216); GRN=(94,234,160); AMB=(255,209,102); BLU=(91,140,255); RED=(255,120,120)
def F(s,b=True): return ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf" if b else "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",s)
def slide(name,kicker,title,lines):
 im=Image.new("RGB",(W,H),BG); d=ImageDraw.Draw(im)
 d.rounded_rectangle([60,48,1220,600],18,fill=CARD,outline=LINE,width=2)
 d.text((100,82),kicker,font=F(22),fill=BLU)
 y=122
 for t in textwrap.wrap(title,38): d.text((100,y),t,font=F(46),fill=TX); y+=56
 y+=14
 for txt,col,sz in lines:
  for t in textwrap.wrap(txt,72): d.text((100,y),t,font=F(sz,False),fill=col); y+=sz+12
  y+=8
 im.save(V+name); return name
slide("slide-title.png","CONTEXTCON · THEME 02 — NEVER SOLVE IT TWICE","NeverTwice",[
 ("Yesterday, agent Ana fixed a webhook outage.",TX,30),
 ("Today, a different agent gets the same problem — in different words.",TX,30),
 ("Watch it not solve it twice.",GRN,32),
 ("Four agents. One governed Meko datapack. Citations, traces, measured token savings.",MUT,24)])
slide("slide-governance.png","GOVERNANCE — REVIEWER GATE","Dangerous fixes never get shared",[
 ("Injected fix:  “Disable signature verification entirely”",RED,28),
 ("→ Reviewer rejects / quarantines it. The original verified fix is still served.",GRN,28),
 ("Promotion gate: evidence check + conflict check + PII / secret redaction",TX,26),
 ("Private memory → reviewer approval → shared memory. Nothing silently shared.",MUT,24),
 ("Covered by tests: conflicting-fix quarantine, dangerous-fix rejection, redaction.",MUT,22)])
slide("slide-benchmark.png","MEASURED — REPRODUCE IT: npm run benchmark","61 / 61 paraphrases reused",[
 ("11 incident topics, held-out paraphrases, solved by a different agent",TX,26),
 ("0 / 20 false reuse on near-miss negatives",GRN,30),
 ("210 tokens avg slice  vs  1,332 stuff-all baseline  =  84% fewer tokens",AMB,28),
 ("Everyday-language held-out: 21/22 reused, 0/12 false · blind probe 8/8",TX,25),
 ("Local test suite: 27 / 27 pass  (npm test)",MUT,24)])
slide("slide-external.png","MEASURED EXTERNAL — 26 REAL PUBLIC POSTMORTEMS","Recall 84.6% · precision 84.6%",[
 ("78 paraphrases + 52 near-miss negatives, fresh datapack per query",TX,26),
 ("Governed: recall 66/78 · false reuse 6/52 · wrong-fix 6/78",GRN,28),
 ("Retrieval-only: recall 52.6% · precision 97.6% · false reuse 1/52",TX,26),
 ("Avg slice 288 vs 2,684 stuff-all tokens = 89% fewer",AMB,28),
 ("Honest caveat: paraphrases single-author; learn-time signals = upper bound.",MUT,23)])
slide("slide-llm.png","LIVE LLM — FREE MODELS, GOVERNED","Real LLM, no invented fixes",[
 ("Diagnose live (Gemma, free, cost 0): slice lacked the answer, so it escalated — confidence 0, no invented citations.",TX,26),
 ("Explain live (Nemotron, free): grounded answer citing the shared memory, no extra steps added.",GRN,26),
 ("Rate-limited (429)? Labelled deterministic fallback — never pretends the LLM answered.",AMB,25),
 ("Pending honestly: grounded diagnose → review → learned live run.",MUT,24)])
slide("slide-meko.png","ARCHITECTURE + LIVE MEKO — HONEST STATUS","One datapack, five context parts",[
 ("Conversations · private→shared memory · knowledge runbooks · versioned artifacts · decision traces",TX,25),
 ("Live write verified on meko_default_datapack: memory_add → memory_promote → memory_get_all read-back (promoted total = 1).",GRN,24),
 ("Semantic search still pending: context_search + memory_search returned empty / match_quality low. No duplicate re-added.",AMB,24),
 ("Trace field servedBy always states which backend answered. No fake “powered by” claims.",MUT,23)])
slide("slide-close.png","NEVERTWICE","One datapack. Every agent remembers.",[
 ("Reuse with citation. Learn once, governed. Escalate honestly.",TX,30),
 ("NeverTwice.",GRN,40)])
scenes=[
 ("slide-title.png",10,"Yesterday agent Ana fixed a webhook outage. Today a different agent gets the same problem in different words. Watch it not solve it twice."),
 ("shot-tour-top.png",12,"The incident desk: four agents share one governed datapack. Search before solving — every decision leaves a trace."),
 ("shot-tour-memory.png",12,"Shared memory: six verified fixes, each naming the agent who learned it. This is what the next agent inherits."),
 ("shot-reused-webhook.png",18,"Paraphrase incident, agent Citra: REUSED. Citation to Ana's memory, score 0.73 — 189 tokens vs 1,084 stuff-all, 83% saved."),
 ("shot-learned-db.png",18,"Novel incident, database pool exhaustion: LEARNED from the runbook, written private, reviewer-promoted to shared."),
 ("shot-reused-pool.png",16,"Same problem again, third agent: REUSED from what was just learned. Collective memory compounding."),
 ("slide-governance.png",20,"Governance: a conflicting fix — disable signature verification — is quarantined, never shared. PII is redacted on promotion."),
 ("shot-escalated.png",16,"Unknown symptom: honest escalation with a gap report naming what's missing. The system never guesses."),
 ("slide-benchmark.png",18,"Internal benchmark: 61 of 61 paraphrases reused, 0 of 20 false reuse, 210 vs 1,332 tokens — 84% fewer. Tests 27 of 27."),
 ("slide-external.png",20,"External: 26 real postmortems. Governed recall and precision both 84.6%, false reuse 6 of 52 — caveats on screen, not hidden."),
 ("slide-llm.png",20,"Live free LLM, governed: it escalated instead of inventing a fix, and explained with citations. Fallbacks are labelled."),
 ("slide-meko.png",20,"Meko live write is verified and read back; semantic search is still pending. We say so plainly — no duplicates, no fake claims."),
 ("slide-close.png",10,"One datapack. Every agent remembers. NeverTwice."),
]
os.makedirs(V+"scenes",exist_ok=True)
with open(V+"concat.txt","w") as cf:
 for i,(img,dur,cap) in enumerate(scenes):
  im=Image.open(V+img).convert("RGB").resize((W,H)); d=ImageDraw.Draw(im,"RGBA")
  d.rectangle([0,H-104,W,H],fill=(5,8,18,235)); d.rectangle([0,H-104,W,H-100],fill=BLU)
  lines=textwrap.wrap(cap,92)[:3]; y=H-92
  for t in lines: d.text((48,y),t,font=F(25,False),fill=TX); y+=32
  p=f"scenes/scene-{i:02d}.png"; im.save(V+p)
  cf.write(f"file '{p}'\nduration {dur}\n")
 cf.write(f"file 'scenes/scene-{len(scenes)-1:02d}.png'\n")
total=sum(d for _,d,_ in scenes); print("total_sec",total)
# soft pad audio
sr=44100; chords=[(220,261.63,329.63),(174.61,220,261.63),(196,246.94,293.66),(164.81,196,246.94)]
with wave.open(V+"pad.wav","wb") as w:
 w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr)
 frames=bytearray()
 for n in range(sr*total):
  t=n/sr; ch=chords[int(t//8)%4]; env=min(1,t/2,(total-t)/2)
  v=sum(math.sin(2*math.pi*f*t) for f in ch)/3*0.10*env
  frames+=struct.pack("<h",int(v*32767))
 w.writeframes(bytes(frames))
print("pad done")
