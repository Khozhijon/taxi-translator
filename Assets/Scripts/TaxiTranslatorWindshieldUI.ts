// TaxiTranslatorWindshieldUI.ts — windshield-plane HUD surfaces (passive view).
// Size: one module on purpose — six co-planar windshield surfaces share one Canvas/flex/Z
// doctrine, text auto-fit and the onPanelShown contract, so they stay together (ui_api module).
//
// Sits ON the scene-authored SceneObject "WindshieldUI" (world origin, so root-local ==
// world). Six surfaces are adopted under it (created at their planned pose only as a
// printed fallback):
//   SubtitlePanel        (9,-20,-147)  46x24  [subtitles icon | SubtitleText]
//   PhrasePanel          (8,-20,-147)  48x26  [PhraseText / PhraseMeaningText]
//   WarningBanner        (8,1,-147)    44x12  outline + [warning icon | Title / Body]
//   ScamExplanationCard  (54,7,-147)   40x30  outline + [Body / (euro | Fair) / Asked]
//   ClockHud             (69,28,-147)  18x8   [schedule icon | ClockText]
//   ArrivalReminderCard  (10,0,-145)   60x26  outline + [Title / (euro | Price) / Driver]
//   QuoteCard            (explanation slot) 37x12.5 yellow: [(voice icon | TR quote) / EN / Said at]
//   PaidCard             (WARNING slot)     37x9.5  green: [check icon | (Paid: €30 / body)]
//
// Additive display: light text, no dark backplates; "frames" are transparent-fill
// RoundedRectangles with a thin light (or warning-colored) border, on their own child
// created first. Layout is FlexLayout on each surface root (direct children are flex
// items; the outline child is unmanaged). Each surface root carries a Canvas, and the
// content layer above an outline is lifted once by LAYER_Z.
//
// Visibility contract: surface.enabled == visibility; all start hidden. Every public
// method calls ensureBuilt() first, so the API works before this component's onAwake.
// onPanelShown(name) fires only on a hidden -> visible transition.

import Event, {PublicApi} from "InteractionKit.lspkg/Utils/Event"
import {TaxiTranslatorStreetWorld} from "./TaxiTranslatorStreetWorld"
import {
  REAL_RIDE_COLUMN,
  REAL_RIDE_HUD_DISTANCE_CM,
  REAL_RIDE_RECAP_DELAY_S,
  RR_CAP_DEG,
  emForCapDeg,
  slotPosition,
} from "./TaxiTranslatorRealRideHud"
import {
  CanvasController,
  FlexAlign,
  FlexAlignSelf,
  FlexDirection,
  FlexJustify,
  LAYER_Z,
  RoundedRectangle,
  adoptOrCreate,
  child,
  emCmToTextSize,
  ensureCanvas,
  findChild,
  flexItemOn,
  flexOn,
  liftZ,
  safeIcon,
  makeIcon,
  makeRect,
  makeText,
  rgba,
  styleCard,
  makeButton,
  CardStyle
} from "./UIKitHelpers"

const SUBTITLE_PANEL = "SubtitlePanel"
const PHRASE_PANEL = "PhrasePanel"
const WARNING_BANNER = "WarningBanner"
const EXPLANATION_CARD = "ScamExplanationCard"
const CLOCK_HUD = "ClockHud"
const ARRIVAL_CARD = "ArrivalReminderCard"
const QUOTE_CARD = "QuoteCard"
const PAID_CARD = "PaidCard"
const FARE_CARD = "FareCard"
const RIDE_LOG_CARD = "RideLogCard"
const LEARN_CARD = "LearnCard"
const TIP_CARD = "TipCard"
const SCORE_CARD = "ScoreCard"
const OBJECT_CARD = "ObjectCard"
const MODE_CARD = "ModeCard"
const METER_CARD = "MeterHudCard"
const DEMO_TAG = "DemoScriptTag"

const SURFACE_NAMES = [
  SUBTITLE_PANEL, PHRASE_PANEL, WARNING_BANNER, EXPLANATION_CARD, CLOCK_HUD, ARRIVAL_CARD,
  QUOTE_CARD, PAID_CARD, FARE_CARD, RIDE_LOG_CARD, LEARN_CARD, TIP_CARD, SCORE_CARD, OBJECT_CARD,
  MODE_CARD, METER_CARD, DEMO_TAG
]

// Real ride (v19) on the additive SPECS display: dark = transparent, so text must stand on its
// own: bright white / warm yellow, no low-alpha text, a bright red-orange for alarms, and a
// thick dark outline (it shows on captures; on the glasses it is simply clear). Card panes turn
// into a faint dark pane (transparent on the glasses) with a bright border.
const RR_WHITE = new vec4(1, 0.98, 0.92, 1)
const RR_YELLOW = new vec4(1, 0.86, 0.3, 1)
const RR_RED = new vec4(1, 0.34, 0.16, 1)
const RR_GREEN = new vec4(0.45, 1, 0.55, 1)
const RR_OUTLINE = new vec4(0, 0, 0, 0.95)
const RR_OUTLINE_SIZE = 0.24
const RR_PANE = new vec4(0.02, 0.03, 0.07, 0.5)
const RR_BORDER_CM = 0.55

/** Real-ride colour for a Rehearse colour: reds -> bright red-orange, greens -> bright green,
 *  dark / grey / navy -> warm white; bright colours keep their hue at full alpha. */
export function realRideColor(c: vec4): vec4 {
  const lum = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b
  if (c.r > 0.45 && c.r > c.g * 1.6 && c.r > c.b * 1.6) return RR_RED
  if (c.g > c.r * 1.3 && c.g > c.b * 1.1) return RR_GREEN
  if (lum < 0.7) return RR_WHITE
  return new vec4(c.r, c.g, c.b, 1)
}

/** Real-ride type sizes (em, cm at the HUD distance) from the cap-height table. */
const RR_EM = {
  head: emForCapDeg(RR_CAP_DEG.head),
  big: emForCapDeg(RR_CAP_DEG.big),
  sub: emForCapDeg(RR_CAP_DEG.sub),
  body: emForCapDeg(RR_CAP_DEG.body),
  small: emForCapDeg(RR_CAP_DEG.small)
}
const RR_PAD = 1.6
const RR_GAP = 0.45
const RR_LINE_H = 1.24
/** Subtitles / phrases are wider than the cards (centre of the view). */
const RR_SUB_W = 56

/** Approximate advance width (em) of a character in Montserrat ExtraBold (for wrapping). */
function charEm(ch: string): number {
  if (ch === " ") return 0.28
  if ("iljI.,:;'!|".indexOf(ch) >= 0) return 0.3
  if ("ftr()-\"“”".indexOf(ch) >= 0) return 0.42
  if ("mwMW".indexOf(ch) >= 0) return 0.92
  if (ch >= "0" && ch <= "9") return 0.66
  if (ch >= "A" && ch <= "Z") return 0.72
  return 0.58
}

function stripRich(t: string): string {
  return t.replace(/<[^>]*>/g, "")
}

/** Greedy word-wrap line count for `text` at `em` cm in a box `w` cm wide (8% safety; widths
 *  measured on screen: "Asked €300 (×10)" renders at 9.25 em; long lines wrap a bit earlier). */
export function rrLineCount(text: string, em: number, w: number): number {
  let lines = 0
  for (const para of stripRich(text).split("\n")) {
    let cur = 0
    let n = 1
    for (const word of para.split(" ")) {
      let ww = 0
      for (const ch of word) ww += charEm(ch)
      ww *= em * 1.08
      const sp = charEm(" ") * em
      if (cur > 0 && cur + sp + ww > w) {
        n++
        cur = ww
      } else {
        cur += (cur > 0 ? sp : 0) + ww
      }
    }
    lines += n
  }
  return Math.max(1, lines)
}

interface RRLine {
  text: string
  em: number
  color: vec4
  center?: boolean
}

function realRideBorder(c: vec4): vec4 {
  if (c.r > 0.45 && c.r > c.g * 1.6 && c.r > c.b * 1.6) return RR_RED
  if (c.g > c.r * 1.3 && c.g > c.b * 1.1) return RR_GREEN
  return RR_YELLOW
}

const DEFAULT_TEXT = new vec3(0.95, 0.95, 0.92)
const DEFAULT_WARNING = new vec3(1, 0.6, 0.15)
const DEFAULT_SUB_MAX = 5
const DEFAULT_SUB_MIN = 3.5

// Phrase auto-fit range (em-cm).
const PHRASE_MAX_EM = 4.5
const PHRASE_MIN_EM = 2.5

// Subtitle geometry.
// Round-3 layout fit: the default view's free windshield area right of the lizard's snout is
// a ~37 cm column (x 4..41, y +16..-32.5 at z=-147; measured in the Headless Preview); below the
// snout (y < -12) the free area widens to x 1..41, so the subtitle/phrase slot is 40 cm wide.. WARNING (top) / explanation card /
// subtitle-or-phrase (bottom, bottom-aligned so short lines hug the dashboard) stack in it.
const SUB_W = 46
const SUB_H = 12
const SUB_ICON = 3
const SUB_GAP = 1
const SUB_TEXT_W = SUB_W - SUB_ICON - SUB_GAP // 42
const SUB_MAX_LINES = 3

// Phrase geometry.
const PHR_W = 46
const PHR_H = 14
const PHR_GAP = 0.5
const PHR_MEANING_H = 2.6
const PHR_TEXT_H = PHR_H - PHR_MEANING_H - PHR_GAP // 20.5
const PHR_MAX_LINES = 5

// Warning banner geometry.
const WARN_W = 37
const WARN_H = 9.5
const WARN_PAD_X = 1.5
const WARN_PAD_Y = 0.5
const WARN_ICON = 4
const WARN_GAP = 1
const WARN_COL_W = WARN_W - 2 * WARN_PAD_X - WARN_ICON - WARN_GAP // 33.5
const WARN_COL_H = WARN_H - 2 * WARN_PAD_Y // 10

// Explanation card geometry.
const EXP_W = 37
const EXP_H = 17
const EXP_PAD = 1.0
const EXP_GAP = 0.5
const EXP_INNER_W = EXP_W - 2 * EXP_PAD // 35
// v18: the ONE fare card [Estimate (2 lines) / (euro | Fair price) / Asked / sample-data note].
const EXP_BODY_H = 4.8
const EXP_FAIR_H = 3.6
const EXP_FAIR_ICON = 2.2
const EXP_ROW_GAP = 0.8
const EXP_ASKED_H = 3.0
const EXP_NOTE_H = 2.0

// Clock geometry.
const CLK_W = 18
const CLK_H = 8
const CLK_ICON = 3
const CLK_GAP = 1
const CLK_TEXT_W = 12
const CLK_TEXT_H = 4

// Arrival card geometry.
const ARR_W = 60
const ARR_H = 26
const ARR_PAD_X = 3
const ARR_PAD_Y = 2
const ARR_GAP = 1.5
const ARR_INNER_W = ARR_W - 2 * ARR_PAD_X // 54
const ARR_TITLE_H = 6.5
const ARR_PRICE_H = 3.4
const ARR_PRICE_ICON = 2.8
const ARR_ROW_GAP = 1
const ARR_DRIVER_H = 5

// Quote card geometry (sits in the explanation slot, between the WARNING and the subtitles).
const QUO_W = 37
const QUO_H = 12.5
const QUO_PAD = 1.0
const QUO_GAP = 0.6
const QUO_INNER_W = QUO_W - 2 * QUO_PAD // 35
const QUO_TR_H = 3.6
const QUO_ICON = 2.8
const QUO_EN_H = 2.8
const QUO_REC_H = 2.2

// Fare card geometry (upper left of the windshield, left of the driver, during the price quote).
const FARE_W = 34
const FARE_H = 15
const FARE_PAD = 1.0
const FARE_INNER_W = FARE_W - 2 * FARE_PAD

// Ride log card (green, directly under the Paid card, in the explanation slot).
const LOG_W = 37
const LOG_H = 19.5
const LOG_PAD = 1.0
const LOG_INNER_W = LOG_W - 2 * LOG_PAD
const LOG_LINES = 5

// Learn card (phrase recap, upper left of the windshield, left of the driver).
const LRN_W = 30
const LRN_H = 45.2 // v18: + the "Most drivers are honest" footer (2 lines)
const LRN_PAD = 1.0
const LRN_INNER_W = LRN_W - 2 * LRN_PAD
const LRN_SLOTS = 3
/** Height of each phrase slot's Turkish (word-chip) area; the pronunciation line sits right under it. */
const LEARN_TR_H = 3.8

/**
 * Lays out the word chips of one phrase inside a w x h area (top-left origin at the area's top
 * edge, chips centred on x/y). Starts at full size and shrinks in 5 % steps until every row fits
 * in the area's height, so a long phrase never spills onto the pronunciation line below.
 */
