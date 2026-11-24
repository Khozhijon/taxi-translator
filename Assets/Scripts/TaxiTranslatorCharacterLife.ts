/**
 * TaxiTranslatorCharacterLife — the driver's expressions and the cabin's idle life (presentation only).
 *
 * Expressions (by phase):
 *  - sly grin when he quotes €300 (quotePrice, arrivalDemand): brows down toward the snout, head tilt
 *  - guilty when caught (my polite reply, the arrival quote replay): brows up in the middle and a
 *    sweat drop sliding down his temple
 *  - belly laugh (driverLaughs): body shakes, head bobs back, brows up
 *  - he tips his cap once when I have paid (paid)
 * Idle life while driving: fingers drumming on the wheel on straights, a glance up at the mirror
 * now and then, and the tespih on the mirror swinging with the turns.
 * Reads only: TaxiTranslatorMain.state, TaxiTranslatorStreetWorld.steerDeg.
 */
import {TaxiTranslatorMain} from "./TaxiTranslatorMain"
import {TaxiTranslatorStreetWorld} from "./TaxiTranslatorStreetWorld"

const BROW = requireAsset("../Models/Lizard/LizardBrow.glb") as ObjectPrefab
const SWEAT = requireAsset("../Models/Lizard/SweatDrop.glb") as ObjectPrefab
const RECEIPT = requireAsset("../Models/Lizard/Receipt.glb") as ObjectPrefab
const D2R = Math.PI / 180

type Mood = "neutral" | "sly" | "guilty" | "laugh"

function moodFor(phase: string): Mood {
  if (phase === "quotePrice" || phase === "arrivalDemand") return "sly"
  if (phase === "reply2Reading" || phase === "reply2Playing" || phase === "quoteReplay") return "guilty"
  if (phase === "driverLaughs") return "laugh"
  return "neutral"
}

@component
export class TaxiTranslatorCharacterLife extends BaseScriptComponent {
  @input main!: TaxiTranslatorMain
  @input
  @hint("LizardCap (child of the Head bone): brows and the sweat drop hang off its frame")
  cap!: SceneObject
  @input
  @hint("The Head bone")
  head!: SceneObject
  @input
  @hint("LizardDriverMesh (shakes when he laughs)")
  body!: SceneObject
  @input
  @allowUndefined
  @hint("Tespih on the mirror (swings)")
  tespih: SceneObject
  @input
  @allowUndefined
  street: TaxiTranslatorStreetWorld
  @input
  @allowUndefined
  @hint("The passenger's eye (Camera Object): the €30 receipt flies toward it")
  eye: SceneObject

  private receipt: SceneObject | null = null
  private receiptT = -1

  /** Brow / sweat positions in the cap's local units (1 unit = cap scale; peak toward +Z). */
  @input browL: vec3 = new vec3(-6.5, -2.5, 11.5)
  @input browR: vec3 = new vec3(6.5, -2.5, 11.5)
  @input sweatAt: vec3 = new vec3(12.5, -4, 4)
  @input browScale: number = 1.6

  private brows: SceneObject[] = []
  private sweat: SceneObject | null = null
  private capBase: quat | null = null
  private bodyBase: vec3 | null = null
  private mood: Mood = "neutral"
  private moodT = 0
  private tipT = -1
  private lastPhase = ""
  private t = 0
  private nextGlance = 4
  private glanceT = -1
  private fingers: Transform[] = []
  private fingerBase: quat[] = []
  private tespihVel = 0
  private tespihAng = 0
  private lastSteer = 0

  onAwake(): void {
    this.createEvent("OnStartEvent").bind(() => this.init())
    this.createEvent("LateUpdateEvent").bind(() => this.lateUpdate())
  }

  /** Current mood (test hook). */
  public get currentMood(): string {
    return this.mood
  }

