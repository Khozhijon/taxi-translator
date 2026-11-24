/**
 * TaxiTranslatorPokeHand
 * Owns: the transform of the passenger's cartoon right hand ("hand", a root holding two poses:
 *       openPose = relaxed, pinchPose = thumb tip on the index tip) and which pose is shown.
 * What it does (presentation only), Apple-Vision-style indirect pinch: when a seat button is
 *       triggered, the hand rises into the lower right of the view in front of the passenger,
 *       relaxed; thumb and index tap together in the air (the button's action fires at that
 *       pinch, ~0.3 s in); the fingers open again and the hand lowers out of view (~0.8 s in
 *       all). It is hidden at rest, so it never sits over the subtitles, cards or the driver.
 *       The arm stays attached to the seated passenger: at rest "restArm" (right arm on the
 *       thigh) is shown; during the gesture it is hidden and two stretched sleeve segments run
 *       from the right shoulder to a lowered elbow to the end of the hand's sleeve (2-bone IK).
 * Used by: TaxiTranslatorSeatControlsUI (calls poke(buttonWorldPos, onPinch)).
 * Must not: change the flow; if anything is missing it calls the callback immediately.
 */
@component
export class TaxiTranslatorPokeHand extends BaseScriptComponent {
  @input
  @hint("The hand root that moves (holds the two poses)")
  hand!: SceneObject

  @input
  @hint("Relaxed pose (child of hand)")
  openPose!: SceneObject

  @input
  @hint("Pinch pose: thumb tip on the index tip (child of hand)")
  pinchPose!: SceneObject

  @input
  @hint("The passenger's eye (Camera Object)")
  eye!: SceneObject

  @input
  @hint("Where the hand pinches, relative to the eye: right, up, forward (cm)")
  pinchSpot: vec3 = new vec3(6, -11.5, 44)

  @input
  @hint("Hand size (1 = modelled size). 0.67: smaller, so it never covers the seat buttons")
  @widget(new SliderWidget(0.3, 1.2, 0.01))
  handScale: number = 0.67

  @input
  @hint("Tips the back of the hand toward (+) or away from (-) the eye so the pinch reads")
  @widget(new SliderWidget(-1.5, 1.5, 0.05))
  handTilt: number = 0

  @input
  @allowUndefined
  @hint("Right arm resting on the thigh, shown while the hand is down (optional)")
  restArm: SceneObject

  @input
  @allowUndefined
  @hint("Sleeve segment shoulder -> elbow while the hand is up (30 cm along Z, optional)")
  upperArm: SceneObject

  @input
  @allowUndefined
  @hint("Sleeve segment elbow -> hand sleeve while the hand is up (30 cm along Z, optional)")
  foreArm: SceneObject

  @input
  @hint("World position of the seated passenger's right shoulder joint (cm)")
  shoulder: vec3 = new vec3(52, -4, 154)

  @input
  @hint("Upper arm / forearm length (cm)")
  armSegmentCm: number = 27

  @input
  @hint("Seconds to raise the hand into view")
  @widget(new SliderWidget(0.05, 0.6, 0.01))
  raiseSec: number = 0.2

  @input
  @hint("Seconds the relaxed hand waits before pinching")
  @widget(new SliderWidget(0, 0.5, 0.01))
  holdSec: number = 0.1

  @input
  @hint("Seconds the fingers stay pinched")
  @widget(new SliderWidget(0.05, 0.5, 0.01))
  pinchSec: number = 0.16

  @input
  @hint("Seconds to lower the hand out of view")
  @widget(new SliderWidget(0.1, 1, 0.01))
  lowerSec: number = 0.3

  private t = -1
  private onPinch: (() => void) | null = null
  private pinched = false

  onAwake(): void {
    if (this.hand) {
      const k = this.handScale > 0 ? this.handScale : 1
      this.hand.getTransform().setLocalScale(new vec3(k, k, k))
      this.hand.enabled = false
    }
    this.showPose(false)
    this.showArmUp(false)
    this.createEvent("UpdateEvent").bind(() => this.update())
  }

  /** True while a gesture is in flight (the seat controls ignore other presses meanwhile). */
  public get busy(): boolean {
    return this.t >= 0
  }

  public poke(_target: vec3, onPinch: () => void): void {
    if (!this.hand || !this.eye) {
      onPinch()
      return
    }
    if (this.onPinch && !this.pinched) this.onPinch() // never drop a pending press
    this.onPinch = onPinch
    this.pinched = false
    this.t = 0
    this.showPose(false)
    this.hand.enabled = true
    this.showArmUp(true)
    this.place(0)
  }

