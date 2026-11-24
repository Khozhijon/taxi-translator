/**
 * TaxiTranslatorAmbience
 * Owns: the taxi's background sound, all looping: the street (taxi in Istanbul traffic), a low
 *       engine rumble (a low-pass of the street loop) and quiet Turkish-style car-radio music.
 *       Generated with Higgsfield (see ASSET_CREDITS.md). No synthetic horn: the street loop
 *       already has real-sounding traffic.
 * Keeps speech clear: whenever a voice line is active (TaxiTranslatorAudioController.voiceActive)
 *       the whole bed ducks to duckLevel within ~0.15 s and comes back slowly, so the voices sit
 *       on top and speech recognition reads them cleanly. In test fast mode (Main.fastVoice)
 *       the ambience is silent.
 * Reads only: TaxiTranslatorAudioController.voiceActive, TaxiTranslatorMain.fastVoice.
 * Must not: change the flow, timings or UI.
 */
import { TaxiTranslatorAudioController } from "./TaxiTranslatorAudioController";
import { TaxiTranslatorMain } from "./TaxiTranslatorMain";

const ENGINE = requireAsset("../GeneratedSFX/Amb_Engine.wav") as AudioTrackAsset;
const CITY = requireAsset("../GeneratedSFX/Amb_City.wav") as AudioTrackAsset;
const RADIO = requireAsset("../GeneratedSFX/Amb_Radio.wav") as AudioTrackAsset;

@component
export class TaxiTranslatorAmbience extends BaseScriptComponent {
  @input
  @hint("Voice playback (the ambience ducks while a voice line is active)")
  audio!: TaxiTranslatorAudioController;

  @input
  @hint("TaxiTranslatorMain (fast test mode = silent)")
  main!: TaxiTranslatorMain;

  // Mix (loops are about -23 dB mean, the voices about -18 dB): the street sits about 7 dB under
  // the voices' level between lines, and about 18 dB under them while a voice plays (ducked).
  @input
  @hint("Street loop (traffic, cars): clearly audible between lines")
  @widget(new SliderWidget(0, 1, 0.01))
  cityVolume: number = 0.45;

  @input
  @hint("Engine rumble (low-pass of the street)")
  @widget(new SliderWidget(0, 1, 0.01))
  engineVolume: number = 0.25;

  @input
  @hint("Car radio: quiet")
  @widget(new SliderWidget(0, 1, 0.01))
  radioVolume: number = 0.1;

  @input
  @hint("Ambience level while a voice line plays (fraction of normal)")
  @widget(new SliderWidget(0, 1, 0.01))
  duckLevel: number = 0.3;

  private loops: { a: AudioComponent; base: () => number }[] = [];
  private duck = 1;
  private started = false;

  onAwake(): void {
    this.loops.push({ a: this.make("AmbEngine", ENGINE), base: () => this.engineVolume });
    this.loops.push({ a: this.make("AmbCity", CITY), base: () => this.cityVolume });
    this.loops.push({ a: this.make("AmbRadio", RADIO), base: () => this.radioVolume });
    this.createEvent("OnStartEvent").bind(() => this.start());
    this.createEvent("UpdateEvent").bind(() => this.update());
  }

  private make(name: string, track: AudioTrackAsset): AudioComponent {
    const so = global.scene.createSceneObject(name);
    so.setParent(this.getSceneObject());
    const a = so.createComponent("Component.AudioComponent") as AudioComponent;
    a.audioTrack = track;
    a.volume = 0;
    return a;
  }

  private start(): void {
    for (const l of this.loops) {
      try {
        l.a.play(-1); // loop forever
      } catch (e) {
        print("[TaxiTranslatorAmbience] loop failed to start: " + e);
      }
    }
    this.started = true;
  }

  private update(): void {
    if (!this.started) return;
    const dt = getDeltaTime();
    // Silent in test fast mode, and in Real ride (a real taxi has its own sounds).
    const silent = !!this.main && (this.main.fastVoice || this.main.realRide);
    const speaking = !!this.audio && this.audio.voiceActive;
    // Fast attack (duck quickly before/under speech), slow release.
    const target = speaking ? this.duckLevel : 1;
    const rate = target < this.duck ? 14 : 1.5;
    this.duck += (target - this.duck) * Math.min(1, rate * dt);
    for (const l of this.loops) l.a.volume = silent ? 0 : l.base() * this.duck;
  }
}
