// TaxiTranslatorSeatControlsUI.ts — passive seat-control view for the rear-seat passenger.
//
// Three mutually exclusive button groups share one slot (~68 cm, low-left of the eye):
//   SpeakButton       (14x7)  — the surface IS the button            -> onSpeak
//   ReplyChoiceRow    (30x7)  — ReadItMyselfButton | PlayItAloudButton -> onReadItMyself / onPlayItAloud
//   WrongTurnActions  (30x7)  — ItsFineButton | WrongTurnSpeakButton   -> onItsFine / onWrongTurnSpeak
//
// Passive view: renders the group it is told to show and reports button intent. It holds no
// conversation/ride state; the only state is which surface is visible (view state).
//
// UIKit 4.0.0 / IK 4.0.0 via the project-local ./UIKitHelpers (plugin snapshot gate failed).
// Theme System3 arrives from the scene ThemeManager; this module never calls setTheme.
//
// Depth: each surface root gets a Canvas. The buttons are the only visual layer on every
// surface (no backing plate, additive display), so there is no second coplanar layer to lift;
// each Button's internal visual/content stacking is owned by UIKit.

import Event, {PublicApi} from "InteractionKit.lspkg/Utils/Event"
import {TextSizing} from "UIKit.lspkg/Scripts/Components/Content/ElementContent"
import {
  adoptOrCreate,
  ensureCanvas,
  faceWorldPoint,
  flexOn,
  flexItemOn,
  safeIcon,
  makeButton,
  FlexAlign,
  FlexDirection,
  FlexJustify,
  FlexLayout,
  CanvasController,
  ElementContent,
  Button
} from "./UIKitHelpers"

type SeatGroup = "speak" | "choices" | "wrongTurn"

const SURFACE_FALLBACK_POS = new vec3(-16, -22, -62)
const BUTTON_W = 14
const BUTTON_H = 7
const ROW_W = 30
const ROW_H = 7
const ROW_GAP = 2

@component
export class TaxiTranslatorSeatControlsUI extends BaseScriptComponent {
  @input
  @hint("Rotate each surface root so its face points at the rear-seat eye (world origin).")
  faceEye: boolean = true

  @input
  @hint("Button label font size (UIKit ElementContent.textSize, not cm).")
  labelTextSize: number = 44

  @input
  @hint("Leading icon size in cm.")
  iconSizeCm: number = 2.4

  @input
  @hint("Ignore repeated triggers of the same button within this many seconds.")
  retriggerGuardSec: number = 0.3

  @input
  @hint("Ignore every trigger for this many seconds after a group appears (stops one pinch's release from pressing the button that replaced the one it pressed).")
  @widget(new SliderWidget(0, 2, 0.05))
  showGuardSec: number = 0.6

  // ─── Events (intent only) ──────────────────────────────────────────────
  private _onSpeak = new Event<void>()
  public readonly onSpeak: PublicApi<void> = this._onSpeak.publicApi()

  private _onReadItMyself = new Event<void>()
  public readonly onReadItMyself: PublicApi<void> = this._onReadItMyself.publicApi()

  private _onPlayItAloud = new Event<void>()
  public readonly onPlayItAloud: PublicApi<void> = this._onPlayItAloud.publicApi()

  private _onItsFine = new Event<void>()
  public readonly onItsFine: PublicApi<void> = this._onItsFine.publicApi()

  private _onWrongTurnSpeak = new Event<void>()
  public readonly onWrongTurnSpeak: PublicApi<void> = this._onWrongTurnSpeak.publicApi()

  // ─── View state ────────────────────────────────────────────────────────
  private built = false
  private visibleGroup: SeatGroup | "none" = "none"
  private surfaces: {[k in SeatGroup]?: SceneObject} = {}
  private canvases: CanvasController[] = []
  private buttons: Button[] = []
  private contents: ElementContent[] = []
  private lastTrigger: {[name: string]: number} = {}
  private groupShownAt: number = -1000

  onAwake(): void {
    this.ensureBuilt()
  }

  // ─── Public API ────────────────────────────────────────────────────────

  public showSpeak(): void {
    this.ensureBuilt()
    this.setVisible("speak")
  }

  public showReplyChoices(): void {
    this.ensureBuilt()
    this.setVisible("choices")
  }

  public showWrongTurnActions(): void {
    this.ensureBuilt()
    this.setVisible("wrongTurn")
  }

  public hideAll(): void {
    this.ensureBuilt()
    this.setVisible("none")
  }

  /** 'speak' | 'choices' | 'wrongTurn' | 'none' */
  public getVisibleGroup(): string {
    this.ensureBuilt()
    return this.visibleGroup
  }

  // ─── Build ─────────────────────────────────────────────────────────────

