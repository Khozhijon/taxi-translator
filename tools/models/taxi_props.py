#!/usr/bin/env python3
"""Self-made taxi props (Istanbul taxi details), world cm unless noted:
  Assets/Models/TaxiInterior/TaxiProps.glb  tulip tea glass (cay) on a saucer, a small family photo
      frame, a gold/red tassel fringe along the dashboard edge, a yellow-red team-colours pennant
      (generic, no club or logo).
  Assets/Models/TaxiInterior/Tespih.glb     prayer beads loop + tassel, LOCAL cm with the hanging point
      at the origin (it swings from the mirror at runtime).
usage: python3 tools/models/taxi_props.py"""
import json, math, os, subprocess
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(os.path.dirname(os.path.dirname(HERE)), "Assets", "Models", "TaxiInterior")
MATS = {
    "Tea": {"color": [0.62, 0.16, 0.05], "rough": 0.15},
    "GlassRim": {"color": [0.92, 0.94, 0.96], "rough": 0.1, "metal": 0.2},
    "Saucer": {"color": [0.97, 0.97, 0.95], "rough": 0.3},
    "SaucerTrim": {"color": [0.75, 0.12, 0.12], "rough": 0.4},
    "Frame": {"color": [0.36, 0.22, 0.12], "rough": 0.6},
    "PhotoSky": {"color": [0.55, 0.78, 0.95], "rough": 0.6},
    "PhotoPeople": {"color": [0.95, 0.72, 0.55], "rough": 0.6},
    "PhotoShirt": {"color": [0.85, 0.3, 0.3], "rough": 0.6},
    "TasselGold": {"color": [0.95, 0.75, 0.25], "rough": 0.5, "metal": 0.3},
    "TasselRed": {"color": [0.8, 0.1, 0.1], "rough": 0.6},
    "PennantYellow": {"color": [0.98, 0.82, 0.1], "rough": 0.6},
    "PennantRed": {"color": [0.82, 0.1, 0.1], "rough": 0.6},
    "Stick": {"color": [0.2, 0.2, 0.22], "rough": 0.5},
    "Bead": {"color": [0.45, 0.12, 0.08], "rough": 0.25},
}


def p(name, mat, c, s, r=0.3, seg=3, **kw):
    d = {"name": name, "mat": mat, "c": list(c), "s": list(s), "r": r, "seg": seg}
    d.update(kw)
    return d


props = []
# Tea glass on its saucer, on the dash right of the meter.
gx, gy, gz = 46, -31.4, -141.5
props.append(p("Saucer", "Saucer", (gx, gy + 0.3, gz), (6.4, 0.6, 6.4), type="disc", seg=24))
props.append(p("SaucerTrim", "SaucerTrim", (gx, gy + 0.62, gz), (6.0, 0.1, 6.0), type="disc", seg=24))
props.append(p("GlassBottom", "Tea", (gx, gy + 1.9, gz), (3.0, 2.6, 3.0), r=1.3, seg=5))
props.append(p("GlassWaist", "Tea", (gx, gy + 3.4, gz), (2.1, 1.0, 2.1), r=0.9, seg=4))
props.append(p("GlassTop", "Tea", (gx, gy + 4.9, gz), (3.3, 2.6, 3.3), r=1.4, seg=5))
props.append(p("GlassRim", "GlassRim", (gx, gy + 6.25, gz), (3.4, 0.3, 3.4), r=0.15, seg=3))
# Small family photo frame on the dash, driver side, tilted back toward the cabin.
fx, fy, fz = -24, -28.6, -142
props.append(p("PhotoFrame", "Frame", (fx, fy, fz), (6.2, 4.6, 0.5), r=0.25, seg=2, rot=[-15, 10, 0]))
props.append(p("PhotoSky", "PhotoSky", (fx, fy, fz + 0.3), (5.2, 3.6, 0.1), r=0.1, seg=1, rot=[-15, 10, 0], pivot=[fx, fy, fz]))
for i, dx in enumerate((-1.2, 0.0, 1.3)):
    h = 1.6 if i != 1 else 1.1
    props.append(p(f"PhotoHead{i}", "PhotoPeople", (fx + dx, fy - 0.2 + h * 0.45, fz + 0.4), (0.7, 0.7, 0.1), r=0.3, seg=2, rot=[-15, 10, 0], pivot=[fx, fy, fz]))
    props.append(p(f"PhotoBody{i}", "PhotoShirt", (fx + dx, fy - 0.9, fz + 0.4), (1.0, h * 0.9, 0.1), r=0.3, seg=2, rot=[-15, 10, 0], pivot=[fx, fy, fz]))
# Tassel fringe hanging from the dashboard's top edge (facing the cabin).
for i, x in enumerate(range(-40, 72, 3)):
    mat = "TasselGold" if i % 2 == 0 else "TasselRed"
    props.append(p(f"Tassel{i}", mat, (x, -34.2, -135.8), (0.7, 3.6, 0.7), r=0.3, seg=2))
    props.append(p(f"TasselKnot{i}", "TasselGold", (x, -32.3, -135.8), (1.0, 0.8, 1.0), r=0.4, seg=2))
# Team-colours pennant (generic yellow-red stripes, no logo) on a little stick by the windshield.
sx, sy, sz = -4, -24, -146
props.append(p("PennantStick", "Stick", (sx, sy, sz), (0.4, 14, 0.4), r=0.18, seg=2))
for k in range(5):
    w = 9.0 - k * 1.8
    props.append(p(f"Pennant{k}", "PennantYellow" if k % 2 == 0 else "PennantRed",
                   (sx + 0.2 + w / 2, sy + 6.5 - k * 1.1, sz), (w, 1.1, 0.15), r=0.05, seg=1))

beads = []
# Tespih: 33 beads on an oval loop hanging below the origin, with a gold tassel at the bottom.
for i in range(33):
    a = 2 * math.pi * i / 33
    x = 1.7 * math.sin(a); y = -4.2 + 4.0 * math.cos(a)
    beads.append(p(f"Bead{i}", "Bead", (x, y, 0), (0.75, 0.75, 0.75), r=0.37, seg=3))
beads.append(p("TespihImame", "Bead", (0, -8.9, 0), (0.9, 1.6, 0.9), r=0.42, seg=3))
beads.append(p("TespihTassel", "TasselGold", (0, -11.0, 0), (0.8, 2.8, 0.8), r=0.35, seg=2))


def build(slug, glb, parts):
    spec = {"merge": True, "unitCm": True, "materials": MATS, "parts": parts}
    sp = os.path.join(HERE, slug + ".json")
    json.dump(spec, open(sp, "w"), indent=1)
    subprocess.run(["node", os.path.join(HERE, "rounded_glb.js"), sp, os.path.join(OUT, glb)], check=True)


build("taxi-props", "TaxiProps.glb", props)
build("tespih", "Tespih.glb", beads)
