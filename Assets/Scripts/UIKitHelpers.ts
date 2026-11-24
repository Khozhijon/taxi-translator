// UIKitHelpers.ts — PROJECT-LOCAL composition helpers for the TaxiTranslator UI modules.
//
// Authored for this project against the installed UIKit 4.0.0 / InteractionKit 4.0.0 on
// Lens Studio 5.25.0.26111423 (every symbol below was checked in
// Cache/TypeScript/Src/Packages/*). This is NOT the plugin's checked-in snapshot: that
// snapshot's header stamps only "LS 5.25", so its exact-version gate did not pass.
//
// Non-component module. No requireAsset at module top level here (the only asset import
// is UIKit's own Utility/Assets export, which UIKit's ElementContent already loads).
//
// Rules encoded (see specs-build-ui references/uikit-4.0.md):
//   * Theme "System3" only; arrives via the scene ThemeManager (bootstrap-ui creates it).
//   * Layout via FlexLayout/FlexItem; local position only for small +Z depth lifts.
//   * One Canvas per surface root (CanvasController.ensure) + one +Z per stacked layer.
//   * Children created with createChildSceneObjectWithParentLayer (layer inheritance).
//   * Button: setVariant BEFORE size/initialize; events wired right after initialize().

import {FlexLayout} from "UIKit.lspkg/Scripts/Components/Layout2D/Flex/FlexLayout"
import {FlexItem} from "UIKit.lspkg/Scripts/Components/Layout2D/Flex/FlexItem"
import {
  FlexAlign,
  FlexAlignSelf,
  FlexDirection,
  FlexJustify
} from "UIKit.lspkg/Scripts/Components/Layout2D/Flex/FlexTypes"
import {Button} from "UIKit.lspkg/Scripts/Components/Button/Button"
import {ElementContent, TextAlignment} from "UIKit.lspkg/Scripts/Components/Content/ElementContent"
import {addContentToElement} from "UIKit.lspkg/Scripts/Components/Content/ElementContentFactory"
import {RoundedRectangle} from "UIKit.lspkg/Scripts/Visuals/RoundedRectangle/RoundedRectangle"
import {RoundedRectBlendMode} from "UIKit.lspkg/Scripts/Visuals/RoundedRectangle/RoundedRectangleTypes"
import {CanvasController} from "UIKit.lspkg/Scripts/Utility/CanvasController"
import {createChildSceneObjectWithParentLayer} from "UIKit.lspkg/Scripts/Utility/SceneUtilities"
import {IMAGE_MATERIAL_ASSET} from "UIKit.lspkg/Scripts/Utility/Assets"

// ─── Theme / constants ──────────────────────────────────────────────────────

export const UI_THEME = "System3"

/** Text.size per cm of em-square height (em-square cm = size / 43.886). */
export const TEXT_SIZE_PER_EM_CM = 43.886

/** Depth lift for the node that begins each stacked coplanar layer (cm). */
export const LAYER_Z = 0.1

/** Light, additive-safe default text color. */
export const LIGHT_TEXT = new vec4(0.95, 0.95, 0.92, 1)

export function emCmToTextSize(emCm: number): number {
  return Math.max(1, emCm * TEXT_SIZE_PER_EM_CM)
}

export function rgba(c: vec3, a: number = 1): vec4 {
  return new vec4(c.x, c.y, c.z, a)
}

// ─── SceneObject lookup / adopt-or-create ───────────────────────────────────

/** Direct child by exact name, or null. (SceneObject has no findChild.) */
export function findChild(parent: SceneObject, name: string): SceneObject | null {
  const n = parent.getChildrenCount()
  for (let i = 0; i < n; i++) {
    const c = parent.getChild(i)
    if (c.name === name) return c
  }
  return null
}

/** Depth-first descendant by exact name (excluding root), or null. */
export function findDescendant(root: SceneObject, name: string): SceneObject | null {
  const n = root.getChildrenCount()
  for (let i = 0; i < n; i++) {
    const c = root.getChild(i)
    if (c.name === name) return c
    const deep = findDescendant(c, name)
    if (deep) return deep
  }
  return null
}

/**
 * Adopt the scene-authored surface/child named `name` under `parent` (searching
 * descendants), returned UNTOUCHED so hand-tuned transforms survive. Only when it is
 * missing is one created at `fallbackLocalPos` (with a printed warning naming the
 * missing authored object), so a wiring gap degrades visibly instead of crashing.
 */