  private ensureBuilt(): void {
    if (this.built) return
    this.built = true
    const root = this.getSceneObject()

    const micIcon = safeIcon(() => requireAsset("../Icons/record_voice_over.png") as Texture, "record_voice_over")
    const bookIcon = safeIcon(() => requireAsset("../Icons/menu_book.png") as Texture, "menu_book")
    const volumeIcon = safeIcon(() => requireAsset("../Icons/volume_up.png") as Texture, "volume_up")
    const checkIcon = safeIcon(() => requireAsset("../Icons/check_circle.png") as Texture, "check_circle")

    // SpeakButton: the surface itself is the button.
    const speak = adoptOrCreate(root, "SpeakButton", SURFACE_FALLBACK_POS)
    this.surfaces.speak = speak
    this.addCanvas(speak, new vec2(BUTTON_W, BUTTON_H))
    this.buildButton(speak, "Speak", micIcon, "speak", "SpeakButton", () => this._onSpeak.invoke())

    // ReplyChoiceRow: Row flex with two button cells.
    const choices = adoptOrCreate(root, "ReplyChoiceRow", SURFACE_FALLBACK_POS)
    this.surfaces.choices = choices
    this.addCanvas(choices, new vec2(ROW_W, ROW_H))
    this.buildRow(choices, [
      {name: "ReadItMyselfButton", label: "Read it myself", icon: bookIcon, fire: () => this._onReadItMyself.invoke()},
      {name: "PlayItAloudButton", label: "Play it aloud", icon: volumeIcon, fire: () => this._onPlayItAloud.invoke()}
    ], "choices")

    // WrongTurnActions: Row flex with two button cells.
    const wrongTurn = adoptOrCreate(root, "WrongTurnActions", SURFACE_FALLBACK_POS)
    this.surfaces.wrongTurn = wrongTurn
    this.addCanvas(wrongTurn, new vec2(ROW_W, ROW_H))
    this.buildRow(wrongTurn, [
      {name: "ItsFineButton", label: "It's fine", icon: checkIcon, fire: () => this._onItsFine.invoke()},
      {name: "WrongTurnSpeakButton", label: "Speak", icon: micIcon, fire: () => this._onWrongTurnSpeak.invoke()}
    ], "wrongTurn")

    if (this.faceEye) {
      const eye = new vec3(0, 0, 0)
      faceWorldPoint(speak, eye)
      faceWorldPoint(choices, eye)
      faceWorldPoint(wrongTurn, eye)
    }

    // All start hidden unless a show* call is already in effect.
    this.applyVisibility()
    print(`[TaxiTranslatorSeatControlsUI] built (buttons=${this.buttons.length}, visible=${this.visibleGroup})`)
  }

  private addCanvas(surface: SceneObject, size: vec2): void {
    const ctl = ensureCanvas(surface, size)
    if (ctl) this.canvases.push(ctl)
  }

  private buildRow(
    row: SceneObject,
    cells: {name: string; label: string; icon: Texture | null; fire: () => void}[],
    group: SeatGroup
  ): void {
    const flex: FlexLayout = flexOn(row, FlexDirection.Row, ROW_W, ROW_H, {
      gap: ROW_GAP,
      justify: FlexJustify.Center,
      align: FlexAlign.Center
    })
    for (const cell of cells) {
      const host = adoptOrCreate(row, cell.name, undefined)
      if (this.buildButton(host, cell.label, cell.icon, group, cell.name, cell.fire)) {
        // The Button host is the flex cell (registers with the row's FlexLayout).
        flexItemOn(host, BUTTON_W, BUTTON_H)
      }
    }
    try {
      flex.refreshChildren()
    } catch (e) {
      print(`[TaxiTranslatorSeatControlsUI] refreshChildren failed on '${row.name}': ${e}`)
    }
  }

  private buildButton(
    host: SceneObject,
    label: string,
    icon: Texture | null,
    group: SeatGroup,
    key: string,
    fire: () => void
  ): boolean {
    try {
      const textSize = this.labelTextSize > 0 ? this.labelTextSize : 44
      const iconSize = this.iconSizeCm > 0 ? this.iconSizeCm : 2.4
      const {button, content} = makeButton(host, {
        label,
        icon,
        width: BUTTON_W,
        height: BUTTON_H,
        shape: "Capsule",
        style: "Primary",
        textSize,
        iconSizeCm: iconSize,
        onTrigger: () => this.handleTrigger(group, key, fire)
      })
      // Fit: label keeps its natural width so icon+label center as one group in the capsule.
      content.textSizing = TextSizing.Fit
      this.buttons.push(button)
      this.contents.push(content)
      return true
    } catch (e) {
      print(`[TaxiTranslatorSeatControlsUI] button '${key}' failed to build: ${e}`)
      return false
    }
  }

  private handleTrigger(group: SeatGroup, key: string, fire: () => void): void {
    // Stale-trigger guard: only the visible group may report intent.
    if (this.visibleGroup !== group) return
    const now = getTime()
    const showGuard = this.showGuardSec > 0 ? this.showGuardSec : 0
    if (now - this.groupShownAt < showGuard) {
      print(`[TaxiTranslatorSeatControlsUI] ignored '${key}' ${(now - this.groupShownAt).toFixed(2)} s after '${group}' appeared`)
      return
    }
    const guard = this.retriggerGuardSec > 0 ? this.retriggerGuardSec : 0
    const last = this.lastTrigger[key]
    if (last !== undefined && now - last < guard) return
    this.lastTrigger[key] = now
    fire()
  }

  // ─── Visibility ────────────────────────────────────────────────────────

  private setVisible(group: SeatGroup | "none"): void {
    if (group !== "none" && group !== this.visibleGroup) this.groupShownAt = getTime()
    this.visibleGroup = group
    this.applyVisibility()
  }

  private applyVisibility(): void {
    const groups: SeatGroup[] = ["speak", "choices", "wrongTurn"]
    for (const g of groups) {
      const so = this.surfaces[g]
      if (so) so.enabled = this.visibleGroup === g
    }
  }
}
