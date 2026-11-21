/**
 * TaxiTranslatorConversationController — taxi conversation flow (plain TS, NOT a component).
 *
 * Owns: conversation steps 1-5 (askDestination -> reply1 -> quotePrice -> reply2 ->
 *       driverAgrees) and the wrong-turn Speak branch (chooseReply3 -> reply3 ->
 *       driverExplains). Mutates state.phase, drives the Windshield / SeatControls UI
 *       setters, the lizard driver and the audio. Every async step (voice onDone,
 *       scheduler task) is epoch-guarded so cancel() makes all pending work inert.
 * Inputs: none (@input-free). Constructed by Main from its OnStartEvent with ConversationDeps.
 * Must not: create text components, import UI kits, touch the scene graph, or start the
 *       ride / route itself (it calls deps.onRideRequested / deps.onExplanationDone).
 */
import { Scheduler, SFX, LINE_GAP_SECONDS, FAST_VOICE_SECONDS } from "./TaxiTranslatorSceneContracts";
import {
    DriverLine,
    MyReply,
    DRIVER_WHERE_TO,
    DRIVER_PRICE,
    DRIVER_AGREE,
    DRIVER_EXPLAIN,
    replyForRound,
    FAIR_PRICE,
    WARNING_TITLE,
    WARNING_BODY,
    EXPLANATION_BODY,
    EXPLANATION_FAIR,
    EXPLANATION_ASKED,
} from "./TaxiTranslatorDialogue";
import { TaxiTranslatorState } from "./TaxiTranslatorState";
import { TaxiTranslatorAudioController } from "./TaxiTranslatorAudioController";
import { TaxiTranslatorLizardController } from "./TaxiTranslatorLizardController";
import { TaxiTranslatorWindshieldUI } from "./TaxiTranslatorWindshieldUI";
import { TaxiTranslatorSeatControlsUI } from "./TaxiTranslatorSeatControlsUI";

export interface ConversationSettings {
    readHoldSeconds: number;
    fastVoice: boolean;
}

export interface ConversationDeps {
    state: TaxiTranslatorState;
    audio: TaxiTranslatorAudioController;
    lizard: TaxiTranslatorLizardController | null;
    windshield: TaxiTranslatorWindshieldUI;
    seat: TaxiTranslatorSeatControlsUI;
    scheduler: Scheduler;
    settings: () => ConversationSettings;
    /** Called when driverAgrees finishes (Main starts the ride -> phase "riding"). */
    onRideRequested: () => void;
    /** Called when driverExplains finishes (Main/ride hides frame, redraws route, -> "riding"). */
    onExplanationDone: () => void;
}

const LOG_TAG = "[TaxiTranslatorConversation]";

export class TaxiTranslatorConversationController {
    private readonly deps: ConversationDeps;
    private epoch = 0;
    private readonly pendingIds: { [id: number]: boolean } = {};

    constructor(deps: ConversationDeps) {
        this.deps = deps;
    }

    // ------------------------------------------------------------------ public API

    /** Only if phase === "intro": -> askDestination. */
    begin(): void {
        if (!this.deps.state.is("intro")) return;
        this.deps.state.setPhase("askDestination");
        this.speakDriverLine(DRIVER_WHERE_TO, () => {
            this.deps.state.setPhase("awaitSpeak1");
            this.safe("seat.showSpeak", () => this.deps.seat.showSpeak());
            // subtitle stays visible
        });
    }

    /** awaitSpeak1 -> chooseReply1, awaitSpeak2 -> chooseReply2; else false. */
    handleSpeak(): boolean {
        const state = this.deps.state;
        if (state.is("awaitSpeak1")) {
            state.setPhase("chooseReply1");
        } else if (state.is("awaitSpeak2")) {
            state.setPhase("chooseReply2");
        } else {
            return false;
        }
        this.safe("seat.showReplyChoices", () => this.deps.seat.showReplyChoices());
        return true;
    }

