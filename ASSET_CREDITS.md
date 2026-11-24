# Asset credits

Third-party 3D models used in the Taxi Translator Lens. Both were downloaded from Poly Pizza's official download server on 22 Nov 2026, checked to be plain glTF binary files (geometry and materials only, no external links), and imported into `Assets/Models/ThirdParty/`.

| Model | Author | Licence | Source | Used as | Changes made |
|---|---|---|---|---|---|
| Dino (from the Ultimate Monsters Bundle) | Quaternius | CC0 1.0 (public domain) | https://poly.pizza/m/wuerCFCWNR | The lizard taxi driver (`Assets/Models/ThirdParty/LizardDriver_QuaterniusDino.glb`) | Material colours changed (green body, yellow belly and spikes, lighter eyes and teeth); scaled and seated in the driver's seat; only the Idle animation is used; arms re-aimed toward the steering wheel at runtime by `TaxiTranslatorDriverArmPose.ts` |
| Steering wheel | Poly by Google | CC-BY 3.0 (https://creativecommons.org/licenses/by/3.0/) | https://poly.pizza/m/bIYbhKwE4L0 | The taxi's steering wheel (`Assets/Models/ThirdParty/SteeringWheel_PolyGoogle.glb`) | Spoke colour changed to brushed metal, rim darkened; rotated and scaled to 36 cm |

Attribution line for the CC-BY model: "Steering wheel" by Poly by Google, licensed under CC-BY 3.0, via Poly Pizza (https://poly.pizza/m/bIYbhKwE4L0). Modified (colours, scale, orientation).

## Font

| Font | Designer | Licence | Source | Used for |
|---|---|---|---|---|
| Montserrat ExtraBold (weight 800) | Julieta Ulanovsky and contributors (Google Fonts) | SIL Open Font License 1.1 (https://openfontlicense.org) | Google Fonts (https://fonts.google.com/specimen/Montserrat), static ExtraBold file from Google Fonts' font server, 22 Nov 2026 (user approved the download) | All Lens text: subtitles, phonetic phrases, cards, buttons, clock, map label, taxi signs (`Assets/Fonts/Montserrat-ExtraBold.ttf`) |

## Made for this project

- `Assets/Models/TaxiInterior/TaxiFrontSeat.glb` (driver and passenger front seats with headrests) and `Assets/Models/TaxiInterior/TaxiCabin.glb` (dashboard with gauges, vents, radio and glovebox; windshield pillars and header; headliner; door panels with armrests and sills; carpet and centre tunnel). Built from rounded boxes by `tools/models/rounded_glb.js` from `tools/models/taxi-front-seat.json` and `tools/models/taxi-cabin.json`; no third-party content. The colour changes to the downloaded models were made with `tools/models/recolor_glb.py`.
- `Assets/Models/Street/TaxiStreet.glb` (roads, sidewalks, pastel buildings with lit windows, trees, street lamps, the closed-street barrier and the palace hotel): built by `tools/models/street_world.js` along the ride path; no third-party content. `TaxiTranslatorStreetWorld.ts` moves it past the taxi.
- `Assets/Models/Lizard/LizardCap.glb` (the lizard's chauffeur cap: navy crown, black band, level glossy peak, gold cord and badge) and `Assets/Models/Lizard/LizardJaw.glb` (the hinged lower jaw that moves with his speech): built by `tools/models/rounded_glb.js` from `tools/models/lizard-cap.json` / `lizard-jaw.json`, attached to the Dino's head bone.
- `Assets/Models/TaxiInterior/TaxiRear.glb` (rear bench with centre armrest, the passenger's own legs in trousers, the cabin behind the front doors) and `Assets/Models/TaxiInterior/TaxiDetails.glb` (taxi meter, dashboard TAXI light, phone mount with a navigation screen, rear-view mirror with a nazar charm, yellow/black checker bands, sun visors, the driver's licence card): built by `tools/models/taxi_rear_details.py`. No brands or logos.
- The glass panes (windshield and side windows), frosted-yellow cards and liquid-glass buttons are drawn at runtime with UI Kit rounded rectangles (`TaxiTranslatorGlassPanes.ts`, `UIKitHelpers.ts`); no third-party content.
- `Assets/Models/Passenger/PassengerHandOpen.glb` and `PassengerHandPinch.glb` (the passenger's own cartoon right hand, relaxed and thumb-to-index pinched, white cuff and navy sleeve): built by `tools/models/passenger_hand.py`; `TaxiTranslatorPokeHand.ts` raises it into view and does an Apple-Vision-style air pinch for each seat button. No third-party content.
- `Assets/Models/Passenger/PassengerArmRest.glb`, `PassengerArmSegment.glb` and `PassengerHead.glb` (the seated passenger's resting right arm, the stretched sleeve segments of the raised arm, and the head that rides behind the camera): built by `tools/models/passenger_hand.py`. The seated body (hips, torso, shoulders, neck, left arm, legs) is part of `TaxiRear.glb`, built by `tools/models/taxi_rear_details.py`. No third-party content.
- Icons: Lens Studio's icon library. Voices and sound effects: see `README.md`.
- No environment map or HDR image is used (an unused `Echopark.hdr` was removed in v20).
- `Assets/GeneratedSFX/Amb_City.wav` (taxi in Istanbul traffic, 8.7 s loop): generated with Higgsfield (mirelo_text_to_audio) on the user's own account (trial credits, $0); looped with a crossfade and loudness-normalised. `Amb_Engine.wav` is a 160 Hz low-pass of it (engine rumble). `Amb_Radio.wav` (Turkish-style instrumental, 18.5 s loop): generated with Higgsfield (elevenlabs_music_v2), band-passed like a car radio. Job ids, prompts and processing: `tools/audio/AMBIENCE_SOURCES.md` (a copy of the generation notes, in this repo). These replaced the earlier synthesized versions (an AudioSet classifier tagged them as pink/white noise). The old synthetic horn was dropped.
- `Assets/Models/Street/IstanbulSkyline.glb` (generic low-poly mosques, minarets, a suspension bridge, water, distant towers): built by `tools/models/street_world.js` (second output). No third-party content.
- v16 (23 Nov 2026), all built for this project with no third-party content:
  - `Assets/Models/TaxiInterior/TaxiProps.glb` (tulip tea glass on a saucer, family photo, tassel fringe, generic yellow-red pennant) and `Tespih.glb` (prayer beads on the mirror): built by `tools/models/taxi_props.py`.
  - `Assets/Models/Lizard/LizardBrow.glb`, `SweatDrop.glb` and `Receipt.glb` (the driver's brows, sweat drop and the €30 receipt): built by `tools/models/lizard_extras.py`.
  - `Assets/Models/StreetLife/` (13 models: 3 cat poses, gull, simit cart, tram, taxi, dolmuş, ferry, Galata-style tower, 3 pedestrians): built by `tools/models/street_life.py`.
  - `Assets/GeneratedSFX/Words/W_<line>_<i>.wav` (30 slowed single-word clips): cut from the project's existing voice lines and slowed to 0.75x with ffmpeg atempo by `tools/audio/word_clips.py`, using the word timings of the voice lines (the same timings ship in `Assets/Scripts/TaxiTranslatorWordTimings.ts`).
  - The meter voice lines (`VO_InEar_MeterOff_EN`, `VO_Me_Meter_TR`, `VO_Driver_Meter_TR`, `VO_Driver_Meter_EN`) are the same ElevenLabs voices through Higgsfield as the other lines, generated earlier; no new paid audio. The source MP3s are kept outside this repo; the Lens uses only the WAVs in `Assets/GeneratedSFX/`.
