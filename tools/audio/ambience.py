#!/usr/bin/env python3
"""SUPERSEDED (23 Nov 2026): the Lens now uses Higgsfield-generated Amb_City / Amb_Engine /
Amb_Radio (see ASSET_CREDITS.md); an AudioSet classifier tagged these synthesized versions as
pink/white noise. This script now writes only to tools/audio/out/ so it can never overwrite them.
Synthesizes the old taxi ambience (self-made, no samples): 44.1 kHz mono 16-bit WAVs:
  Amb_Engine.wav  8 s loop, low idle/driving hum (harmonics of 48 Hz + soft low rumble)
  Amb_City.wav   10 s loop, distant city wash (filtered noise with slow swells)
  Amb_Horn.wav   0.5 s two-tone car horn
  Amb_Radio.wav  16 s loop, quiet Turkish-style tune: a plucked saz-like line in the Hijaz
                 mode on D (D Eb F# G A Bb C D) over a duem-tek darbuka-like beat, band-limited
                 like a small car radio.
usage: python3 tools/audio/ambience.py"""
import array, math, os, random, wave

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, "tools", "audio", "out")
os.makedirs(OUT, exist_ok=True)
SR = 44100
random.seed(7)


def write(name, x, peak=0.8):
    m = max(1e-9, max(abs(v) for v in x))
    g = peak / m
    data = array.array("h", (int(max(-1, min(1, v * g)) * 32767) for v in x))
    with wave.open(os.path.join(OUT, name), "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes(data.tobytes())
    print(name, round(len(x) / SR, 2), "s")


def onepole_lp(x, fc):
    a = math.exp(-2 * math.pi * fc / SR); y = 0.0; out = []
    for v in x:
        y = (1 - a) * v + a * y; out.append(y)
    return out


def hp(x, fc):
    lp = onepole_lp(x, fc)
    return [a - b for a, b in zip(x, lp)]


def loop_fade(x, sec=0.25):
    """Crossfade the tail into the head so the loop has no click."""
    n = int(sec * SR); body = x[:-n]
    for i in range(n):
        t = i / n
        body[i] = body[i] * t + x[len(x) - n + i] * (1 - t)
    return body


# Engine: harmonics of 48 Hz (integer cycles in the loop) + low-passed noise rumble.
n = 8 * SR + int(0.25 * SR)
noise = onepole_lp([random.uniform(-1, 1) for _ in range(n)], 90)
eng = []
for i in range(n):
    t = i / SR
    wob = 1 + 0.06 * math.sin(2 * math.pi * 0.5 * t)
    v = (0.5 * math.sin(2 * math.pi * 48 * t) + 0.25 * math.sin(2 * math.pi * 96 * t)
         + 0.12 * math.sin(2 * math.pi * 144 * t) + 0.06 * math.sin(2 * math.pi * 24 * t)) * wob
    eng.append(v + 2.5 * noise[i])
write("Amb_Engine.wav", loop_fade(eng), 0.7)

# City: band-limited noise (300 Hz - 2.5 kHz) with slow swells.
n = 10 * SR + int(0.25 * SR)
wn = [random.uniform(-1, 1) for _ in range(n)]
city = onepole_lp(hp(wn, 300), 2500)
city = [v * (0.7 + 0.3 * math.sin(2 * math.pi * 0.13 * i / SR) * math.sin(2 * math.pi * 0.07 * i / SR + 1)) for i, v in enumerate(city)]
write("Amb_City.wav", loop_fade(city), 0.6)

# Horn: two detuned square-ish tones, short attack/release, slightly muffled (it is outside).
n = int(0.5 * SR); horn = []
for i in range(n):
    t = i / SR
    env = min(1, t / 0.02) * min(1, (0.5 - t) / 0.06)
    s1 = math.tanh(3 * math.sin(2 * math.pi * 415 * t)); s2 = math.tanh(3 * math.sin(2 * math.pi * 494 * t))
    horn.append(env * (s1 + s2))
write("Amb_Horn.wav", onepole_lp(horn, 1800), 0.7)

# Radio: Hijaz on D, plucked saz-like notes + duem-tek beat, then a "small speaker" band-pass.
D = 293.66
SEMI = {"D": 0, "Eb": 1, "F#": 4, "G": 5, "A": 7, "Bb": 8, "C": 10, "D2": 12, "Eb2": 13}
BPM = 100; beat = 60 / BPM; total = 16.0
melody = ["D", "Eb", "F#", "G", "A", "G", "F#", "Eb", "D", "F#", "Eb", "D", "A", "Bb", "A", "G",
          "F#", "G", "A", "Bb", "C", "Bb", "A", "G", "F#", "Eb", "F#", "G", "F#", "Eb", "D", "D"]
n = int(total * SR) + int(0.25 * SR); radio = [0.0] * n
step = total / len(melody)
for k, note in enumerate(melody):
    f = D * 2 ** (SEMI[note] / 12); start = int(k * step * SR); length = int(min(step * 1.6, 1.2) * SR)
    for i in range(length):
        if start + i >= n: break
        t = i / SR; env = math.exp(-t * 5.5) * min(1, t / 0.004)
        v = (math.sin(2 * math.pi * f * t) + 0.5 * math.sin(2 * math.pi * 2 * f * t)
             + 0.3 * math.sin(2 * math.pi * 3 * f * t) + 0.15 * math.sin(2 * math.pi * 4 * f * t))
        radio[start + i] += 0.35 * env * v
# drone on D an octave down
for i in range(n):
    radio[i] += 0.06 * math.sin(2 * math.pi * D / 2 * i / SR)
# duem (low) on beats 1 and 3, tek (high click) on the off-beats, per 4-beat bar
pattern = [("dum", 0), ("tek", 1.5), ("tek", 2), ("dum", 2.5), ("tek", 3)]
t0 = 0.0
while t0 < total:
    for kind, b in pattern:
        st = int((t0 + b * beat) * SR)
        for i in range(int(0.18 * SR)):
            if st + i >= n: break
            t = i / SR
            if kind == "dum":
                v = math.sin(2 * math.pi * (90 + 60 * math.exp(-t * 30)) * t) * math.exp(-t * 14) * 0.6
            else:
                v = random.uniform(-1, 1) * math.exp(-t * 60) * 0.25
            radio[st + i] += v
    t0 += 4 * beat
radio = onepole_lp(hp(radio, 280), 3400)
write("Amb_Radio.wav", loop_fade(radio), 0.6)
