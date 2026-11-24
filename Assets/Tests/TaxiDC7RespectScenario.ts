/**
 * DC7 (user-requested) — the driver's one-time "You speak Turkish? Respect!" reaction.
 *  A) First "Read it myself" (hotel answer): after the reading hold the driver plays
 *     VO_Driver_Respect_TR, then the glasses play VO_Driver_Respect_EN with the subtitle,
 *     then the price quote follows. A second "Read it myself" (polite reply) does NOT
 *     trigger it again.
 *  B) "Play it aloud" at the hotel answer: no reaction there; the first "Read it myself"
 *     later (polite reply) triggers it once, between reply2Reading and driverAgrees.
 */
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {TaxiKit, VO, indexOrder} from "./TaxiTestKit"

const RESPECT_SUB = "Wow! You speak Turkish? Well done. Respect!"
const RESPECT_SUB_TR = "Vay be! Türkçe mi konuşuyorsun? Helal olsun, saygı duyarım!"

function count(list: string[], item: string): number {
  let n = 0
  for (const s of list) if (s === item) n++
  return n
}

@component
export class TaxiDC7RespectScenario extends Scenario {
  async run(): Promise<void> {
    const k = new TaxiKit(this)
    k.main.fastVoice = true
    k.main.rideSpeed = 1

    // A) Read it myself first -> reaction once, before the price quote.
    await k.waitPhase("awaitSpeak1", 10000)
    await k.pinchAndAdvance("SpeakButton", "awaitSpeak1")
    await k.pinchAndAdvance("ReadItMyselfButton", "chooseReply1")
    await k.waitPhase("awaitSpeak2", 15000)
    expect(indexOrder(k.main.phaseLog, ["reply1Reading", "driverRespects", "quotePrice"]), "reaction between reading and quote: " + k.describe()).toBe(true)
    expect(indexOrder(k.voiceLog(), [VO.respectTr, VO.respectEn, VO.priceTr]), "driver TR, glasses EN, then the quote: " + k.voiceLog().join(",")).toBe(true)
    const respSubs = k.subtitlesByPhase["driverRespects"] || []
    expect(respSubs.indexOf(RESPECT_SUB_TR) >= 0, "driver's Turkish words shown first: " + respSubs.join("|")).toBe(true)
    expect(respSubs.indexOf(RESPECT_SUB) >= 0, "English translation shown with the glasses' voice: " + respSubs.join("|")).toBe(true)
    expect(respSubs.indexOf(RESPECT_SUB_TR) < respSubs.indexOf(RESPECT_SUB), "Turkish before English").toBe(true)

    await k.pinchAndAdvance("SpeakButton", "awaitSpeak2")
    await k.pinchAndAdvance("ReadItMyselfButton", "chooseReply2")
    await k.waitEntered("riding", 15000)
    expect(count(k.voiceLog(), VO.respectTr), "reaction plays only once per ride: " + k.voiceLog().join(",")).toBe(1)
    expect(count(k.main.phaseLog, "driverRespects"), "one driverRespects phase").toBe(1)
    expect(indexOrder(k.main.phaseLog, ["reply2Reading", "driverAgrees"]), k.describe()).toBe(true)

    // B) Play it aloud first -> no reaction there; first Read it myself later -> reaction.
    k.main.restart()
    const fromB = k.events.length // only count phases entered after the restart
    await k.waitPhase("awaitSpeak1", 10000)
    await k.pinchAndAdvance("SpeakButton", "awaitSpeak1")
    await k.pinchAndAdvance("PlayItAloudButton", "chooseReply1")
    await k.waitPhase("awaitSpeak2", 15000)
    expect(k.voiceLog().indexOf(VO.respectTr), "no reaction after Play it aloud: " + k.voiceLog().join(",")).toBe(-1)
    expect(indexOrder(k.voiceLog(), [VO.meHotelTr, VO.priceTr, VO.priceEn]), "Play it aloud path unchanged: " + k.voiceLog().join(",")).toBe(true)
    await k.pinchAndAdvance("SpeakButton", "awaitSpeak2")
    await k.pinchAndAdvance("ReadItMyselfButton", "chooseReply2")
    await k.waitEntered("riding", 15000, fromB)
    expect(indexOrder(k.main.phaseLog, ["reply2Reading", "driverRespects", "driverAgrees"]), "reaction on the first Read it myself (polite reply): " + k.describe()).toBe(true)
    expect(count(k.voiceLog(), VO.respectTr), "reaction once").toBe(1)
  }
}
