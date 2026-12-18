#!/usr/bin/env python3
"""NeverTwice ContextCon motion-graphic renderer (PIL, 1280x720@30)."""
import math, os, subprocess, sys, random
from PIL import Image, ImageDraw, ImageFont, ImageFilter

ROOT = "/home/hatch/workspace/contextcon-nevertwice"
VID = ROOT + "/video"
MOT = VID + "/motion"
W, H, FPS = 1280, 720, 30
BG1, BG2 = (7, 10, 26), (16, 12, 42)
TX = (242, 245, 255); MUT = (165, 178, 214); DIM = (110, 124, 168)
CY = (56, 225, 255); VI = (139, 124, 255); GR = (61, 255, 162)
AM = (255, 201, 77); RD = (255, 107, 107); PK = (255, 110, 199)
CARD = (18, 24, 52); CARD2 = (24, 32, 68); LINE = (52, 66, 122)

FD = "/usr/share/fonts/truetype/noto/"
def F(sz, w="Bold"):
    return ImageFont.truetype(FD + f"NotoSans-{w}.ttf", max(1, int(sz)))
def FM(sz, w="Bold"):
    return ImageFont.truetype(FD + f"NotoSansMono-{w}.ttf", max(1, int(sz)))

def clamp(v, a=0.0, b=1.0): return max(a, min(b, v))
def lerp(a, b, p): return a + (b - a) * p
def ease(p): p = clamp(p); return 1 - (1 - p) ** 3
def easeio(p): p = clamp(p); return p * p * (3 - 2 * p)
def back(p):
    p = clamp(p); c = 1.70158
    return 1 + (c + 1) * (p - 1) ** 3 + c * (p - 1) ** 2
def seg(t, a, b): return ease((t - a) / max(0.001, b - a))
def segb(t, a, b): return back((t - a) / max(0.001, b - a))
def fade(p): return clamp(p)

# ---------- background ----------
def make_bg():
    im = Image.new("RGB", (W, H))
    px = im.load()
    for y in range(H):
        for x in range(0, W, 4):
            u, v = x / W, y / H
            r = lerp(BG1[0], BG2[0], (u + v) / 2)
            g = lerp(BG1[1], BG2[1], (u + v) / 2)
            b = lerp(BG1[2], BG2[2], (u + v) / 2)
            for dx in range(4):
                if x + dx < W: px[x + dx, y] = (int(r), int(g), int(b))
    return im
BG = make_bg()
random.seed(42)
STARS = [(random.uniform(0, W), random.uniform(0, H), random.uniform(0.6, 2.2),
          random.uniform(0.2, 1.0)) for _ in range(130)]