export function adoptOrCreate(
  parent: SceneObject,
  name: string,
  fallbackLocalPos?: vec3,
  warnIfCreated: boolean = true
): SceneObject {
  const found = findDescendant(parent, name)
  if (found) return found
  if (warnIfCreated) {
    print(`[UIKitHelpers] '${name}' not authored under '${parent.name}' - creating it at runtime.`)
  }
  const so = createChildSceneObjectWithParentLayer(name, parent)
  if (fallbackLocalPos) so.getTransform().setLocalPosition(fallbackLocalPos)
  return so
}

/** Plain runtime child (layer-inherited), optional local position. */
export function child(parent: SceneObject, name: string, localPos?: vec3): SceneObject {
  const so = createChildSceneObjectWithParentLayer(name, parent)
  if (localPos) so.getTransform().setLocalPosition(localPos)
  return so
}

/** Add `dz` to an object's local Z (depth lift for a stacked layer). */
export function liftZ(so: SceneObject, dz: number = LAYER_Z): void {
  const t = so.getTransform()
  const p = t.getLocalPosition()
  t.setLocalPosition(new vec3(p.x, p.y, p.z + dz))
}

/** Rotate `so` so its +Z face points at a world-space point (e.g. the rear-seat eye). */
export function faceWorldPoint(so: SceneObject, worldPoint: vec3): void {
  const t = so.getTransform()
  const dir = worldPoint.sub(t.getWorldPosition())
  if (dir.length < 0.001) return
  t.setWorldRotation(quat.lookAt(dir.normalize(), vec3.up()))
}

// ─── Canvas (depth separation by construction) ──────────────────────────────

/**
 * Give a surface root a Canvas (World units, Hierarchy sorting) so its stacked
 * transparent layers paint in hierarchy order. Keep the returned controller alive in
 * the module. Returns null (and prints) if the binding fails, never throws.
 */
export function ensureCanvas(root: SceneObject, size: vec2): CanvasController | null {
  try {
    const ctl = new CanvasController(root)
    ctl.ensure(size)
    return ctl
  } catch (e) {
    print(`[UIKitHelpers] Canvas binding failed on '${root.name}': ${e}`)
    return null
  }
}

// ─── Flex ───────────────────────────────────────────────────────────────────

export interface FlexOpts {
  gap?: number
  padX?: number
  padY?: number
  justify?: FlexJustify
  align?: FlexAlign
}

/**
 * Put (or reuse) a FlexLayout ON `host`. autoDiscoverItemsOnStart is turned off
 * BEFORE any addItems (addItems throws pre-init otherwise). width/height <= 0 = auto.
 */
export function flexOn(
  host: SceneObject,
  direction: FlexDirection,
  width: number,
  height: number,
  opts?: FlexOpts
): FlexLayout {
  let flex = host.getComponent(FlexLayout.getTypeName()) as FlexLayout | null
  if (!flex) flex = host.createComponent(FlexLayout.getTypeName()) as FlexLayout
  flex.autoDiscoverItemsOnStart = false
  flex.direction = direction
  flex.width = width > 0 ? width : -1
  flex.height = height > 0 ? height : -1
  if (direction === FlexDirection.Row || direction === FlexDirection.RowReverse) {
    flex.columnGap = opts?.gap ?? 0
  } else {
    flex.rowGap = opts?.gap ?? 0
  }
  flex.paddingTop = opts?.padY ?? 0
  flex.paddingBottom = opts?.padY ?? 0
  flex.paddingLeft = opts?.padX ?? 0
  flex.paddingRight = opts?.padX ?? 0
  flex.justifyContent = opts?.justify ?? FlexJustify.Center
  flex.alignItems = opts?.align ?? FlexAlign.Center
  return flex
}

/**
 * Put (or reuse) a FlexItem ON `so` with a fixed declared size, and register it with
 * the FlexLayout on `so`'s parent (if any). Grow/shrink default to 0 so a declared
 * size is the allocated size (no scale distortion on text cells).
 */
