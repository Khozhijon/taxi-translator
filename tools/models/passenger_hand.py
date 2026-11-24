#!/usr/bin/env python3
"""Builds the passenger's cartoon right hand in two poses for the Apple-Vision-style air pinch:
  Assets/Models/Passenger/PassengerHandOpen.glb   relaxed hand, thumb and index apart
  Assets/Models/Passenger/PassengerHandPinch.glb  thumb tip touching the index tip
and the rest of the seated passenger that moves with the hand or the eye:
  Assets/Models/Passenger/PassengerArmRest.glb    right arm resting on the right thigh (world cm,
                                                  shown while the pinch hand is hidden)
  Assets/Models/Passenger/PassengerArmSegment.glb navy sleeve segment, 30 cm along Z, centred;
                                                  TaxiTranslatorPokeHand stretches two of them
                                                  (shoulder -> elbow -> sleeve) during the pinch
  Assets/Models/Passenger/PassengerHead.glb       head and hair in camera space (the camera looks
                                                  along -Z, the head sits just BEHIND it, so the
                                                  passenger never sees it; it reads in side views)
Hand frame (cm): knuckle line at z = 0, fingers along +Z, back of the hand up (+Y), palm down,
thumb on the -X side (right hand seen from above). Self-made from rounded boxes.
usage: python3 tools/models/passenger_hand.py
"""
import json
import math
import os
import subprocess

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(os.path.dirname(os.path.dirname(HERE)), "Assets", "Models", "Passenger")
os.makedirs(OUT, exist_ok=True)

MATS = {
    "HandSkin": {"color": [0.96, 0.74, 0.56], "rough": 0.6},
    "HandNail": {"color": [0.99, 0.86, 0.78], "rough": 0.35},
    "Sleeve": {"color": [0.16, 0.2, 0.32], "rough": 0.85},
    "Cuff": {"color": [0.92, 0.92, 0.94], "rough": 0.7},
}


def finger(name, pivot, length, width, pitch, yaw=0.0, mat="HandSkin"):
    """Rounded box from `pivot` (knuckle) along +Z, bent down by `pitch` and turned by `yaw` (deg)."""
    c = [pivot[0], pivot[1], pivot[2] + length / 2]
    return {"name": name, "mat": mat, "c": c, "s": [width, width, length], "r": width * 0.48, "seg": 6,
            "rot": [pitch, yaw, 0], "pivot": list(pivot)}


def tip(pivot, length, pitch, yaw):
    p, y = math.radians(pitch), math.radians(yaw)
    d = [math.sin(y) * math.cos(p), -math.sin(p), math.cos(y) * math.cos(p)]
    return [pivot[i] + d[i] * length for i in range(3)]


def aim(pivot, target):
    v = [target[i] - pivot[i] for i in range(3)]
    length = math.sqrt(sum(x * x for x in v))
    yaw = math.degrees(math.atan2(v[0], v[2]))
    pitch = math.degrees(math.atan2(-v[1], math.sqrt(v[0] ** 2 + v[2] ** 2)))
    return length, pitch, yaw


def hand(pinch):
    parts = [
        {"name": "Palm", "mat": "HandSkin", "c": [0.2, 0.0, -4.6], "s": [8.2, 2.7, 9.0], "r": 1.3, "seg": 7},
        {"name": "Cuff", "mat": "Cuff", "c": [0.2, -0.2, -10.4], "s": [8.0, 6.0, 2.4], "r": 1.2, "seg": 5},
        {"name": "Sleeve", "mat": "Sleeve", "c": [0.2, -0.4, -17.5], "s": [9.6, 7.6, 12.0], "r": 3.0, "seg": 6},
    ]
    # Middle, ring, pinky: relaxed and gently curled (a bit more when pinching).
    curl = 38 if not pinch else 46
    for name, x, ln in (("Middle", -0.3, 7.0), ("Ring", 1.7, 6.6), ("Pinky", 3.5, 5.4)):
        parts.append(finger(name, [x, 0.0, 0.0], ln, 1.85, curl))
    index_pivot = [-2.4, 0.1, 0.0]
    index_len = 7.4
    index_pitch = 14 if not pinch else 48
    parts.append(finger("Index", index_pivot, index_len, 1.9, index_pitch))
    itip = tip(index_pivot, index_len - 0.6, index_pitch, 0)
    parts.append({"name": "IndexNail", "mat": "HandNail", "c": [itip[0], itip[1] + 0.75, itip[2] - 0.6],
                  "s": [1.2, 0.35, 1.4], "r": 0.17, "seg": 3,
                  "rot": [index_pitch, 0, 0], "pivot": [itip[0], itip[1], itip[2]]})
    thumb_pivot = [-3.9, -1.1, -3.4]
    if pinch:
        # Thumb tip meets the index finger pad.
        target = [itip[0] - 0.1, itip[1] - 1.6, itip[2] - 0.2]
        ln, pitch, yaw = aim(thumb_pivot, target)
    else:
        ln, pitch, yaw = aim(thumb_pivot, [-6.4, -3.4, 2.6])
    parts.append(finger("Thumb", thumb_pivot, ln, 2.05, pitch, yaw))
    return parts


