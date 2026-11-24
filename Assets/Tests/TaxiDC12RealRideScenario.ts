/**
 * DC12 (v18) — "Real ride" mode: the same conversation runs as a HUD over the real world.
 *  - The start screen offers Rehearse / Real ride; this test picks Real ride.
 *  - The virtual taxi, driver, street, city, cartoon passenger and cabin learn-objects are hidden;
 *    the HUD (subtitles, phrases, WARNING, the one fare card, the meter readout card, the map
 *    panel, the alert frame and the floating buttons) works as in Rehearsal.
 *  - The driver's voice plays from a point in front of me (no driver model).
 *  - Declutter: one fare card (estimate, fair price, asked €300, "Sample data for this demo"; x10 only on the stamp),
 *    never more than two cards at once, the old separate fare card never shows.
 *  - Balance: the "Good call: the road really was closed..." tip after the detour rejoins, and
 *    the recap footer "Most drivers are honest...".
 *  - Order rules still hold: Turkish then English; the Respect reaction once.
 *  - v20: the pronunciation coach (the only mic use, glasses only) never starts in Real ride.
 */
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {sleep, waitUntil} from "Leaf.lspkg/Utils/common/Utils"
import {TaxiKit, VO, indexOrder} from "./TaxiTestKit"
import {HONEST_DETOUR_TITLE, RECAP_FOOTER, SAMPLE_DATA_NOTE} from "../Scripts/TaxiTranslatorDialogue"

function count(list: string[], item: string): number {
  let n = 0
  for (const s of list) if (s === item) n++
  return n
}

@component
export class TaxiDC12RealRideScenario extends Scenario {
  async run(): Promise<void> {
    const k = new TaxiKit(this)
    k.realRide = true // the kit picks "Real ride" on the start screen
    k.main.fastVoice = true
    k.main.rideSpeed = 4
    const w = k.main.windshieldUI

    await k.waitPhase("awaitSpeak1", 10000)
    expect(k.main.realRide, "Real ride mode chosen").toBe(true)
    for (const name of ["StandIn_CarInterior", "StreetWorld", "PassengerHandRig", "LearnObjects"]) {
      expect(k.obj(name).enabled, name + " hidden in Real ride").toBe(false)
    }
    expect(k.main.audio.driverVoiceParent, "the driver's voice comes from in front").toBe("RealRideVoiceAnchor")
    expect(k.visible("ModeCard"), "start screen gone").toBe(false)

    // Round 1: Read it myself (Respect once), round 2: the price + the ONE fare card.
    await k.pinchAndAdvance("SpeakButton", "awaitSpeak1")
    await k.pinchAndAdvance("ReadItMyselfButton", "chooseReply1")
    await k.waitPhase("awaitSpeak2", 15000)
    // v20: Real ride never starts the pronunciation coach (the only mic use), so no score card.
    expect(k.main.coachStarts, "no pronunciation coach (mic) in Real ride").toBe(0)
    expect(k.visible("WarningBanner"), "WARNING").toBe(true)
    expect(k.visible("ScamExplanationCard"), "the one fare card").toBe(true)
    expect(k.visible("FareCard"), "no second fare card").toBe(false)
    // v19b: Real ride shows the fare card as three large lines (no km / tariff detail).
    const fare = w.getRealRideLines("ScamExplanationCard")
    expect(fare.length, "three lines: " + fare.join(" / ")).toBe(3)
    expect(fare[0].indexOf("Fair \u2248 €") === 0, "fair price: " + fare[0]).toBe(true)
    expect(fare[1], "asked price (x10 only on the stamp)").toBe("Asked €300")
    expect(fare[2], "sample-data label").toBe("Sample data")
    expect(k.text("ExplanationNoteText"), "Rehearse card keeps the full label").toBe(SAMPLE_DATA_NOTE)
    expect(indexOrder(k.voiceLog(), [VO.priceTr, VO.priceEn]), "Turkish then English").toBe(true)

    await k.pinchAndAdvance("SpeakButton", "awaitSpeak2")
    await k.pinchAndAdvance("PlayItAloudButton", "chooseReply2")
    await k.waitEntered("riding", 15000)

    // Meter-off scene: the HUD readout replaces the hidden dashboard meter.
    await k.waitPhase("awaitSpeak5", 15000)
    expect(k.visible("TipCard"), "meter tip").toBe(true)
    expect(k.visible("MeterHudCard"), "the tip replaces the meter readout (not stacked)").toBe(false)
    await k.pinchAndAdvance("SpeakButton", "awaitSpeak5")
    await k.pinchAndAdvance("PlayItAloudButton", "chooseReply5")
    await k.waitEntered("riding", 15000, k.eventIndex("driverMeterOn"))
    await waitUntil(() => k.visible("MeterHudCard"), 3000)
    const reading = w.getMeterReadout()
    expect(reading.indexOf("€") === 0, "meter readout lit: " + reading).toBe(true)
    expect(k.visible("RouteMap"), "map panel").toBe(true)

    // Wrong turn -> It's fine -> the detour rejoins: the honesty line (text only).
    await k.waitPhase("wrongTurnAlert", 15000)
    expect(k.visible("RedEdgeFrame"), "alert frame").toBe(true)
    await k.pinchAndAdvance("ItsFineButton", "wrongTurnAlert")
    await waitUntil(() => k.main.honestLineShown, 15000)
    expect(k.main.honestLineShown, "honesty line shown").toBe(true)
    expect(w.getTipText().indexOf(HONEST_DETOUR_TITLE) === 0, "honesty line in the glasses' tip card: " + w.getTipText()).toBe(true)

    // Arrival: Play it aloud, the quote replay, paid, ride log, recap with the footer.
    await k.waitPhase("awaitSpeak4", 25000)
    expect(k.visible("MeterHudCard"), "meter readout gone at the arrival demand").toBe(false)
    await k.pinchAndAdvance("SpeakButton", "awaitSpeak4")
    await k.pinchAndAdvance("PlayItAloudButton", "chooseReply4")
    await k.waitEntered("paid", 15000)
    await sleep(1500)
    // v19b: in Real ride the recap replaces Paid + ride log after a moment (floor-size text).
    expect(!!(k.panelsSeenByPhase["paid"] && k.panelsSeenByPhase["paid"]["PaidCard"]), "Paid shown").toBe(true)
    expect(k.visible("LearnCard"), "recap").toBe(true)
    expect(w.getLearnHonestFooter(), "recap footer").toBe(RECAP_FOOTER)
    expect(w.getRealRideLines("LearnCard").indexOf(RECAP_FOOTER) >= 0, "recap footer shown in Real ride").toBe(true)
    expect(w.getRideLogLines().some((l) => l.indexOf("Meter at the hotel: €") === 0), "meter in the log").toBe(true)

    // Rules: Respect once; never more than two cards at once.
    expect(count(k.voiceLog(), VO.respectTr), "Respect once").toBe(1)
    expect(k.cardOverloads().join(" | "), "at most two cards at once").toBe("")
  }
}
