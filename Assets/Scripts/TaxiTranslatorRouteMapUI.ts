// TaxiTranslatorRouteMapUI.ts — passive route-map view for the TaxiTranslator windshield.
// Size: procedural drawing (segment pooling, per-layer styling, detour swap, dot pulse, fade)
// is all view code for one surface; splitting it would scatter one passive view across files.
//
// Sits ON the scene-authored "RouteMap" SceneObject (140 x 70 cm surface, faces +Z toward the
// rear-seat eye). Renders what Main pushes (route / detour / closed street / side streets / hotel /
// position dot) and holds no domain state.
//
// Drawing is procedural plotted data (doctrine rule 6 exception): every polyline segment is one
// child SceneObject carrying a UIKit RoundedRectangle (capsule: cornerRadius = thickness / 2) placed
// at the segment midpoint and rotated about local Z. Map-local coords: x = (u - 0.5) * 140,
// y = (v - 0.5) * 70 (u, v normalized, origin bottom-left).
//
// Depth separation by construction: one Canvas on RouteMap (Hierarchy sorting) + one LAYER_Z
// multiple per layer host, hosts created in paint order:
//   SideStreets 0 | ClosedSegment 0.1 | DetourCasing 0.15 | DetourStreet 0.2 | RouteCasing 0.25 | RouteLine 0.3 |
//   HotelMarker / HotelLabel 0.4 | PositionDot 0.5 (halo, then core +LAYER_Z)
//
// Lifecycle: the root may be authored disabled, so every public method calls ensureBuilt() first
// (idempotent). A late onAwake never hides a map that show() already revealed.

import {
  CanvasController,
  LAYER_Z,
  LIGHT_TEXT,
  RoundedRectangle,
  child,
  ensureCanvas,
  findChild,
  safeIcon,
  makeIcon,
  makeRect,
  makeText,
  rgba
} from "./UIKitHelpers"
import {RoundedRectBlendMode} from "UIKit.lspkg/Scripts/Visuals/RoundedRectangle/RoundedRectangleTypes"

const MAP_W = 140
const MAP_H = 70

// Navigation-app look (generic, no branding): a thick blue route over a lighter blue casing.
const ROUTE_THICKNESS_CM = 2.4
const CASING_EXTRA_CM = 1.3
const CASING_COLOR = new vec3(0.62, 0.8, 1.0)
const DOT_RING_COLOR = new vec3(1, 1, 1)
const DOT_RING_EXTRA_CM = 1.2
const STREET_THICKNESS_CM = 0.5

const DOT_CORE_CM = 2.6
const DOT_HALO_CM = 6.0
const DOT_HALO_ALPHA = 0.3
const PULSE_PERIOD_S = 1.6
const PULSE_SCALE_AMPLITUDE = 0.15
const PULSE_ALPHA_AMPLITUDE = 0.35

const HOTEL_ICON_CM = 5.0
const HOTEL_LABEL_EM_CM = 3.6 // the map is shown at ~0.42 scale: about 1.5 cm on the glass
const HOTEL_LABEL_W_CM = 62
const HOTEL_LABEL_H_CM = 5.6
const HOTEL_LABEL_GAP_CM = 0.6

/** UV tolerance for deciding a route segment lies on the closed street. */
const UV_EPS = 0.01
/** Dark-glass backing panel (map-local cm, scaled with the RouteMap object). */
const BACKING_MARGIN_CM = 3
const BACKING_CORNER_CM = 9
const BACKING_FILL = new vec4(0.05, 0.08, 0.15, 0.62)
const BACKING_RIM = new vec4(1, 1, 1, 0.28)
const DEFAULT_MAP_OPACITY = 0.55

// Layer indices (z = index * LAYER_Z on the layer host).
const Z_SIDE = 0
const Z_CLOSED = 1
const Z_DETOUR = 2
const Z_ROUTE = 3
const Z_HOTEL = 4
const Z_DOT = 5

