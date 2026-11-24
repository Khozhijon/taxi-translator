#!/usr/bin/env python3
"""Builds the back-seat and taxi-detail GLBs for the Taxi Translator Lens (all self-made).

  TaxiRear.glb     rear bench (cushion lip, backrest), the seated passenger's body (legs,
                   hips, torso against the backrest, shoulders, neck, left arm on the centre
                   armrest) and the cabin extension behind the B-pillars.
  TaxiDetails.glb  taxi meter, dashboard TAXI light, phone mount with a navigation screen,
                   rear-view mirror with a Turkish nazar (evil-eye) charm, yellow/black checker
                   bands (dashboard, seat backs), sun visors, the driver's licence card on the
                   back of the front passenger seat.

World centimetres (unitCm), no recentring: instantiate each GLB at the origin, scale 1.
Cabin reference: tools/models/taxi-cabin.json (windshield z -150, front seats at z -100,
dash top y -32, roof y 45, doors x -66 / 86). No brands or logos.
usage: python3 tools/models/taxi_rear_details.py   (writes the JSON specs + GLBs)
"""
import json
import os
import subprocess

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
OUT = os.path.join(ROOT, "Assets", "Models", "TaxiInterior")


def part(name, mat, c, s, r=1.0, seg=6, dz=0, **kw):
    c = [c[0], c[1], c[2] + dz]
    p = {"name": name, "mat": mat, "c": c, "s": list(s), "r": r, "seg": seg}
    if "pivot" in kw:
        kw["pivot"] = [kw["pivot"][0], kw["pivot"][1], kw["pivot"][2] + dz]
    p.update(kw)
    return p


# ---------------------------------------------------------------- rear + passenger legs
rear_mats = {
    "BenchLeather": {"color": [0.55, 0.32, 0.18], "rough": 0.42},
    "BenchInsert": {"color": [0.8, 0.62, 0.42], "rough": 0.8},
    "Trousers": {"color": [0.16, 0.2, 0.32], "rough": 0.85},
    "TrouserSeam": {"color": [0.11, 0.14, 0.24], "rough": 0.85},
    "Shoe": {"color": [0.12, 0.09, 0.08], "rough": 0.35},
    "Jacket": {"color": [0.16, 0.2, 0.32], "rough": 0.85},
    "Shirt": {"color": [0.92, 0.92, 0.94], "rough": 0.7},
    "Skin": {"color": [0.96, 0.74, 0.56], "rough": 0.6},
    "Sole": {"color": [0.85, 0.83, 0.78], "rough": 0.7},
    "CabinPanel": {"color": [0.36, 0.34, 0.36], "rough": 0.65},
    "Headliner": {"color": [0.78, 0.76, 0.72], "rough": 0.9},
    "Carpet": {"color": [0.2, 0.2, 0.22], "rough": 0.95},
}
rear = []
# The back seat sits REAR_DZ cm further back than a compact car's would, so the narrow SPECS
# view from the back-right eye (seatEye z = 75 + REAR_DZ) still holds both front seats and
# the driver (a long-wheelbase taxi cabin).
REAR_DZ = 65
# Rear bench and the seated passenger, in WORLD cm (dz=0). The eye stays at seatEye (30, 12, 140),
# so the narrow SPECS start view keeps both front seats AND the knees: the passenger sits
# upright (torso ~95-100 deg from the thighs) against a near-upright backrest, the seat cushion
# rises slightly toward the front (like a car seat), the knees are bent ~90 deg just past the
# cushion edge, the shins hang straight down and the shoes rest flat on a raised rear floor (top y -80.5).
# Stylised proportions: the thighs (~65 cm hip to knee) are longer than real, so the
# knees stay inside the view from the fixed eye; the side view still reads as sitting upright.
SEAT_TILT = 7.4   # cushion and thighs rise toward the front (deg)
rear.append(part("BenchCushion", "BenchLeather", (10, -45.5, 130.5), (132, 16, 79), r=7, seg=7, rot=[SEAT_TILT, 0, 0]))
rear.append(part("BenchInsertL", "BenchInsert", (-14, -36.7, 131.5), (40, 1.6, 64), r=0.8, seg=4, rot=[SEAT_TILT, 0, 0], pivot=[10, -45.5, 130.5]))
rear.append(part("BenchInsertR", "BenchInsert", (34, -36.7, 131.5), (40, 1.6, 64), r=0.8, seg=4, rot=[SEAT_TILT, 0, 0], pivot=[10, -45.5, 130.5]))
rear.append(part("BenchLip", "BenchLeather", (10, -37.5, 93.5), (132, 11, 9), r=4.5, seg=6))
# Backrest, near upright (12 deg, top toward the rear).
rear.append(part("BenchBack", "BenchLeather", (10, -8, 172.25), (132, 76, 16), r=7, seg=7, rot=[10, 0, 0]))
rear.append(part("BenchBase", "Carpet", (10, -66, 129), (130, 29, 72), r=4, seg=4))
# Raised rear floor under the back seat and the passenger's feet (top y -80.5): with the fixed
# eye the seat sits high, so this keeps the shins a natural length. Hidden from the first-person
# view (far below the bottom edge); it reads as a footwell step in side views.
rear.append(part("RearFloorRiser", "Carpet", (10, -98, 117), (148, 35, 146), r=2, seg=3))
# Fold-down centre armrest left of the passenger.
rear.append(part("CenterArmrest", "BenchLeather", (11, -33, 137.5), (13, 11, 55), r=4.5, seg=6))
rear.append(part("CupHolder", "Carpet", (11, -27.6, 118), (8, 0.8, 8), r=3.5, seg=4))
# Legs (body centre x = 35): thighs on the tilted cushion, knees, vertical shins, flat shoes.
for side, x in (("L", 26), ("R", 44)):
    rear.append(part("Thigh" + side, "Trousers", (x, -27.8, 117), (17, 15, 82), r=7, seg=7, rot=[SEAT_TILT, 0, 0]))
    rear.append(part("ThighSeam" + side, "TrouserSeam", (x + (8.2 if side == "R" else -8.2), -27.8, 117), (1.0, 13.5, 76), r=0.4, seg=3, rot=[SEAT_TILT, 0, 0]))
    rear.append(part("Knee" + side, "Trousers", (x, -23.5, 84), (17.5, 16.5, 15), r=7.5, seg=8))
    rear.append(part("Shin" + side, "Trousers", (x, -49.5, 82), (15, 43, 14.5), r=6.5, seg=7))
    rear.append(part("Shoe" + side, "Shoe", (x, -75.5, 72), (12, 9, 27), r=4.5, seg=6))
    rear.append(part("Sole" + side, "Sole", (x, -79.5, 72), (12.4, 2, 27.4), r=1, seg=4))