export function learnChipLayout(words: string[], maxW: number, areaH: number):
  {em: number; h: number; lines: number; bottom: number; w: number[]; x: number[]; y: number[]} {
  let last = null as any
  for (let s = 1; s >= 0.5; s -= 0.05) {
    const em = 1.15 * s
    const h = 1.75 * s
    const gap = 0.35 * s
    const rowGap = 0.15
    const w: number[] = []
    const x: number[] = []
    const y: number[] = []
    let cx = 0
    let line = 0
    for (const word of words) {
      const ww = Math.min(maxW, word.length * em * 0.58 + 1.0 * s)
      if (cx > 0 && cx + ww > maxW) {
        cx = 0
        line++
      }
      w.push(ww)
      x.push(-maxW / 2 + cx + ww / 2)
      y.push(areaH / 2 - h / 2 - line * (h + rowGap))
      cx += ww + gap
    }
    const lines = words.length > 0 ? line + 1 : 0
    const used = lines * h + Math.max(0, lines - 1) * rowGap
    last = {em, h, lines, bottom: areaH / 2 - used, w, x, y}
    if (used <= areaH + 1e-3) return last
  }
  return last
}

// Paid card geometry (replaces the WARNING in its slot).
const PAID_W = 37
const PAID_H = 9.5
const PAID_ICON = 5

const FRAME_BORDER_CM = 0.25
const FRAME_CORNER_CM = 1.5
const FRAME_BORDER_ALPHA = 0.55
const WARNING_BORDER_ALPHA = 0.9

// Card text on the frosted-yellow panes (Nov 2026 restyle): deep navy body, crimson alarm
// accents, green for the agreed price.
const NAVY = new vec4(0.05, 0.09, 0.22, 1)
const NAVY_SOFT = new vec4(0.12, 0.17, 0.32, 0.92)
const CRIMSON = new vec4(0.72, 0.04, 0.04, 1)
const GREEN = new vec4(0.0, 0.4, 0.18, 1)

// Appear animation (Nov 2026): every surface fades in while rising slightly and scaling
// up into place; subtitles also reveal word by word. All well under a second, so the
// conversation timings are untouched.
const APPEAR_SEC = 0.3
const APPEAR_RISE_CM = 3 // in surface units (x surface scale = world cm)
const APPEAR_SCALE_FROM = 0.78 // cards fly in with a spring: scale overshoots, then settles
const WORD_SEC = 0.06
const REVEAL_MAX_SEC = 0.6

// Soft dark outline that keeps white subtitles readable over the bright street.
const TEXT_OUTLINE = new vec4(0.03, 0.06, 0.16, 0.55)
const TEXT_OUTLINE_SIZE = 0.12

interface FadeSet {
  texts: {t: Text; c: vec4; o: vec4 | null}[]
  rects: {r: RoundedRectangle; o: number}[]
  imgs: {i: Image; c: vec4}[]
}

/** Karaoke: words already spoken turn warm yellow while a Turkish line plays. */
const KARAOKE_HL = "#FFD54A"
const SECOND_LINE = "#C9D3E8"

export interface KaraokeTiming {
  s: number
  e: number
}

/** Number of words started by time t (0 = none yet). */
export function karaokeIndex(timings: KaraokeTiming[], t: number): number {
  let n = 0
  for (const w of timings) if (t >= w.s) n++
  return n
}

export interface LearnPhrase {
  tr: string
  phonetic: string
  meaning: string
  track?: string
}

const WEIGHT_BOLD = 700
const WEIGHT_LIGHT = 300

@component
export class TaxiTranslatorWindshieldUI extends BaseScriptComponent {
  @input
  @hint("Primary (light, additive-safe) text color")
  @widget(new ColorWidget())
  textColor: vec3 = new vec3(0.95, 0.95, 0.92)

  @input
  @hint("Warning accent color (banner border/title, 'Asked' line)")
  @widget(new ColorWidget())
  warningColor: vec3 = new vec3(1, 0.6, 0.15)

  @input
  @hint("Subtitle text size upper bound (em, cm) - long lines auto-fit down toward subtitleMinCm")
  @widget(new SliderWidget(2, 8, 0.1))
  subtitleMaxCm: number = 5

  @input
  @hint("Subtitle text size lower bound (em, cm)")
  @widget(new SliderWidget(1.5, 6, 0.1))
  subtitleMinCm: number = 3.5

  @input
  @hint("When the clock is visible and setClockText has never been called, show device local time (HH:MM)")
  autoClock: boolean = true

  @input
  @allowUndefined
  @hint("Street world (steering): the cards lag a little through turns")
  street: TaxiTranslatorStreetWorld

  private _onPanelShown = new Event<string>()
  public readonly onPanelShown: PublicApi<string> = this._onPanelShown.publicApi()

  private built = false
  private surfaces: {[name: string]: SceneObject} = {}
  private visibleRequested: {[name: string]: boolean} = {}
  private canvases: (CanvasController | null)[] = []
  private iconFallbacks: string[] = []

  private subtitleText: Text | null = null
  private phraseText: Text | null = null
  private phraseMeaningText: Text | null = null
  private warningTitleText: Text | null = null
  private warningBodyText: Text | null = null
  private explanationBodyText: Text | null = null
  private explanationFairText: Text | null = null
  private explanationAskedText: Text | null = null
  private explanationNoteText: Text | null = null
  private learnHonestText: Text | null = null
  private clockText: Text | null = null
  private arrivalTitleText: Text | null = null
  private arrivalPriceText: Text | null = null
  private arrivalDriverText: Text | null = null
  private quoteTrText: Text | null = null
  private quoteEnText: Text | null = null
  private quoteRecordedText: Text | null = null
  private fareTitleText: Text | null = null
  private fareRouteText: Text | null = null
  private fareLineText: Text | null = null
  private fareNoteText: Text | null = null
  private logTitleText: Text | null = null
  private logLineTexts: Text[] = []
  private logSavedText: Text | null = null
  private objWordText: Text | null = null
  private objPhonText: Text | null = null
  private objMeaningText: Text | null = null
  private objFactText: Text | null = null
  private objCountText: Text | null = null
  private learnFooterText: Text | null = null
  private scoreTitleText: Text | null = null
  private scoreDetailText: Text | null = null
  private modeTitleText: Text | null = null
  private modeBodyText: Text | null = null
  private meterLabelText: Text | null = null
  private meterValueText: Text | null = null
  private tipIcon: Image | null = null
  private tipWarnTex: Texture | null = null
  private tipOkTex: Texture | null = null
  private tipTitleText: Text | null = null
  private tipBodyText: Text | null = null
  private learnTitleText: Text | null = null
  private learnSlots: {host: SceneObject; tr: Text; phon: Text; meaning: Text}[] = []
  private paidTitleText: Text | null = null
  private paidBodyText: Text | null = null

  private clockAccum = 0
  private lastClockString = ""

  private baseXf: {[name: string]: {pos: vec3; scale: vec3}} = {}
  private surfaceSize: {[name: string]: vec2} = {}
  // v19b Real-ride cards: per surface, a stack of large text lines (and a frame) replacing the
  // Rehearse content; their rectangle (top-anchored) and text sizes for the checks.
  private rr: {[name: string]: {host: SceneObject; frame: RoundedRectangle | null; texts: Text[]; sig: string}} = {}
  private rrRect: {[name: string]: {cx: number; cy: number; w: number; h: number}} = {}
  private rrEm: {[name: string]: {t: Text; em: number}[]} = {}
  private rrKara: Text | null = null
  private subSpeaker = ""
  private subOriginal = ""
  private fareCompact: {fair: string; asked: string; note: string} | null = null
  private rrRecapAt = -1
  /** Main mirrors its fastVoice here (Real-ride recap delay in tests). */
  public fastTimers = false
  private realRide = false
  private demoTagText: Text | null = null
  private fades: {[name: string]: FadeSet} = {}
  private appearing: {[name: string]: number} = {}
  private subFull = ""
  private subWords: string[] = []
  private subRevealT = -1
  private subBase = ""
  private subSecond = ""
  private kara: {words: string[]; t: KaraokeTiming[]; clock: () => number; last: number} | null = null
  private learnTr: string[] = []
  private chipFits: {[slot: number]: {lines: number; bottom: number}} = {}
  private chipHosts: SceneObject[] = []

  private _onLearnWord = new Event<{track: string; index: number}>()
  /** A word chip in the phrase recap was pinched: play that word slowly. */
  public readonly onLearnWord: PublicApi<{track: string; index: number}> = this._onLearnWord.publicApi()

  onAwake(): void {
    this.ensureBuilt()
  }

  // ─── Public API (exact) ────────────────────────────────────────────────────

  /** Subtitle; `second` adds a dimmer second line (e.g. the English under my Turkish). */
  public showSubtitle(text: string, second?: string): void {
    this.ensureBuilt()
    const base = text ?? ""
    const sec = second ?? ""
    const value = sec ? base + "\n" + sec : base
    const changed = value !== this.subFull
    this.kara = null
    this.subBase = base
    this.subSecond = sec
    if (this.subtitleText) {
      this.subtitleText.size = this.fitEm(value, this.subMaxEm(), this.subMinEm(), SUB_TEXT_W, SUB_H, SUB_MAX_LINES, true)
      this.subFull = value
      this.subWords = value.split(" ")
      if (sec) {
        this.subRevealT = -1
        this.subtitleText.text = this.richSub(base.split(" "), 0)
      } else if (this.subWords.length > 1) {
        this.subRevealT = 0
        this.subtitleText.text = this.subWords[0]
      } else {
        this.subRevealT = -1
        this.subtitleText.text = value
      }
    }
    if (this.realRide) this.rrSubtitle()
    this.setSurfaceVisible(PHRASE_PANEL, false)
    const wasVisible = this.surfaces[SUBTITLE_PANEL] ? this.surfaces[SUBTITLE_PANEL].enabled : false
    this.setSurfaceVisible(SUBTITLE_PANEL, true)
    if (wasVisible && changed) this.startAppear(SUBTITLE_PANEL)
  }

  public hideSubtitle(): void {
    this.ensureBuilt()
    this.kara = null
    this.subOriginal = ""
    this.setSurfaceVisible(SUBTITLE_PANEL, false)
  }

  /**
   * Karaoke on the subtitle's (first-line) words: `timings` per word (seconds into the clip),
   * `clock` = seconds since the clip started (< 0 = not started yet).
   */
  public karaoke(timings: KaraokeTiming[], clock: () => number): void {
    this.ensureBuilt()
    const words = this.subBase.split(" ")
    if (!this.subtitleText || words.length === 0) return
    this.subRevealT = -1
    this.kara = {words, t: timings, clock, last: -1}
    this.subtitleText.text = this.richSub(words, 0)
    if (this.realRide) this.rrSubtitle()
  }

  /** The subtitle's rendered rich text (test hook). */
  public getSubtitleRich(): string {
    this.ensureBuilt()
    return this.subtitleText ? this.subtitleText.text : ""
  }

  private richSub(words: string[], spoken: number): string {
    const parts = words.map((w, i) => (i < spoken ? "<color=" + KARAOKE_HL + ">" + w + "</color>" : w))
    let s = parts.join(" ")
    if (this.subSecond) s += "\n<color=" + SECOND_LINE + ">" + this.subSecond + "</color>"
    return s
  }

  private updateKaraoke(): void {
    const k = this.kara
    if (!k || !this.subtitleText) return
    let t = -1
    try {
      t = k.clock()
    } catch (e) {
      t = -1
    }
    const n = t < 0 ? (k.last > 0 ? k.words.length : 0) : Math.min(k.words.length, karaokeIndex(k.t, t))
    if (n === k.last) return
    k.last = n
    this.subtitleText.text = this.richSub(k.words, n)
    if (this.realRide && this.rrKara) this.rrKara.text = this.richWords(k.words, n)
  }

  public getSubtitleText(): string {
    this.ensureBuilt()
    return this.subtitleText ? this.subFull : ""
  }

  public showPhrase(phonetic: string, meaning: string): void {
    this.ensureBuilt()
    const p = phonetic ?? ""
    if (this.phraseText) {
      this.phraseText.size = this.fitEm(p, PHRASE_MAX_EM, PHRASE_MIN_EM, PHR_W, PHR_TEXT_H, PHR_MAX_LINES, true)
      this.phraseText.text = p
    }
    if (this.phraseMeaningText) this.phraseMeaningText.text = meaning ?? ""
    if (this.realRide) {
      this.rrRender(PHRASE_PANEL, [
        {text: "SAY THIS", em: RR_EM.small, color: RR_YELLOW, center: true},
        {text: p, em: RR_EM.sub, color: RR_WHITE, center: true},
        {text: meaning ?? "", em: RR_EM.small, color: RR_WHITE, center: true}
      ], RR_SUB_W, "none")
    }
    this.setSurfaceVisible(SUBTITLE_PANEL, false)
    this.setSurfaceVisible(PHRASE_PANEL, true)
  }

  public hidePhrase(): void {
    this.ensureBuilt()
    this.setSurfaceVisible(PHRASE_PANEL, false)
  }

  public getPhraseText(): string {
    this.ensureBuilt()
    return this.phraseText ? this.phraseText.text : ""
  }

  public showWarning(title: string, body: string): void {
    this.ensureBuilt()
    if (this.warningTitleText) this.warningTitleText.text = title ?? ""
    if (this.warningBodyText) this.warningBodyText.text = body ?? ""
    if (this.realRide) {
      this.rrRender(WARNING_BANNER, [
        {text: title ?? "", em: RR_EM.head, color: RR_RED},
        {text: body ?? "", em: RR_EM.body, color: RR_WHITE}
      ], REAL_RIDE_COLUMN.widthCm, "alarm")
      this.placeStampRR()
    }
    this.setSurfaceVisible(WARNING_BANNER, true)
  }

