/**
 * TaxiTranslatorRealRideHud — Real ride only (v19): the HUD as a body-locked panel with lazy
 * follow, the Real-ride card layout, and the driver's voice position. Plain class owned by
 * TaxiTranslatorMain (not a component); Rehearse never creates it.
 *
 * Follow: the HUD roots (WindshieldUI, RouteMap, SeatControls) are re-parented under one
 * "RealRideHud" object. Its frame sits at the (smoothed) head position and keeps its own
 * yaw/pitch: small head movements leave it where it is; when the head stays turned more than
 * YAW_DEADZONE_DEG (or tilted more than PITCH_DEADZONE_DEG) for DWELL_S, it re-centres smoothly
 * on the gaze. A short glance out of the window (< DWELL_S) does not move it. When new content
 * appears (nudge(): a phase change) while I look more than NUDGE_DEG away, it re-centres at
 * once, so new text arrives where I am looking. It never stays world-fixed behind me.
 *
 * Authoring frame: every HUD child keeps its authored world pose, read as if seen from the
 * rehearsal seat eye (SEAT_EYE) looking level along -Z. The HUD frame maps that eye onto my
 * head, so an angle in the authored frame is the same angle from my gaze in Real ride.
 *
 * Reads only the camera pose; must not change the flow, timings or Rehearse.
 */

const D2R = Math.PI / 180

/** The rehearsal seat eye the HUD is authored around (TaxiTranslatorSeatRecenter.seatEye). */
export const SEAT_EYE = new vec3(30, 12, 140)
/** Real ride: cards float this far from the eye (closer than the 2.9 m windshield: larger text). */
export const REAL_RIDE_HUD_DISTANCE_CM = 180
/** Lazy follow (head yaw / pitch away from the HUD centre before it re-centres). */
export const YAW_DEADZONE_DEG = 25
export const PITCH_DEADZONE_DEG = 10
/** Turned away at least this long before it follows (glances out of the window do not count). */
export const DWELL_S = 0.45
/** New content re-centres the HUD at once when I look at least this far away. */
export const NUDGE_DEG = 8
/** Smoothing time constants: re-centre turn, and the head-position follow (damps bumps). */
export const RECENTRE_TAU_S = 0.22
export const POSITION_TAU_S = 0.18
/** The HUD stays between these pitches (looking down at a phone does not drag it into my lap). */
export const PITCH_MIN_DEG = -22
export const PITCH_MAX_DEG = 8

/**
 * The driver's seat as seen from the rear-right passenger seat: about 1.2 m ahead and 0.5 m to
 * the left, at head height (in my start heading, yaw only).
 */
export const DRIVER_VOICE_OFFSET = new vec3(-50, 0, -120)

/**
 * Real-ride card layout: angular centre (deg from the gaze; x right, y up) and scale x the
 * authored scale, at REAL_RIDE_HUD_DISTANCE_CM. Upper band only (the real driver's face and the
 * road stay clear; nothing in the lower centre); subtitles sit up-left, toward the driver.
 * Checked against the SPECS view by DC13: about 27 deg wide (+-26.5 cm at 110 cm, the Lens
 * Studio Specs placement guide) x 36.6 deg tall (the SPECS 27 camera's vertical FOV).
 */
export interface HudSlot {
    x: number
    /** Top edge for the Real-ride text cards; centre for ClockHud. */
    y: number
    /** Absolute scale of the surface root (Rehearse authors them at 1.1 to 2). */
    s: number
}

/**
 * v19b layout (Snap Spectacles design guidance: content near the centre, inside margins; angles
 * from the display boresight = the camera's forward). Real-ride text cards are anchored at
 * their TOP edge; their height follows their text.
 *  - centre, a little below the boresight: subtitles / my phrase (speaker tag, Turkish small);
 *  - upper right: the alert column (WARNING, Paid, tips, arrival, recap, then the fare card /
 *    quote / ride log under it), stacked by the Windshield at runtime;
 *  - upper left: "Demo script", clock, taximeter readout, the map;
 *  - lower right: the button panel, one fixed spot (TaxiTranslatorSeatControlsUI).
 */