# Hips and an upright torso (jacket) reclined 15 deg against the backrest; shoulders, collar, neck.
rear.append(part("Pelvis", "Trousers", (35, -30, 148), (36, 22, 28), r=9, seg=7))
rear.append(part("Belt", "TrouserSeam", (35, -21, 148.5), (36.4, 3, 26), r=1.2, seg=3, rot=[12, 0, 0]))
rear.append(part("Torso", "Jacket", (35, -12, 152), (36, 36, 22), r=9, seg=7, rot=[12, 0, 0]))
rear.append(part("JacketOpening", "Shirt", (35, -5, 140.8), (9, 22, 1.2), r=0.6, seg=3, rot=[12, 0, 0], pivot=[35, -12, 152]))
rear.append(part("ShoulderL", "Jacket", (18.5, -1, 154), (13, 12, 18), r=6, seg=6))
rear.append(part("ShoulderR", "Jacket", (51.5, -1, 154), (13, 12, 18), r=6, seg=6))
rear.append(part("Collar", "Shirt", (35, 4, 150), (15, 4, 14), r=2, seg=4))
rear.append(part("Neck", "Skin", (33, 5, 151.5), (10, 9, 10), r=4.5, seg=5))
# Left arm: upper arm hanging down, forearm on the centre armrest, hand on its front end.
# (The right arm belongs to PassengerHandRig: resting on the thigh, or raised for the air pinch.)
rear.append(part("UpperArmL", "Jacket", (15, -15, 153), (10, 24, 11), r=4.8, seg=6))
rear.append(part("ForearmL", "Jacket", (13, -23.5, 135), (9.6, 8.4, 34), r=4, seg=6))
rear.append(part("CuffL", "Shirt", (13, -23.5, 117.2), (8.4, 7.4, 2.4), r=1.2, seg=4))
rear.append(part("HandL", "Skin", (13.5, -24, 110), (8, 4, 11), r=1.8, seg=5))
# Cabin extension behind the B-pillars (doors, window frames, roof, floor) up to the back.
BACK_Z = 125 + REAR_DZ
for side, x in (("L", -66), ("R", 86)):
    inward = 2 if side == "L" else -2
    rear.append(part("RearDoor2" + side, "CabinPanel", (x, -76, (47 + BACK_Z) / 2), (5, 66, BACK_Z - 47), r=2, seg=4))
    rear.append(part("CPillar" + side, "CabinPanel", (x + inward, 0, BACK_Z - 8), (6, 82, 14), r=2, seg=4))
    rear.append(part("RoofSide2" + side, "CabinPanel", (x + inward, 40, (14 + BACK_Z) / 2), (6, 6, BACK_Z - 14), r=2, seg=4))