interface LineStyle {
  color: vec3
  alpha: number
  thickness: number
}

interface Seg {
  so: SceneObject
  rr: RoundedRectangle
  length: number
  baseAlpha: number
}

interface SegSpec {
  a: vec2
  b: vec2
}

@component
export class TaxiTranslatorRouteMapUI extends BaseScriptComponent {
  @input("vec3", "{1,1,1}")
  @widget(new ColorWidget())
  @hint("Color of the bold route line (and the detour once it becomes the route)")
  routeColor: vec3 = new vec3(0.1, 0.45, 1.0)

  @input("vec3", "{1,1,1}")
  @widget(new ColorWidget())
  @hint("Color of thin side streets, the closed street, and the detour before redraw")
  streetColor: vec3 = new vec3(1, 1, 1)

  @input("number", "0.35")
  @widget(new SliderWidget(0, 1, 0.01))
  @hint("Alpha of thin street lines (multiplied by mapOpacity)")
  streetAlpha: number = 0.35

  @input("vec3", "{1,0.95,0.1}")
  @widget(new ColorWidget())
  @hint("Neon color of the position dot (core and halo)")
  dotColor: vec3 = new vec3(0.1, 0.45, 1.0)

  @input("number", "0.55")
  @widget(new SliderWidget(0, 1, 0.01))
  @hint("Overall map opacity applied to every visual's alpha")
  mapOpacity: number = 0.55

  @input("number", "1.2")
  @hint("Seconds for fadeOut() to reach zero opacity")
  fadeSeconds: number = 1.2

  // ─── Build state ─────────────────────────────────────────────────────────
  private built = false
  private visibleRequested = false
  private canvas: CanvasController | null = null

  private sideHost: SceneObject
  private closedHost: SceneObject
  private detourHost: SceneObject
  private routeHost: SceneObject
  private detourCasingHost: SceneObject
  private routeCasingHost: SceneObject
  private detourCasingSegs: Seg[] = []
  private routeCasingSegs: Seg[] = []
  private ringRR: RoundedRectangle
  private dotHost: SceneObject
  private haloSO: SceneObject
  private haloRR: RoundedRectangle
  private coreRR: RoundedRectangle
  private backingRR: RoundedRectangle | null = null
  private hotelSO: SceneObject
  private hotelImg: Image | null = null
  private hotelText: Text
  private hasHotel = false

  private sideSegs: Seg[] = []
  private closedSegs: Seg[] = []
  private detourSegs: Seg[] = []
  private routeSegs: Seg[] = []
  private routeOnClosed: boolean[] = []

  // ─── Pushed view state (render-only) ─────────────────────────────────────
  private detourAsRoute = false
  private dotUV: vec2 = new vec2(0, 0)

  // ─── Animation state ─────────────────────────────────────────────────────
  private fadeFactor = 1
  private fading = false
  private fadeElapsed = 0
  private fadeCallbacks: Array<() => void> = []
  private pulseT = 0
  private pulseAlpha = 1
  /** Route "draws itself" when the map appears: seconds since show() (-1 = done). */
  private drawT = -1
  private warnedOpacity = false

  onAwake(): void {
    this.ensureBuilt()
  }

  // ─── Public API ──────────────────────────────────────────────────────────