export const REAL_RIDE_LAYOUT: { [surface: string]: HudSlot } = {
    SubtitlePanel: { x: 0, y: -0.6, s: 1 },
    PhrasePanel: { x: 0, y: -0.6, s: 1 },
    DemoScriptTag: { x: -7.6, y: 15.0, s: 1 },
    ClockHud: { x: -8.4, y: 11.2, s: 1.2 },
    MeterHudCard: { x: -7.4, y: 9.2, s: 1 },
}
/** The alert column (upper right), top-down; only the visible members are stacked. */
export const REAL_RIDE_COLUMN = {
    x: 5.5,
    top: 14.2,
    gap: 0.6,
    widthCm: 48,
    members: [
        "WarningBanner", "PaidCard", "TipCard", "ArrivalReminderCard", "LearnCard",
        "ScamExplanationCard", "QuoteCard", "RideLogCard",
    ],
}

/**
 * Type sizes as cap heights (deg) at the HUD distance. Floor: Google's AI-glasses guidance,
 * body text >= 0.7-0.9 deg cap height (Snap gives no minimum). Montserrat ExtraBold's cap
 * height is 0.70 em, so em (cm) = D * tan(cap) / 0.70.
 */
export const CAP_HEIGHT_EM = 0.7
export const TEXT_FLOOR_CAP_DEG = 0.7
export const RR_CAP_DEG = { head: 1.1, big: 0.95, sub: 0.85, body: 0.8, small: 0.72 }
export function emForCapDeg(capDeg: number, d: number = REAL_RIDE_HUD_DISTANCE_CM): number {
    return (d * Math.tan(capDeg * D2R)) / CAP_HEIGHT_EM
}
export function capDegForEm(emCm: number, d: number): number {
    return Math.atan((emCm * CAP_HEIGHT_EM) / d) / D2R
}
/** Real ride: the recap replaces Paid + ride log after this long (they don't fit together). */
export const REAL_RIDE_RECAP_DELAY_S = 6

/** Half-angles of the SPECS view used by the layout and DC13 (deg). */
export const SPECS_HALF_FOV_X_DEG = 13.5
export const SPECS_HALF_FOV_Y_DEG = 18.3

/** The route-map panel (its own root, centre-anchored): upper left, under the taximeter. */
export const REAL_RIDE_MAP: HudSlot = { x: -7.3, y: 2.3, s: 0.2 }

/** Position in the authored frame for an angular slot at distance d. */
export function slotPosition(slot: HudSlot, d: number = REAL_RIDE_HUD_DISTANCE_CM): vec3 {
    return SEAT_EYE.add(new vec3(d * Math.tan(slot.x * D2R), d * Math.tan(slot.y * D2R), -d))
}

function wrapDeg(a: number): number {
    let x = a % 360
    if (x > 180) x -= 360
    if (x < -180) x += 360
    return x
}

/** Yaw (deg, + = turned left) and pitch (deg, + = up) of a camera's look direction. */
export function lookAngles(cam: Transform): { yaw: number; pitch: number } {
    const look = cam.back // a camera looks down its -Z
    const yaw = Math.atan2(-look.x, -look.z) / D2R
    const pitch = Math.asin(Math.max(-1, Math.min(1, look.y))) / D2R
    return { yaw, pitch }
}

export class TaxiTranslatorRealRideHud {
    readonly root: SceneObject
    private readonly cam: Transform
    private readonly children: SceneObject[]
    private yaw = 0
    private pitch = 0
    private pos: vec3
    private yawOut = 0
    private pitchOut = 0
    private yawFollow = false
    private pitchFollow = false
    private nudged = false
    private recentres = 0

