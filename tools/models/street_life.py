#!/usr/bin/env python3
"""Self-made low-poly street life for the Istanbul street (cm, each model centred on its base,
facing +Z = its forward). Written to Assets/Models/StreetLife/:
  CatSit.glb, CatWalk.glb, CatLick.glb   street cats (ginger / tabby / white-black)
  Gull.glb                              a seagull gliding (wings spread)
  SimitCart.glb                         red simit cart with sesame rings
  Tram.glb                              red tram car (generic, no operator logo)
  Person1.glb .. Person3.glb            simple pedestrians
  Taxi.glb, Dolmus.glb                  other yellow taxis and a dolmus minibus
  Ferry.glb                             a white Bosphorus ferry
  GalataTower.glb                       a round stone tower with a conical cap (generic silhouette)
usage: python3 tools/models/street_life.py"""
import json, os, subprocess
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(os.path.dirname(os.path.dirname(HERE)), "Assets", "Models", "StreetLife")
os.makedirs(OUT, exist_ok=True)
M = {
    "Ginger": {"color": [0.92, 0.55, 0.22], "rough": 0.8}, "Tabby": {"color": [0.5, 0.45, 0.4], "rough": 0.8},
    "White": {"color": [0.95, 0.95, 0.93], "rough": 0.8}, "Black": {"color": [0.1, 0.1, 0.11], "rough": 0.7},
    "Pink": {"color": [0.95, 0.6, 0.65], "rough": 0.6}, "Grey": {"color": [0.6, 0.62, 0.66], "rough": 0.7},
    "Beak": {"color": [0.98, 0.75, 0.2], "rough": 0.6}, "Red": {"color": [0.85, 0.12, 0.12], "rough": 0.6},
    "Simit": {"color": [0.78, 0.5, 0.22], "rough": 0.7}, "Glass": {"color": [0.35, 0.5, 0.62], "rough": 0.15, "metal": 0.3},
    "Cream": {"color": [0.96, 0.92, 0.8], "rough": 0.7}, "Yellow": {"color": [0.98, 0.8, 0.12], "rough": 0.45},
    "Tyre": {"color": [0.08, 0.08, 0.09], "rough": 0.8}, "Skin": {"color": [0.85, 0.65, 0.5], "rough": 0.7},
    "Blue": {"color": [0.2, 0.35, 0.7], "rough": 0.7}, "Green": {"color": [0.25, 0.55, 0.35], "rough": 0.7},
    "Stone": {"color": [0.72, 0.66, 0.58], "rough": 0.9}, "Slate": {"color": [0.35, 0.4, 0.48], "rough": 0.6},
}


def b(name, mat, c, s, r=None, seg=3, **kw):
    if r is None:
        r = min(s) * 0.3
    d = {"name": name, "mat": mat, "c": list(c), "s": list(s), "r": r, "seg": seg}
    d.update(kw)
    return d


def cat(fur, belly, pose):
    p = []
    if pose == "sit":
        p += [b("Body", fur, (0, 14, -2), (16, 22, 20), 7), b("Chest", belly, (0, 14, 6), (10, 14, 4), 3),
              b("Head", fur, (0, 30, 4), (13, 11, 11), 5), b("Tail", fur, (6, 3, -12), (4, 4, 18), 2, rot=[0, 30, 0])]
    else:
        y = 16
        p += [b("Body", fur, (0, y, 0), (13, 13, 30), 6), b("Head", fur, (0, y + 9, 18), (12, 11, 11), 5),
              b("Tail", fur, (0, y + 8, -20), (3.5, 16, 3.5), 1.7, rot=[-25, 0, 0])]
        for dx, dz in ((-4, 10), (4, 10), (-4, -10), (4, -10)):
            p.append(b("Leg", fur, (dx, 5, dz), (3.5, 11, 3.5), 1.6))
        if pose == "lick":  # head turned down toward a raised front paw
            p[1] = b("Head", fur, (2, y + 4, 14), (12, 11, 11), 5, rot=[30, 20, 0])
            p.append(b("Paw", belly, (3, 16, 18), (3.5, 8, 3.5), 1.6, rot=[-60, 0, 0]))
    hy = p[[x["name"] for x in p].index("Head")]["c"]
    for sx in (-1, 1):
        p.append(b("Ear", fur, (hy[0] + sx * 3.5, hy[1] + 6.5, hy[2]), (3.5, 4, 2), 1))
    p.append(b("Nose", "Pink", (hy[0], hy[1] - 0.5, hy[2] + 5.6), (1.6, 1.2, 1), 0.4))
    return p