  public setRoute(
    route: vec2[],
    detour: vec2[],
    closedSegment: vec2[],
    sideStreets: vec2[][],
    hotel: vec2,
    hotelLabel: string
  ): void {
    this.ensureBuilt()
    const routePts = route ?? []
    const detourPts = detour ?? []
    const closedPts = closedSegment ?? []

    const sideSpecs: SegSpec[] = []
    for (const street of sideStreets ?? []) {
      this.appendSpecs(street ?? [], sideSpecs)
    }
    const closedSpecs = this.appendSpecs(closedPts, [])
    const detourSpecs = this.appendSpecs(detourPts, [])
    const routeSpecs = this.appendSpecs(routePts, [])

    const street = this.streetStyle()
    this.syncSegments(this.sideHost, this.sideSegs, sideSpecs, street)
    this.syncSegments(this.closedHost, this.closedSegs, closedSpecs, street)
    this.syncSegments(this.detourCasingHost, this.detourCasingSegs, detourSpecs, this.casingStyle())
    this.syncSegments(this.detourHost, this.detourSegs, detourSpecs, this.detourAsRoute ? this.routeStyle() : street)
    this.syncSegments(this.routeCasingHost, this.routeCasingSegs, routeSpecs, this.casingStyle())
    this.syncSegments(this.routeHost, this.routeSegs, routeSpecs, this.routeStyle())

    this.routeOnClosed = routeSpecs.map((s) => this.liesOnPolyline(s, closedPts))

    // Hotel marker + label.
    if (hotel) {
      this.hasHotel = true
      this.placeHotel(hotel, hotelLabel ?? "")
    } else {
      this.hasHotel = false
      this.hotelSO.enabled = false
      this.hotelText.getSceneObject().enabled = false
    }

    // Dot defaults to the start of the route.
    const start = routePts.length > 0 ? routePts[0] : new vec2(0, 0)
    this.moveDot(start.x, start.y)

    this.applyDetourState()
    this.applyOpacity()
  }

  public show(): void {
    this.ensureBuilt()
    // A show() during a fade cancels it; that fade's onDone callbacks are dropped.
    this.fading = false
    this.fadeElapsed = 0
    this.fadeCallbacks = []
    this.fadeFactor = 1
    this.visibleRequested = true
    this.applyOpacity()
    this.sceneObject.enabled = true
    this.drawT = 0
  }

  public hide(): void {
    this.ensureBuilt()
    this.visibleRequested = false
    if (this.fading) {
      // hide() completes an in-flight fade immediately (its onDone still fires once).
      this.finishFade()
      return
    }
    this.sceneObject.enabled = false
  }

  public fadeOut(onDone?: () => void): void {
    this.ensureBuilt()
    if (!this.sceneObject.enabled) {
      this.visibleRequested = false
      if (onDone) this.safeCall(onDone)
      return
    }
    if (onDone) this.fadeCallbacks.push(onDone)
    if (!this.fading) {
      this.fading = true
      this.fadeElapsed = 0
    }
    // UpdateEvent cannot tick when the fade time is zero or an ancestor is disabled: finish now.
    if (!(this.fadeSeconds > 0) || !this.isEnabledInHierarchy) {
      this.finishFade()
    }
  }

  public setDotPosition(u: number, v: number): void {
    this.ensureBuilt()
    this.moveDot(u, v)
  }

  public getDotPosition(): vec2 {
    return new vec2(this.dotUV.x, this.dotUV.y)
  }

  public setDetourAsRoute(enabled: boolean): void {
    this.ensureBuilt()
    this.detourAsRoute = !!enabled
    this.applyDetourState()
    this.applyOpacity()
  }

  /** Real ride (v19, additive display): near-full opacity lines and a thick-outlined label. */
  public setRealRide(real: boolean): void {
    this.ensureBuilt()
    if (!real) return
    this.mapOpacity = 0.95
    if (this.hotelText) {
      this.hotelText.outlineSettings.enabled = true
      this.hotelText.outlineSettings.size = 0.24
      this.hotelText.outlineSettings.fill.color = new vec4(0, 0, 0, 0.95)
    }
    this.applyOpacity()
  }

  public isVisible(): boolean {
    this.ensureBuilt()
    return this.sceneObject.enabled
  }

  // ─── Build ───────────────────────────────────────────────────────────────