def mirror_x(parts):
    """Lens Studio's look rotation puts the model's +X on the viewer's left, so the hand is
    mirrored in X to read as a RIGHT hand on screen (thumb ends up on top when rolled)."""
    for p in parts:
        p["c"][0] = -p["c"][0]
        if "pivot" in p:
            p["pivot"][0] = -p["pivot"][0]
        if "rot" in p:
            p["rot"] = [p["rot"][0], -p["rot"][1], -p["rot"][2]]
    return parts


def build(slug, glb, parts, mats=MATS):
    spec = {"merge": True, "unitCm": True, "materials": mats, "parts": parts}
    sp = os.path.join(HERE, f"passenger-{slug}.json")
    with open(sp, "w") as f:
        json.dump(spec, f, indent=1)
    subprocess.run(["node", os.path.join(HERE, "rounded_glb.js"), sp, os.path.join(OUT, glb)], check=True)


for pose, pinch in (("Open", False), ("Pinch", True)):
    build(f"hand-{pose.lower()}", f"PassengerHand{pose}.glb", mirror_x(hand(pinch)))

# Right arm at rest (world cm, matches the upright seated body in taxi_rear_details.py: right
# shoulder at (51.5, -3, 154), right thigh rising 7.4 deg toward the knee at x = 44): upper arm
# hanging down the side, forearm along the thigh, hand palm-down on the thigh.
build("arm-rest", "PassengerArmRest.glb", [
    {"name": "UpperArmR", "mat": "Sleeve", "c": [55, -15, 153], "s": [10, 24, 11], "r": 4.8, "seg": 6},
    {"name": "ForearmR", "mat": "Sleeve", "c": [50, -17.5, 130], "s": [9.6, 8.4, 34], "r": 4, "seg": 6,
     "rot": [7.4, 0, 0]},
    {"name": "CuffR", "mat": "Cuff", "c": [49.8, -15.2, 112.5], "s": [8.4, 7.4, 2.4], "r": 1.2, "seg": 4,
     "rot": [7.4, 0, 0]},
    {"name": "HandR", "mat": "HandSkin", "c": [49.5, -14.5, 106], "s": [8, 4, 11], "r": 1.8, "seg": 5,
     "rot": [7.4, 0, 0]},
])
# Sleeve segment for the raised arm (30 cm nominal; scaled along Z at runtime).
build("arm-segment", "PassengerArmSegment.glb", [
    {"name": "Segment", "mat": "Sleeve", "c": [0, 0, 0], "s": [9.6, 8.6, 30], "r": 4.2, "seg": 6},
])
# Head in camera space (camera at the origin looking along -Z): face plane 2 cm behind the eye.
HEAD_MATS = dict(MATS, Hair={"color": [0.16, 0.11, 0.08], "rough": 0.8})
build("head", "PassengerHead.glb", [
    {"name": "Skull", "mat": "HandSkin", "c": [0, -1, 11.5], "s": [18, 21, 19], "r": 8, "seg": 8},
    {"name": "HairTop", "mat": "Hair", "c": [0, 7.5, 12.5], "s": [19.4, 9, 20], "r": 4.5, "seg": 6},
    {"name": "HairBack", "mat": "Hair", "c": [0, 2, 19.5], "s": [19.4, 17, 5], "r": 2.4, "seg": 5},
    {"name": "EarL", "mat": "HandSkin", "c": [-9.4, -1, 12], "s": [2.4, 5, 4], "r": 1.1, "seg": 4},
    {"name": "EarR", "mat": "HandSkin", "c": [9.4, -1, 12], "s": [2.4, 5, 4], "r": 1.1, "seg": 4},
], HEAD_MATS)
