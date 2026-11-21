/**
 * TaxiTranslatorAudioController — all voice + sfx playback for the taxi translator.
 *
 * Owns: the single voice channel (one pending onDone at a time, guarded by a
 *       generation counter + duration-based fallback deadline so the flow never
 *       stalls in preview), a 3-slot round-robin SFX pool, and the
 *       lastVoice / voiceLog test records.
 * Inputs: voiceAudio / sfxAudio (AudioComponents on children "VoiceAudio" /
 *         "SfxAudio"), 15 AudioTrackAsset slots named exactly after their wav
 *         assets (requireAsset fallback when unwired), voiceVolume, sfxVolume.
 * Must not: touch UI or game state, call into sibling components, or throw out
 *           of a public method. onAwake only creates objects/components and
 *           binds events; all configuration writes happen in ensureReady().
 * Size reason: deliberately large — 15 named track @inputs + 15 requireAsset
 *           fallbacks are declarative boilerplate; splitting would scatter one contract.
 */

import {
    TRACK_DURATIONS,
    VOICE_FALLBACK_SLACK_SECONDS,
    FAST_VOICE_SECONDS,
} from "./TaxiTranslatorSceneContracts";

// Fixed fallback assets (used when the matching @input slot is not wired).
const ASSET_VO_Driver_WhereTo_TR = requireAsset("../GeneratedSFX/VO_Driver_WhereTo_TR.wav") as AudioTrackAsset;
const ASSET_VO_Driver_WhereTo_EN = requireAsset("../GeneratedSFX/VO_Driver_WhereTo_EN.wav") as AudioTrackAsset;
const ASSET_VO_Me_Hotel_TR = requireAsset("../GeneratedSFX/VO_Me_Hotel_TR.wav") as AudioTrackAsset;
const ASSET_VO_Driver_Price_TR = requireAsset("../GeneratedSFX/VO_Driver_Price_TR.wav") as AudioTrackAsset;
const ASSET_VO_Driver_Price_EN = requireAsset("../GeneratedSFX/VO_Driver_Price_EN.wav") as AudioTrackAsset;
const ASSET_VO_Me_Polite_TR = requireAsset("../GeneratedSFX/VO_Me_Polite_TR.wav") as AudioTrackAsset;
const ASSET_VO_Driver_Agree_TR = requireAsset("../GeneratedSFX/VO_Driver_Agree_TR.wav") as AudioTrackAsset;
const ASSET_VO_Driver_Agree_EN = requireAsset("../GeneratedSFX/VO_Driver_Agree_EN.wav") as AudioTrackAsset;
const ASSET_VO_InEar_SuspiciousTurn_EN = requireAsset("../GeneratedSFX/VO_InEar_SuspiciousTurn_EN.wav") as AudioTrackAsset;
const ASSET_VO_Me_WhyTurn_TR = requireAsset("../GeneratedSFX/VO_Me_WhyTurn_TR.wav") as AudioTrackAsset;
const ASSET_VO_Driver_Explain_TR = requireAsset("../GeneratedSFX/VO_Driver_Explain_TR.wav") as AudioTrackAsset;
const ASSET_VO_Driver_Explain_EN = requireAsset("../GeneratedSFX/VO_Driver_Explain_EN.wav") as AudioTrackAsset;
const ASSET_AlertChime = requireAsset("../GeneratedSFX/AlertChime.wav") as AudioTrackAsset;
const ASSET_ButtonClick = requireAsset("../GeneratedSFX/ButtonClick.wav") as AudioTrackAsset;
const ASSET_UIAppear = requireAsset("../GeneratedSFX/UIAppear.wav") as AudioTrackAsset;

const LOG = "[TaxiTranslator]";
const SFX_POOL_SIZE = 3;
const MISSING_TRACK_FALLBACK_SECONDS = 0.2;
const UNKNOWN_DURATION_SECONDS = 2;

@component
export class TaxiTranslatorAudioController extends BaseScriptComponent {
    @ui.group_start("Audio Components")
    @input
    @allowUndefined
    @hint("AudioComponent on child 'VoiceAudio' (runtime one is created if unwired)")
    voiceAudio: AudioComponent;

    @input
    @allowUndefined
    @hint("AudioComponent on child 'SfxAudio' (joins the 3-slot sfx pool)")
    sfxAudio: AudioComponent;
    @ui.group_end