  private ensureBuilt(): void {
    if (this.built) return
    this.built = true
    const root = this.sceneObject

    this.canvas = ensureCanvas(root, new vec2(MAP_W, MAP_H))

    // Dark-glass panel behind everything: contains the street grid and the route (rounded edges,
    // a faint light rim), so no map line ever crosses the open scenery.
    const backSO = findChild(root, "MapBacking") ?? child(root, "MapBacking")
    this.setLocalXYZ(backSO, 0, 0, -0.5 * LAYER_Z)
    this.backingRR = makeRect(backSO, MAP_W + 2 * BACKING_MARGIN_CM, MAP_H + 2 * BACKING_MARGIN_CM, {
      fill: BACKING_FILL,
      cornerRadius: BACKING_CORNER_CM,
      border: true,
      borderSize: 0.9,
      borderColor: BACKING_RIM
    })
    this.backingRR.blendMode = RoundedRectBlendMode.Normal
    this.backingRR.initialize()
    this.backingRR.blendMode = RoundedRectBlendMode.Normal // re-assert after the variant bind

    // Layer hosts in paint order (Canvas Hierarchy sorting) with one LAYER_Z multiple each.
    this.sideHost = this.layerHost("SideStreets", Z_SIDE)
    this.closedHost = this.layerHost("ClosedSegment", Z_CLOSED)
    this.detourCasingHost = this.layerHost("DetourCasing", Z_DETOUR - 0.5)
    this.detourHost = this.layerHost("DetourStreet", Z_DETOUR)
    this.routeCasingHost = this.layerHost("RouteCasing", Z_ROUTE - 0.5)
    this.routeHost = this.layerHost("RouteLine", Z_ROUTE)

    // Hotel marker (icon) — text-only fallback if the icon is missing.
    const hotelTex = safeIcon(() => requireAsset("../Icons/hotel.png") as Texture, "hotel")
    if (hotelTex) {
      this.hotelImg = makeIcon(root, "HotelMarker", hotelTex, HOTEL_ICON_CM, false)
      this.hotelSO = this.hotelImg.getSceneObject()
    } else {
      this.hotelSO = findChild(root, "HotelMarker") ?? child(root, "HotelMarker")
    }
    this.setLocalXYZ(this.hotelSO, 0, 0, Z_HOTEL * LAYER_Z)

    this.hotelText = makeText(root, "HotelLabel", {
      text: "",
      emCm: HOTEL_LABEL_EM_CM,
      color: LIGHT_TEXT,
      width: HOTEL_LABEL_W_CM,
      height: HOTEL_LABEL_H_CM,
      hAlign: HorizontalAlignment.Center,
      vAlign: VerticalAlignment.Center,
      wrap: true,
      shrinkToFit: true,
      flex: false
    })
    this.setLocalXYZ(this.hotelText.getSceneObject(), 0, 0, Z_HOTEL * LAYER_Z)
    // No hotel data yet: keep the content children dark until setRoute supplies one.
    this.hotelSO.enabled = false
    this.hotelText.getSceneObject().enabled = false

    // Position dot: halo first, core one layer above it.
    this.dotHost = this.layerHost("PositionDot", Z_DOT)
    this.haloSO = findChild(this.dotHost, "PositionDotHalo") ?? child(this.dotHost, "PositionDotHalo")
    this.setLocalXYZ(this.haloSO, 0, 0, 0)
    this.haloRR = this.circle(this.haloSO, DOT_HALO_CM)
    // White ring under the blue core (location-dot look).
    const ringSO = findChild(this.dotHost, "PositionDotRing") ?? child(this.dotHost, "PositionDotRing")
    this.setLocalXYZ(ringSO, 0, 0, LAYER_Z * 0.5)
    this.ringRR = this.circle(ringSO, DOT_CORE_CM + DOT_RING_EXTRA_CM, DOT_RING_COLOR)
    const coreSO = findChild(this.dotHost, "PositionDotCore") ?? child(this.dotHost, "PositionDotCore")
    this.setLocalXYZ(coreSO, 0, 0, LAYER_Z)
    this.coreRR = this.circle(coreSO, DOT_CORE_CM)
    this.moveDot(this.dotUV.x, this.dotUV.y)

    this.createEvent("UpdateEvent").bind(() => this.onUpdate())

    this.applyOpacity()

    // Visibility contract: start hidden unless a show() already happened.
    if (!this.visibleRequested) root.enabled = false

    print("[TaxiTranslatorRouteMapUI] built")
  }

