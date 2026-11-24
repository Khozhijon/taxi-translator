/**
 * DC10 (user-requested) — karaoke timing and slow words.
 *  - Every Turkish line has word timings that are ordered, inside the clip, and one per shown word.
 *  - karaokeIndex() counts the words started by time t (mid-word i -> i + 1).
 *  - The subtitle highlights exactly the words already spoken (rich-text colour tags).
 *  - Pinching a word chip in the phrase recap plays that word slowly (W_<line>_<i>, 0.75x clip).
 */
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {nextFrame, sleep} from "Leaf.lspkg/Utils/common/Utils"
import {TaxiKit} from "./TaxiTestKit"
import {WORD_TIMINGS} from "../Scripts/TaxiTranslatorWordTimings"
import {WORD_AUDIO} from "../Scripts/TaxiTranslatorWordAudio"
import {TRACK_DURATIONS} from "../Scripts/TaxiTranslatorSceneContracts"
import {karaokeIndex} from "../Scripts/TaxiTranslatorWindshieldUI"
import {scoreFor, NO_MIC} from "../Scripts/TaxiTranslatorPronunciation"

const HL = "<color=#FFD54A>"

@component
export class TaxiDC10KaraokeScenario extends Scenario {
  async run(): Promise<void> {
    const k = new TaxiKit(this)
    k.main.fastVoice = true
    k.main.skipToRide() // quiet stage: no conversation UI

    // 1) Timings: ordered, inside the clip, mid-word -> index.
    for (const track in WORD_TIMINGS) {
      const t = WORD_TIMINGS[track]
      const dur = TRACK_DURATIONS[track]
      expect(t.length > 0, track + " has words").toBe(true)
      for (let i = 0; i < t.length; i++) {
        expect(t[i].e > t[i].s, `${track}[${i}] ends after it starts`).toBe(true)
        if (i > 0) expect(t[i].s >= t[i - 1].s, `${track}[${i}] in order`).toBe(true)
        expect(karaokeIndex(t, (t[i].s + t[i].e) / 2), `${track} mid-word ${i}`).toBe(i + 1)
      }
      if (dur !== undefined) expect(t[t.length - 1].e <= dur + 0.3, `${track} timings inside the clip`).toBe(true)
    }
    expect(karaokeIndex(WORD_TIMINGS["VO_Driver_Agree_TR"], -1), "nothing before the clip").toBe(0)

    // Pronunciation scoring (pure): 3/2/1 stars by word overlap; nothing heard -> honest "no mic".
    const target = "Taksimetreyi açar mısınız, lütfen?"
    expect(scoreFor(target, "taksimetreyi açar mısınız lütfen").stars).toBe(3)
    expect(scoreFor(target, "taksimetreyi açar").stars).toBe(2)
    expect(scoreFor(target, "lütfen").stars).toBe(1)
    expect(scoreFor(target, "").title).toBe(NO_MIC.title)

    // 2) Rendering: highlight exactly the spoken words.
    const w = k.main.windshieldUI
    const line = "Tamam, tamam. Otuz avro."
    const t = WORD_TIMINGS["VO_Driver_Agree_TR"]
    expect(t.length, "one timing per shown word").toBe(line.split(" ").length)
    let now = (t[1].s + t[1].e) / 2
    w.showSubtitle(line)
    w.karaoke(t, () => now)
    await nextFrame()
    await nextFrame()
    expect(w.getSubtitleRich(), "two words spoken").toBe(`${HL}Tamam,</color> ${HL}tamam.</color> Otuz avro.`)
    now = t[3].e + 0.1
    await nextFrame()
    await nextFrame()
    expect(w.getSubtitleRich(), "all words spoken").toBe(`${HL}Tamam,</color> ${HL}tamam.</color> ${HL}Otuz</color> ${HL}avro.</color>`)
    w.hideSubtitle()

    // 3) Slow words: pinch a chip in the phrase recap.
    expect(WORD_AUDIO["VO_Me_Hotel_TR"].length, "a slow clip per word").toBe(4)
    w.showLearn("Phrases you learned", [
      {tr: "Çırağan Sarayı oteline, lütfen.", phonetic: "Chee-rah-AHN", meaning: "To the hotel", track: "VO_Me_Hotel_TR"},
    ])
    await sleep(800)
    await k.pinch("LearnWord_0_1")
    await sleep(300)
    expect(k.voiceLog().indexOf("W_VO_Me_Hotel_TR_1") >= 0, "the word 'Sarayı' played slowly: " + k.voiceLog().join(",")).toBe(true)
  }
}
