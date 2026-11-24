# v18 report: judge-review round (Taxi Translator)

23 Nov 2026. Nothing committed. Project saved; both previews paused; scene settings back to normal (fastVoice off, rideSpeed 1).

## 0. Backup (before any change)

- `PotWatch/_backups/PotWatch-pre-v18.tar.gz` (19 MB, 452 entries: `Assets/`, `PotWatch.esproj`, `tools/`, `Packages/`, `devpost/`, README, ASSET_CREDITS, tsconfig/jsconfig, leaf_plugin_settings). `Cache/` is not included.
- It is inside the project folder, not at `specs/PotWatch-backup-pre-v18/`: this session's sandbox can only write inside the project. It sits outside `Assets/`, so Lens Studio ignores it. **Don't commit `_backups/`.**
- To roll back: `tar -xzf _backups/PotWatch-pre-v18.tar.gz` from inside `PotWatch/`, with Lens Studio closed.

## 1. Real ride mode (new)

- **Start screen.** A "Taxi Translator" card says what the two modes are, with two buttons: **Rehearse** and **Real ride** (`ModeCard` plus the `ModeChoiceRow` buttons). Nothing starts until you choose.
  - Main has two new inputs: `askModeAtStart` (default on) and `defaultRealRide`.
- **Rehearse** is the existing virtual taxi, unchanged.
- **Real ride hides:**
  - the whole cabin (`StandIn_CarInterior`: cabin, seats, the lizard driver, the dashboard meter, props, glass);
  - the street and city (`StreetWorld`, including the street life);
  - the cartoon passenger (`PassengerHandRig`, `PassengerHead`);
  - the tap-to-learn cabin objects (`LearnObjects`).
- **Real ride keeps (the HUD):**
  - subtitles and the phonetic text;
  - the WARNING and the one fare card;
  - the map panel, the clock and the alert frame;
  - the quote, Paid, ride log and recap cards;
  - a new **taximeter readout card** ("Taximeter --.-- (off)", then a red "€xx.xx" ticking with the ride; hidden while the meter tip or the score card shows).
- **Real ride buttons:** a small panel at the lower right with a dark-glass backing, slightly smaller (0.85), kept inside the SPECS view. Pinches act directly (no cartoon hand).
- **Real ride voices:** the driver's spatial voice moves to an anchor about 2 m in front of you, since there is no driver model. The ambience (street, engine, radio) is silent in Real ride, because a real taxi has its own sound.
- **Flow:** the same conversation and the same rules (Turkish first, then English; Respect once; the jaw only on his Turkish, though there is no jaw to see in Real ride).
- **Preview:** it reads well over the Plane background (`v18-real-ride-start.png`, `v18-real-ride-price.png`).
- **New LEAF test DC12_real_ride:** a full Real-ride flow. It checks:
  - the rehearsal world is hidden;
  - the driver's voice plays from the front anchor;
  - the one fare card and its sample-data label;
  - the meter readout (hidden under the tip, lit afterwards);
  - the honesty tip and the recap footer;
  - Respect once;
  - at most two cards at once.

## 2. Declutter

- **One fare card.** "Fare estimate" and "Average fare on other taxi apps / Asked €300 (10x more)" are merged into the card under the WARNING. It shows:
  - `Estimate: 11.5 km, about 28 min, €3 start + €2.30/km`
  - `€ Fair price: about €29`
  - `Asked: €300, about 10x the estimate` (red)
  - `Sample data for this demo, not an official tariff.`
- The ×10 stamp stays on the WARNING card's corner, right above the fare card (approved in v16b).
- The old left-hand fare card is never shown now; its code is kept.
- **At most two cards at once.**
  - The test kit records, every frame, the largest set of cards visible at once in each phase. DC8 (full Rehearsal ride) and DC12 (full Real ride) assert it is never more than two. Both pass.
  - Counted as cards: WARNING, fare, tip, quote, Paid (with its ride log hanging under it as one unit), recap, score, object card, meter readout, arrival card, mode card.
  - Not counted: the map panel, subtitles, phonetic text and clock.
  - The meter tip replaces the meter readout card rather than stacking with it.
- **Phonetic text overlap.** In a real-speed run, the long meter phrase in Real ride, and the honesty line when it was still a subtitle, came close to or ran over the map panel. Fixes:
  - The map panel is now smaller (0.38) and higher (19, 10). Its bottom edge is about 1 cm above the subtitle and phonetic area, and it stays clear of the tip card on its left. DC4 now checks that the panel lies on the glass and its bottom edge sits above the phonetic panel.
  - The honesty line moved into the glasses' tip card (below).
  - The recap card was raised 1.5 cm, clear of the dashboard phone.

## 3. Balance

- **After the detour proves honest**, when the taxi rejoins the route after the alert (both "It's fine" and Speak → Explain_TR/EN), the glasses show a text-only tip for 5 s, once per ride: **"Good call** — The road really was closed. Most drivers are honest; the glasses help you tell the difference." It uses the tip card with a green check (`v18-honesty-line.png`).
  - I first tried it as a subtitle. Four lines grew upward over the map panel, so I moved it to the tip card.
- **Recap card footer** (both modes): "Most drivers are honest. Know the fair price, and stay polite." (`v18-ending-footer.png`, `v18-rehearsal-ending.png`).

## 4. Data honesty

