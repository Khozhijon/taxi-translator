/**
 * DC5 — Wrong turn: 2-3 s after the dot leaves the route the red frame shows and
 * "Suspicious turn" plays. It's fine removes the frame; Speak (+ a reply choice) makes the
 * lizard explain the closed street.
 * Starts from skipToRide() at rideSpeed 4 so the dot reaches the wrong-turn point naturally.
 * The alert delay is a real-time scheduler delay (not scaled by rideSpeed — see
 * TaxiTranslatorRideController.evaluate), so the 2-3 s window is asserted unscaled.
 */
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {nextFrame, sleep, waitUntil} from "Leaf.lspkg/Utils/common/Utils"
import {RIDE_PROGRESS_AT_W} from "../Scripts/TaxiTranslatorRouteData"
import {TaxiKit, VO, indexOrder} from "./TaxiTestKit"

@component
export class TaxiDC5WrongTurnScenario extends Scenario {
  async run(): Promise<void> {
    const k = new TaxiKit(this)
    k.main.fastVoice = true
    k.main.rideSpeed = 4
    await waitUntil(() => k.main.phaseLog.indexOf("askDestination") >= 0, 10000, () => "Main never started: " + k.describe())

    k.main.skipToRide()
    await k.waitPhase("riding", 3000)
    expect(k.main.getRideProgress(), "ride starts at the airport").toBeLessThan(RIDE_PROGRESS_AT_W)
    expect(k.visible("RedEdgeFrame"), "no red frame while on route").toBe(false)

    // ---- the dot leaves the route
    const offIdx = await k.waitEntered("offRoute", 10000)
    const tOff = k.events[offIdx].t
    expect(k.main.getRideProgress(), "dot is past the wrong-turn point").toBeGreaterThan(RIDE_PROGRESS_AT_W - 0.0001)
    const alertIdx = await k.waitEntered("wrongTurnAlert", 6000, offIdx)
    const delay = k.events[alertIdx].t - tOff
    k.log(`alert delay = ${delay.toFixed(3)} s`)
    const offSeen = k.panelsSeenByPhase["offRoute"] || {}
    expect(!!offSeen["RedEdgeFrame"], "red frame must not show before the delay").toBe(false)
    expect(delay, `alert delay ${delay.toFixed(3)} s`).toBeWithinRange(2.0, 3.0)
    await nextFrame()

    expect(k.visible("RedEdgeFrame"), "red frame visible").toBe(true)
    expect(k.main.isAlertActive(), "isAlertActive()").toBe(true)
    expect(k.main.lastVoice).toBe(VO.suspiciousTurnEn)
    expect(k.visible("ItsFineButton"), "It's fine visible").toBe(true)
    expect(k.visible("WrongTurnSpeakButton"), "wrong-turn Speak visible").toBe(true)
    // Red frame is attached to the view.
    expect(k.obj("RedEdgeFrame").getParent().name).toBe("Camera Object")
    // User bug (v17): no red tram wall in the lane at the wrong turn; it only crosses ahead earlier.
    expect(k.obj("Tram").enabled, "tram hidden at the wrong turn").toBe(false)
    // The map stays a contained panel (dark-glass backing, no grid over the scenery).
    expect(k.visible("MapBacking"), "map backing panel").toBe(true)

    // ---- It's fine
    await k.pinchAndAdvance("ItsFineButton", "wrongTurnAlert")
    expect(k.main.state).toBe("riding")
    await nextFrame()
    expect(k.visible("RedEdgeFrame"), "red frame removed by It's fine").toBe(false)
    expect(k.main.isAlertActive()).toBe(false)
    expect(k.visible("ItsFineButton") || k.visible("WrongTurnSpeakButton"), "wrong-turn buttons hidden").toBe(false)
    const p0 = k.main.getRideProgress()
    await sleep(500)
    expect(k.main.getRideProgress(), "ride continues after It's fine").toBeGreaterThan(p0)

    // ---- Speak branch (second wrong turn via skip hook)
    k.main.rideSpeed = 1
    const fromIdx = k.events.length
    k.main.skipToWrongTurn()
    const alert2 = await k.waitEntered("wrongTurnAlert", 6000, fromIdx)
    await nextFrame()
    expect(k.visible("RedEdgeFrame"), "red frame visible (2nd alert)").toBe(true)
    await k.pinchAndAdvance("WrongTurnSpeakButton", "wrongTurnAlert")
    expect(k.main.state).toBe("chooseReply3")
    await nextFrame()
    expect(k.visible("ReadItMyselfButton") && k.visible("PlayItAloudButton"), "reply choices shown").toBe(true)
    expect(k.visible("RedEdgeFrame"), "red frame stays while choosing").toBe(true)
    await k.pinchAndAdvance("PlayItAloudButton", "chooseReply3")
    const explainIdx = await k.waitEntered("driverExplains", 8000, alert2)
    await k.waitEntered("riding", 10000, explainIdx)
    await nextFrame()

    expect(indexOrder(k.voiceLog(), [VO.suspiciousTurnEn, VO.meWhyTurnTr, VO.explainTr, VO.explainEn]), k.describe()).toBe(true)
    const subs = k.subtitlesByPhase["driverExplains"] || []
    const explained = subs.filter((s) => s.indexOf("Sorry, there's a small event") === 0)
    expect(explained.length, "explanation subtitle seen: " + subs.join("|")).toBe(1)
    expect(explained[0]).toBe("Sorry, there's a small event on the other street. It's closed, so I turned here.")
    expect(k.visible("RedEdgeFrame"), "red frame removed after the explanation").toBe(false)
    expect(k.main.isAlertActive()).toBe(false)
    expect(k.visible("RouteMap"), "map still shown").toBe(true)
  }
}
