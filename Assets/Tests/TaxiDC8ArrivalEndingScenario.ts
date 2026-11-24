/**
 * DC8 (user-requested) — the arrival ending.
 *  A) Play it aloud: the taxi stops, the driver turns and asks €300 (Arrive TR with the TR
 *     subtitle, then the glasses' EN), the WARNING returns ("Agreed: €30 / Asked now: €300");
 *     Speak -> Play it aloud plays VO_Me_Quote_TR; the glasses REPLAY his real recording
 *     VO_Driver_Agree_TR (as a replay: the jaw stays still) with the yellow quote card stamped
 *     with the clock time when that line first played; he laughs (TR then EN); the WARNING
 *     turns into the green "Paid: €30" card.
 *  B) Read it myself: the phonetic quote shows (never together with the quote card), the same
 *     replay follows; the Respect reaction already played in round 1 does not play again.
 *  C) Truthful: after a restart, skipping straight to the arrival (he never said the agreement
 *     this ride) there is no quote replay and no quote card.
 *  Every path ends with the ride log (what he said and when, the real "Said at" time,
 *  "Saved €270") under the Paid card, and the phrase recap: "Phrases you learned" from the
 *  lines I read myself, else honestly "Phrases from this ride" from what the glasses said.
 */
const HOTEL_TR = "Çırağan Sarayı oteline, lütfen."
const POLITE_TR = "Anladım, sorun değil. Lütfen normal fiyat, otuz avro."
const QUOTE_TR = "Hayır, otuz avroda anlaştık. İşte sizin kendi sözünüz:"
const SAVED = "Paid €30 instead of €300. Saved €270."
const METER_TR = "Taksimetreyi açar mısınız, lütfen?"
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {sleep} from "Leaf.lspkg/Utils/common/Utils"
import {TaxiKit, VO, indexOrder} from "./TaxiTestKit"

const QUOTE_PHONETIC = "Hah-YUHR, oh-TOOZ ahv-roh-DAH ahn-lahsh-TUHK. EESH-teh see-ZEEN ken-DEE sur-zew-NEWZ:"

function count(list: string[], item: string): number {
  let n = 0
  for (const s of list) if (s === item) n++
  return n
}

