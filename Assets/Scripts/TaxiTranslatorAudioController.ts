/**
 * TaxiTranslatorAudioController — all voice + sfx playback for the taxi translator.
 *
 * Owns: the single voice channel (one pending onDone at a time, guarded by a
 *       generation counter + duration-based fallback deadline so the flow never
 *       stalls in preview), a 3-slot round-robin SFX pool, and the
 *       lastVoice / voiceLog test records.
 * Inputs: voiceAudio / sfxAudio (AudioComponents on children "VoiceAudio" /
 *         "SfxAudio"), 20 AudioTrackAsset slots named exactly after their wav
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
    VOICE_GAP_SECONDS,
} from "./TaxiTranslatorSceneContracts";
import { WORD_AUDIO } from "./TaxiTranslatorWordAudio";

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
const ASSET_VO_Driver_Respect_TR = requireAsset("../GeneratedSFX/VO_Driver_Respect_TR.wav") as AudioTrackAsset;
const ASSET_VO_Driver_Respect_EN = requireAsset("../GeneratedSFX/VO_Driver_Respect_EN.wav") as AudioTrackAsset;
const ASSET_VO_Driver_Arrive_TR = requireAsset("../GeneratedSFX/VO_Driver_Arrive_TR.wav") as AudioTrackAsset;
const ASSET_VO_Driver_Arrive_EN = requireAsset("../GeneratedSFX/VO_Driver_Arrive_EN.wav") as AudioTrackAsset;
const ASSET_VO_Me_Quote_TR = requireAsset("../GeneratedSFX/VO_Me_Quote_TR.wav") as AudioTrackAsset;
const ASSET_VO_Driver_Laugh_TR = requireAsset("../GeneratedSFX/VO_Driver_Laugh_TR.wav") as AudioTrackAsset;
const ASSET_VO_Driver_Laugh_EN = requireAsset("../GeneratedSFX/VO_Driver_Laugh_EN.wav") as AudioTrackAsset;
const ASSET_VO_InEar_MeterOff_EN = requireAsset("../GeneratedSFX/VO_InEar_MeterOff_EN.wav") as AudioTrackAsset;
const ASSET_VO_Me_Meter_TR = requireAsset("../GeneratedSFX/VO_Me_Meter_TR.wav") as AudioTrackAsset;
const ASSET_VO_Driver_Meter_TR = requireAsset("../GeneratedSFX/VO_Driver_Meter_TR.wav") as AudioTrackAsset;
const ASSET_VO_Driver_Meter_EN = requireAsset("../GeneratedSFX/VO_Driver_Meter_EN.wav") as AudioTrackAsset;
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
    @input @allowUndefined @hint("Glasses: English translation of \"where to\" (in-ear AI voice)")
    VO_Driver_WhereTo_EN: AudioTrackAsset;
    @input @allowUndefined @hint("Me: hotel destination (Turkish)")
    VO_Me_Hotel_TR: AudioTrackAsset;
    @input @allowUndefined @hint("Driver quotes price (Turkish)")
    VO_Driver_Price_TR: AudioTrackAsset;
    @input @allowUndefined @hint("Glasses: English translation of the price quote (in-ear AI voice)")
    VO_Driver_Price_EN: AudioTrackAsset;
    @input @allowUndefined @hint("Me: polite meter request (Turkish)")
    VO_Me_Polite_TR: AudioTrackAsset;
    @input @allowUndefined @hint("Driver agrees (Turkish)")
    VO_Driver_Agree_TR: AudioTrackAsset;
    @input @allowUndefined @hint("Glasses: English translation of the agreement (in-ear AI voice)")
    VO_Driver_Agree_EN: AudioTrackAsset;
    @input @allowUndefined @hint("In-ear warning about a suspicious turn (English)")
    VO_InEar_SuspiciousTurn_EN: AudioTrackAsset;
    @input @allowUndefined @hint("Me: why this turn? (Turkish)")
    VO_Me_WhyTurn_TR: AudioTrackAsset;
    @input @allowUndefined @hint("Driver explains route (Turkish)")
    VO_Driver_Explain_TR: AudioTrackAsset;
    @input @allowUndefined @hint("Glasses: English translation of the route explanation (in-ear AI voice)")
    VO_Driver_Explain_EN: AudioTrackAsset;
    @input @allowUndefined @hint("Driver is impressed you read Turkish yourself (Turkish, once per ride)")
    VO_Driver_Respect_TR: AudioTrackAsset;
    @input @allowUndefined @hint("Glasses: English translation of the driver's respect line (in-ear AI voice)")
    VO_Driver_Respect_EN: AudioTrackAsset;
    @input @allowUndefined @hint("Arrival: driver asks €300 again (Turkish)")
    VO_Driver_Arrive_TR: AudioTrackAsset;
    @input @allowUndefined @hint("Glasses: English translation of the arrival demand (in-ear AI voice)")
    VO_Driver_Arrive_EN: AudioTrackAsset;
    @input @allowUndefined @hint("Me: we agreed on €30, here are your own words (Turkish)")
    VO_Me_Quote_TR: AudioTrackAsset;
    @input @allowUndefined @hint("Driver laughs and accepts €30 (Turkish)")
    VO_Driver_Laugh_TR: AudioTrackAsset;
    @input @allowUndefined @hint("Glasses: English translation of the laugh line (in-ear AI voice)")
    VO_Driver_Laugh_EN: AudioTrackAsset;
    @input @allowUndefined @hint("Glasses: the meter is off, check it (in-ear tip)")
    VO_InEar_MeterOff_EN: AudioTrackAsset;
    @input @allowUndefined @hint("Me: could you turn on the meter? (Turkish)")
    VO_Me_Meter_TR: AudioTrackAsset;
    @input @allowUndefined @hint("Driver switches the meter on (Turkish)")
    VO_Driver_Meter_TR: AudioTrackAsset;
    @input @allowUndefined @hint("Glasses: English translation of the meter line")
    VO_Driver_Meter_EN: AudioTrackAsset;
    @ui.group_end

    @ui.group_start("SFX Tracks")
    @input @allowUndefined @hint("Wrong-turn alert chime")
    AlertChime: AudioTrackAsset;
    @input @allowUndefined @hint("UI button click")
    ButtonClick: AudioTrackAsset;
    @input @allowUndefined @hint("UI panel appear")
    UIAppear: AudioTrackAsset;
    @ui.group_end
    @ui.group_start("Spatial voices")
    @input
    @allowUndefined
    @hint("The driver's voice comes from here (Spatial Audio): e.g. the LizardDriver. Unwired = no spatial driver voice")
    driverVoiceAnchor: SceneObject;

    @input
    @allowUndefined
    @hint("The listener (Camera Object): an AudioListener is added here if missing")
    listenerObject: SceneObject;

    @input
    @hint("The glasses' own voice (translations, my phrases, replays): close and a little quieter, like an earpiece")
    @widget(new SliderWidget(0.3, 1, 0.05))
    glassesVolume: number = 0.8;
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

    private queued: { name: string; gen: number } | null = null;
    private _currentVoice = "";
    private _currentVoiceStart = -1000;
    private _currentVoiceIsReplay = false;
    private queuedReplay = false;
    /** Device clock (HH:MM) when each voice line FIRST actually started this ride (not replays). */
    private readonly firstPlayedClock: { [name: string]: string } = {};
    private readonly _replayLog: string[] = [];
    private lastAudibleAt = -1000;

    private _lastVoice: string = "";
    private readonly _voiceLog: string[] = [];

    private voiceChannel: AudioComponent | null = null;
    /** Spatial channel at the driver (his Turkish lines only); null = everything on voiceChannel. */
    private driverChannel: AudioComponent | null = null;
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

        this.createDriverChannel();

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

    /** The voice clip that started last and the time it started (presentation, e.g. lip sync). */
    get currentVoice(): string {
        return this._currentVoice;
    }

    get currentVoiceStart(): number {
        return this._currentVoiceStart;
    }

    /** True while the current clip is the glasses replaying a recording (the lizard's jaw stays still). */
    get currentVoiceIsReplay(): boolean {
        return this._currentVoiceIsReplay;
    }

    /** Voices played as recordings by the glasses this ride (test record). */
    get replayLog(): string[] {
        return this._replayLog;
    }

    /** Device clock (HH:MM) when `name` first actually started playing this ride, or "" if it never did. */
    playedAtClock(name: string): string {
        const c = this.firstPlayedClock[name];
        return c ? c : "";
    }

    /**
     * Plays a voice line on the single voice channel. `replay` = the glasses play back an earlier
     * recording (logged, but the driver's jaw does not move and its first-played time is kept).
     */
    playVoice(name: string, onDone?: () => void, replay: boolean = false): void {
        try {
            this.ensureReady();
            this._lastVoice = name;
            this._voiceLog.push(name);
            if (replay) this._replayLog.push(name);
            this.queuedReplay = replay;
            print(LOG + " voice " + name + (replay ? " (replay)" : ""));

            // New generation: the previous onDone is discarded, never fired.
            this.voiceGen++;
            const gen = this.voiceGen;
            this.pendingDone = onDone ? onDone : null;
            this.pendingActive = true;
            this.deadline = -1;
            this.queued = null;

            // One voice at a time, never cut: while a line is still audible (or within the
            // short gap after it), the new line waits and starts right after.
            if (!this.fastVoice && this.voiceBusy()) {
                this.queued = { name: name, gen: gen };
                print(LOG + " voice " + name + " waits for the current line");
                return;
            }
            this.startVoice(name, gen);
        } catch (e) {
            print(LOG + " WARNING: playVoice('" + name + "') error: " + e);
            if (this.pendingActive && this.deadline < 0) {
                this.deadline = getTime() + MISSING_TRACK_FALLBACK_SECONDS;
            }
        }
    }

    private startVoice(name: string, gen: number): void {
        try {
            this.stopVoiceAudio();

            const track = this.getTrack(name);
            const driver = this.isDriverLine(name) && this.hasComponent(this.driverChannel);
            const audio = driver ? this.driverChannel : this.voiceChannel;
            if (!track || !this.hasComponent(audio)) {
                print(LOG + " WARNING: voice '" + name + "' has no " + (!track ? "track" : "AudioComponent") + " — firing onDone via fallback");
                this.deadline = getTime() + MISSING_TRACK_FALLBACK_SECONDS;
                return;
            }

            let played = false;
            try {
                audio.audioTrack = track;
                // Test fast mode (LEAF) cuts each line after 0.2 s to keep the scenarios quick;
                // play it silently so a half-cut sequence is never mistaken for the real audio.
                audio.volume = this.fastVoice ? 0 : driver ? this.voiceVolume : this.voiceVolume * this.glassesVolume;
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
                this._currentVoice = name;
                this._currentVoiceStart = getTime();
                this._currentVoiceIsReplay = this.queuedReplay;
                if (!this.queuedReplay && !this.firstPlayedClock[name]) {
                    const now = new Date();
                    const hh = now.getHours();
                    const mm = now.getMinutes();
                    this.firstPlayedClock[name] = (hh < 10 ? "0" : "") + hh + ":" + (mm < 10 ? "0" : "") + mm;
                }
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
            print(LOG + " WARNING: startVoice('" + name + "') error: " + e);
            // Guarantee the flow still advances.
            if (this.pendingActive && this.deadline < 0) {
                this.deadline = getTime() + MISSING_TRACK_FALLBACK_SECONDS;
            }
        }
    }

    /** True while a voice clip is audible or ended less than VOICE_GAP_SECONDS ago. */
    private voiceBusy(): boolean {
        this.trackAudible();
        return getTime() - this.lastAudibleAt < VOICE_GAP_SECONDS;
    }

    private trackAudible(): void {
        for (const audio of [this.voiceChannel, this.driverChannel]) {
            try {
                if (this.hasComponent(audio) && audio.isPlaying()) {
                    this.lastAudibleAt = getTime();
                }
            } catch (e) {
                // ignore
            }
        }
    }

    /** True while a voice line is audible, queued or about to finish (the ambience ducks under it). */
    get voiceActive(): boolean {
        this.trackAudible();
        return this.pendingActive || this.queued !== null || getTime() - this.lastAudibleAt < VOICE_GAP_SECONDS;
    }

    /** The driver's own Turkish lines (not the glasses replaying them) come from the driver's seat. */
    private isDriverLine(name: string): boolean {
        return !this.queuedReplay && name.indexOf("VO_Driver_") === 0 && name.lastIndexOf("_TR") === name.length - 3;
    }

    /**
     * Moves the driver's spatial voice to another anchor (Real ride: a point in front of me,
     * since there is no driver model; Rehearsal: back to the lizard). No-op without the channel.
     */
    setDriverVoiceAnchor(anchor: SceneObject | null): void {
        // null = back to the authored anchor (the driver).
        const target = anchor ? anchor : this.driverVoiceAnchor;
        if (!target || !this.driverChannel) return;
        try {
            const so = this.driverChannel.getSceneObject();
            if (so.getParent() === target) return;
            so.setParent(target);
            so.getTransform().setLocalPosition(vec3.zero());
        } catch (e) {
            print(LOG + " setDriverVoiceAnchor failed: " + e);
        }
    }

    /** The object the driver's voice plays from (test hook). */
    get driverVoiceParent(): string {
        try {
            const p = this.driverChannel ? this.driverChannel.getSceneObject().getParent() : null;
            return p ? p.name : "";
        } catch (e) {
            return "";
        }
    }

    /** Spatial Audio channel at the driver + an AudioListener on the listener object. */
    private createDriverChannel(): void {
        try {
            if (this.listenerObject && !this.listenerObject.getComponent("Component.AudioListenerComponent")) {
                this.listenerObject.createComponent("Component.AudioListenerComponent");
            }
            if (!this.driverVoiceAnchor) return;
            const so = global.scene.createSceneObject("DriverVoiceAudio_Runtime");
            so.setParent(this.driverVoiceAnchor);
            so.getTransform().setLocalPosition(vec3.zero());
            const a = so.createComponent("Component.AudioComponent") as AudioComponent;
            try {
                a.spatialAudio.enabled = true;
                a.spatialAudio.positionEffect.enabled = true;
                a.spatialAudio.distanceEffect.enabled = false; // he is 2 m away: keep his level steady
                a.spatialAudio.directivityEffect.enabled = false;
            } catch (e) {
                print(LOG + " spatial audio setup failed (driver voice stays non-spatial): " + e);
            }
            this.driverChannel = a;
        } catch (e) {
            print(LOG + " WARNING: driver voice channel not created: " + e);
            this.driverChannel = null;
        }
    }

    stopVoice(): void {
        try {
            // Cancel the pending onDone WITHOUT firing it.
            this.voiceGen++;
            this.pendingDone = null;
            this.pendingActive = false;
            this.deadline = -1;
            this.queued = null;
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

    /**
     * One word of my Turkish, slowed to 0.75x (pre-rendered), on the glasses' channel; skipped
     * while a voice line is active so voices never overlap. Logged as W_<track>_<i>.
     */
    playWordSlow(track: string, index: number): boolean {
        try {
            const clips = WORD_AUDIO[track];
            const clip = clips && index >= 0 && index < clips.length ? clips[index] : null;
            const audio = this.voiceChannel;
            if (!clip || !this.hasComponent(audio) || this.voiceActive) return false;
            const name = "W_" + track + "_" + index;
            this._voiceLog.push(name);
            this._lastVoice = name;
            audio.audioTrack = clip;
            audio.volume = this.fastVoice ? 0 : this.voiceVolume * this.glassesVolume;
            audio.play(1);
            return true;
        } catch (e) {
            print(LOG + " WARNING: playWordSlow failed: " + e);
            return false;
        }
    }

    resetLog(): void {
        this._voiceLog.length = 0;
        this._lastVoice = "";
        this._replayLog.length = 0;
        for (const k in this.firstPlayedClock) delete this.firstPlayedClock[k];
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
        if (this.queued) {
            const q = this.queued;
            if (q.gen !== this.voiceGen) {
                this.queued = null;
            } else if (!this.voiceBusy()) {
                this.queued = null;
                this.startVoice(q.name, q.gen);
            }
            return;
        }
        this.trackAudible();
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
        for (const audio of [this.voiceChannel, this.driverChannel]) {
            if (!this.hasComponent(audio)) continue;
            try {
                if (audio.isPlaying()) {
                    audio.stop(false);
                }
            } catch (e) {
                print(LOG + " WARNING: voice stop failed: " + e);
            }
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
            VO_Driver_Respect_TR: pick(this.VO_Driver_Respect_TR, ASSET_VO_Driver_Respect_TR),
            VO_Driver_Respect_EN: pick(this.VO_Driver_Respect_EN, ASSET_VO_Driver_Respect_EN),
            VO_Driver_Arrive_TR: pick(this.VO_Driver_Arrive_TR, ASSET_VO_Driver_Arrive_TR),
            VO_Driver_Arrive_EN: pick(this.VO_Driver_Arrive_EN, ASSET_VO_Driver_Arrive_EN),
            VO_Me_Quote_TR: pick(this.VO_Me_Quote_TR, ASSET_VO_Me_Quote_TR),
            VO_Driver_Laugh_TR: pick(this.VO_Driver_Laugh_TR, ASSET_VO_Driver_Laugh_TR),
            VO_Driver_Laugh_EN: pick(this.VO_Driver_Laugh_EN, ASSET_VO_Driver_Laugh_EN),
            VO_InEar_MeterOff_EN: pick(this.VO_InEar_MeterOff_EN, ASSET_VO_InEar_MeterOff_EN),
            VO_Me_Meter_TR: pick(this.VO_Me_Meter_TR, ASSET_VO_Me_Meter_TR),
            VO_Driver_Meter_TR: pick(this.VO_Driver_Meter_TR, ASSET_VO_Driver_Meter_TR),
            VO_Driver_Meter_EN: pick(this.VO_Driver_Meter_EN, ASSET_VO_Driver_Meter_EN),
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
