/**
 * TaxiTestKit — shared helpers for the Taxi Translator LEAF scenarios (test-only, NOT a component).
 *
 * - Finds the TaxiTranslatorMain test hooks.
 * - Samples every frame (UpdateEvent on the owning Scenario): timestamps each new phaseLog
 *   entry, and records which panels / subtitle texts were visible during each phase, so
 *   fleeting states (fastVoice = 0.2 s steps) can still be asserted after the fact.
 * - Pinches real UIKit buttons with the LEAF simulated right hand, honoring the Lens's
 *   0.6 s "group just appeared" guard.
 */
import {TaxiTranslatorMain} from "../Scripts/TaxiTranslatorMain"
import {findSceneObjectByName, sleep, waitUntil} from "Leaf.lspkg/Utils/common/Utils"
import {findInteractableByName} from "Leaf.lspkg/Interactors/InteractableUtils"
import {LeafHandInteractor} from "Leaf.lspkg/Interactors/interactor/LeafTwoHandInteractor"
import {LeafSingleHandInteractor} from "Leaf.lspkg/Interactors/interactor/handInput/LeafHandInteractor"

/** Lens ignores presses for 0.6 s after a button group appears; wait a bit longer. */
export const BUTTON_SHOW_GUARD_MS = 750

export const PANELS = [
  "SubtitlePanel",
  "PhrasePanel",
  "WarningBanner",
  "ScamExplanationCard",
  "ClockHud",
  "ArrivalReminderCard",
  "RouteMap",
  "RedEdgeFrame",
  "QuoteCard",
  "PaidCard",
  "FareCard",
  "RideLogCard",
  "LearnCard",
  "TipCard",
  "ScoreCard",
  "ObjectCard",
  "ModeCard",
  "MeterHudCard",
  "DemoScriptTag",
]

/**
 * Cards for the "at most two cards at once" rule (v18 declutter). The map panel, subtitles,
 * phonetic text and clock are not cards; the ride log hangs under the Paid card as one unit.
 */
export const CARDS = [
  "WarningBanner", "ScamExplanationCard", "FareCard", "TipCard", "QuoteCard", "PaidCard",
  "LearnCard", "ScoreCard", "ObjectCard", "MeterHudCard", "ArrivalReminderCard", "ModeCard",
]

export const BUTTONS = [
  "SpeakButton",
  "ReadItMyselfButton",
  "PlayItAloudButton",
  "ItsFineButton",
  "WrongTurnSpeakButton",
]

export const VO = {
  whereToTr: "VO_Driver_WhereTo_TR",
  whereToEn: "VO_Driver_WhereTo_EN",
  meHotelTr: "VO_Me_Hotel_TR",
  priceTr: "VO_Driver_Price_TR",
  priceEn: "VO_Driver_Price_EN",
  mePoliteTr: "VO_Me_Polite_TR",
  agreeTr: "VO_Driver_Agree_TR",
  agreeEn: "VO_Driver_Agree_EN",
  suspiciousTurnEn: "VO_InEar_SuspiciousTurn_EN",
  meWhyTurnTr: "VO_Me_WhyTurn_TR",
  explainTr: "VO_Driver_Explain_TR",
  explainEn: "VO_Driver_Explain_EN",
  respectTr: "VO_Driver_Respect_TR",
  respectEn: "VO_Driver_Respect_EN",
  meterOffEn: "VO_InEar_MeterOff_EN",
  meMeterTr: "VO_Me_Meter_TR",
  meterTr: "VO_Driver_Meter_TR",
  meterEn: "VO_Driver_Meter_EN",
  arriveTr: "VO_Driver_Arrive_TR",
  arriveEn: "VO_Driver_Arrive_EN",
  meQuoteTr: "VO_Me_Quote_TR",
  laughTr: "VO_Driver_Laugh_TR",
  laughEn: "VO_Driver_Laugh_EN",
}

export interface PhaseEvent {
  phase: string
  t: number
}

const TAG = "[TaxiLeaf]"

