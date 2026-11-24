/**
 * TaxiTranslatorStreetWorld
 * Owns: the transform of its own SceneObject ("StreetWorld") and of the street geometry
 *       child, so the virtual street outside the taxi moves past the car in step with the
 *       ride: it scrolls while the dot moves, stops when the ride pauses (alert), turns when
 *       the route turns (incl. the scripted wrong turn at W) and ends at the hotel.
 * How: the street (Assets/Models/Street/TaxiStreet.glb, built by tools/models/street_world.js)
 *      is laid out along the ride path: the three map legs of TaxiTranslatorRouteData at a
 *      constant SPEED, so distance = progress * TOTAL. Each frame the car pose on that path
 *      (with rounded corners) is computed and the world is placed as its inverse around
 *      the car anchor.
 * Reads only: TaxiTranslatorMain.getRideProgress(). Must not change the flow, timings or UI.
 */
import { TaxiTranslatorMain } from "./TaxiTranslatorMain";
import { DETOUR, LEG_A_FRACTION, LEG_C_FRACTION, LEG_DETOUR_FRACTION, MAIN_ROUTE, MAP_HEIGHT_CM, MAP_WIDTH_CM } from "./TaxiTranslatorRouteData";

// Keep in sync with tools/models/street_world.js
const SPEED_CM_PER_RIDE_SECOND = 1000;
const RIDE_SECONDS_AT_BUILD = 24;

@component
export class TaxiTranslatorStreetWorld extends BaseScriptComponent {
  @input
  @hint("TaxiTranslatorMain (ride progress source)")
  main!: TaxiTranslatorMain;

  @input
  @hint("The street geometry (instance of TaxiStreet.glb), child of this object")
  street!: SceneObject;

  @input
  @hint("Point under the taxi that rides on the path (world cm): car centre at road height")
  anchor: vec3 = new vec3(10, -150, -60);

  @input
  @hint("How far right of the road centre line the taxi drives (cm)")
  laneOffset: number = 210;

  @input
  @hint("Corner radius of the turns (cm)")
  cornerRadius: number = 500;

  /** Steering-wheel angle in degrees (+ = left turn), from the ride's heading change. */
  public steerDeg = 0;
  // Ride feel (gentle): road bob while moving, a small nose-dip when the taxi stops.
  private feelT = 0;
  private lastProg = 0;
  private moving = 0;
  private brake = 0;
  private lastTheta: number | null = null;

  private wps: vec2[] = [];
  private cum: number[] = [];
  private total = 0;

  onAwake(): void {
    this.unbatchStreet();
    this.buildPath();
    this.createEvent("UpdateEvent").bind(() => this.apply());
    this.apply();
  }

  /**
   * Lens Studio's scene material batcher groups same-shader visuals into one batched draw
   * and culls the group as a unit; with the street moving around the camera the whole
   * batch vanished about 60 m into the ride (after the wrong turn the view was empty).
   * A unique render order per street mesh keeps each one out of shared batches; the
   * orders are negative so the street still draws before the cabin and the UI.
   */
  private unbatchStreet(): void {
    if (!this.street) return;
    // Negative and unique: the opaque street draws before the cabin and the windshield UI
    // (UI text and panels do not write depth, so anything drawn after them covers them).
    let order = -1000;
    const stack: SceneObject[] = [this.street];
    while (stack.length) {
      const so = stack.pop()!;
      const rmvs = so.getComponents("Component.RenderMeshVisual") as RenderMeshVisual[];
      for (const rmv of rmvs) rmv.setRenderOrder(order++);
      for (let i = 0; i < so.getChildrenCount(); i++) stack.push(so.getChild(i));
    }
  }

  private buildPath(): void {
    const START = MAIN_ROUTE[0];
    const legs: { pts: vec2[]; frac: number }[] = [
      { pts: [START, DETOUR[0]], frac: LEG_A_FRACTION },
      { pts: DETOUR, frac: LEG_DETOUR_FRACTION },
      { pts: [DETOUR[DETOUR.length - 1], MAIN_ROUTE[3], MAIN_ROUTE[4], MAIN_ROUTE[5]], frac: LEG_C_FRACTION },
    ];
    const raw: vec2[] = [new vec2(0, 0)];
    for (const leg of legs) {
      const segs: { du: number; dv: number; len: number }[] = [];
      let legLen = 0;
      for (let i = 1; i < leg.pts.length; i++) {
        const du = (leg.pts[i].x - leg.pts[i - 1].x) * MAP_WIDTH_CM;
        const dv = (leg.pts[i].y - leg.pts[i - 1].y) * MAP_HEIGHT_CM;
        const len = Math.sqrt(du * du + dv * dv);
        segs.push({ du, dv, len });
        legLen += len;
      }
      for (const s of segs) {
        if (s.len <= 0) continue;
        const dist = ((leg.frac * RIDE_SECONDS_AT_BUILD * s.len) / legLen) * SPEED_CM_PER_RIDE_SECOND;
        const last = raw[raw.length - 1];
        // map +u = east = world +X, map +v = north = world -Z (stored as vec2(x, z))
        raw.push(new vec2(last.x + (s.du / s.len) * dist, last.y - (s.dv / s.len) * dist));
      }
    }
    // drop collinear points
    this.wps = [raw[0]];
    for (let i = 1; i < raw.length - 1; i++) {
      const a = this.wps[this.wps.length - 1], b = raw[i], c = raw[i + 1];
      const cross = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
      if (Math.abs(cross) > 1e-3) this.wps.push(b);
    }
    this.wps.push(raw[raw.length - 1]);
    this.cum = [0];
    for (let i = 1; i < this.wps.length; i++) {
      this.cum.push(this.cum[i - 1] + this.wps[i].distance(this.wps[i - 1]));
    }
    this.total = this.cum[this.cum.length - 1];
  }