  private init(): void {
    if (this.cap) {
      for (const p of [this.browL, this.browR]) {
        const b = BROW.instantiate(this.cap)
        b.getTransform().setLocalPosition(p)
        b.getTransform().setLocalScale(vec3.one().uniformScale(this.browScale))
        this.brows.push(b)
      }
      this.sweat = SWEAT.instantiate(this.cap)
      this.sweat.getTransform().setLocalPosition(this.sweatAt)
      this.sweat.getTransform().setLocalScale(vec3.one().uniformScale(this.browScale))
      this.sweat.enabled = false
      this.capBase = this.cap.getTransform().getLocalRotation()
    }
    if (this.body) this.bodyBase = this.body.getTransform().getLocalPosition()
    // Right-hand finger bones (drumming), if the rig has them.
    for (const n of ["Index1.R", "Middle1.R", "Ring1.R", "Pinky1.R"]) {
      const so = this.find(this.getSceneObject(), n)
      if (so) {
        this.fingers.push(so.getTransform())
        this.fingerBase.push(so.getTransform().getLocalRotation())
      }
    }
  }

  private lateUpdate(): void {
    const dt = getDeltaTime()
    this.t += dt
    const phase = this.main ? this.main.state : ""
    if (phase !== this.lastPhase) {
      if (phase === "paid") {
        this.tipT = 0
        this.receiptT = 0
      }
      if (phase === "intro" && this.receipt) this.receipt.enabled = false
      this.lastPhase = phase
    }
    const m = moodFor(phase)
    if (m !== this.mood) {
      this.mood = m
      this.moodT = 0
    }
    this.moodT += dt
    this.applyBrows()
    this.applySweat()
    this.applyBody()
    this.applyCap(dt)
    this.applyIdle(dt, phase)
    this.applyReceipt(dt)
  }

  /** He hands back a €30 receipt: it flies from his hand toward me and floats low-left. */
  private applyReceipt(dt: number): void {
    if (this.receiptT < 0 || !this.eye) return
    if (!this.receipt) this.receipt = RECEIPT.instantiate(this.getSceneObject().getParent())
    this.receipt.enabled = true
    this.receiptT += dt
    const e = this.eye.getTransform()
    const from = new vec3(8, -6, -92)
    const to = e.getWorldPosition().add(e.right.uniformScale(-17)).add(e.up.uniformScale(-13)).add(e.back.uniformScale(62))
    const k = Math.min(1, this.receiptT / 1.2)
    const ease = 1 - Math.pow(1 - k, 3)
    const arc = Math.sin(Math.PI * k) * 12
    const p = vec3.lerp(from, to, ease).add(new vec3(0, arc, 0))
    const tr = this.receipt.getTransform()
    tr.setWorldPosition(p.add(new vec3(0, k >= 1 ? 0.4 * Math.sin(this.receiptT * 2) : 0, 0)))
    const face = quat.lookAt(e.getWorldPosition().sub(p).normalize(), vec3.up())
    tr.setWorldRotation(face.multiply(quat.angleAxis((1 - ease) * 540 * D2R, vec3.up())))
    tr.setWorldScale(vec3.one().uniformScale(0.9 - 0.35 * ease))
  }

  /** The receipt reached me (test hook). */
  public get receiptLanded(): boolean {
    return this.receiptT >= 1.2
  }

  private applyBrows(): void {
    if (this.brows.length < 2) return
    // Roll of each brow about the cap's forward axis; + lifts the outer end (L) / inner end (R)...
    let tilt = 0
    let lift = 0
    if (this.mood === "sly") {
      tilt = 22 // inner ends down: a scheming frown
      lift = -0.6
    } else if (this.mood === "guilty") {
      tilt = -20 // inner ends up: worried
      lift = 1.0
    } else if (this.mood === "laugh") {
      tilt = -8
      lift = 1.6 + 0.4 * Math.sin(this.t * 18)
    }
    for (let i = 0; i < 2; i++) {
      const side = i === 0 ? -1 : 1
      const base = i === 0 ? this.browL : this.browR
      const tr = this.brows[i].getTransform()
      tr.setLocalPosition(base.add(new vec3(0, lift, 0)))
      tr.setLocalRotation(quat.angleAxis(side * tilt * D2R, vec3.forward()))
    }
  }

