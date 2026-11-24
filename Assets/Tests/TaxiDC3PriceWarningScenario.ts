/**
 * DC3 — After my answer the lizard quotes €300; the WARNING (with the x10 stamp) and, under
 * it, the one fare card: estimate, fair price about €29, asked €300 (the x10 only on the stamp), and the
 * "Sample data for this demo" label. No unlabelled "taxi apps average" claim.
 */
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {nextFrame} from "Leaf.lspkg/Utils/common/Utils"
import {TaxiKit, VO, indexOrder} from "./TaxiTestKit"
import {WARNING_BODY} from "../Scripts/TaxiTranslatorDialogue"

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
    expect(k.text("WarningBodyText")).toBe(WARNING_BODY)
    expect(WARNING_BODY, "softer WARNING (v20)").toBe("This price is about 10\u00D7 the fair fare.")

    // v18: ONE fare card (the estimate and the explanation merged), with a sample-data label;
    // the old separate fare card never shows.
    expect(k.visible("FareCard"), "no separate fare card").toBe(false)
    expect(k.visible("ScamExplanationCard"), "the fare card").toBe(true)
    const est = k.text("ExplanationBodyText")
    expect(est.indexOf("Estimate: ") === 0 && est.indexOf(" km, about ") > 0 && est.indexOf("/km") > 0, "estimate: " + est).toBe(true)
    expect(k.text("ExplanationFairText").indexOf("Fair price: about €") === 0, k.text("ExplanationFairText")).toBe(true)
    expect(k.text("ExplanationAskedText"), "x10 only on the stamp (v20)").toBe("Asked: €300")
    expect(k.text("ExplanationNoteText").indexOf("Sample data for this demo") === 0, k.text("ExplanationNoteText")).toBe(true)
    expect(est.indexOf("Taxi apps") < 0, "no unlabelled taxi-app claim").toBe(true)
    // The ×10 stamp sits on the WARNING card's corner, not over the explanation's sentences.
    await nextFrame()
    const stampHost = k.obj("StampHost")
    expect(stampHost.getParent() && stampHost.getParent().name, "stamp on the WARNING card").toBe("WarningBanner")
    expect(stampHost.isEnabledInHierarchy, "stamp shown with the WARNING").toBe(true)

    // Layout (revised by the learner): WARNING on top, explanation directly under it, subtitles
    // below both — all on the windshield glass, right of the driver, inside the zoomed-out
    // default view (x -10..78, y -30..34 on the z=-147 plane).
    const w = k.worldPos("WarningBanner")
    const s = k.worldPos("SubtitlePanel")
    const e = k.worldPos("ScamExplanationCard")
    k.log(`warning=${w} explanation=${e} subtitle=${s}`)
    expect(w.y, "WARNING above the explanation").toBeGreaterThan(e.y)
    expect(e.y, "explanation above the subtitles").toBeGreaterThan(s.y)
    expect(Math.abs(e.x - w.x), "explanation directly under the WARNING (same column)").toBeLessThan(5)
    const inView = (p: vec3, name: string) => {
      expect(p.x, `${name} x=${p.x.toFixed(1)} in default view`).toBeWithinRange(-10, 78)
      expect(p.y, `${name} y=${p.y.toFixed(1)} in default view`).toBeWithinRange(-30, 34)
      expect(Math.abs(p.z - -147), `${name} on the z=-147 plane`).toBeLessThan(3)
    }
    inView(w, "WarningBanner")
    inView(e, "ScamExplanationCard")
    inView(s, "SubtitlePanel")

    // My turn again.
    expect(k.visible("SpeakButton"), "SpeakButton visible for the polite reply").toBe(true)
  }
}
