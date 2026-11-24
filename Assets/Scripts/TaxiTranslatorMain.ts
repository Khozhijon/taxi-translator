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
import { TaxiTranslatorSeatRecenter } from "./TaxiTranslatorSeatRecenter";
import { TaxiTranslatorConversationController } from "./TaxiTranslatorConversationController";
import { TaxiTranslatorRideController } from "./TaxiTranslatorRideController";
import { Scheduler, SFX } from "./TaxiTranslatorSceneContracts";
import { DRIVER_AGREE, FAIR_PRICE, HONEST_DETOUR_BODY, HONEST_DETOUR_TITLE, meterEuros } from "./TaxiTranslatorDialogue";
import { RIDE_PROGRESS_AT_R, RIDE_PROGRESS_AT_W, mainRouteKm } from "./TaxiTranslatorRouteData";
import {
    REAL_RIDE_LAYOUT,
    REAL_RIDE_MAP,
    TaxiTranslatorRealRideHud,
    driverVoicePosition,
    slotPosition,
} from "./TaxiTranslatorRealRideHud";

/** How long the text-only "Good call" line stays after the detour rejoins the route. */
const HONEST_LINE_SECONDS = 5;

/**
 * Real ride hides the whole rehearsal world so the real world shows through the glasses:
 * the cabin + driver + dashboard + props (car interior root), the street and city, the
 * passenger's cartoon body/hand, and the tap-to-learn cabin objects. The HUD (windshield
 * cards, map panel, alert frame, seat buttons) stays.
 */
