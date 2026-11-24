/**
 * TaxiTranslatorMeter
 * Owns: the taximeter's digits ("MeterDigits", created by TaxiTranslatorTaxiSigns). Dark "--.--"
 *       while the meter is off; once the driver switches it on (meter-off scene) it shows red
 *       euros that tick up with the ride: start fee + per-km rate x distance driven, ending at
 *       the fare estimate (about €29) at the hotel.
 * Reads only: TaxiTranslatorMain.meterOn / getRideProgress(). Presentation only.
 */
import { TaxiTranslatorMain } from "./TaxiTranslatorMain"
import { meterEuros } from "./TaxiTranslatorDialogue"
import { mainRouteKm } from "./TaxiTranslatorRouteData"

const OFF_COLOR = new vec4(0.35, 0.12, 0.08, 1)
const ON_COLOR = new vec4(1, 0.12, 0.06, 1)

@component
export class TaxiTranslatorMeter extends BaseScriptComponent {
  @input
  @hint("TaxiTranslatorMain (meter on/off + ride progress)")
  main!: TaxiTranslatorMain

  private digits: Text | null = null
  private km = mainRouteKm()
  private last = ""

  onAwake(): void {
    this.createEvent("UpdateEvent").bind(() => this.update())
  }

  /** The text the meter shows now (test hook). */
  public get reading(): string {
    return this.last
  }

  private update(): void {
    if (!this.digits) {
      const so = this.find(this.getSceneObject(), "MeterDigits")
      if (!so) return
      this.digits = so.getComponent("Component.Text") as Text
      if (!this.digits) return
    }
    const on = !!this.main && this.main.meterOn
    const text = on ? "€" + meterEuros(this.km, this.main.getRideProgress()).toFixed(2) : "--.--"
    if (text === this.last) return
    this.last = text
    this.digits.text = text
    this.digits.textFill.color = on ? ON_COLOR : OFF_COLOR
  }

  private find(root: SceneObject, name: string): SceneObject | null {
    if (root.name === name) return root
    for (let i = 0; i < root.getChildrenCount(); i++) {
      const r = this.find(root.getChild(i), name)
      if (r) return r
    }
    return null
  }
}
