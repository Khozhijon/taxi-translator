/**
 * TaxiTranslatorDriverArmPose
 * Owns: a LateUpdate "hands on the wheel" pose for the lizard driver model (Quaternius
 *       "Dino", CC0) on top of its Idle animation. Purely visual.
 * How: after the AnimationPlayer has posed the skeleton, each arm is re-aimed in world
 *      space: the upper arm toward an elbow point, the lower arm toward a grip point on
 *      the steering wheel rim. The grip points are given in the LizardDriver's local
 *      frame, then captured in the steering wheel's frame, so the hands turn with the wheel
 *      (TaxiTranslatorSteering turns it through the ride's corners).
 *      The pose fades out as the driver turns away from the road (talking to the
 *      passenger), where the plain Idle animation reads better.
 * Must not: touch game state, UI, audio, or the LizardDriver transform.
 * Lives on: LizardDriverMesh (child of LizardDriver). Bones are found by name.
 */
@component
export class TaxiTranslatorDriverArmPose extends BaseScriptComponent {
  @input
  @hint("Left-hand grip on the wheel rim, in LizardDriver local cm (+Z = toward the road)")
  leftGrip: vec3 = new vec3(15, 60, 27)

  @input
  @hint("Right-hand grip on the wheel rim, in LizardDriver local cm")
  rightGrip: vec3 = new vec3(-15, 60, 27)

  @input
  @allowUndefined
  @hint("Steering wheel mesh (turns with the ride); the grips follow it once captured")
  wheel: SceneObject

  @input
  @hint("Elbow drop below the shoulder-grip midpoint (cm)")
  elbowDrop: number = 7

  @input
  @hint("Elbow push outward from the body (cm)")
  elbowOut: number = 5

  private driver: Transform | null = null
  private arms: {upper: Transform; lower: Transform; hand: Transform; grip: () => vec3; side: number; onWheel: vec3 | null}[] = []

  onAwake(): void {
    this.createEvent("OnStartEvent").bind(() => this.init())
    this.createEvent("LateUpdateEvent").bind(() => this.apply())
  }

  private init(): void {
    const parent = this.getSceneObject().getParent()
    this.driver = parent ? parent.getTransform() : null
    const find = (name: string): Transform | null => {
      const stack: SceneObject[] = [this.getSceneObject()]
      while (stack.length) {
        const so = stack.pop()!
        if (so.name === name) return so.getTransform()
        for (let i = 0; i < so.getChildrenCount(); i++) stack.push(so.getChild(i))
      }
      return null
    }
    for (const [s, side, grip] of [
      ["L", 1, () => this.leftGrip],
      ["R", -1, () => this.rightGrip],
    ] as [string, number, () => vec3][]) {
      const upper = find("UpperArm." + s)
      const lower = find("LowerArm." + s)
      const hand = find("Middle1." + s)
      if (upper && lower && hand) this.arms.push({upper, lower, hand, grip, side, onWheel: null})
    }
    if (!this.driver || this.arms.length === 0) print("[TaxiTranslatorDriverArmPose] bones not found; pose off")
  }

  private apply(): void {
    if (!this.driver || this.arms.length === 0) return
    const dt = this.driver.getWorldTransform()
    // 1 while facing the road (driver forward ~ world -Z), 0 once turned >~60 deg away.
    const fwd = this.driver.forward // engine forward = local +Z in world space
    const facing = -fwd.z
    const w = Math.max(0, Math.min(1, (facing - 0.5) / 0.4))
    if (w <= 0.001) return
    const right = this.driver.right
    const down = new vec3(0, -1, 0)
    const wheelT = this.wheel ? this.wheel.getTransform() : null
    for (const a of this.arms) {
      // Grip in the wheel's frame, captured once while facing the road with the wheel straight,
      // so the hands then turn with the wheel.
      if (wheelT && !a.onWheel && facing > 0.97) {
        a.onWheel = wheelT.getInvertedWorldTransform().multiplyPoint(dt.multiplyPoint(a.grip()))
      }
      const gripW = wheelT && a.onWheel ? wheelT.getWorldTransform().multiplyPoint(a.onWheel) : dt.multiplyPoint(a.grip())
      const shoulder = a.upper.getWorldPosition()
      // side: +1 = model's left. Driver local +X maps to the model's left when it faces the road.
      const outward = right.uniformScale(a.side)
      const elbowT = shoulder.add(gripW).uniformScale(0.5).add(down.uniformScale(this.elbowDrop)).add(outward.uniformScale(this.elbowOut))
      this.aim(a.upper, a.lower.getWorldPosition(), shoulder, elbowT, w)
      this.aim(a.lower, a.hand.getWorldPosition(), a.lower.getWorldPosition(), gripW, w)
    }
  }

  private aim(bone: Transform, childPos: vec3, pivot: vec3, target: vec3, w: number): void {
    const cur = childPos.sub(pivot)
    const want = target.sub(pivot)
    if (cur.length < 1e-4 || want.length < 1e-4) return
    let q = quat.rotationFromTo(cur.normalize(), want.normalize())
    if (w < 1) q = quat.slerp(quat.quatIdentity(), q, w)
    bone.setWorldRotation(q.multiply(bone.getWorldRotation()))
  }
}
