#!/usr/bin/env python3
"""Self-made expression pieces for the lizard driver (centred, cm):
  Assets/Models/Lizard/LizardBrow.glb  one brow (dark green capsule), used twice
  Assets/Models/Lizard/SweatDrop.glb   a light-blue sweat drop (round bottom, pointed top)
  Assets/Models/Lizard/Receipt.glb     the small €30 receipt card he hands back (white paper, red header)
usage: python3 tools/models/lizard_extras.py"""
import json, os, subprocess
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(os.path.dirname(os.path.dirname(HERE)), "Assets", "Models", "Lizard")
os.makedirs(OUT, exist_ok=True)
M = {"Brow": {"color": [0.12, 0.32, 0.1], "rough": 0.7},
     "Sweat": {"color": [0.6, 0.85, 1.0], "rough": 0.05, "emissive": [0.15, 0.25, 0.35]},
     "Paper": {"color": [0.98, 0.97, 0.94], "rough": 0.8},
     "PaperRed": {"color": [0.85, 0.12, 0.1], "rough": 0.6},
     "Ink": {"color": [0.15, 0.15, 0.2], "rough": 0.7}}


def build(slug, glb, parts):
    sp = os.path.join(HERE, slug + ".json")
    json.dump({"merge": True, "unitCm": True, "materials": M, "parts": parts}, open(sp, "w"), indent=1)
    subprocess.run(["node", os.path.join(HERE, "rounded_glb.js"), sp, os.path.join(OUT, glb)], check=True)


build("lizard-brow", "LizardBrow.glb", [{"name": "Brow", "mat": "Brow", "c": [0, 0, 0], "s": [6.0, 1.3, 1.6], "r": 0.6, "seg": 4}])
build("sweat-drop", "SweatDrop.glb", [
    {"name": "DropBody", "mat": "Sweat", "c": [0, 0, 0], "s": [1.6, 1.7, 1.2], "r": 0.6, "seg": 5},
    {"name": "DropTip", "mat": "Sweat", "c": [0, 1.0, 0], "s": [0.7, 1.2, 0.6], "r": 0.3, "seg": 3}])
parts = [{"name": "Paper", "mat": "Paper", "c": [0, 0, 0], "s": [9, 12, 0.2], "r": 0.1, "seg": 1},
         {"name": "Header", "mat": "PaperRed", "c": [0, 4.9, 0.12], "s": [9, 2.2, 0.06], "r": 0.05, "seg": 1}]
for i, w in enumerate((6.5, 5.0, 6.0, 4.0)):
    parts.append({"name": f"Line{i}", "mat": "Ink", "c": [-4.5 + 0.8 + w / 2, 2.2 - i * 1.6, 0.12], "s": [w, 0.45, 0.04], "r": 0.1, "seg": 1})
parts.append({"name": "Total", "mat": "PaperRed", "c": [1.2, -4.4, 0.12], "s": [4.6, 1.2, 0.05], "r": 0.2, "seg": 1})
build("receipt", "Receipt.glb", parts)
