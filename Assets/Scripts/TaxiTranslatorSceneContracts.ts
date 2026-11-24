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
    "driverRespects",
    "driverExplains",
    "arrived",
    // Arrival ending (user-requested, 22 Nov 2026): he asks €300 again, I quote his own words.
    "arrivalDemand",
    "awaitSpeak4",
    "chooseReply4",
    "reply4Reading",
    "reply4Playing",
    "quoteReplay",
    "driverLaughs",
    "paid",
    // Meter-off scene (user-requested): early in the ride the glasses notice the dark meter.
    "meterTip",
    "awaitSpeak5",
    "chooseReply5",
    "reply5Reading",
    "reply5Playing",
    "driverMeterOn",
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
    quoteCard: "QuoteCard",
    paidCard: "PaidCard",
    fareCard: "FareCard",
    rideLogCard: "RideLogCard",
    learnCard: "LearnCard",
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
    respectTr: "VO_Driver_Respect_TR",
    respectEn: "VO_Driver_Respect_EN",
    arriveTr: "VO_Driver_Arrive_TR",
    arriveEn: "VO_Driver_Arrive_EN",
    meQuoteTr: "VO_Me_Quote_TR",
    laughTr: "VO_Driver_Laugh_TR",
    laughEn: "VO_Driver_Laugh_EN",
    meterOffEn: "VO_InEar_MeterOff_EN",
    meMeterTr: "VO_Me_Meter_TR",
    meterTr: "VO_Driver_Meter_TR",
    meterEn: "VO_Driver_Meter_EN",
} as const;

export const SFX = {
    alertChime: "AlertChime",
    buttonClick: "ButtonClick",
    uiAppear: "UIAppear",
} as const;

/** Clip lengths in seconds, measured from the WAVs (re-measured 22 Nov 2026 after the ElevenLabs voices; re-run when the voices change). */
export const TRACK_DURATIONS: { [name: string]: number } = {
    VO_Driver_WhereTo_TR: 1.12,
    VO_Driver_WhereTo_EN: 1.237,
    VO_Me_Hotel_TR: 2.037,
    VO_Driver_Price_TR: 1.68,
    VO_Driver_Price_EN: 2.517,
    VO_Me_Polite_TR: 4.377,
    VO_Driver_Agree_TR: 1.84,
    VO_Driver_Agree_EN: 2.997,
    VO_InEar_SuspiciousTurn_EN: 1.317,
    VO_Me_WhyTurn_TR: 1.557,
    VO_Driver_Explain_TR: 6,
    VO_Driver_Explain_EN: 5.077,
    VO_Driver_Respect_TR: 4.0,
    VO_Driver_Respect_EN: 4.597,
    VO_Driver_Arrive_TR: 3.04,
    VO_Driver_Arrive_EN: 3.877,
    VO_Me_Quote_TR: 4.117,
    VO_Driver_Laugh_TR: 3.28,
    VO_Driver_Laugh_EN: 3.957,
    VO_InEar_MeterOff_EN: 3.147,
    VO_Me_Meter_TR: 2.357,
    VO_Driver_Meter_TR: 2.0,
    VO_Driver_Meter_EN: 2.517,
    AlertChime: 0.95,
    ButtonClick: 0.08,
    UIAppear: 0.897,
};

/** Extra slack after a clip's measured end before the fallback timer fires onDone. */
export const VOICE_FALLBACK_SLACK_SECONDS = 0.4;
/** Voice wait used when fastVoice is on (tests / debug). */
export const FAST_VOICE_SECONDS = 0.2;
/** Small gap between the driver's Turkish line and the glasses' English in-ear translation. */
export const LINE_GAP_SECONDS = 0.25;
/** How long the "You've arrived" card shows after the taxi stops, before the driver turns. */
export const ARRIVAL_CARD_HOLD_SECONDS = 1.5;
/** Ride seconds after the start before the glasses notice the dark meter. */
export const METER_TIP_DELAY_SECONDS = 1.5;
/** After the green "Paid" card: the ride log grows under it, then the phrase recap appears. */
export const RIDE_LOG_DELAY_SECONDS = 1.0;
export const LEARN_DELAY_SECONDS = 1.2;
/** Minimum silence between any two voice lines; a line asked for earlier waits for it. */
export const VOICE_GAP_SECONDS = 0.3;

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
