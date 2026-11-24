/**
 * DC13 (v19) — Real ride in a real taxi: voice direction, the lazy-follow HUD and the layout.
 *  - The camera rig is level (no Rehearse seat pitch), so turning my head never rolls the HUD.
 *  - The driver's Turkish voice plays from his seat: front-left, about 1.2 m ahead and 0.5 m
 *    left of my start heading. In-ear lines stay on the non-spatial (centred) channel.
 *  - The HUD is body-locked with lazy follow (head turns simulated by turning the camera rig
 *    about the eye): a 15 deg turn leaves it put; a 0.25 s glance to 40 deg leaves it put; a held
 *    40 deg turn re-centres it on my gaze (it never stays behind me), and turning back
 *    re-centres it again; new content (a phase change) re-centres it at once when I look 15 deg
 *    away.
 *  - Every frame of a full Real ride: each visible card, panel, the map and the buttons lie
 *    inside the SPECS view (+-13.5 x +-18.3 deg from the HUD centre), no two visible ones
 *    overlap, nothing sits in the lower centre, and every visible text is bright at full alpha.
 *  - WARNING and the fare card sit in the upper part (WARNING above the fare card).
 *  - The persistent "Demo script" tag is up through the ride; max two cards at once still holds.
 */
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {sleep, waitUntil} from "Leaf.lspkg/Utils/common/Utils"
import {TaxiKit} from "./TaxiTestKit"
import {
  SEAT_EYE,
  SPECS_HALF_FOV_X_DEG,
  SPECS_HALF_FOV_Y_DEG,
  TEXT_FLOOR_CAP_DEG,
  TaxiTranslatorRealRideHud,
  capDegForEm,
} from "../Scripts/TaxiTranslatorRealRideHud"
import {RECAP_FOOTER} from "../Scripts/TaxiTranslatorDialogue"

const D2R = Math.PI / 180
const SURFACES = [
  "SubtitlePanel", "PhrasePanel", "WarningBanner", "ScamExplanationCard", "ClockHud",
  "ArrivalReminderCard", "QuoteCard", "PaidCard", "RideLogCard", "LearnCard", "TipCard",
  "ScoreCard", "MeterHudCard", "DemoScriptTag",
]
/** Text-size floor checked on these (Real-ride cards + the clock). */
const FLOOR_SURFACES = SURFACES.concat([])
/** Nothing below this (deg): "nothing sits at the very bottom edge". */
const BOTTOM_MARGIN_DEG = -16.5
/** The buttons in each group (their labels are checked against the text floor too). */
const GROUP_BUTTONS: {[group: string]: string[]} = {
  SpeakButton: ["SpeakButton"],
  ReplyChoiceRow: ["ReadItMyselfButton", "PlayItAloudButton"],
  WrongTurnActions: ["ItsFineButton", "WrongTurnSpeakButton"],
}
/** Button groups and their size (cm, before the group's own scale). */
const BUTTON_GROUPS: {[name: string]: vec2} = {
  SpeakButton: new vec2(12, 7),
  ReplyChoiceRow: new vec2(26, 7),
  WrongTurnActions: new vec2(26, 7),
}
/** Route map panel incl. its backing margin (local cm before the root's scale). */
const MAP_HALF = new vec2(73, 38)
const FOV_TOL = 0.3
const OVERLAP_TOL = 0.2

interface Rect {
  name: string
  x0: number
  x1: number
  y0: number
  y1: number
}

function rectOf(name: string, corners: vec3[], inv: mat4, eye: vec3): Rect | null {
  if (corners.length < 4) return null
  let x0 = 1e9
  let x1 = -1e9
  let y0 = 1e9
  let y1 = -1e9
  for (const c of corners) {
    const d = inv.multiplyPoint(c).sub(eye)
    const ax = Math.atan2(d.x, -d.z) / D2R
    const ay = Math.atan2(d.y, -d.z) / D2R
    x0 = Math.min(x0, ax)
    x1 = Math.max(x1, ax)
    y0 = Math.min(y0, ay)
    y1 = Math.max(y1, ay)
  }
  return {name, x0, x1, y0, y1}
}