  private dirOf(i: number): vec2 {
    const d = this.wps[i + 1].sub(this.wps[i]);
    return d.normalize();
  }

  /** Car pose on the path at distance s: position (x, z) and heading direction. */
  private poseAt(s: number): { p: vec2; d: vec2 } {
    s = Math.min(Math.max(s, 0), this.total);
    const n = this.wps.length;
    const r = this.cornerRadius;
    for (let i = 1; i < n - 1; i++) {
      if (Math.abs(s - this.cum[i]) < r) {
        const a = this.dirOf(i - 1), b = this.dirOf(i);
        const f = (s - (this.cum[i] - r)) / (2 * r);
        const phi = (f * Math.PI) / 2;
        const p0 = this.wps[i].sub(a.uniformScale(r));
        const center = p0.add(b.uniformScale(r));
        const p = center.sub(b.uniformScale(r * Math.cos(phi))).add(a.uniformScale(r * Math.sin(phi)));
        const d = a.uniformScale(Math.cos(phi)).add(b.uniformScale(Math.sin(phi))).normalize();
        return { p, d };
      }
    }
    let i = 1;
    while (i < n - 1 && s > this.cum[i]) i++;
    const d = this.dirOf(i - 1);
    return { p: this.wps[i - 1].add(d.uniformScale(s - this.cum[i - 1])), d };
  }

  /** Heading rate (deg/s) -> wheel angle, smoothed; 0 when the taxi drives straight or waits. */
  private updateSteer(theta: number): void {
    const dt = getDeltaTime();
    let rate = 0;
    if (this.lastTheta !== null && dt > 1e-4) {
      let dTheta = theta - this.lastTheta;
      while (dTheta > Math.PI) dTheta -= 2 * Math.PI;
      while (dTheta < -Math.PI) dTheta += 2 * Math.PI;
      rate = (dTheta * 180) / Math.PI / dt;
    }
    this.lastTheta = theta;
    const target = Math.max(-150, Math.min(150, rate * 1.1));
    this.steerDeg += (target - this.steerDeg) * Math.min(1, 5 * Math.max(dt, 0));
  }

  private apply(): void {
    if (!this.street || this.total <= 0) return;
    let progress = 0;
    try {
      progress = this.main ? this.main.getRideProgress() : 0;
    } catch (e) {
      progress = 0;
    }
    const { p, d } = this.poseAt(progress * this.total);
    // heading angle: direction (dx, dz) = rotY(theta) * (0, 0, -1)
    const theta = Math.atan2(-d.x, -d.y);
    this.updateSteer(theta);
    const right = new vec2(-d.y, d.x); // right of travel (north -> east)
    const car = p.add(right.uniformScale(this.laneOffset));
    const t = this.getTransform();
    // Ride feel: the world (not the cabin, not the UI) bobs a few millimetres over bumps while
    // moving, and dips ~0.6 deg when the taxi stops (we lean forward). Kept tiny on purpose.
    const dt = Math.max(getDeltaTime(), 1e-4);
    this.feelT += dt;
    const v = Math.abs(progress - this.lastProg) / dt;
    this.lastProg = progress;
    const wasMoving = this.moving;
    this.moving += ((v > 1e-4 ? 1 : 0) - this.moving) * Math.min(1, dt * 4);
    if (wasMoving > 0.6 && this.moving <= 0.6) this.brake = 1;
    this.brake = Math.max(0, this.brake - dt * 1.6);
    const bob = this.moving * (0.35 * Math.sin(this.feelT * 11.3) + 0.25 * Math.max(0, Math.sin(this.feelT * 2.7)) * Math.sin(this.feelT * 23));
    const dip = Math.sin(Math.min(1, 1 - this.brake) * Math.PI) * this.brake * 0.6;
    t.setWorldPosition(this.anchor.add(new vec3(0, -bob, 0)));
    t.setWorldRotation(quat.angleAxis(dip * Math.PI / 180, vec3.right()).multiply(quat.angleAxis(-theta, vec3.up())));
    this.street.getTransform().setLocalPosition(new vec3(-car.x, 0, -car.y));
  }
}
