/**
 * TaxiTranslatorState — plain TS state holder (NOT a component).
 *
 * Owns:   the experience phase, the agreed-price record, the alertResolved /
 *         routeRedrawn flags, phase listeners and the phaseLog.
 * Inputs: none.
 * Must not touch the scene or UI: no SceneObjects, no components, no @input.
 *         Other modules subscribe via addPhaseListener and react themselves.
 */
import { Phase } from "./TaxiTranslatorSceneContracts";

export interface AgreedRecord {
  price: number;
  driverWordsTr: string;
  driverWordsEn: string;
}

export type PhaseListener = (phase: Phase, previous: Phase) => void;

const INITIAL_PHASE: Phase = "intro";

export class TaxiTranslatorState {
  /** Same array instance for the object's lifetime; reset() clears it in place. */
  readonly phaseLog: string[] = [];
  agreed: AgreedRecord | null = null;
  alertResolved: boolean = false;
  routeRedrawn: boolean = false;

  private current: Phase = INITIAL_PHASE;
  private readonly listeners: PhaseListener[] = [];

  constructor() {
    this.phaseLog.push(INITIAL_PHASE);
  }

  get phase(): Phase {
    return this.current;
  }

  setPhase(next: Phase): void {
    if (next === this.current) {
      return;
    }
    const prev = this.current;
    this.current = next;
    this.phaseLog.push(next);
    print("[TaxiTranslator] phase " + prev + " -> " + next);
    this.notify(next, prev);
  }

  is(...phases: Phase[]): boolean {
    return phases.indexOf(this.current) !== -1;
  }

  addPhaseListener(fn: PhaseListener): void {
    this.listeners.push(fn);
  }

  recordAgreed(rec: AgreedRecord): void {
    this.agreed = {
      price: rec.price,
      driverWordsTr: rec.driverWordsTr,
      driverWordsEn: rec.driverWordsEn,
    };
  }

  reset(): void {
    const prev = this.current;
    this.current = INITIAL_PHASE;
    this.phaseLog.length = 0;
    this.phaseLog.push(INITIAL_PHASE);
    this.agreed = null;
    this.alertResolved = false;
    this.routeRedrawn = false;
    if (prev !== INITIAL_PHASE) {
      this.notify(INITIAL_PHASE, prev);
    }
  }

  private notify(phase: Phase, previous: Phase): void {
    for (let i = 0; i < this.listeners.length; i++) {
      try {
        this.listeners[i](phase, previous);
      } catch (e) {
        print("[TaxiTranslator] phase listener error: " + e);
      }
    }
  }
}
