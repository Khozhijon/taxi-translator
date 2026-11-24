/**
 * TaxiTranslatorRideController — the taxi ride (plain TS class, NOT a component).
 *
 * Owns: route-map setup, the dot's progress along the ride path (x rideSpeed),
 *       off-route detection at W, the wrong-turn alert after alertDelaySeconds
 *       (red frame + SuspiciousTurn voice + WrongTurnActions), pausing the ride on
 *       alert, the route redraw after the driver's explanation, arrival (map fade +
 *       arrival reminder card), and the ride clock text.
 * Inputs: none (no @input) — constructed by Main with RideDeps and ticked from
 *         Main's UpdateEvent via tick(dt).
 * Must not: create text components, import UI kits, or be called before Main's OnStart
 *           (every dep is a sibling ScriptComponent / UI module).
 */
import { Phase, Scheduler, METER_TIP_DELAY_SECONDS } from "./TaxiTranslatorSceneContracts";
import {
    HOTEL_LABEL,
    ARRIVAL_TITLE,
    arrivalPriceLine,
    arrivalDriverLine,
    FAIR_PRICE,
    DRIVER_AGREE,
    SUSPICIOUS_TURN_TRACK,
} from "./TaxiTranslatorDialogue";
import {
    MAIN_ROUTE,
    DETOUR,
    CLOSED_SEGMENT,
    SIDE_STREETS,
    HOTEL,
    RIDE_PROGRESS_AT_W,
    ridePointAt,
} from "./TaxiTranslatorRouteData";
import { TaxiTranslatorState } from "./TaxiTranslatorState";
import { TaxiTranslatorAudioController } from "./TaxiTranslatorAudioController";
import { TaxiTranslatorRouteMapUI } from "./TaxiTranslatorRouteMapUI";
import { TaxiTranslatorWindshieldUI } from "./TaxiTranslatorWindshieldUI";
import { TaxiTranslatorSeatControlsUI } from "./TaxiTranslatorSeatControlsUI";
import { TaxiTranslatorAlertFrameUI } from "./TaxiTranslatorAlertFrameUI";

export interface RideSettings {
    rideSeconds: number;
    alertDelaySeconds: number;
    pauseRideOnAlert: boolean;
    rideSpeed: number;
}

export interface RideDeps {
    state: TaxiTranslatorState;
    audio: TaxiTranslatorAudioController;
    routeMap: TaxiTranslatorRouteMapUI;
    windshield: TaxiTranslatorWindshieldUI;
    seat: TaxiTranslatorSeatControlsUI;
    alertFrame: TaxiTranslatorAlertFrameUI;
    scheduler: Scheduler;
    settings: () => RideSettings;
    /** Called once when the taxi stops at the hotel (Main starts the arrival ending). */
    onArrived?: () => void;
    /** Called once, METER_TIP_DELAY_SECONDS of ride time after the start (meter-off scene). */
    onMeterCheck?: () => void;
}

/** Phases in which the ride keeps moving only when pauseRideOnAlert is off. */
const ALERT_PHASES: Phase[] = [
    "wrongTurnAlert",
    "chooseReply3",
    "reply3Reading",
    "reply3Playing",
    "driverRespects", // only reached here if "Read it myself" is first used at the wrong turn
    "driverExplains",
];

export class TaxiTranslatorRideController {
    private readonly deps: RideDeps;
    private progress = 0;
    private offRouteTriggered = false;
    private arrived = false;
    private rideStarted = false;
    private alertTimerId: number | null = null;
    private lastClockText = "";

    constructor(deps: RideDeps) {
        this.deps = deps;
    }

    initMap(): void {
        const m = this.deps.routeMap;
        this.safe("initMap.setRoute", () =>
            m.setRoute(MAIN_ROUTE, DETOUR, CLOSED_SEGMENT, SIDE_STREETS, HOTEL, HOTEL_LABEL)
        );
        this.safe("initMap.setDetourAsRoute", () => m.setDetourAsRoute(false));
        this.moveDot(0);
        this.safe("initMap.hide", () => m.hide());
    }

    startRide(): void {
        this.rideStarted = true;
        this.deps.state.setPhase("riding");
        this.safe("startRide.show", () => this.deps.routeMap.show());
        this.safe("startRide.showClock", () => this.deps.windshield.showClock());
        this.lastClockText = "";
        this.updateClock();
        this.moveDot(this.progress);
    }

    tick(dt: number): void {
        if (!this.rideStarted) return;
        const s = this.deps.settings();
        const state = this.deps.state;
        const phase = state.phase;

        let advancing = phase === "riding" || phase === "offRoute";
        if (!advancing && !s.pauseRideOnAlert && ALERT_PHASES.indexOf(phase) >= 0) {
            advancing = true;
        }

        if (advancing && this.progress < 1 && dt > 0) {
            const speed = Math.max(s.rideSpeed, 0);
            const seconds = Math.max(s.rideSeconds, 1);
            const next = Math.min(this.progress + (dt * speed) / seconds, 1);
            if (next !== this.progress) {
                this.progress = next;
                this.moveDot(this.progress);
            }
        }

        // Meter-off scene: once, early in the ride (its phases pause the dot until it is done).
        if (
            phase === "riding" &&
            !state.meterSceneDone &&
            this.progress * Math.max(s.rideSeconds, 1) >= METER_TIP_DELAY_SECONDS
        ) {
            state.meterSceneDone = true;
            const cb = this.deps.onMeterCheck;
            if (cb) this.safe("tick.onMeterCheck", cb);
            return;
        }

        this.evaluate();
        this.updateClock();
    }

