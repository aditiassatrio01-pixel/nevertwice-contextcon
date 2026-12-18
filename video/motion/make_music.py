#!/usr/bin/env python3
"""Synth backing track: pad + pulse bass + soft arpeggio, stereo 44.1k."""
import math, wave, struct, subprocess, os
MOT = os.path.dirname(os.path.abspath(__file__))
# total duration from renderer durations
import importlib.util
spec = importlib.util.spec_from_file_location("rm", MOT + "/render_motion.py")
rm = importlib.util.module_from_spec(spec); spec.loader.exec_module(rm)
TOTAL = rm.GRAND
print("total", TOTAL, "durs", rm.DURS)
sr = 44100
# Am - F - C - G, 2 bars each at 112bpm (bar=2.143s), chord every 4.286s
chords = [([220.0, 261.63, 329.63], 110.0), ([174.61, 220.0, 261.63], 87.31),
          ([261.63, 329.63, 392.0], 130.81), ([196.0, 246.94, 293.66], 98.0)]
arp_notes = [440.0, 523.25, 659.25, 783.99, 659.25, 523.25]
beat = 60 / 112
n = int(sr * TOTAL)
out = bytearray()
for i in range(n):
    t = i / sr
    ci = int(t // (beat * 8)) % 4
    freqs, bass = chords[ci]
    env = min(1.0, t / 1.5, (TOTAL - t) / 2.5)
    # pad
    v = sum(math.sin(2 * math.pi * f * t) + 0.4 * math.sin(2 * math.pi * f * 2 * t)
            for f in freqs) / (len(freqs) * 1.4) * 0.16
    # pulse bass on beats
    bt = (t % beat) / beat
    v += math.sin(2 * math.pi * bass * t) * 0.20 * math.exp(-bt * 5)
    v += math.sin(2 * math.pi * bass * 2 * t) * 0.05 * math.exp(-bt * 7)
    # arpeggio 8ths, pentatonic-ish over chord root x2
    step = int(t / (beat / 2))
    at = (t % (beat / 2)) / (beat / 2)
    af = freqs[step % 3] * 2 * (2 if step % 6 == 5 else 1)
    v += math.sin(2 * math.pi * af * t) * 0.055 * math.exp(-at * 4)
    # soft hat noise on offbeats (deterministic pseudo-noise)
    if int(t / beat) % 2 == 1:
        ht = (t % beat) / beat
        noise = math.sin(i * 127.1) * math.sin(i * 311.7)
        v += noise * 0.018 * math.exp(-ht * 18)
    v *= env
    # gentle stereo width
    l = max(-1, min(1, v * 0.92)); r = max(-1, min(1, v * 1.0))
    out += struct.pack("<hh", int(l * 32767), int(r * 32767))
with wave.open(MOT + "/music.wav", "wb") as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(sr)
    w.writeframes(bytes(out))
print("music.wav done")
# scene start offsets for VO placement
starts, acc = [], 0.0
for d in rm.DURS:
    starts.append(acc + 0.45); acc += d
print("vo starts", [round(s, 2) for s in starts])
with open(MOT + "/vo-starts.txt", "w") as f:
    f.write("\n".join(str(s) for s in starts))