- Every demo number is labelled: the fare card's note reads "Sample data for this demo, not an official tariff."
- The unlabelled claim "Taxi apps nearby average about €30" is gone. DC3 checks for it.
- The meter tip card text was "Drivers here often leave the meter off…". It now reads "The meter is off. Check it, or ask him to switch it on."
- **In-ear voice line trimmed (user approved, 23 Nov):** VO_InEar_MeterOff_EN used to say "Heads up: drivers here often leave the meter off. Check it, or ask him to switch it on." The middle sentence was cut out of the existing clip with ffmpeg (no new or paid audio). The cut is in the pauses on either side of it, with a 30 ms crossfade, leaving "Heads up." + a 0.43 s pause + "Check it, or ask him to switch it on." The clip is now 3.15 s (was 6.28 s), `TRACK_DURATIONS` updated to 3.147, and the meter scene is about 3 s shorter. The original is kept at `_backups/VO_InEar_MeterOff_EN.pre-trim.wav`. After the trim, DC9_meter_scene, DC12_real_ride and DC8_arrival_ending pass again. The cut points come from the pause structure (three phrases), not from a transcript: give it one listen.
- The tap-to-learn "cultural facts" (nazar, çay, tespih, taksimetre) are general cultural notes. I left them as they are.

## 5. Spectacles readiness

- **Lens size against the limit: NOT verified.**
  - The Editor API has no call for the size limit. Lens Studio shows the exported size in **Window → Optimize Project**.
  - Opening that panel needs the menu, and the Mac screen was locked throughout, so menu actions were blocked.
  - To check: open Window → Optimize Project (or File → Export Lens As…) and read the Lens size and the limit Lens Studio shows.
  - Raw on-disk sizes, for reference:

    | What | Size |
    |---|---|
    | `Assets/` in total | 20 MB |
    | Audio (WAV) | 11.3 MB |
    | Meshes (GLB) | 4.4 MB |
    | Font | 0.4 MB |
    | Icons | 0.2 MB |
    | Scripts | 0.5 MB |
    | Packages (UIKit, SIK, LEAF) | 6.8 MB |

  - The export compresses, so the final size will differ.
  - LEAF (the test package) and `LeafIndex` should be removed from the scene before publishing.
- **Triangles and draw calls (Rehearsal; measured from the GLBs × the instances in the scene and scripts):**

  | Part | Triangles | Mesh draw calls |
  |---|---|---|
  | Street mesh (one mesh across the whole route) | 42.3 k | 19 |
  | Skyline | 9.8 k | 8 |
  | Street life (4 cats, 3 pedestrians, 3 gulls, taxi, dolmuş, tram, simit cart, Galata tower, ferry) | 12.7 k | 52 |
  | Cabin, seats, props, driver, passenger | 66.3 k | about 102 |
  | **Total** | **about 131 k** | **about 181**, plus UI quads |

  **Real ride hides all of these** and draws only the HUD.
- **Risk and what I did:**
  - Rehearsal is the heavier mode, but each street-life object is its own mesh visual with a unique render order, so Lens Studio frustum-culls the off-screen ones already.
  - The biggest single cost is the street mesh (42 k triangles), drawn whole because it spans the route.
  - I did **not** remove or LOD any approved visible feature. Without a device profile there is no evidence one is needed, and Real ride (the mode for a real device) draws none of it.
  - If a Spectacles profile shows frame drops in Rehearsal, the next step is to split TaxiStreet.glb into per-leg chunks so the legs out of view get culled.

## Testing

- **LEAF: 13/13 pass**, run one by one in Preview 1 after the last change (DC1–DC12 plus IK_reach_seat_buttons).
  - Updated: DC3 (one fare card, sample-data label, no taxi-app claim), DC4 (map panel on the glass and above the phonetic panel), DC8 (at most two cards).
  - New: DC12_real_ride.
  - The test kit picks the mode on the start screen (Rehearsal unless a test sets `realRide`), so the older tests run unchanged.
  - DC1 and DC4 run straight after DC12 confirmed that each test starts fresh in Rehearsal.
- **Real-speed runs:**
  - Rehearsal, Read path, "It's fine" at the wrong turn: from choosing Rehearse to Paid took 2:20, plus about 2 s to the recap, including my slow pinches. That is under 3:00; a quicker take with prompt pinches should come in a little shorter.
  - Real ride: start → Read → Play → meter Read → It's fine → arrival Read → ending, all at real speed.
  - The footer wrap and the meter readout were checked in a fast run afterwards.
- **No popups:** across the real-speed Rehearsal run, the "Login to My Lenses" log line count stayed the same (56), so VoiceML was never touched.

## Screenshots (this folder)

`v18-start-screen.png`, `v18-real-ride-start.png`, `v18-real-ride-price.png`, `v18-fare-card.png` (merged card in Rehearsal), `v18-real-ride-meter-read.png` (phonetic text clear of the map), `v18-real-ride-meter-on.png` (meter readout card), `v18-honesty-line.png`, `v18-ending-footer.png` (Real ride), `v18-rehearsal-ending.png`.

## Not verified / open

- The Lens size and the Spectacles limit (needs Optimize Project with the screen unlocked).
- Anything on a real Spectacles device: Real ride over a real street, the spatial voice from the front, readability in daylight, and the speech score (still "Practice mode: no mic" in Lens Studio).
- On the additive display, the dark-glass backings (map, Real-ride buttons) look nearly transparent, as they should; only checked in Preview.
- One listen to the trimmed in-ear meter line (see 4).
- `_backups/` must not be committed.
