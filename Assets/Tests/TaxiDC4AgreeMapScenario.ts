/**
 * DC4 — Full conversation by pinching (Read it myself, then Play it aloud): the lizard agrees
 * to €30; subtitles + WARNING + explanation disappear; the semi-transparent map (route,
 * neon-yellow dot, hotel icon) and the clock appear.
 */
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {nextFrame, sleep} from "Leaf.lspkg/Utils/common/Utils"
import {RoundedRectangle} from "UIKit.lspkg/Scripts/Visuals/RoundedRectangle/RoundedRectangle"
import {TaxiKit, VO, indexOrder} from "./TaxiTestKit"

@component
export class TaxiDC4AgreeMapScenario extends Scenario {
  async run(): Promise<void> {
    const k = new TaxiKit(this)
    k.main.fastVoice = true
    k.main.rideSpeed = 1
    await k.waitPhase("awaitSpeak1", 10000)
    await k.pinchAndAdvance("SpeakButton", "awaitSpeak1")
    await k.pinchAndAdvance("ReadItMyselfButton", "chooseReply1")
    await k.waitPhase("awaitSpeak2", 10000)
    expect(k.visible("WarningBanner"), "warning shown after the €300 quote").toBe(true)
    await k.pinchAndAdvance("SpeakButton", "awaitSpeak2")
    expect(k.main.state).toBe("chooseReply2")
    await k.pinchAndAdvance("PlayItAloudButton", "chooseReply2")
    await k.waitEntered("riding", 15000)
    await nextFrame()
    await nextFrame()

    expect(indexOrder(k.main.phaseLog, ["reply1Reading", "quotePrice", "reply2Playing", "driverAgrees", "riding"]), k.describe()).toBe(true)
    expect(indexOrder(k.voiceLog(), [VO.priceTr, VO.priceEn, VO.mePoliteTr, VO.agreeTr, VO.agreeEn]), k.describe()).toBe(true)

    // The lizard agrees to €30 (subtitle while he speaks).
    const agreeSubs = k.subtitlesByPhase["driverAgrees"] || []
    expect(agreeSubs.indexOf("OK, OK. €30.") >= 0, "subtitle 'OK, OK. €30.' during driverAgrees: " + agreeSubs.join("|")).toBe(true)
    const agreeSeen = k.panelsSeenByPhase["driverAgrees"] || {}
    expect(!!agreeSeen["WarningBanner"], "WARNING hidden as soon as the driver agrees").toBe(false)
    expect(!!agreeSeen["ScamExplanationCard"], "explanation hidden as soon as the driver agrees").toBe(false)

    // Riding: conversation UI gone.
    expect(k.main.state).toBe("riding")
    for (const p of ["SubtitlePanel", "PhrasePanel", "WarningBanner", "ScamExplanationCard", "ArrivalReminderCard", "RedEdgeFrame"]) {
      expect(k.visible(p), p + " hidden during the ride").toBe(false)
    }
    for (const b of ["SpeakButton", "ReadItMyselfButton", "PlayItAloudButton", "ItsFineButton", "WrongTurnSpeakButton"]) {
      expect(k.visible(b), b + " hidden during the ride").toBe(false)
    }

    // Map + clock.
    expect(k.visible("RouteMap"), "RouteMap visible").toBe(true)
    expect(k.visible("PositionDot"), "PositionDot visible").toBe(true)
    expect(k.visible("HotelMarker"), "HotelMarker visible").toBe(true)
    expect(k.visible("RouteLine"), "RouteLine visible").toBe(true)
    const routeLine = k.obj("RouteLine")
    let enabledSegs = 0
    for (let i = 0; i < routeLine.getChildrenCount(); i++) if (routeLine.getChild(i).isEnabledInHierarchy) enabledSegs++
    expect(enabledSegs, "route segments drawn").toBeGreaterThan(0)

    const core = k.obj("PositionDotCore").getComponent(RoundedRectangle.getTypeName()) as RoundedRectangle
    expect(!!core, "PositionDotCore RoundedRectangle").toBe(true)
    const c = core.backgroundColor
    k.log(`dot color=${c} opacity=${core.opacity}`)
    expect(c.b > 0.85 && c.r < 0.3, `dot is navigation blue (rgb=${c.r.toFixed(2)},${c.g.toFixed(2)},${c.b.toFixed(2)})`).toBe(true)
    const ring = k.obj("PositionDotRing").getComponent(RoundedRectangle.getTypeName()) as RoundedRectangle
    expect(!!ring && ring.backgroundColor.r > 0.9 && ring.backgroundColor.g > 0.9 && ring.backgroundColor.b > 0.9, "white ring around the dot").toBe(true)
    expect(core.opacity, "map semi-transparent (dot opacity)").toBeWithinRange(0.05, 0.95)
    // A route segment is semi-transparent too.
    let segOpacity = -1
    for (let i = 0; i < routeLine.getChildrenCount() && segOpacity < 0; i++) {
      const rr = routeLine.getChild(i).getComponent(RoundedRectangle.getTypeName()) as RoundedRectangle
      if (rr) segOpacity = rr.opacity
    }
    expect(segOpacity, "route segment semi-transparent").toBeWithinRange(0.05, 0.95)

    // Map: a contained panel on the windshield (v17: no longer the full glass), with a dark-glass
    // backing behind its street grid and route.
    const glass = k.worldPos("WindshieldGlass")
    const map = k.worldPos("RouteMap")
    expect(Math.abs(map.z - glass.z), "map on the windshield plane").toBeLessThan(10)
    const mapScale = k.obj("RouteMap").getTransform().getWorldScale().x
    expect(mapScale, "map is a panel, smaller than the 140 x 70 cm windshield").toBeWithinRange(0.3, 0.6)
    // The panel (146 x 76 map-cm with its backing) lies on the glass (140 x 70 cm) ...
    const halfW = 73 * mapScale
    const halfH = 38 * mapScale
    expect(Math.abs(map.x - glass.x) + halfW, "map panel within the glass width").toBeLessThan(70)
    expect(Math.abs(map.y - glass.y) + halfH, "map panel within the glass height").toBeLessThan(35)
    // ... and its bottom edge stays above the subtitle / phonetic panels (no overlap during the ride).
    const phr = k.worldPos("PhrasePanel")
    expect(map.y - halfH, "map bottom above the phonetic panel's top (y " + (phr.y + 7).toFixed(1) + ")").toBeGreaterThan(phr.y + 7)
    expect(k.visible("MapBacking"), "dark-glass backing behind the map").toBe(true)

    expect(k.visible("ClockHud"), "ClockHud visible").toBe(true)
    const clock = k.text("ClockText")
    expect(/^\d\d:\d\d$/.test(clock), "clock text HH:MM: '" + clock + "'").toBe(true)
    const ck = k.worldPos("ClockHud")
    expect(ck.x > glass.x && ck.y > glass.y, "clock in the top-right of the windshield").toBe(true)

    // The dot moves.
    const p0 = k.main.getRideProgress()
    await sleep(1000)
    expect(k.main.getRideProgress(), "ride progress advances").toBeGreaterThan(p0)
  }
}