function corners(so: SceneObject, hw: number, hh: number): vec3[] {
  const m = so.getTransform().getWorldTransform()
  return [new vec3(-hw, -hh, 0), new vec3(hw, -hh, 0), new vec3(hw, hh, 0), new vec3(-hw, hh, 0)].map((p) => m.multiplyPoint(p))
}

/** Turn my head by turning the camera rig about the eye (yaw, deg; + = left). */
function turnHead(rig: Transform, cam: Transform, deg: number): void {
  const pivot = cam.getWorldPosition()
  const q = quat.angleAxis(deg * D2R, vec3.up())
  rig.setWorldRotation(q.multiply(rig.getWorldRotation()))
  rig.setWorldPosition(pivot.add(q.multiplyVec3(rig.getWorldPosition().sub(pivot))))
}

@component
export class TaxiDC13RealRideHudScenario extends Scenario {
  private k: TaxiKit | null = null
  private problems: {[msg: string]: boolean} = {}
  private tagFrames = 0
  /** Frames with a karaoke highlight in a Real-ride text (shows the markup check ran). */
  private richFrames = 0
  private frames = 0
  /** The button panel's right edge / centre height (HUD frame, deg) seen over the ride. */
  private panelRight: number[] = []
  private panelY: number[] = []
  private minCap = 99
  private minCapAt = ""

  /** Visible HUD rectangles in the HUD frame (deg from its centre). */
  private visibleRects(hud: TaxiTranslatorRealRideHud): Rect[] {
    const k = this.k!
    const w = k.main.windshieldUI
    const inv = hud.root.getTransform().getInvertedWorldTransform()
    const out: Rect[] = []
    for (const n of SURFACES) {
      if (!k.visible(n) || w.isAppearing(n)) continue // skip the 0.3 s fly-in overshoot
      const r = rectOf(n, w.getSurfaceCorners(n), inv, SEAT_EYE)
      if (r) out.push(r)
    }
    if (k.visible("RouteMap")) {
      const r = rectOf("RouteMap", corners(k.obj("RouteMap"), MAP_HALF.x, MAP_HALF.y), inv, SEAT_EYE)
      if (r) out.push(r)
    }
    for (const n in BUTTON_GROUPS) {
      if (!k.visible(n)) continue
      const r = rectOf(n, corners(k.obj(n), BUTTON_GROUPS[n].x / 2, BUTTON_GROUPS[n].y / 2), inv, SEAT_EYE)
      if (r) out.push(r)
    }
    return out
  }