  public hideWarning(): void {
    this.ensureBuilt()
    this.setSurfaceVisible(WARNING_BANNER, false)
  }

  /** The ONE fare card: estimate, fair price, asked price and the sample-data label (x10 only on the stamp). */
  public showExplanation(body: string, fairLine: string, askedLine: string, note?: string): void {
    this.ensureBuilt()
    if (this.explanationBodyText) this.explanationBodyText.text = body ?? ""
    if (this.explanationFairText) this.explanationFairText.text = fairLine ?? ""
    if (this.explanationAskedText) this.explanationAskedText.text = askedLine ?? ""
    if (this.explanationNoteText) this.explanationNoteText.text = note ?? ""
    if (this.realRide) {
      // Three lines in large type; the km / min / tariff detail is dropped in Real ride.
      const f = this.fareCompact ?? {fair: fairLine ?? "", asked: askedLine ?? "", note: "Sample data"}
      this.rrRender(EXPLANATION_CARD, [
        {text: f.fair, em: RR_EM.big, color: RR_WHITE},
        {text: f.asked, em: RR_EM.big, color: RR_RED},
        {text: f.note, em: RR_EM.small, color: RR_YELLOW}
      ], REAL_RIDE_COLUMN.widthCm, "card")
    }
    this.setSurfaceVisible(EXPLANATION_CARD, true)
    this.stamp()
  }

  // ─── Motion: ×10 stamp, UI shake, coins, WARNING pulse, turn lag ─────────────
  private stampText: Text | null = null
  private stampT = -1
  private shakeT = -1
  private coins: {so: SceneObject; rr: RoundedRectangle; x: number; y: number; vy: number; delay: number; end: number}[] = []
  private motionT = 0
  private lag = 0

  /** The €300 moment: a red "×10" slams onto the WARNING card's lower-right corner (over the
   *  card's corner, not its sentence), with a small shake. */
  /** Real ride: the x10 stamp sits inside the WARNING card, right of the title. */
  private placeStampRR(): void {
    const card = this.surfaces[WARNING_BANNER]
    const r = this.rrRect[WARNING_BANNER]
    if (!card || !r) return
    const host = findChild(card, "StampHost")
    if (!host) return
    const lineH = RR_EM.head * RR_LINE_H
    host.getTransform().setLocalPosition(new vec3(r.w / 2 - RR_PAD - 6, -RR_PAD - lineH / 2, 3 * LAYER_Z))
  }

  private stamp(): void {
    const card = this.surfaces[WARNING_BANNER]
    if (!card) return
    if (!this.stampText) {
      const host = child(card, "StampHost", new vec3(WARN_W / 2 - 1.5, -WARN_H / 2 + 0.6, 3 * LAYER_Z))
      this.stampText = makeText(host, "StampText", {
        text: "\u00D710", emCm: 5.5, color: CRIMSON, width: 14, height: 7,
        hAlign: HorizontalAlignment.Center, weight: WEIGHT_BOLD, wrap: false, shrinkToFit: false, flex: false
      })
      host.getTransform().setLocalRotation(quat.angleAxis(-14 * Math.PI / 180, vec3.forward()))
    }
    const h = this.stampText.getSceneObject().getParent()
    if (h) h.enabled = true
    if (this.realRide) {
      // Inside the card: smaller, upright, bright red-orange.
      this.stampText.size = emCmToTextSize(RR_EM.head)
      this.stampText.layoutRect = Rect.create(-6, 6, -3.5, 3.5)
      if (h) h.getTransform().setLocalRotation(quat.angleAxis(-8 * Math.PI / 180, vec3.forward()))
      this.placeStampRR()
    }
    this.stampT = 0
  }

  /** The stamp is on the card (test hook). */
  public get stampShown(): boolean {
    const h = this.stampText ? this.stampText.getSceneObject().getParent() : null
    return !!h && h.isEnabledInHierarchy && this.stampT >= 0.25
  }

  private updateMotion(): void {
    const dt = getDeltaTime()
    this.motionT += dt
    // ×10 stamp: drops from 2.6x scale to 1x in 0.18 s, then the UI shakes briefly.
    if (this.stampText && this.stampT >= 0) {
      this.stampT += dt
      const k = Math.min(1, this.stampT / 0.18)
      const s = 2.6 - 1.6 * k * k
      const host = this.stampText.getSceneObject().getParent()
      if (host) host.getTransform().setLocalScale(new vec3(s, s, 1))
      const sc = this.realRide ? RR_RED : CRIMSON
      this.stampText.textFill.color = new vec4(sc.r, sc.g, sc.b, Math.min(1, k * 1.5))
      if (k >= 1 && this.shakeT < 0 && this.stampT < 0.4) this.shakeT = 0
    }
    // Small UI shake (0.25 s) + gentle lag of the cards through turns (never enough to blur text).
    let dx = 0
    let dy = 0
    if (this.shakeT >= 0) {
      this.shakeT += dt
      const a = Math.max(0, 1 - this.shakeT / 0.25) * 0.5
      dx = Math.sin(this.shakeT * 90) * a
      dy = Math.cos(this.shakeT * 77) * a
      if (this.shakeT >= 0.25) this.shakeT = -1
    }
    const steer = this.street && !this.realRide ? this.street.steerDeg : 0
    this.lag += (-steer * 0.006 - this.lag) * Math.min(1, dt * 3)
    const root = this.getSceneObject().getTransform()
    root.setLocalPosition(new vec3(dx, dy, 0))
    root.setLocalRotation(quat.angleAxis(this.lag * Math.PI / 180, vec3.up()))
    // WARNING pulse while it is up.
    const warn = this.surfaces[WARNING_BANNER]
    const base = this.baseXf[WARNING_BANNER]
    if (warn && base && warn.enabled && this.appearing[WARNING_BANNER] === undefined) {
      warn.getTransform().setLocalScale(base.scale.uniformScale(1 + 0.035 * Math.sin(this.motionT * 7.5)))
    }
    // Coins pouring into "Saved €270".
    for (const c of this.coins) {
      if (c.delay > 0) {
        c.delay -= dt
        c.so.enabled = false
        continue
      }
      if (c.y <= c.end && c.rr.opacity <= 0) {
        c.so.enabled = false // landed and gone: the final card is clean
        continue
      }
      c.so.enabled = true
      c.vy -= 60 * dt
      c.y = Math.max(c.end, c.y + c.vy * dt)
      const landed = c.y <= c.end
      // Beside the card (just outside its left edge, in front): each coin drops down to the
      // "Saved" line's level and shrinks away in 0.15 s, so it never covers any words.
      c.rr.opacity = landed ? Math.max(0, c.rr.opacity - dt / 0.15) : 1
      const sc = landed ? Math.max(0.01, c.rr.opacity) : 1
      const tr = c.so.getTransform()
      tr.setLocalPosition(new vec3(c.x, c.y, 2 * LAYER_Z))
      tr.setLocalScale(new vec3(sc, sc, 1))
    }
  }

  /** Coins pour down beside the ride log to the saved line (purely decorative). */
  private pourCoins(): void {
    const card = this.surfaces[RIDE_LOG_CARD]
    if (!card) return
    for (const c of this.coins) if (!isNull(c.so)) c.so.destroy()
    this.coins = []
    for (let i = 0; i < 12; i++) {
      const so = child(card, "Coin" + i)
      const rr = makeRect(so, 1.4, 1.4, {fill: new vec4(0.98, 0.78, 0.2, 1), cornerRadius: 0.7, border: true, borderSize: 0.15, borderColor: new vec4(0.7, 0.5, 0.05, 1)})
      rr.initialize()
      this.coins.push({so, rr, x: -LOG_W / 2 - 1.3 - Math.random() * 2.6, y: LOG_H / 2 - 1 + Math.random() * 2, vy: 0, delay: 0.25 + i * 0.09, end: -LOG_H / 2 + 1.9 + (i % 3) * 0.5})
      so.enabled = false
    }
  }

  public hideExplanation(): void {
    this.ensureBuilt()
    this.setSurfaceVisible(EXPLANATION_CARD, false)
    const h = this.stampText ? this.stampText.getSceneObject().getParent() : null
    if (h) h.enabled = false
    this.stampT = -1
  }

  public showClock(): void {
    this.ensureBuilt()
    if (this.autoClock) this.refreshAutoClock(true)
    this.setSurfaceVisible(CLOCK_HUD, true)
  }

  public setClockText(text: string): void {
    this.ensureBuilt()
    // An explicit clock value from the caller takes over from the device clock.
    this.autoClock = false
    if (this.clockText) this.clockText.text = text ?? ""
  }

  public hideClock(): void {
    this.ensureBuilt()
    this.setSurfaceVisible(CLOCK_HUD, false)
  }

  public showArrivalReminder(title: string, priceLine: string, driverLine: string): void {
    this.ensureBuilt()
    if (this.arrivalTitleText) this.arrivalTitleText.text = title ?? ""
    if (this.arrivalPriceText) this.arrivalPriceText.text = priceLine ?? ""
    if (this.arrivalDriverText) this.arrivalDriverText.text = driverLine ?? ""
    if (this.realRide) {
      this.rrRender(ARRIVAL_CARD, [
        {text: title ?? "", em: RR_EM.big, color: RR_YELLOW},
        {text: priceLine ?? "", em: RR_EM.body, color: RR_WHITE},
        {text: driverLine ?? "", em: RR_EM.body, color: RR_WHITE}
      ], REAL_RIDE_COLUMN.widthCm, "card")
    }
    this.setSurfaceVisible(ARRIVAL_CARD, true)
  }

  public hideArrivalReminder(): void {
    this.ensureBuilt()
    this.setSurfaceVisible(ARRIVAL_CARD, false)
  }

  /** Yellow quote card: his earlier words (TR), their English, and when he said them. */
  public showQuote(trText: string, enText: string, recordedLine: string): void {
    this.ensureBuilt()
    if (this.quoteTrText) this.quoteTrText.text = "\u201C" + (trText ?? "") + "\u201D"
    if (this.quoteEnText) this.quoteEnText.text = "\u201C" + (enText ?? "") + "\u201D"
    if (this.quoteRecordedText) this.quoteRecordedText.text = recordedLine ?? ""
    if (this.realRide) {
      this.rrRender(QUOTE_CARD, [
        {text: "\u201C" + (trText ?? "") + "\u201D", em: RR_EM.body, color: RR_YELLOW},
        {text: "\u201C" + (enText ?? "") + "\u201D", em: RR_EM.body, color: RR_WHITE},
        {text: recordedLine ?? "", em: RR_EM.small, color: RR_RED}
      ], REAL_RIDE_COLUMN.widthCm, "card")
    }
    this.setSurfaceVisible(QUOTE_CARD, true)
  }

  public hideQuote(): void {
    this.ensureBuilt()
    this.setSurfaceVisible(QUOTE_CARD, false)
  }

  /** Fare estimate card (route length, time, estimated fare; labelled as an estimate). */
  public showFare(title: string, routeLine: string, fareLine: string, note: string): void {
    this.ensureBuilt()
    if (this.fareTitleText) this.fareTitleText.text = title ?? ""
    if (this.fareRouteText) this.fareRouteText.text = routeLine ?? ""
    if (this.fareLineText) this.fareLineText.text = fareLine ?? ""
    if (this.fareNoteText) this.fareNoteText.text = note ?? ""
    this.setSurfaceVisible(FARE_CARD, true)
  }

  public hideFare(): void {
    this.ensureBuilt()
    this.setSurfaceVisible(FARE_CARD, false)
  }

  /** Ride log under the Paid card: what the driver said and when, plus the saving. */
  public showRideLog(title: string, lines: string[], saved: string): void {
    this.ensureBuilt()
    if (!this.realRide) this.pourCoins()
    if (this.logTitleText) this.logTitleText.text = title ?? ""
    for (let i = 0; i < this.logLineTexts.length; i++) {
      const t = this.logLineTexts[i]
      t.text = lines && i < lines.length ? lines[i] : ""
      t.getSceneObject().enabled = !!lines && i < lines.length
    }
    if (this.logSavedText) this.logSavedText.text = saved ?? ""
    if (this.realRide) {
      // Real ride: the meter at the hotel and the saving (the timed quotes don't fit at this size).
      const meter = (lines ?? []).filter((l) => l.indexOf("Meter") === 0)
      const rrLines: RRLine[] = [{text: title ?? "", em: RR_EM.small, color: RR_YELLOW}]
      for (const m of meter) rrLines.push({text: m, em: RR_EM.body, color: RR_WHITE})
      rrLines.push({text: saved ?? "", em: RR_EM.big, color: RR_GREEN})
      this.rrRender(RIDE_LOG_CARD, rrLines, REAL_RIDE_COLUMN.widthCm, "paid")
    }
    this.setSurfaceVisible(RIDE_LOG_CARD, true)
  }

  public getRideLogLines(): string[] {
    this.ensureBuilt()
    return this.logLineTexts.filter((t) => t.getSceneObject().enabled).map((t) => t.text)
  }