    jumpTo(progress: number): void {
        this.progress = Math.min(Math.max(progress, 0), 1);
        this.moveDot(this.progress);
        this.evaluate();
        this.updateClock();
    }

    resolveAlertFine(): boolean {
        const state = this.deps.state;
        if (state.phase !== "wrongTurnAlert") return false;
        this.safe("resolveAlertFine.alertFrame.hide", () => this.deps.alertFrame.hide());
        this.safe("resolveAlertFine.seat.hideAll", () => this.deps.seat.hideAll());
        state.alertResolved = true;
        state.setPhase("riding");
        return true;
    }

    finishExplanation(): void {
        const state = this.deps.state;
        this.safe("finishExplanation.alertFrame.hide", () => this.deps.alertFrame.hide());
        this.safe("finishExplanation.seat.hideAll", () => this.deps.seat.hideAll());
        this.safe("finishExplanation.setDetourAsRoute", () => this.deps.routeMap.setDetourAsRoute(true));
        state.routeRedrawn = true;
        state.alertResolved = true;
        state.setPhase("riding");
    }

    getProgress(): number {
        return this.progress;
    }

    isAlertActive(): boolean {
        let showing = false;
        this.safe("isAlertActive", () => {
            showing = this.deps.alertFrame.isShowing();
        });
        return showing;
    }

    reset(): void {
        this.cancelAlertTimer();
        this.progress = 0;
        this.offRouteTriggered = false;
        this.arrived = false;
        this.rideStarted = false;
        this.lastClockText = "";
        this.safe("reset.alertFrame.hide", () => this.deps.alertFrame.hide());
        this.safe("reset.setDetourAsRoute", () => this.deps.routeMap.setDetourAsRoute(false));
        this.safe("reset.routeMap.hide", () => this.deps.routeMap.hide());
        this.safe("reset.hideClock", () => this.deps.windshield.hideClock());
        this.safe("reset.hideArrivalReminder", () => this.deps.windshield.hideArrivalReminder());
        this.moveDot(0);
    }

    // ---------------------------------------------------------------- internals

    private evaluate(): void {
        const state = this.deps.state;

        if (
            state.phase === "riding" &&
            !state.alertResolved &&
            !this.offRouteTriggered &&
            this.progress >= RIDE_PROGRESS_AT_W
        ) {
            this.offRouteTriggered = true;
            state.setPhase("offRoute");
            this.cancelAlertTimer();
            const delay = this.deps.settings().alertDelaySeconds;
            this.alertTimerId = this.deps.scheduler.after(delay, () => this.triggerAlert());
        }

        // Progress at 1 in any other phase holds until the phase returns to "riding".
        if (state.phase === "riding" && this.progress >= 1 && !this.arrived) {
            this.arrive();
        }
    }

    private triggerAlert(): void {
        this.alertTimerId = null;
        const state = this.deps.state;
        if (state.phase !== "offRoute") return;
        state.setPhase("wrongTurnAlert");
        this.safe("triggerAlert.alertFrame.show", () => this.deps.alertFrame.show());
        this.safe("triggerAlert.playVoice", () => this.deps.audio.playVoice(SUSPICIOUS_TURN_TRACK));
        this.safe("triggerAlert.showWrongTurnActions", () => this.deps.seat.showWrongTurnActions());
    }

    private arrive(): void {
        this.arrived = true;
        const state = this.deps.state;
        state.setPhase("arrived");
        this.safe("arrive.fadeOut", () => this.deps.routeMap.fadeOut());
        this.safe("arrive.hideClock", () => this.deps.windshield.hideClock());
        const a = state.agreed ?? {
            price: FAIR_PRICE,
            driverWordsTr: DRIVER_AGREE.trText,
            driverWordsEn: DRIVER_AGREE.enSubtitle,
        };
        this.safe("arrive.showArrivalReminder", () =>
            this.deps.windshield.showArrivalReminder(
                ARRIVAL_TITLE,
                arrivalPriceLine(a.price),
                arrivalDriverLine(a.driverWordsTr, a.driverWordsEn)
            )
        );
        const cb = this.deps.onArrived;
        if (cb) this.safe("arrive.onArrived", cb);
    }

    private cancelAlertTimer(): void {
        if (this.alertTimerId !== null) {
            const id = this.alertTimerId;
            this.alertTimerId = null;
            this.safe("cancelAlertTimer", () => this.deps.scheduler.cancel(id));
        }
    }

    private moveDot(progress: number): void {
        const p = ridePointAt(progress);
        this.safe("moveDot", () => this.deps.routeMap.setDotPosition(p.x, p.y));
    }

    private updateClock(): void {
        if (!this.rideStarted) return;
        if (this.arrived) return;
        const now = new Date();
        const text = this.pad2(now.getHours()) + ":" + this.pad2(now.getMinutes());
        if (text === this.lastClockText) return;
        this.lastClockText = text;
        this.safe("updateClock", () => this.deps.windshield.setClockText(text));
    }

    private pad2(n: number): string {
        return n < 10 ? "0" + n : "" + n;
    }

    private safe(label: string, fn: () => void): void {
        try {
            fn();
        } catch (e) {
            print("[TaxiTranslatorRideController] " + label + " failed: " + e);
        }
    }
}
