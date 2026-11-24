/**
 * TaxiTranslatorRouteData — route map geometry + ride timing (plain TS, no component).
 *
 * Owns: normalized (u,v) polylines (0..1, origin bottom-left of the 140x70 cm map) for
 *       the main route, the detour W->D1->D2->R, the closed segment W->R, side
 *       streets, the hotel point; the ride path (leg A start->W, detour, leg C R->hotel)
 *       with its timing fractions (8/9/7 s of the 24 s ride), and ridePointAt().
 * Inputs: none.
 * Must not: touch the scene or any UI module.
 */

export const MAP_WIDTH_CM = 140;
export const MAP_HEIGHT_CM = 70;

const START = new vec2(0.4, 0.06);
const W = new vec2(0.4, 0.4);
const D1 = new vec2(0.22, 0.4);
const D2 = new vec2(0.22, 0.68);
const R = new vec2(0.4, 0.68);
const C1 = new vec2(0.62, 0.68);
const C2 = new vec2(0.62, 0.86);
export const HOTEL = new vec2(0.82, 0.86);

/** Bold route as originally planned: start -> W -> (closed) R -> hotel. */
export const MAIN_ROUTE: vec2[] = [START, W, R, C1, C2, HOTEL];
/** The driver's wrong turn: W -> D1 -> D2 -> R (rejoins the route at R). */
export const DETOUR: vec2[] = [W, D1, D2, R];
/** The street the driver avoided (closed for an event). */
export const CLOSED_SEGMENT: vec2[] = [W, R];
/** Thin semi-transparent background grid. */
export const SIDE_STREETS: vec2[][] = [
    [new vec2(0.04, 0.22), new vec2(0.96, 0.22)],
    [new vec2(0.04, 0.54), new vec2(0.96, 0.54)],
    [new vec2(0.04, 0.86), new vec2(0.6, 0.86)],
    [new vec2(0.1, 0.05), new vec2(0.1, 0.95)],
    [new vec2(0.62, 0.05), new vec2(0.62, 0.68)],
    [new vec2(0.8, 0.05), new vec2(0.8, 0.95)],
    [new vec2(0.4, 0.68), new vec2(0.4, 0.95)],
    [new vec2(0.9, 0.3), new vec2(0.96, 0.3)],
];

/** Ride timing fractions (legs 8 / 9 / 7 of a 24 s ride). */
export const LEG_A_FRACTION = 8 / 24;
export const LEG_DETOUR_FRACTION = 9 / 24;
export const LEG_C_FRACTION = 7 / 24;
/** Ride progress at W (dot leaves the bold route). */
export const RIDE_PROGRESS_AT_W = LEG_A_FRACTION;
/** Ride progress at R (detour rejoins the route). */
export const RIDE_PROGRESS_AT_R = LEG_A_FRACTION + LEG_DETOUR_FRACTION;

/** Arc-length parameterised polyline in map space (aspect-correct 140x70). */
export class Polyline {
    private readonly pts: vec2[];
    private readonly cum: number[] = [0];
    readonly length: number;

    constructor(pts: vec2[]) {
        this.pts = pts;
        let total = 0;
        for (let i = 1; i < pts.length; i++) {
            const dx = (pts[i].x - pts[i - 1].x) * MAP_WIDTH_CM;
            const dy = (pts[i].y - pts[i - 1].y) * MAP_HEIGHT_CM;
            total += Math.sqrt(dx * dx + dy * dy);
            this.cum.push(total);
        }
        this.length = total;
    }

    /** Point at normalized arc length t (0..1, clamped). */
    pointAt(t: number): vec2 {
        const n = this.pts.length;
        if (n === 0) return new vec2(0, 0);
        if (n === 1 || this.length <= 0) return new vec2(this.pts[0].x, this.pts[0].y);
        const d = Math.min(Math.max(t, 0), 1) * this.length;
        for (let i = 1; i < n; i++) {
            if (d <= this.cum[i] || i === n - 1) {
                const segLen = this.cum[i] - this.cum[i - 1];
                const f = segLen > 0 ? Math.min(Math.max((d - this.cum[i - 1]) / segLen, 0), 1) : 0;
                const a = this.pts[i - 1];
                const b = this.pts[i];
                return new vec2(a.x + (b.x - a.x) * f, a.y + (b.y - a.y) * f);
            }
        }
        const last = this.pts[n - 1];
        return new vec2(last.x, last.y);
    }
}

const LEG_A = new Polyline([START, W]);
const LEG_DETOUR = new Polyline(DETOUR);
const LEG_C = new Polyline([R, C1, C2, HOTEL]);

/** Dot position for ride progress p (0..1): leg A, then the detour, then leg C. */
export function ridePointAt(progress: number): vec2 {
    const p = Math.min(Math.max(progress, 0), 1);
    if (p < RIDE_PROGRESS_AT_W) return LEG_A.pointAt(p / LEG_A_FRACTION);
    if (p < RIDE_PROGRESS_AT_R) return LEG_DETOUR.pointAt((p - RIDE_PROGRESS_AT_W) / LEG_DETOUR_FRACTION);
    return LEG_C.pointAt((p - RIDE_PROGRESS_AT_R) / LEG_C_FRACTION);
}

/** Map scale for the fare estimate: 1 map-cm = 0.1 km (the 140 cm map spans 14 km). */
export const MAP_KM_PER_CM = 0.1;

/** Length of the planned main route (start -> hotel) in km, computed from the map geometry. */
export function mainRouteKm(): number {
    return new Polyline(MAIN_ROUTE).length * MAP_KM_PER_CM;
}

