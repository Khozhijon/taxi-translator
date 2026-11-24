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
  addGlassLayers,
  applyUiFont,
  FlexAlign,
  FlexDirection,
  FlexJustify,
  FlexLayout,
  CanvasController,
  ElementContent,
  Button
} from "./UIKitHelpers"
import {TaxiTranslatorPokeHand} from "./TaxiTranslatorPokeHand"
import {makeRect, rgba} from "./UIKitHelpers"
import {RoundedRectBlendMode} from "UIKit.lspkg/Scripts/Visuals/RoundedRectangle/RoundedRectangleTypes"
import {RoundedRectangle} from "UIKit.lspkg/Scripts/Visuals/RoundedRectangle/RoundedRectangle"

/** Real ride (v19b): no seat backs, so the buttons float as one small panel in ONE fixed spot
 *  for the whole ride: every group (Speak, or a pair of choices) is right-aligned to the same
 *  edge at the same height, low right of the gaze, inside the SPECS view (~27 deg wide) and off
 *  the bottom edge. Snap: targets >= 2 deg, >= 1 deg apart (here ~8.7 x 5.1 deg, 1.5 deg gap).
 *  Positions are in the HUD frame (this root at the eye, level, looking -Z). */
export const REAL_RIDE_PANEL_DIST_CM = 55
export const REAL_RIDE_PANEL_RIGHT_DEG = 12.8
export const REAL_RIDE_PANEL_Y_DEG = -12.5
export const REAL_RIDE_PANEL_SCALE = 0.7
/** Real ride: short labels, large enough for the 0.7 deg text floor at the panel distance
 *  (cap 0.75 deg at 55 cm = 0.72 cm = em 1.03 cm world = 1.47 cm local at scale 0.7). */
export const REAL_RIDE_LABELS: {[key: string]: string} = {
  SpeakButton: "Speak",
  ReadItMyselfButton: "Read",
  PlayItAloudButton: "Play",
  ItsFineButton: "It's fine",
  WrongTurnSpeakButton: "Speak",
}
export const REAL_RIDE_LABEL_TEXT_SIZE = 66
/** Text.size units per cm of em (UIKitHelpers.TEXT_SIZE_PER_EM_CM). */
const SIZE_PER_EM_CM = 43.886

type SeatGroup = "speak" | "choices" | "wrongTurn" | "mode"

const SURFACE_FALLBACK_POS = new vec3(-2, -22, -55)
const BUTTON_W = 12 // 12 + 2 + 12 = 26 cm rows fit the ~32 deg wide SPECS view at 55 cm
const BUTTON_H = 7
const ROW_W = 26
const ROW_H = 7
const ROW_GAP = 2

@component
export class TaxiTranslatorSeatControlsUI extends BaseScriptComponent {
  @input
  @hint("Rotate each surface root so its face points at the seated eye (this object's own position).")
  faceEye: boolean = true

  @input
  @hint("Button label font size (UIKit ElementContent.textSize, not cm).")
  labelTextSize: number = 44

  @input
  @hint("Leading icon size in cm.")
  iconSizeCm: number = 2.4

  @input
  @allowUndefined
  @hint("Optional: the passenger's cartoon hand that reaches in and presses each button.")
  pokeHand: TaxiTranslatorPokeHand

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

  private _onRehearse = new Event<void>()
  public readonly onRehearse: PublicApi<void> = this._onRehearse.publicApi()

  private _onRealRide = new Event<void>()
  public readonly onRealRide: PublicApi<void> = this._onRealRide.publicApi()

  /** Real ride: buttons press directly (no cartoon hand) and sit as a small backed panel. */
  private realRide = false
  private backingRects: {[g: string]: RoundedRectangle} = {}
  private baseXf: {[k: string]: {p: vec3; s: vec3}} = {}
  private backings: {[k: string]: SceneObject} = {}

  // ─── View state ────────────────────────────────────────────────────────
  private built = false
  private visibleGroup: SeatGroup | "none" = "none"
  private surfaces: {[k in SeatGroup]?: SceneObject} = {}
  private canvases: CanvasController[] = []
  private buttons: Button[] = []
  private contents: ElementContent[] = []
  private lastTrigger: {[name: string]: number} = {}
  private groupShownAt: number = -1000

  // Mouse-click fallback (Lens Studio Interactive Preview only): SIK's MouseInteractor
  // starts a press on the button hovered in the previous frame, so a click can begin on
  // the neighbouring button and be cancelled. If a touch ends over a visible button and
  // no button fired during that touch, fire the button under the touch point.
  private clickTargets: {[name: string]: {group: SeatGroup; fire: () => void}} = {}
  private buttonHosts: {[name: string]: SceneObject} = {}
  private contentByKey: {[key: string]: ElementContent} = {}
  private firedThisTouch = false
  private pendingClick: vec2 | null = null
  private pendingFrames = 0
  private camera: Camera | null = null

