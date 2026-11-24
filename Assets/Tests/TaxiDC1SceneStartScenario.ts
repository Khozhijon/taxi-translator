/**
 * DC1 — Scene start: the lizard asks "Where are we going?" in Turkish, the English
 * translation plays, a bold subtitle sits at the bottom of the windshield, and the Speak
 * button appears on the back of the driver's seat.
 * Runs at real voice speed (fastVoice=false) so the actual clip playback can be observed.
 */
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {waitUntil, nextFrame} from "Leaf.lspkg/Utils/common/Utils"
import {findInteractableByName} from "Leaf.lspkg/Interactors/InteractableUtils"
import {TaxiKit, VO, indexOrder} from "./TaxiTestKit"

@component
export class TaxiDC1SceneStartScenario extends Scenario {
  async run(): Promise<void> {
    const k = new TaxiKit(this)
    k.main.fastVoice = false

    // The conversation must start on its own, from the initial phase.
    expect(k.main.phaseLog[0], "phaseLog must begin at intro").toBe("intro")

    // Turkish line plays first.
    await waitUntil(() => k.main.voiceLog.indexOf(VO.whereToTr) >= 0, 8000, () => "no Turkish where-to line: " + k.describe())
    const voiceAudio = k.obj("VoiceAudio").getComponent("Component.AudioComponent") as AudioComponent
    expect(voiceAudio !== null && voiceAudio !== undefined, "VoiceAudio has an AudioComponent").toBe(true)
    // The driver's Turkish comes from his seat (Spatial Audio channel at the LizardDriver).
    const driverAudio = k.obj("DriverVoiceAudio_Runtime").getComponent("Component.AudioComponent") as AudioComponent
    expect(!!driverAudio, "driver voice channel exists").toBe(true)
    await nextFrame()
    const trTrack = driverAudio.audioTrack ? driverAudio.audioTrack.name : "<none>"
    expect(trTrack.indexOf(VO.whereToTr) >= 0, `driver channel track during TR line was '${trTrack}'`).toBe(true)
    expect(driverAudio.isPlaying(), "the driver's channel is playing the Turkish line").toBe(true)
    expect(driverAudio.spatialAudio.enabled, "the driver's voice is spatial (placed at the driver seat)").toBe(true)

    // The glasses' English translation follows in the ear (the driver speaks only Turkish).
    await waitUntil(() => k.main.voiceLog.indexOf(VO.whereToEn) >= 0, 8000, () => "no English translation: " + k.describe())
    // Voices never overlap: the EN line starts only after the TR line has finished (+ a short gap).
    await waitUntil(
      () => !!voiceAudio.audioTrack && voiceAudio.audioTrack.name.indexOf(VO.whereToEn) >= 0 && voiceAudio.isPlaying(),
      6000,
      () => "English clip never started: " + k.describe()
    )
    const enTrack = voiceAudio.audioTrack ? voiceAudio.audioTrack.name : "<none>"
    expect(enTrack.indexOf(VO.whereToEn) >= 0, `VoiceAudio track during EN line was '${enTrack}'`).toBe(true)
    expect(voiceAudio.isPlaying(), "VoiceAudio is playing the English translation").toBe(true)

    await k.waitPhase("awaitSpeak1", 10000)
    await nextFrame()

    expect(indexOrder(k.main.phaseLog, ["intro", "askDestination", "awaitSpeak1"]), "phase order: " + k.describe()).toBe(true)
    const vl = k.voiceLog()
    expect(vl.length, "voiceLog: " + vl.join(",")).toBe(2)
    expect(vl[0]).toBe(VO.whereToTr)
    expect(vl[1]).toBe(VO.whereToEn)

    // Subtitle: visible, English translation, bold, bottom part of the windshield.
    expect(k.visible("SubtitlePanel"), "SubtitlePanel visible").toBe(true)
    expect(k.text("SubtitleText")).toBe("Where are we going?")
    const askSubs = k.subtitlesByPhase["askDestination"] || []
    expect(askSubs.indexOf("Where are we going?") >= 0, "subtitle shown while the driver speaks: " + askSubs.join("|")).toBe(true)
    expect(k.textComp("SubtitleText").weight, "subtitle weight (bold = 700)").toBe(700)

    const glass = k.worldPos("WindshieldGlass")
    const glassScale = k.obj("WindshieldGlass").getTransform().getWorldScale()
    const sub = k.worldPos("SubtitlePanel")
    const bottom = glass.y - glassScale.y / 2
    expect(sub.y, `subtitle y=${sub.y.toFixed(1)} must be below windshield center y=${glass.y.toFixed(1)}`).toBeLessThan(glass.y)
    expect(sub.y, `subtitle y=${sub.y.toFixed(1)} must be above windshield bottom y=${bottom.toFixed(1)}`).toBeGreaterThan(bottom)
    expect(Math.abs(sub.x - glass.x), "subtitle inside windshield width").toBeLessThan(glassScale.x / 2)
    expect(Math.abs(sub.z - glass.z), "subtitle on the windshield plane (z)").toBeLessThan(10)

    // Speak button: visible, interactable, over the front seat backs, within reach.
    expect(k.visible("SpeakButton"), "SpeakButton visible").toBe(true)
    expect(k.visible("ReadItMyselfButton"), "ReadItMyselfButton hidden").toBe(false)
    expect(k.visible("PlayItAloudButton"), "PlayItAloudButton hidden").toBe(false)
    expect(!!findInteractableByName("SpeakButton", undefined, true), "SpeakButton Interactable enabled").toBe(true)

    const speak = k.worldPos("SpeakButton")
    const back = k.worldPos("DriverSeatPart_Backrest")
    const head = k.worldPos("DriverSeatPart_Headrest")
    k.log(`speak=${speak} backrest=${back} headrest=${head}`)
    // First-person back-seat framing (Nov 2026): the eye sits on the back-right seat, well
    // behind the front seats, so the button floats within arm's reach and, seen from the eye,
    // lies over the front seat backs (the line of sight through the button meets the seat-back
    // plane between the outer edges of the two front seats, below the headrests).
    const pback = k.worldPos("PassengerSeatPart_Backrest")
    const eye = k.worldPos("Camera Object")
    const seatZ = Math.max(back.z, head.z)
    const ray = speak.sub(eye)
    const t = (seatZ - eye.z) / ray.z
    const hit = eye.add(ray.uniformScale(t))
    k.log(`line of sight through Speak meets the seat-back plane at ${hit}`)
    expect(hit.x > back.x - 27 && hit.x < pback.x + 27, `Speak button seen over the front seat backs (x=${hit.x.toFixed(1)})`).toBe(true)
    expect(hit.y, "Speak button seen below the driver's headrest").toBeLessThan(head.y)
    expect(speak.y, `Speak button y=${speak.y.toFixed(1)} below eye y=${eye.y.toFixed(1)}`).toBeLessThan(eye.y)
    expect(speak.x, `Speak button x=${speak.x.toFixed(1)} left of eye x=${eye.x.toFixed(1)}`).toBeLessThan(eye.x)
    expect(speak.z, `Speak button z=${speak.z.toFixed(1)} in front of eye z=${eye.z.toFixed(1)}`).toBeLessThan(eye.z)
    const reach = speak.sub(eye).length
    k.log(`Speak button distance from eye = ${reach.toFixed(1)} cm`)
    expect(reach, `Speak button ${reach.toFixed(1)} cm from the eye (arm's reach)`).toBeLessThan(60.0001)
  }
}