export class TaxiKit {
  readonly main: TaxiTranslatorMain
  /** One entry per phaseLog entry, timestamped at the frame it was first seen. */
  readonly events: PhaseEvent[] = []
  /** Subtitle texts seen while SubtitlePanel was visible, per phase. */
  readonly subtitlesByPhase: {[phase: string]: string[]} = {}
  /** Panels seen visible at least one frame, per phase. */
  readonly panelsSeenByPhase: {[phase: string]: {[panel: string]: boolean}} = {}
  /** Largest set of cards visible in one frame, per phase (names joined by "+"). */
  readonly maxCardsByPhase: {[phase: string]: string} = {}

  /** Mode picked on the start screen (set right after construction; default Rehearsal). */
  realRide = false

  private seenLogLen = 0
  private cache: {[name: string]: SceneObject} = {}
  private buttonShownAt: {[name: string]: number} = {}
  private handInteractor: LeafSingleHandInteractor | null = null

  constructor(owner: BaseScriptComponent) {
    const so = findSceneObjectByName("TaxiTranslatorMain")
    if (!so) throw new Error("SceneObject 'TaxiTranslatorMain' not found")
    const main = so.getComponent(TaxiTranslatorMain.getTypeName()) as TaxiTranslatorMain
    if (!main) throw new Error("TaxiTranslatorMain ScriptComponent not found on 'TaxiTranslatorMain'")
    this.main = main
    owner.createEvent("UpdateEvent").bind(() => this.sample())
    this.sample(false) // the test may still set realRide right after construction
  }

  // ------------------------------------------------------------------ sampling

  private sample(pickMode: boolean = true): void {
    const now = getTime()
    // Start screen: pick the mode this test runs in (Rehearsal unless realRide is set).
    if (pickMode && this.main.awaitingMode) this.main.selectMode(this.realRide)
    const log = this.main.phaseLog
    if (log.length < this.seenLogLen) {
      // restart(): phaseLog was cleared in place.
      this.events.push({phase: "<reset>", t: now})
      this.seenLogLen = 0
    }
    for (let i = this.seenLogLen; i < log.length; i++) {
      this.events.push({phase: log[i], t: now})
    }
    this.seenLogLen = log.length

    const phase = this.main.state
    if (!this.subtitlesByPhase[phase]) this.subtitlesByPhase[phase] = []
    if (!this.panelsSeenByPhase[phase]) this.panelsSeenByPhase[phase] = {}
    const seen = this.panelsSeenByPhase[phase]
    for (const p of PANELS) {
      if (this.visible(p)) seen[p] = true
    }
    const cards = CARDS.filter((c) => this.visible(c))
    const prevMax = this.maxCardsByPhase[phase]
    if (prevMax === undefined || cards.length > prevMax.split("+").filter((x) => x).length) {
      this.maxCardsByPhase[phase] = cards.join("+")
    }
    if (this.visible("SubtitlePanel")) {
      const s = this.text("SubtitleText")
      const list = this.subtitlesByPhase[phase]
      if (list.indexOf(s) < 0) list.push(s)
    }
    for (const b of BUTTONS) {
      if (this.visible(b)) {
        if (this.buttonShownAt[b] === undefined) this.buttonShownAt[b] = now
      } else {
        delete this.buttonShownAt[b]
      }
    }
  }

  /** Phases where more than two cards were visible at once ("phase: A+B+C"). */
  cardOverloads(): string[] {
    const out: string[] = []
    for (const ph in this.maxCardsByPhase) {
      const list = this.maxCardsByPhase[ph].split("+").filter((x) => x)
      if (list.length > 2) out.push(ph + ": " + list.join("+"))
    }
    return out
  }

  // ------------------------------------------------------------------ scene access

  obj(name: string): SceneObject {
    const cached = this.cache[name]
    if (cached && !isNull(cached)) return cached
    const so = findSceneObjectByName(name)
    if (!so) throw new Error(`SceneObject '${name}' not found`)
    this.cache[name] = so
    return so
  }

  /** Panel root enabled (and every ancestor enabled) == visible. */
  visible(name: string): boolean {
    return this.obj(name).isEnabledInHierarchy
  }

  textComp(name: string): Text {
    const t = this.obj(name).getComponent("Component.Text") as Text
    if (!t) throw new Error(`No Text component on '${name}'`)
    return t
  }