    /** chooseReplyN -> replyNReading; else false. */
    handleReadItMyself(): boolean {
        const round = this.currentChooseRound();
        if (round === 0) return false;
        this.readReply(round);
        return true;
    }

    /** chooseReplyN -> replyNPlaying; else false. */
    handlePlayItAloud(): boolean {
        const round = this.currentChooseRound();
        if (round === 0) return false;
        this.playReply(round);
        return true;
    }

    /** Only in wrongTurnAlert -> chooseReply3 (red frame stays); else false. */
    handleWrongTurnSpeak(): boolean {
        if (!this.deps.state.is("wrongTurnAlert")) return false;
        this.deps.state.setPhase("chooseReply3");
        this.safe("seat.showReplyChoices", () => this.deps.seat.showReplyChoices());
        return true;
    }

    /** Invalidate every pending step, stop the voice, stop the lizard talking. */
    cancel(): void {
        this.epoch++;
        for (const key in this.pendingIds) {
            const id = Number(key);
            this.safe("scheduler.cancel", () => this.deps.scheduler.cancel(id));
        }
        for (const key in this.pendingIds) {
            delete this.pendingIds[key];
        }
        this.safe("audio.stopVoice", () => this.deps.audio.stopVoice());
        this.safe("lizard.setTalking", () => {
            if (this.deps.lizard) this.deps.lizard.setTalking(false);
        });
    }

    // ------------------------------------------------------------------ rounds

    private currentChooseRound(): number {
        const state = this.deps.state;
        if (state.is("chooseReply1")) return 1;
        if (state.is("chooseReply2")) return 2;
        if (state.is("chooseReply3")) return 3;
        return 0;
    }

    private readReply(round: number): void {
        const reply: MyReply = replyForRound(round);
        const w = this.deps.windshield;
        this.safe("seat.hideAll", () => this.deps.seat.hideAll());
        this.safe("windshield.hideSubtitle", () => w.hideSubtitle());
        this.safe("windshield.showPhrase", () => w.showPhrase(reply.phonetic, reply.meaning));
        this.deps.state.setPhase(round === 1 ? "reply1Reading" : round === 2 ? "reply2Reading" : "reply3Reading");

        const s = this.settingsSafe();
        const hold = s.fastVoice ? FAST_VOICE_SECONDS : s.readHoldSeconds;
        this.schedule(hold, () => {
            this.safe("windshield.hidePhrase", () => w.hidePhrase());
            this.afterReply(round);
        });
    }

    private playReply(round: number): void {
        const reply: MyReply = replyForRound(round);
        const w = this.deps.windshield;
        this.safe("seat.hideAll", () => this.deps.seat.hideAll());
        this.safe("windshield.hidePhrase", () => w.hidePhrase());
        this.safe("windshield.showSubtitle", () => w.showSubtitle(reply.meaning));
        this.deps.state.setPhase(round === 1 ? "reply1Playing" : round === 2 ? "reply2Playing" : "reply3Playing");

        this.playVoiceGuarded(reply.trTrack, () => {
            this.safe("windshield.hideSubtitle", () => w.hideSubtitle());
            this.afterReply(round);
        });
    }

    private afterReply(round: number): void {
        if (round === 1) this.quotePrice();
        else if (round === 2) this.driverAgrees();
        else this.driverExplains();
    }

    private quotePrice(): void {
        const w = this.deps.windshield;
        this.deps.state.setPhase("quotePrice");
        this.speakDriverLine(
            DRIVER_PRICE,
            () => {
                this.deps.state.setPhase("awaitSpeak2");
                this.safe("seat.showSpeak", () => this.deps.seat.showSpeak());
            },
            () => {
                this.safe("audio.playSfx", () => this.deps.audio.playSfx(SFX.alertChime));
                this.safe("windshield.showWarning", () => w.showWarning(WARNING_TITLE, WARNING_BODY));
                this.safe("windshield.showExplanation", () =>
                    w.showExplanation(EXPLANATION_BODY, EXPLANATION_FAIR, EXPLANATION_ASKED),
                );
            },
        );
    }