export function flexItemOn(
  so: SceneObject,
  width: number,
  height: number,
  opts?: {grow?: number; shrink?: number; alignSelf?: FlexAlignSelf}
): FlexItem {
  let item = so.getComponent(FlexItem.getTypeName()) as FlexItem | null
  if (!item) item = so.createComponent(FlexItem.getTypeName()) as FlexItem
  if (width > 0) item.overrideWidth = width
  if (height > 0) item.overrideHeight = height
  item.flexGrow = opts?.grow ?? 0
  item.flexShrink = opts?.shrink ?? 0
  if (opts?.alignSelf !== undefined) item.alignSelf = opts.alignSelf
  const parent = so.getParent()
  if (parent) {
    const parentFlex = parent.getComponent(FlexLayout.getTypeName()) as FlexLayout | null
    if (parentFlex) parentFlex.addItems([item])
  }
  return item
}

// ─── Text (raw Component.Text: needed for color, weight, auto-shrink) ───────

export interface TextCfg {
  text: string
  emCm: number
  color?: vec4
  width: number
  height: number
  hAlign?: HorizontalAlignment
  vAlign?: VerticalAlignment
  weight?: number
  /** Wrap long lines (default true). */
  wrap?: boolean
  /** Let the engine shrink the glyphs to fit width x height (default false). */
  shrinkToFit?: boolean
  /** Register a FlexItem (width x height) with the parent FlexLayout (default true). */
  flex?: boolean
}

/**
 * Adopt-or-create the child Text object `name` under `parent` and configure it.
 * Reuses an existing Component.Text on an authored child. layoutRect is local cm.
 */
export function makeText(parent: SceneObject, name: string, cfg: TextCfg): Text {
  const so = findChild(parent, name) ?? child(parent, name)
  let t = so.getComponent("Component.Text") as Text | null
  if (!t) t = so.createComponent("Component.Text") as Text
  applyUiFont(t)
  t.text = cfg.text
  t.size = emCmToTextSize(cfg.emCm)
  if (cfg.weight !== undefined) t.weight = cfg.weight
  t.depthTest = true
  t.horizontalAlignment = cfg.hAlign ?? HorizontalAlignment.Center
  t.verticalAlignment = cfg.vAlign ?? VerticalAlignment.Center
  t.horizontalOverflow = cfg.wrap === false ? HorizontalOverflow.Overflow : HorizontalOverflow.Wrap
  t.verticalOverflow = cfg.shrinkToFit ? VerticalOverflow.Shrink : VerticalOverflow.Overflow
  t.textFill.color = cfg.color ?? LIGHT_TEXT
  t.layoutRect = Rect.create(-cfg.width / 2, cfg.width / 2, -cfg.height / 2, cfg.height / 2)
  if (cfg.flex !== false) flexItemOn(so, cfg.width, cfg.height)
  return t
}

// ─── Icons (Component.Image with a per-instance clone of UIKit's Image.mat) ──

/**
 * Standalone icon as its own (flex) cell. `texture` must come from a lifecycle-time
 * string-literal requireAsset of an /icon-selector path (see safeIcon), never module
 * top level. Depth: test ON, write OFF. Size is the object's local scale (unit quad).
 */
export function makeIcon(
  parent: SceneObject,
  name: string,
  texture: Texture,
  sizeCm: number,
  flex: boolean = true
): Image {
  const so = findChild(parent, name) ?? child(parent, name)
  let img = so.getComponent("Component.Image") as Image | null
  if (!img) img = so.createComponent("Component.Image") as Image
  const mat = IMAGE_MATERIAL_ASSET.clone()
  mat.mainPass.baseTex = texture
  mat.mainPass.depthTest = true
  mat.mainPass.depthWrite = false
  img.clearMaterials()
  img.addMaterial(mat)
  so.getTransform().setLocalScale(new vec3(sizeCm, sizeCm, 1))
  if (flex) flexItemOn(so, sizeCm, sizeCm)
  return img
}

/**
 * Resolve an icon texture inside a lifecycle method. The CALLER passes a closure that
 * holds a STRING-LITERAL requireAsset (e.g. `() => requireAsset("../Icons/hotel.png") as
 * Texture`) — the asset system only resolves literal paths, so never build the path at
 * runtime. Returns null (+print) on a miss so the caller degrades to text-only.
 */
export function safeIcon(load: () => Texture, label: string): Texture | null {
  try {
    const tex = load()
    return tex ? tex : null
  } catch (e) {
    print(`[UIKitHelpers] icon '${label}' not found - text-only fallback.`)
    return null
  }
}

// ─── Light surfaces ─────────────────────────────────────────────────────────