  private check(): void {
    const k = this.k
    if (!k || !k.main.realRide) return
    const hud = k.main.realRideHud
    if (!hud) return
    this.frames++
    const phase = k.main.state
    const rects = this.visibleRects(hud)
    for (const r of rects) {
      if (r.x0 < -SPECS_HALF_FOV_X_DEG - FOV_TOL || r.x1 > SPECS_HALF_FOV_X_DEG + FOV_TOL || r.y0 < -SPECS_HALF_FOV_Y_DEG - FOV_TOL || r.y1 > SPECS_HALF_FOV_Y_DEG + FOV_TOL) {
        this.problems[`${phase}: ${r.name} outside the SPECS view (${r.x0.toFixed(1)}..${r.x1.toFixed(1)}, ${r.y0.toFixed(1)}..${r.y1.toFixed(1)})`] = true
      }
      if (r.y0 < BOTTOM_MARGIN_DEG) this.problems[`${phase}: ${r.name} at the bottom edge (${r.y0.toFixed(1)})`] = true
      if (BUTTON_GROUPS[r.name] !== undefined) {
        this.panelRight.push(r.x1)
        this.panelY.push((r.y0 + r.y1) / 2)
      }
    }
    // Text-size floor: cap height of every visible Real-ride text (and the clock).
    const w = k.main.windshieldUI
    const camPos = k.obj("Camera Object").getTransform().getWorldPosition()
    // Button labels (v19b: short labels, larger).
    const seat = k.main.seatControlsUI
    for (const g in GROUP_BUTTONS) {
      if (!k.visible(g)) continue
      for (const b of GROUP_BUTTONS[g]) {
        const lab = seat.getButtonLabel(b)
        if (!lab || !lab.text) continue
        const bt = k.obj(b).getTransform()
        const cap = capDegForEm(lab.em * bt.getWorldScale().x, bt.getWorldPosition().distance(camPos))
        if (cap < this.minCap) {
          this.minCap = cap
          this.minCapAt = `${b} "${lab.text}" ${cap.toFixed(2)} deg`
        }
      }
    }
    for (const n of FLOOR_SURFACES.concat(["ClockHud"])) {
      if (!k.visible(n) || w.isAppearing(n)) continue
      const so = k.obj(n).getTransform()
      const dist = so.getWorldPosition().distance(camPos)
      for (const u of w.getRealRideTextEms(n)) {
        if (!u.text) continue
        const cap = capDegForEm(u.em * so.getWorldScale().x, dist)
        if (cap < this.minCap) {
          this.minCap = cap
          this.minCapAt = `${n} "${u.text.substring(0, 24)}" ${cap.toFixed(2)} deg`
        }
      }
    }
    for (let i = 0; i < rects.length; i++) {
      for (let j = i + 1; j < rects.length; j++) {
        const a = rects[i]
        const b = rects[j]
        const ox = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)
        const oy = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0)
        if (ox > OVERLAP_TOL && oy > OVERLAP_TOL) this.problems[`${phase}: ${a.name} overlaps ${b.name}`] = true
      }
    }
    // Readability: every visible text bright (some channel ~1) at full alpha.
    for (const n of SURFACES) {
      if (!k.visible(n)) continue
      const cols = k.main.windshieldUI.getTextColors(n)
      const names = k.main.windshieldUI.getTextNames(n)
      for (let i = 0; i < cols.length; i++) {
        const c = cols[i]
        if (c.a < 0.99 || Math.max(c.r, c.g, c.b) < 0.9) this.problems[`${phase}: dim text ${names[i]} on ${n} (${c})`] = true
      }
    }
    // v20: karaoke markup must render as colour, never as raw "<color=...>" text.
    for (const n of SURFACES) {
      if (!k.visible(n)) continue
      const raw = w.getRawMarkupTexts(n)
      if (raw.length > 0) this.problems[`${phase}: raw markup on ${n}: ${raw[0].substring(0, 30)}`] = true
      if (w.countRichTexts(n) > 0) this.richFrames++
    }
    if (k.visible("DemoScriptTag")) this.tagFrames++
  }

  async run(): Promise<void> {
    const k = new TaxiKit(this)
    this.k = k
    k.realRide = true
    k.main.fastVoice = true
    k.main.rideSpeed = 4
    this.createEvent("LateUpdateEvent").bind(() => this.check())

    await k.waitPhase("awaitSpeak1", 10000)
    const hud = k.main.realRideHud
    expect(hud !== null, "Real-ride HUD follow is set up").toBe(true)
    const cam = k.obj("Camera Object").getTransform()
    const rig = k.obj("CameraRig").getTransform()
    // Level tracking frame (gravity up): otherwise a head turn would roll the HUD.
    expect(rig.up.dot(vec3.up()) > 0.9999, "camera rig level in Real ride: up " + rig.up).toBe(true)

    // 1. Driver's voice: front-left of my start heading; in-ear lines stay centred.
    expect(k.main.audio.driverVoiceParent, "driver voice anchor").toBe("RealRideVoiceAnchor")
    const vp = k.main.driverVoiceWorldPosition!
    const rel = quat.angleAxis(-hud!.hudYawDeg * D2R, vec3.up()).multiplyVec3(vp.sub(cam.getWorldPosition()))
    expect(rel.x < -40 && rel.x > -60, "voice 0.5 m to the left: " + rel).toBe(true)
    expect(rel.z < -110 && rel.z > -130, "voice 1.2 m ahead: " + rel).toBe(true)
    expect(Math.abs(rel.y) < 15, "voice at head height: " + rel).toBe(true)
    const inEar = k.obj("VoiceAudio").getComponent("Component.AudioComponent") as AudioComponent
    expect(inEar.spatialAudio.enabled, "in-ear channel stays non-spatial (head-locked, centred)").toBe(false)

    // Subtitles: centred a little below the boresight, with the speaker and the Turkish original.
    await sleep(400)
    const subLines = k.main.windshieldUI.getRealRideLines("SubtitlePanel")
    expect(subLines[0], "speaker tag").toBe("DRIVER")
    expect(subLines.length === 3 && subLines[1].indexOf("Nereye") === 0, "Turkish original small above the English: " + subLines.join(" / ")).toBe(true)
    const subRect = this.visibleRects(hud!).filter((r) => r.name === "SubtitlePanel")[0]
    expect(!!subRect && Math.abs((subRect.x0 + subRect.x1) / 2) < 1 && subRect.y1 < 0 && subRect.y1 > -2, "subtitles centred, just below the boresight").toBe(true)

    // 2. Lazy follow (after the phase change has been seen: new content re-centres on its own).
    await sleep(500)
    const yaw0 = hud!.hudYawDeg
    const n0 = hud!.recentreCount
    turnHead(rig, cam, 15)
    await sleep(1000)
    expect(Math.abs(hud!.hudYawDeg - yaw0) < 1, "a 15 deg turn leaves the HUD put").toBe(true)
    turnHead(rig, cam, 25) // glance to 40 deg and back within 0.25 s
    await sleep(250)
    turnHead(rig, cam, -25)
    await sleep(800)
    expect(hud!.recentreCount, "a short glance does not move the HUD").toBe(n0)
    turnHead(rig, cam, 25) // hold at 40 deg
    await sleep(100)
    const tagAway = rectOf("tag", k.main.windshieldUI.getSurfaceCorners("DemoScriptTag"), cam.getInvertedWorldTransform(), vec3.zero())!
    expect(tagAway.x0 > SPECS_HALF_FOV_X_DEG, "HUD not head-locked: out of view right after the turn (" + tagAway.x0.toFixed(1) + ")").toBe(true)
    await sleep(2200)
    expect(hud!.recentreCount, "held 40 deg turn re-centres once").toBe(n0 + 1)
    expect(Math.abs(hud!.yawOffsetDeg) < 3, "HUD centred on the gaze: " + hud!.yawOffsetDeg.toFixed(1)).toBe(true)
    const tagBack = rectOf("tag", k.main.windshieldUI.getSurfaceCorners("DemoScriptTag"), cam.getInvertedWorldTransform(), vec3.zero())!
    expect(tagBack.x1 < SPECS_HALF_FOV_X_DEG && tagBack.x0 > -SPECS_HALF_FOV_X_DEG, `re-centred HUD in view (tag ${tagBack.x0.toFixed(1)}..${tagBack.x1.toFixed(1)})`).toBe(true)
    turnHead(rig, cam, -40) // look ahead again
    await sleep(2200) // dwell 0.45 s + the smooth turn down to 0.3 deg
    expect(hud!.recentreCount, "turning back re-centres again").toBe(n0 + 2)
    expect(Math.abs(hud!.yawOffsetDeg) < 3, "back on the gaze: " + hud!.yawOffsetDeg.toFixed(1)).toBe(true)

    // 3. New content arrives where I look: a 15 deg turn, then a phase change re-centres now.
    turnHead(rig, cam, 15)
    await sleep(300)
    expect(Math.abs(hud!.yawOffsetDeg) > 12, "still put before new content").toBe(true)
    await k.pinchAndAdvance("SpeakButton", "awaitSpeak1")
    await sleep(1000)
    expect(Math.abs(hud!.yawOffsetDeg) < 3, "new content re-centred the HUD: " + hud!.yawOffsetDeg.toFixed(1)).toBe(true)

    // Short Real-ride labels.
    expect(k.main.seatControlsUI.getButtonLabel("ReadItMyselfButton")!.text, "short label").toBe("Read")
    expect(k.main.seatControlsUI.getButtonLabel("PlayItAloudButton")!.text, "short label").toBe("Play")

    // 4. Price: WARNING and the fare card in the upper part, WARNING above the fare card.
    await k.pinchAndAdvance("ReadItMyselfButton", "chooseReply1")
    await k.waitPhase("awaitSpeak2", 15000)
    await sleep(600) // let the cards finish flying in
    const rects = this.visibleRects(hud!)
    const warn = rects.filter((r) => r.name === "WarningBanner")[0]
    const fare = rects.filter((r) => r.name === "ScamExplanationCard")[0]
    expect(!!warn && !!fare, "WARNING and fare card up").toBe(true)
    expect(warn.y0 >= fare.y1 && fare.y0 > -0.6, `WARNING (${warn.y0.toFixed(1)}..) above the fare card (${fare.y0.toFixed(1)}..${fare.y1.toFixed(1)}), both upper`).toBe(true)
    expect((warn.x0 + warn.x1) / 2 > 2, "alerts in the upper right").toBe(true)
    const fareLines = k.main.windshieldUI.getRealRideLines("ScamExplanationCard")
    expect(fareLines.length, "fare card: three lines").toBe(3)
    expect(fareLines[0].indexOf("Fair \u2248 €") === 0 && fareLines[1] === "Asked €300" && fareLines[2] === "Sample data", "fare lines: " + fareLines.join(" / ")).toBe(true)
    await waitUntil(() => k.main.windshieldUI.stampShown, 3000)
    await sleep(300)
    expect(k.main.windshieldUI.stampInsideWarning(), "x10 stamp inside the WARNING card").toBe(true)

    // 5. The rest of the ride (as DC12), with the per-frame checks running.
    await k.pinchAndAdvance("SpeakButton", "awaitSpeak2")
    await k.pinchAndAdvance("PlayItAloudButton", "chooseReply2")
    await k.waitPhase("awaitSpeak5", 20000)
    await k.pinchAndAdvance("SpeakButton", "awaitSpeak5")
    await k.pinchAndAdvance("PlayItAloudButton", "chooseReply5")
    await k.waitPhase("wrongTurnAlert", 20000)
    await k.pinchAndAdvance("ItsFineButton", "wrongTurnAlert")
    await waitUntil(() => k.main.honestLineShown, 15000)
    await k.waitPhase("awaitSpeak4", 25000)
    await k.pinchAndAdvance("SpeakButton", "awaitSpeak4")
    await k.pinchAndAdvance("ReadItMyselfButton", "chooseReply4")
    await k.waitEntered("paid", 20000)
    await sleep(2000)
    expect(k.visible("LearnCard"), "recap at the end").toBe(true)
    expect(k.main.windshieldUI.getRealRideLines("LearnCard").indexOf(RECAP_FOOTER) >= 0, "recap footer").toBe(true)

    expect(k.main.windshieldUI.getDemoTagText(), "honest label").toBe("Demo script")
    expect(this.tagFrames > this.frames * 0.95, `"Demo script" tag up through the ride (${this.tagFrames}/${this.frames})`).toBe(true)
    expect(Object.keys(this.problems).join(" | "), "layout: in view, no overlaps, off the bottom edge, bright text, no raw markup").toBe("")
    k.log(`karaoke highlight seen in Real-ride text on ${this.richFrames} frames`)
    expect(this.minCap >= TEXT_FLOOR_CAP_DEG - 0.02, "text floor 0.7 deg cap height; smallest: " + this.minCapAt).toBe(true)
    const spread = (a: number[]) => (a.length ? Math.max(...a) - Math.min(...a) : 0)
    expect(this.panelRight.length > 0 && spread(this.panelRight) < 0.3 && spread(this.panelY) < 0.3,
      `button panel in one fixed spot (right edge spread ${spread(this.panelRight).toFixed(2)}, height spread ${spread(this.panelY).toFixed(2)} deg)`).toBe(true)
    expect(k.cardOverloads().join(" | "), "at most two cards at once").toBe("")
  }
}
