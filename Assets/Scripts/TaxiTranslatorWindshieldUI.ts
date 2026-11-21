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
  rgba
} from "./UIKitHelpers"

const SUBTITLE_PANEL = "SubtitlePanel"
const PHRASE_PANEL = "PhrasePanel"
const WARNING_BANNER = "WarningBanner"
const EXPLANATION_CARD = "ScamExplanationCard"
const CLOCK_HUD = "ClockHud"
const ARRIVAL_CARD = "ArrivalReminderCard"

const SURFACE_NAMES = [SUBTITLE_PANEL, PHRASE_PANEL, WARNING_BANNER, EXPLANATION_CARD, CLOCK_HUD, ARRIVAL_CARD]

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
const SUB_W = 40
const SUB_H = 20.5
const SUB_ICON = 3
const SUB_GAP = 1
const SUB_TEXT_W = SUB_W - SUB_ICON - SUB_GAP // 42
const SUB_MAX_LINES = 4

// Phrase geometry.
const PHR_W = 40
const PHR_H = 20.5
const PHR_GAP = 0.5
const PHR_MEANING_H = 3.6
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
const EXP_BODY_H = 6.9
const EXP_FAIR_H = 4.5
const EXP_FAIR_ICON = 2.2
const EXP_ROW_GAP = 0.8
const EXP_ASKED_H = 2.6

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

