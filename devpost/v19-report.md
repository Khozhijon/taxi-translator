# v19 report: Real ride for a real taxi (Taxi Translator)

24 Nov 2026. Nothing committed or published. No paid audio. No mic, ASR or translation path: Real ride never opens the mic. Project saved; both previews paused.

## 0. Backup

- `PotWatch/_backups/PotWatch-pre-v19.tar.gz` (19 MB, 455 entries; `Cache/` not included). **Don't commit `_backups/`.**
- To roll back: `tar -xzf _backups/PotWatch-pre-v19.tar.gz` from inside `PotWatch/`, with Lens Studio closed.

## 1. Driver voice direction

- In Real ride, the driver's Turkish lines play from a point **front-left**: 1.2 m ahead and 0.5 m to the left of my head, at head height. This is the driver's seat as seen from the rear-right seat.
- The direction is taken from my heading when I pick Real ride. The point then stays fixed in the world, like the real driver.
- In-ear lines (the glasses' English, the tips) stay on the non-spatial channel, so they sound head-locked and centred.
- Code: `driverVoicePosition()` in the new `TaxiTranslatorRealRideHud.ts`. Main places `RealRideVoiceAnchor` there.

## 2. HUD placement for the real world

### Body-locked with lazy follow (new `TaxiTranslatorRealRideHud`)

- In Real ride, the three HUD roots (WindshieldUI, RouteMap, SeatControls) are re-parented under one `RealRideHud` frame that sits at the head.
- **Small movements:** the HUD stays put.
- **A held head turn** of more than **25°** (or a tilt of more than 10°) held for **0.45 s**: the HUD re-centres smoothly on the gaze (about 0.2 s ease). It never stays world-fixed behind you.
- **Glances** shorter than 0.45 s (out of the window and back) don't move it.
- **New content re-centres it:** when a new phase starts (new subtitle, card or buttons) while I look more than 8° away, it re-centres at once. New text arrives where I'm looking. This is also the re-entry fix after looking out of the window.
- **Bumps:** the HUD follows the head position with smoothing (0.18 s), which damps small jolts.
- **Pitch:** the HUD pitch is clamped to between −22° and +8°, so looking down at a phone doesn't drag the HUD into your lap.
- **Level rig (found while testing):** in Real ride the camera rig dropped its Rehearse seat framing (14° down, 4° yaw) and keeps the tracking frame level (`TaxiTranslatorSeatRecenter.setRealRide()`). With the old tilted rig, the HUD **rolled** when you turned your head (`v19-head-turn-*` showed it). It is level now.

### Layout

- **Measured against the SPECS view, not the Preview window:**
  - about **±13.5° horizontal** (±26.5 cm at 110 cm, from the Lens Studio Specs placement guide);
  - **±18.3° vertical** (the SPECS 27 camera's runtime vertical FOV is 36.6°).
  - The Preview shows a square that is wider than this.
- Cards float at 1.8 m instead of 2.9 m, so the same card is about 1.3–1.6× larger in angle.
- Positions are in degrees from the gaze (`REAL_RIDE_LAYOUT`). **Everything except the buttons is in the upper half; nothing is in the lower centre.**

| Area | Content | Approx. position |
|---|---|---|
| Upper centre column | **WARNING** / Paid on top | +12 to +15° |
| Upper centre column | the **fare card** (or quote, ride log, arrival card) under it | +5 to +11.5° |
| Left-middle (toward the driver) | subtitles and phonetic text | 0 to +5° |
| Upper left | meter tip / taximeter readout (same slot), score, recap | — |
| Right-middle | route map (smaller) | — |
| Top corners | "Demo script" tag (left), clock (right) | — |
| **Buttons** | small, lower right: Speak, or a **stacked column** (Read it myself / Play it aloud, It's fine / Speak) | about +3 to +13° right, −4 to −15° down |

- Two-button rows no longer fit at the lower right of a 27° view, so in Real ride they stack into a column.

## 3. Readability on the additive display (Real ride only)

- **Text:** every text turns bright: dark navy and grey become warm white, at full alpha. Alarm red becomes a bright red-orange (1, 0.34, 0.16), and greens become bright green.
- **Outline:** all texts get a thick dark outline (0.24).
- **Font:** the font is already Montserrat ExtraBold.
- **Card panes:** the frosted-yellow panes become a faint dark pane with a bright border (yellow, red-orange for alarms, green for Paid). On Specs the dark pane is effectively transparent, so the text stands on its own and the border gives the card its shape.
- **Recap:** the recap's Turkish word chips (built later) are warm yellow with an outline. The first screenshot showed them invisible; that is fixed and DC13 now checks it.
- **Map:** lines are at 0.95 opacity, and the hotel label has a thick outline.
- **Rehearse keeps its look.** It isn't touched; `applyRealRideStyle()` only runs in Real ride.
- **Honest caveat:** on the additive display a dark outline adds no light, so it doesn't show on the glasses. It helps on recordings and Preview. What carries on device is the bright colour, the bold weight and the larger size.

## 4. Honest label

- **Persistent tag:** a "Demo script" tag (warm yellow) sits top-left through the whole Real ride. It re-shows after `restart()`.
- **Start card:** now says "Real ride: the HUD over the real world, following a scripted demo conversation (no microphone)." (`v19-start-card.png`)

## 5. Real-car review: what I changed (cheap and safe)

- **Glances / re-entry:** covered by the 0.45 s dwell plus the new-content re-centre (section 2).
- **Bumps:** smoothed position follow.
- **Phone in lap:** pitch clamp.
- **Tilted world:** level rig (the HUD rolled on head turns before).
- **Declutter:** on the "Read it myself" path at arrival, the practice-score card stayed up during the quote replay, giving three cards at once (WARNING, quote, score). The score now hides when the quote replay starts (`ConversationController.quoteReplay`). This was found by DC13, and it applies to **both modes**, since the same three cards stacked in Rehearse too.
- **Turn lag:** the windshield's lag through turns is off in Real ride (there is no virtual street to steer by).

## 5b. Real-car review: not changed (listed for the user)

1. **Narrow view versus the driver.**
   - The driver's head is about 22° to the left, beyond the ±13.5° view. Looking at the driver puts the HUD's right half (map, buttons) out of view until you look back.
   - Content that arrives re-centres on your gaze, so new lines aren't missed.
   - A smaller deadzone (for example 15°) would keep it closer, but the brief asked for 25–30°.
2. **Tracking in a moving car.**
   - On device, world tracking in a moving, turning car may drift or rotate. The HUD copes (it lazily follows the head).
   - The driver's voice anchor is world-fixed, so after a long 90° turn of the car it could end up the wrong side.
   - Not testable in Preview. If it drifts on device, re-anchor the voice to the HUD frame.
3. **Smallest texts.** The sample-data note, the tip body, the recap meaning lines and the map's hotel label are about 0.35–0.5° tall: readable in Preview, unverified in daylight. They would need a wider view to grow, because their cards are already at the view's width.
4. **Text speed.** The scripted timings are unchanged (Read-it-myself hold 6 s; honesty tip 5 s). In a real car you read more slowly with glances away. A Real-ride hold of about 8–9 s is a one-line change if wanted.
5. **Start heading.** The voice direction and the first HUD centre come from where you look when you pinch Real ride. Pinching while turned sideways would misplace the voice. A "look ahead, then pinch" hint would help.

## 6. Tests

- **New DC13_real_ride_hud.** It checks:
  - the rig is level;
  - the voice anchor is front-left (x −40 to −60 cm, z −110 to −130 cm, at head height);
  - the in-ear channel is non-spatial;
  - the lazy follow, by turning the camera rig about the eye:
    - a 15° turn leaves the HUD put;
    - a 0.25 s glance to 40° doesn't move it;
    - right after a held 40° turn, the HUD is out of view (not head-locked);
    - after the dwell it re-centres (one re-centre, offset under 3°), and turning back re-centres it again;
    - a 15° turn followed by new content re-centres it at once;
  - WARNING is above the fare card, both in the upper part;
  - **on every frame of a full Real ride:**
    - every visible card, panel, the map and the buttons sit inside ±13.5 × ±18.3°;
    - no two overlap;
    - nothing is in the lower centre;
    - every visible text is bright at full alpha;
  - the "Demo script" tag is up through the ride;
  - the recap chips are bright;
  - **at most two cards at once.**
- **Final full run after the last change: 14/14 pass:**
  - DC1–DC12, IK_reach_seat_buttons and DC13;
  - DC8 was polled from the log;
  - DC12 still passes with its max-two-cards rule.
- **Real-speed Real ride in the hidden Preview:** start → Read → Play (price) → meter Play → It's fine → honesty tip → arrival Play → Paid and recap. A second real-speed pass used the Read path at arrival.

## Screenshots (this folder)

- `v19-start-card.png` — new honest line.
- `v19-real-ride-start.png` — level HUD: subtitle up-left, Demo tag, Speak lower right, lower centre empty.
- `v19-warning-and-fare-card.png` — WARNING at the top with the fare card under it, bright text on clear panes.
- `v19-head-turn-1-small-turn-hud-stays.png` — a 15° turn: the HUD stays where it was.
- `v19-head-turn-2-recentred.png` — a held 40° turn: the HUD re-centred on the gaze.
- `v19-riding-meter-map.png` — taximeter readout, clock and map while riding.
- `v19-wrong-turn-buttons.png` — alert glow and the stacked It's fine / Speak column.
- `v19-arrival-warning-top.png` — the arrival WARNING.
- `v19-ending.png` — Paid, ride log and recap.

## Not verified

- Anything on a real Spectacles device:
  - the exact display FOV (I used the conservative ±13.5° from the Lens Studio guide; the Preview's display box looks closer to ±16°);
  - daylight readability;
  - spatial-audio direction on the device speakers;
  - tracking in a moving car;
  - pinching the stacked buttons with a real hand.
- The in-ear meter clip's ASR check (the coordinator is doing that).

## Files changed

- **New:**
  - `Assets/Scripts/TaxiTranslatorRealRideHud.ts`
  - `Assets/Tests/TaxiDC13RealRideHudScenario.ts`
- **Changed:**
  - `TaxiTranslatorMain.ts` (Real-ride HUD setup, voice anchor, level rig, start-card line, Demo tag, test hooks)
  - `TaxiTranslatorWindshieldUI.ts` (Real-ride layout and style, Demo tag, test hooks, recap chip colour)
  - `TaxiTranslatorSeatControlsUI.ts` (Real-ride button column at the lower right)
  - `TaxiTranslatorRouteMapUI.ts` (Real-ride look)
  - `TaxiTranslatorSeatRecenter.ts` (level rig in Real ride)
  - `TaxiTranslatorConversationController.ts` (score hides at the quote replay)
  - `Assets/Tests/TaxiTestKit.ts` (DemoScriptTag in PANELS)
  - `Assets/Tests/LeafIndex.ts` (DC13 registered)
  - `devpost/design-brief.md`

---

# v19b addendum: Real ride layout to Snap's guidance (24 Nov 2026)

Nothing committed. Real ride only; Rehearse is unchanged. **14/14 LEAF pass**, each run one at a time, after the last change.

## What changed

- **a) One fixed button panel.**
  - Every button group (Speak, Read/Play, It's fine/Speak) is right-aligned to the same edge, at the same height, at the lower right: right edge 12.8°, centre −12.5°, 55 cm away, scale 0.7.
  - Each button is about 8.7 × 5.1°, with a 1.5° gap between buttons (Snap: at least 2° targets, at least 1° apart).
  - DC13 records the panel's right edge and height on every frame of a full ride and asserts both stay within 0.3°.
  - The start screen (Rehearse / Real ride) comes before Real ride starts, so it still uses the Rehearse seat layout.
- **b) Subtitles.**
  - Centred, with the top just below the boresight (−0.6°).
  - A speaker tag (DRIVER, or YOU for my played phrase).
  - For a translation, the Turkish original is shown small above the English line.
  - The small subtitle icon is gone.
  - Only Real ride (a new `setSubtitleSpeaker` call; the coordinator relays text only).
- **c) Fare card** is three lines: "Fair ≈ €29", "Asked €300 (×10)" in red-orange, and "Sample data". The km, minutes and tariff detail are dropped in Real ride.
- **d) ×10 stamp** sits inside the WARNING card, right of the title (DC13 checks this).
- **e) Layout.**
  - Alerts are stacked upper right inside the margins (WARNING / Paid / tips / arrival / recap, then the fare card / quote / ride log under them).
  - Subtitles are centre-low.
  - Demo tag, clock, taximeter and map sit upper left.
  - Nothing goes below −16.5° (DC13 checks this).
