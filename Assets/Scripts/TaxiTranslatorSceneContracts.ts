/**
 * TaxiTranslatorSceneContracts — shared constants + types (plain TS, no component).
 *
 * Owns: the phase list/type, authored SceneObject names (spatial_layout), voice/sfx
 *       track names + measured durations, asset paths, and the Scheduler interface
 *       that Main implements and the plain controllers consume.
 * Inputs: none.
 * Must not: touch the scene, hold state, or import any other project file.
 */

export const PHASES = [
    "intro",
    "askDestination",
    "awaitSpeak1",
    "chooseReply1",
    "reply1Reading",
    "reply1Playing",
    "quotePrice",
    "awaitSpeak2",
    "chooseReply2",
    "reply2Reading",
    "reply2Playing",
    "driverAgrees",
    "riding",
    "offRoute",
    "wrongTurnAlert",
    "chooseReply3",
    "reply3Reading",
    "reply3Playing",
    "driverExplains",
    "arrived",
] as const;

export type Phase = typeof PHASES[number];

/** Authored SceneObject names (bootstrap creates them; LEAF finds them by name). */
export const OBJ = {
    main: "TaxiTranslatorMain",
    audio: "TaxiTranslatorAudio",
    voiceAudio: "VoiceAudio",
    sfxAudio: "SfxAudio",
    carInterior: "StandIn_CarInterior",
    lizard: "LizardDriver",
    driverSeat: "DriverSeat",
    passengerSeat: "PassengerSeat",
    steeringWheel: "SteeringWheel",
    routeMap: "RouteMap",
    windshieldUI: "WindshieldUI",
    seatControls: "SeatControls",
    redEdgeFrame: "RedEdgeFrame",
    subtitlePanel: "SubtitlePanel",
    phrasePanel: "PhrasePanel",
    warningBanner: "WarningBanner",
    scamExplanationCard: "ScamExplanationCard",
    clockHud: "ClockHud",
    arrivalReminderCard: "ArrivalReminderCard",
    speakButton: "SpeakButton",
    readItMyselfButton: "ReadItMyselfButton",
    playItAloudButton: "PlayItAloudButton",
    itsFineButton: "ItsFineButton",
    wrongTurnSpeakButton: "WrongTurnSpeakButton",
} as const;

/** Voice track names == wav base names in Assets/GeneratedSFX/. */
export const VOICE = {
    whereToTr: "VO_Driver_WhereTo_TR",
    whereToEn: "VO_Driver_WhereTo_EN",
    meHotelTr: "VO_Me_Hotel_TR",
    priceTr: "VO_Driver_Price_TR",
    priceEn: "VO_Driver_Price_EN",
    mePoliteTr: "VO_Me_Polite_TR",
    agreeTr: "VO_Driver_Agree_TR",
    agreeEn: "VO_Driver_Agree_EN",
    suspiciousTurnEn: "VO_InEar_SuspiciousTurn_EN",
    meWhyTurnTr: "VO_Me_WhyTurn_TR",
    explainTr: "VO_Driver_Explain_TR",
    explainEn: "VO_Driver_Explain_EN",
} as const;

export const SFX = {
    alertChime: "AlertChime",
    buttonClick: "ButtonClick",
    uiAppear: "UIAppear",
} as const;

/** Measured clip lengths in seconds (from the sfx step's afinfo pass). */
export const TRACK_DURATIONS: { [name: string]: number } = {
    VO_Driver_WhereTo_TR: 1.32,
    VO_Driver_WhereTo_EN: 1.14,
    VO_Me_Hotel_TR: 2.557,
    VO_Driver_Price_TR: 1.741,
    VO_Driver_Price_EN: 2.35,
    VO_Me_Polite_TR: 6.697,
    VO_Driver_Agree_TR: 1.683,
    VO_Driver_Agree_EN: 1.828,
    VO_InEar_SuspiciousTurn_EN: 1.234,
    VO_Me_WhyTurn_TR: 1.855,
    VO_Driver_Explain_TR: 7.089,
    VO_Driver_Explain_EN: 5.088,
    AlertChime: 0.95,
    ButtonClick: 0.08,
    UIAppear: 0.897,
};

/** Extra slack after a clip's measured end before the fallback timer fires onDone. */
export const VOICE_FALLBACK_SLACK_SECONDS = 0.4;
/** Voice wait used when fastVoice is on (tests / debug). */
export const FAST_VOICE_SECONDS = 0.2;
/** Small gap between a driver's TR line and its EN in-ear translation. */
export const LINE_GAP_SECONDS = 0.25;

export const ASSET_PATHS = {
    sfxDir: "Assets/GeneratedSFX/",
    lizardMesh: "Assets/GeneratedMeshes/LizardDriver.glb",
    carSeatMesh: "Assets/GeneratedMeshes/CarSeat.glb",
    steeringWheelMesh: "Assets/GeneratedMeshes/SteeringWheel.glb",
} as const;

/** Real bounds from the mesh step (placeholder primitives, grounded, no animation). */
export const MESH_AABB_CM = {
    LizardDriver: { x: 48, y: 118, z: 68 },
    CarSeat: { x: 54, y: 112, z: 72 },
    SteeringWheel: { x: 38, y: 38, z: 12 },
} as const;

/**
 * Time-based task scheduler. Main implements it (ticked from its UpdateEvent);
 * plain controllers consume it so restart/skip can cancel every pending step.
 */
export interface Scheduler {
    /** Run fn once after `seconds` (<= 0 → next tick). Returns a cancel id. */
    after(seconds: number, fn: () => void): number;
    cancel(id: number): void;
    cancelAll(): void;
}