  text(name: string): string {
    // Subtitles reveal word by word (~0.5 s); the subtitle's content is the full line.
    if (name === "SubtitleText" && this.main.windshieldUI) return this.main.windshieldUI.getSubtitleText()
    return this.textComp(name).text
  }

  worldPos(name: string): vec3 {
    return this.obj(name).getTransform().getWorldPosition()
  }

  voiceLog(): string[] {
    return this.main.voiceLog.slice()
  }

  // ------------------------------------------------------------------ waiting

  describe(): string {
    return `state=${this.main.state} phaseLog=[${this.main.phaseLog.join(",")}] voiceLog=[${this.main.voiceLog.join(",")}]`
  }

  async waitPhase(phase: string, timeoutMs: number): Promise<void> {
    await waitUntil(() => this.main.state === phase, timeoutMs, () => `waiting for phase '${phase}': ${this.describe()}`)
  }

  /** Index into `events` of the first `phase` entry at or after `fromIndex`, or -1. */
  eventIndex(phase: string, fromIndex: number = 0): number {
    for (let i = fromIndex; i < this.events.length; i++) {
      if (this.events[i].phase === phase) return i
    }
    return -1
  }

  /** Waits until `phase` has been entered (even briefly) at/after events[fromIndex]; returns its event index. */
  async waitEntered(phase: string, timeoutMs: number, fromIndex: number = 0): Promise<number> {
    await waitUntil(
      () => {
        this.sample()
        return this.eventIndex(phase, fromIndex) >= 0
      },
      timeoutMs,
      () => `waiting for phase '${phase}' to be entered: ${this.describe()}`,
    )
    return this.eventIndex(phase, fromIndex)
  }

  // ------------------------------------------------------------------ input

  hand(): LeafSingleHandInteractor {
    if (!this.handInteractor) this.handInteractor = LeafHandInteractor.get("right")
    return this.handInteractor
  }

  /** Waits for the button to be visible, respects the 0.6 s show guard, then pinches it with the LEAF hand. */
  async pinch(buttonName: string, timeoutMs: number = 10000): Promise<void> {
    await waitUntil(
      () => {
        this.sample()
        return this.visible(buttonName)
      },
      timeoutMs,
      () => `button '${buttonName}' never became visible: ${this.describe()}`,
    )
    const shownAt = this.buttonShownAt[buttonName] !== undefined ? this.buttonShownAt[buttonName] : getTime()
    const remainMs = BUTTON_SHOW_GUARD_MS - (getTime() - shownAt) * 1000
    if (remainMs > 0) await sleep(remainMs)
    const it = findInteractableByName(buttonName, undefined, true)
    if (!it) throw new Error(`Interactable '${buttonName}' not found / not enabled: ${this.describe()}`)
    print(`${TAG} pinch ${buttonName} (state=${this.main.state})`)
    await this.hand().trigger(it)
  }

  /** Pinches and waits until the phase changes away from `fromPhase`; fails with context if the press was ignored. */
  async pinchAndAdvance(buttonName: string, fromPhase: string, timeoutMs: number = 4000): Promise<void> {
    await this.pinch(buttonName)
    await waitUntil(
      () => this.main.state !== fromPhase,
      timeoutMs,
      () => `pinching '${buttonName}' did not advance from '${fromPhase}': ${this.describe()}`,
    )
  }

  /** Meter-off scene early in the ride: Speak, then `choice`, until the ride goes on. */
  async passMeter(choice: string = "PlayItAloudButton"): Promise<void> {
    await this.waitPhase("awaitSpeak5", 15000)
    await this.pinchAndAdvance("SpeakButton", "awaitSpeak5")
    await this.pinchAndAdvance(choice, "chooseReply5")
    const from = this.eventIndex("driverMeterOn")
    await this.waitEntered("riding", 15000, from >= 0 ? from : this.events.length)
  }

  log(msg: string): void {
    print(`${TAG} ${msg}`)
  }
}

export function indexOrder(list: string[], items: string[]): boolean {
  let from = 0
  for (const it of items) {
    const i = list.indexOf(it, from)
    if (i < 0) return false
    from = i + 1
  }
  return true
}
