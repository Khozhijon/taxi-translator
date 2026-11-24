/**
 * TaxiTranslatorPronunciation — "Read it myself" pronunciation check (plain TS, NOT a component).
 *
 * While I read a phrase aloud, it listens with the Spectacles ASR (LensStudio:AsrModule, Turkish)
 * and compares what it heard with the target sentence (word overlap after normalising Turkish
 * letters and punctuation). Score: >= 80% of the words -> 3 stars "Mükemmel!", >= 50% -> 2 stars
 * "Çok iyi!", any match -> 1 star "İyi!". If the ASR is unavailable (e.g. in Lens Studio Preview),
 * errors, or hears nothing, the result is honestly "Practice mode: no mic" - never a made-up score.
 * In test mode (fastVoice) it never touches the mic.
 *
 * Inside Lens Studio (Preview and the editor) the ASR is never loaded or started: any VoiceML call
 * there opens Lens Studio's "Login to MyLenses is required for testing of the VoiceML API" modal,
 * which would stop the ride. The Preview always shows "Practice mode: no mic"; on a real
 * Spectacles device the ASR is loaded the first time I choose "Read it myself".
 */

/** The ASR may be used: only on a device, never inside Lens Studio (test hook reads this too). */
export function asrAllowed(): boolean {
  try {
    const d = global.deviceInfoSystem
    if (!d) return false
    if (d.isEditor()) return false
    return true
  } catch (e) {
    return false
  }
}

export interface PronunciationResult {
  stars: number // 0 = no score (practice mode)
  title: string
  detail: string
}

export const NO_MIC: PronunciationResult = {stars: 0, title: "Practice mode: no mic", detail: "Read it aloud anyway: practice helps."}

function norm(s: string): string[] {
  return s
    .toLocaleLowerCase("tr")
    .replace(/[.,!?;:"'“”«»…]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 0)
}

/** Fraction of the target's words heard (each heard word matches one target word at most). */
export function overlap(target: string, heard: string): number {
  const t = norm(target)
  const h = norm(heard)
  if (t.length === 0 || h.length === 0) return 0
  const pool = h.slice()
  let hit = 0
  for (const w of t) {
    const i = pool.indexOf(w)
    if (i >= 0) {
      hit++
      pool.splice(i, 1)
    }
  }
  return hit / t.length
}

export function scoreFor(target: string, heard: string): PronunciationResult {
  const r = overlap(target, heard)
  if (!heard || heard.trim().length === 0) return NO_MIC
  if (r >= 0.8) return {stars: 3, title: "★★★ Mükemmel!", detail: "Excellent!"}
  if (r >= 0.5) return {stars: 2, title: "★★ Çok iyi!", detail: "Very good!"}
  if (r > 0) return {stars: 1, title: "★ İyi!", detail: "Good! Try once more."}
  return {stars: 0, title: "Not caught", detail: "I couldn't match it. Try once more."}
}

export class TaxiTranslatorPronunciation {
  private asr: AsrModule | null = null
  private options: AsrModule.AsrTranscriptionOptions | null = null
  private heard = ""
  private active = false
  private failed = false

  private triedInit = false
  /** How many times the ASR was loaded / started this session (test hooks: 0 in Lens Studio). */
  public static asrLoads = 0
  public static asrStarts = 0

  /** Loads the ASR once, and only where it is allowed (never in Lens Studio). */
  private ensureAsr(): void {
    if (this.triedInit) return
    this.triedInit = true
    if (!asrAllowed()) return
    try {
      TaxiTranslatorPronunciation.asrLoads++
      // eslint-disable-next-line
      this.asr = require("LensStudio:AsrModule") as AsrModule
      const o = AsrModule.AsrTranscriptionOptions.create()
      o.mode = AsrModule.AsrMode.HighAccuracy
      try {
        ;(o as any).language = "tr"
      } catch (e) {
        // older API: device language
      }
      o.silenceUntilTerminationMs = 1500
      o.onTranscriptionUpdateEvent.add((evt: any) => {
        if (this.active && evt && evt.text) this.heard = String(evt.text)
      })
      o.onTranscriptionErrorEvent.add((_code: any) => {
        this.failed = true
      })
      this.options = o
    } catch (e) {
      print("[TaxiTranslatorPronunciation] ASR unavailable: " + e)
      this.asr = null
    }
  }

  /** Start listening for the phrase I am about to read (no-op in test mode or without ASR). */
  start(testMode: boolean): void {
    this.heard = ""
    this.failed = false
    this.active = false
    if (testMode) return
    this.ensureAsr()
    if (!this.asr || !this.options) return
    try {
      this.active = true
      TaxiTranslatorPronunciation.asrStarts++
      this.asr.startTranscribing(this.options)
    } catch (e) {
      print("[TaxiTranslatorPronunciation] startTranscribing failed: " + e)
      this.active = false
      this.failed = true
    }
  }

  /** Stop listening and score what was heard against `target` (honest "no mic" otherwise). */
  finish(target: string): PronunciationResult {
    const was = this.active
    this.active = false
    if (was && this.asr) {
      try {
        this.asr.stopTranscribing()
      } catch (e) {
        // already stopped
      }
    }
    if (!was || this.failed || !this.heard) return NO_MIC
    return scoreFor(target, this.heard)
  }
}
