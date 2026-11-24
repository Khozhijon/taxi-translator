/**
 * TaxiTranslatorStreetLife — Istanbul street life around the ride (presentation only, all self-made).
 * Spawns, in the street's own frame (child of the scrolling street, cm, X east, Z south, y 0 = road):
 *   street cats on the pavements (sitting, walking, licking a paw), a simit cart, pedestrians
 *   walking, an oncoming yellow taxi and a dolmus, a red tram crossing once ahead of the first turn,
 *   a Galata-style tower down the long eastern street, and a ferry on the Bosphorus west of the
 *   route; plus seagulls gliding high above the taxi (in the car's frame).
 * Reads only: TaxiTranslatorMain.getRideProgress(). Must not change the flow, timings or UI.
 */
import {TaxiTranslatorMain} from "./TaxiTranslatorMain"

const CAT_SIT = requireAsset("../Models/StreetLife/CatSit.glb") as ObjectPrefab
const CAT_WALK = requireAsset("../Models/StreetLife/CatWalk.glb") as ObjectPrefab
const CAT_LICK = requireAsset("../Models/StreetLife/CatLick.glb") as ObjectPrefab
const GULL = requireAsset("../Models/StreetLife/Gull.glb") as ObjectPrefab
const SIMIT = requireAsset("../Models/StreetLife/SimitCart.glb") as ObjectPrefab
const TRAM = requireAsset("../Models/StreetLife/Tram.glb") as ObjectPrefab
const TAXI = requireAsset("../Models/StreetLife/Taxi.glb") as ObjectPrefab
const DOLMUS = requireAsset("../Models/StreetLife/Dolmus.glb") as ObjectPrefab
const FERRY = requireAsset("../Models/StreetLife/Ferry.glb") as ObjectPrefab
const GALATA = requireAsset("../Models/StreetLife/GalataTower.glb") as ObjectPrefab
const PEOPLE = [
  requireAsset("../Models/StreetLife/Person1.glb") as ObjectPrefab,
  requireAsset("../Models/StreetLife/Person2.glb") as ObjectPrefab,
  requireAsset("../Models/StreetLife/Person3.glb") as ObjectPrefab,
]

const CURB = 16
const D2R = Math.PI / 180

/** Tram crossing on the first cross street (z = -8000): the eastbound lane (the taxi later drives
 *  west in the lane at z = -8210), from x -4500 to +4500, between ride progress 0.10 and 0.28
 *  (the taxi reaches the junction at 0.33). */
export const TRAM_Z = -7790
export const TRAM_FROM_X = -4500
export const TRAM_TO_X = 4500
export const TRAM_PROGRESS_START = 0.1
export const TRAM_PROGRESS_END = 0.28
/** Crossing progress 0..1 for a ride progress (<= 0 before, >= 1 after: the tram is hidden then). */
export function tramCrossing(p: number): number {
  return (p - TRAM_PROGRESS_START) / (TRAM_PROGRESS_END - TRAM_PROGRESS_START)
}

interface Mover {
  so: SceneObject
  from: vec3
  dir: vec3
  speed: number
  span: number
  t: number
  bob: number
  yaw: number
}

@component
export class TaxiTranslatorStreetLife extends BaseScriptComponent {
  @input main!: TaxiTranslatorMain
  @input
  @hint("The scrolling street geometry (StreetGeometry): street things live in its frame")
  street!: SceneObject
  @input
  @hint("The car's frame (StandIn_CarInterior): the gulls glide above the taxi")
  car!: SceneObject

  @input
  @allowUndefined
  @hint("Street-lamp glow material (Unlit_LampGlow): dim at golden hour, lit near the end of the ride")
  lampMaterial: Material

  private lampOn: vec4 | null = null
  private lampK = -1

  private movers: Mover[] = []
  private lickers: SceneObject[] = []
  private gulls: SceneObject[] = []
  private tram: SceneObject | null = null
  private ferry: SceneObject | null = null
  private t = 0