  private applySweat(): void {
    if (!this.sweat) return
    const on = this.mood === "guilty"
    this.sweat.enabled = on
    if (!on) return
    const k = (this.moodT % 1.4) / 1.4 // slides down, then a new drop
    this.sweat.getTransform().setLocalPosition(this.sweatAt.add(new vec3(0, -4 * k, 0)))
  }

  private applyBody(): void {
    if (!this.body || !this.bodyBase) return
    if (this.mood === "laugh") {
      const a = Math.min(1, this.moodT * 3)
      const off = new vec3(0.6 * Math.sin(this.t * 23), 1.4 * Math.abs(Math.sin(this.t * 15)), 0).uniformScale(a)
      this.body.getTransform().setLocalPosition(this.bodyBase.add(off))
      if (this.head) {
        const h = this.head.getTransform()
        h.setLocalRotation(h.getLocalRotation().multiply(quat.angleAxis(-10 * a * D2R, vec3.right())))
      }
    } else {
      this.body.getTransform().setLocalPosition(this.bodyBase)
      if (this.mood === "sly" && this.head) {
        const h = this.head.getTransform()
        h.setLocalRotation(h.getLocalRotation().multiply(quat.angleAxis(8 * Math.min(1, this.moodT * 3) * D2R, vec3.forward())))
      }
    }
  }

  /** Tips the cap forward once, then back (when I have paid). */
  private applyCap(dt: number): void {
    if (!this.cap || !this.capBase) return
    if (this.tipT < 0) {
      this.cap.getTransform().setLocalRotation(this.capBase)
      return
    }
    this.tipT += dt
    const k = this.tipT / 1.0
    const a = k < 1 ? Math.sin(Math.PI * k) * 28 : 0
    this.cap.getTransform().setLocalRotation(this.capBase.multiply(quat.angleAxis(a * D2R, vec3.right())))
    if (k >= 1) this.tipT = -1
  }

  private applyIdle(dt: number, phase: string): void {
    const driving = phase === "riding" || phase === "offRoute"
    const steer = this.street ? this.street.steerDeg : 0
    // Glance up at the mirror now and then on the road.
    if (driving && this.head) {
      this.nextGlance -= dt
      if (this.nextGlance <= 0 && this.glanceT < 0) {
        this.glanceT = 0
        this.nextGlance = 6 + Math.random() * 5
      }
      if (this.glanceT >= 0) {
        this.glanceT += dt
        const k = this.glanceT / 1.1
        const a = k < 1 ? Math.sin(Math.PI * k) : 0
        const h = this.head.getTransform()
        h.setLocalRotation(h.getLocalRotation().multiply(quat.angleAxis(-14 * a * D2R, vec3.right())).multiply(quat.angleAxis(-18 * a * D2R, vec3.up())))
        if (k >= 1) this.glanceT = -1
      }
    }
    // Fingers drumming on the wheel on straights.
    const straight = driving && Math.abs(steer) < 6
    for (let i = 0; i < this.fingers.length; i++) {
      const tap = straight ? Math.max(0, Math.sin(this.t * 9 - i * 0.9)) * 22 : 0
      this.fingers[i].setLocalRotation(this.fingerBase[i].multiply(quat.angleAxis(-tap * D2R, vec3.right())))
    }
    // Tespih: damped pendulum pushed by steering changes (and a gentle sway on the road).
    if (this.tespih) {
      const dSteer = (steer - this.lastSteer) / Math.max(dt, 1e-3)
      this.lastSteer = steer
      const push = -dSteer * 0.004 + (driving ? 0.6 * Math.sin(this.t * 1.7) : 0)
      this.tespihVel += (-14 * this.tespihAng - 1.6 * this.tespihVel + push) * dt
      this.tespihAng += this.tespihVel * dt
      this.tespihAng = Math.max(-0.5, Math.min(0.5, this.tespihAng))
      this.tespih.getTransform().setLocalRotation(quat.angleAxis(this.tespihAng, vec3.forward()))
    }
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
