/**
 * TaxiTranslatorLearnObjects — tap-to-learn objects in the cabin (user-requested).
 * Owns: invisible pinch targets (collider + SIK Interactable) on the nazar bead, the cay tea glass,
 *       the tespih prayer beads and the taximeter. Pinching one (the passenger's hand does the air
 *       pinch) shows a small card: the Turkish word, a simple pronunciation, the meaning and a
 *       one-line cultural fact, plus "Words collected n/4". The taximeter also plays the word
 *       slowly (cut from VO_Me_Meter_TR); the others are text-only (no new audio).
 * Collected words go to the end recap (Main.collectWord / collectedWords).
 */
import {Interactable} from "InteractionKit.lspkg/Components/Interaction/Interactable/Interactable"
import {TargetingMode} from "InteractionKit.lspkg/Core/Interactor/Interactor"
import {TaxiTranslatorMain} from "./TaxiTranslatorMain"
import {TaxiTranslatorWindshieldUI} from "./TaxiTranslatorWindshieldUI"
import {TaxiTranslatorAudioController} from "./TaxiTranslatorAudioController"
import {TaxiTranslatorPokeHand} from "./TaxiTranslatorPokeHand"

export interface LearnObject {
  id: string
  word: string
  phonetic: string
  meaning: string
  fact: string
  pos: vec3
  size: vec3
  slowWord?: {track: string; index: number}
}

export const LEARN_OBJECTS: LearnObject[] = [
  {id: "Nazar", word: "Nazar boncuğu", phonetic: "nah-ZAHR bon-joo-OO", meaning: "evil-eye bead",
   fact: "Hung in cars and homes to ward off envy and bad luck.", pos: new vec3(16, 10, -146), size: new vec3(8, 8, 6)},
  {id: "Cay", word: "Çay", phonetic: "CHAI", meaning: "tea",
   fact: "Served in tulip glasses, many times a day: a sign of hospitality.", pos: new vec3(46.5, -27.5, -141.5), size: new vec3(7, 9, 7)},
  {id: "Tespih", word: "Tespih", phonetic: "tes-PEEH", meaning: "prayer beads",
   fact: "Often 33 beads; many people click them just to relax.", pos: new vec3(4, 18, -146.5), size: new vec3(6, 14, 6)},
  {id: "Taksimetre", word: "Taksimetre", phonetic: "tahk-see-meh-TREH", meaning: "taximeter",
   fact: "Licensed taxis should run the meter: ask for it.", pos: new vec3(30, -27.5, -145), size: new vec3(15, 9, 10),
   slowWord: {track: "VO_Me_Meter_TR", index: 0}},
]

@component
export class TaxiTranslatorLearnObjects extends BaseScriptComponent {
  @input main!: TaxiTranslatorMain
  @input windshield!: TaxiTranslatorWindshieldUI
  @input audio!: TaxiTranslatorAudioController
  @input
  @allowUndefined
  @hint("The passenger's hand (does the air pinch before the card shows)")
  pokeHand: TaxiTranslatorPokeHand

  @input
  @hint("Seconds the object card stays")
  cardSeconds: number = 5

  private hideAt = -1
  private seenRestart = 0

  /** A new ride: drop the pending card hide (v20: it used to fire into the next ride). */
  public reset(): void {
    this.hideAt = -1
  }

  /** Test hook: the getTime() at which the object card hides, or -1 (none pending). */
  public get pendingHide(): number {
    return this.hideAt
  }

  onAwake(): void {
    for (const o of LEARN_OBJECTS) this.makeTarget(o)
    this.createEvent("UpdateEvent").bind(() => {
      if (this.main && this.main.restartCount !== this.seenRestart) {
        this.seenRestart = this.main.restartCount
        this.reset()
      }
      if (this.hideAt > 0 && getTime() >= this.hideAt) {
        this.hideAt = -1
        if (this.windshield) this.windshield.hideObjectCard()
      }
    })
  }

  private makeTarget(o: LearnObject): void {
    const so = global.scene.createSceneObject("Learn_" + o.id)
    so.setParent(this.getSceneObject())
    so.getTransform().setWorldPosition(o.pos)
    const col = so.createComponent("Physics.ColliderComponent") as ColliderComponent
    const shape = Shape.createBoxShape()
    shape.size = o.size
    col.shape = shape
    col.intangible = false
    col.fitVisual = false
    const it = so.createComponent(Interactable.getTypeName()) as Interactable
    it.targetingMode = TargetingMode.All
    it.colliders = [col]
    it.onTriggerEnd.add(() => this.pinched(o))
  }

  /** Pinch handler (also the test hook). */
  public pinched(o: LearnObject): void {
    const show = () => {
      const n = this.main ? this.main.collectWord(o.word) : 0
      if (this.windshield) this.windshield.showObjectCard(o.word, o.phonetic, o.meaning, o.fact, "Words collected " + n + "/" + LEARN_OBJECTS.length)
      if (o.slowWord && this.audio) this.audio.playWordSlow(o.slowWord.track, o.slowWord.index)
      this.hideAt = getTime() + Math.max(1, this.cardSeconds)
    }
    if (this.pokeHand && !this.pokeHand.busy) this.pokeHand.poke(o.pos, show)
    else show()
  }
}