    private driverAgrees(): void {
        const w = this.deps.windshield;
        this.deps.state.setPhase("driverAgrees");
        this.safe("windshield.hideWarning", () => w.hideWarning());
        this.safe("windshield.hideExplanation", () => w.hideExplanation());
        this.deps.state.recordAgreed({
            price: FAIR_PRICE,
            driverWordsTr: DRIVER_AGREE.trText,
            driverWordsEn: DRIVER_AGREE.enSubtitle,
        });
        this.speakDriverLine(DRIVER_AGREE, () => {
            this.safe("windshield.hideSubtitle", () => w.hideSubtitle());
            this.safe("lizard.turnToRoad", () => {
                if (this.deps.lizard) this.deps.lizard.turnToRoad();
            });
            this.safe("deps.onRideRequested", () => this.deps.onRideRequested());
        });
    }

    private driverExplains(): void {
        const w = this.deps.windshield;
        this.deps.state.setPhase("driverExplains");
        this.speakDriverLine(DRIVER_EXPLAIN, () => {
            this.safe("windshield.hideSubtitle", () => w.hideSubtitle());
            this.safe("lizard.turnToRoad", () => {
                if (this.deps.lizard) this.deps.lizard.turnToRoad();
            });
            this.safe("deps.onExplanationDone", () => this.deps.onExplanationDone());
        });
    }

    // ------------------------------------------------------------------ driver line

    /** TR line -> betweenLines -> gap -> EN line -> stop talking -> onDone. */
    private speakDriverLine(line: DriverLine, onDone: () => void, betweenLines?: () => void): void {
        const lizard = this.deps.lizard;
        this.safe("lizard.turnToUser", () => {
            if (lizard) lizard.turnToUser();
        });
        this.safe("lizard.setTalking", () => {
            if (lizard) lizard.setTalking(true);
        });
        this.safe("windshield.showSubtitle", () => this.deps.windshield.showSubtitle(line.enSubtitle));

        this.playVoiceGuarded(line.trTrack, () => {
            if (betweenLines) this.safe("betweenLines", betweenLines);
            const gap = this.settingsSafe().fastVoice ? 0 : LINE_GAP_SECONDS;
            this.schedule(gap, () => {
                this.playVoiceGuarded(line.enTrack, () => {
                    this.safe("lizard.setTalking", () => {
                        if (lizard) lizard.setTalking(false);
                    });
                    onDone();
                });
            });
        });
    }

    // ------------------------------------------------------------------ helpers

    /** Plays a voice track; onDone runs once, only if the epoch is unchanged. */
    private playVoiceGuarded(track: string, onDone: () => void): void {
        const myEpoch = this.epoch;
        let fired = false;
        const done = () => {
            if (fired) return;
            fired = true;
            if (myEpoch !== this.epoch) return;
            onDone();
        };
        try {
            this.deps.audio.playVoice(track, done);
        } catch (e) {
            print(LOG_TAG + " audio.playVoice(" + track + ") threw: " + e + " — continuing");
            // A failed voice must not stall the flow.
            this.schedule(0, done);
        }
    }

    /** Scheduler task tracked for cancel() and guarded by the current epoch. */
    private schedule(seconds: number, fn: () => void): void {
        const myEpoch = this.epoch;
        let id = -1;
        id = this.deps.scheduler.after(seconds, () => {
            delete this.pendingIds[id];
            if (myEpoch !== this.epoch) return;
            fn();
        });
        this.pendingIds[id] = true;
    }

    private settingsSafe(): ConversationSettings {
        try {
            const s = this.deps.settings();
            if (s) return s;
        } catch (e) {
            print(LOG_TAG + " settings() threw: " + e);
        }
        return { readHoldSeconds: 3, fastVoice: false };
    }

    /** Runs a cross-module call; a throw is printed and the flow continues. */
    private safe(label: string, fn: () => void): void {
        try {
            fn();
        } catch (e) {
            print(LOG_TAG + " " + label + " threw: " + e + " — continuing");
        }
    }
}