  /** Phrase recap: Turkish, simple pronunciation and meaning for up to 3 phrases. */
  public showLearn(title: string, phrases: LearnPhrase[], collected?: string[], footer?: string): void {
    this.ensureBuilt()
    if (this.learnHonestText) this.learnHonestText.text = footer ?? ""
    if (this.learnTitleText) this.learnTitleText.text = title ?? ""
    if (this.learnFooterText) {
      const c = collected ?? []
      this.learnFooterText.text = c.length > 0 ? "Words collected: " + c.join(", ") : ""
    }
    this.learnTr = []
    for (let i = 0; i < this.learnSlots.length; i++) {
      const slot = this.learnSlots[i]
      const p = phrases && i < phrases.length ? phrases[i] : null
      this.learnTr.push(p ? p.tr : "")
      // The Turkish line is a row of word chips: pinch a word to hear it slowly.
      slot.tr.text = ""
      this.buildChips(i, slot.tr.getSceneObject(), p)
      slot.phon.text = p ? p.phonetic : ""
      slot.meaning.text = p ? p.meaning : ""
      slot.host.enabled = !!p
    }
    if (this.realRide) {
      // Real ride: the Turkish phrases and the footer, in place of Paid + log after a moment.
      const rrLines: RRLine[] = [{text: title ?? "", em: RR_EM.body, color: RR_YELLOW}]
      for (const p of phrases ?? []) rrLines.push({text: p.tr, em: RR_EM.body, color: RR_WHITE})
      if (footer) rrLines.push({text: footer, em: RR_EM.small, color: RR_GREEN})
      this.rrRender(LEARN_CARD, rrLines, REAL_RIDE_COLUMN.widthCm, "card")
      this.rrRecapAt = getTime() + (this.fastTimers ? 0.3 : REAL_RIDE_RECAP_DELAY_S)
      return
    }
    this.setSurfaceVisible(LEARN_CARD, true)
  }

  public getLearnHonestFooter(): string {
    this.ensureBuilt()
    return this.learnHonestText ? this.learnHonestText.text : ""
  }

  public getLearnFooter(): string {
    this.ensureBuilt()
    return this.learnFooterText ? this.learnFooterText.text : ""
  }

  /** Tap-to-learn object card: word, pronunciation, meaning, a cultural fact and the counter. */
  public showObjectCard(word: string, phonetic: string, meaning: string, fact: string, counter: string): void {
    this.ensureBuilt()
    if (this.objWordText) this.objWordText.text = word ?? ""
    if (this.objPhonText) this.objPhonText.text = phonetic ?? ""
    if (this.objMeaningText) this.objMeaningText.text = meaning ?? ""
    if (this.objFactText) this.objFactText.text = fact ?? ""
    if (this.objCountText) this.objCountText.text = counter ?? ""
    this.setSurfaceVisible(OBJECT_CARD, true)
  }

  public hideObjectCard(): void {
    this.ensureBuilt()
    this.setSurfaceVisible(OBJECT_CARD, false)
  }

  public getLearnTitle(): string {
    this.ensureBuilt()
    return this.learnTitleText ? this.learnTitleText.text : ""
  }

  public getLearnPhrases(): string[] {
    this.ensureBuilt()
    return this.learnSlots.map((s, i) => (s.host.enabled ? this.learnTr[i] : null)).filter((x) => x !== null) as string[]
  }

  /** Word chips for one phrase, laid out left to right and wrapped inside the slot's TR area. */
  private buildChips(slot: number, host: SceneObject, p: LearnPhrase | null): void {
    const old = this.chipHosts[slot]
    if (old && !isNull(old)) old.destroy()
    const row = child(host, "LearnChips" + slot)
    this.chipHosts[slot] = row
    if (!p) return
    const words = p.tr.split(" ")
    const fit = learnChipLayout(words, LRN_INNER_W, LEARN_TR_H)
    const em = fit.em
    const h = fit.h
    for (let i = 0; i < words.length; i++) {
      const w = fit.w[i]
      const so = child(row, "LearnWord_" + slot + "_" + i)
      so.getTransform().setLocalPosition(new vec3(fit.x[i], fit.y[i], 0))
      const track = p.track ?? ""
      const index = i
      try {
        makeButton(so, {
          label: "",
          width: w,
          height: h,
          shape: "Capsule",
          style: "Ghost",
          textSize: emCmToTextSize(em),
          onTrigger: () => this._onLearnWord.invoke({track, index})
        })
        // Our own navy label (the Ghost style draws light text, unreadable on the yellow card).
        const label = makeText(so, "LearnWordLabel", {
          text: words[i], emCm: em, color: this.realRide ? RR_YELLOW : NAVY, width: w, height: h,
          hAlign: HorizontalAlignment.Center, vAlign: VerticalAlignment.Center,
          weight: WEIGHT_BOLD, wrap: false, shrinkToFit: true, flex: false
        })
        label.getSceneObject().getTransform().setLocalPosition(new vec3(0, 0, LAYER_Z))
        if (this.realRide) {
          label.outlineSettings.enabled = true
          label.outlineSettings.size = RR_OUTLINE_SIZE
          label.outlineSettings.fill.color = RR_OUTLINE
        }
      } catch (e) {
        print("[TaxiTranslatorWindshieldUI] word chip failed: " + e)
      }
    }
    this.chipFits[slot] = {lines: fit.lines, bottom: fit.bottom}
  }

  /** Colours of the recap's word-chip labels (test hook: readable in Real ride). */
  public getLearnChipColors(): vec4[] {
    const out: vec4[] = []
    for (const row of this.chipHosts) {
      if (!row || isNull(row)) continue
      for (let i = 0; i < row.getChildrenCount(); i++) {
        const lab = findChild(row.getChild(i), "LearnWordLabel")
        const t = lab ? (lab.getComponent("Component.Text") as Text | null) : null
        if (t) out.push(t.textFill.color)
      }
    }
    return out
  }

  /** Rows of word chips used by each phrase slot (test hook: never more than fit the slot). */
  public getLearnChipLayout(slot: number): {lines: number; bottom: number} {
    const r = this.chipFits[slot]
    return r ? {lines: r.lines, bottom: r.bottom} : {lines: 0, bottom: 0}
  }

  /** Pronunciation result after "Read it myself" (left of the driver, never over the phonetic text). */
  public showScore(title: string, detail: string): void {
    this.ensureBuilt()
    if (this.scoreTitleText) this.scoreTitleText.text = title ?? ""
    if (this.scoreDetailText) this.scoreDetailText.text = detail ?? ""
    // Real ride: no practice score card (the "Demo script ... no microphone" label says it);
    // it would be a third card next to the WARNING and fare card.
    if (this.realRide) return
    this.setSurfaceVisible(SCORE_CARD, true)
  }

  public hideScore(): void {
    this.ensureBuilt()
    this.setSurfaceVisible(SCORE_CARD, false)
  }

  /** Small yellow in-ear tip card (upper left), e.g. "Meter off". */
  /** Start screen: what the two modes are (the buttons are the seat controls' mode row). */
  public showModeCard(title: string, body: string): void {
    this.ensureBuilt()
    if (this.modeTitleText) this.modeTitleText.text = title ?? ""
    if (this.modeBodyText) this.modeBodyText.text = body ?? ""
    this.setSurfaceVisible(MODE_CARD, true)
  }

  public hideModeCard(): void {
    this.ensureBuilt()
    this.setSurfaceVisible(MODE_CARD, false)
  }

  /** Real ride: the taximeter readout as a small HUD card (no virtual dashboard meter). */
  public showMeterReadout(value: string, on: boolean): void {
    this.ensureBuilt()
    if (this.meterValueText) {
      if (this.meterValueText.text !== value) this.meterValueText.text = value
      this.setFadeColor(METER_CARD, this.meterValueText, on ? GREEN : NAVY_SOFT) // v20: running meter = OK (green), not alarm red
    }
    if (this.realRide) {
      this.rrRender(METER_CARD, [
        {text: "Taximeter", em: RR_EM.small, color: RR_YELLOW},
        {text: value ?? "", em: RR_EM.big, color: on ? RR_GREEN : RR_WHITE}
      ], 27, "card")
    }
    if (!this.isPanelVisible(METER_CARD)) this.setSurfaceVisible(METER_CARD, true)
  }

  public hideMeterReadout(): void {
    this.ensureBuilt()
    if (this.isPanelVisible(METER_CARD)) this.setSurfaceVisible(METER_CARD, false)
  }

  public getMeterReadout(): string {
    this.ensureBuilt()
    return this.meterValueText ? this.meterValueText.text : ""
  }

  /** Small glasses tip card (upper left): a warning tip, or a reassuring "ok" note (green check). */
  public showTip(title: string, body: string, ok: boolean = false): void {
    this.ensureBuilt()
    if (this.tipIcon) {
      try {
        const tex = ok ? this.tipOkTex : this.tipWarnTex
        if (tex) this.tipIcon.mainPass.baseTex = tex
        this.setFadeColor(TIP_CARD, this.tipIcon, ok ? GREEN : CRIMSON)
      } catch (e) {
        // cosmetic
      }
    }
    if (this.tipTitleText) this.tipTitleText.text = title ?? ""
    if (this.tipBodyText) this.tipBodyText.text = body ?? ""
    if (this.realRide) {
      this.rrRender(TIP_CARD, [
        {text: title ?? "", em: RR_EM.big, color: ok ? RR_GREEN : RR_YELLOW},
        {text: body ?? "", em: RR_EM.body, color: RR_WHITE}
      ], REAL_RIDE_COLUMN.widthCm, ok ? "ok" : "card")
    }
    this.setSurfaceVisible(TIP_CARD, true)
  }

  public hideTip(): void {
    this.ensureBuilt()
    this.setSurfaceVisible(TIP_CARD, false)
  }

  public getTipText(): string {
    this.ensureBuilt()
    return (this.tipTitleText ? this.tipTitleText.text : "") + " " + (this.tipBodyText ? this.tipBodyText.text : "")
  }

  /** Green "Paid" card in the WARNING's slot (the WARNING is hidden). */
  public showPaid(title: string, body: string): void {
    this.ensureBuilt()
    if (this.paidTitleText) this.paidTitleText.text = title ?? ""
    if (this.paidBodyText) this.paidBodyText.text = body ?? ""
    if (this.realRide) {
      this.rrRender(PAID_CARD, [
        {text: title ?? "", em: RR_EM.head, color: RR_GREEN},
        {text: body ?? "", em: RR_EM.body, color: RR_WHITE}
      ], REAL_RIDE_COLUMN.widthCm, "paid")
    }
    this.setSurfaceVisible(WARNING_BANNER, false)
    this.setSurfaceVisible(PAID_CARD, true)
  }

  public hidePaid(): void {
    this.ensureBuilt()
    this.setSurfaceVisible(PAID_CARD, false)
  }


  // ─── Real-ride cards (v19b) ──────────────────────────────────────────────

  /**
   * Render a surface as a top-anchored stack of large text lines (+ an optional frame), hiding
   * its Rehearse content (the x10 stamp stays). Text sizes come from RR_EM (cap-height floor).
   */
  private rrRender(name: string, lines: RRLine[], w: number, frame: "card" | "alarm" | "paid" | "ok" | "none"): void {
    const surf = this.surfaces[name]
    if (!surf) return
    let c = this.rr[name]
    if (!c) {
      // Park the Rehearse content in one hidden holder (later show calls may toggle its parts;
      // they stay hidden). The x10 stamp stays on the card.
      const holder = child(surf, "RehearseContent")
      holder.enabled = false
      const kids: SceneObject[] = []
      for (let i = 0; i < surf.getChildrenCount(); i++) kids.push(surf.getChild(i))
      for (const ch of kids) if (ch !== holder && ch.name !== "StampHost") ch.setParent(holder)
      const host = child(surf, "RRContent")
      let fr: RoundedRectangle | null = null
      if (frame !== "none") {
        const fh = child(host, "RRFrame")
        fr = makeRect(fh, w, 10, {fill: RR_PANE, cornerRadius: 2.4, border: true, borderSize: RR_BORDER_CM, borderColor: RR_YELLOW})
      }
      c = {host, frame: fr, texts: [], sig: ""}
      this.rr[name] = c
    }
    if (c.frame) c.frame.borderColor = frame === "alarm" ? RR_RED : frame === "paid" || frame === "ok" ? RR_GREEN : RR_YELLOW
    const sig = w + "|" + lines.map((l) => l.text + "~" + l.em.toFixed(2) + "~" + l.color.r.toFixed(2) + l.color.g.toFixed(2)).join("|")
    if (sig === c.sig) return
    c.sig = sig
    const innerW = w - 2 * RR_PAD
    let y = -RR_PAD
    const used: {t: Text; em: number}[] = []
    for (let i = 0; i < lines.length; i++) {
      const L = lines[i]
      const h = rrLineCount(L.text, L.em, innerW) * L.em * RR_LINE_H
      let t = c.texts[i]
      if (!t) {
        t = makeText(c.host, "RRLine" + i, {
          text: "", emCm: L.em, color: L.color, width: innerW, height: h,
          hAlign: HorizontalAlignment.Left, weight: WEIGHT_BOLD, wrap: true, shrinkToFit: false, flex: false
        })
        // v20: the karaoke highlight is <color> markup; without rich text it showed as raw tags.
        t.enableRichText = true
        c.texts.push(t)
      }
      t.getSceneObject().enabled = true
      t.text = L.text
      t.size = emCmToTextSize(L.em)
      t.horizontalAlignment = L.center ? HorizontalAlignment.Center : HorizontalAlignment.Left
      t.verticalAlignment = VerticalAlignment.Top
      t.layoutRect = Rect.create(-innerW / 2, innerW / 2, -h / 2, h / 2)
      t.textFill.color = L.color
      t.outlineSettings.enabled = true
      t.outlineSettings.size = RR_OUTLINE_SIZE
      t.outlineSettings.fill.color = RR_OUTLINE
      t.getSceneObject().getTransform().setLocalPosition(new vec3(0, y - h / 2, 2 * LAYER_Z))
      used.push({t, em: L.em})
      y -= h + RR_GAP
    }
    for (let i = lines.length; i < c.texts.length; i++) c.texts[i].getSceneObject().enabled = false
    const H = -y - RR_GAP + RR_PAD
    if (c.frame) {
      c.frame.size = new vec2(w, H)
      c.frame.getSceneObject().getTransform().setLocalPosition(new vec3(0, -H / 2, 0))
    }
    this.rrRect[name] = {cx: 0, cy: -H / 2, w, h: H}
    this.surfaceSize[name] = new vec2(w, H)
    this.rrEm[name] = used
    this.fades[name] = {
      texts: used.map((u) => ({t: u.t, c: u.t.textFill.color, o: RR_OUTLINE})),
      rects: c.frame ? [{r: c.frame, o: 1}] : [],
      imgs: []
    }
    this.rrLayoutColumn()
  }