/**
 * RoundedRectangle on `host` (add to a dedicated child, not to a text/flex host).
 * For the additive display prefer a transparent fill + light border ("outline frame").
 */
export function makeRect(
  host: SceneObject,
  width: number,
  height: number,
  opts?: {fill?: vec4; cornerRadius?: number; border?: boolean; borderSize?: number; borderColor?: vec4}
): RoundedRectangle {
  const rr = host.createComponent(RoundedRectangle.getTypeName()) as RoundedRectangle
  rr.size = new vec2(width, height)
  rr.cornerRadius = opts?.cornerRadius ?? 1.2
  rr.gradient = false
  rr.backgroundColor = opts?.fill ?? new vec4(0, 0, 0, 0)
  rr.border = opts?.border ?? false
  if (opts?.borderSize !== undefined) rr.borderSize = opts.borderSize
  if (opts?.borderColor !== undefined) rr.borderColor = opts.borderColor
  return rr
}

// ─── Buttons ────────────────────────────────────────────────────────────────

export interface ButtonCfg {
  label: string
  icon?: Texture | null
  width: number
  height: number
  shape?: "Rectangle" | "Capsule" | "Round"
  style?: "Prism" | "PrismGhost" | "Primary" | "Secondary" | "Ghost"
  textSize?: number
  iconSizeCm?: number
  colliderDepthCm?: number
  onTrigger: () => void
}

/**
 * A real UIKit Button (theme hover/press highlight, IK Interactable + collider) on the
 * NAMED host `so` (LEAF pinches it by SceneObject name), with a companion
 * ElementContent face (icon + label). Order: setVariant -> size/collider ->
 * initialize() -> content -> onTriggerUp. Collider is plate-sized and thin, pushed
 * behind the plate so nothing protrudes toward the user.
 */
export function makeButton(so: SceneObject, cfg: ButtonCfg): {button: Button; content: ElementContent} {
  let btn = so.getComponent(Button.getTypeName()) as Button | null
  if (!btn) btn = so.createComponent(Button.getTypeName()) as Button
  const b = btn
  b.setVariant({theme: UI_THEME, shape: cfg.shape ?? "Capsule", style: cfg.style ?? "Primary"})
  const size = new vec3(cfg.width, cfg.height, 1)
  const depth = cfg.colliderDepthCm ?? 1.0
  const fitCollider = () => {
    b.colliderFitElement = false
    b.colliderSize = new vec3(cfg.width, cfg.height, depth)
    b.colliderCenter = new vec3(0, 0, -depth / 2)
  }
  b.size = size
  fitCollider()
  b.onInitialized.add(() => {
    b.size = size
    fitCollider()
  })
  b.initialize()
  b.size = size
  fitCollider()

  const content = addContentToElement(so, {
    text: cfg.label,
    textSize: cfg.textSize ?? 48,
    textAlignment: TextAlignment.Center,
    leadingIcon: cfg.icon ?? undefined
  })
  if (cfg.icon && cfg.iconSizeCm !== undefined) content.leadingIconSize = cfg.iconSizeCm

  b.onTriggerUp.add(() => cfg.onTrigger())
  return {button: b, content}
}

export {
  FlexAlign,
  FlexAlignSelf,
  FlexDirection,
  FlexJustify,
  FlexItem,
  FlexLayout,
  Button,
  ElementContent,
  TextAlignment,
  RoundedRectangle,
  CanvasController
}

// ─── Font (Montserrat ExtraBold, SIL OFL 1.1, Assets/Fonts/Montserrat-ExtraBold.ttf) ────────────────────────

let UI_FONT: Font | null | undefined = undefined

/** The Lens-wide UI font, resolved once at lifecycle time; null keeps the system font. */
export function uiFont(): Font | null {
  if (UI_FONT === undefined) {
    try {
      UI_FONT = requireAsset("../Fonts/Montserrat-ExtraBold.ttf") as Font
    } catch (e) {
      print(`[UIKitHelpers] Montserrat font not found - system font fallback (${e})`)
      UI_FONT = null
    }
  }
  return UI_FONT
}

export function applyUiFont(t: Text | null): void {
  const f = uiFont()
  if (t && f) t.font = f
}

// ─── Frosted cards and liquid-glass layers ─────────────────────────────────

export type CardStyle = "frostedYellow" | "alarm" | "paid"