  private layerHost(name: string, layerIndex: number): SceneObject {
    const so = findChild(this.sceneObject, name) ?? child(this.sceneObject, name)
    this.setLocalXYZ(so, 0, 0, layerIndex * LAYER_Z)
    return so
  }

  private circle(so: SceneObject, diameter: number, color?: vec3): RoundedRectangle {
    const c = color ?? this.dotColor
    let rr = so.getComponent(RoundedRectangle.getTypeName()) as RoundedRectangle | null
    if (!rr) {
      rr = makeRect(so, diameter, diameter, {fill: rgba(c, 1), cornerRadius: diameter / 2})
    } else {
      rr.size = new vec2(diameter, diameter)
      rr.cornerRadius = diameter / 2
      rr.backgroundColor = rgba(c, 1)
    }
    rr.initialize()
    return rr
  }

  private setLocalXYZ(so: SceneObject, x: number, y: number, z: number): void {
    so.getTransform().setLocalPosition(new vec3(x, y, z))
  }

  // ─── Geometry ────────────────────────────────────────────────────────────

  private toLocal(u: number, v: number): vec2 {
    return new vec2((u - 0.5) * MAP_W, (v - 0.5) * MAP_H)
  }

  /** Append the non-degenerate consecutive-point segments of a polyline. */
  private appendSpecs(points: vec2[], out: SegSpec[]): SegSpec[] {
    for (let i = 0; i + 1 < points.length; i++) {
      const a = points[i]
      const b = points[i + 1]
      if (!a || !b) continue
      if (Math.abs(a.x - b.x) < 1e-6 && Math.abs(a.y - b.y) < 1e-6) continue
      out.push({a, b})
    }
    return out
  }

  private routeStyle(): LineStyle {
    return {color: this.routeColor, alpha: 1, thickness: ROUTE_THICKNESS_CM}
  }

  private casingStyle(): LineStyle {
    return {color: CASING_COLOR, alpha: 1, thickness: ROUTE_THICKNESS_CM + CASING_EXTRA_CM}
  }

  private streetStyle(): LineStyle {
    const a = this.streetAlpha
    return {color: this.streetColor, alpha: a >= 0 && a <= 1 ? a : 0.35, thickness: STREET_THICKNESS_CM}
  }

  /** Reuse pooled segment objects, create missing ones, destroy extras (no leaks on rebuild). */
  private syncSegments(host: SceneObject, pool: Seg[], specs: SegSpec[], style: LineStyle): void {
    for (let i = 0; i < specs.length; i++) {
      const pa = this.toLocal(specs[i].a.x, specs[i].a.y)
      const pb = this.toLocal(specs[i].b.x, specs[i].b.y)
      const dx = pb.x - pa.x
      const dy = pb.y - pa.y
      const len = Math.sqrt(dx * dx + dy * dy)

      let seg = pool[i]
      if (!seg || isNull(seg.so)) {
        const so = child(host, `${host.name}_Seg${i}`)
        const rr = makeRect(so, len + style.thickness, style.thickness, {
          fill: rgba(style.color, 1),
          cornerRadius: style.thickness / 2
        })
        rr.initialize()
        seg = {so, rr, length: len, baseAlpha: style.alpha}
        pool[i] = seg
      }
      seg.length = len
      this.styleSegment(seg, style)
      const t = seg.so.getTransform()
      t.setLocalPosition(new vec3((pa.x + pb.x) / 2, (pa.y + pb.y) / 2, 0))
      t.setLocalRotation(quat.angleAxis(Math.atan2(dy, dx), vec3.forward()))
      seg.so.enabled = true
    }
    for (let i = pool.length - 1; i >= specs.length; i--) {
      const seg = pool[i]
      if (seg && !isNull(seg.so)) seg.so.destroy()
    }
    pool.length = specs.length
  }

