# Taxi Translator

A Snap Spectacles (SPECS) Lens that sits in the back seat of a taxi with you. It subtitles what the driver says, warns you when a quoted price looks like a tourist trap, gives you polite words to answer with, and watches the route so you notice a suspicious turn.

Built for the Devpost challenge "Learn AR with SPECS". It runs in the Lens Studio preview; no glasses are needed.

## The problem, who it is for, why glasses

- **Problem:** A visitor who does not speak the local language gets in a taxi, hears a price they cannot judge, and cannot easily push back. Inflated fares and detours are a common tourist-trap situation in cities all over the world.
- **Who it is for:** first-time visitors and anyone travelling where they do not speak the language.
- **Why glasses:** staring into a phone translator in a taxi is awkward and makes you look like an easy target. With glasses you keep your eyes on the driver, read the subtitles, the warning and the map on the windshield in front of you, and can say your answer out loud yourself. Your hands stay free.

## The flow (8 steps)

The demo plays one scripted ride from the airport to the Çırağan Palace Kempinski hotel in Istanbul (a real landmark, used only as a destination; no endorsement is implied).

1. The driver, a cartoon lizard, asks in Turkish where we are going. English subtitles appear on the windshield and a **Speak** button appears on the back of the driver's seat.
2. I pinch **Speak**, then choose **Read it myself** (my Turkish phrase appears in big phonetic letters) or **Play it aloud** (the glasses play the Turkish phrase). My answer: to the hotel, please.
3. The driver quotes EUR 300. A **WARNING** ("This driver may be trying to cheat you.") appears with an explanation card showing the average fare on other taxi apps, about EUR 30. A short alert chime plays.
4. I pinch **Speak** again and answer politely: no problem, the normal price, EUR 30, please.
5. The driver agrees to EUR 30. Subtitles, warning and explanation disappear. The agreed price and his words are kept as text for this ride only.
6. The ride starts. A semi-transparent map and a clock appear on the windshield; a neon-yellow dot moves along a bold white route.
7. The dot takes a wrong turn. After about 2.5 seconds a red glow frames the edge of my view and a voice in my ear says "Suspicious turn." I pinch **It's fine** to dismiss it, or **Speak** to ask why he turned; the driver explains the street is closed for an event, and the route redraws.
8. Arrival: the map fades and a reminder shows the agreed price (EUR 30) and the driver's own words as text, so I can repeat them if there is a dispute.

## How to run it

1. Install Lens Studio 5.25 or later.
2. Open `PotWatch.esproj` in Lens Studio.
3. Set the Preview panel to **SPECS**.
4. Use **Interactive Preview**: `W A S D` to move, `Q`/`E` to go down/up, right-drag (or hold Shift) to look around, and a mouse click acts as a pinch.
5. The scene starts the conversation by itself after about 1.5 seconds. Pinch the buttons on the back of the driver's seat when they appear.

## What is a stand-in, and what the real product would sense

Everything below is scripted for the demo. Nothing is recognized, translated or looked up live.

| In this demo | Real product would use |
| --- | --- |
| The driver is a cartoon lizard built from simple primitive shapes (placeholder 3D model) | A proper character model; not needed in the real product, where the real driver is there |
| The driver's lines are pre-written Turkish audio with pre-written English subtitles, played in order | Speech recognition and live translation of the driver's speech |
| My replies are pre-written Turkish phrases triggered by the **Speak** button | My own voice (the button only stands in for speaking) |
| Prices (EUR 300 and EUR 30) and "average fare on other taxi apps" are hard-coded sample data, not real | Real fares from other taxi platforms for the same ride |
| The route and map are a pre-drawn fake route; the dot moves on its own and takes one scripted wrong turn | GPS and a real map of the actual ride |
| The "Suspicious turn" voice, the driver voices and my phrases are macOS text-to-speech (Turkish voice "Yelda", English voice "Samantha") | Real driver speech; a real in-ear voice for alerts |
| The Turkish lines and phonetic spellings were not checked by a native speaker | Reviewed by a Turkish speaker |

No audio is recorded and nothing is saved after the ride in the design.

## How it was built