    constructor(camera: SceneObject, children: SceneObject[]) {
        this.cam = camera.getTransform()
        this.children = children.filter((c) => !!c)
        this.root = global.scene.createSceneObject("RealRideHud")
        // Identity first, so each child's local pose == its authored world pose after re-parenting.
        for (const c of this.children) {
            const t = c.getTransform()
            const p = t.getWorldPosition()
            const r = t.getWorldRotation()
            const s = t.getWorldScale()
            c.setParent(this.root)
            t.setLocalPosition(p)
            t.setLocalRotation(r)
            t.setLocalScale(s)
        }
        const a = lookAngles(this.cam)
        this.yaw = a.yaw
        this.pitch = Math.max(PITCH_MIN_DEG, Math.min(PITCH_MAX_DEG, a.pitch))
        this.pos = this.cam.getWorldPosition()
        this.apply()
    }

    /** New content is about to show: re-centre now if I am looking elsewhere. */
    nudge(): void {
        this.nudged = true
    }

    update(dt: number): void {
        if (dt <= 0) return
        const a = lookAngles(this.cam)
        const dYaw = wrapDeg(a.yaw - this.yaw)
        const targetPitch = Math.max(PITCH_MIN_DEG, Math.min(PITCH_MAX_DEG, a.pitch))
        const dPitch = targetPitch - this.pitch
        const nudge = this.nudged
        this.nudged = false

        this.yawOut = Math.abs(dYaw) > YAW_DEADZONE_DEG ? this.yawOut + dt : 0
        if (!this.yawFollow && (this.yawOut >= DWELL_S || (nudge && Math.abs(dYaw) > NUDGE_DEG))) {
            this.yawFollow = true
            this.recentres++
        }
        this.pitchOut = Math.abs(dPitch) > PITCH_DEADZONE_DEG ? this.pitchOut + dt : 0
        if (!this.pitchFollow && (this.pitchOut >= DWELL_S || (nudge && Math.abs(dPitch) > NUDGE_DEG))) this.pitchFollow = true

        const k = 1 - Math.exp(-dt / RECENTRE_TAU_S)
        if (this.yawFollow) {
            this.yaw = wrapDeg(this.yaw + dYaw * k)
            if (Math.abs(wrapDeg(a.yaw - this.yaw)) < 0.3) this.yawFollow = false
        }
        if (this.pitchFollow) {
            this.pitch += dPitch * k
            if (Math.abs(targetPitch - this.pitch) < 0.3) this.pitchFollow = false
        }
        const kp = 1 - Math.exp(-dt / POSITION_TAU_S)
        this.pos = vec3.lerp(this.pos, this.cam.getWorldPosition(), kp)
        this.apply()
    }

    private apply(): void {
        const rot = quat.angleAxis(this.yaw * D2R, vec3.up()).multiply(quat.angleAxis(this.pitch * D2R, vec3.right()))
        const t = this.root.getTransform()
        t.setWorldRotation(rot)
        t.setWorldPosition(this.pos.sub(rot.multiplyVec3(SEAT_EYE)))
    }

    /** World position of a point authored in the HUD frame (e.g. for checks). */
    toWorld(authored: vec3): vec3 {
        return this.root.getTransform().getWorldTransform().multiplyPoint(authored)
    }

    /** Head yaw away from the HUD centre, deg (test hook). */
    get yawOffsetDeg(): number {
        return wrapDeg(lookAngles(this.cam).yaw - this.yaw)
    }

    get hudYawDeg(): number {
        return this.yaw
    }

    get hudPitchDeg(): number {
        return this.pitch
    }

    /** How many times the HUD has re-centred on a head turn (test hook). */
    get recentreCount(): number {
        return this.recentres
    }

    get following(): boolean {
        return this.yawFollow || this.pitchFollow
    }
}

/** World position for the driver's voice: front-left of the head, in its yaw-only heading. */
export function driverVoicePosition(camera: SceneObject): vec3 {
    const t = camera.getTransform()
    const yaw = lookAngles(t).yaw
    return t.getWorldPosition().add(quat.angleAxis(yaw * D2R, vec3.up()).multiplyVec3(DRIVER_VOICE_OFFSET))
}
