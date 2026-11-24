/**
 * TaxiTranslatorLizardFace
 * Owns: the lizard's lower jaw (LizardJaw, a child of the Dino's Head bone), a small extra
 *       rotation on the Head bone, and the Dino's two eye materials during blinks.
 * What it does (presentation only):
 *  - Mouth: while one of the driver's voice lines plays, the jaw opens with the line's
 *    loudness (TaxiTranslatorVoiceEnvelopes, made from the WAVs by tools/voice_envelopes.py).
 *  - Head: a small nod that follows the speech, and a slow idle sway, added on top of the
 *    Idle animation in LateUpdate.
 *  - Blinks: every few seconds the eye-white and pupil materials take the skin colour for
 *    ~0.13 s, so the eyes read as closing.
 * Reads only: TaxiTranslatorAudioController.currentVoice / currentVoiceStart.
 * Must not: change the flow, timings, UI or audio.
 */
import {TaxiTranslatorAudioController} from "./TaxiTranslatorAudioController"
import {ENVELOPE_RATE, VOICE_ENVELOPES} from "./TaxiTranslatorVoiceEnvelopes"

const SKIN = new vec4(0.1, 0.42, 0.06, 1) // Dino_Main base colour (linear)

@component
export class TaxiTranslatorLizardFace extends BaseScriptComponent {
  @input
  @hint("TaxiTranslatorAudioController (which voice line is playing)")
  audio!: TaxiTranslatorAudioController

  @input
  @hint("The lower jaw object (child of the Head bone)")
  jaw!: SceneObject

  @input
  @hint("The Dino's Head bone")
  headBone!: SceneObject

  @input
  @hint("The Dino mesh object (RenderMeshVisual with the Eye_White / Eye_Black materials)")
  dinoMesh!: SceneObject

  @input
  @hint("Jaw opening at full loudness (degrees)")
  @widget(new SliderWidget(0, 40, 1))
  maxJawDeg: number = 24

  @input
  @hint("Head nod at full loudness (degrees)")
  @widget(new SliderWidget(0, 12, 0.5))
  nodDeg: number = 4

  private jawBase: quat = quat.quatIdentity()
  private open = 0
  private eyeMats: {mat: Material; color: vec4}[] = []
  private nextBlink = 2
  private blinkUntil = -1
  private lastHeadApplied: quat | null = null
  private lastHeadBase: quat | null = null
  private t = 0

  onAwake(): void {
    if (this.jaw) this.jawBase = this.jaw.getTransform().getLocalRotation()
    this.collectEyes()
    this.createEvent("LateUpdateEvent").bind(() => this.lateUpdate())
  }

  private collectEyes(): void {
    if (!this.dinoMesh) return
    const rmvs = this.dinoMesh.getComponents("Component.RenderMeshVisual") as RenderMeshVisual[]
    for (const rmv of rmvs)
    for (let i = 0; i < rmv.getMaterialsCount(); i++) {
      const m = rmv.getMaterial(i)
      if (!m || (m.name !== "Eye_White" && m.name !== "Eye_Black")) continue
      try {
        const c = (m.mainPass as any).baseColorFactor as vec4
        if (c) this.eyeMats.push({mat: m, color: c})
      } catch (e) {
        print(`[TaxiTranslatorLizardFace] eye material '${m.name}' has no baseColorFactor`)
      }
    }
  }

  private loudness(): number {
    if (!this.audio) return 0
    // The glasses replaying his earlier words is not him talking: the jaw stays still.
    if (this.audio.currentVoiceIsReplay) return 0
    const name = this.audio.currentVoice
    const env = VOICE_ENVELOPES[name]
    if (!env) return 0
    const k = (getTime() - this.audio.currentVoiceStart) * ENVELOPE_RATE
    if (k < 0 || k >= env.length - 1) return 0
    const i = Math.floor(k)
    return env[i] + (env[i + 1] - env[i]) * (k - i)
  }

  private lateUpdate(): void {
    const dt = getDeltaTime()
    this.t += dt
    // Mouth: fast attack, slower release, so syllables read as separate chomps.
    const target = Math.min(1, this.loudness() * 1.2)
    const rate = target > this.open ? 22 : 10
    this.open += (target - this.open) * Math.min(1, rate * dt)
    if (this.jaw) {
      const a = (this.open * this.maxJawDeg * Math.PI) / 180
      this.jaw.getTransform().setLocalRotation(this.jawBase.multiply(quat.angleAxis(a, vec3.right())))
    }
    // Head: nod with the speech + slow sway, on top of whatever the Idle clip set this frame.
    if (this.headBone) {
      const tr = this.headBone.getTransform()
      const cur = tr.getLocalRotation()
      const animated = this.lastHeadApplied && this.sameQuat(cur, this.lastHeadApplied) ? this.lastHeadBase! : cur
      const nod = (-this.open * this.nodDeg + Math.sin(this.t * 1.7) * 1.2) * (Math.PI / 180)
      const sway = Math.sin(this.t * 0.9) * 2.0 * (Math.PI / 180)
      const applied = animated.multiply(quat.angleAxis(nod, vec3.right())).multiply(quat.angleAxis(sway, vec3.forward()))
      tr.setLocalRotation(applied)
      this.lastHeadBase = animated
      this.lastHeadApplied = applied
    }
    // Blinks.
    const now = getTime()
    if (this.eyeMats.length > 0) {
      if (now >= this.nextBlink && this.blinkUntil < 0) {
        this.blinkUntil = now + 0.13
        for (const e of this.eyeMats) (e.mat.mainPass as any).baseColorFactor = SKIN
      } else if (this.blinkUntil >= 0 && now >= this.blinkUntil) {
        this.blinkUntil = -1
        for (const e of this.eyeMats) (e.mat.mainPass as any).baseColorFactor = e.color
        this.nextBlink = now + 2.2 + Math.random() * 3.0
      }
    }
  }

  private sameQuat(a: quat, b: quat): boolean {
    return Math.abs(a.w - b.w) + Math.abs(a.x - b.x) + Math.abs(a.y - b.y) + Math.abs(a.z - b.z) < 1e-5
  }
}
