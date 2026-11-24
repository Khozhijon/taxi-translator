/**
 * TaxiTranslatorConversationController — taxi conversation flow (plain TS, NOT a component).
 *
 * Owns: conversation steps 1-5 (askDestination -> reply1 -> quotePrice -> reply2 ->
 *       driverAgrees), the wrong-turn Speak branch (chooseReply3 -> reply3 ->
 *       driverExplains) and the arrival ending (arrivalDemand -> awaitSpeak4 -> reply4 ->
 *       quoteReplay of his own earlier agreement -> driverLaughs -> paid). Mutates state.phase, drives the Windshield / SeatControls UI
 *       setters, the lizard driver and the audio. Every async step (voice onDone,
 *       scheduler task) is epoch-guarded so cancel() makes all pending work inert.
 * Inputs: none (@input-free). Constructed by Main from its OnStartEvent with ConversationDeps.
 * Must not: create text components, import UI kits, touch the scene graph, or start the
 *       ride / route itself (it calls deps.onRideRequested / deps.onExplanationDone).
 */
import {
    Scheduler,
    SFX,
    VOICE,
    LINE_GAP_SECONDS,
    FAST_VOICE_SECONDS,
    ARRIVAL_CARD_HOLD_SECONDS,
    RIDE_LOG_DELAY_SECONDS,
    LEARN_DELAY_SECONDS,
} from "./TaxiTranslatorSceneContracts";
import {
    DriverLine,
    MyReply,
    DRIVER_WHERE_TO,
    DRIVER_PRICE,
    DRIVER_AGREE,
    DRIVER_EXPLAIN,
    DRIVER_RESPECT,
    DRIVER_ARRIVE,
    DRIVER_LAUGH,
    DRIVER_METER,
    METER_TIP_TRACK,
    METER_TIP_TITLE,
    METER_TIP_BODY,
    meterEuros,
    ARRIVAL_WARNING_BODY,
    PAID_TITLE,
    PAID_BODY,
    quoteRecordedLine,
    fareCardText,
    fareCardCompact,
    RECAP_FOOTER,
    rideLogSavedLine,
    learnTitle,
    replyForRound,
    FAIR_PRICE,
    ASKED_PRICE,
    WARNING_TITLE,
    WARNING_BODY,
} from "./TaxiTranslatorDialogue";
import { TaxiTranslatorState } from "./TaxiTranslatorState";
import { mainRouteKm } from "./TaxiTranslatorRouteData";
import { WORD_TIMINGS } from "./TaxiTranslatorWordTimings";
import { TaxiTranslatorPronunciation } from "./TaxiTranslatorPronunciation";
import { TRACK_DURATIONS } from "./TaxiTranslatorSceneContracts";
import { TaxiTranslatorAudioController } from "./TaxiTranslatorAudioController";
import { TaxiTranslatorLizardController } from "./TaxiTranslatorLizardController";
import { TaxiTranslatorWindshieldUI } from "./TaxiTranslatorWindshieldUI";
import { TaxiTranslatorSeatControlsUI } from "./TaxiTranslatorSeatControlsUI";

export interface ConversationSettings {
    readHoldSeconds: number;
    fastVoice: boolean;
    /** Real ride: the pronunciation coach (the only mic use) never starts. */
    realRide?: boolean;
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
    private readonly coach = new TaxiTranslatorPronunciation();
    /** How many times the pronunciation coach was started this session (test hook: 0 in Real ride). */
    public coachStarts = 0;
    /** Last pronunciation result title (test hook). */
    public lastScore = "";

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

    /**
     * Arrival ending, called by the ride when the taxi stops ("arrived"): after the "You've
     * arrived" card, he turns round and asks €300 again; the WARNING returns.
     */
    beginArrival(): void {
        if (!this.deps.state.is("arrived")) return;
        const w = this.deps.windshield;
        const hold = this.settingsSafe().fastVoice ? FAST_VOICE_SECONDS : ARRIVAL_CARD_HOLD_SECONDS;
        this.schedule(hold, () => {
            if (!this.deps.state.is("arrived")) return;
            this.safe("windshield.hideArrivalReminder", () => w.hideArrivalReminder());
            this.deps.state.setPhase("arrivalDemand");
            this.speakDriverLine(
                DRIVER_ARRIVE,
                () => {
                    this.deps.state.setPhase("awaitSpeak4");
                    this.safe("seat.showSpeak", () => this.deps.seat.showSpeak());
                },
                () => {
                    this.safe("audio.playSfx", () => this.deps.audio.playSfx(SFX.alertChime));
                    this.safe("windshield.showWarning", () => w.showWarning(WARNING_TITLE, ARRIVAL_WARNING_BODY));
                },
                true,
            );
        });
    }