  onAwake(): void {
    this.createEvent("OnStartEvent").bind(() => this.build())
    this.createEvent("UpdateEvent").bind(() => this.update())
  }

  private put(prefab: ObjectPrefab, parent: SceneObject, pos: vec3, yawDeg: number, name: string): SceneObject {
    const so = prefab.instantiate(parent)
    so.name = name
    const tr = so.getTransform()
    tr.setLocalPosition(pos)
    tr.setLocalRotation(quat.angleAxis(yawDeg * D2R, vec3.up()))
    tr.setLocalScale(vec3.one())
    this.unbatch(so)
    return so
  }

  /** Unique negative render orders (like the street): keeps them out of shared batches that
   *  get culled as a unit while the world moves, and draws them before the cabin and UI. */
  private order = -3000
  private unbatch(root: SceneObject): void {
    const stack: SceneObject[] = [root]
    while (stack.length) {
      const so = stack.pop()!
      for (const r of so.getComponents("Component.RenderMeshVisual") as RenderMeshVisual[]) r.setRenderOrder(this.order--)
      for (let i = 0; i < so.getChildrenCount(); i++) stack.push(so.getChild(i))
    }
  }

  private mover(prefab: ObjectPrefab, from: vec3, dir: vec3, speed: number, span: number, bob: number, name: string): void {
    const yaw = Math.atan2(dir.x, dir.z) / D2R
    const so = this.put(prefab, this.street, from, yaw, name)
    this.movers.push({so, from, dir: dir.normalize(), speed, span, t: Math.random() * (span / Math.max(speed, 1)), bob, yaw})
  }

  private build(): void {
    if (!this.street) return
    const s = this.street
    // Leg A runs north (-Z) along x = 0; the taxi drives at x = +210; pavements at x = +-610.
    this.put(CAT_SIT, s, new vec3(700, CURB, -1500), -90, "Cat_Sit1")
    this.put(CAT_SIT, s, new vec3(-690, CURB, -5200), 90, "Cat_Sit2")
    this.lickers.push(this.put(CAT_LICK, s, new vec3(-700, CURB, -3600), 60, "Cat_Lick"))
    this.mover(CAT_WALK, new vec3(720, CURB, -2300), new vec3(0, 0, -1), 45, 700, 1.2, "Cat_Walk")
    this.put(SIMIT, s, new vec3(780, CURB, -3000), -90, "SimitCart")
    this.mover(PEOPLE[0], new vec3(650, CURB, -600), new vec3(0, 0, -1), 120, 2500, 3, "Pedestrian1")
    this.mover(PEOPLE[1], new vec3(-650, CURB, -4500), new vec3(0, 0, 1), 110, 2500, 3, "Pedestrian2")
    this.mover(PEOPLE[2], new vec3(640, CURB, -6200), new vec3(0, 0, 1), 125, 2500, 3, "Pedestrian3")
    // Oncoming traffic in the other lane.
    this.mover(TAXI, new vec3(-210, 0, -7800), new vec3(0, 0, 1), 650, 7600, 0, "OtherTaxi")
    this.mover(DOLMUS, new vec3(-230, 0, -7800), new vec3(0, 0, 1), 560, 7600, 0, "Dolmus")
    this.movers[this.movers.length - 1].t = 6 // the dolmus comes a few seconds after the taxi
    // Red tram on the cross street at the first turn (W = (0, -8000)); it crosses once, side-on,
    // in the far (eastbound) lane while the taxi is still on the first street, then it is gone:
    // never in the taxi's lane and never seen from behind (its back reads as a plain red wall).
    this.tram = this.put(TRAM, s, new vec3(TRAM_FROM_X, 0, TRAM_Z), 90, "Tram")
    this.tram.enabled = false
    // A Galata-style tower down the long eastern street, and a ferry on the Bosphorus to the west.
    this.put(GALATA, s, new vec3(9600, 0, -9700), 0, "GalataTower")
    this.ferry = this.put(FERRY, s, new vec3(-15200, 0, -2500), 180, "Ferry")
    // Seagulls high above the taxi (car frame).
    if (this.car) {
      for (let i = 0; i < 3; i++) {
        const g = GULL.instantiate(this.car)
        g.name = "Gull" + i
        this.unbatch(g)
        this.gulls.push(g)
      }
    }
  }

