# Taxi Translator

A Snap Spectacles (SPECS) Lens that sits in the back seat of a taxi with you. It subtitles what the driver says, warns you when a quoted price looks like a tourist trap, gives you polite words to answer with, and watches the route so you notice a suspicious turn.

Built for the Devpost challenge "Learn AR with SPECS". It runs in the Lens Studio preview; no glasses are needed.

## The problem, who it is for, why glasses

- **Problem:** A visitor who does not speak the local language gets in a taxi, hears a price they cannot judge, and cannot easily push back. Inflated fares and detours are a common tourist-trap situation in cities all over the world.
- **Who it is for:** first-time visitors and anyone travelling where they do not speak the language.
- **Why glasses:** staring into a phone translator in a taxi is awkward and makes you look like an easy target. With glasses you keep your eyes on the driver, read the subtitles, the warning and the map on the windshield in front of you, and can say your answer out loud yourself. Your hands stay free.

## The flow

The demo plays one scripted ride from the airport to the Çırağan Palace Kempinski hotel in Istanbul (a real landmark, used only as a destination; no endorsement is implied). Every driver line plays in Turkish first, then the glasses' English translation follows in my ear with an English subtitle.

1. **Start screen:** I choose **Rehearse** or **Real ride** (see Two modes below).
2. **Where to?** The driver, a cartoon lizard, asks in Turkish where we are going, and a **Speak** button appears.
3. **My answer:** I pinch **Speak**, then choose **Read it myself** (my Turkish phrase appears in big phonetic letters, and the words light up as I go) or **Play it aloud** (the glasses play the Turkish phrase). My answer: to the hotel, please. The first time I read Turkish myself, the driver is pleasantly surprised ("Respect!"), once per ride.
4. **The price:** the driver asks €300. A **WARNING** appears ("This price is about 10× the fair fare.") with a ×10 stamp, and under it one fare card: a fare estimate (11.5 km, €3 start + €2.30/km, fair price about €29), the asked price (€300) and the label "Sample data for this demo, not an official tariff." A short alert chime plays.
5. **Polite reply:** I pinch **Speak** again and answer "Anladım, sorun değil. Lütfen normal fiyat, otuz avro." ("I understand, no problem. The normal price, thirty euros, please."). The driver agrees to €30.
6. **The ride:** a semi-transparent map with a thick blue route and a position dot, and a clock, appear.
7. **Meter scene:** the taximeter is off. An in-ear tip says "Heads up. Check it, or ask him to switch it on." I ask him (Speak: "Could you turn on the meter, please?"), he switches it on, and it ticks up with the ride.
8. **Wrong turn:** the dot leaves the route. After about 2.5 seconds a red glow frames the edge of my view and a voice in my ear says "Suspicious turn." I pinch **It's fine**, or **Speak** to ask why he turned; he explains the street is closed for an event, and the route redraws. When the detour rejoins the route, a short tip says "Good call: the road really was closed. Most drivers are honest; the glasses help you tell the difference."
9. **€300 again at the hotel:** on arrival he asks €300 again, and the WARNING returns ("Agreed: €30 / Asked now: €300"). I answer "No, we agreed on thirty euros. Here are your own words:" and the glasses replay his earlier "Otuz avro." ("€30") with a yellow quote card that shows his words and when he said them. He laughs and accepts €30.
10. **Ending:** a green **Paid: €30** card, then the ride log (what he said and when, with "(his words)" on the agreement, the meter at the hotel, and "Paid €30 instead of €300. Saved €270."), then a recap of the phrases from this ride with the footer "Most drivers are honest. Know the fair price, and stay polite."

### Pronunciation score (Rehearse, on the glasses only)

After **Read it myself**, the Spectacles speech recognition (Turkish) listens while I read the phrase and compares the words it heard with the phrase: ★★★ "Mükemmel!" (at least 80 % of the words), ★★ "Çok iyi!" (at least half), ★ "İyi!", or "Not caught". Only the score is shown; the audio and the heard words are not stored. In the Lens Studio preview the microphone is never used and the card says "Practice mode: no mic". Real ride never starts the score. The score has not been tested on a device.

## Two modes: Rehearse and Real ride

The start screen offers two modes. Both follow the same scripted conversation. The microphone is used only on the glasses, in Rehearse, for the optional pronunciation score; nothing is stored. Real ride never opens the microphone.