def car(body, roof, length, height, width=180):
    p = [b("Body", body, (0, 55, 0), (width, 60, length), 18, 3),
         b("Cabin", body, (0, 105, -length * 0.05), (width - 20, 45, length * 0.55), 14, 3),
         b("Windows", "Glass", (0, 108, -length * 0.05), (width - 16, 32, length * 0.56), 10, 2)]
    if height > 200:
        p[1] = b("Cabin", body, (0, 140, 0), (width - 10, 120, length - 40), 16, 3)
        p[2] = b("Windows", "Glass", (0, 150, 0), (width - 6, 50, length - 60), 10, 2)
    if roof:
        p.append(b("Sign", roof, (0, 135 if height < 200 else 205, 0), (50, 16, 22), 5))
    for sx in (-1, 1):
        for sz in (-1, 1):
            p.append(b("Tyre", "Tyre", (sx * (width / 2 - 15), 32, sz * length * 0.32), (24, 64, 64), 30, 4))
    return p


def person(top, bottom):
    return [b("Legs", bottom, (0, 45, 0), (26, 90, 18), 8), b("Torso", top, (0, 120, 0), (40, 60, 24), 10),
            b("Head", "Skin", (0, 168, 0), (22, 26, 22), 10), b("Arms", top, (0, 118, 0), (52, 50, 14), 7)]


models = {
    "CatSit": cat("Ginger", "White", "sit"),
    "CatWalk": cat("Tabby", "White", "walk"),
    "CatLick": cat("White", "Black", "lick"),
    "Gull": [b("Body", "White", (0, 0, 0), (12, 12, 40), 6), b("Head", "White", (0, 4, 20), (10, 10, 12), 5),
             b("Beak", "Beak", (0, 3, 28), (3, 3, 7), 1.2), b("WingL", "Grey", (-38, 2, 0), (62, 2.5, 20), 1.2, rot=[0, 0, 10]),
             b("WingR", "Grey", (38, 2, 0), (62, 2.5, 20), 1.2, rot=[0, 0, -10]), b("Tail", "Grey", (0, 1, -24), (14, 2, 12), 1)],
    "SimitCart": [b("Box", "Red", (0, 90, 0), (120, 70, 70), 8), b("GlassTop", "Glass", (0, 150, 0), (110, 50, 60), 6),
                  b("Roof", "Red", (0, 182, 0), (130, 8, 80), 3)] +
                 [b("Simit", "Simit", (-40 + 26 * i, 140, 0), (22, 6, 22), 3, type="disc", seg=20) for i in range(4)] +
                 [b("Wheel", "Tyre", (sx * 55, 28, 0), (8, 56, 56), 28, 4) for sx in (-1, 1)],
    "Tram": [b("Body", "Red", (0, 160, 0), (260, 230, 1400), 30, 3), b("Windows", "Glass", (0, 200, 0), (266, 90, 1300), 10, 2),
             b("Stripe", "Cream", (0, 110, 0), (264, 20, 1380), 5, 1), b("Pantograph", "Black", (0, 300, 0), (120, 40, 20), 5)],
    "Person1": person("Blue", "Black"), "Person2": person("Red", "Slate"), "Person3": person("Green", "Black"),
    "Taxi": car("Yellow", "Black", 440, 150),
    "Dolmus": car("Cream", None, 560, 260, 200) + [b("Band", "Yellow", (0, 95, 0), (204, 18, 562), 4, 1)],
    "Ferry": [b("Hull", "White", (0, 150, 0), (900, 300, 3200), 120, 3), b("Deck", "White", (0, 380, 200), (760, 180, 2200), 40, 2),
              b("Windows", "Glass", (0, 390, 200), (770, 70, 2150), 20, 2), b("Funnel", "Black", (0, 560, 300), (180, 220, 260), 60, 3),
              b("Band", "Red", (0, 70, 0), (905, 40, 3205), 15, 1)],
    "GalataTower": [b("Base", "Stone", (0, 900, 0), (1500, 1800, 1500), 700, 6), b("Upper", "Stone", (0, 2300, 0), (1650, 1000, 1650), 780, 6),
                    b("Balcony", "Slate", (0, 2850, 0), (1800, 120, 1800), 850, 6), b("Cone", "Slate", (0, 3450, 0), (1300, 1200, 1300), 600, 6),
                    b("Tip", "Slate", (0, 4150, 0), (300, 500, 300), 140, 3)]
              + [b("Window", "Glass", (0, 600 + 450 * k, 760), (200, 260, 40), 20, 1) for k in range(4)],
}
for name, parts in models.items():
    sp = os.path.join(HERE, "sl-" + name.lower() + ".json")
    json.dump({"merge": True, "unitCm": True, "materials": M, "parts": parts}, open(sp, "w"))
    subprocess.run(["node", os.path.join(HERE, "rounded_glb.js"), sp, os.path.join(OUT, name + ".glb")], check=True, stdout=subprocess.DEVNULL)
print("wrote", len(models), "models to", OUT)
