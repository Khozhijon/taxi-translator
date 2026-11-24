/**
 * TaxiTranslatorTaxiSigns
 * Owns: the lettering on the taxi details it creates under its own SceneObject: "TAXI" on the
 *       dashboard light, the meter's LED digits (the meter is off: "--.--", the driver never
 *       starts it, which is part of the scam), and the header of the driver's licence card.
 * Presentation only; no flow, timings, UI or tests depend on it. Positions match
 * tools/models/taxi_rear_details.py (world cm). Font: Montserrat ExtraBold (UIKitHelpers.applyUiFont).
 */
import {applyUiFont, emCmToTextSize} from "./UIKitHelpers"

interface SignSpec {
  name: string
  text: string
  pos: vec3
  emCm: number
  color: vec4
  w: number
  h: number
}

const SIGNS: SignSpec[] = [
  {name: "TaxiLightText", text: "TAXI", pos: new vec3(-2, -25.6, -146.8), emCm: 5.2, color: new vec4(0.08, 0.07, 0.05, 1), w: 24, h: 8},
  {name: "MeterDigits", text: "--.--", pos: new vec3(30, -27.3, -139.4), emCm: 2.8, color: new vec4(1, 0.55, 0.3, 1), w: 12, h: 3.6},
  {name: "LicenceHeader", text: "TAKSİ", pos: new vec3(40, -50, -56.0), emCm: 1.9, color: new vec4(0.08, 0.07, 0.05, 1), w: 20, h: 2.6}
]

@component
export class TaxiTranslatorTaxiSigns extends BaseScriptComponent {
  onAwake(): void {
    const root = this.getSceneObject()
    for (const s of SIGNS) {
      const so = global.scene.createSceneObject(s.name)
      so.setParent(root)
      so.getTransform().setWorldPosition(s.pos)
      const t = so.createComponent("Component.Text") as Text
      applyUiFont(t)
      t.text = s.text
      t.size = emCmToTextSize(s.emCm)
      t.weight = 700
      t.depthTest = true
      t.horizontalAlignment = HorizontalAlignment.Center
      t.verticalAlignment = VerticalAlignment.Center
      t.horizontalOverflow = HorizontalOverflow.Shrink
      t.textFill.color = s.color
      t.layoutRect = Rect.create(-s.w / 2, s.w / 2, -s.h / 2, s.h / 2)
    }
  }
}
