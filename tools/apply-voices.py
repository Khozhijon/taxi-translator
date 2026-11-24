#!/usr/bin/env python3
"""Copies the generated voice lines (specs/voices/higgsfield/<id>.(wav|mp3)) into Assets/GeneratedSFX/<id>.wav
(44.1 kHz mono, loudness-normalised). Assistant (glasses AI) lines get a light "AI sheen": a gentle
high-shelf lift and a very short, clean reverb, nothing robotic. The previous files are kept in specs/voices/edge-backup/."""
import json, os, subprocess, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SPECS = os.path.dirname(ROOT)
SRC = os.path.join(SPECS, "voices", sys.argv[1] if len(sys.argv) > 1 else "higgsfield")
OUT = os.path.join(ROOT, "Assets", "GeneratedSFX")
lines = json.load(open(os.path.join(SPECS, "voice-lines.json")))["lines"]
SHEEN = "highshelf=f=5500:g=3,aecho=0.85:0.5:18|37:0.18|0.10,"
for l in lines:
    src = next((os.path.join(SRC, l["id"] + ext) for ext in (".wav", ".mp3", ".flac", ".ogg") if os.path.exists(os.path.join(SRC, l["id"] + ext))), None)
    if not src:
        print("MISSING", l["id"]); continue
    fx = SHEEN if l["speaker"] == "assistant" else ""
    out = os.path.join(OUT, l["id"] + ".wav")
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", src, "-af", fx + "loudnorm=I=-18:TP=-1.5:LRA=11",
                    "-ar", "44100", "-ac", "1", "-c:a", "pcm_s16le", out], check=True)
    print(l["id"], "<-", os.path.relpath(src, SPECS), "(AI sheen)" if fx else "")