  /** Capsule of (length + thickness) so round caps center on the vertices (smooth joins). */
  private styleSegment(seg: Seg, style: LineStyle): void {
    seg.rr.size = new vec2(seg.length + style.thickness, style.thickness)
    seg.rr.cornerRadius = style.thickness / 2
    seg.rr.backgroundColor = rgba(style.color, 1)
    seg.baseAlpha = style.alpha
  }

  private liesOnPolyline(s: SegSpec, poly: vec2[]): boolean {
    if (!poly || poly.length < 2) return false
    const mid = new vec2((s.a.x + s.b.x) / 2, (s.a.y + s.b.y) / 2)
    return (
      this.distToPolyline(s.a, poly) <= UV_EPS &&
      this.distToPolyline(s.b, poly) <= UV_EPS &&
      this.distToPolyline(mid, poly) <= UV_EPS
    )
  }

  private distToPolyline(p: vec2, poly: vec2[]): number {
    let best = Number.MAX_VALUE
    for (let i = 0; i + 1 < poly.length; i++) {
      const a = poly[i]
      const b = poly[i + 1]
      if (!a || !b) continue
      const abx = b.x - a.x
      const aby = b.y - a.y
      const l2 = abx * abx + aby * aby
      let t = l2 > 0 ? ((p.x - a.x) * abx + (p.y - a.y) * aby) / l2 : 0
      t = Math.max(0, Math.min(1, t))
      const cx = a.x + abx * t - p.x
      const cy = a.y + aby * t - p.y
      best = Math.min(best, Math.sqrt(cx * cx + cy * cy))
    }
    return best
  }

  private applyDetourState(): void {
    const style = this.detourAsRoute ? this.routeStyle() : this.streetStyle()
    for (const seg of this.detourSegs) this.styleSegment(seg, style)
    for (const seg of this.detourCasingSegs) seg.so.enabled = this.detourAsRoute
    for (let i = 0; i < this.routeSegs.length; i++) {
      const hideOnClosed = this.detourAsRoute && this.routeOnClosed[i] === true
      this.routeSegs[i].so.enabled = !hideOnClosed
      if (this.routeCasingSegs[i]) this.routeCasingSegs[i].so.enabled = !hideOnClosed
    }
  }

  private placeHotel(hotel: vec2, label: string): void {
    const p = this.toLocal(hotel.x, hotel.y)
    const z = Z_HOTEL * LAYER_Z
    this.setLocalXYZ(this.hotelSO, p.x, p.y, z)
    this.hotelSO.enabled = this.hotelImg !== null

    // Label above the marker, or below it when the marker is near the top edge.
    const offset = HOTEL_ICON_CM / 2 + HOTEL_LABEL_GAP_CM + HOTEL_LABEL_H_CM / 2
    const above = p.y + offset + HOTEL_LABEL_H_CM / 2 <= MAP_H / 2
    const halfW = HOTEL_LABEL_W_CM / 2
    const lx = Math.max(-MAP_W / 2 + halfW, Math.min(MAP_W / 2 - halfW, p.x))
    const ly = this.hotelImg !== null ? p.y + (above ? offset : -offset) : p.y
    this.hotelText.text = label
    const labelSO = this.hotelText.getSceneObject()
    this.setLocalXYZ(labelSO, lx, ly, z)
    labelSO.enabled = true
  }

  private moveDot(u: number, v: number): void {
    this.dotUV = new vec2(u, v)
    if (!this.dotHost) return
    const p = this.toLocal(u, v)
    this.setLocalXYZ(this.dotHost, p.x, p.y, Z_DOT * LAYER_Z)
  }