  /** Stack the visible alert-column cards top-down (upper right). */
  private rrLayoutColumn(): void {
    if (!this.realRide) return
    let top = REAL_RIDE_COLUMN.top
    for (const n of REAL_RIDE_COLUMN.members) {
      const so = this.surfaces[n]
      const base = this.baseXf[n]
      const r = this.rrRect[n]
      if (!so || !base || !r || this.visibleRequested[n] !== true) continue
      base.pos = slotPosition({x: REAL_RIDE_COLUMN.x, y: top, s: 1})
      base.scale = vec3.one()
      if (this.appearing[n] === undefined) {
        so.getTransform().setLocalPosition(base.pos)
        so.getTransform().setLocalScale(base.scale)
      }
      top -= (Math.atan(r.h / REAL_RIDE_HUD_DISTANCE_CM) * 180) / Math.PI + REAL_RIDE_COLUMN.gap
    }
  }

  /** Subtitle / my played phrase: speaker tag, the Turkish original small, the line large. */
  private rrSubtitle(): void {
    const tag: RRLine = {text: (this.subSpeaker || "Driver").toUpperCase(), em: RR_EM.small, color: RR_YELLOW, center: true}
    const lines: RRLine[] = [tag]
    let big = -1
    if (this.subSecond) {
      // My Turkish (karaoke) large, the English meaning small under it.
      big = lines.length
      lines.push({text: this.richWords(this.subBase.split(" "), this.kara ? Math.max(0, this.kara.last) : 0), em: RR_EM.sub, color: RR_WHITE, center: true})
      lines.push({text: this.subSecond, em: RR_EM.small, color: RR_WHITE, center: true})
    } else {
      if (this.subOriginal) lines.push({text: this.subOriginal, em: RR_EM.small, color: RR_WHITE, center: true})
      big = lines.length
      const text = this.kara ? this.richWords(this.kara.words, Math.max(0, this.kara.last)) : this.subBase
      lines.push({text, em: RR_EM.sub, color: RR_WHITE, center: true})
    }
    this.rrRender(SUBTITLE_PANEL, lines, RR_SUB_W, "none")
    const c = this.rr[SUBTITLE_PANEL]
    this.rrKara = c && big >= 0 ? c.texts[big] : null
  }

  private richWords(words: string[], spoken: number): string {
    return words.map((w, i) => (i < spoken ? "<color=" + KARAOKE_HL + ">" + w + "</color>" : w)).join(" ")
  }

  /** Who is speaking the next subtitle ("Driver" / "You") and, for a translation, the original. */
  public setSubtitleSpeaker(speaker: string, original?: string): void {
    this.subSpeaker = speaker ?? ""
    this.subOriginal = original ?? ""
  }

  /** The compact Real-ride fare card lines ("Fair ≈ €29", "Asked €300", "Sample data"). */
  public setFareCompact(fair: string, asked: string, note: string): void {
    this.fareCompact = {fair, asked, note}
  }

  /** Lines of a Real-ride card (test hook; plain text). */
  /** Real-ride texts that would show raw markup (contain "<" without rich text) (test hook). */
  public getRawMarkupTexts(name: string): string[] {
    const c = this.rr[name]
    if (!c) return []
    return c.texts.filter((t) => t.getSceneObject().enabled && t.text.indexOf("<") >= 0 && !t.enableRichText).map((t) => t.text)
  }

  /** How many Real-ride texts currently carry karaoke markup (test hook). */
  public countRichTexts(name: string): number {
    const c = this.rr[name]
    if (!c) return 0
    return c.texts.filter((t) => t.getSceneObject().enabled && t.text.indexOf("<color") >= 0).length
  }

  public getRealRideLines(name: string): string[] {
    const c = this.rr[name]
    if (!c) return []
    return c.texts.filter((t) => t.getSceneObject().enabled).map((t) => stripRich(t.text))
  }

  /** Real-ride texts of a surface and their em (local cm; x the surface's world scale = world). */
  public getRealRideTextEms(name: string): {text: string; em: number}[] {
    const list = this.rrEm[name] ?? []
    return list.filter((u) => u.t.getSceneObject().isEnabledInHierarchy).map((u) => ({text: stripRich(u.t.text), em: u.em}))
  }

  private updateRealRide(): void {
    if (!this.realRide || this.rrRecapAt < 0 || getTime() < this.rrRecapAt) return
    this.rrRecapAt = -1
    // The recap replaces Paid + ride log (at the floor text size they don't fit together).
    this.setSurfaceVisible(PAID_CARD, false)
    this.setSurfaceVisible(RIDE_LOG_CARD, false)
    this.setSurfaceVisible(LEARN_CARD, true)
  }

  // ─── Real ride (v19) ──────────────────────────────────────────────────────

  /** Real ride layout: new authored-frame positions and absolute scales for the named surfaces. */
  public applyRealRideLayout(slots: {[name: string]: {pos: vec3; s: number}}): void {
    this.ensureBuilt()
    for (const name in slots) {
      const so = this.surfaces[name]
      const base = this.baseXf[name]
      if (!so || !base) continue
      base.pos = slots[name].pos
      base.scale = vec3.one().uniformScale(slots[name].s)
      if (this.appearing[name] === undefined) {
        so.getTransform().setLocalPosition(base.pos)
        so.getTransform().setLocalScale(base.scale)
      }
    }
  }

  /** Real ride look for the additive display (see RR_*); Rehearse keeps its look. Once per run. */
  public applyRealRideStyle(): void {
    this.ensureBuilt()
    if (this.realRide) return
    this.realRide = true
    for (const name of SURFACE_NAMES) {
      const f = this.fades[name]
      if (!f) continue
      for (const x of f.texts) {
        x.c = realRideColor(x.c)
        x.o = RR_OUTLINE
        x.t.outlineSettings.enabled = true
        x.t.outlineSettings.size = Math.max(x.t.outlineSettings.size, RR_OUTLINE_SIZE)
        x.t.outlineSettings.fill.color = RR_OUTLINE
        if (this.appearing[name] === undefined) x.t.textFill.color = x.c
      }
      for (const x of f.imgs) {
        x.c = realRideColor(x.c)
        if (this.appearing[name] === undefined) x.i.mainPass.baseColor = x.c
      }
      for (const x of f.rects) {
        const r = x.r
        if (r.gradient) {
          r.gradient = false
          r.backgroundColor = RR_PANE
          r.border = true
          r.borderSize = Math.max(r.borderSize, RR_BORDER_CM)
          r.borderColor = realRideBorder(r.borderColor)
        } else if (r.border) {
          r.borderColor = realRideBorder(r.borderColor)
        }
      }
    }
    if (this.demoTagText) this.setFadeColor(DEMO_TAG, this.demoTagText, RR_YELLOW)
    // The clock keeps its Rehearse build (scaled up); register its text for the size check.
    if (this.clockText) this.rrEm[CLOCK_HUD] = [{t: this.clockText, em: 3}]
  }

  /** The x10 stamp's final box lies inside the WARNING card (test hook, Real ride). */
  public stampInsideWarning(): boolean {
    const card = this.surfaces[WARNING_BANNER]
    const r = this.rrRect[WARNING_BANNER]
    const host = card ? findChild(card, "StampHost") : null
    if (!card || !r || !host || !this.stampText) return false
    const p = host.getTransform().getLocalPosition()
    const lr = this.stampText.layoutRect
    const x0 = p.x + lr.left
    const x1 = p.x + lr.right
    const y0 = p.y + lr.bottom
    const y1 = p.y + lr.top
    return x0 >= r.cx - r.w / 2 && x1 <= r.cx + r.w / 2 && y0 >= r.cy - r.h / 2 && y1 <= r.cy + r.h / 2
  }

  public get isRealRideStyle(): boolean {
    return this.realRide
  }

  /** Real ride: keep the small "Demo script" tag up (idempotent; restart's hideAll clears it). */
  public showDemoTag(): void {
    this.ensureBuilt()
    if (this.isPanelVisible(DEMO_TAG)) return
    if (this.realRide) this.rrRender(DEMO_TAG, [{text: "Demo script", em: RR_EM.small, color: RR_YELLOW, center: true}], 25, "none")
    this.setSurfaceVisible(DEMO_TAG, true)
  }

  public getDemoTagText(): string {
    this.ensureBuilt()
    return this.demoTagText ? this.demoTagText.text : ""
  }

  /** World corners of a surface's authored rectangle (test hook: FOV and overlap checks). */
  public getSurfaceCorners(name: string): vec3[] {
    this.ensureBuilt()
    const so = this.surfaces[name]
    const sz = this.surfaceSize[name]
    if (!so || !sz) return []
    const m = so.getTransform().getWorldTransform()
    const r = this.rrRect[name]
    const cx = r ? r.cx : 0
    const cy = r ? r.cy : 0
    const w = sz.x / 2
    const h = sz.y / 2
    return [new vec3(cx - w, cy - h, 0), new vec3(cx + w, cy - h, 0), new vec3(cx + w, cy + h, 0), new vec3(cx - w, cy + h, 0)].map((p) => m.multiplyPoint(p))
  }

  /** The surface is still flying in (spring scale overshoot; test hook). */
  public isAppearing(name: string): boolean {
    return this.appearing[name] !== undefined
  }

  /** Names of a surface's texts (test hook, same order as getTextColors). */
  public getTextNames(name: string): string[] {
    this.ensureBuilt()
    const f = this.fades[name]
    return f ? f.texts.map((x) => x.t.getSceneObject().name) : []
  }

  /** All colours of a surface's texts right now (test hook: readability). */
  public getTextColors(name: string): vec4[] {
    this.ensureBuilt()
    const f = this.fades[name]
    return f ? f.texts.map((x) => x.c) : []
  }

  public hideAll(): void {
    this.ensureBuilt()
    this.rrRecapAt = -1
    for (const name of SURFACE_NAMES) this.setSurfaceVisible(name, false)
  }

  public isPanelVisible(panelName: string): boolean {
    this.ensureBuilt()
    const so = this.surfaces[panelName]
    return so ? so.enabled : false
  }

  // ─── Visibility ────────────────────────────────────────────────────────────

  private setSurfaceVisible(name: string, visible: boolean): void {
    const so = this.surfaces[name]
    if (!so) return
    this.visibleRequested[name] = visible
    const was = so.enabled
    if (this.realRide && was !== visible) {
      so.enabled = visible
      this.rrLayoutColumn()
    }
    so.enabled = visible
    if (visible && !was) {
      this.startAppear(name)
      if (name === CLOCK_HUD && this.autoClock) this.refreshAutoClock(true)
      this._onPanelShown.invoke(name)
    }
  }

  // ─── Build ─────────────────────────────────────────────────────────────────