- **f) Subtitle icon** removed (see b).
- **Text floor.**
  - Body text is at least 0.7° cap height (Google's AI-glasses figure; Snap gives no minimum).
  - At the 1.8 m HUD distance, Montserrat ExtraBold has a cap height of 0.70 em:

    | Use | Cap height | em |
    |---|---|---|
    | Headline | 1.1° | 4.9 cm |
    | Big | 0.95° | 4.3 cm |
    | Subtitle | 0.85° | 3.8 cm |
    | Body | 0.8° | 3.6 cm |
    | Small | 0.72° | 3.2 cm |
    | Clock | 0.8° | — |

  - DC13 checks every visible Real-ride text on every frame.
- **Content trimmed to fit the floor in a 27° view:**
  - The ride log in Real ride shows the meter at the hotel and "Paid €30 instead of €300. Saved €270."; the timed quote lines are left out.
  - The recap shows the Turkish phrases and the "Most drivers are honest…" footer, and it replaces Paid and the log after 6 s, because they don't fit together at this size.
  - No practice-score card in Real ride: the "Demo script … (no microphone)" label already says it, and it would have been a third card.
- **How:**
  - Real ride now renders each card as a stack of large lines with a bright frame.
  - The Rehearse content of that card is parked hidden, so the test hooks and Rehearse code are untouched.
  - Line wrapping is estimated from character widths (calibrated on screen, with 8% margin). A first estimate let "€270." spill under the ride-log frame on a real-speed run; that is fixed.
- **README:**
  - new "Two modes: Rehearse and Real ride" section;
  - "What's next (planned, not built)" after "What is a stand-in…", worded as given;
  - the stale "average fare on other taxi apps" row and flow step replaced by the sample-data estimate;
  - the test table updated (14 rows, 24 Nov).

## Tests

- DC13 has new checks:
  - fixed panel spot;
  - text floor;
  - stamp inside the WARNING;
  - subtitles centred with DRIVER and the Turkish line;
  - the three fare lines;
  - nothing at the bottom edge;
  - the recap footer.
- DC12 now asserts the three fare lines and the recap-replaces-Paid ending.
- All 14 pass: DC1–DC13 and IK.

## Screenshots

- `v19b-real-ride-start.png`
- `v19b-price-warning-fare.png` (WARNING with the stamp inside, three-line fare card, DRIVER + Turkish + English subtitle, Speak at the fixed spot)
- `v19b-riding-meter-map.png`
- `v19b-paid-ride-log.png`
- `v19b-recap.png`

## Not verified / notes

- **Button labels (done after the user's OK, "Read" / "Play"):**
  - In Real ride the labels are short: Speak / Read / Play / It's fine / Speak.
  - They are larger (text size 66 instead of 44): about 0.75° cap height at 55 cm, above the 0.7° floor. DC13 checks every visible label on every frame, together with the card texts.
  - Rehearse keeps "Read it myself" / "Play it aloud".
  - Screenshot: `v19b-read-play-buttons.png`.
  - All 14 LEAF tests pass after this change, run one at a time.
- **The map's hotel label** is small (a map label, not body text).
- **Everything on a real device:** the FOV, the boresight tilt, and daylight readability.
