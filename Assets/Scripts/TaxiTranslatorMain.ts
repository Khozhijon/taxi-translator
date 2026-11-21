/**
 * TaxiTranslatorMain — entry orchestrator (@component on SceneObject "TaxiTranslatorMain",
 * placed LAST in the hierarchy so every UI module awakes first).
 *
 * Owns: @input validation, construction of State / Conversation / Ride controllers, the
 *       frame scheduler, wiring UI intent events -> controllers, button/appear SFX, and
 *       the LEAF test hooks (state, phaseLog, lastVoice, voiceLog, rideSpeed, fastVoice,
 *       getRideProgress, isAlertActive, skipToRide, skipToWrongTurn, skipToArrival, restart).
 * Inputs: windshieldUI, seatControlsUI, routeMapUI, alertFrameUI, audio, lizard (optional),
 *         timing settings, debug knobs.
 * Must not: create text or UIKit primitives, own domain logic, or touch sibling components
 *           from onAwake (everything cross-component runs from OnStartEvent).
 */
import { TaxiTranslatorWindshieldUI } from "./TaxiTranslatorWindshieldUI";
import { TaxiTranslatorSeatControlsUI } from "./TaxiTranslatorSeatControlsUI";
import { TaxiTranslatorRouteMapUI } from "./TaxiTranslatorRouteMapUI";
import { TaxiTranslatorAlertFrameUI } from "./TaxiTranslatorAlertFrameUI";
import { TaxiTranslatorAudioController } from "./TaxiTranslatorAudioController";
import { TaxiTranslatorLizardController } from "./TaxiTranslatorLizardController";
import { TaxiTranslatorState } from "./TaxiTranslatorState";
import { TaxiTranslatorConversationController } from "./TaxiTranslatorConversationController";
import { TaxiTranslatorRideController } from "./TaxiTranslatorRideController";
import { Scheduler, SFX } from "./TaxiTranslatorSceneContracts";
import { DRIVER_AGREE, FAIR_PRICE } from "./TaxiTranslatorDialogue";
import { RIDE_PROGRESS_AT_W } from "./TaxiTranslatorRouteData";

const TAG = "[TaxiTranslator]";

/** Time-based one-shot task list, ticked from Main's UpdateEvent. */
class FrameScheduler implements Scheduler {
    private nextId = 1;
    private tasks: { id: number; due: number; fn: () => void }[] = [];

    after(seconds: number, fn: () => void): number {
        const id = this.nextId++;
        // <= 0 -> next tick (never synchronously)
        this.tasks.push({ id: id, due: getTime() + Math.max(seconds, 0), fn: fn });
        return id;
    }

    cancel(id: number): void {
        this.tasks = this.tasks.filter((t) => t.id !== id);
    }

    cancelAll(): void {
        this.tasks = [];
    }

    tick(now: number): void {
        if (this.tasks.length === 0) return;
        const due = this.tasks.filter((t) => t.due <= now);
        if (due.length === 0) return;
        this.tasks = this.tasks.filter((t) => t.due > now);
        for (const t of due) {
            try {
                t.fn();
            } catch (e) {
                print(TAG + " scheduled task failed: " + e);
            }
        }
    }
}

@component
export class TaxiTranslatorMain extends BaseScriptComponent {
    @ui.group_start("References")
    @input
    @hint("TaxiTranslatorWindshieldUI on WindshieldUI")
    windshieldUI!: TaxiTranslatorWindshieldUI;

    @input
    @hint("TaxiTranslatorSeatControlsUI on SeatControls")
    seatControlsUI!: TaxiTranslatorSeatControlsUI;

    @input
    @hint("TaxiTranslatorRouteMapUI on RouteMap")
    routeMapUI!: TaxiTranslatorRouteMapUI;

    @input
    @hint("TaxiTranslatorAlertFrameUI on RedEdgeFrame (Camera child)")
    alertFrameUI!: TaxiTranslatorAlertFrameUI;

    @input
    @hint("TaxiTranslatorAudioController on TaxiTranslatorAudio")
    audio!: TaxiTranslatorAudioController;

    @input
    @allowUndefined
    @hint("TaxiTranslatorLizardController on LizardDriver (optional)")
    lizard!: TaxiTranslatorLizardController;
    @ui.group_end

    @ui.group_start("Settings")
    @input
    @hint("Seconds before the driver asks where to")
    @widget(new SliderWidget(0, 5, 0.1))
    startDelaySeconds: number = 1.5;