    @ui.group_start("Voice Tracks")
    @input @allowUndefined @hint("Driver asks where to (Turkish)")
    VO_Driver_WhereTo_TR: AudioTrackAsset;
    @input @allowUndefined @hint("Driver asks where to (English in-ear)")
    VO_Driver_WhereTo_EN: AudioTrackAsset;
    @input @allowUndefined @hint("Me: hotel destination (Turkish)")
    VO_Me_Hotel_TR: AudioTrackAsset;
    @input @allowUndefined @hint("Driver quotes price (Turkish)")
    VO_Driver_Price_TR: AudioTrackAsset;
    @input @allowUndefined @hint("Driver quotes price (English in-ear)")
    VO_Driver_Price_EN: AudioTrackAsset;
    @input @allowUndefined @hint("Me: polite meter request (Turkish)")
    VO_Me_Polite_TR: AudioTrackAsset;
    @input @allowUndefined @hint("Driver agrees (Turkish)")
    VO_Driver_Agree_TR: AudioTrackAsset;
    @input @allowUndefined @hint("Driver agrees (English in-ear)")
    VO_Driver_Agree_EN: AudioTrackAsset;
    @input @allowUndefined @hint("In-ear warning about a suspicious turn (English)")
    VO_InEar_SuspiciousTurn_EN: AudioTrackAsset;
    @input @allowUndefined @hint("Me: why this turn? (Turkish)")
    VO_Me_WhyTurn_TR: AudioTrackAsset;
    @input @allowUndefined @hint("Driver explains route (Turkish)")
    VO_Driver_Explain_TR: AudioTrackAsset;
    @input @allowUndefined @hint("Driver explains route (English in-ear)")
    VO_Driver_Explain_EN: AudioTrackAsset;
    @ui.group_end

    @ui.group_start("SFX Tracks")
    @input @allowUndefined @hint("Wrong-turn alert chime")
    AlertChime: AudioTrackAsset;
    @input @allowUndefined @hint("UI button click")
    ButtonClick: AudioTrackAsset;
    @input @allowUndefined @hint("UI panel appear")
    UIAppear: AudioTrackAsset;
    @ui.group_end
    @input
    @hint("Voice playback volume")
    @widget(new SliderWidget(0, 1, 0.05))
    voiceVolume: number = 1;

    @input
    @hint("SFX playback volume")
    @widget(new SliderWidget(0, 1, 0.05))
    sfxVolume: number = 0.6;

    /** Plain public field (NOT an @input) — Main writes it every frame. */
    fastVoice: boolean = false;

    private _lastVoice: string = "";
    private readonly _voiceLog: string[] = [];

    private voiceChannel: AudioComponent | null = null;
    private sfxPool: AudioComponent[] = [];
    private sfxCursor: number = 0;

    private trackMap: { [name: string]: AudioTrackAsset | null } | null = null;
    private ready: boolean = false;

    private voiceGen: number = 0;
    private pendingDone: (() => void) | null = null;
    private pendingActive: boolean = false;
    private deadline: number = -1;

    onAwake(): void {
        // Voice channel: wired component, else a runtime child.
        if (this.hasComponent(this.voiceAudio)) {
            this.voiceChannel = this.voiceAudio;
        } else {
            print(LOG + " AudioController: voiceAudio not wired — creating VoiceAudio_Runtime");
            this.voiceChannel = this.createRuntimeAudio("VoiceAudio_Runtime");
        }

        // SFX pool: wired sfxAudio (if any) + runtime children up to SFX_POOL_SIZE.
        if (this.hasComponent(this.sfxAudio)) {
            this.sfxPool.push(this.sfxAudio);
        }
        let idx = 0;
        while (this.sfxPool.length < SFX_POOL_SIZE) {
            const comp = this.createRuntimeAudio("SfxAudio_Runtime_" + idx);
            idx++;
            if (comp) {
                this.sfxPool.push(comp);
            } else {
                break;
            }
        }

        this.createEvent("OnStartEvent").bind(() => this.ensureReady());
        this.createEvent("UpdateEvent").bind(() => this.onUpdate());
    }

    // ---------------------------------------------------------------- public API

    get lastVoice(): string {
        return this._lastVoice;
    }

    get voiceLog(): string[] {
        return this._voiceLog;
    }

