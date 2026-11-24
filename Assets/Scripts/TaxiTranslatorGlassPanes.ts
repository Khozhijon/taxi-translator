/**
 * TaxiTranslatorGlassPanes
 * Owns: child panes it creates under its own SceneObject ("GlassPanes"): the windshield and
 *       the four side windows of the stand-in taxi cabin.
 * Why: the cabin had open holes where the glass is; the panes make the glass noticeable
 *      (a faint blue-white tint, a soft diagonal reflection band and a light edge) while the
 *      street, the driver and the windshield text stay fully visible behind / in front of it.
 * How: UIKit RoundedRectangles, alpha-blended (Normal), very low alpha; the windshield text
 *      (z = -147) sits in front of the windshield pane (z = -150.3) and draws over it.
 * Presentation only: no flow, timings, UI or tests depend on it. Stand-in for the video:
 *      on real glasses the real taxi glass is there and nothing would be drawn.
 */
import {RoundedRectangle} from "UIKit.lspkg/Scripts/Visuals/RoundedRectangle/RoundedRectangle"
import {RoundedRectBlendMode} from "UIKit.lspkg/Scripts/Visuals/RoundedRectangle/RoundedRectangleTypes"

interface PaneSpec {
  name: string
  pos: vec3
  yawDeg: number
  w: number
  h: number
}

// World cm; cabin from tools/models/taxi-cabin.json (pillars at x -61.5 / 81.5, door
// panels at x -66 / 86, B-pillars at z -62, roof y 42, door sills y -40).
const PANES: PaneSpec[] = [
  {name: "WindshieldPane", pos: new vec3(10, 1, -150.3), yawDeg: 0, w: 140, h: 72},
  {name: "SideWindowFrontL", pos: new vec3(-65.5, 0, -106), yawDeg: 90, w: 86, h: 76},
  {name: "SideWindowFrontR", pos: new vec3(85.5, 0, -106), yawDeg: -90, w: 86, h: 76},
  {name: "SideWindowRearL", pos: new vec3(-65.5, 0, -25), yawDeg: 90, w: 68, h: 76},
  {name: "SideWindowRearR", pos: new vec3(85.5, 0, -25), yawDeg: -90, w: 68, h: 76}
]

@component
export class TaxiTranslatorGlassPanes extends BaseScriptComponent {
  @input
  @hint("Glass tint alpha (0 = invisible). Keep it low so nothing behind is hidden.")
  @widget(new SliderWidget(0, 0.3, 0.01))
  tintAlpha: number = 0.07

  @input
  @hint("Reflection band alpha")
  @widget(new SliderWidget(0, 0.5, 0.01))
  reflectionAlpha: number = 0.2

  @input
  @hint("Edge highlight alpha")
  @widget(new SliderWidget(0, 1, 0.01))
  edgeAlpha: number = 0.4

  onAwake(): void {
    const root = this.getSceneObject()
    for (const p of PANES) {
      try {
        this.buildPane(root, p)
      } catch (e) {
        print(`[TaxiTranslatorGlassPanes] pane '${p.name}' failed: ${e}`)
      }
    }
  }

  private buildPane(root: SceneObject, p: PaneSpec): void {
    const so = global.scene.createSceneObject(p.name)
    so.setParent(root)
    const t = so.getTransform()
    t.setWorldPosition(p.pos)
    t.setWorldRotation(quat.angleAxis((p.yawDeg * Math.PI) / 180, vec3.up()))
    const rr = so.createComponent(RoundedRectangle.getTypeName()) as RoundedRectangle
    rr.size = new vec2(p.w, p.h)
    rr.cornerRadius = 5
    rr.blendMode = RoundedRectBlendMode.Normal
    rr.gradient = true
    const tint = new vec4(0.8, 0.9, 1.0, this.tintAlpha)
    const shine = new vec4(1, 1, 1, this.reflectionAlpha)
    rr.setBackgroundGradient({
      enabled: true,
      type: "Linear",
      start: new vec2(-1, 1),
      end: new vec2(1, -1),
      stop0: {color: new vec4(0.8, 0.9, 1.0, this.tintAlpha * 1.6), percent: 0, enabled: true},
      stop1: {color: tint, percent: 0.36, enabled: true},
      stop2: {color: shine, percent: 0.44, enabled: true},
      stop3: {color: tint, percent: 0.5, enabled: true},
      stop4: {color: new vec4(1, 1, 1, this.reflectionAlpha * 0.5), percent: 0.56, enabled: true},
      stop5: {color: tint, percent: 0.62, enabled: true},
      stop6: {color: new vec4(0.8, 0.9, 1.0, this.tintAlpha * 1.4), percent: 1, enabled: true}
    })
    rr.border = true
    rr.borderSize = 0.9
    rr.borderColor = new vec4(1, 1, 1, this.edgeAlpha)
  }
}