    @input
    @hint("How long the Read-it-myself phrase stays before the driver replies")
    @widget(new SliderWidget(2, 15, 0.5))
    readHoldSeconds: number = 6;

    @input
    @hint("Total ride time at rideSpeed 1 (legs 8/9/7 of 24 s)")
    @widget(new SliderWidget(10, 90, 1))
    rideSeconds: number = 24;

    @input
    @hint("Off-route to red-frame delay")
    @widget(new SliderWidget(1, 5, 0.1))
    alertDelaySeconds: number = 2.5;

    @input
    @hint("Dot holds while the alert awaits It's fine / Speak")
    pauseRideOnAlert: boolean = true;
    @ui.group_end

    @ui.group_start("Debug")
    @input
    @hint("Ride speed multiplier (test hook, settable at runtime)")
    @widget(new SliderWidget(0.25, 10, 0.25))
    rideSpeed: number = 1;

    @input
    @hint("Skip voice waits: 0.2 s instead of clip end (test hook)")
    fastVoice: boolean = false;

    @input
    @hint("Wireframe every collider in the scene (takes effect on preview restart)")
    debugColliders: boolean = false;
    @ui.group_end

    private gameState: TaxiTranslatorState = new TaxiTranslatorState();
    private scheduler: FrameScheduler = new FrameScheduler();
    private conversation: TaxiTranslatorConversationController | null = null;
    private ride: TaxiTranslatorRideController | null = null;
    private refsOk = false;
    private started = false;
    private beginTaskId = 0;

    // ---------------------------------------------------------------- test hooks
    get state(): string {
        return this.gameState.phase;
    }

    get phaseLog(): string[] {
        return this.gameState.phaseLog;
    }

    get lastVoice(): string {
        return this.started ? this.audio.lastVoice : "";
    }

    get voiceLog(): string[] {
        return this.started ? this.audio.voiceLog : [];
    }

    getRideProgress(): number {
        return this.ride ? this.ride.getProgress() : 0;
    }

    isAlertActive(): boolean {
        return this.ride ? this.ride.isAlertActive() : false;
    }

    skipToRide(): void {
        if (!this.ready("skipToRide")) return;
        this.stopEverything();
        if (!this.gameState.agreed) {
            this.gameState.recordAgreed({
                price: FAIR_PRICE,
                driverWordsTr: DRIVER_AGREE.trText,
                driverWordsEn: DRIVER_AGREE.enSubtitle,
            });
        }
        this.gameState.alertResolved = false;
        this.gameState.routeRedrawn = false;
        if (this.lizard) this.lizard.snapToRoad();
        this.ride.startRide();
    }

    skipToWrongTurn(): void {
        if (!this.ready("skipToWrongTurn")) return;
        this.skipToRide();
        this.ride.jumpTo(RIDE_PROGRESS_AT_W);
    }

    skipToArrival(): void {
        if (!this.ready("skipToArrival")) return;
        this.skipToRide();
        this.gameState.alertResolved = true;
        this.ride.jumpTo(1);
    }

    restart(): void {
        if (!this.ready("restart")) return;
        this.stopEverything();
        this.audio.resetLog();
        this.gameState.reset();
        if (this.lizard) this.lizard.snapToRoad();
        this.scheduleBegin();
    }

    // ---------------------------------------------------------------- lifecycle
    onAwake(): void {
        // Own-component work only: validate refs, bind events.
        const missing: string[] = [];
        if (!this.windshieldUI) missing.push("windshieldUI");
        if (!this.seatControlsUI) missing.push("seatControlsUI");
        if (!this.routeMapUI) missing.push("routeMapUI");
        if (!this.alertFrameUI) missing.push("alertFrameUI");
        if (!this.audio) missing.push("audio");
        if (missing.length > 0) {
            print(TAG + " Main: required @input not wired (" + missing.join(", ") + "). Check bootstrap wiring.");
            return;
        }
        if (!this.lizard) print(TAG + " Main: lizard not wired — driver will not turn (optional).");
        this.refsOk = true;
        this.createEvent("OnStartEvent").bind(() => this.onStart());
        this.createEvent("UpdateEvent").bind(() => this.onUpdate());
    }