    /**
     * Meter-off scene (once, early in the ride; its phases pause the ride): the glasses notice
     * the dark taximeter and give an in-ear tip with a small yellow card; my turn to ask.
     */
    beginMeterTip(): void {
        if (!this.deps.state.is("riding")) return;
        const w = this.deps.windshield;
        this.deps.state.setPhase("meterTip");
        this.safe("windshield.showTip", () => w.showTip(METER_TIP_TITLE, METER_TIP_BODY));
        this.playVoiceGuarded(METER_TIP_TRACK, () => {
            this.deps.state.setPhase("awaitSpeak5");
            this.safe("seat.showSpeak", () => this.deps.seat.showSpeak());
        });
    }

    /** awaitSpeak1/2/4/5 -> chooseReply1/2/4/5; else false. */
    handleSpeak(): boolean {
        const state = this.deps.state;
        if (state.is("awaitSpeak1")) {
            state.setPhase("chooseReply1");
        } else if (state.is("awaitSpeak2")) {
            state.setPhase("chooseReply2");
        } else if (state.is("awaitSpeak4")) {
            state.setPhase("chooseReply4");
        } else if (state.is("awaitSpeak5")) {
            state.setPhase("chooseReply5");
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
        if (state.is("chooseReply4")) return 4;
        if (state.is("chooseReply5")) return 5;
        return 0;
    }

    private readReply(round: number): void {
        const reply: MyReply = replyForRound(round);
        const w = this.deps.windshield;
        this.deps.state.notePhrase({ tr: reply.trText, phonetic: reply.phonetic, meaning: reply.meaning, track: reply.trTrack }, true);
        this.safe("seat.hideAll", () => this.deps.seat.hideAll());
        this.safe("windshield.hideSubtitle", () => w.hideSubtitle());
        this.safe("windshield.showPhrase", () => w.showPhrase(reply.phonetic, reply.meaning));
        this.deps.state.setPhase(
            round === 1 ? "reply1Reading" : round === 2 ? "reply2Reading" : round === 3 ? "reply3Reading" : round === 4 ? "reply4Reading" : "reply5Reading",
        );

        const s = this.settingsSafe();
        const hold = s.fastVoice ? FAST_VOICE_SECONDS : s.readHoldSeconds;
        // v20: the mic (Spectacles ASR, device only) is used only for the optional pronunciation
        // score in Rehearse. Real ride never starts the coach, so it never opens the mic.
        const coachOn = !s.realRide;
        if (coachOn) {
            this.coachStarts++;
            this.safe("coach.start", () => this.coach.start(s.fastVoice));
        }
        this.schedule(hold, () => {
            this.safe("windshield.hidePhrase", () => w.hidePhrase());
            // Pronunciation score (or an honest "Practice mode: no mic"), shown briefly, non-blocking.
            if (coachOn) this.safe("coach.finish", () => {
                const r = this.coach.finish(reply.trText);
                this.lastScore = r.title;
                w.showScore(r.title, r.detail);
                this.schedule(s.fastVoice ? FAST_VOICE_SECONDS : 2.5, () => this.safe("hideScore", () => w.hideScore()));
            });
            // The first time in a ride I read Turkish myself, the driver is pleasantly
            // surprised (once per ride, user-requested), then the flow goes on as before.
            // Not in the short meter scene or at the arrival ending (those stay tight).
            if (!this.deps.state.respectShown && round !== 4 && round !== 5) {
                this.deps.state.respectShown = true;
                this.deps.state.setPhase("driverRespects");
                this.speakDriverLine(
                    DRIVER_RESPECT,
                    () => {
                        this.safe("windshield.hideSubtitle", () => w.hideSubtitle());
                        this.afterReply(round);
                    },
                    undefined,
                    true,
                );
                return;
            }
            this.afterReply(round);
        });
    }

    private playReply(round: number): void {
        const reply: MyReply = replyForRound(round);
        const w = this.deps.windshield;
        this.deps.state.notePhrase({ tr: reply.trText, phonetic: reply.phonetic, meaning: reply.meaning, track: reply.trTrack }, false);
        this.safe("seat.hideAll", () => this.deps.seat.hideAll());
        this.safe("windshield.hidePhrase", () => w.hidePhrase());
        // My Turkish with karaoke while the glasses say it, the English underneath.
        this.safe("windshield.showSubtitle", () => {
            w.setSubtitleSpeaker("You", "");
            w.showSubtitle(reply.trText, reply.meaning);
            w.karaoke(this.timingsFor(reply.trTrack, reply.trText), this.clockFor(reply.trTrack));
        });
        this.deps.state.setPhase(
            round === 1 ? "reply1Playing" : round === 2 ? "reply2Playing" : round === 3 ? "reply3Playing" : round === 4 ? "reply4Playing" : "reply5Playing",
        );

        this.playVoiceGuarded(reply.trTrack, () => {
            this.safe("windshield.hideSubtitle", () => w.hideSubtitle());
            this.afterReply(round);
        });
    }

    private afterReply(round: number): void {
        if (round === 1) this.quotePrice();
        else if (round === 2) this.driverAgrees();
        else if (round === 4) this.quoteReplay();
        else if (round === 5) this.driverMeterOn();
        else this.driverExplains();
    }

    /**
     * The glasses replay his real earlier recording of the agreement, with a yellow quote card
     * stamped with the clock time when that line actually played. Truthful only: if he never
     * said it this ride (no agreement, or it never played), there is no quote.
     */
    private quoteReplay(): void {
        const w = this.deps.windshield;
        const agreed = this.deps.state.agreed;
        let clock = "";
        this.safe("audio.playedAtClock", () => {
            clock = this.deps.audio.playedAtClock(VOICE.agreeTr);
        });
        if (!agreed || !clock) {
            print(LOG_TAG + " no agreement heard this ride: skipping the quote replay");
            this.driverLaughs();
            return;
        }
        this.deps.state.setPhase("quoteReplay");
        this.safe("windshield.hideSubtitle", () => w.hideSubtitle());
        // v19: the brief practice-score card (after "Read it myself") gives way to the quote, so the
        // WARNING + quote never stack with a third card.
        this.safe("windshield.hideScore", () => w.hideScore());
        this.safe("windshield.showQuote", () =>
            w.showQuote(agreed.driverWordsTr, agreed.driverWordsEn, quoteRecordedLine(clock)),
        );
        this.playVoiceGuarded(VOICE.agreeTr, () => this.driverLaughs(), true);
    }

    /** He switches the meter on ("Açtım bak" lights it), then the ride goes on. */
    private driverMeterOn(): void {
        const w = this.deps.windshield;
        this.deps.state.setPhase("driverMeterOn");
        this.speakDriverLine(
            DRIVER_METER,
            () => {
                this.safe("windshield.hideSubtitle", () => w.hideSubtitle());
                this.safe("windshield.hideTip", () => w.hideTip());
                this.safe("lizard.turnToRoad", () => {
                    if (this.deps.lizard) this.deps.lizard.turnToRoad();
                });
                this.deps.state.setPhase("riding");
            },
            () => {
                this.deps.state.meterOn = true;
            },
            true,
        );
    }

    /** He laughs and takes €30; the WARNING turns into the green Paid card. The end. */
    private driverLaughs(): void {
        const w = this.deps.windshield;
        this.deps.state.setPhase("driverLaughs");
        this.speakDriverLine(
            DRIVER_LAUGH,
            () => {
                this.safe("windshield.hideSubtitle", () => w.hideSubtitle());
                this.safe("windshield.hideQuote", () => w.hideQuote());
                this.safe("windshield.showPaid", () => w.showPaid(PAID_TITLE, PAID_BODY));
                this.deps.state.setPhase("paid");
                const fast = this.settingsSafe().fastVoice;
                this.schedule(fast ? FAST_VOICE_SECONDS : RIDE_LOG_DELAY_SECONDS, () => {
                    this.safe("windshield.showRideLog", () =>
                        w.showRideLog("Ride log", this.rideLogLines(), rideLogSavedLine()),
                    );
                    this.schedule(fast ? FAST_VOICE_SECONDS : LEARN_DELAY_SECONDS, () => {
                        const st = this.deps.state;
                        const mine = st.readPhrases.length > 0;
                        const list = (mine ? st.readPhrases : st.playedPhrases).slice(0, 3);
                        this.safe("windshield.showLearn", () => {
                            w.hideObjectCard();
                            w.showLearn(learnTitle(mine), list, st.collectedWords.slice(), RECAP_FOOTER);
                        });
                    });
                });
            },
            undefined,
            true,
        );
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
                // One fare card (v18): estimate + asked price + x10, labelled as sample data.
                this.safe("windshield.showExplanation", () => {
                    const f = fareCardText(mainRouteKm());
                    const c = fareCardCompact(mainRouteKm());
                    w.setFareCompact(c.fair, c.asked, c.note);
                    w.showExplanation(f.estimate, f.fair, f.asked, f.note);
                });
            },
        );
    }

    private driverAgrees(): void {
        const w = this.deps.windshield;
        this.deps.state.setPhase("driverAgrees");
        this.safe("windshield.hideWarning", () => w.hideWarning());
        this.safe("windshield.hideExplanation", () => w.hideExplanation());
        this.safe("windshield.hideFare", () => w.hideFare());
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

    /**
     * What the driver said and when (device clock when each line first actually played this
     * ride). Lines that never played are left out, so the log stays truthful.
     */
    private rideLogLines(): string[] {
        const a = this.deps.audio;
        const at = (track: string) => {
            let c = "";
            this.safe("audio.playedAtClock", () => {
                c = a.playedAtClock(track);
            });
            return c;
        };
        const out: string[] = [];
        const add = (track: string, text: string) => {
            const c = at(track);
            if (c) out.push(c + "  " + text);
        };
        add(VOICE.priceTr, "Asked €" + ASKED_PRICE + ": \u201CÜç yüz avro.\u201D");
        const agreedAt = at(VOICE.agreeTr);
        // Time first, like the other lines (no colon right after the digits, which read as "23:2:").
        if (agreedAt) out.push(agreedAt + "  Agreed €" + FAIR_PRICE + " (his words): \u201COtuz avro.\u201D");
        add(VOICE.arriveTr, "Asked €" + ASKED_PRICE + " again at the hotel");
        add(VOICE.laughTr, "Accepted €" + FAIR_PRICE + ": \u201CHakl\u0131s\u0131n abi.\u201D");
        if (this.deps.state.meterOn) {
            out.push("Meter at the hotel: €" + meterEuros(mainRouteKm(), 1).toFixed(2));
        }
        return out;
    }

    // ------------------------------------------------------------------ driver line

    /**
     * Driver's TR line (the lizard talks) -> stop talking -> betweenLines -> gap -> the glasses'
     * EN translation (in-ear voice, the lizard is silent) -> onDone.
     */
    private speakDriverLine(line: DriverLine, onDone: () => void, betweenLines?: () => void, trSubtitleFirst: boolean = false): void {
        const lizard = this.deps.lizard;
        this.safe("lizard.turnToUser", () => {
            if (lizard) lizard.turnToUser();
        });
        this.safe("lizard.setTalking", () => {
            if (lizard) lizard.setTalking(true);
        });
        // Usually the English translation shows for the whole line; with trSubtitleFirst the
        // driver's Turkish words show while he speaks, then the English with the glasses' voice.
        this.safe("windshield.showSubtitle", () => {
            // Real ride shows who speaks and, under a translation, the Turkish original small.
            this.deps.windshield.setSubtitleSpeaker("Driver", trSubtitleFirst ? "" : line.trText);
            this.deps.windshield.showSubtitle(trSubtitleFirst ? line.trText : line.enSubtitle);
            if (trSubtitleFirst) this.deps.windshield.karaoke(this.timingsFor(line.trTrack, line.trText), this.clockFor(line.trTrack));
        });

        this.playVoiceGuarded(line.trTrack, () => {
            if (trSubtitleFirst) {
                this.safe("windshield.showSubtitle", () => {
                    this.deps.windshield.setSubtitleSpeaker("Driver", line.trText);
                    this.deps.windshield.showSubtitle(line.enSubtitle);
                });
            }
            // The driver only speaks Turkish; the English line is the glasses' translation.
            this.safe("lizard.setTalking", () => {
                if (lizard) lizard.setTalking(false);
            });
            if (betweenLines) this.safe("betweenLines", betweenLines);
            const gap = this.settingsSafe().fastVoice ? 0 : LINE_GAP_SECONDS;
            this.schedule(gap, () => {
                this.playVoiceGuarded(line.enTrack, () => {
                    onDone();
                });
            });
        });
    }

    // ------------------------------------------------------------------ helpers

    /** Per-word timings for a Turkish line (word-timings.json; else spread by character length). */
    timingsFor(track: string, text: string): { s: number; e: number }[] {
        const words = text.split(" ");
        const t = WORD_TIMINGS[track];
        if (t && t.length === words.length) return t.map((x) => ({ s: x.s, e: x.e }));
        const dur = TRACK_DURATIONS[track] ?? 2;
        const total = words.reduce((a, w) => a + w.length + 1, 0);
        let acc = 0;
        return words.map((w) => {
            const s = (acc / total) * dur;
            acc += w.length + 1;
            return { s, e: (acc / total) * dur };
        });
    }

    /** Seconds since `track` started playing (-1 until it does). */
    private clockFor(track: string): () => number {
        const a = this.deps.audio;
        return () => (a.currentVoice === track ? getTime() - a.currentVoiceStart : -1);
    }

    /** Plays a voice track; onDone runs once, only if the epoch is unchanged. */
    private playVoiceGuarded(track: string, onDone: () => void, replay: boolean = false): void {
        const myEpoch = this.epoch;
        let fired = false;
        const done = () => {
            if (fired) return;
            fired = true;
            if (myEpoch !== this.epoch) return;
            onDone();
        };
        try {
            this.deps.audio.playVoice(track, done, replay);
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