1. **Plan:** the Devpost Learn skill pack's `plan-lens` skill interviewed me about the idea. The answers became the approved design, `devpost/design-brief.md`.
2. **Build:** I directed an AI pair-programmer (Claude Code), which read the brief and built the Lens through Snap's CLAD plugin (`ls-clad`) and the Lens Studio MCP, in Lens Studio 5.25. It used Spectacles Interaction Kit and UI Kit for every interaction.
3. **Tests:** LEAF scenarios were written for each done criterion in the brief (see Test results below).
4. **Records:** each CLAD build step wrote a record to `.clad/steps/` (plan, assets, meshes, icons, sound effects, scripts, UI, static and runtime audits).
5. **Voice lines:** rendered with macOS text-to-speech by `tools/render-voice-lines.sh`.

One design change was made during an overnight build and is recorded in the brief under Risks: the explanation card moved from the right of the WARNING to directly under it, because to its right it fell about 20 degrees outside the SPECS view in the preview.

## Test results

LEAF scenarios live in `Assets/Tests/` (one per done criterion in `devpost/design-brief.md`). Results of the final run in the Lens Studio preview (21 Nov 2026):

| Done criterion | LEAF scenario | Result |
|---|---|---|
| 1. Driver asks "Where to?" in Turkish, English subtitle, Speak appears | `DC1_scene_start_where_to` | PASSED |
| 2. Speak shows Read it myself / Play it aloud | `DC2_speak_read_or_play` | PASSED |
| 3. €300 quote, WARNING, explanation with ~€30 average | `DC3_price_quote_warning` | PASSED |
| 4. Driver agrees to €30, map and clock appear | `DC4_agree_map_clock` | PASSED |
| 5. Wrong turn: red frame + "Suspicious turn" after 2.5 s; It's fine / Speak | `DC5_wrong_turn_alert` | PASSED |
| 6. Arrival shows the agreed price and the driver's words | `DC6_arrival_reminder` (also runs the whole ride end to end) | PASSED |
| Extra: simulated hand can poke the seat buttons directly | `IK_reach_seat_buttons` | FAILED |

The extra reach test still fails after moving the buttons 10 cm closer (now ~56 cm from the eye): the simulated hand presses them with a ray/pinch, not a direct poke. The tests check which voice line plays, not that audio is heard, and they do not check the alert chime, the lizard turning, or the redrawn route. Those were checked by eye in the preview.

## Project layout

```
PotWatch.esproj        Lens Studio project (open this)
devpost/
  design-brief.md      the approved design from plan-lens
Assets/
  Scene.scene          the taxi interior, lizard, windshield, seat controls
  Scripts/             TaxiTranslator*.ts: Main (flow and timing), Conversation,
                       Ride, Lizard, Audio, State, Dialogue (all scripted lines),
                       RouteData, and the UI modules (Windshield, SeatControls,
                       RouteMap, AlertFrame) plus UIKitHelpers.ts
  Tests/               LEAF scenarios (LeafIndex.ts lists them)
  GeneratedSFX/        chime, click and the 12 text-to-speech voice lines (.wav)
  GeneratedMeshes/     placeholder meshes (lizard, seat, steering wheel)
  StandIn/             simple meshes and materials for the car interior
  Icons/               icons used on the panels
Packages/              Interaction Kit, UI Kit, Leaf, Icons, Motion (from Snap)
tools/
  render-voice-lines.sh  renders the voice lines with macOS `say`
.clad/steps/           CLAD build step records
```

## Credits and disclosure

- Lead developer: Khozhijon. I led the project from idea to submission and directed an AI pair-programmer (Claude Code) that helped write the code, which I reviewed and tested. Built with Snap's CLAD plugin (`ls-clad`) and the Lens Studio MCP, from a design planned with the Devpost Learn `plan-lens` skill.
- Started from the Lens Studio SPECS Base Template. Spectacles Interaction Kit and UI Kit packages are from Snap.
- Icons come from Lens Studio's icon library.
- Voices are macOS text-to-speech (Yelda for Turkish, Samantha for English). The chime and click sounds were generated during the build.
- The lizard driver is a cartoon character; the situation is a common tourist-trap scenario anywhere, not a comment on any people or place. The hotel is named only as a destination; no endorsement is implied.

## Note on the folder name

The folder is named `PotWatch` for historical reasons (the project template name). The Lens is Taxi Translator.