def background(t, hue=CY):
    im = BG.copy()
    ov = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(ov)
    # glow orbs drifting
    for i, (cx, cy, r, col) in enumerate([
            (180 + 60 * math.sin(t * .21), 120 + 40 * math.cos(t * .17), 300, VI),
            (1120 + 70 * math.cos(t * .15), 600 + 50 * math.sin(t * .19), 340, hue),
            (640 + 90 * math.sin(t * .11 + 2), 360 + 60 * math.cos(t * .13), 260, (40, 90, 200))]):
        for k in range(6, 0, -1):
            rr = r * k / 6
            d.ellipse([cx - rr, cy - rr, cx + rr, cy + rr],
                      fill=col + (int(7 * (7 - k)),))
    # dot grid
    off = (t * 6) % 44
    for gx in range(-1, W // 44 + 1):
        for gy in range(H // 44 + 1):
            x, y = gx * 44 + off, gy * 44 + 22
            d.ellipse([x - 1.4, y - 1.4, x + 1.4, y + 1.4], fill=(120, 140, 220, 42))
    for (x, y, r, tw) in STARS:
        a = int(70 + 90 * (0.5 + 0.5 * math.sin(t * 1.7 * tw + x)))
        d.ellipse([x - r, y - r, x + r, y + r], fill=(200, 220, 255, a))
    im.paste(Image.alpha_composite(im.convert("RGBA"), ov).convert("RGB"), (0, 0))
    return im

# ---------- primitives ----------
def rr(d, box, r, fill=None, outline=None, width=1):
    w = box[2] - box[0]; h = box[3] - box[1]
    if w <= 0 or h <= 0: return
    if w < 6 or h < 6:
        d.rectangle(box, fill=fill, outline=outline, width=width); return
    r = max(0, min(r, w / 2 - 1, h / 2 - 1))
    d.rounded_rectangle(box, r, fill=fill, outline=outline, width=width)

def text(d, xy, s, font, fill=TX, anchor="la", alpha=255):
    if alpha >= 255:
        d.text(xy, s, font=font, fill=fill, anchor=anchor)
    else:
        d.text(xy, s, font=font, fill=fill + (alpha,), anchor=anchor)

def wrap(d, s, font, maxw):
    words, lines, cur = s.split(), [], ""
    for w in words:
        trial = (cur + " " + w).strip()
        if d.textlength(trial, font=font) <= maxw or not cur:
            cur = trial
        else:
            lines.append(cur); cur = w
    if cur: lines.append(cur)
    return lines

def para(d, x, y, s, font, fill, maxw, lh=None, anchor_left=True):
    lh = lh or int(font.size * 1.32)
    for ln in wrap(d, s, font, maxw):
        text(d, (x, y), ln, font, fill, "la" if anchor_left else "ma")
        y += lh
    return y

def chip(d, cx, cy, s, col, font=None, pad=16, alpha=255):
    font = font or F(19, "Bold")
    w = d.textlength(s, font=font) + pad * 2
    rr(d, [cx - w / 2, cy - 21, cx + w / 2, cy + 21], 21,
       fill=(col[0] // 5, col[1] // 5, col[2] // 5, alpha),
       outline=col + (alpha,), width=2)
    text(d, (cx, cy), s, font, col, "mm", alpha)
    return w

def card(d, x, y, w, h, fill=CARD + (242,), outline=LINE + (255,), r=20, width=2, glow=None):
    if glow:
        for k in range(4, 0, -1):
            rr(d, [x - k * 5, y - k * 5, x + w + k * 5, y + h + k * 5], r + k * 5,
               outline=glow + (int(26 / k),), width=5)
    rr(d, [x, y, x + w, y + h], r, fill=fill, outline=outline, width=width)

def check(d, cx, cy, r, col=GR, wdt=6):
    d.ellipse([cx - r, cy - r, cx + r, cy + r], outline=col + (255,), width=wdt)
    d.line([(cx - r * .45, cy + r * .02), (cx - r * .12, cy + r * .38),
            (cx + r * .5, cy - r * .4)], fill=col + (255,), width=wdt, joint="curve")

def cross(d, cx, cy, r, col=RD, wdt=7):
    d.line([(cx - r, cy - r), (cx + r, cy + r)], fill=col + (255,), width=wdt)
    d.line([(cx + r, cy - r), (cx - r, cy + r)], fill=col + (255,), width=wdt)

def arrow(d, x1, y1, x2, y2, col=CY, wdt=5, p=1.0):
    x2, y2 = lerp(x1, x2, p), lerp(y1, y2, p)
    d.line([(x1, y1), (x2, y2)], fill=col + (255,), width=wdt)
    if p > 0.92:
        ang = math.atan2(y2 - y1, x2 - x1)
        for da in (2.65, -2.65):
            d.line([(x2, y2), (x2 + 20 * math.cos(ang + da),
                                y2 + 20 * math.sin(ang + da))],
                   fill=col + (255,), width=wdt)

def agent(d, cx, cy, r, initial, col, label=None, sub=None, pulse=0.0, label_above=False):
    pr = r + 7 + 4 * math.sin(pulse)
    d.ellipse([cx - pr, cy - pr, cx + pr, cy + pr], outline=col + (110,), width=3)
    d.ellipse([cx - r, cy - r, cx + r, cy + r],
              fill=(col[0] // 4, col[1] // 4, col[2] // 4, 255),
              outline=col + (255,), width=4)
    text(d, (cx, cy - 2), initial, F(r * 0.95, "Black"), TX, "mm")
    if label:
        ly = cy - r - 30 if label_above else cy + r + 26
        text(d, (cx, ly), label, F(23, "ExtraBold"), TX, "mm")
    if sub:
        sy = cy - r - 58 if label_above else cy + r + 56
        text(d, (cx, sy), sub, F(17, "Medium"), MUT, "mm")

def stamp(base, cx, cy, s, col, size=54, angle=-9, p=1.0):
    if p <= 0: return
    scale = lerp(2.4, 1.0, ease(p))
    f = F(size * scale, "Black")
    tmp = Image.new("RGBA", (900, 220), (0, 0, 0, 0))
    td = ImageDraw.Draw(tmp)
    w = td.textlength(s, font=f)
    a = int(255 * clamp(p * 1.6))
    rr(td, [450 - w / 2 - 30, 110 - size * scale * .78,
            450 + w / 2 + 30, 110 + size * scale * .78], 16,
       outline=col + (a,), width=max(3, int(6 * scale)))
    td.text((450, 112), s, font=f, fill=col + (a,), anchor="mm")
    tmp = tmp.rotate(angle, resample=Image.BICUBIC, center=(450, 110))
    base.alpha_composite(tmp, (int(cx - 450), int(cy - 110)))

def screenshot_panel(base, path, x, y, w, alpha=255, tilt=0.0, border=CY):
    im = Image.open(path).convert("RGB")
    h = int(w * im.height / im.width)
    im = im.resize((w, h), Image.LANCZOS).convert("RGBA")
    mask = Image.new("L", (w, h), 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, w, h], 18, fill=255)
    im.putalpha(mask.point(lambda v: int(v * alpha / 255)))
    if tilt:
        im = im.rotate(tilt, resample=Image.BICUBIC, expand=True)
    # glow + border
    ov = Image.new("RGBA", base.size, (0, 0, 0, 0)); od = ImageDraw.Draw(ov)
    for k in range(4, 0, -1):
        rr(od, [x - k * 6, y - k * 6, x + im.width + k * 6, y + im.height + k * 6],
           24, outline=border + (int(30 / k * alpha / 255),), width=6)
    base.alpha_composite(ov)
    base.alpha_composite(im, (int(x), int(y)))
    d = ImageDraw.Draw(base)
    rr(d, [x, y, x + im.width, y + im.height], 18, outline=border + (alpha,), width=3)
    return im.height

def chrome(d, t, dur, kicker, caption, idx, total_scenes=8, elapsed=0.0, grand=100.0):
    # kicker
    a = int(255 * seg(t, 0, 0.5))
    d.ellipse([54, 44, 66, 56], fill=CY + (a,))
    text(d, (78, 50), kicker, F(19, "ExtraBold"), CY, "lm", a)
    text(d, (W - 56, 50), f"{idx:02d} / {total_scenes:02d}", FM(17), DIM, "rm", a)
    # caption bar
    ca = int(235 * seg(t, 0.25, 0.8))
    rr(d, [0, H - 64, W, H], 0, fill=(4, 6, 16, ca))
    d.rectangle([0, H - 64, W, H - 61], fill=CY + (ca,))
    text(d, (W / 2, H - 32), caption, F(23, "SemiBold"), TX, "mm", ca)
    # progress
    d.rectangle([0, 0, W, 5], fill=(255, 255, 255, 28))
    d.rectangle([0, 0, W * clamp((elapsed + t) / grand), 5], fill=CY + (255,))

# ---------- scenes ----------
def s1(base, t, dur):
    d = ImageDraw.Draw(base)
    # YESTERDAY card
    p = segb(t, 0.3, 1.1); x = lerp(-460, 90, p)
    card(d, x, 150, 440, 250, glow=GR)
    text(d, (x + 36, 186), "YESTERDAY", F(20, "ExtraBold"), GR)
    agent(d, x + 86, 278, 42, "A", GR, pulse=t * 3)
    text(d, (x + 152, 252), "Agent Ana", F(30, "ExtraBold"))
    para(d, x + 152, 292, "fixed the webhook outage", F(21, "Medium"), MUT, 260)
    if t > 1.2: check(d, x + 382, 342, 30)
    chip(d, x + 220, 448, "SOLVED  ·  1,084 tokens", GR, F(18))
    # TODAY duplicates
    for i in range(3):
        p = segb(t, 2.2 + i * 0.55, 3.1 + i * 0.55)
        if p <= 0: continue
        x = lerp(1330, 742 - i * 26, p); y = 138 + i * 34
        card(d, x, y, 440, 218, fill=CARD2 + (245,), glow=RD if i == 2 else None)
        text(d, (x + 36, y + 32), "TODAY" if i == 2 else "TODAY AGAIN",
             F(20, "ExtraBold"), RD if i == 2 else AM)
        agent(d, x + 86, y + 118, 40, "C" if i == 2 else "?", AM, pulse=t * 3 + i)
        text(d, (x + 150, y + 92), "Different agent", F(27, "ExtraBold"))
        para(d, x + 150, y + 130, "same problem, different words", F(20, "Medium"), MUT, 262)
    if t > 4.6:
        p = seg(t, 4.6, 5.2)
        cross(d, 1046, 252, 58 * p, RD, 12)
    # title
    p = segb(t, 5.6, 6.6)
    if p > 0:
        size = 118 * p
        f1, f2 = F(size, "Black"), F(size, "Black")
        w1, w2 = d.textlength("NEVER", font=f1), d.textlength("TWICE", font=f2)
        x0 = (W - w1 - w2 - 26) / 2; y = 520
        text(d, (x0, y), "NEVER", f1, TX, "lm")
        text(d, (x0 + w1 + 26, y), "TWICE", f2, CY, "lm")
        if t > 6.8:
            text(d, (W / 2, 600), "Most teams solve it again. We don't.",
                 F(27, "SemiBold"), MUT, "mm", int(255 * seg(t, 6.8, 7.5)))

def s2(base, t, dur):
    d = ImageDraw.Draw(base)
    cx, cy = 640, 372
    agents = [("T", "TRIAGE", "searches first", CY), ("R", "RESOLVER", "reuses the fix", GR),
              ("V", "REVIEWER", "guards sharing", AM), ("A", "AUDITOR", "traces everything", PK)]
    # orbit rings
    for r in (168, 238):
        d.ellipse([cx - r * 1.55, cy - r * 0.78, cx + r * 1.55, cy + r * 0.78],
                  outline=(90, 110, 200, 70), width=2)
    pos = []
    for i, (ini, lab, sub, col) in enumerate(agents):
        ang = t * 0.16 + i * math.pi / 2 - math.pi / 2
        x, y = cx + 400 * math.cos(ang), cy + 152 * math.sin(ang)
        pos.append((x, y, ini, lab, sub, col))
        if t < 0.4 + i * 1.5: continue
        d.line([(cx, cy), (x, y)], fill=col + (90,), width=3)
        # travelling pulse
        for k in range(3):
            u = (t * 0.45 + k / 3 + i * 0.21) % 1
            px, py = lerp(cx, x, u), lerp(cy, y, u)
            d.ellipse([px - 5, py - 5, px + 5, py + 5], fill=col + (230,))
    # core
    pulse = 1 + 0.05 * math.sin(t * 3.2)
    for k in range(5, 0, -1):
        r = 96 * pulse * k / 5 + 30
        d.ellipse([cx - r, cy - r, cx + r, cy + r], outline=VI + (int(46 / k),), width=3)
    d.ellipse([cx - 96 * pulse, cy - 96 * pulse, cx + 96 * pulse, cy + 96 * pulse],
              fill=(30, 26, 78, 255), outline=VI + (255,), width=4)
    text(d, (cx, cy - 26), "MEKO", F(40, "Black"), TX, "mm")
    text(d, (cx, cy + 16), "DATAPACK", F(24, "ExtraBold"), CY, "mm")
    text(d, (cx, cy + 50), "one shared memory", F(16, "Medium"), MUT, "mm")
    for i, (x, y, ini, lab, sub, col) in enumerate(pos):
        p = segb(t, 0.4 + i * 1.5, 1.2 + i * 1.5)
        if p <= 0: continue
        agent(d, x, y, 48 * p, ini, col,
              lab if p > 0.7 else None, sub if t > 1.4 + i * 1.5 else None,
              pulse=t * 3 + i, label_above=(y < cy - 40))
    text(d, (W / 2, 100), "Four agents. One governed memory.", F(44, "Black"), TX, "mm",
         int(255 * seg(t, 0, 0.7)))

def s3(base, t, dur):
    d = ImageDraw.Draw(base)
    text(d, (70, 104), "Same problem. New words.", F(42, "Black"), TX, "la",
         int(255 * seg(t, 0, 0.6)))
    # incident card left, typing
    p = segb(t, 0.4, 1.2); x = lerp(-520, 70, p)
    card(d, x, 176, 500, 196, glow=AM)
    text(d, (x + 32, 206), "INCOMING INCIDENT", F(18, "ExtraBold"), AM)
    msg = "“Payments keep timing out on the callback endpoint since the deploy…”"
    n = int(len(msg) * seg(t, 1.2, 3.4))
    para(d, x + 32, 244, msg[:n] + ("▌" if n < len(msg) else ""), F(25, "SemiBold"), TX, 436, 36)
    # search rings
    if 3.2 < t < 6.4:
        for k in range(3):
            u = ((t - 3.2) * 0.55 + k / 3) % 1
            r = 30 + 150 * u
            d.ellipse([640 - r, 430 - r * .62, 640 + r, 430 + r * .62],
                      outline=CY + (int(190 * (1 - u)),), width=4)
        text(d, (640, 430), "searching shared memory…", F(24, "Bold"), CY, "mm")
    # screenshot right
    p = seg(t, 1.0, 2.0)
    if p > 0:
        screenshot_panel(base, VID + "/shot-reused-webhook.png",
                         lerp(1320, 716, ease(p)), 168, 500,
                         alpha=int(255 * p), border=GR)
        d = ImageDraw.Draw(base)
    # memory card flies in
    p = segb(t, 5.6, 6.8)
    if p > 0:
        x, y = lerp(980, 150, ease(p)), lerp(120, 408, ease(p))
        card(d, x, y, 560, 168, fill=(14, 44, 40, 248), outline=GR + (255,), glow=GR)
        check(d, x + 58, y + 62, 30)
        text(d, (x + 108, y + 36), "Verified memory — webhook fix", F(26, "ExtraBold"))
        text(d, (x + 108, y + 78), "learned by Ana  ·  score 0.73", F(20, "Medium"), MUT)
        chip(d, x + 150, y + 128, "189 tokens", GR, F(18))
        chip(d, x + 352, y + 128, "vs 1,084 stuff-all", MUT, F(18))
    stamp(base, 940, 520, "REUSED", GR, 58, -8, seg(t, 7.2, 7.9))
    d = ImageDraw.Draw(base)
    if t > 8.4:
        text(d, (W / 2, 622), "Cited. Verified. No re-deriving.",
             F(28, "ExtraBold"), TX, "mm", int(255 * seg(t, 8.4, 9.2)))

def s4(base, t, dur):
    d = ImageDraw.Draw(base)
    text(d, (W / 2, 104), "New problem? Learn it once.", F(44, "Black"), TX, "mm",
         int(255 * seg(t, 0, 0.6)))
    stages = [("NOVEL", "DB pool exhausted", AM, "🔥"), ("PRIVATE", "memory written", VI, "🔒"),
              ("REVIEWER", "evidence gate", CY, "🛡"), ("SHARED", "team inherits it", GR, "✓")]
    xs = [170, 470, 770, 1070]; y = 330
    # track
    d.line([(170, y), (1070, y)], fill=LINE + (255,), width=8)
    prog = seg(t, 1.0, 9.5)
    d.line([(170, y), (lerp(170, 1070, prog), y)], fill=CY + (255,), width=8)
    for i, (lab, sub, col, icon) in enumerate(stages):
        on = t > 1.0 + i * 2.4
        r = 74 if on else 58
        if on:
            for k in range(3, 0, -1):
                rr_ = r + k * 14
                d.ellipse([xs[i] - rr_, y - rr_, xs[i] + rr_, y + rr_],
                          outline=col + (int(30 / k),), width=4)
        d.ellipse([xs[i] - r, y - r, xs[i] + r, y + r],
                  fill=(col[0] // 4, col[1] // 4, col[2] // 4, 255) if on else CARD + (255,),
                  outline=(col if on else LINE) + (255,), width=4)
        sym = str(i + 1)
        if i == 3 and on:
            check(d, xs[i], y, 34, GR, 8)
        else:
            text(d, (xs[i], y - 4), sym, F(52, "Black"), TX if on else DIM, "mm")
        text(d, (xs[i], y + 118), lab, F(27, "Black"), col if on else DIM, "mm")
        text(d, (xs[i], y + 154), sub, F(19, "Medium"), MUT if on else DIM, "mm")
        if i < 3:
            arrow(d, xs[i] + 92, y, xs[i + 1] - 92, y, CY, 6, seg(t, 2.6 + i * 2.4, 3.4 + i * 2.4))
    # travelling packet
    px = lerp(170, 1070, prog)
    d.ellipse([px - 13, y - 13, px + 13, y + 13], fill=(255, 255, 255, 255))
    d.ellipse([px - 22, y - 22, px + 22, y + 22], outline=CY + (200,), width=4)
    if t > 8.6:
        p = segb(t, 8.6, 9.5)
        chip(d, W / 2, 586, "private  ->  reviewer-approved  ->  shared forever", GR, F(22))

def s5(base, t, dur):
    d = ImageDraw.Draw(base)
    text(d, (W / 2, 104), "Governance is the product.", F(44, "Black"), TX, "mm",
         int(255 * seg(t, 0, 0.6)))
    # dangerous card approaches shield, bounces to quarantine
    if t < 5.2:
        p = easeio(seg(t, 0.8, 3.4))
        x = lerp(70, 330, p); y = 250
        shake = 5 * math.sin(t * 40) if 3.4 < t < 4.2 else 0
        card(d, x + shake, y, 400, 190, fill=(52, 20, 30, 248), outline=RD + (255,), glow=RD)
        text(d, (x + 30 + shake, y + 32), "INJECTED FIX", F(19, "ExtraBold"), RD)
        para(d, x + 30 + shake, y + 72, "“Just disable signature verification entirely.”",
             F(25, "SemiBold"), TX, 340, 34)
    else:
        p = easeio(seg(t, 5.2, 6.8))
        x, y = lerp(330, 830, p), lerp(250, 300, p)
        s = lerp(1, 0.72, p)
        card(d, x, y, 400 * s, 190 * s, fill=(52, 20, 30, 248), outline=RD + (255,))
        text(d, (x + 24, y + 26), "INJECTED FIX", F(17, "ExtraBold"), RD)
        para(d, x + 24, y + 60, "“Disable signature verification.”", F(21, "SemiBold"), TX, 300 * s, 29)
    # shield
    cx, cy = 640, 345
    p = segb(t, 0.4, 1.2)
    pts = [(cx, cy - 128 * p), (cx + 104 * p, cy - 82 * p), (cx + 104 * p, cy + 30 * p),
           (cx, cy + 138 * p), (cx - 104 * p, cy + 30 * p), (cx - 104 * p, cy - 82 * p)]
    for k in range(4, 0, -1):
        d.polygon([(cx + (px_ - cx) * (1 + k * .07), cy + (py_ - cy) * (1 + k * .07))
                   for px_, py_ in pts], outline=CY + (int(34 / k),), width=5)
    d.polygon(pts, fill=(16, 42, 74, 255), outline=CY + (255,), width=5)
    check(d, cx, cy - 6, 46, CY, 9)
    text(d, (cx, cy + 178), "REVIEWER GATE", F(22, "Black"), CY, "mm")
    if 3.4 < t < 4.6:  # impact flash
        u = (t - 3.4) / 1.2
        r = 40 + 110 * u
        d.ellipse([cx - 110 - r, cy - r, cx - 110 + r, cy + r],
                  outline=RD + (int(220 * (1 - u)),), width=6)
    stamp(base, 268, 468, "REJECTED", RD, 42, -7, seg(t, 4.0, 4.7))
    d = ImageDraw.Draw(base)
    # quarantine box
    if t > 5.4:
        p = seg(t, 5.4, 6.2)
        card(d, 800, 470, 410, 118, fill=(30, 16, 24, 240), outline=RD + (int(255 * p),))
        text(d, (1005, 508), "QUARANTINE", F(24, "Black"), RD, "mm", int(255 * p))
        text(d, (1005, 548), "never shared · original fix still served",
             F(18, "Medium"), MUT, "mm", int(255 * p))
    # gate checklist left bottom
    items = ["evidence checked", "conflict checked", "PII redacted"]
    for i, it in enumerate(items):
        p = seg(t, 6.6 + i * 0.9, 7.3 + i * 0.9)
        if p <= 0: continue
        x, y = lerp(-380, 84, ease(p)), 516 + i * 42
        check(d, x + 18, y + 14, 15, GR, 4)
        text(d, (x + 48, y), it, F(23, "SemiBold"), TX, "la")

def s6(base, t, dur):
    d = ImageDraw.Draw(base)
    text(d, (W / 2, 104), "When nobody knows, it says so.", F(44, "Black"), TX, "mm",
         int(255 * seg(t, 0, 0.6)))
    # giant ?
    p = segb(t, 0.4, 1.3)
    bob = 12 * math.sin(t * 2.2)
    text(d, (300, 360 + bob), "?", F(300 * p, "Black"), VI, "mm")
    for k in range(3):
        u = (t * 0.4 + k / 3) % 1
        r = 120 + 130 * u
        d.ellipse([300 - r, 360 + bob - r, 300 + r, 360 + bob + r],
                  outline=VI + (int(150 * (1 - u)),), width=4)
    text(d, (300, 560), "unknown symptom", F(22, "SemiBold"), MUT, "mm")
    # gap report card
    p = segb(t, 2.2, 3.2); x = lerp(1330, 560, p)
    card(d, x, 186, 470, 330, glow=AM)
    text(d, (x + 34, 222), "GAP REPORT", F(24, "Black"), AM)
    rows = ["x  no memory above the bar", "x  runbook silent on this",
            "->  missing: deploy version", "->  missing: error signature"]
    for i, r_ in enumerate(rows):
        a = int(255 * seg(t, 3.2 + i * 0.8, 3.9 + i * 0.8))
        text(d, (x + 34, 272 + i * 48), r_, F(23, "SemiBold"),
             RD if i < 2 else TX, "la", a)
    chip(d, x + 235, 478, "escalate to human", AM, F(20))
    arrow(d, 1030, 350, 1136, 350, AM, 6, seg(t, 5.6, 6.4))
    if t > 6.2:
        agent(d, 1178, 350, 44, "H", GR, "HUMAN", None, pulse=t * 3)
    stamp(base, 640, 596, "NO GUESSING", AM, 44, -5, seg(t, 7.4, 8.1))

def s7(base, t, dur):
    d = ImageDraw.Draw(base)
    text(d, (W / 2, 100), "Measured. Not promised.", F(46, "Black"), TX, "mm",
         int(255 * seg(t, 0, 0.6)))
    # counters
    def counter(cx, target, suffix, label, col, t0):
        p = seg(t, t0, t0 + 2.2)
        val = int(round(target * easeio(p)))
        text(d, (cx, 232), f"{val}{suffix}", F(96, "Black"), col, "mm")
        text(d, (cx, 312), label, F(21, "SemiBold"), MUT, "mm",
             int(255 * seg(t, t0 + 0.4, t0 + 1.1)))
    counter(300, 46, "/46", "paraphrases reused", GR, 0.8)
    counter(640, 0, "/15", "false reuse", CY, 2.6)
    counter(980, 11, "/11", "tests passing", VI, 4.2)
    # token bars
    bx, bw = 240, 800
    text(d, (bx, 398), "TOKENS PER ANSWER", F(19, "ExtraBold"), MUT)
    p = seg(t, 5.4, 7.6)
    rr(d, [bx, 436, bx + bw, 486], 12, fill=(40, 30, 60, 255), outline=LINE + (255,), width=2)
    rr(d, [bx, 436, bx + bw * easeio(p), 486], 12, fill=(120, 90, 200, 255))
    text(d, (bx + bw + 24, 461), "1,084  stuff-all", F(22, "Bold"), MUT, "lm",
         int(255 * seg(t, 6.4, 7.2)))
    p = seg(t, 7.2, 9.2)
    rr(d, [bx, 510, bx + bw, 560], 12, fill=(16, 44, 40, 255), outline=GR + (255,), width=2)
    rr(d, [bx, 510, bx + bw * (151 / 1084) * easeio(p), 560], 12, fill=GR + (255,))
    text(d, (bx + bw * (151 / 1084) + 24, 535), "151  NeverTwice slice", F(22, "Bold"), GR, "lm",
         int(255 * seg(t, 8.2, 9.0)))
    if t > 9.4:
        p = segb(t, 9.4, 10.3)
        text(d, (W / 2, 622), "-86% tokens", F(54 * p, "Black"), GR, "mm")

def s8(base, t, dur):
    d = ImageDraw.Draw(base)
    cx, cy = 640, 300
    parts = [("conversations", CY), ("memory", GR), ("knowledge", VI),
             ("artifacts", AM), ("traces", PK)]
    conv = seg(t, 4.6, 6.4)
    for i, (lab, col) in enumerate(parts):
        ang = t * 0.35 + i * 2 * math.pi / 5 - math.pi / 2
        r = lerp(300, 252, easeio(conv))
        x = cx + r * 1.45 * math.cos(ang)
        y = cy + r * 0.62 * math.sin(ang)
        p = segb(t, 0.4 + i * 0.45, 1.1 + i * 0.45)
        if p <= 0: continue
        d.line([(cx, cy), (x, y)], fill=col + (80,), width=3)
        chip(d, x, y, lab, col, F(20), alpha=int(255 * clamp(p)))
    pulse = 1 + 0.05 * math.sin(t * 3.2)
    for k in range(5, 0, -1):
        r = 84 * pulse * k / 5 + 26
        d.ellipse([cx - r, cy - r, cx + r, cy + r], outline=VI + (int(46 / k),), width=3)
    d.ellipse([cx - 84 * pulse, cy - 84 * pulse, cx + 84 * pulse, cy + 84 * pulse],
              fill=(30, 26, 78, 255), outline=VI + (255,), width=4)
    text(d, (cx, cy - 20), "MEKO", F(36, "Black"), TX, "mm")
    text(d, (cx, cy + 20), "DATAPACK", F(21, "ExtraBold"), CY, "mm")
    if t > 3.4:
        chip(d, cx, 486, "live datapack verified", GR, F(19),
             alpha=int(255 * seg(t, 3.4, 4.2)))
    p = segb(t, 6.6, 7.6)
    if p > 0:
        size = 104 * p
        f1, f2 = F(size, "Black"), F(size, "Black")
        w1, w2 = d.textlength("Never", font=f1), d.textlength("Twice", font=f2)
        x0 = (W - w1 - w2) / 2
        text(d, (x0, 566), "Never", f1, TX, "lm")
        text(d, (x0 + w1, 566), "Twice", f2, CY, "lm")
    if t > 8.2:
        text(d, (W / 2, 628), "One datapack. Every agent remembers.",
             F(27, "SemiBold"), MUT, "mm", int(255 * seg(t, 8.2, 9.0)))

SCENES = [
    (s1, "CONTEXTCON · THEME 02 — NEVER SOLVE IT TWICE",
     "Yesterday Ana fixed it. Today it came back in different words.", CY),
    (s2, "ONE GOVERNED MEKO DATAPACK",
     "Triage · Resolver · Reviewer · Auditor — one shared memory.", VI),
    (s3, "SEARCH BEFORE SOLVING",
     "Paraphrase in -> verified memory out, with citation.", GR),
    (s4, "LEARN ON FIRST SIGHT",
     "Novel fix: private -> reviewer gate -> shared.", CY),
    (s5, "GOVERNANCE",
     "Dangerous fixes are quarantined. PII is redacted.", RD),
    (s6, "HONEST ESCALATION",
     "No memory above the bar -> gap report, human handoff.", AM),
    (s7, "BENCHMARK — npm run benchmark",
     "46/46 reused · 0 false reuse · 86% fewer tokens.", GR),
    (s8, "NEVERTWICE",
     "Conversations · memory · knowledge · artifacts · traces.", VI),
]

def vo_duration(i):
    p = f"{MOT}/vo/vo{i+1}.mp3"
    if os.path.exists(p):
        out = subprocess.check_output(
            ["ffprobe", "-v", "error", "-show_entries", "format=duration",
             "-of", "csv=p=0", p]).decode().strip()
        return float(out)
    return 12.0

DURS = [vo_duration(i) + 0.9 for i in range(8)]
GRAND = sum(DURS)

def render_frame(scene_i, t):
    fn, kicker, caption, hue = SCENES[scene_i]
    dur = DURS[scene_i]
    im = background(sum(DURS[:scene_i]) + t, hue).convert("RGBA")
    # scene fade in/out
    fn(im, t, dur)
    d = ImageDraw.Draw(im)
    chrome(d, t, dur, kicker, caption, scene_i + 1, 8,
           elapsed=sum(DURS[:scene_i]), grand=GRAND)
    a_in = seg(t, 0, 0.35); a_out = 1 - seg(t, dur - 0.35, dur)
    a = clamp(min(a_in, a_out))
    if a < 1:
        black = Image.new("RGBA", (W, H), (0, 0, 0, int(255 * (1 - a))))
        im.alpha_composite(black)
    return im.convert("RGB")

if __name__ == "__main__":
    mode = sys.argv[1] if len(sys.argv) > 1 else "stills"
    print("durations", [round(x, 2) for x in DURS], "total", round(GRAND, 2))
    if mode == "stills":
        os.makedirs(MOT + "/stills", exist_ok=True)
        thumbs = []
        for i in range(8):
            for frac in (0.35, 0.75):
                fr = render_frame(i, DURS[i] * frac)
                fr.save(f"{MOT}/stills/s{i+1}-{int(frac*100)}.png")
            thumbs.append(render_frame(i, DURS[i] * 0.75).resize((426, 240)))
        sheet = Image.new("RGB", (426 * 4, 240 * 2), (0, 0, 0))
        for i, th in enumerate(thumbs):
            sheet.paste(th, ((i % 4) * 426, (i // 4) * 240))
        sheet.save(MOT + "/stills/contact.png")
        print("stills done")
    elif mode == "render":
        out = MOT + "/video-silent.mp4"
        proc = subprocess.Popen(
            ["ffmpeg", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24",
             "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
             "-an", "-c:v", "libx264", "-preset", "medium", "-crf", "17",
             "-pix_fmt", "yuv420p", out],
            stdin=subprocess.PIPE, stderr=subprocess.DEVNULL)
        total_frames = 0
        for i in range(8):
            n = int(DURS[i] * FPS)
            for f in range(n):
                proc.stdin.write(render_frame(i, f / FPS).tobytes())
                total_frames += 1
            print(f"scene {i+1} done", flush=True)
        proc.stdin.close(); proc.wait()
        print("frames", total_frames, "->", out)
