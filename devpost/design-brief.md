---
status: approved
---

# Design brief: Taxi Translator (default name)

<!-- Filled in by plan-lens from the learner's interview. Use the learner's words. Mark any value they didn't choose as (default). -->

## The one spatial moment
I'm a foreign tourist in a taxi from Istanbul airport, sitting in the back right seat. The driver (a lizard) asks in Turkish where we're going, then quotes a price 10x the normal fare. My glasses translate what he says, warn me that the taxi driver is trying to cheat me and show the real average price, give me the Turkish words to answer politely, and then watch the route on a map so I notice if he takes a wrong turn on the way to my hotel.

## Why it belongs on glasses
- Uses: shares your view (I look at the driver, not at a phone), draws in the world (subtitles, warning and map live on the windshield in front of me), leaves your body free (eyes up on the person, no phone in hand).
- Why it's better than the phone or laptop version: staring into a phone translator in a taxi is awkward and makes you look like an easy target. With glasses I keep looking at the driver, I read the translation and the warning on the windshield, and I can even say my answer in Turkish myself, which the driver appreciates.

## Product or overlay
- Type: overlay: it responds to a real person talking to me in a real taxi.
- What the real version would sense: the driver's speech (speech recognition + translation), real taxi prices from other platforms to compute an average fare, and GPS for the route.
- Stand-in for the preview:
  - The driver is a virtual 3D lizard sitting in the driver's seat of a virtual car interior.
  - The lizard's lines are pre-written Turkish audio lines with pre-written English translations. They play in order as the conversation advances; nothing is recognized live.
  - My replies are pre-written Turkish phrases, triggered by the **Speak** button instead of my voice.
  - The fair price is hard-coded sample data: "average fare on other taxi apps: about €30 (default)"; the driver asks €300 (default).
  - The map is a pre-drawn, fake route from the airport to the hotel; the yellow dot moves along it on its own, then takes one scripted wrong turn.
  - Destination: Çırağan Palace Kempinski, a famous 5-star hotel in a restored Ottoman palace on the Bosphorus (chosen by the agent at the learner's request).

## Where things live
- Where the user is looking during the main task: at the lizard driver (front left) and the windshield to the right of him, which is free space.
- Virtual car interior: real scale. The user's view starts in the back right seat, seated eye height about 115 cm above the floor (default). Front seats, dashboard and windshield around them.
- Lizard driver: in the driver's seat, front left, about 100 cm away (default), turned toward the user when talking.
- Windshield: about 150 cm in front of the user (default), about 140 cm wide x 70 cm tall (default). All text and the map live on the windshield.
- Subtitles (English translation of the lizard): bottom part of the windshield, bold, large (about 5 cm letter height, default), light color.
- WARNING: on the windshield, above the subtitles.
- Explanation (why it's a scam, with the average price): on the windshield, to the right of the WARNING.
- My phrase to read aloud: on the windshield, big bold letters, Turkish written the way an English speaker would pronounce it.
- Map: covers the whole windshield, semi-transparent so the road stays visible. Route in bold white; other streets thin semi-transparent white; me as a glowing neon-yellow dot; destination as a small hotel icon.
- Clock: on the windshield, top right corner (default), stays during the ride.
- Speak button (and other buttons): on the back of the driver's seat, in front of the user slightly left and below eye level, within arm's reach (about 70 cm, default). About 14 x 7 cm (default).
- Red alert frame: a red glow around all four edges of the user's view (top, left, right, bottom). This one is attached to the view on purpose, as an alert.

## Hands and input
- Speak: pinch the **Speak** button on the back of the driver's seat when it's my turn to talk.
- After Speak, two choices appear as two big buttons in the same place:
  - **Read it myself**: my phrase appears in big bold letters on the windshield, in English-style phonetic Turkish, and I say it out loud. No audio plays.
  - **Play it aloud**: the glasses' speakers play the Turkish phrase so the driver hears it.
- **It's fine**: pinch to dismiss the wrong-turn alert.
- After a wrong turn, **Speak** again to ask the driver why he turned (pre-written Turkish phrase, same two choices).
- Targets are big and highlight when aimed at.
- Voice: none in the preview. In the real version I would just speak; the Speak button does that job here.

## When things show
Conversation (all lines pre-written, English on screen):
1. Lizard asks "Where are we going?" in Turkish (default line: "Nereye gidiyoruz?"). I hear the English translation in my ear and see the subtitle. The Speak button appears.
2. I answer "To the Çırağan Palace hotel, please" (Turkish default: "Çırağan Sarayı oteline, lütfen") with Speak → Read it myself / Play it aloud.
3. Lizard says the price: €300 (default). Subtitle shows. The WARNING appears above the subtitles: "This driver may be trying to cheat you." The explanation appears to the right: this trick is very common with taxi drivers in this area, especially with foreigners; compared with real taxi prices on other platforms, the average fare for this ride is about €30, 10x less (wording default). A short alert chime plays (default).
4. I answer politely with Speak: "I see, you tried to catch me. No problem. Please, the normal price, €30." (wording default, from the learner's idea).
5. Lizard agrees: "OK, €30." Subtitles, WARNING and explanation disappear. The agreed price and the driver's words are kept as text for this ride only.
6. The ride starts: the semi-transparent map and the clock appear on the windshield; the yellow dot moves along the white route. Nothing else stays on screen.
7. The dot takes a wrong turn off the route. 2 to 3 seconds later the red frame glows around the edges of the view and a voice in my ear says "Suspicious turn."
   - **It's fine**: the red frame goes away and the ride continues.
   - **Speak**: I ask why he turned. The lizard answers (translated, subtitles): "Sorry, there's a small event on the other street, it's closed, so I turned here." The red frame goes away, the route redraws through the new street (default), and the ride continues.
8. Arrival: the dot reaches the hotel icon. The map fades and a reminder appears on the windshield: the agreed price (€30) and the driver's own words as text ("OK, €30."), so I can repeat them if he says we didn't agree.
- Each element hides once its step is over; after the price is agreed, only the map and the clock stay until arrival.
- If something needs attention out of view: the red edge frame plus the in-ear "Suspicious turn" voice.

## Done criteria
Each one can be checked in Lens Studio's preview.
1. When the scene starts, the lizard asks "Where to?" in Turkish. I hear the English translation and see it as bold subtitles at the bottom of the windshield. A Speak button appears on the back of the driver's seat.
2. Pinching Speak shows two buttons, Read it myself and Play it aloud. Read it myself shows my Turkish phrase in big bold English-style phonetic letters on the windshield; Play it aloud plays the Turkish phrase as audio.
3. After my answer, the lizard quotes €300. I see the WARNING above the subtitles that the driver is trying to cheat me, and to its right the explanation with the average fare of about €30 from other taxi platforms.
4. After my polite reply, the lizard agrees to €30. The subtitles and warning disappear, and the semi-transparent map (white route, neon-yellow dot, hotel icon) and the clock appear on the windshield.
5. When the dot takes the wrong turn, 2 to 3 seconds later the red frame glows around the edges of the view and I hear "Suspicious turn." Pinching It's fine removes the frame; pinching Speak makes the lizard explain the closed street.
6. When the dot reaches the hotel, the windshield shows the agreed price and the driver's words as text.

## Out of scope
- Real speech recognition, real translation, real AI, and real internet price lookup (all pre-written for the demo).
- Real GPS and a real moving car.
- Other cities, other languages, and the dating scenario.
- Recording the driver's voice. Saving anything after the ride ends.

## Risks and open questions
- Scope is big for one Lens: conversation + scam warning + map + wrong turn + arrival reminder. Build the conversation and the scam warning first; they are the core of the video.
- The lizard (front left) and the text on the windshield (right of the lizard) must both fit in the narrow SPECS view at once. Check in the preview that you can see the lizard and the subtitles together.
- Quiet in-ear playback that only I hear, so the driver doesn't hear it: SPECS speakers are open-ear; how private it is is feel unproven. Open question: whether "Read it myself" should also offer a quiet practice playback just for me.
- The red frame is attached to the view on purpose; how it feels over time is feel unproven.
- The real version would keep a short text transcript of what the driver said about the price, during the ride only, to show at the end. No audio is recorded and nothing is kept after the ride.
- The phonetic Turkish spelling and the Turkish lines should be checked by a Turkish speaker.
- Prices (€300 / €30) and the "average from other platforms" are sample data, not real.
- Build change (overnight, for the learner to review): explanation card moved from right of the WARNING to directly under the WARNING, above the subtitles (all in one column right of the lizard), because right of it fell ~20° outside the SPECS view in the preview.
- Build change (overnight, for the learner to review): the explanation text (marked default above) was softened to avoid a stereotype. It now reads: "Quoting visitors many times the normal fare is a common tourist trap. Taxi apps nearby average about €30 for this ride: 10x less."

## Build notes for CLAD
- Build for SPECS so it runs and can be demonstrated in Lens Studio's preview. No SPECS device is available.
- Use Spectacles Interaction Kit (SIK) and UI Kit for all interactions, so they work with the mouse in Interactive Preview and with LEAF.
- Build any stand-in exactly as described above, and keep it obvious in the scene.
- Use real-world scale in centimeters. Keep content inside the user's view during the main task.
- The display is additive: black renders as transparent. Don't rely on black or very dark content to be seen; keep text light and readable from where the user stands.
- Get the basic flow working first, then add detail.
- Write LEAF scenarios for each done criterion, run them in preview, and report which pass. Say which criteria have no test.
- Don't record, identify, or follow people.

## After the build: judge it
This part is for you, after CLAD finishes.

1. **Does it work?** Ask your agent which LEAF tests passed and which done criteria have no test.
2. **Walk around it.** Open the preview in Interactive Preview. Use WASD to move, Q and E to go down and up, and right-drag (or hold Shift) to look around. Clicking acts as a pinch. Stand where a user would and look at the task.
3. **Ask the three questions.**
   - Does it use what I'm looking at?
   - Does it put something in my space, where it belongs?
   - Does it free my hands or let me keep my eyes up?
   - Would it be just as good on a phone? If so, what would make it need the glasses?
4. **Check comfort.**
   - Everything I need is in view while I do the task. Nothing sits at the edges, behind me, or stuck to my face.
   - Every control is within reach of someone standing there.
   - Text reads easily from where I stand. No dark UI disappearing.
   - Things show when needed and get out of the way.
5. **Label what you know.** Write "logic proven" next to anything the tests and preview show working, and "feel unproven" next to anything only real glasses could tell you (comfort over time, real hand tracking, real recognition).
6. **Fix with design notes, not code.** Tell your agent what to change in design terms, for example: "Move the step card 15 cm lower and next to the pan. Make the Next button twice as big. Re-run the tests." If a fix takes under a minute, like nudging a panel, do it yourself in the scene.
7. **Submit.** Record a video under 3 minutes of your Lens in the preview, public on YouTube. Make your repo public with your Lens Studio project and this `devpost/` folder. Details are on the hackathon site: https://learn-specs.devpost.com/resources
