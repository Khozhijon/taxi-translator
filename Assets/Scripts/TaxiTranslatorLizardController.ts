/**
 * TaxiTranslatorLizardController
 * Owns: the local pose of its own SceneObject ("LizardDriver") — tweening between
 *       "road" and "talk" facings; when talking he also slides and leans right, peeking
 *       around his headrest at the back-right passenger — plus a subtle talking bob.
 * @inputs: roadYawDeg, talkYawDeg, turnSeconds (numbers, Inspector sliders).
 * Must not: touch UI, audio or game state; use AnimationPlayer/AnimationMixer or any
 *           clip calls (animation_available=false — static placeholder GLB).
 * Lifecycle: onAwake only binds events. Public methods are safe to call from another
 *            component's OnStart (base pose is captured lazily on first use).
 */
@component
export class TaxiTranslatorLizardController extends BaseScriptComponent {
  @input
  @hint("Local yaw (deg) when facing the road (-Z)")
  @widget(new SliderWidget(0, 360, 1))
  roadYawDeg: number = 180;

  @input
  @hint("Local yaw (deg) when turned toward the rear passenger")
  @widget(new SliderWidget(0, 180, 1))
  talkYawDeg: number = 70;

  @input
  @hint("Seconds for a road/talk turn tween")
  @widget(new SliderWidget(0.1, 2, 0.05))
  turnSeconds: number = 0.6;

  @input
  @hint("While turned to talk: slide toward the back-right passenger (cm, +X)")
  @widget(new SliderWidget(0, 20, 0.5))
  leanCm: number = 7;

  @input
  @hint("While turned to talk: lean the upper body to the right from the hips (deg), as if peeking around the headrest")
  @widget(new SliderWidget(0, 25, 0.5))
  leanDeg: number = 9;

  private static readonly BOB_AMPLITUDE_CM = 0.8;
  private static readonly BOB_HZ = 2.2;
  private static readonly BOB_RELEASE_S = 0.2;

  private initialized = false;
  private basePos: vec3 = vec3.zero();
  private currentYaw = 0;
  private fromYaw = 0;
  private targetYaw = 0;
  private tweenT = 1; // 0..1, 1 = idle
  private talking = false;
  private bobTime = 0;
  private bobOffset = 0;

  onAwake(): void {
    this.createEvent("OnStartEvent").bind(() => this.ensureInit());
    this.createEvent("UpdateEvent").bind(() => this.onUpdate());
  }

  turnToUser(): void {
    this.startTween(this.talkYawDeg);
  }

  turnToRoad(): void {
    this.startTween(this.roadYawDeg);
  }

  snapToRoad(): void {
    this.ensureInit();
    this.currentYaw = this.fromYaw = this.targetYaw = this.roadYawDeg;
    this.tweenT = 1;
    this.applyYaw(this.currentYaw);
    this.talking = false;
    this.bobTime = 0;
    this.bobOffset = 0;
    this.applyBob();
  }

  setTalking(talking: boolean): void {
    this.ensureInit();
    if (talking && !this.talking) this.bobTime = 0;
    this.talking = talking;
  }

  isFacingUser(): boolean {
    return this.targetYaw === this.talkYawDeg;
  }

  private ensureInit(): void {
    if (this.initialized) return;
    this.initialized = true;
    this.basePos = this.getTransform().getLocalPosition();
    this.currentYaw = this.fromYaw = this.targetYaw = this.roadYawDeg;
    this.applyYaw(this.currentYaw);
  }

  private startTween(yawDeg: number): void {
    this.ensureInit();
    this.fromYaw = this.currentYaw;
    this.targetYaw = yawDeg;
    this.tweenT = 0;
  }

  private onUpdate(): void {
    if (!this.initialized) return;
    const dt = getDeltaTime();

    if (this.tweenT < 1) {
      this.tweenT = Math.min(1, this.tweenT + dt / Math.max(0.01, this.turnSeconds));
      const s = this.tweenT * this.tweenT * (3 - 2 * this.tweenT); // smoothstep
      this.currentYaw = this.fromYaw + (this.targetYaw - this.fromYaw) * s;
      this.applyYaw(this.currentYaw);
    }

    const A = TaxiTranslatorLizardController.BOB_AMPLITUDE_CM;
    if (this.talking) {
      this.bobTime += dt;
      this.bobOffset = A * Math.abs(Math.sin(this.bobTime * Math.PI * 2 * TaxiTranslatorLizardController.BOB_HZ));
      this.applyBob();
    } else if (this.bobOffset !== 0) {
      const step = (A / TaxiTranslatorLizardController.BOB_RELEASE_S) * dt;
      this.bobOffset = this.bobOffset > step ? this.bobOffset - step : 0;
      this.applyBob();
    }
  }

  /** 0 in the driving pose, 1 when fully turned toward the passenger. */
  private talkBlend(): number {
    const span = this.talkYawDeg - this.roadYawDeg;
    if (Math.abs(span) < 1e-3) return 0;
    return Math.max(0, Math.min(1, (this.currentYaw - this.roadYawDeg) / span));
  }

  private applyYaw(yawDeg: number): void {
    const k = this.talkBlend();
    // Lean right (toward +X, the back-right passenger) from the hips, then the turn.
    const lean = quat.angleAxis(-this.leanDeg * k * MathUtils.DegToRad, vec3.forward());
    this.getTransform().setLocalRotation(lean.multiply(quat.fromEulerAngles(0, yawDeg * MathUtils.DegToRad, 0)));
    this.applyBob();
  }

  private applyBob(): void {
    const b = this.basePos;
    const k = this.initialized ? this.talkBlend() : 0;
    this.getTransform().setLocalPosition(new vec3(b.x + this.leanCm * k, b.y + this.bobOffset, b.z));
  }
}
