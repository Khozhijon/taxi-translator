/**
 * TaxiTranslatorSeatRecenter
 * Owns: the pose of its own SceneObject ("CameraRig"), the parent of "Camera Object".
 * Why: the whole taxi is authored around a fixed passenger eye. On Spectacles tracking
 *      starts at the origin, and Lens Studio's Interactive Preview spawns the camera
 *      wherever the chosen preview scene puts it (the "Plane" scene: 22 cm back, pitched
 *      12 deg down), so Reset used to show the wrong part of the cabin.
 * How: a few frames after the Lens starts, the tracked camera's local position is read and
 *      the rig is placed so the eye lands on seatEye: rigPos = seatEye - rot * tracked.
 *      Head movement after that is untouched (it is applied on top of the fixed offset).
 * Framing (first person, back-right seat): the SPECS view is narrow (about 27 x 36.6 deg: +-13.5 x +-18.3), so the
 *      rig also sets the start view direction (a small yaw left, toward the driver, and a
 *      pitch down, toward the knees), cancelling the tracked start rotation. The view then holds the driver, the windshield
 *      text and the passenger's own knees on the rear bench. The seat controls
 *      (SeatControls root) use the same point and rotation so the buttons stay in reach.
 * Must not: touch UI, flow or timings.
 */
@component
export class TaxiTranslatorSeatRecenter extends BaseScriptComponent {
  @input
  @hint("Tracked camera (child of this rig)")
  cameraObject!: SceneObject;

  @input
  @hint("Intended seated eye position in world space (cm)")
  seatEye: vec3 = new vec3(30, 12, 140);

  @input
  @hint("View yaw at start in degrees (+ turns the view left); applied whatever the start pose")
  seatYawDeg: number = 4;

  @input
  @hint("View pitch at start in degrees (- tilts the view down); applied whatever the start pose")
  seatPitchDeg: number = -14;

  @input
  @hint("Only recentre when the start position is further than this from the seat (cm)")
  tolerance: number = 1;

  private frames = 0;
  private done = false;

  onAwake(): void {
    this.createEvent("UpdateEvent").bind(() => this.tryRecenter());
  }

  /**
   * Real ride (v19): there is no virtual cabin to line up with, so the rig keeps the tracking
   * frame level (gravity up, no seat yaw/pitch) and only moves the eye onto seatEye. A tilted
   * rig would make the head-following HUD roll when I turn my head. Applies at once and wins
   * over the delayed seat framing.
   */
  public setRealRide(): void {
    this.done = true;
    if (!this.cameraObject) return;
    const tracked = this.cameraObject.getTransform().getLocalPosition();
    this.getTransform().setLocalRotation(quat.quatIdentity());
    this.getTransform().setLocalPosition(this.seatEye.sub(tracked));
    print(`[TaxiTranslatorSeatRecenter] Real ride: level rig, eye at ${this.seatEye}`);
  }

  private tryRecenter(): void {
    if (this.done || !this.cameraObject) return;
    // wait until device tracking has written its first poses
    if (++this.frames < 3) return;
    this.done = true;
    const tracked = this.cameraObject.getTransform().getLocalPosition();
    const trackedRot = this.cameraObject.getTransform().getLocalRotation();
    const d2r = Math.PI / 180;
    const view = quat
      .angleAxis(this.seatYawDeg * d2r, vec3.up())
      .multiply(quat.angleAxis(this.seatPitchDeg * d2r, vec3.right()));
    // Rig rotation so the camera's start orientation becomes exactly `view`, whatever pose
    // the preview spawned (or kept) the camera in; head motion after that adds on top.
    const rot = view.multiply(trackedRot.invert());
    const offset = this.seatEye.sub(rot.multiplyVec3(tracked));
    if (offset.length < this.tolerance && rot.w > 0.99999) {
      this.getTransform().setLocalPosition(vec3.zero());
      return;
    }
    this.getTransform().setLocalRotation(rot);
    this.getTransform().setLocalPosition(offset);
    print(
      `[TaxiTranslatorSeatRecenter] camera started at ${tracked}; rig offset ${offset}, yaw ${this.seatYawDeg}, pitch ${this.seatPitchDeg}`
    );
  }
}
