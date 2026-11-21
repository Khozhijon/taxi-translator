// TaxiTranslatorAlertFrameUI.ts — view-locked red edge "alert" frame (passive view).
//
// Sits ON the scene-authored SceneObject "RedEdgeFrame" (Camera child at local
// (0,0,-100), 44 x 62 cm). Draws a pulsing red glow along all four edges with a fully
// clear centre, built from two border-only UIKit RoundedRectangles on child objects:
//   EdgeGlowOuter — 44 x 62, 4 cm inset border, soft inner fade, frameColor @ ~0.35
//   EdgeCore      — 42 x 60, 1.5 cm inset border, frameColor @ ~0.9 (lifted LAYER_Z)
// Both fills are fully transparent (the RoundedRectangle shader draws the inset border
// independently of backgroundColor; the "full" material variant is bound whenever
// border && borderSize > 0).
//
// Visibility contract: root.enabled == visibility. Starts hidden. show() may be called
// before this component's own onAwake (the root may be authored disabled), so every
// public method runs an idempotent ensureBuilt(), and a late onAwake never hides a
// frame that show() already revealed.
//
// Draw-over-interior: depthTest/depthWrite are turned off on each ring's
// RenderMeshVisual pass (confirmed: Shape.renderMeshVisual exists after initialize(),
// and BaseRoundedRectangle.bindVariant carries depthTest/depthWrite across material
// variant swaps), and each ring gets a high renderOrder (Shape.renderOrder).

import {
  CanvasController,
  LAYER_Z,
  RoundedRectangle,
  child,
  ensureCanvas,
  findChild,
  liftZ,
  rgba
} from "./UIKitHelpers"

const FRAME_W = 44
const FRAME_H = 62

const GLOW_BORDER_CM = 4
const GLOW_SOFTNESS_CM = 2.5
const GLOW_ALPHA = 0.35
const GLOW_CORNER = 3

const CORE_INSET_CM = 1 // per side -> 42 x 60
const CORE_BORDER_CM = 1.5
const CORE_SOFTNESS_CM = 0.3
const CORE_ALPHA = 0.9
const CORE_CORNER = 2.2

const PULSE_MIN = 0.35 // opacity factor range [PULSE_MIN, 1] of the base alphas
const RENDER_ORDER_GLOW = 1000
const RENDER_ORDER_CORE = 1001

@component
export class TaxiTranslatorAlertFrameUI extends BaseScriptComponent {
  @input
  @hint("Edge glow color (alpha is fixed per ring: glow ~0.35, core ~0.9)")
  @widget(new ColorWidget())
  frameColor: vec3 = new vec3(1, 0.15, 0.1)

  @input
  @hint("Pulse frequency in Hz (opacity pulses between ~0.35x and 1x)")
  @widget(new SliderWidget(0.2, 5, 0.1))
  pulseHz: number = 1.5

  private built = false
  private visibleRequested = false
  private canvas: CanvasController | null = null
  private glow: RoundedRectangle | null = null
  private core: RoundedRectangle | null = null
  private phaseSec = 0

  onAwake(): void {
    this.ensureBuilt()
  }

  // ─── Public API (exact) ────────────────────────────────────────────────────

  public show(): void {
    this.ensureBuilt()
    this.visibleRequested = true
    this.phaseSec = 0
    this.applyPulse(1)
    this.sceneObject.enabled = true
  }

  public hide(): void {
    this.ensureBuilt()
    this.visibleRequested = false
    this.sceneObject.enabled = false
  }

  public isShowing(): boolean {
    this.ensureBuilt()
    return this.sceneObject.enabled
  }

  // ─── Build ─────────────────────────────────────────────────────────────────

  private ensureBuilt(): void {
    if (this.built) return
    this.built = true

    const root = this.sceneObject
    this.canvas = ensureCanvas(root, new vec2(FRAME_W, FRAME_H))

    // Backing-first: outer glow band, then the brighter core ring one layer up.
    const glowSo = findChild(root, "EdgeGlowOuter") ?? child(root, "EdgeGlowOuter")
    this.glow = this.makeRing(
      glowSo,
      FRAME_W,
      FRAME_H,
      GLOW_CORNER,
      GLOW_BORDER_CM,
      GLOW_SOFTNESS_CM,
      GLOW_ALPHA,
      RENDER_ORDER_GLOW
    )

    const coreSo = findChild(root, "EdgeCore") ?? child(root, "EdgeCore")
    this.core = this.makeRing(
      coreSo,
      FRAME_W - 2 * CORE_INSET_CM,
      FRAME_H - 2 * CORE_INSET_CM,
      CORE_CORNER,
      CORE_BORDER_CM,
      CORE_SOFTNESS_CM,
      CORE_ALPHA,
      RENDER_ORDER_CORE
    )
    liftZ(coreSo, LAYER_Z)

    // Pulse only runs while the root is enabled (UpdateEvent does not fire on a
    // disabled SceneObject), so hide() also stops it.
    this.createEvent("UpdateEvent").bind(() => this.onUpdate())

    if (!this.visibleRequested) {
      root.enabled = false
    }
    print("[TaxiTranslatorAlertFrameUI] built")
  }

  private makeRing(
    so: SceneObject,
    w: number,
    h: number,
    corner: number,
    borderCm: number,
    softnessCm: number,
    alpha: number,
    renderOrder: number
  ): RoundedRectangle {
    let rr = so.getComponent(RoundedRectangle.getTypeName()) as RoundedRectangle | null
    if (!rr) rr = so.createComponent(RoundedRectangle.getTypeName()) as RoundedRectangle
    rr.size = new vec2(Math.max(1, w), Math.max(1, h))
    rr.cornerRadius = corner
    rr.gradient = false
    rr.backgroundColor = new vec4(0, 0, 0, 0) // centre fully clear
    rr.border = true
    rr.borderSize = borderCm
    rr.borderColor = rgba(this.frameColor, alpha)
    rr.borderSoftness = softnessCm
    rr.renderOrder = renderOrder
    rr.opacity = 1
    // Build now (same frame) so the RenderMeshVisual exists for depth settings.
    rr.initialize()
    const rmv = rr.renderMeshVisual
    if (rmv) {
      rmv.mainPass.depthTest = false
      rmv.mainPass.depthWrite = false
    }
    return rr
  }

  // ─── Pulse ─────────────────────────────────────────────────────────────────

  private onUpdate(): void {
    if (!this.visibleRequested) return
    const hz = this.pulseHz
    if (!(hz > 0)) {
      this.applyPulse(1)
      return
    }
    this.phaseSec += getDeltaTime()
    const wave = 0.5 + 0.5 * Math.cos(2 * Math.PI * hz * this.phaseSec) // 1 at show()
    this.applyPulse(PULSE_MIN + (1 - PULSE_MIN) * wave)
  }

  private applyPulse(factor: number): void {
    if (this.glow) this.glow.opacity = factor
    if (this.core) this.core.opacity = factor
  }
}
