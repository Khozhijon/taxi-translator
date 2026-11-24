/**
 * DC11 (user-requested) — tap-to-learn objects and the word collection.
 *  Pinch the nazar, the cay glass, the tespih and the taximeter: each shows its card (word,
 *  pronunciation, meaning, fact) and "Words collected n/4" counts up; pinching one again does
 *  not count twice; the taximeter plays the word slowly; the end recap lists the collected words.
 */
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {sleep, waitUntil} from "Leaf.lspkg/Utils/common/Utils"
import {TaxiKit} from "./TaxiTestKit"

const OBJECTS: [string, string][] = [
  ["Learn_Nazar", "Nazar boncuğu"],
  ["Learn_Cay", "Çay"],
  ["Learn_Tespih", "Tespih"],
  ["Learn_Taksimetre", "Taksimetre"],
]

@component
export class TaxiDC11WordCollectionScenario extends Scenario {
  async run(): Promise<void> {
    const k = new TaxiKit(this)
    k.main.fastVoice = true
    k.main.rideSpeed = 4
    k.main.skipToRide()

    for (let i = 0; i < OBJECTS.length; i++) {
      const [target, word] = OBJECTS[i]
      await k.pinch(target)
      await waitUntil(() => k.visible("ObjectCard") && k.text("ObjectWordText") === word, 3000, () => "card for " + word + ": " + k.text("ObjectWordText"))
      expect(k.text("ObjectCountText")).toBe(`Words collected ${i + 1}/4`)
      expect(k.text("ObjectPhonText").length > 0 && k.text("ObjectMeaningText").length > 0 && k.text("ObjectFactText").length > 0, word + " card complete").toBe(true)
      await sleep(500)
    }
    expect(k.voiceLog().indexOf("W_VO_Me_Meter_TR_0") >= 0, "taksimetre heard slowly: " + k.voiceLog().join(",")).toBe(true)

    // Again: no double count.
    await k.pinch("Learn_Cay")
    await waitUntil(() => k.text("ObjectWordText") === "Çay", 3000, () => "cay card again")
    expect(k.text("ObjectCountText"), "no double count").toBe("Words collected 4/4")
    expect(k.main.collectedWords.join(", ")).toBe("Nazar boncuğu, Çay, Tespih, Taksimetre")

    // End recap lists them.
    k.main.skipToArrival()
    await k.waitPhase("awaitSpeak4", 15000)
    await k.pinchAndAdvance("SpeakButton", "awaitSpeak4")
    await k.pinchAndAdvance("PlayItAloudButton", "chooseReply4")
    await k.waitEntered("paid", 15000)
    await sleep(1200)
    expect(k.main.windshieldUI.getLearnFooter()).toBe("Words collected: Nazar boncuğu, Çay, Tespih, Taksimetre")
    expect(k.visible("ObjectCard"), "object card gives way to the recap").toBe(false)
  }
}