  // ─── Opacity / animation ─────────────────────────────────────────────────

  private baseOpacity(): number {
    const m = this.mapOpacity
    if (m > 0 && m <= 1) return m
    if (m > 1) return 1
    if (!this.warnedOpacity) {
      this.warnedOpacity = true
      print(`[TaxiTranslatorRouteMapUI] mapOpacity=${m} is not usable - using ${DEFAULT_MAP_OPACITY}.`)
    }
    return DEFAULT_MAP_OPACITY
  }

  private applyOpacity(): void {
    if (!this.built) return
    const op = this.baseOpacity() * this.fadeFactor
    const pools = [this.sideSegs, this.closedSegs, this.detourCasingSegs, this.detourSegs, this.routeCasingSegs, this.routeSegs]
    for (const pool of pools) {
      for (const seg of pool) seg.rr.opacity = seg.baseAlpha * op
    }
    if (this.backingRR) this.backingRR.opacity = this.fadeFactor
    if (this.coreRR) this.coreRR.opacity = op
    if (this.ringRR) this.ringRR.opacity = op
    if (this.haloRR) this.haloRR.opacity = DOT_HALO_ALPHA * this.pulseAlpha * op
    if (this.hotelImg) this.hotelImg.mainPass.baseColor = new vec4(1, 1, 1, op)
    if (this.hotelText) this.hotelText.textFill.color = new vec4(LIGHT_TEXT.r, LIGHT_TEXT.g, LIGHT_TEXT.b, op)
  }

  private onUpdate(): void {
    const dt = getDeltaTime()
    // Route draws itself segment by segment (about 1 s), casing with it.
    if (this.drawT >= 0) {
      this.drawT += dt
      const n = this.routeSegs.length
      for (let i = 0; i < n; i++) {
        const k = Math.max(0.001, Math.min(1, (this.drawT / 1.0) * n - i))
        for (const pool of [this.routeSegs, this.routeCasingSegs]) {
          const seg = pool[i]
          if (seg && !isNull(seg.so)) seg.so.getTransform().setLocalScale(new vec3(k, 1, 1))
        }
      }
      if (this.drawT >= 1.0) this.drawT = -1
    }

    // Gentle halo pulse (scale + alpha).
    this.pulseT = (this.pulseT + dt) % PULSE_PERIOD_S
    const s = Math.sin((this.pulseT / PULSE_PERIOD_S) * Math.PI * 2)
    const scale = 1 + PULSE_SCALE_AMPLITUDE * s
    this.haloSO.getTransform().setLocalScale(new vec3(scale, scale, 1))
    this.pulseAlpha = 1 - PULSE_ALPHA_AMPLITUDE * 0.5 * (1 - s)

    if (this.fading) {
      this.fadeElapsed += dt
      const dur = this.fadeSeconds > 0 ? this.fadeSeconds : 0.001
      this.fadeFactor = Math.max(0, 1 - this.fadeElapsed / dur)
      this.applyOpacity()
      if (this.fadeFactor <= 0) this.finishFade()
    } else if (this.haloRR) {
      this.haloRR.opacity = DOT_HALO_ALPHA * this.pulseAlpha * this.baseOpacity() * this.fadeFactor
    }
  }

  private finishFade(): void {
    this.fading = false
    this.fadeElapsed = 0
    this.fadeFactor = 0
    this.applyOpacity()
    this.visibleRequested = false
    this.sceneObject.enabled = false
    const callbacks = this.fadeCallbacks
    this.fadeCallbacks = []
    for (const cb of callbacks) this.safeCall(cb)
  }

  private safeCall(cb: () => void): void {
    try {
      cb()
    } catch (e) {
      print(`[TaxiTranslatorRouteMapUI] fadeOut onDone threw: ${e}`)
    }
  }
}