  onAwake(): void {
    this.ensureBuilt()
    this.createEvent("TouchStartEvent").bind(() => {
      this.firedThisTouch = false
    })
    this.createEvent("TouchEndEvent").bind((e: TouchEndEvent) => {
      this.pendingClick = e.getTouchPosition()
      this.pendingFrames = 2 // let SIK finish its own trigger first
    })
    this.createEvent("UpdateEvent").bind(() => this.checkPendingClick())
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

  /** Start screen: "Rehearse" | "Real ride". */
  public showModeChoice(): void {
    this.ensureBuilt()
    this.setVisible("mode")
  }

  /** Real ride layout: direct presses, a small dark-glass backed panel, low and a bit right. */
  public setRealRide(real: boolean): void {
    this.ensureBuilt()
    this.realRide = real
    // Real ride: the root (under the follow HUD) is the level eye frame.
    if (real) this.getSceneObject().getTransform().setLocalRotation(quat.quatIdentity())
    // Real ride: short, larger labels (text floor); Rehearse keeps "Read it myself" etc.
    if (real) {
      for (const key in REAL_RIDE_LABELS) {
        const c = this.contentByKey[key]
        if (!c) continue
        try {
          c.text = REAL_RIDE_LABELS[key]
          c.textSize = REAL_RIDE_LABEL_TEXT_SIZE
        } catch (e) {
          print(`[TaxiTranslatorSeatControlsUI] label '${key}' not updated: ${e}`)
        }
      }
    }
    const eye = this.getSceneObject().getTransform().getWorldPosition()
    for (const g of ["speak", "choices", "wrongTurn", "mode"] as SeatGroup[]) {
      const so = this.surfaces[g]
      const base = this.baseXf[g]
      if (!so || !base) continue
      const t = so.getTransform()
      t.setLocalPosition(real ? this.realRidePanelPos(g) : base.p)
      t.setLocalScale(real ? vec3.one().uniformScale(REAL_RIDE_PANEL_SCALE) : base.s)
      if (this.faceEye) faceWorldPoint(so, eye)
      const back = this.backings[g]
      if (back) {
        const bt = back.getTransform()
        const away = t.getWorldPosition().sub(eye).normalize()
        bt.setWorldPosition(t.getWorldPosition().add(away.uniformScale(0.6)))
        bt.setWorldRotation(t.getWorldRotation())
        bt.setWorldScale(t.getWorldScale())
        // Shown only together with its own group.
        back.enabled = real && this.visibleGroup === g
      }
    }
  }

  /** Real ride: the group's centre so that its right edge sits on the panel's fixed edge. */
  private realRidePanelPos(g: SeatGroup): vec3 {
    const d = REAL_RIDE_PANEL_DIST_CM
    const w = (g === "speak" ? BUTTON_W : ROW_W) * REAL_RIDE_PANEL_SCALE
    const right = d * Math.tan((REAL_RIDE_PANEL_RIGHT_DEG * Math.PI) / 180)
    return new vec3(right - w / 2, d * Math.tan((REAL_RIDE_PANEL_Y_DEG * Math.PI) / 180), -d)
  }

  /** The panel's fixed right edge / height in the HUD frame (test hook). */
  public get realRidePanelAnchor(): vec3 {
    const d = REAL_RIDE_PANEL_DIST_CM
    return new vec3(d * Math.tan((REAL_RIDE_PANEL_RIGHT_DEG * Math.PI) / 180), d * Math.tan((REAL_RIDE_PANEL_Y_DEG * Math.PI) / 180), -d)
  }

  /** (v19, unused since v19b) a two-button row as a column. */
  private stackAsColumn(row: SceneObject, g: SeatGroup): void {
    const colH = 2 * BUTTON_H + ROW_GAP
    try {
      const flex = row.getComponent(FlexLayout.getTypeName()) as FlexLayout | null
      if (flex) {
        flex.direction = FlexDirection.Column
        flex.width = BUTTON_W
        flex.height = colH
        flex.rowGap = ROW_GAP
        flex.columnGap = 0
        flex.refreshChildren()
      }
    } catch (e) {
      print(`[TaxiTranslatorSeatControlsUI] column layout failed on '${row.name}': ${e}`)
    }
    const rr = this.backingRects[g]
    if (rr) rr.size = new vec2(BUTTON_W + 3, colH + 3)
  }

  /** Label text and em (local cm) of a button (test hook). */
  public getButtonLabel(key: string): {text: string; em: number} | null {
    const c = this.contentByKey[key]
    if (!c) return null
    const t = c.textComponent
    return {text: c.text, em: (t ? t.size : 0) / SIZE_PER_EM_CM}
  }

  public get isRealRide(): boolean {
    return this.realRide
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

    // Mode row (start screen): Rehearse | Real ride, in the same slot.
    const mode = adoptOrCreate(root, "ModeChoiceRow", SURFACE_FALLBACK_POS)
    this.surfaces.mode = mode
    this.addCanvas(mode, new vec2(ROW_W, ROW_H))
    this.buildRow(mode, [
      {name: "RehearseButton", label: "Rehearse", icon: bookIcon, fire: () => this._onRehearse.invoke()},
      {name: "RealRideButton", label: "Real ride", icon: safeIcon(() => requireAsset("../Icons/subtitles.png") as Texture, "subtitles"), fire: () => this._onRealRide.invoke()}
    ], "mode")

    if (this.faceEye) {
      // The SeatControls root sits at the seated eye (same point as CameraRig.seatEye).
      const eye = root.getTransform().getWorldPosition()
      faceWorldPoint(speak, eye)
      faceWorldPoint(choices, eye)
      faceWorldPoint(wrongTurn, eye)
      faceWorldPoint(mode, eye)
    }
    // Base layout (Rehearsal) and a dark-glass backing per surface for Real ride (off by default).
    for (const g of ["speak", "choices", "wrongTurn", "mode"] as SeatGroup[]) {
      const so = this.surfaces[g]
      if (!so) continue
      const t = so.getTransform()
      this.baseXf[g] = {p: t.getLocalPosition(), s: t.getLocalScale()}
      const w = g === "speak" ? BUTTON_W : ROW_W
      // A sibling (not a child: the surface's Canvas sorts children by order, so a late child
      // would draw over the buttons), placed just behind the surface in setRealRide.
      const back = global.scene.createSceneObject("RealRideBacking_" + g)
      back.setParent(root)
      const rr = makeRect(back, w + 3, ROW_H + 3, {fill: rgba(new vec3(0.05, 0.08, 0.15), 0.55), cornerRadius: 4.5, border: true, borderSize: 0.3, borderColor: new vec4(1, 1, 1, 0.3)})
      rr.blendMode = RoundedRectBlendMode.Normal
      rr.initialize()
      rr.blendMode = RoundedRectBlendMode.Normal
      back.enabled = false
      this.backings[g] = back
      this.backingRects[g] = rr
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
      // Liquid-glass pill: translucent body + bright rim + top sheen under a Ghost
      // (outline-only, alpha-blended) UIKit Button, which keeps its hover/press feedback.
      addGlassLayers(host, BUTTON_W, BUTTON_H)
      const {button, content} = makeButton(host, {
        label,
        icon,
        width: BUTTON_W,
        height: BUTTON_H,
        shape: "Capsule",
        style: "Ghost",
        textSize,
        iconSizeCm: iconSize,
        onTrigger: () => this.handleTrigger(group, key, fire)
      })
      this.clickTargets[key] = {group, fire}
      this.buttonHosts[key] = host
      // Fit: label keeps its natural width so icon+label center as one group in the capsule.
      content.textSizing = TextSizing.Fit
      applyUiFont(content.textComponent)
      this.buttons.push(button)
      this.contents.push(content)
      this.contentByKey[key] = content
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
    this.firedThisTouch = true
    const host = this.buttonHosts[key]
    if (this.pokeHand && host && !this.realRide) {
      if (this.pokeHand.busy) return
      // The passenger's hand reaches in; the button acts when the fingertip touches it,
      // and only if its group is still the visible one.
      this.pokeHand.poke(host.getTransform().getWorldPosition(), () => {
        if (this.visibleGroup === group) fire()
      })
      return
    }
    fire()
  }

  private checkPendingClick(): void {
    if (!this.pendingClick) return
    if (--this.pendingFrames > 0) return
    const p = this.pendingClick
    this.pendingClick = null
    if (this.firedThisTouch || this.visibleGroup === "none") return
    const cam = this.findCamera()
    if (!cam) return
    const start = cam.screenSpaceToWorldSpace(p, 1)
    const end = cam.screenSpaceToWorldSpace(p, 300)
    Physics.createGlobalProbe().rayCast(start, end, (hit: RayCastHit) => {
      if (!hit || !hit.collider) return
      let so: SceneObject | null = hit.collider.getSceneObject()
      while (so) {
        const t = this.clickTargets[so.name]
        if (t) {
          if (t.group === this.visibleGroup && !this.firedThisTouch) {
            print(`[TaxiTranslatorSeatControlsUI] mouse click fallback -> '${so.name}'`)
            this.handleTrigger(t.group, so.name, t.fire)
          }
          return
        }
        so = so.getParent()
      }
    })
  }

  private findCamera(): Camera | null {
    if (this.camera) return this.camera
    const stack: SceneObject[] = []
    for (let i = 0; i < global.scene.getRootObjectsCount(); i++) stack.push(global.scene.getRootObject(i))
    while (stack.length) {
      const so = stack.pop()!
      const cam = so.getComponent("Component.Camera") as Camera
      if (cam) {
        this.camera = cam
        return cam
      }
      for (let i = 0; i < so.getChildrenCount(); i++) stack.push(so.getChild(i))
    }
    return null
  }

  // ─── Visibility ────────────────────────────────────────────────────────

  private setVisible(group: SeatGroup | "none"): void {
    if (group !== "none" && group !== this.visibleGroup) this.groupShownAt = getTime()
    this.visibleGroup = group
    this.applyVisibility()
  }

  private applyVisibility(): void {
    const groups: SeatGroup[] = ["speak", "choices", "wrongTurn", "mode"]
    for (const g of groups) {
      const so = this.surfaces[g]
      if (so) so.enabled = this.visibleGroup === g
      const back = this.backings[g]
      if (back) back.enabled = this.realRide && this.visibleGroup === g
    }
  }
}