  private ensureBuilt(): void {
    if (this.built) return
    this.built = true

    const root = this.getSceneObject()
    const text = this.textRgba(1)
    const textSoft = this.textRgba(0.85)
    const warn = this.warningRgba(1)

    // SubtitlePanel: [subtitles icon (top-left) | SubtitleText]
    {
      const s = this.surface(root, SUBTITLE_PANEL, new vec3(21, -22.25, -147), SUB_W, SUB_H)
      flexOn(s, FlexDirection.Row, SUB_W, SUB_H, {gap: SUB_GAP, justify: FlexJustify.Start, align: FlexAlign.End})
      const icon = this.icon(s, "SubtitleIcon", "subtitles", safeIcon(() => requireAsset("../Icons/subtitles.png") as Texture, "subtitles"), SUB_ICON, text)
      this.subtitleText = makeText(s, "SubtitleText", {
        text: "",
        emCm: this.subMaxEm(),
        color: text,
        width: icon ? SUB_TEXT_W : SUB_W,
        height: SUB_H,
        hAlign: HorizontalAlignment.Left,
        vAlign: VerticalAlignment.Bottom,
        weight: WEIGHT_BOLD,
        wrap: true,
        shrinkToFit: true
      })
    }

    // PhrasePanel: PhraseText / PhraseMeaningText
    {
      const s = this.surface(root, PHRASE_PANEL, new vec3(21, -22.25, -147), PHR_W, PHR_H)
      flexOn(s, FlexDirection.Column, PHR_W, PHR_H, {gap: PHR_GAP, justify: FlexJustify.End, align: FlexAlign.Center})
      this.phraseText = makeText(s, "PhraseText", {
        text: "",
        emCm: PHRASE_MAX_EM,
        color: text,
        width: PHR_W,
        height: PHR_TEXT_H,
        hAlign: HorizontalAlignment.Left,
        vAlign: VerticalAlignment.Bottom,
        weight: WEIGHT_BOLD,
        wrap: true,
        shrinkToFit: true
      })
      this.phraseMeaningText = makeText(s, "PhraseMeaningText", {
        text: "",
        emCm: 1.5,
        color: text,
        width: PHR_W,
        height: PHR_MEANING_H,
        hAlign: HorizontalAlignment.Left,
        vAlign: VerticalAlignment.Top,
        weight: 500,
        wrap: true,
        shrinkToFit: true
      })
    }

    // WarningBanner: outline + [warning icon | (WarningTitleText / WarningBodyText)]
    {
      const s = this.surface(root, WARNING_BANNER, new vec3(22.5, 10.75, -147), WARN_W, WARN_H)
      this.outline(s, "WarningFrame", WARN_W, WARN_H, this.warningRgba(WARNING_BORDER_ALPHA), "alarm")
      flexOn(s, FlexDirection.Row, WARN_W, WARN_H, {
        gap: WARN_GAP,
        padX: WARN_PAD_X,
        padY: WARN_PAD_Y,
        justify: FlexJustify.Start,
        align: FlexAlign.Center
      })
      const icon = this.icon(s, "WarningIcon", "warning", safeIcon(() => requireAsset("../Icons/warning.png") as Texture, "warning"), WARN_ICON, CRIMSON)
      if (icon) liftZ(icon.getSceneObject(), LAYER_Z)
      const colW = icon ? WARN_COL_W : WARN_COL_W + WARN_ICON + WARN_GAP
      const col = this.layoutHost(s, "WarningTextColumn", colW, WARN_COL_H, FlexDirection.Column, 0.4, FlexAlign.Start)
      liftZ(col, LAYER_Z)
      this.warningTitleText = makeText(col, "WarningTitleText", {
        text: "WARNING",
        emCm: 2.6,
        color: CRIMSON,
        width: colW,
        height: 3.3,
        hAlign: HorizontalAlignment.Left,
        weight: WEIGHT_BOLD,
        wrap: false,
        shrinkToFit: true
      })
      this.warningBodyText = makeText(col, "WarningBodyText", {
        text: "",
        emCm: 1.8,
        color: NAVY,
        width: colW,
        height: 4.6,
        hAlign: HorizontalAlignment.Left,
        weight: 500,
        wrap: true,
        shrinkToFit: true
      })
    }

    // ScamExplanationCard: outline + [Body / (euro | Fair) / Asked]
    {
      const s = this.surface(root, EXPLANATION_CARD, new vec3(22.5, -3, -147), EXP_W, EXP_H)
      this.outline(s, "ExplanationFrame", EXP_W, EXP_H, this.textRgba(FRAME_BORDER_ALPHA), "frostedYellow")
      flexOn(s, FlexDirection.Column, EXP_W, EXP_H, {
        gap: EXP_GAP,
        padX: EXP_PAD,
        padY: EXP_PAD,
        justify: FlexJustify.Center,
        align: FlexAlign.Start
      })
      this.explanationBodyText = makeText(s, "ExplanationBodyText", {
        text: "",
        emCm: 1.6,
        color: NAVY,
        weight: 500,
        width: EXP_INNER_W,
        height: EXP_BODY_H,
        hAlign: HorizontalAlignment.Left,
        wrap: true,
        shrinkToFit: true
      })
      liftZ(this.explanationBodyText.getSceneObject(), LAYER_Z)
      const row = this.layoutHost(s, "ExplanationFairRow", EXP_INNER_W, EXP_FAIR_H, FlexDirection.Row, EXP_ROW_GAP, FlexAlign.Center)
      liftZ(row, LAYER_Z)
      const euro = this.icon(row, "ExplanationFairIcon", "euro", safeIcon(() => requireAsset("../Icons/euro.png") as Texture, "euro"), EXP_FAIR_ICON, NAVY)
      this.explanationFairText = makeText(row, "ExplanationFairText", {
        text: "",
        emCm: 2.1,
        color: NAVY,
        width: euro ? EXP_INNER_W - EXP_FAIR_ICON - EXP_ROW_GAP : EXP_INNER_W,
        height: EXP_FAIR_H,
        hAlign: HorizontalAlignment.Left,
        weight: WEIGHT_BOLD,
        wrap: true,
        shrinkToFit: true
      })
      this.explanationAskedText = makeText(s, "ExplanationAskedText", {
        text: "",
        emCm: 2.0,
        color: CRIMSON,
        width: EXP_INNER_W,
        height: EXP_ASKED_H,
        hAlign: HorizontalAlignment.Left,
        weight: WEIGHT_BOLD,
        wrap: true,
        shrinkToFit: true
      })
      liftZ(this.explanationAskedText.getSceneObject(), LAYER_Z)
      this.explanationNoteText = makeText(s, "ExplanationNoteText", {
        text: "", emCm: 1.15, color: NAVY_SOFT, width: EXP_INNER_W, height: EXP_NOTE_H,
        hAlign: HorizontalAlignment.Left, weight: 500, wrap: false, shrinkToFit: true
      })
      liftZ(this.explanationNoteText.getSceneObject(), LAYER_Z)
    }

    // ClockHud: [schedule icon | ClockText]
    {
      const s = this.surface(root, CLOCK_HUD, new vec3(69, 28, -147), CLK_W, CLK_H)
      flexOn(s, FlexDirection.Row, CLK_W, CLK_H, {gap: CLK_GAP, justify: FlexJustify.Center, align: FlexAlign.Center})
      const icon = this.icon(s, "ClockIcon", "schedule", safeIcon(() => requireAsset("../Icons/schedule.png") as Texture, "schedule"), CLK_ICON, textSoft)
      this.clockText = makeText(s, "ClockText", {
        text: "",
        emCm: 3,
        color: text,
        width: icon ? CLK_TEXT_W : CLK_W,
        height: CLK_TEXT_H,
        hAlign: icon ? HorizontalAlignment.Left : HorizontalAlignment.Center,
        weight: WEIGHT_LIGHT,
        wrap: false,
        shrinkToFit: true
      })
    }

    // ArrivalReminderCard: outline + [Title / (euro | Price) / Driver]
    {
      const s = this.surface(root, ARRIVAL_CARD, new vec3(10, 0, -145), ARR_W, ARR_H)
      this.outline(s, "ArrivalFrame", ARR_W, ARR_H, this.textRgba(FRAME_BORDER_ALPHA), "frostedYellow")
      flexOn(s, FlexDirection.Column, ARR_W, ARR_H, {
        gap: ARR_GAP,
        padX: ARR_PAD_X,
        padY: ARR_PAD_Y,
        justify: FlexJustify.Center,
        align: FlexAlign.Start
      })
      this.arrivalTitleText = makeText(s, "ArrivalTitleText", {
        text: "",
        emCm: 2.6,
        color: NAVY,
        width: ARR_INNER_W,
        height: ARR_TITLE_H,
        hAlign: HorizontalAlignment.Left,
        weight: WEIGHT_BOLD,
        wrap: true,
        shrinkToFit: true
      })
      liftZ(this.arrivalTitleText.getSceneObject(), LAYER_Z)
      const row = this.layoutHost(s, "ArrivalPriceRow", ARR_INNER_W, ARR_PRICE_H, FlexDirection.Row, ARR_ROW_GAP, FlexAlign.Center)
      liftZ(row, LAYER_Z)
      const euro = this.icon(row, "ArrivalPriceIcon", "euro", safeIcon(() => requireAsset("../Icons/euro.png") as Texture, "euro"), ARR_PRICE_ICON, GREEN)
      this.arrivalPriceText = makeText(row, "ArrivalPriceText", {
        text: "",
        emCm: 2.4,
        color: GREEN,
        width: euro ? ARR_INNER_W - ARR_PRICE_ICON - ARR_ROW_GAP : ARR_INNER_W,
        height: ARR_PRICE_H,
        hAlign: HorizontalAlignment.Left,
        weight: WEIGHT_BOLD,
        wrap: false,
        shrinkToFit: true
      })
      this.arrivalDriverText = makeText(s, "ArrivalDriverText", {
        text: "",
        emCm: 1.8,
        color: NAVY_SOFT,
        width: ARR_INNER_W,
        height: ARR_DRIVER_H,
        hAlign: HorizontalAlignment.Left,
        wrap: true,
        shrinkToFit: true
      })
      liftZ(this.arrivalDriverText.getSceneObject(), LAYER_Z)
    }

    // QuoteCard: outline + [(voice icon | TR quote) / EN quote / Said at]
    {
      const s = this.surface(root, QUOTE_CARD, new vec3(22.5, -3, -147), QUO_W, QUO_H)
      this.outline(s, "QuoteFrame", QUO_W, QUO_H, this.textRgba(FRAME_BORDER_ALPHA), "frostedYellow")
      flexOn(s, FlexDirection.Column, QUO_W, QUO_H, {
        gap: QUO_GAP,
        padX: QUO_PAD,
        padY: QUO_PAD,
        justify: FlexJustify.Center,
        align: FlexAlign.Start
      })
      const row = this.layoutHost(s, "QuoteTrRow", QUO_INNER_W, QUO_TR_H, FlexDirection.Row, 0.8, FlexAlign.Center)
      liftZ(row, LAYER_Z)
      const voice = this.icon(row, "QuoteIcon", "record_voice_over", safeIcon(() => requireAsset("../Icons/record_voice_over.png") as Texture, "record_voice_over"), QUO_ICON, NAVY)
      this.quoteTrText = makeText(row, "QuoteTrText", {
        text: "",
        emCm: 1.95,
        color: NAVY,
        width: voice ? QUO_INNER_W - QUO_ICON - 0.8 : QUO_INNER_W,
        height: QUO_TR_H,
        hAlign: HorizontalAlignment.Left,
        weight: WEIGHT_BOLD,
        wrap: false,
        shrinkToFit: true
      })
      this.quoteEnText = makeText(s, "QuoteEnText", {
        text: "",
        emCm: 1.75,
        color: NAVY_SOFT,
        width: QUO_INNER_W,
        height: QUO_EN_H,
        hAlign: HorizontalAlignment.Left,
        weight: 500,
        wrap: false,
        shrinkToFit: true
      })
      liftZ(this.quoteEnText.getSceneObject(), LAYER_Z)
      this.quoteRecordedText = makeText(s, "QuoteRecordedText", {
        text: "",
        emCm: 1.5,
        color: CRIMSON,
        width: QUO_INNER_W,
        height: QUO_REC_H,
        hAlign: HorizontalAlignment.Left,
        weight: WEIGHT_BOLD,
        wrap: false,
        shrinkToFit: true
      })
      liftZ(this.quoteRecordedText.getSceneObject(), LAYER_Z)
    }

    // FareCard: outline + [(euro icon | Title) / Route / Fare / Note]
    {
      const s = this.surface(root, FARE_CARD, new vec3(-14, 19, -147), FARE_W, FARE_H)
      this.outline(s, "FareFrame", FARE_W, FARE_H, this.textRgba(FRAME_BORDER_ALPHA), "frostedYellow")
      flexOn(s, FlexDirection.Column, FARE_W, FARE_H, {
        gap: 0.5,
        padX: FARE_PAD,
        padY: FARE_PAD,
        justify: FlexJustify.Center,
        align: FlexAlign.Start
      })
      const row = this.layoutHost(s, "FareTitleRow", FARE_INNER_W, 3.4, FlexDirection.Row, 0.8, FlexAlign.Center)
      liftZ(row, LAYER_Z)
      const euro = this.icon(row, "FareIcon", "euro", safeIcon(() => requireAsset("../Icons/euro.png") as Texture, "euro"), 2.6, NAVY)
      this.fareTitleText = makeText(row, "FareTitleText", {
        text: "",
        emCm: 2.3,
        color: NAVY,
        width: euro ? FARE_INNER_W - 2.6 - 0.8 : FARE_INNER_W,
        height: 3.4,
        hAlign: HorizontalAlignment.Left,
        weight: WEIGHT_BOLD,
        wrap: false,
        shrinkToFit: true
      })
      this.fareRouteText = makeText(s, "FareRouteText", {
        text: "",
        emCm: 1.75,
        color: NAVY,
        width: FARE_INNER_W,
        height: 2.6,
        hAlign: HorizontalAlignment.Left,
        weight: 500,
        wrap: false,
        shrinkToFit: true
      })
      liftZ(this.fareRouteText.getSceneObject(), LAYER_Z)
      this.fareLineText = makeText(s, "FareLineText", {
        text: "",
        emCm: 1.5,
        color: GREEN,
        width: FARE_INNER_W,
        height: 2.6,
        hAlign: HorizontalAlignment.Left,
        weight: WEIGHT_BOLD,
        wrap: false,
        shrinkToFit: true
      })
      liftZ(this.fareLineText.getSceneObject(), LAYER_Z)
      this.fareNoteText = makeText(s, "FareNoteText", {
        text: "",
        emCm: 1.2,
        color: NAVY_SOFT,
        width: FARE_INNER_W,
        height: 2.0,
        hAlign: HorizontalAlignment.Left,
        weight: 500,
        wrap: false,
        shrinkToFit: true
      })
      liftZ(this.fareNoteText.getSceneObject(), LAYER_Z)
    }

    // RideLogCard: outline (green) + [Title / 4 log lines / Saved]
    {
      const s = this.surface(root, RIDE_LOG_CARD, new vec3(22.5, -3, -147), LOG_W, LOG_H)
      this.outline(s, "RideLogFrame", LOG_W, LOG_H, this.textRgba(FRAME_BORDER_ALPHA), "paid")
      flexOn(s, FlexDirection.Column, LOG_W, LOG_H, {
        gap: 0.35,
        padX: LOG_PAD,
        padY: LOG_PAD,
        justify: FlexJustify.Start,
        align: FlexAlign.Start
      })
      this.logTitleText = makeText(s, "RideLogTitleText", {
        text: "", emCm: 2.0, color: GREEN, width: LOG_INNER_W, height: 2.8,
        hAlign: HorizontalAlignment.Left, weight: WEIGHT_BOLD, wrap: false, shrinkToFit: true
      })
      liftZ(this.logTitleText.getSceneObject(), LAYER_Z)
      for (let i = 0; i < LOG_LINES; i++) {
        const t = makeText(s, "RideLogLine" + i, {
          text: "", emCm: 1.3, color: NAVY, width: LOG_INNER_W, height: 2.1,
          hAlign: HorizontalAlignment.Left, weight: 500, wrap: false, shrinkToFit: true
        })
        liftZ(t.getSceneObject(), LAYER_Z)
        this.logLineTexts.push(t)
      }
      this.logSavedText = makeText(s, "RideLogSavedText", {
        text: "", emCm: 1.7, color: GREEN, width: LOG_INNER_W, height: 2.6,
        hAlign: HorizontalAlignment.Left, weight: WEIGHT_BOLD, wrap: false, shrinkToFit: true
      })
      liftZ(this.logSavedText.getSceneObject(), LAYER_Z)
    }

    // LearnCard: outline + [(book icon | Title) / 3 x (TR / pronunciation / meaning)]
    {
      const s = this.surface(root, LEARN_CARD, new vec3(-27, 4, -147), LRN_W, LRN_H)
      this.outline(s, "LearnFrame", LRN_W, LRN_H, this.textRgba(FRAME_BORDER_ALPHA), "frostedYellow")
      flexOn(s, FlexDirection.Column, LRN_W, LRN_H, {
        gap: 0.6,
        padX: LRN_PAD,
        padY: LRN_PAD,
        justify: FlexJustify.Start,
        align: FlexAlign.Start
      })
      const row = this.layoutHost(s, "LearnTitleRow", LRN_INNER_W, 3.4, FlexDirection.Row, 0.8, FlexAlign.Center)
      liftZ(row, LAYER_Z)
      const book = this.icon(row, "LearnIcon", "menu_book", safeIcon(() => requireAsset("../Icons/menu_book.png") as Texture, "menu_book"), 2.8, NAVY)
      this.learnTitleText = makeText(row, "LearnTitleText", {
        text: "", emCm: 2.2, color: NAVY, width: book ? LRN_INNER_W - 2.8 - 0.8 : LRN_INNER_W, height: 3.4,
        hAlign: HorizontalAlignment.Left, weight: WEIGHT_BOLD, wrap: false, shrinkToFit: true
      })
      for (let i = 0; i < LRN_SLOTS; i++) {
        const host = this.layoutHost(s, "LearnPhrase" + i, LRN_INNER_W, 10.2, FlexDirection.Column, 0.15, FlexAlign.Start)
        liftZ(host, LAYER_Z)
        const tr = makeText(host, "LearnTr" + i, {
          text: "", emCm: 1.45, color: NAVY, width: LRN_INNER_W, height: LEARN_TR_H,
          hAlign: HorizontalAlignment.Left, weight: WEIGHT_BOLD, wrap: true, shrinkToFit: true
        })
        const phon = makeText(host, "LearnPhon" + i, {
          text: "", emCm: 1.25, color: CRIMSON, width: LRN_INNER_W, height: 3.6,
          hAlign: HorizontalAlignment.Left, weight: 500, wrap: true, shrinkToFit: true
        })
        const meaning = makeText(host, "LearnMeaning" + i, {
          text: "", emCm: 1.2, color: NAVY_SOFT, width: LRN_INNER_W, height: 2.4,
          hAlign: HorizontalAlignment.Left, weight: 500, wrap: true, shrinkToFit: true
        })
        this.learnSlots.push({host, tr, phon, meaning})
      }
      this.learnFooterText = makeText(s, "LearnFooterText", {
        text: "", emCm: 1.2, color: GREEN, width: LRN_INNER_W, height: 2.0,
        hAlign: HorizontalAlignment.Left, weight: WEIGHT_BOLD, wrap: false, shrinkToFit: true
      })
      liftZ(this.learnFooterText.getSceneObject(), LAYER_Z)
      this.learnHonestText = makeText(s, "LearnHonestText", {
        text: "", emCm: 1.15, color: NAVY_SOFT, width: LRN_INNER_W, height: 3.6,
        hAlign: HorizontalAlignment.Left, weight: 500, wrap: true, shrinkToFit: true
      })
      liftZ(this.learnHonestText.getSceneObject(), LAYER_Z)
    }

    // ObjectCard: outline + [Word / Pronunciation / Meaning / Fact / Counter]  (left of the driver)
    {
      const s = this.surface(root, OBJECT_CARD, new vec3(60, 3, -147), 26, 13)
      this.outline(s, "ObjectFrame", 26, 13, this.textRgba(FRAME_BORDER_ALPHA), "frostedYellow")
      flexOn(s, FlexDirection.Column, 26, 13, {gap: 0.25, padX: 1, padY: 0.8, justify: FlexJustify.Center, align: FlexAlign.Start})
      const mk = (name: string, em: number, color: vec4, h: number, bold: boolean, wrap: boolean) => {
        const t = makeText(s, name, {
          text: "", emCm: em, color, width: 24, height: h,
          hAlign: HorizontalAlignment.Left, weight: bold ? WEIGHT_BOLD : 500, wrap, shrinkToFit: true
        })
        liftZ(t.getSceneObject(), LAYER_Z)
        return t
      }
      this.objWordText = mk("ObjectWordText", 2.3, NAVY, 3.0, true, false)
      this.objPhonText = mk("ObjectPhonText", 1.4, CRIMSON, 1.9, false, false)
      this.objMeaningText = mk("ObjectMeaningText", 1.4, NAVY_SOFT, 1.9, false, false)
      this.objFactText = mk("ObjectFactText", 1.15, NAVY, 2.6, false, true)
      this.objCountText = mk("ObjectCountText", 1.2, GREEN, 1.7, true, false)
    }

    // ScoreCard: outline + [Title / Detail]  (left of the driver, low)
    {
      const s = this.surface(root, SCORE_CARD, new vec3(-36, -6, -147), 26, 7.5)
      this.outline(s, "ScoreFrame", 26, 7.5, this.textRgba(FRAME_BORDER_ALPHA), "frostedYellow")
      flexOn(s, FlexDirection.Column, 26, 7.5, {gap: 0.3, padX: 1, padY: 0.8, justify: FlexJustify.Center, align: FlexAlign.Start})
      this.scoreTitleText = makeText(s, "ScoreTitleText", {
        text: "", emCm: 2.2, color: NAVY, width: 24, height: 3.2,
        hAlign: HorizontalAlignment.Left, weight: WEIGHT_BOLD, wrap: false, shrinkToFit: true
      })
      liftZ(this.scoreTitleText.getSceneObject(), LAYER_Z)
      this.scoreDetailText = makeText(s, "ScoreDetailText", {
        text: "", emCm: 1.4, color: NAVY_SOFT, width: 24, height: 2.2,
        hAlign: HorizontalAlignment.Left, weight: 500, wrap: false, shrinkToFit: true
      })
      liftZ(this.scoreDetailText.getSceneObject(), LAYER_Z)
    }

    // ModeCard: the start screen [Title / Body] in the middle of the windshield.
    {
      const s = this.surface(root, MODE_CARD, new vec3(14, -12, -146), 58, 21)
      this.outline(s, "ModeFrame", 58, 21, this.textRgba(FRAME_BORDER_ALPHA), "frostedYellow")
      flexOn(s, FlexDirection.Column, 58, 21, {gap: 0.8, padX: 1.6, padY: 1.2, justify: FlexJustify.Center, align: FlexAlign.Start})
      this.modeTitleText = makeText(s, "ModeTitleText", {
        text: "", emCm: 3.4, color: NAVY, width: 54.8, height: 4.8,
        hAlign: HorizontalAlignment.Left, weight: WEIGHT_BOLD, wrap: false, shrinkToFit: true
      })
      liftZ(this.modeTitleText.getSceneObject(), LAYER_Z)
      this.modeBodyText = makeText(s, "ModeBodyText", {
        text: "", emCm: 2.2, color: NAVY, width: 54.8, height: 12,
        hAlign: HorizontalAlignment.Left, weight: 500, wrap: true, shrinkToFit: true
      })
      liftZ(this.modeBodyText.getSceneObject(), LAYER_Z)
    }

    // MeterHudCard (Real ride only): [Taximeter / €xx.xx] on the left, under the tip/fare slot.
    {
      const s = this.surface(root, METER_CARD, new vec3(-28, 8, -147), 22, 8)
      this.outline(s, "MeterHudFrame", 22, 8, this.textRgba(FRAME_BORDER_ALPHA), "frostedYellow")
      flexOn(s, FlexDirection.Column, 22, 8, {gap: 0.2, padX: 1, padY: 0.6, justify: FlexJustify.Center, align: FlexAlign.Start})
      this.meterLabelText = makeText(s, "MeterHudLabel", {
        text: "Taximeter", emCm: 1.4, color: NAVY, width: 20, height: 2.2,
        hAlign: HorizontalAlignment.Left, weight: WEIGHT_BOLD, wrap: false, shrinkToFit: true
      })
      liftZ(this.meterLabelText.getSceneObject(), LAYER_Z)
      this.meterValueText = makeText(s, "MeterHudValue", {
        text: "--.--", emCm: 3, color: NAVY_SOFT, width: 20, height: 4,
        hAlign: HorizontalAlignment.Left, weight: WEIGHT_BOLD, wrap: false, shrinkToFit: true
      })
      liftZ(this.meterValueText.getSceneObject(), LAYER_Z)
    }

    // DemoScriptTag (Real ride only): a small persistent "Demo script" label (honest label).
    {
      const s = this.surface(root, DEMO_TAG, new vec3(60, 32, -147), 18, 3.2)
      flexOn(s, FlexDirection.Row, 18, 3.2, {justify: FlexJustify.Center, align: FlexAlign.Center})
      this.demoTagText = makeText(s, "DemoScriptTagText", {
        text: "Demo script", emCm: 1.9, color: NAVY, width: 18, height: 3.2,
        hAlign: HorizontalAlignment.Center, weight: WEIGHT_BOLD, wrap: false, shrinkToFit: true
      })
      liftZ(this.demoTagText.getSceneObject(), LAYER_Z)
    }

    // TipCard: outline + [(warning icon | Title) / Body]  (upper left, same slot as the fare card)
    {
      const s = this.surface(root, TIP_CARD, new vec3(-28, 21, -147), 34, 11)
      this.outline(s, "TipFrame", 34, 11, this.textRgba(FRAME_BORDER_ALPHA), "frostedYellow")
      flexOn(s, FlexDirection.Column, 34, 11, {gap: 0.5, padX: 1, padY: 1, justify: FlexJustify.Center, align: FlexAlign.Start})
      const row = this.layoutHost(s, "TipTitleRow", 32, 3.4, FlexDirection.Row, 0.8, FlexAlign.Center)
      liftZ(row, LAYER_Z)
      this.tipWarnTex = safeIcon(() => requireAsset("../Icons/warning.png") as Texture, "warning")
      this.tipOkTex = safeIcon(() => requireAsset("../Icons/check_circle.png") as Texture, "check_circle")
      const ic = this.icon(row, "TipIcon", "warning", this.tipWarnTex, 2.8, CRIMSON)
      this.tipIcon = ic
      this.tipTitleText = makeText(row, "TipTitleText", {
        text: "", emCm: 2.3, color: NAVY, width: ic ? 32 - 2.8 - 0.8 : 32, height: 3.4,
        hAlign: HorizontalAlignment.Left, weight: WEIGHT_BOLD, wrap: false, shrinkToFit: true
      })
      this.tipBodyText = makeText(s, "TipBodyText", {
        text: "", emCm: 1.6, color: NAVY, width: 32, height: 4.6,
        hAlign: HorizontalAlignment.Left, weight: 500, wrap: true, shrinkToFit: true
      })
      liftZ(this.tipBodyText.getSceneObject(), LAYER_Z)
    }

    // PaidCard: outline + [check icon | (PaidTitleText / PaidBodyText)]
    {
      const s = this.surface(root, PAID_CARD, new vec3(22.5, 10.75, -147), PAID_W, PAID_H)
      this.outline(s, "PaidFrame", PAID_W, PAID_H, this.textRgba(FRAME_BORDER_ALPHA), "paid")
      flexOn(s, FlexDirection.Row, PAID_W, PAID_H, {
        gap: WARN_GAP,
        padX: WARN_PAD_X,
        padY: WARN_PAD_Y,
        justify: FlexJustify.Start,
        align: FlexAlign.Center
      })
      const icon = this.icon(s, "PaidIcon", "check_circle", safeIcon(() => requireAsset("../Icons/check_circle.png") as Texture, "check_circle"), PAID_ICON, GREEN)
      if (icon) liftZ(icon.getSceneObject(), LAYER_Z)
      const colW = icon ? PAID_W - 2 * WARN_PAD_X - PAID_ICON - WARN_GAP : PAID_W - 2 * WARN_PAD_X
      const col = this.layoutHost(s, "PaidTextColumn", colW, WARN_COL_H, FlexDirection.Column, 0.4, FlexAlign.Start)
      liftZ(col, LAYER_Z)
      this.paidTitleText = makeText(col, "PaidTitleText", {
        text: "",
        emCm: 3.2,
        color: GREEN,
        width: colW,
        height: 4.2,
        hAlign: HorizontalAlignment.Left,
        weight: WEIGHT_BOLD,
        wrap: false,
        shrinkToFit: true
      })
      this.paidBodyText = makeText(col, "PaidBodyText", {
        text: "",
        emCm: 1.7,
        color: NAVY,
        width: colW,
        height: 2.6,
        hAlign: HorizontalAlignment.Left,
        weight: 500,
        wrap: false,
        shrinkToFit: true
      })
    }

    if (this.subtitleText) this.subtitleText.enableRichText = true

    // Readable white text on the glass: soft dark outline.
    for (const t of [this.subtitleText, this.phraseText, this.phraseMeaningText, this.clockText]) {
      if (!t) continue
      t.outlineSettings.enabled = true
      t.outlineSettings.size = TEXT_OUTLINE_SIZE
      t.outlineSettings.fill.color = TEXT_OUTLINE
    }

    // Appear-animation bases: authored pose and the built colors/opacities.
    for (const name of SURFACE_NAMES) {
      const so = this.surfaces[name]
      if (!so) continue
      const tr = so.getTransform()
      this.baseXf[name] = {pos: tr.getLocalPosition(), scale: tr.getLocalScale()}
      this.fades[name] = this.collectFade(so)
    }

    // Visibility contract: every surface starts hidden unless a show already ran.
    for (const name of SURFACE_NAMES) {
      const so = this.surfaces[name]
      if (so) so.enabled = this.visibleRequested[name] === true
    }

    // Device clock tick (~1 Hz) while the clock is visible and not caller-driven.
    this.createEvent("UpdateEvent").bind(() => this.onUpdate())

    const fallbacks = this.iconFallbacks.length > 0 ? ` (text-only: ${this.iconFallbacks.join(", ")})` : ""
    print(`[TaxiTranslatorWindshieldUI] built${fallbacks}`)
  }

