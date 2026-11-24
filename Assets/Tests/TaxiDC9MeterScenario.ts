/**
 * DC9 (user-requested) — the meter-off scene, early in the ride.
 *  The ride starts with the taximeter dark ("--.--"). The glasses give the in-ear tip
 *  (VO_InEar_MeterOff_EN) with the yellow "Meter off" card while the ride pauses; Speak -> Read it
 *  myself shows the phonetic line; the driver says VO_Driver_Meter_TR (Turkish subtitle) and the
 *  glasses VO_Driver_Meter_EN (English subtitle); the meter lights red and ticks up with the ride
 *  and reads about the fare estimate (~€29) at the hotel; the ride log notes the meter reading.
 */
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {findSceneObjectByName} from "Leaf.lspkg/Utils/common/Utils"
import {TaxiKit, VO, indexOrder} from "./TaxiTestKit"
import {TaxiTranslatorMeter} from "../Scripts/TaxiTranslatorMeter"
import {TaxiTranslatorPronunciation, asrAllowed} from "../Scripts/TaxiTranslatorPronunciation"

const METER_PHONETIC = "Tahk-see-meh-TREH-yee ah-CHAHR muh-suh-NUZ, LEWT-fen?"

@component
export class TaxiDC9MeterScenario extends Scenario {
  async run(): Promise<void> {
    const k = new TaxiKit(this)
    k.main.fastVoice = true
    k.main.rideSpeed = 4
    const meterSo = findSceneObjectByName("TaxiSigns")
    const meter = meterSo.getComponent(TaxiTranslatorMeter.getTypeName()) as TaxiTranslatorMeter

    await k.waitPhase("awaitSpeak1", 10000)
    await k.pinchAndAdvance("SpeakButton", "awaitSpeak1")
    await k.pinchAndAdvance("PlayItAloudButton", "chooseReply1")
    await k.waitPhase("awaitSpeak2", 15000)
    await k.pinchAndAdvance("SpeakButton", "awaitSpeak2")
    await k.pinchAndAdvance("PlayItAloudButton", "chooseReply2")
    await k.waitEntered("riding", 15000)
    expect(meter.reading, "meter dark at the start of the ride").toBe("--.--")

    // The in-ear tip while the ride pauses.
    await k.waitPhase("awaitSpeak5", 15000)
    const tipSeen = k.panelsSeenByPhase["meterTip"] || {}
    expect(tipSeen["TipCard"] === true, "yellow tip card during the tip").toBe(true)
    expect(k.text("TipTitleText")).toBe("Meter off")
    expect(k.voiceLog().indexOf(VO.meterOffEn) >= 0, k.voiceLog().join(",")).toBe(true)
    const pAtTip = k.main.getRideProgress()
    expect(pAtTip, "the tip comes early in the ride").toBeLessThan(0.2)
    expect(meter.reading, "still dark while I ask").toBe("--.--")

    // I ask (Read it myself), he switches it on.
    await k.pinchAndAdvance("SpeakButton", "awaitSpeak5")
    await k.pinchAndAdvance("ReadItMyselfButton", "chooseReply5")
    const back = k.eventIndex("driverMeterOn")
    await k.waitEntered("riding", 15000, back >= 0 ? back : k.events.length)
    expect(k.text("PhraseText"), "phonetic line for the meter request").toBe(METER_PHONETIC)
    // Test mode never uses the mic: the pronunciation card says so honestly.
    expect(k.main.lastPronunciation, "no fake score without a mic").toBe("Practice mode: no mic")
    expect(k.main.coachStarts, "Rehearse still runs the pronunciation coach").toBeGreaterThan(0)
    expect(k.text("ScoreTitleText")).toBe("Practice mode: no mic")
    // Inside Lens Studio the VoiceML ASR is never loaded or started (it would open the
    // "Login to MyLenses is required..." modal and stop the ride).
    expect(asrAllowed(), "no ASR inside Lens Studio").toBe(false)
    expect(TaxiTranslatorPronunciation.asrLoads, "ASR never loaded in Preview").toBe(0)
    expect(TaxiTranslatorPronunciation.asrStarts, "ASR never started in Preview").toBe(0)
    expect(Math.abs(k.main.getRideProgress() - pAtTip), "the ride paused during the scene").toBeLessThan(0.02)
    expect(indexOrder(k.main.phaseLog, ["riding", "meterTip", "awaitSpeak5", "chooseReply5", "reply5Reading", "driverMeterOn", "riding"]), k.describe()).toBe(true)
    expect(indexOrder(k.voiceLog(), [VO.meterOffEn, VO.meterTr, VO.meterEn]), "tip, his Turkish, then the English: " + k.voiceLog().join(",")).toBe(true)
    const subs = k.subtitlesByPhase["driverMeterOn"] || []
    const tr = subs.indexOf("Tabii abi, pardon! Açtım bak."), en = subs.indexOf("Sure, sorry! It's on, look.")
    expect(tr >= 0 && en > tr, "TR subtitle, then EN: " + subs.join("|")).toBe(true)
    expect(k.visible("TipCard"), "tip card gone once he switched it on").toBe(false)
    expect(k.main.voiceLog.filter((v) => v === VO.respectTr).length, "no Respect in the meter scene").toBe(0)
    expect(meter.reading.indexOf("€") === 0, "meter on: " + meter.reading).toBe(true)

    // It ticks up and ends at about the fare estimate.
    await k.waitPhase("wrongTurnAlert", 15000)
    const mid = parseFloat(meter.reading.substring(1))
    await k.pinchAndAdvance("ItsFineButton", "wrongTurnAlert")
    await k.waitEntered("arrived", 20000)
    const end = parseFloat(meter.reading.substring(1))
    k.log(`meter mid=${mid} end=${end}`)
    expect(end, "meter ticked up").toBeGreaterThan(mid)
    expect(end, "about the fare estimate at the hotel").toBeWithinRange(28, 31)
  }
}