- **Rehearse:** the whole ride in a virtual Istanbul taxi (cartoon lizard driver, cabin, moving city street), to practise before a trip.
- **Real ride:** only the glasses' help, as a HUD over the real world: subtitles, phrases, the WARNING and fare card, a taximeter readout, the map and the buttons. The virtual taxi, driver and street are hidden. A small **"Demo script"** tag stays on screen, because the conversation is still the scripted demo, not the real driver. The driver's voice comes from front-left (the driver's seat as seen from the back-right seat). The HUD stays put for small head movements and re-centres smoothly when you keep your head turned or new text appears, and it is laid out for the narrow SPECS view, with large bright text for the see-through display.

## How to run it

1. Install Lens Studio 5.25 or later.
2. Open `PotWatch.esproj` in Lens Studio.
3. Set the Preview panel to **SPECS** and, for the cleanest look, pick the **Plane** interactive scene (Preview settings) so Lens Studio's sample "Evening Outdoor" street does not show behind the virtual city. Record the demo this way. Pressing the Preview's **Reset** button (or restarting the Lens) always puts the view at the seated eye: a small `CameraRig` script moves the start pose to the passenger's eye point, whatever spawn point the chosen preview scene uses. The view is first person from the back-right seat (seatEye 30, 12, 140 cm; view yaw 4 deg left, pitch 14 deg down, applied whatever pose the preview starts in): the lizard at the wheel, the windshield text, both front seats, the dashboard (meter, TAXI light, phone navigation, mirror with a nazar charm) and your own knees on the rear bench. Because the SPECS view is narrow (about 27 x 36.6 deg: ±13.5 deg across, ±18.3 deg up and down), the cabin is a long-wheelbase taxi and the legs reach a little further forward than in a real car. The seat buttons float within arm's reach, over the front seat backs.
4. Use **Interactive Preview**: `W A S D` to move, `Q`/`E` to go down/up, right-drag (or hold Shift) to look around, and a mouse click acts as a pinch.
5. The scene starts the conversation by itself after about 1.5 seconds. Pinch the buttons on the back of the driver's seat when they appear.

## What is a stand-in, and what the real product would sense

Everything below is scripted for the demo. Nothing is recognized, translated or looked up live.

| In this demo | Real product would use |
| --- | --- |
| The driver is a free cartoon 3D character ("Dino" by Quaternius, CC0) recoloured as a green lizard, in a stylised taxi interior (rounded seats, dashboard, doors built for this project, steering wheel by Poly by Google, CC-BY). See `ASSET_CREDITS.md` | Not needed in the real product, where the real driver and taxi are there |
| The driver's lines are pre-written Turkish audio with pre-written English subtitles, played in order | Speech recognition and live translation of the driver's speech |
| My replies are pre-written Turkish phrases triggered by the **Speak** button | My own voice (the button only stands in for speaking) |
| The asked price (EUR 300) and the fare estimate (11.5 km, EUR 3 start + EUR 2.30/km, about EUR 29) are hard-coded sample data, labelled "Sample data for this demo" on the card | A real fare estimate from GPS distance and the local taxi tariff |
| The route and map are a pre-drawn fake route; the dot moves on its own and takes one scripted wrong turn | GPS and a real map of the actual ride |
| Outside the windows is a virtual cartoon city street built for this project. It moves past the taxi in step with the map dot and turns when the route turns (including the wrong turn) | The real street outside the real taxi; nothing would be drawn there |
| The driver voices, my phrases and the "Suspicious turn" voice are synthesized: ElevenLabs voices (Andre as the driver, Imogen as the glasses assistant) generated through Higgsfield | Real driver speech; a real in-ear voice for alerts |
| The Turkish lines and phonetic spellings were not checked by a native speaker | Reviewed by a Turkish speaker |

No audio is recorded and nothing is saved after the ride. The microphone is used only on the glasses, in Rehearse, for the optional pronunciation score, and what it hears is not stored. The "replay" of the driver's words at the hotel plays the demo's own voice clip.

## What's next (planned, not built)

Both modes today (Rehearse and Real ride) follow the same scripted conversation; the only microphone use is the optional pronunciation score in Rehearse, on the glasses. A live mode is the next step. It is not built or tested, and it would use these Spectacles APIs:

- **Speech recognition:** the Spectacles ASR Module, to transcribe the real driver. It runs only on the glasses, not in the Lens Studio preview. Snap lists 40+ languages; Turkish support is not confirmed.
- **Translation and "Play it aloud":** the Remote Service Gateway (OpenAI / Gemini, plus its text-to-speech). It needs a Snap API token.
- **Price check:** the same WARNING logic, run on the live transcript (numbers plus "avro"/"euro").
- **Real fare estimate:** GPS via RawLocationModule.
- **Privacy:** a real version would keep only text (what the driver said about the price, for this ride only), never audio, and would show his words as text instead of replaying them. Listening to the driver would need his consent where the law requires it.

## How it was built

1. **Plan:** the Devpost Learn skill pack's `plan-lens` skill interviewed me about the idea. The answers became the approved design, `devpost/design-brief.md`.
2. **Build:** I wrote the brief and directed the build through Snap's CLAD plugin (`ls-clad`) and the Lens Studio MCP, in Lens Studio 5.25. An AI assistant wrote much of the code under my direction. It used Spectacles Interaction Kit and UI Kit for every interaction.
3. **Tests:** LEAF scenarios were written for each done criterion in the brief (see Test results below).
4. **Records:** each CLAD build step wrote a record to `.clad/steps/` (plan, assets, meshes, icons, sound effects, scripts, UI, static and runtime audits).
5. **Voice lines:** ElevenLabs voices (Andre as the driver, Imogen as the glasses AI) generated through Higgsfield from a line list (`voice-lines.json`, kept next to the repo), then copied in by `tools/apply-voices.py`, which adds a light reverb/EQ to the glasses voice. Earlier versions used macOS `say` (`tools/render-voice-lines.sh`) and Microsoft Edge voices (`tools/render-voice-lines-edge.py`).

One design change was made during an overnight build and is recorded in the brief under Risks: the explanation card moved from the right of the WARNING to directly under it, because to its right it fell about 20 degrees outside the SPECS view in the preview.

A visual pass after the first demo video (also recorded under Risks) replaced the primitive-shape lizard and car interior with real 3D models (see `ASSET_CREDITS.md`) and fixed the red alert frame, which had drawn an opaque dark rectangle over the whole view; now only the edges glow and the middle stays see-through. A second pass added the moving virtual street outside the taxi and made the seat buttons slightly smaller (12 cm) and more central so every button row fits inside the SPECS view.

## Test results

LEAF scenarios live in `Assets/Tests/` (one per done criterion in `devpost/design-brief.md`). Results of the latest run in the Lens Studio preview (24 Nov 2026, after the v20 audit fixes): 14/14 passed.

| Done criterion | LEAF scenario | Result |
|---|---|---|
| 1. Driver asks "Where to?" in Turkish, English subtitle, Speak appears | `DC1_scene_start_where_to` | PASSED |
| 2. Speak shows Read it myself / Play it aloud | `DC2_speak_read_or_play` | PASSED |
| 3. €300 quote, WARNING ("about 10× the fair fare") with the ×10 stamp, one fare card (fair ≈ €29, asked €300, sample-data label) | `DC3_price_quote_warning` | PASSED |
| 4. Driver agrees to €30, map and clock appear | `DC4_agree_map_clock` | PASSED |
| 5. Wrong turn: red frame + "Suspicious turn" after 2.5 s; It's fine / Speak | `DC5_wrong_turn_alert` | PASSED |
| 6. Arrival shows the agreed price and the driver's words | `DC6_arrival_reminder` (also runs the whole ride end to end) | PASSED |
| Extra: simulated hand can poke the seat buttons directly | `IK_reach_seat_buttons` | PASSED |
| User-requested: driver's one-time "Respect!" reaction on the first Read it myself (never twice; not after Play it aloud) | `DC7_driver_respect_once` | PASSED |
| Arrival ending: quote replay, Paid, ride log, recap; never more than two cards at once | `DC8_arrival_ending` | PASSED |
| Meter-off scene: in-ear tip, "turn on the meter", meter ticks to about €29 | `DC9_meter_scene` | PASSED |
| Karaoke: Turkish words light up as they are spoken | `DC10_karaoke_words` | PASSED |
| Tap-to-learn words collected in the cabin | `DC11_word_collection` | PASSED |
| Real ride: HUD only, driver's voice from his seat, one fare card, "Demo script" label | `DC12_real_ride` | PASSED |
| Real ride layout: lazy-follow HUD, everything inside the SPECS view, no overlaps, text at least 0.7 deg tall, button panel in one fixed spot | `DC13_real_ride_hud` | PASSED |

The extra reach test passes too (the buttons are about 59 cm from the eye). With the zoomed-out framing, DC1 now checks that the Speak button is within reach and is seen over the driver's seat back (instead of sitting on it), DC3 checks the cards and subtitles inside the new windshield area, and DC1 waits for the English line to actually start (it now begins only after the Turkish line ends). The test kit reads the full subtitle line, since subtitles reveal word by word. The tests check which voice line plays, not that audio is heard, and they do not check the alert chime, the lizard turning, or the redrawn route. Those were checked by eye in the preview.

## Project layout

```
PotWatch.esproj        Lens Studio project (open this)
README.md, ASSET_CREDITS.md
devpost/
  design-brief.md      the approved design from plan-lens, with the change log
  v19-report.md        the Real ride HUD round (layout, sizes, tests)
Assets/
  Scene.scene          the taxi interior, lizard, windshield, seat controls, street
  Scripts/             TaxiTranslator*.ts:
                         flow: Main (start screen, modes, timing), ConversationController,
                           RideController, State, Dialogue (all scripted lines and prices),
                           RouteData, Meter, LearnObjects (tap-to-learn words), Pronunciation
                           (the optional score; mic on the glasses only, Rehearse only)
                         UI: WindshieldUI (subtitles, cards, Real-ride layout), SeatControlsUI,
                           RouteMapUI, AlertFrameUI, RealRideHud (lazy-follow HUD), UIKitHelpers.ts
                         audio: AudioController, Ambience, WordAudio, WordTimings, VoiceEnvelopes
                         world: Lizard*, DriverArmPose, CharacterLife, Steering, PokeHand,
                           SeatRecenter, GlassPanes, StreetWorld, StreetLife, TaxiSigns
  Tests/               LEAF scenarios (LeafIndex.ts lists them) and TaxiTestKit.ts
  GeneratedSFX/        23 voice lines, chime / click / appear sounds, 3 ambience loops (.wav)
  GeneratedSFX/Words/  30 slowed single-word clips for the phrase recap
  Models/ThirdParty/   lizard driver (Quaternius "Dino", CC0) and steering wheel (Poly by Google, CC-BY)
  Models/TaxiInterior/ seats, cabin, rear bench, meter and taxi details, props, made for this project
  Models/Lizard/       the lizard's cap, jaw, brows, sweat drop and receipt, made for this project
  Models/Passenger/    the passenger's hand, arm and head, made for this project
  Models/Street/       the evening city street and the skyline outside the taxi, made for this project
  Models/StreetLife/   cats, gull, pedestrians, tram, dolmuş, ferry and more, made for this project
  Render/              the device camera texture and render target
  Fonts/               Montserrat ExtraBold (SIL OFL 1.1, Google Fonts)
  GeneratedMeshes/     unused placeholder meshes from the first build
  StandIn/             the first build's primitive meshes and materials (hidden; kept as test markers)
  Icons/               icons used on the panels
Packages/              Interaction Kit, UI Kit, Leaf, Icons, Motion (from Snap)
tools/
  apply-voices.py        copies the generated voice lines into Assets/GeneratedSFX (glasses voice gets a light reverb/EQ)
  voice_envelopes.py     the loudness envelopes that drive the lizard's jaw
  render-voice-lines-edge.py, render-voice-lines.sh  earlier voice versions (Edge voices, macOS `say`)
  audio/               ambience.py (ambience loops), word_clips.py (slowed word clips),
                       AMBIENCE_SOURCES.md (how the ambience was generated)
  models/              the scripts and JSON specs that build every made-for-this-project GLB
                       (rounded_glb.js, street_world.js, street_life.py, taxi_rear_details.py,
                       taxi_props.py, lizard_extras.py, passenger_hand.py) and recolor_glb.py
.clad/steps/           CLAD build step records
```

## Credits and disclosure

- Lead developer: Khozhijon. I led the project from idea to submission and directed an AI pair-programmer (Claude Code) that helped write the code, which I reviewed and tested. Built with Snap's CLAD plugin (`ls-clad`) and the Lens Studio MCP, from a design planned with the Devpost Learn `plan-lens` skill.
- Started from the Lens Studio SPECS Base Template. Spectacles Interaction Kit and UI Kit packages are from Snap.
- Icons come from Lens Studio's icon library. Font: Montserrat ExtraBold (SIL Open Font License 1.1, Google Fonts).
- The lizard's chauffeur cap, moving jaw (lip sync from the voice files' loudness), blinks and head motion, the rear bench, the passenger's legs and the taxi details (meter, TAXI light, phone navigation, mirror charm, checker bands, licence card) were built for this project.
- 3D models: "Dino" by Quaternius (CC0, public domain, via Poly Pizza), recoloured green as the lizard driver; "Steering wheel" by Poly by Google (CC-BY 3.0, via Poly Pizza). The seats, dashboard, pillars, doors, the lizard's taxi cap and the city street outside were built for this project. Full list with links and licences: `ASSET_CREDITS.md`.
- Voices: ElevenLabs voices (Andre, Imogen) generated through Higgsfield; the glasses voice has a light reverb/EQ added. The chime and click sounds were generated during the build.
- The lizard driver is a cartoon character; the situation is a common tourist-trap scenario anywhere, not a comment on any people or place. The hotel is named only as a destination; no endorsement is implied.

## Note on the folder name

The folder is named `PotWatch` for historical reasons (the project template name). The Lens is Taxi Translator.