  /** Adopt (or fallback-create) a surface root and give it its Canvas. */
  private surface(root: SceneObject, name: string, fallbackPos: vec3, w: number, h: number): SceneObject {
    const so = adoptOrCreate(root, name, fallbackPos)
    this.surfaces[name] = so
    this.surfaceSize[name] = new vec2(w, h)
    this.canvases.push(ensureCanvas(so, new vec2(w, h)))
    return so
  }

  /** Transparent-fill outline frame on its own (unmanaged) child, created first. */
  private outline(surface: SceneObject, name: string, w: number, h: number, borderColor: vec4, style?: CardStyle): void {
    const host = findChild(surface, name) ?? child(surface, name)
    const existing = host.getComponent(RoundedRectangle.getTypeName()) as RoundedRectangle | null
    const rr = existing ?? makeRect(host, w, h, {
      fill: new vec4(0, 0, 0, 0),
      cornerRadius: FRAME_CORNER_CM,
      border: true,
      borderSize: FRAME_BORDER_CM,
      borderColor: borderColor
    })
    if (existing) {
      rr.size = new vec2(w, h)
      rr.border = true
      rr.borderSize = FRAME_BORDER_CM
      rr.borderColor = borderColor
      rr.backgroundColor = new vec4(0, 0, 0, 0)
    }
    if (style) styleCard(rr, style)
  }