const REHEARSAL_ONLY = ["StandIn_CarInterior", "StreetWorld", "PassengerHandRig", "PassengerHead", "LearnObjects"];
/** Phases of the ride itself (the Real-ride meter readout shows during these). */
const RIDE_HUD_PHASES = [
    "meterTip", "awaitSpeak5", "chooseReply5", "reply5Reading", "reply5Playing", "driverMeterOn",
    "riding", "offRoute", "wrongTurnAlert", "chooseReply3", "reply3Reading", "reply3Playing",
    "driverExplains", "arrived",
];
const MODE_TITLE = "Taxi Translator";
const MODE_BODY =
    "Rehearse: practise the ride in a virtual Istanbul taxi.\n" +
    "Real ride: the HUD over the real world, following a scripted demo conversation (no microphone).";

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

    @ui.group_start("Mode")
    @input
    @hint("Show the start screen: Rehearse (virtual taxi) or Real ride (HUD only, over the real world)")
    askModeAtStart: boolean = true;

    @input
    @hint("Mode used when the start screen is off: true = Real ride")
    defaultRealRide: boolean = false;
    @ui.group_end

    private gameState: TaxiTranslatorState = new TaxiTranslatorState();
    private scheduler: FrameScheduler = new FrameScheduler();
    private conversation: TaxiTranslatorConversationController | null = null;
    private ride: TaxiTranslatorRideController | null = null;
    private refsOk = false;
    private started = false;
    private beginTaskId = 0;
    private modeChosen = false;
    private real = false;
    private voiceAnchor: SceneObject | null = null;
    private hud: TaxiTranslatorRealRideHud | null = null;
    private hudPhase = "";
    private routeKm = mainRouteKm();
    private honestShown = false;
    private honestHideTask = 0;

    // ---------------------------------------------------------------- mode
    /** Real ride: HUD only over the real world (no virtual taxi, driver or street). */
    get realRide(): boolean {
        return this.real;
    }

    /** The start screen is waiting for Rehearse / Real ride. */
    get awaitingMode(): boolean {
        return this.started && !this.modeChosen;
    }

    /** Choose the mode and start the conversation (start-screen buttons, test kit). */
    selectMode(real: boolean): void {
        if (!this.started || this.modeChosen) return;
        this.modeChosen = true;
        this.applyMode(real);
        this.safe("windshield.hideModeCard", () => this.windshieldUI.hideModeCard());
        this.safe("seat.hideAll", () => this.seatControlsUI.hideAll());
        this.scheduleBegin();
    }

    private applyMode(real: boolean): void {
        this.real = real;
        for (const name of REHEARSAL_ONLY) {
            const so = this.findByName(name);
            if (so) so.enabled = !real;
        }
        if (real) this.safe("setupRealRideHud", () => this.setupRealRideHud());
        this.safe("seat.setRealRide", () => this.seatControlsUI.setRealRide(real));
        this.safe("audio.setDriverVoiceAnchor", () => this.audio.setDriverVoiceAnchor(real ? this.voiceAnchor : null));
        if (!real) this.safe("windshield.hideMeterReadout", () => this.windshieldUI.hideMeterReadout());
        print(TAG + " mode: " + (real ? "Real ride (HUD only)" : "Rehearsal (virtual taxi)"));
    }

    /**
     * Real ride (v19): the driver's voice from his seat (front-left, fixed from my start heading),
     * the HUD as a lazy-follow panel with its own layout, and the additive-display look.
     */
    private setupRealRideHud(): void {
        const cam = this.findByName("Camera Object");
        if (!cam) {
            print(TAG + " Real ride: Camera Object not found; the HUD stays where it is");
            return;
        }
        // Level the camera rig first (gravity up): the HUD and the voice use the real heading.
        const rig = cam.getParent();
        const recenter = rig ? (rig.getComponent(TaxiTranslatorSeatRecenter.getTypeName()) as TaxiTranslatorSeatRecenter | null) : null;
        if (recenter) recenter.setRealRide();
        if (!this.voiceAnchor) {
            this.voiceAnchor = global.scene.createSceneObject("RealRideVoiceAnchor");
            this.voiceAnchor.getTransform().setWorldPosition(driverVoicePosition(cam));
        }
        if (this.hud) return;
        const ws = this.windshieldUI.getSceneObject();
        const map = this.routeMapUI.getSceneObject();
        const seat = this.seatControlsUI.getSceneObject();
        this.hud = new TaxiTranslatorRealRideHud(cam, [ws, map, seat]);
        const slots: { [name: string]: { pos: vec3; s: number } } = {};
        for (const name in REAL_RIDE_LAYOUT) slots[name] = { pos: slotPosition(REAL_RIDE_LAYOUT[name]), s: REAL_RIDE_LAYOUT[name].s };
        this.windshieldUI.applyRealRideLayout(slots);
        this.windshieldUI.applyRealRideStyle();
        const mt = map.getTransform();
        mt.setLocalPosition(slotPosition(REAL_RIDE_MAP));
        mt.setLocalRotation(quat.quatIdentity());
        mt.setLocalScale(vec3.one().uniformScale(REAL_RIDE_MAP.s));
        this.routeMapUI.setRealRide(true);
    }

    /** Real ride: follow the head lazily; new content re-centres the HUD on my gaze. */
    private updateRealRideHud(): void {
        if (!this.hud) return;
        const ph = this.gameState.phase;
        if (ph !== this.hudPhase) {
            this.hudPhase = ph;
            this.hud.nudge();
        }
        this.hud.update(getDeltaTime());
        this.windshieldUI.showDemoTag();
    }

    /** The Real-ride HUD follow (null in Rehearse; test hook). */
    get realRideHud(): TaxiTranslatorRealRideHud | null {
        return this.hud;
    }

    /** Where the driver's voice plays from in Real ride (test hook). */
    get driverVoiceWorldPosition(): vec3 | null {
        return this.voiceAnchor ? this.voiceAnchor.getTransform().getWorldPosition() : null;
    }

    private showModeChoice(): void {
        this.safe("windshield.showModeCard", () => this.windshieldUI.showModeCard(MODE_TITLE, MODE_BODY));
        this.safe("seat.showModeChoice", () => this.seatControlsUI.showModeChoice());
    }

    /** Real ride: the taximeter readout card during the ride (the dashboard meter is hidden). */
    private updateMeterHud(): void {
        if (!this.real) return;
        const inRide = RIDE_HUD_PHASES.indexOf(this.gameState.phase) >= 0;
        // The meter tip (and the pronunciation score) replace the readout card, never stack with it.
        const busy = this.windshieldUI.isPanelVisible("TipCard") || this.windshieldUI.isPanelVisible("ScoreCard");
        if (!inRide || busy) {
            this.windshieldUI.hideMeterReadout();
            return;
        }
        const on = this.gameState.meterOn;
        const text = on ? "\u20AC" + meterEuros(this.routeKm, this.getRideProgress()).toFixed(2) : "--.--  (off)";
        this.windshieldUI.showMeterReadout(text, on);
    }

    private findByName(name: string): SceneObject | null {
        const stack: SceneObject[] = [];
        for (let i = 0; i < global.scene.getRootObjectsCount(); i++) stack.push(global.scene.getRootObject(i));
        while (stack.length) {
            const so = stack.pop()!;
            if (so.name === name) return so;
            for (let i = 0; i < so.getChildrenCount(); i++) stack.push(so.getChild(i));
        }
        return null;
    }

    /**
     * Stereotype balance: once the alert is resolved and the detour rejoins the route (it really
     * was closed), the glasses show a short text-only line, once per ride.
     */
    private updateHonestLine(): void {
        if (this.honestShown || !this.gameState.alertResolved || this.gameState.phase !== "riding") return;
        if (this.getRideProgress() < RIDE_PROGRESS_AT_R) return;
        this.honestShown = true;
        // In the glasses' small tip card (not a subtitle: a long subtitle would grow over the map).
        this.windshieldUI.showTip(HONEST_DETOUR_TITLE, HONEST_DETOUR_BODY, true);
        this.scheduler.cancel(this.honestHideTask);
        this.honestHideTask = this.scheduler.after(this.fastVoice ? 0.5 : HONEST_LINE_SECONDS, () => {
            if (this.windshieldUI.getTipText().indexOf(HONEST_DETOUR_TITLE) === 0) this.windshieldUI.hideTip();
        });
    }

    /** The "Good call: the road really was closed..." line was shown this ride (test hook). */
    get honestLineShown(): boolean {
        return this.honestShown;
    }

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

    /** Tap-to-learn: remember a collected word (once); returns how many are collected. */
    collectWord(word: string): number {
        const list = this.gameState.collectedWords;
        if (list.indexOf(word) < 0) list.push(word);
        return list.length;
    }

    get collectedWords(): string[] {
        return this.gameState.collectedWords;
    }

    /** How many times the pronunciation coach (the only mic use) was started (test hook). */
    get coachStarts(): number {
        return this.conversation ? this.conversation.coachStarts : 0;
    }

    /** Last pronunciation result title after "Read it myself" (test hook). */
    get lastPronunciation(): string {
        return this.conversation ? this.conversation.lastScore : "";
    }

    /** The driver switched the taximeter on (meter-off scene). */
    get meterOn(): boolean {
        return this.gameState.meterOn;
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
        // Skipping straight into the ride skips the meter-off scene too (the meter stays dark).
        this.gameState.meterSceneDone = true;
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

    /** Bumped on every restart(); per-ride helpers (LearnObjects) reset their timers on a change. */
    public restartCount = 0;

    restart(): void {
        if (!this.ready("restart")) return;
        this.restartCount++;
        this.stopEverything();
        this.audio.resetLog();
        this.gameState.reset();
        this.honestShown = false;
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
            realRide: this.realRide,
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
            onArrived: () => {
                if (this.conversation) this.conversation.beginArrival();
            },
            onMeterCheck: () => {
                if (this.conversation) this.conversation.beginMeterTip();
            },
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
        if (this.askModeAtStart) {
            this.showModeChoice();
            print(TAG + " Main started; waiting for Rehearse / Real ride");
        } else {
            this.modeChosen = true;
            this.applyMode(this.defaultRealRide);
            this.scheduleBegin();
            print(TAG + " Main started; driver speaks in " + this.startDelaySeconds + " s");
        }
    }

    private onUpdate(): void {
        if (!this.started) return;
        this.audio.fastVoice = this.fastVoice;
        this.windshieldUI.fastTimers = this.fastVoice;
        this.scheduler.tick(getTime());
        if (this.ride) this.ride.tick(getDeltaTime());
        this.safe("updateMeterHud", () => this.updateMeterHud());
        this.safe("updateHonestLine", () => this.updateHonestLine());
        this.safe("updateRealRideHud", () => this.updateRealRideHud());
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
        seat.onRehearse.add(() => {
            this.click();
            this.selectMode(false);
        });
        seat.onRealRide.add(() => {
            this.click();
            this.selectMode(true);
        });
        this.windshieldUI.onLearnWord.add((w: { track: string; index: number }) => {
            this.audio.playWordSlow(w.track, w.index);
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
        if (!this.modeChosen) {
            // A test hook skipped the start screen: keep the default mode.
            this.modeChosen = true;
            this.applyMode(this.defaultRealRide);
            this.safe("windshield.hideModeCard", () => this.windshieldUI.hideModeCard());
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
