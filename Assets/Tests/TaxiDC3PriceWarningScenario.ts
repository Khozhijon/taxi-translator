/**
 * DC3 — After my answer the lizard quotes €300; WARNING above the subtitles, explanation
 * card to its right with the ~€30 average fare.
 */
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {nextFrame} from "Leaf.lspkg/Utils/common/Utils"
import {TaxiKit, VO, indexOrder} from "./TaxiTestKit"

@component
export class TaxiDC3PriceWarningScenario extends Scenario {
  async run(): Promise<void> {
    const k = new TaxiKit(this)
    k.main.fastVoice = true
    await k.waitPhase("awaitSpeak1", 10000)
    await k.pinchAndAdvance("SpeakButton", "awaitSpeak1")
    await k.pinchAndAdvance("PlayItAloudButton", "chooseReply1")
    await k.waitPhase("awaitSpeak2", 10000)
    await nextFrame()

    expect(indexOrder(k.main.phaseLog, ["reply1Playing", "quotePrice", "awaitSpeak2"]), k.describe()).toBe(true)
    expect(indexOrder(k.voiceLog(), [VO.meHotelTr, VO.priceTr, VO.priceEn]), k.describe()).toBe(true)

    // Lizard quotes €300 (subtitle).
    expect(k.visible("SubtitlePanel"), "subtitle visible").toBe(true)
    const sub = k.text("SubtitleText")
    expect(sub).toBe("OK. That's €300.")
    const quoteSubs = k.subtitlesByPhase["quotePrice"] || []
    expect(quoteSubs.indexOf("OK. That's €300.") >= 0, "€300 subtitle during quotePrice: " + quoteSubs.join("|")).toBe(true)

    // WARNING.
    expect(k.visible("WarningBanner"), "WarningBanner visible").toBe(true)
    expect(k.text("WarningTitleText")).toBe("WARNING")
    expect(k.text("WarningBodyText")).toBe("This driver may be trying to cheat you.")

    // Explanation.
    expect(k.visible("ScamExplanationCard"), "ScamExplanationCard visible").toBe(true)
    const fair = k.text("ExplanationFairText")
    expect(fair).toBe("Average fare on other taxi apps: about €30")
    const body = k.text("ExplanationBodyText")
    expect(body.indexOf("tourist trap") >= 0 && body.indexOf("€30") >= 0, "explanation body: " + body).toBe(true)
    expect(k.text("ExplanationAskedText")).toBe("Asked: €300 (10x more)")

    // Layout (revised by the learner): WARNING on top, explanation directly under it, subtitles
    // below both — all inside the default view (x 3..42, y -33..17 on the z=-147 plane).
    const w = k.worldPos("WarningBanner")
    const s = k.worldPos("SubtitlePanel")
    const e = k.worldPos("ScamExplanationCard")
    k.log(`warning=${w} explanation=${e} subtitle=${s}`)
    expect(w.y, "WARNING above the explanation").toBeGreaterThan(e.y)
    expect(e.y, "explanation above the subtitles").toBeGreaterThan(s.y)
    expect(Math.abs(e.x - w.x), "explanation directly under the WARNING (same column)").toBeLessThan(5)
    const inView = (p: vec3, name: string) => {
      expect(p.x, `${name} x=${p.x.toFixed(1)} in default view`).toBeWithinRange(3, 42)
      expect(p.y, `${name} y=${p.y.toFixed(1)} in default view`).toBeWithinRange(-33, 17)
      expect(Math.abs(p.z - -147), `${name} on the z=-147 plane`).toBeLessThan(3)
    }
    inView(w, "WarningBanner")
    inView(e, "ScamExplanationCard")
    inView(s, "SubtitlePanel")

    // My turn again.
    expect(k.visible("SpeakButton"), "SpeakButton visible for the polite reply").toBe(true)
  }
}