  /** A child that is both a flex item of `parent` and a FlexLayout for its own children. */
  private layoutHost(
    parent: SceneObject,
    name: string,
    w: number,
    h: number,
    direction: FlexDirection,
    gap: number,
    align: FlexAlign
  ): SceneObject {
    const so = findChild(parent, name) ?? child(parent, name)
    flexItemOn(so, w, h)
    flexOn(so, direction, w, h, {
      gap: gap,
      justify: direction === FlexDirection.Row ? FlexJustify.Start : FlexJustify.Center,
      align: align
    })
    return so
  }

  /** Icon cell from an /icon-selector asset; null (text-only) on a miss. */
  private icon(parent: SceneObject, name: string, iconName: string, tex: Texture | null, sizeCm: number, tint: vec4): Image | null {
    if (!tex) {
      if (this.iconFallbacks.indexOf(iconName) === -1) this.iconFallbacks.push(iconName)
      return null
    }
    const img = makeIcon(parent, name, tex, sizeCm)
    try {
      img.mainPass.baseColor = tint
    } catch (e) {
      // Tint is cosmetic; the icon still renders with its own color.
    }
    return img
  }

  private alignSelfStart(so: SceneObject): void {
    flexItemOn(so, -1, -1, {alignSelf: FlexAlignSelf.Start})
  }

  // ─── Clock ─────────────────────────────────────────────────────────────────

  private onUpdate(): void {
    this.updateAppear()
    this.updateKaraoke()
    this.updateMotion()
    this.updateRealRide()
    if (!this.autoClock) return
    const so = this.surfaces[CLOCK_HUD]
    if (!so || !so.enabled) return
    this.clockAccum += getDeltaTime()
    if (this.clockAccum < 1) return
    this.clockAccum = 0
    this.refreshAutoClock(false)
  }

  /**
   * Changes a text/image colour on a card AND in the card's appear-fade cache (the fade re-applies
   * the cached colours while the card appears, which would otherwise undo the change).
   */
  private setFadeColor(surface: string, comp: Text | Image, color0: vec4): void {
    const color = this.realRide ? realRideColor(color0) : color0
    const f = this.fades[surface]
    if (f) {
      for (const x of f.texts) if (x.t === comp) x.c = color
      for (const x of f.imgs) if (x.i === comp) x.c = color
    }
    const appearing = this.appearing[surface] !== undefined
    if (appearing) return // the fade applies the new colour (with its alpha) this frame
    if ((comp as Text).textFill) (comp as Text).textFill.color = color
    else (comp as Image).mainPass.baseColor = color
  }

  private collectFade(root: SceneObject): FadeSet {
    const set: FadeSet = {texts: [], rects: [], imgs: []}
    const stack: SceneObject[] = [root]
    while (stack.length) {
      const so = stack.pop()!
      const t = so.getComponent("Component.Text") as Text | null
      if (t) set.texts.push({t, c: t.textFill.color, o: t.outlineSettings.enabled ? t.outlineSettings.fill.color : null})
      const r = so.getComponent(RoundedRectangle.getTypeName()) as RoundedRectangle | null
      if (r) set.rects.push({r, o: r.opacity})
      const i = so.getComponent("Component.Image") as Image | null
      if (i) set.imgs.push({i, c: i.mainPass.baseColor})
      for (let k = 0; k < so.getChildrenCount(); k++) stack.push(so.getChild(k))
    }
    return set
  }

  private startAppear(name: string): void {
    if (!this.baseXf[name]) return
    this.appearing[name] = 0
    this.applyAppear(name, 0)
  }

  private applyAppear(name: string, e: number, spring: number = e): void {
    const so = this.surfaces[name]
    const base = this.baseXf[name]
    if (!so || !base) return
    const tr = so.getTransform()
    const s = APPEAR_SCALE_FROM + (1 - APPEAR_SCALE_FROM) * spring
    tr.setLocalScale(base.scale.uniformScale(s))
    tr.setLocalPosition(base.pos.add(new vec3(0, -(1 - e) * APPEAR_RISE_CM * base.scale.y, 0)))
    const f = this.fades[name]
    if (!f) return
    for (const x of f.texts) {
      x.t.textFill.color = new vec4(x.c.r, x.c.g, x.c.b, x.c.a * e)
      if (x.o) x.t.outlineSettings.fill.color = new vec4(x.o.r, x.o.g, x.o.b, x.o.a * e)
    }
    for (const x of f.rects) x.r.opacity = x.o * e
    for (const x of f.imgs) x.i.mainPass.baseColor = new vec4(x.c.r, x.c.g, x.c.b, x.c.a * e)
  }

  private updateAppear(): void {
    const dt = getDeltaTime()
    for (const name in this.appearing) {
      const t = this.appearing[name] + dt
      const k = Math.min(1, t / (APPEAR_SEC * 1.4))
      const e = 1 - Math.pow(1 - k, 3)
      // back-out easing: overshoots ~8% then settles (spring fly-in)
      const c1 = 1.9
      const spring = 1 + (c1 + 1) * Math.pow(k - 1, 3) + c1 * Math.pow(k - 1, 2)
      this.applyAppear(name, e, spring)
      if (k >= 1) delete this.appearing[name]
      else this.appearing[name] = t
    }
    if (this.subRevealT >= 0 && this.subtitleText) {
      this.subRevealT += dt
      const n = this.subWords.length
      const total = Math.min(n * WORD_SEC, REVEAL_MAX_SEC)
      const shown = Math.min(n, 1 + Math.floor((this.subRevealT / total) * n))
      this.subtitleText.text = shown >= n ? this.subFull : this.subWords.slice(0, shown).join(" ")
      if (shown >= n) this.subRevealT = -1
    }
  }

  private refreshAutoClock(force: boolean): void {
    if (!this.clockText) return
    const now = new Date()
    const hh = now.getHours()
    const mm = now.getMinutes()
    const value = `${hh < 10 ? "0" : ""}${hh}:${mm < 10 ? "0" : ""}${mm}`
    if (force || value !== this.lastClockString) {
      this.lastClockString = value
      this.clockText.text = value
    }
    this.clockAccum = 0
  }

  // ─── Typography helpers ────────────────────────────────────────────────────

  /**
   * Largest em (cm) in [minEm, maxEm] whose estimated word-wrapped block fits boxW x boxH
   * in at most maxLines lines; returned as a Text.size. The engine's vertical Shrink
   * remains as a safety net if the estimate is optimistic.
   */
  private fitEm(value: string, maxEm: number, minEm: number, boxW: number, boxH: number, maxLines: number, bold: boolean): number {
    const glyph = bold ? 0.56 : 0.5
    const lineH = 1.25
    const words = value.split(/\s+/).filter((w) => w.length > 0)
    for (let em = maxEm; em >= minEm - 0.0001; em -= 0.1) {
      const perLine = Math.max(1, Math.floor(boxW / (em * glyph)))
      let lines = 0
      let used = -1 // characters on the current line; -1 = no line started
      for (const w of words) {
        const len = w.length
        if (used >= 0 && used + 1 + len <= perLine) {
          used += 1 + len
          continue
        }
        const n = Math.max(1, Math.ceil(len / perLine))
        lines += n
        used = len - (n - 1) * perLine
      }
      if (lines <= maxLines && lines * em * lineH <= boxH) return emCmToTextSize(em)
    }
    return emCmToTextSize(minEm)
  }

  private subMaxEm(): number {
    const max = this.subtitleMaxCm > 0 ? this.subtitleMaxCm : DEFAULT_SUB_MAX
    const min = this.subtitleMinCm > 0 ? this.subtitleMinCm : DEFAULT_SUB_MIN
    return Math.max(max, min)
  }

  private subMinEm(): number {
    const max = this.subtitleMaxCm > 0 ? this.subtitleMaxCm : DEFAULT_SUB_MAX
    const min = this.subtitleMinCm > 0 ? this.subtitleMinCm : DEFAULT_SUB_MIN
    return Math.min(max, min)
  }

  private textRgba(a: number): vec4 {
    const c = this.textColor
    const valid = c && c.x + c.y + c.z > 0.05
    return rgba(valid ? c : DEFAULT_TEXT, a)
  }

  private warningRgba(a: number): vec4 {
    const c = this.warningColor
    const valid = c && c.x + c.y + c.z > 0.05
    return rgba(valid ? c : DEFAULT_WARNING, a)
  }
}