rear.append(part("Headliner2", "Headliner", (10, 45, (14 + BACK_Z) / 2), (154, 4, BACK_Z - 14), r=1.5, seg=4))
rear.append(part("Carpet2", "Carpet", (10, -117, (48 + BACK_Z) / 2), (148, 3, BACK_Z - 48), r=1, seg=3))

# ---------------------------------------------------------------- taxi details
det_mats = {
    "MeterBody": {"color": [0.08, 0.08, 0.09], "rough": 0.4},
    "MeterLED": {"color": [0.1, 0.03, 0.03], "rough": 0.3, "emissive": [0.06, 0.0, 0.0]},  # dark display; red digits on top
    "TaxiLight": {"color": [1.0, 0.86, 0.2], "rough": 0.3, "emissive": [1.0, 0.8, 0.15]},
    "CheckYellow": {"color": [0.98, 0.8, 0.12], "rough": 0.45},
    "CheckBlack": {"color": [0.06, 0.06, 0.07], "rough": 0.45},
    "PhoneBody": {"color": [0.1, 0.1, 0.11], "rough": 0.3},
    "PhoneScreen": {"color": [0.12, 0.3, 0.5], "rough": 0.2, "emissive": [0.15, 0.38, 0.62]},
    "NavRoad": {"color": [0.9, 0.92, 0.95], "rough": 0.3, "emissive": [0.8, 0.82, 0.85]},
    "NavRoute": {"color": [0.2, 0.9, 0.45], "rough": 0.3, "emissive": [0.15, 0.9, 0.4]},
    "MountArm": {"color": [0.15, 0.15, 0.16], "rough": 0.5},
    "MirrorBody": {"color": [0.1, 0.1, 0.11], "rough": 0.45},
    "MirrorGlass": {"color": [0.78, 0.84, 0.9], "rough": 0.08, "metal": 0.9},
    "NazarBlue": {"color": [0.05, 0.25, 0.75], "rough": 0.15},
    "NazarWhite": {"color": [0.95, 0.96, 0.98], "rough": 0.15},
    "NazarLight": {"color": [0.45, 0.75, 0.98], "rough": 0.15},
    "NazarBlack": {"color": [0.03, 0.03, 0.05], "rough": 0.15},
    "Cord": {"color": [0.85, 0.15, 0.12], "rough": 0.7},
    "Visor": {"color": [0.7, 0.68, 0.64], "rough": 0.85},
    "CardFace": {"color": [0.96, 0.95, 0.9], "rough": 0.6},
    "CardHeader": {"color": [0.98, 0.78, 0.12], "rough": 0.5},
    "CardPhoto": {"color": [0.35, 0.72, 0.35], "rough": 0.6},
    "CardLines": {"color": [0.3, 0.32, 0.38], "rough": 0.6},
    "CardHolder": {"color": [0.2, 0.2, 0.22], "rough": 0.3},
}
det = []
# Taxi meter on the dash top, right of the centre stack, display facing the passenger.
det.append(part("MeterBody", "MeterBody", (30, -27.5, -145), (18, 8, 10), r=1.5, seg=5))
det.append(part("MeterFace", "MeterLED", (30, -27.2, -139.9), (13, 3.6, 0.6), r=0.4, seg=3))
det.append(part("MeterFoot", "MeterBody", (30, -31.6, -146), (10, 1.5, 7), r=0.6, seg=3))
# Dashboard TAXI light (the "for hire" sign behind the windshield), lit yellow.
det.append(part("TaxiLightBox", "TaxiLight", (-2, -25.5, -149), (26, 9, 4), r=1.8, seg=5))
det.append(part("TaxiLightBase", "CheckBlack", (-2, -30.6, -149), (28, 1.6, 6), r=0.6, seg=3))
# Phone mount with a navigation screen (left of the wheel, on the dash), facing the driver/back.
det.append(part("MountArm", "MountArm", (-46, -31, -141), (2.2, 6, 2.2), r=1, seg=3, rot=[-20, 0, 0]))
det.append(part("PhoneBody", "PhoneBody", (-46, -22, -140), (16, 9, 1.2), r=1, seg=4, rot=[-12, 10, 0]))
det.append(part("PhoneScreen", "PhoneScreen", (-46, -22, -139.3), (14.6, 7.6, 0.3), r=0.6, seg=3, rot=[-12, 10, 0], pivot=[-46, -22, -140]))
det.append(part("NavRoad1", "NavRoad", (-46, -22.5, -139.1), (14, 0.7, 0.2), r=0.2, seg=2, rot=[-12, 10, 0], pivot=[-46, -22, -140]))
det.append(part("NavRoad2", "NavRoad", (-49, -22, -139.1), (0.7, 7, 0.2), r=0.2, seg=2, rot=[-12, 10, 0], pivot=[-46, -22, -140]))
det.append(part("NavRoute", "NavRoute", (-44, -20.5, -139.0), (6, 0.9, 0.2), r=0.3, seg=2, rot=[-12, 10, 0], pivot=[-46, -22, -140]))
# Rear-view mirror hanging from the windshield header, nazar charm on a red cord.
det.append(part("MirrorStem", "MirrorBody", (10, 33, -148), (2, 6, 2), r=0.8, seg=3))
det.append(part("MirrorBody", "MirrorBody", (10, 26.5, -146.5), (26, 8, 4), r=2.5, seg=5))
det.append(part("MirrorGlass", "MirrorGlass", (10, 26.5, -144.4), (23.5, 6, 0.3), r=1.8, seg=4))
det.append(part("NazarCord", "Cord", (16, 18, -146), (0.5, 11, 0.5), r=0.2, seg=2))
det.append(part("NazarBlue", "NazarBlue", (16, 10, -146), (6.5, 6.5, 1.0), type="disc", seg=28))
det.append(part("NazarWhite", "NazarWhite", (16, 10, -145.4), (4.4, 4.4, 0.8), type="disc", seg=24))
det.append(part("NazarLight", "NazarLight", (16, 10, -145.0), (2.8, 2.8, 0.8), type="disc", seg=20))
det.append(part("NazarBlack", "NazarBlack", (16, 10, -144.6), (1.4, 1.4, 0.8), type="disc", seg=16))
det.append(part("TasselBead", "Cord", (16, 5.5, -146), (1.6, 2.4, 1.6), r=0.7, seg=3))
# Sun visors folded up against the headliner.
det.append(part("VisorL", "Visor", (-26, 40.5, -142), (36, 2, 15), r=1, seg=3))
det.append(part("VisorR", "Visor", (44, 40.5, -142), (36, 2, 15), r=1, seg=3))
# Yellow/black checker band on the dash front and on both front seat backs.
def checker(prefix, x0, x1, y, z, cell=5.0, h=2.6, d=0.8, rows=2):
    n = int((x1 - x0) // cell)
    for i in range(n):
        for r in range(rows):
            mat = "CheckYellow" if (i + r) % 2 == 0 else "CheckBlack"
            det.append(part(f"{prefix}{i}_{r}", mat, (x0 + cell * (i + 0.5), y - r * h, z), (cell, h, d), r=0.15, seg=1))
checker("DashCheck", -60, 80, -45.2, -141.5)
for name, sx in (("SeatCheckL", -22), ("SeatCheckR", 40)):
    checker(name, sx - 24, sx + 24, -40, -61.8, cell=4.0, h=2.4, d=0.6)
# Driver's licence card in a holder on the back of the front passenger seat (faces the rear).
det.append(part("CardHolder", "CardHolder", (40, -55, -57.0), (24, 15.5, 0.8), r=1.2, seg=3))
det.append(part("CardFace", "CardFace", (40, -55, -56.5), (21.5, 13, 0.3), r=0.8, seg=3))
det.append(part("CardHeader", "CardHeader", (40, -50, -56.3), (21.5, 3, 0.3), r=0.6, seg=2))
det.append(part("CardPhoto", "CardPhoto", (33.5, -56.5, -56.3), (6.5, 7.5, 0.3), r=0.5, seg=2))
for i, w in enumerate((11, 9, 10, 7)):
    det.append(part(f"CardLine{i}", "CardLines", (39 + w / 2, -53.2 - i * 2.1, -56.3), (w, 0.9, 0.3), r=0.3, seg=1))


def build(name, mats, parts):
    spec = {"merge": True, "unitCm": True, "materials": mats, "parts": parts}
    sp = os.path.join(HERE, name + ".json")
    with open(sp, "w") as f:
        json.dump(spec, f, indent=1)
    subprocess.run(["node", os.path.join(HERE, "rounded_glb.js"), sp, os.path.join(OUT, {"taxi-rear": "TaxiRear", "taxi-details": "TaxiDetails"}[name] + ".glb")], check=True)


build("taxi-rear", rear_mats, rear)
build("taxi-details", det_mats, det)