/**
 * Style a card's RoundedRectangle as a semi-transparent frosted-yellow glass pane:
 * alpha-blended (Normal) gradient fill and a light top-edge highlight border.
 * "alarm" is warmer/stronger with a crimson border so WARNING reads as an alert.
 */
export function styleCard(rr: RoundedRectangle, style: CardStyle): void {
  rr.blendMode = RoundedRectBlendMode.Normal
  rr.gradient = true
  if (style === "paid") {
    // Frosted green glass with a deep-green border: the "Paid" confirmation at the end.
    rr.setBackgroundGradient({
      enabled: true,
      type: "Linear",
      start: new vec2(0, 1),
      end: new vec2(0, -1),
      stop0: {color: new vec4(0.78, 1.0, 0.82, 0.88), percent: 0, enabled: true},
      stop1: {color: new vec4(0.45, 0.88, 0.58, 0.82), percent: 1, enabled: true}
    })
    rr.border = true
    rr.borderSize = 0.45
    rr.borderColor = new vec4(0.0, 0.42, 0.2, 1)
    return
  }
  if (style === "alarm") {
    rr.setBackgroundGradient({
      enabled: true,
      type: "Linear",
      start: new vec2(0, 1),
      end: new vec2(0, -1),
      stop0: {color: new vec4(1.0, 0.9, 0.32, 0.9), percent: 0, enabled: true},
      stop1: {color: new vec4(1.0, 0.7, 0.16, 0.84), percent: 1, enabled: true}
    })
    rr.border = true
    rr.borderSize = 0.45
    rr.borderColor = new vec4(0.78, 0.06, 0.05, 1)
  } else {
    rr.setBackgroundGradient({
      enabled: true,
      type: "Linear",
      start: new vec2(-1, 1),
      end: new vec2(1, -1),
      stop0: {color: new vec4(1.0, 0.95, 0.55, 0.78), percent: 0, enabled: true},
      stop1: {color: new vec4(1.0, 0.84, 0.3, 0.62), percent: 1, enabled: true}
    })
    rr.border = true
    rr.borderSize = 0.3
    rr.borderColor = new vec4(1, 1, 0.92, 0.85)
  }
}

/**
 * Liquid-glass layers for a capsule button, created on `host` BEFORE the button content
 * so they paint under the icon and label (Canvas hierarchy order): a translucent body with
 * a bright top rim, and a soft specular sheen across the upper part of the pill.
 */
export function addGlassLayers(host: SceneObject, w: number, h: number): void {
  if (findChild(host, "GlassBody")) return
  const bodySo = child(host, "GlassBody", new vec3(0, 0, -0.05))
  const body = bodySo.createComponent(RoundedRectangle.getTypeName()) as RoundedRectangle
  body.size = new vec2(w, h)
  body.cornerRadius = h / 2
  body.blendMode = RoundedRectBlendMode.Normal
  body.gradient = true
  body.setBackgroundGradient({
    enabled: true,
    type: "Linear",
    start: new vec2(0, 1),
    end: new vec2(0, -1),
    stop0: {color: new vec4(0.98, 0.99, 1.0, 0.42), percent: 0, enabled: true},
    stop1: {color: new vec4(0.62, 0.74, 0.92, 0.2), percent: 1, enabled: true}
  })
  body.border = true
  body.borderSize = 0.22
  body.borderType = "Gradient"
  body.setBorderGradient({
    enabled: true,
    type: "Linear",
    start: new vec2(0, 1),
    end: new vec2(0, -1),
    stop0: {color: new vec4(1, 1, 1, 0.95), percent: 0, enabled: true},
    stop1: {color: new vec4(1, 1, 1, 0.18), percent: 1, enabled: true}
  })

  const sheenSo = child(host, "GlassSheen", new vec3(0, h * 0.2, -0.02))
  const sheen = sheenSo.createComponent(RoundedRectangle.getTypeName()) as RoundedRectangle
  sheen.size = new vec2(w - h * 0.5, h * 0.42)
  sheen.cornerRadius = h * 0.21
  sheen.blendMode = RoundedRectBlendMode.Normal
  sheen.gradient = true
  sheen.setBackgroundGradient({
    enabled: true,
    type: "Linear",
    start: new vec2(0, 1),
    end: new vec2(0, -1),
    stop0: {color: new vec4(1, 1, 1, 0.5), percent: 0, enabled: true},
    stop1: {color: new vec4(1, 1, 1, 0.0), percent: 1, enabled: true}
  })
}