    private onStart(): void {
        if (!this.refsOk) return;
        const settingsConversation = () => ({
            readHoldSeconds: this.readHoldSeconds,
            fastVoice: this.fastVoice,
        });
        const settingsRide = () => ({
            rideSeconds: this.rideSeconds,
            alertDelaySeconds: this.alertDelaySeconds,
            pauseRideOnAlert: this.pauseRideOnAlert,
            rideSpeed: this.rideSpeed,
        });

        this.audio.fastVoice = this.fastVoice;

        this.ride = new TaxiTranslatorRideController({
            state: this.gameState,
            audio: this.audio,
            routeMap: this.routeMapUI,
            windshield: this.windshieldUI,
            seat: this.seatControlsUI,
            alertFrame: this.alertFrameUI,
            scheduler: this.scheduler,
            settings: settingsRide,
        });

        this.conversation = new TaxiTranslatorConversationController({
            state: this.gameState,
            audio: this.audio,
            lizard: this.lizard ? this.lizard : null,
            windshield: this.windshieldUI,
            seat: this.seatControlsUI,
            scheduler: this.scheduler,
            settings: settingsConversation,
            onRideRequested: () => {
                if (this.ride) this.ride.startRide();
            },
            onExplanationDone: () => {
                if (this.ride) this.ride.finishExplanation();
            },
        });

        this.wireUiEvents();
        this.hideAllUi();
        this.ride.initMap();
        if (this.lizard) this.lizard.snapToRoad();

        if (this.debugColliders) this.setColliderDebugInScene(true);

        this.started = true;
        this.scheduleBegin();
        print(TAG + " Main started; driver speaks in " + this.startDelaySeconds + " s");
    }

    private onUpdate(): void {
        if (!this.started) return;
        this.audio.fastVoice = this.fastVoice;
        this.scheduler.tick(getTime());
        if (this.ride) this.ride.tick(getDeltaTime());
    }

    // ---------------------------------------------------------------- wiring
    private wireUiEvents(): void {
        const seat = this.seatControlsUI;
        seat.onSpeak.add(() => {
            this.click();
            if (this.conversation) this.conversation.handleSpeak();
        });
        seat.onReadItMyself.add(() => {
            this.click();
            if (this.conversation) this.conversation.handleReadItMyself();
        });
        seat.onPlayItAloud.add(() => {
            this.click();
            if (this.conversation) this.conversation.handlePlayItAloud();
        });
        seat.onItsFine.add(() => {
            this.click();
            if (this.ride) this.ride.resolveAlertFine();
        });
        seat.onWrongTurnSpeak.add(() => {
            this.click();
            if (this.conversation) this.conversation.handleWrongTurnSpeak();
        });
        this.windshieldUI.onPanelShown.add((_panel: string) => {
            this.audio.playSfx(SFX.uiAppear);
        });
    }

    private click(): void {
        this.audio.playSfx(SFX.buttonClick);
    }

    private scheduleBegin(): void {
        this.scheduler.cancel(this.beginTaskId);
        this.beginTaskId = this.scheduler.after(this.startDelaySeconds, () => {
            if (this.conversation) this.conversation.begin();
        });
    }

    /** Cancel every pending step and voice, reset the ride, hide all UI. Keeps state.phase. */
    private stopEverything(): void {
        this.scheduler.cancelAll();
        if (this.conversation) this.conversation.cancel();
        this.audio.stopVoice();
        if (this.ride) this.ride.reset();
        this.hideAllUi();
    }

    private hideAllUi(): void {
        this.safe("windshield.hideAll", () => this.windshieldUI.hideAll());
        this.safe("seat.hideAll", () => this.seatControlsUI.hideAll());
        this.safe("alertFrame.hide", () => this.alertFrameUI.hide());
    }

    private ready(hook: string): boolean {
        if (!this.started || !this.ride || !this.conversation) {
            print(TAG + " " + hook + "() ignored: Main has not started yet");
            return false;
        }
        return true;
    }

    private safe(label: string, fn: () => void): void {
        try {
            fn();
        } catch (e) {
            print(TAG + " " + label + " failed: " + e);
        }
    }

    // ---------------------------------------------------------------- debug
    private setColliderDebugInScene(enable: boolean): void {
        const n = global.scene.getRootObjectsCount();
        for (let i = 0; i < n; i++) this.setColliderDebugAll(global.scene.getRootObject(i), enable);
    }

    // Toggles debugDrawEnabled on every ColliderComponent / BodyComponent under obj.
    private setColliderDebugAll(obj: SceneObject, enable: boolean): void {
        const c = obj.getComponent("Physics.ColliderComponent") as ColliderComponent | null;
        if (c) c.debugDrawEnabled = enable;
        const b = obj.getComponent("Physics.BodyComponent") as ColliderComponent | null;
        if (b) b.debugDrawEnabled = enable;
        for (let i = 0; i < obj.getChildrenCount(); i++) {
            this.setColliderDebugAll(obj.getChild(i), enable);
        }
    }
}
