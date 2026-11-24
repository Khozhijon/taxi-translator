/**
 * DC6 — End to end by pinching: conversation -> ride -> wrong turn (It's fine) -> the dot
 * reaches the hotel -> the windshield shows the agreed price (€30) and the driver's words,
 * then (arrival ending) the card gives way to the driver's €300 demand and the WARNING returns.
 */
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {nextFrame, sleep} from "Leaf.lspkg/Utils/common/Utils"
import {TaxiKit, VO, indexOrder} from "./TaxiTestKit"

@component
export class TaxiDC6ArrivalScenario extends Scenario {
  async run(): Promise<void> {
    const k = new TaxiKit(this)
    k.main.fastVoice = true
    k.main.rideSpeed = 4
    await k.waitPhase("awaitSpeak1", 10000)
    await k.pinchAndAdvance("SpeakButton", "awaitSpeak1")
    await k.pinchAndAdvance("PlayItAloudButton", "chooseReply1")
    await k.waitPhase("awaitSpeak2", 10000)
    await k.pinchAndAdvance("SpeakButton", "awaitSpeak2")
    await k.pinchAndAdvance("PlayItAloudButton", "chooseReply2")
    await k.waitEntered("riding", 15000)
    await k.passMeter()
    await k.waitPhase("wrongTurnAlert", 15000)
    await k.pinchAndAdvance("ItsFineButton", "wrongTurnAlert")
    const arrIdx = await k.waitEntered("arrived", 20000)
    await nextFrame()

    expect(k.main.state).toBe("arrived")
    expect(indexOrder(k.main.phaseLog, ["driverAgrees", "riding", "offRoute", "wrongTurnAlert", "riding", "arrived"]), k.describe()).toBe(true)
    expect(indexOrder(k.voiceLog(), [VO.agreeTr, VO.agreeEn, VO.suspiciousTurnEn]), k.describe()).toBe(true)
    expect(k.main.getRideProgress(), "dot at the end of the route").toBeCloseTo(1, 3)

    // The dot reached the hotel icon.
    const dot = k.worldPos("PositionDot")
    const hotel = k.worldPos("HotelMarker")
    const dist = dot.distance(hotel)
    k.log(`dot=${dot} hotel=${hotel} dist=${dist.toFixed(2)}`)
    expect(dist, "dot on the hotel icon (cm)").toBeLessThan(3)

    // Arrival reminder on the windshield.
    expect(k.visible("ArrivalReminderCard"), "ArrivalReminderCard visible").toBe(true)
    expect(k.text("ArrivalPriceText")).toBe("Agreed price: €30")
    const driver = k.text("ArrivalDriverText")
    expect(driver.indexOf("Tamam, tamam. Otuz avro.") >= 0, "driver's Turkish words: " + driver).toBe(true)
    expect(driver.indexOf("OK, OK. €30.") >= 0, "driver's words in English: " + driver).toBe(true)
    expect(k.text("ArrivalTitleText").indexOf("Çırağan Palace") >= 0, "arrival title names the hotel").toBe(true)
    const glass = k.worldPos("WindshieldGlass")
    expect(Math.abs(k.worldPos("ArrivalReminderCard").z - glass.z), "card on the windshield plane").toBeLessThan(10)
    expect(k.visible("ClockHud"), "clock hidden at arrival").toBe(false)
    expect(k.visible("RedEdgeFrame"), "no red frame at arrival").toBe(false)

    // The map fades away; the reminder gives way to the arrival ending (he turns, asks €300).
    await k.waitEntered("arrivalDemand", 5000, arrIdx)
    await sleep(2000)
    expect(k.visible("RouteMap"), "map faded out").toBe(false)
    expect(k.visible("ArrivalReminderCard"), "reminder hidden once the driver speaks").toBe(false)
    expect(k.visible("WarningBanner"), "WARNING back at arrival").toBe(true)
    expect(k.text("WarningBodyText")).toBe("Agreed: €30 / Asked now: €300")
    expect(k.events.length > arrIdx).toBe(true)
  }
}