const FRAME_BORDER_CM = 0.25
const FRAME_CORNER_CM = 1.5
const FRAME_BORDER_ALPHA = 0.55
const WARNING_BORDER_ALPHA = 0.9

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
  private clockText: Text | null = null
  private arrivalTitleText: Text | null = null
  private arrivalPriceText: Text | null = null
  private arrivalDriverText: Text | null = null

  private clockAccum = 0
  private lastClockString = ""

  onAwake(): void {
    this.ensureBuilt()
  }

  // ─── Public API (exact) ────────────────────────────────────────────────────

  public showSubtitle(text: string): void {
    this.ensureBuilt()
    const value = text ?? ""
    if (this.subtitleText) {
      this.subtitleText.size = this.fitEm(value, this.subMaxEm(), this.subMinEm(), SUB_TEXT_W, SUB_H, SUB_MAX_LINES, true)
      this.subtitleText.text = value
    }
    this.setSurfaceVisible(PHRASE_PANEL, false)
    this.setSurfaceVisible(SUBTITLE_PANEL, true)
  }

  public hideSubtitle(): void {
    this.ensureBuilt()
    this.setSurfaceVisible(SUBTITLE_PANEL, false)
  }

  public getSubtitleText(): string {
    this.ensureBuilt()
    return this.subtitleText ? this.subtitleText.text : ""
  }

  public showPhrase(phonetic: string, meaning: string): void {
    this.ensureBuilt()
    const p = phonetic ?? ""
    if (this.phraseText) {
      this.phraseText.size = this.fitEm(p, PHRASE_MAX_EM, PHRASE_MIN_EM, PHR_W, PHR_TEXT_H, PHR_MAX_LINES, true)
      this.phraseText.text = p
    }
    if (this.phraseMeaningText) this.phraseMeaningText.text = meaning ?? ""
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
    this.setSurfaceVisible(WARNING_BANNER, true)
  }

  public hideWarning(): void {
    this.ensureBuilt()
    this.setSurfaceVisible(WARNING_BANNER, false)
  }

  public showExplanation(body: string, fairLine: string, askedLine: string): void {
    this.ensureBuilt()
    if (this.explanationBodyText) this.explanationBodyText.text = body ?? ""
    if (this.explanationFairText) this.explanationFairText.text = fairLine ?? ""
    if (this.explanationAskedText) this.explanationAskedText.text = askedLine ?? ""
    this.setSurfaceVisible(EXPLANATION_CARD, true)
  }

  public hideExplanation(): void {
    this.ensureBuilt()
    this.setSurfaceVisible(EXPLANATION_CARD, false)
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
    this.setSurfaceVisible(ARRIVAL_CARD, true)
  }

  public hideArrivalReminder(): void {
    this.ensureBuilt()
    this.setSurfaceVisible(ARRIVAL_CARD, false)
  }

  public hideAll(): void {
    this.ensureBuilt()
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
    so.enabled = visible
    if (visible && !was) {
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
      this.outline(s, "WarningFrame", WARN_W, WARN_H, this.warningRgba(WARNING_BORDER_ALPHA))
      flexOn(s, FlexDirection.Row, WARN_W, WARN_H, {
        gap: WARN_GAP,
        padX: WARN_PAD_X,
        padY: WARN_PAD_Y,
        justify: FlexJustify.Start,
        align: FlexAlign.Center
      })
      const icon = this.icon(s, "WarningIcon", "warning", safeIcon(() => requireAsset("../Icons/warning.png") as Texture, "warning"), WARN_ICON, warn)
      if (icon) liftZ(icon.getSceneObject(), LAYER_Z)
      const colW = icon ? WARN_COL_W : WARN_COL_W + WARN_ICON + WARN_GAP
      const col = this.layoutHost(s, "WarningTextColumn", colW, WARN_COL_H, FlexDirection.Column, 0.4, FlexAlign.Start)
      liftZ(col, LAYER_Z)
      this.warningTitleText = makeText(col, "WarningTitleText", {
        text: "WARNING",
        emCm: 2.6,
        color: warn,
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
        color: text,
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
      this.outline(s, "ExplanationFrame", EXP_W, EXP_H, this.textRgba(FRAME_BORDER_ALPHA))
      flexOn(s, FlexDirection.Column, EXP_W, EXP_H, {
        gap: EXP_GAP,
        padX: EXP_PAD,
        padY: EXP_PAD,
        justify: FlexJustify.Center,
        align: FlexAlign.Start
      })
      this.explanationBodyText = makeText(s, "ExplanationBodyText", {
        text: "",
        emCm: 1.8,
        color: text,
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
      const euro = this.icon(row, "ExplanationFairIcon", "euro", safeIcon(() => requireAsset("../Icons/euro.png") as Texture, "euro"), EXP_FAIR_ICON, text)
      this.explanationFairText = makeText(row, "ExplanationFairText", {
        text: "",
        emCm: 1.85,
        color: text,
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
        color: warn,
        width: EXP_INNER_W,
        height: EXP_ASKED_H,
        hAlign: HorizontalAlignment.Left,
        weight: WEIGHT_BOLD,
        wrap: true,
        shrinkToFit: true
      })
      liftZ(this.explanationAskedText.getSceneObject(), LAYER_Z)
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
      this.outline(s, "ArrivalFrame", ARR_W, ARR_H, this.textRgba(FRAME_BORDER_ALPHA))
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
        color: text,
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
      const euro = this.icon(row, "ArrivalPriceIcon", "euro", safeIcon(() => requireAsset("../Icons/euro.png") as Texture, "euro"), ARR_PRICE_ICON, text)
      this.arrivalPriceText = makeText(row, "ArrivalPriceText", {
        text: "",
        emCm: 2.4,
        color: text,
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
        color: textSoft,
        width: ARR_INNER_W,
        height: ARR_DRIVER_H,
        hAlign: HorizontalAlignment.Left,
        wrap: true,
        shrinkToFit: true
      })
      liftZ(this.arrivalDriverText.getSceneObject(), LAYER_Z)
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
    this.canvases.push(ensureCanvas(so, new vec2(w, h)))
    return so
  }

  /** Transparent-fill outline frame on its own (unmanaged) child, created first. */
  private outline(surface: SceneObject, name: string, w: number, h: number, borderColor: vec4): void {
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
    if (!this.autoClock) return
    const so = this.surfaces[CLOCK_HUD]
    if (!so || !so.enabled) return
    this.clockAccum += getDeltaTime()
    if (this.clockAccum < 1) return
    this.clockAccum = 0
    this.refreshAutoClock(false)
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