  private update(): void {
    if (this.t < 0) return
    this.t += getDeltaTime()
    const tPinch = this.raiseSec + this.holdSec
    const tOpen = tPinch + this.pinchSec
    const tEnd = tOpen + this.lowerSec
    if (this.t < this.raiseSec) {
      const k = this.t / this.raiseSec
      this.place(1 - Math.pow(1 - k, 3))
    } else if (this.t < tOpen) {
      this.place(1)
      if (this.t >= tPinch && !this.pinched) {
        this.pinched = true
        this.showPose(true)
        const cb = this.onPinch
        this.onPinch = null
        if (cb) cb()
      }
    } else if (this.t < tEnd) {
      this.showPose(false)
      const k = (this.t - tOpen) / this.lowerSec
      this.place(1 - k * k)
    } else {
      this.t = -1
      this.hand.enabled = false
      this.showPose(false)
      this.showArmUp(false)
    }
  }

  private showPose(pinch: boolean): void {
    if (this.openPose) this.openPose.enabled = !pinch
    if (this.pinchPose) this.pinchPose.enabled = pinch
  }

  private showArmUp(up: boolean): void {
    if (this.restArm) this.restArm.enabled = !up
    if (this.upperArm) this.upperArm.enabled = up
    if (this.foreArm) this.foreArm.enabled = up
  }

  /** Stretches a 30 cm sleeve segment between two world points. */
  private span(seg: SceneObject, a: vec3, b: vec3, up: vec3): void {
    const d = b.sub(a)
    const len = d.length
    if (len < 0.01) return
    const tr = seg.getTransform()
    tr.setWorldPosition(a.add(b).uniformScale(0.5))
    tr.setWorldRotation(quat.lookAt(d.uniformScale(1 / len), up))
    // Thinner sleeve toward the (smaller) hand; +6 cm overlap at the shoulder and elbow.
    const w = 0.5 + 0.5 * (this.handScale > 0 ? this.handScale : 1)
    tr.setLocalScale(new vec3(w, w, (len + 6) / 30))
  }

  /** Shoulder -> elbow -> end of the hand's sleeve; the elbow drops down and out (2-bone IK). */
  private placeArm(): void {
    if (!this.upperArm || !this.foreArm) return
    const sleeveEnd = this.hand.getTransform().getWorldTransform().multiplyPoint(new vec3(0, -0.4, -22))
    const s = this.shoulder
    const d = sleeveEnd.sub(s)
    const dist = Math.max(d.length, 0.01)
    const axis = d.uniformScale(1 / dist)
    const L = this.armSegmentCm
    const half = Math.min(dist / 2, L * 0.999)
    const h = Math.sqrt(L * L - half * half)
    // Pole: down and slightly outward (+X, the door side), made perpendicular to the arm axis.
    const pole0 = new vec3(0.35, -1, 0.1)
    let pole = pole0.sub(axis.uniformScale(pole0.dot(axis)))
    pole = pole.length > 0.001 ? pole.normalize() : vec3.down()
    const elbow = s.add(axis.uniformScale(half)).add(pole.uniformScale(h))
    const side = new vec3(1, 0, 0)
    this.span(this.upperArm, s, elbow, side.cross(elbow.sub(s)).normalize())
    this.span(this.foreArm, elbow, sleeveEnd, side.cross(sleeveEnd.sub(elbow)).normalize())
  }

  /** a = 0 below the view, 1 at the pinch spot in the lower right of the view. */
  private place(a: number): void {
    const e = this.eye.getTransform()
    const fwd = e.back // the camera looks along its local -Z
    const at = (r: number, u: number, f: number) =>
      e.getWorldPosition().add(e.right.uniformScale(r)).add(e.up.uniformScale(u)).add(fwd.uniformScale(f))
    const s = this.pinchSpot
    const p = vec3.lerp(at(s.x + 6, s.y - 30, s.z - 12), at(s.x, s.y, s.z), a)
    // Fingers point left (a little ahead), back of the hand up: the thumb-to-index ring on the
    // index side faces the eye, so the gap and the pinch contact read clearly. It sits low in the
    // view, under the seat buttons, with the sleeve running off to the lower right.
    const dir = e.right.uniformScale(-0.85).add(fwd.uniformScale(0.45)).add(e.up.uniformScale(0.1)).normalize()
    const handUp = e.up.add(fwd.uniformScale(-this.handTilt)).normalize()
    const tr = this.hand.getTransform()
    tr.setWorldPosition(p)
    tr.setWorldRotation(quat.lookAt(dir, handUp))
    this.placeArm()
  }
}