    playVoice(name: string, onDone?: () => void): void {
        try {
            this.ensureReady();
            this._lastVoice = name;
            this._voiceLog.push(name);
            print(LOG + " voice " + name);

            // New generation: the previous onDone is discarded, never fired.
            this.voiceGen++;
            const gen = this.voiceGen;
            this.pendingDone = onDone ? onDone : null;
            this.pendingActive = true;
            this.deadline = -1;

            this.stopVoiceAudio();

            const track = this.getTrack(name);
            const audio = this.voiceChannel;
            if (!track || !this.hasComponent(audio)) {
                print(LOG + " WARNING: voice '" + name + "' has no " + (!track ? "track" : "AudioComponent") + " — firing onDone via fallback");
                this.deadline = getTime() + MISSING_TRACK_FALLBACK_SECONDS;
                return;
            }

            let played = false;
            try {
                audio.audioTrack = track;
                audio.volume = this.voiceVolume;
                audio.setOnFinish(() => {
                    // Ignore a stale/deferred finish while a newer clip is still playing.
                    let stillPlaying = false;
                    try {
                        stillPlaying = audio.isPlaying();
                    } catch (e) {
                        stillPlaying = false;
                    }
                    if (!stillPlaying) {
                        this.finish(gen);
                    }
                });
                audio.play(1);
                played = true;
            } catch (e) {
                print(LOG + " WARNING: voice '" + name + "' play failed: " + e);
            }

            if (!played) {
                this.deadline = getTime() + MISSING_TRACK_FALLBACK_SECONDS;
                return;
            }

            let wait: number;
            if (this.fastVoice) {
                wait = FAST_VOICE_SECONDS;
            } else {
                // Measured clip lengths (sfx step) — AudioTrackAsset exposes no duration.
                const measured = TRACK_DURATIONS[name];
                const base = measured !== undefined && measured !== null ? measured : UNKNOWN_DURATION_SECONDS;
                wait = base + VOICE_FALLBACK_SLACK_SECONDS;
            }
            this.deadline = getTime() + wait;
        } catch (e) {
            print(LOG + " WARNING: playVoice('" + name + "') error: " + e);
            // Guarantee the flow still advances.
            if (this.pendingActive && this.deadline < 0) {
                this.deadline = getTime() + MISSING_TRACK_FALLBACK_SECONDS;
            }
        }
    }

    stopVoice(): void {
        try {
            // Cancel the pending onDone WITHOUT firing it.
            this.voiceGen++;
            this.pendingDone = null;
            this.pendingActive = false;
            this.deadline = -1;
            this.stopVoiceAudio();
        } catch (e) {
            print(LOG + " WARNING: stopVoice error: " + e);
        }
    }

    isVoicePlaying(): boolean {
        return this.pendingActive;
    }

    playSfx(name: string): void {
        try {
            this.ensureReady();
            const track = this.getTrack(name);
            if (!track) {
                print(LOG + " WARNING: unknown sfx '" + name + "'");
                return;
            }
            if (this.sfxPool.length === 0) {
                print(LOG + " WARNING: sfx pool empty, cannot play '" + name + "'");
                return;
            }
            const slot = this.sfxPool[this.sfxCursor % this.sfxPool.length];
            this.sfxCursor = (this.sfxCursor + 1) % this.sfxPool.length;
            if (!this.hasComponent(slot)) {
                print(LOG + " WARNING: sfx slot missing for '" + name + "'");
                return;
            }
            try {
                if (slot.isPlaying()) {
                    slot.stop(false);
                }
            } catch (e) {
                // ignore stop failures
            }
            slot.audioTrack = track;
            slot.volume = this.sfxVolume;
            slot.play(1);
        } catch (e) {
            print(LOG + " WARNING: playSfx('" + name + "') error: " + e);
        }
    }

    getTrackDuration(name: string): number {
        const measured = TRACK_DURATIONS[name];
        return measured !== undefined && measured !== null ? measured : 0;
    }

    resetLog(): void {
        this._voiceLog.length = 0;
        this._lastVoice = "";
    }

    // ---------------------------------------------------------------- internals

    /** Lazy configuration — safe to call from any lifecycle point, any order. */
    private ensureReady(): void {
        if (this.ready) {
            return;
        }
        this.ready = true;
        try {
            if (this.hasComponent(this.voiceChannel)) {
                // Voice keeps the default LowPower playback mode.
                this.voiceChannel.volume = this.voiceVolume;
            }
        } catch (e) {
            print(LOG + " WARNING: voice config failed: " + e);
        }
        for (let i = 0; i < this.sfxPool.length; i++) {
            const comp = this.sfxPool[i];
            try {
                if (this.hasComponent(comp)) {
                    comp.playbackMode = Audio.PlaybackMode.LowLatency;
                    comp.volume = this.sfxVolume;
                }
            } catch (e) {
                print(LOG + " WARNING: sfx slot " + i + " config failed: " + e);
            }
        }
    }