@component
export class TaxiDC8ArrivalEndingScenario extends Scenario {
  async run(): Promise<void> {
    const k = new TaxiKit(this)
    k.main.fastVoice = true
    k.main.rideSpeed = 4
    const audio = k.main.audio

    // ---------------------------------------------------------------- A) Play it aloud
    await k.waitPhase("awaitSpeak1", 10000)
    await k.pinchAndAdvance("SpeakButton", "awaitSpeak1")
    await k.pinchAndAdvance("PlayItAloudButton", "chooseReply1")
    await k.waitPhase("awaitSpeak2", 15000)
    await k.pinchAndAdvance("SpeakButton", "awaitSpeak2")
    await k.pinchAndAdvance("PlayItAloudButton", "chooseReply2")
    await k.waitEntered("riding", 15000)
    await k.passMeter()
    await k.waitPhase("wrongTurnAlert", 15000)
    await k.pinchAndAdvance("ItsFineButton", "wrongTurnAlert")
    await k.waitEntered("arrived", 20000)
    const agreedAt = audio.playedAtClock(VO.agreeTr)
    expect(agreedAt.length > 0, "the agreement's play time was stored: '" + agreedAt + "'").toBe(true)

    await k.waitPhase("awaitSpeak4", 15000)
    expect(k.visible("WarningBanner"), "WARNING back").toBe(true)
    expect(k.text("WarningBodyText")).toBe("Agreed: €30 / Asked now: €300")
    const demandSubs = k.subtitlesByPhase["arrivalDemand"] || []
    const trI = demandSubs.indexOf("Geldik abi! Anlaştığımız gibi, üç yüz avro.")
    const enI = demandSubs.indexOf("Here we are! As agreed, three hundred euros.")
    expect(trI >= 0 && enI > trI, "TR subtitle, then EN: " + demandSubs.join("|")).toBe(true)
    expect(indexOrder(k.voiceLog(), [VO.agreeTr, VO.agreeEn, VO.arriveTr, VO.arriveEn]), k.voiceLog().join(",")).toBe(true)

    await k.pinchAndAdvance("SpeakButton", "awaitSpeak4")
    await k.pinchAndAdvance("PlayItAloudButton", "chooseReply4")
    await k.waitEntered("paid", 15000)
    expect(indexOrder(k.main.phaseLog, ["arrived", "arrivalDemand", "awaitSpeak4", "chooseReply4", "reply4Playing", "quoteReplay", "driverLaughs", "paid"]), k.describe()).toBe(true)
    expect(indexOrder(k.voiceLog(), [VO.arriveTr, VO.arriveEn, VO.meQuoteTr, VO.agreeTr, VO.laughTr, VO.laughEn]), "ending voices in order: " + k.voiceLog().join(",")).toBe(true)
    expect(count(k.voiceLog(), VO.agreeTr), "his agreement: once live, once replayed").toBe(2)
    expect(audio.replayLog.join(","), "the replay is a recording (jaw still)").toBe(VO.agreeTr)
    expect(k.panelsSeenByPhase["quoteReplay"] && k.panelsSeenByPhase["quoteReplay"]["QuoteCard"] === true, "quote card shown during the replay").toBe(true)
    expect(k.text("QuoteRecordedText"), "stamped with the time he said it").toBe("Said at " + agreedAt)
    expect(k.text("QuoteTrText").indexOf("Tamam, tamam. Otuz avro.") >= 0, k.text("QuoteTrText")).toBe(true)
    expect(k.text("QuoteEnText").indexOf("OK, OK. €30.") >= 0, k.text("QuoteEnText")).toBe(true)
    const laughSubs = k.subtitlesByPhase["driverLaughs"] || []
    expect(laughSubs.indexOf("Ha ha ha! Haklısın abi. Tamam, otuz avro.") >= 0, "laugh TR subtitle: " + laughSubs.join("|")).toBe(true)
    expect(k.visible("PaidCard"), "green Paid card").toBe(true)
    expect(k.text("PaidTitleText")).toBe("Paid: €30")
    expect(k.visible("WarningBanner"), "WARNING cleared").toBe(false)
    expect(k.visible("QuoteCard"), "quote card gone at the end").toBe(false)
    expect(count(k.main.phaseLog, "driverRespects"), "no Respect (never read myself)").toBe(0)
    await sleep(1200) // ride log, then the phrase recap (0.2 s steps in fast mode)
    const w = k.main.windshieldUI
    expect(k.visible("RideLogCard"), "ride log under the Paid card").toBe(true)
    const logA = w.getRideLogLines()
    expect(logA.indexOf(agreedAt + "  Agreed €30 (his words): \u201COtuz avro.\u201D") >= 0, "real time of his words in the log: " + logA.join(" | ")).toBe(true)
    expect(logA.length, "price, agreement, arrival demand, acceptance, meter: " + logA.join(" | ")).toBe(5)
    expect(logA[4].indexOf("Meter at the hotel: €") === 0, "meter reading in the log: " + logA[4]).toBe(true)
    expect(k.text("RideLogSavedText")).toBe(SAVED)
    expect(k.visible("LearnCard"), "phrase recap").toBe(true)
    expect(w.getLearnTitle(), "never read myself -> honest title").toBe("Phrases from this ride")
    expect(w.getLearnPhrases().join(" | ")).toBe([HOTEL_TR, POLITE_TR, METER_TR].join(" | "))
    // The long polite phrase's word chips stay inside their slot (never over its pronunciation line).
    for (let slot = 0; slot < 3; slot++) {
      const fit = w.getLearnChipLayout(slot)
      expect(fit.lines, "chip rows in slot " + slot).toBeLessThan(3)
      expect(fit.bottom, "chips of slot " + slot + " end above the pronunciation line").toBeGreaterThan(-1.9 - 0.001)
    }
    // v18: never more than two cards at once on the whole Rehearsal ride (Paid + its ride log = one).
    expect(k.cardOverloads().join(" | "), "at most two cards at once").toBe("")
    // The coins have dropped into "Saved €270" and gone: the final card is fully readable.
    await sleep(2500)
    const logCard = k.obj("RideLogCard")
    let coinsLeft = 0
    let coinsMade = 0
    for (let i = 0; i < logCard.getChildrenCount(); i++) {
      const c = logCard.getChild(i)
      if (c.name.indexOf("Coin") === 0) {
        coinsMade++
        if (c.enabled) coinsLeft++
      }
    }
    expect(coinsMade, "coins poured").toBeGreaterThan(0)
    expect(coinsLeft, "no coin left over the Saved line").toBe(0)
    expect(k.text("RideLogSavedText")).toBe(SAVED)

    // ---------------------------------------------------------------- B) Read it myself
    k.main.restart()
    const fromB = k.events.length
    await k.waitPhase("awaitSpeak1", 10000)
    await k.pinchAndAdvance("SpeakButton", "awaitSpeak1")
    await k.pinchAndAdvance("ReadItMyselfButton", "chooseReply1") // Respect plays here, once
    await k.waitPhase("awaitSpeak2", 15000)
    await k.pinchAndAdvance("SpeakButton", "awaitSpeak2")
    await k.pinchAndAdvance("PlayItAloudButton", "chooseReply2")
    await k.waitEntered("riding", 15000, fromB)
    await k.passMeter()
    await k.waitPhase("wrongTurnAlert", 15000)
    await k.pinchAndAdvance("ItsFineButton", "wrongTurnAlert")
    await k.waitPhase("awaitSpeak4", 25000)
    const agreedAtB = audio.playedAtClock(VO.agreeTr)
    await k.pinchAndAdvance("SpeakButton", "awaitSpeak4")
    await k.pinchAndAdvance("ReadItMyselfButton", "chooseReply4")
    // (fast test mode holds the phonetic text only 0.2 s, so check the per-frame record)
    expect(k.text("PhraseText"), "phonetic quote").toBe(QUOTE_PHONETIC)
    await k.waitEntered("paid", 15000, fromB)
    expect(indexOrder(k.main.phaseLog, ["arrivalDemand", "awaitSpeak4", "chooseReply4", "reply4Reading", "quoteReplay", "driverLaughs", "paid"]), k.describe()).toBe(true)
    const reading = k.panelsSeenByPhase["reply4Reading"] || {}
    expect(reading["PhrasePanel"] === true, "phonetic text shown").toBe(true)
    expect(reading["QuoteCard"] === true, "quote card never during the phonetic text").toBe(false)
    expect(k.voiceLog().indexOf(VO.meQuoteTr), "Read it myself: the glasses stay silent").toBe(-1)
    expect(indexOrder(k.voiceLog(), [VO.arriveTr, VO.arriveEn, VO.agreeTr, VO.laughTr, VO.laughEn]), k.voiceLog().join(",")).toBe(true)
    expect(count(k.voiceLog(), VO.respectTr), "Respect still once only").toBe(1)
    expect(k.text("QuoteRecordedText")).toBe("Said at " + agreedAtB)
    expect(k.visible("PaidCard")).toBe(true)
    await sleep(1200)
    expect(k.main.windshieldUI.getLearnTitle(), "I read phrases myself").toBe("Phrases you learned")
    expect(k.main.windshieldUI.getLearnPhrases().join(" | "), "only the lines I read myself").toBe([HOTEL_TR, QUOTE_TR].join(" | "))

    // ---------------------------------------------------------------- C) never agreed -> no quote
    k.main.restart()
    const fromC = k.events.length
    k.main.skipToArrival()
    await k.waitPhase("awaitSpeak4", 15000)
    await k.pinchAndAdvance("SpeakButton", "awaitSpeak4")
    await k.pinchAndAdvance("PlayItAloudButton", "chooseReply4")
    await k.waitEntered("paid", 15000, fromC)
    expect(k.eventIndex("quoteReplay", fromC), "no quote when he never said it this ride").toBe(-1)
    expect(audio.replayLog.length, "nothing replayed").toBe(0)
    expect(k.voiceLog().indexOf(VO.agreeTr), "his agreement never played").toBe(-1)
    expect(k.visible("PaidCard")).toBe(true)
    await sleep(1200)
    const logC = k.main.windshieldUI.getRideLogLines()
    expect(logC.some((l) => l.indexOf("(his words)") >= 0), "no agreement in the log: " + logC.join(" | ")).toBe(false)
    expect(logC.length, "only what he actually said: " + logC.join(" | ")).toBe(2)
    expect(k.main.windshieldUI.getLearnTitle()).toBe("Phrases from this ride")
    expect(k.main.windshieldUI.getLearnPhrases().join(" | ")).toBe(QUOTE_TR)
  }
}