  private update(): void {
    const dt = getDeltaTime()
    this.t += dt
    this.updateLamps()
    for (const m of this.movers) {
      m.t += dt
      const d = (m.t * m.speed) % m.span
      const bob = m.bob > 0 ? Math.abs(Math.sin(m.t * 6)) * m.bob : 0
      m.so.getTransform().setLocalPosition(m.from.add(m.dir.uniformScale(d)).add(new vec3(0, bob, 0)))
    }
    // Licking cat: head/body bob.
    for (const c of this.lickers) {
      c.getTransform().setLocalRotation(quat.angleAxis(60 * D2R, vec3.up()).multiply(quat.angleAxis(Math.sin(this.t * 7) * 6 * D2R, vec3.right())))
    }
    // Tram: crosses the junction once (west to east) while the taxi approaches the first turn,
    // and is shown only during that crossing.
    if (this.tram && this.main) {
      const k = tramCrossing(this.main.getRideProgress())
      const on = k > 0 && k < 1
      if (this.tram.enabled !== on) this.tram.enabled = on
      if (on) this.tram.getTransform().setLocalPosition(new vec3(TRAM_FROM_X + (TRAM_TO_X - TRAM_FROM_X) * k, 0, TRAM_Z))
    }
    // Ferry drifts slowly along the strait.
    if (this.ferry) this.ferry.getTransform().setLocalPosition(new vec3(-15200, 0, -2500 - 120 * this.t))
    // Gulls glide in wide circles ahead of and above the taxi, banking into the turn.
    for (let i = 0; i < this.gulls.length; i++) {
      const a = this.t * 0.35 + (i * 2 * Math.PI) / 3
      const r = 900 + 250 * i
      const pos = new vec3(Math.cos(a) * r, 1500 + 200 * i + 60 * Math.sin(this.t * 0.8 + i), -3000 + Math.sin(a) * r)
      const tr = this.gulls[i].getTransform()
      tr.setLocalPosition(pos)
      const heading = Math.atan2(-Math.sin(a), Math.cos(a)) // tangent of the circle
      tr.setLocalRotation(quat.angleAxis(heading, vec3.up()).multiply(quat.angleAxis(-22 * D2R, vec3.forward())))
    }
  }

  /** Golden hour: lamps dim at first, turning on over the last quarter of the ride. */
  private updateLamps(): void {
    if (!this.lampMaterial || !this.main) return
    if (!this.lampOn) this.lampOn = this.lampMaterial.mainPass.baseColor
    const p = this.main.getRideProgress()
    const ph = this.main.state
    const end = ph === "arrived" || ph === "arrivalDemand" || ph.indexOf("4") >= 0 || ph === "quoteReplay" || ph === "driverLaughs" || ph === "paid"
    const x = end ? 1 : Math.min(1, Math.max(0, (p - 0.72) / 0.25))
    const k = Math.round((0.18 + 0.82 * x * x * (3 - 2 * x)) * 50) / 50
    if (k === this.lampK) return
    this.lampK = k
    const on = this.lampOn
    this.lampMaterial.mainPass.baseColor = new vec4(on.r * k, on.g * k, on.b * k, on.a)
  }

  /** The tram is in the scene right now (test hook). */
  public get tramVisible(): boolean {
    return !!this.tram && this.tram.enabled
  }

  /** Lamp glow level 0..1 (test hook). */
  public get lampLevel(): number {
    return this.lampK
  }
}