    private onUpdate(): void {
        if (!this.pendingActive || this.deadline < 0) {
            return;
        }
        if (getTime() >= this.deadline) {
            this.finish(this.voiceGen);
        }
    }

    /** Fires the pending onDone exactly once for the matching generation. */
    private finish(gen: number): void {
        if (gen !== this.voiceGen || !this.pendingActive) {
            return;
        }
        const cb = this.pendingDone;
        this.pendingDone = null;
        this.pendingActive = false;
        this.deadline = -1;
        if (cb) {
            try {
                cb();
            } catch (e) {
                print(LOG + " WARNING: voice onDone threw: " + e);
            }
        }
    }

    private stopVoiceAudio(): void {
        const audio = this.voiceChannel;
        if (!this.hasComponent(audio)) {
            return;
        }
        try {
            if (audio.isPlaying()) {
                audio.stop(false);
            }
        } catch (e) {
            print(LOG + " WARNING: voice stop failed: " + e);
        }
    }

    private getTrack(name: string): AudioTrackAsset | null {
        if (!this.trackMap) {
            this.trackMap = this.buildTrackMap();
        }
        const t = this.trackMap[name];
        return t ? t : null;
    }

    private buildTrackMap(): { [name: string]: AudioTrackAsset | null } {
        const pick = (wired: AudioTrackAsset, fallback: AudioTrackAsset): AudioTrackAsset | null => {
            if (wired !== undefined && wired !== null && !isNull(wired)) {
                return wired;
            }
            if (fallback !== undefined && fallback !== null && !isNull(fallback)) {
                return fallback;
            }
            return null;
        };
        return {
            VO_Driver_WhereTo_TR: pick(this.VO_Driver_WhereTo_TR, ASSET_VO_Driver_WhereTo_TR),
            VO_Driver_WhereTo_EN: pick(this.VO_Driver_WhereTo_EN, ASSET_VO_Driver_WhereTo_EN),
            VO_Me_Hotel_TR: pick(this.VO_Me_Hotel_TR, ASSET_VO_Me_Hotel_TR),
            VO_Driver_Price_TR: pick(this.VO_Driver_Price_TR, ASSET_VO_Driver_Price_TR),
            VO_Driver_Price_EN: pick(this.VO_Driver_Price_EN, ASSET_VO_Driver_Price_EN),
            VO_Me_Polite_TR: pick(this.VO_Me_Polite_TR, ASSET_VO_Me_Polite_TR),
            VO_Driver_Agree_TR: pick(this.VO_Driver_Agree_TR, ASSET_VO_Driver_Agree_TR),
            VO_Driver_Agree_EN: pick(this.VO_Driver_Agree_EN, ASSET_VO_Driver_Agree_EN),
            VO_InEar_SuspiciousTurn_EN: pick(this.VO_InEar_SuspiciousTurn_EN, ASSET_VO_InEar_SuspiciousTurn_EN),
            VO_Me_WhyTurn_TR: pick(this.VO_Me_WhyTurn_TR, ASSET_VO_Me_WhyTurn_TR),
            VO_Driver_Explain_TR: pick(this.VO_Driver_Explain_TR, ASSET_VO_Driver_Explain_TR),
            VO_Driver_Explain_EN: pick(this.VO_Driver_Explain_EN, ASSET_VO_Driver_Explain_EN),
            AlertChime: pick(this.AlertChime, ASSET_AlertChime),
            ButtonClick: pick(this.ButtonClick, ASSET_ButtonClick),
            UIAppear: pick(this.UIAppear, ASSET_UIAppear),
        };
    }

    private createRuntimeAudio(objName: string): AudioComponent | null {
        try {
            const so = global.scene.createSceneObject(objName);
            so.setParent(this.getSceneObject());
            return so.createComponent("Component.AudioComponent") as AudioComponent;
        } catch (e) {
            print(LOG + " WARNING: could not create runtime audio '" + objName + "': " + e);
            return null;
        }
    }

    private hasComponent(c: AudioComponent | null | undefined): c is AudioComponent {
        return c !== undefined && c !== null && !isNull(c);
    }
}
