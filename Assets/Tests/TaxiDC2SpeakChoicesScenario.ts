/**
 * DC2 — Pinch Speak -> Read it myself / Play it aloud.
 *   Part A: Read it myself -> big bold phonetic Turkish on the windshield (PhrasePanel), no audio.
 *   Part B (after restart()): Play it aloud -> VO_Me_Hotel_TR plays on VoiceAudio.
 */
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {nextFrame, sleep} from "Leaf.lspkg/Utils/common/Utils"
import {TaxiKit, VO} from "./TaxiTestKit"
import {emCmToTextSize} from "../Scripts/UIKitHelpers"

const PHONETIC_HOTEL = "Chee-rah-AHN Sah-rah-YUH oh-teh-leen-EH, LEWT-fen."
const MEANING_HOTEL = "To the Çırağan Palace hotel, please."

@component
export class TaxiDC2SpeakChoicesScenario extends Scenario {
  async run(): Promise<void> {
    const k = new TaxiKit(this)
    k.main.fastVoice = true
    await k.waitPhase("awaitSpeak1", 10000)

    // Pinch Speak -> two choices.
    await k.pinchAndAdvance("SpeakButton", "awaitSpeak1")
    expect(k.main.state).toBe("chooseReply1")
    await nextFrame()
    expect(k.visible("ReadItMyselfButton"), "ReadItMyselfButton visible").toBe(true)
    expect(k.visible("PlayItAloudButton"), "PlayItAloudButton visible").toBe(true)
    expect(k.visible("SpeakButton"), "SpeakButton hidden while choosing").toBe(false)

    // Part A: Read it myself (real 6 s hold so the phrase can be inspected).
    k.main.fastVoice = false
    const voicesBefore = k.voiceLog().length
    await k.pinchAndAdvance("ReadItMyselfButton", "chooseReply1")
    expect(k.main.state).toBe("reply1Reading")
    await nextFrame()
    expect(k.visible("PhrasePanel"), "PhrasePanel visible").toBe(true)
    expect(k.text("PhraseText")).toBe(PHONETIC_HOTEL)
    expect(k.text("PhraseMeaningText")).toBe(MEANING_HOTEL)
    expect(k.textComp("PhraseText").weight, "phrase weight (bold = 700)").toBe(700)
    // "Big": at least 3 cm letter height, and larger than the meaning line under it.
    const phraseSize = k.textComp("PhraseText").size
    expect(phraseSize, `phrase text size ${phraseSize} >= 3 cm em`).toBeGreaterThan(emCmToTextSize(3) - 0.01)
    expect(phraseSize, "phrase bigger than its meaning line").toBeGreaterThan(k.textComp("PhraseMeaningText").size)
    expect(k.visible("SubtitlePanel"), "subtitle hidden while reading").toBe(false)
    expect(k.visible("ReadItMyselfButton") || k.visible("PlayItAloudButton"), "choice buttons hidden").toBe(false)
    const glass = k.worldPos("WindshieldGlass")
    const phrase = k.worldPos("PhrasePanel")
    expect(Math.abs(phrase.z - glass.z), "phrase on the windshield plane").toBeLessThan(10)
    // No audio for Read it myself.
    await sleep(1500)
    expect(k.main.state, "still reading after 1.5 s (6 s hold)").toBe("reply1Reading")
    expect(k.visible("PhrasePanel"), "PhrasePanel still visible").toBe(true)
    const vl = k.voiceLog()
    expect(vl.length, "no voice while reading: " + vl.join(",")).toBe(voicesBefore)
    expect(vl.indexOf(VO.meHotelTr), "VO_Me_Hotel_TR must NOT play for Read it myself").toBe(-1)

    // Part B: Play it aloud (fresh conversation).
    k.main.fastVoice = true
    k.main.restart()
    await k.waitPhase("awaitSpeak1", 10000)
    await k.pinchAndAdvance("SpeakButton", "awaitSpeak1")
    expect(k.main.state).toBe("chooseReply1")
    k.main.fastVoice = false
    await k.pinchAndAdvance("PlayItAloudButton", "chooseReply1")
    expect(k.main.state).toBe("reply1Playing")
    await nextFrame()
    expect(k.main.lastVoice).toBe(VO.meHotelTr)
    expect(k.voiceLog().indexOf(VO.meHotelTr) >= 0, "voiceLog has VO_Me_Hotel_TR: " + k.describe()).toBe(true)
    const voiceAudio = k.obj("VoiceAudio").getComponent("Component.AudioComponent") as AudioComponent
    const track = voiceAudio.audioTrack ? voiceAudio.audioTrack.name : "<none>"
    expect(track.indexOf(VO.meHotelTr) >= 0, `VoiceAudio track is '${track}'`).toBe(true)
    expect(voiceAudio.isPlaying(), "VoiceAudio is playing the Turkish phrase").toBe(true)
    expect(k.visible("PhrasePanel"), "no phonetic phrase when played aloud").toBe(false)
    k.main.fastVoice = true
    // The flow continues to the price quote once the phrase finishes.
    await k.waitEntered("quotePrice", 8000)
  }
}
