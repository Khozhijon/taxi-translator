/**
 * TaxiTranslatorDialogue — conversation data (plain TS, no component).
 *
 * Owns: driver lines (the driver's Turkish track, the glasses' English translation track
 *       + English subtitle), my replies (TR track,
 *       phonetic Turkish, English meaning), WARNING / explanation / arrival strings,
 *       and the prices. The prices are tied to the voice clips, so they are
 *       constants, not Inspector settings.
 * Inputs: none.
 * Must not: touch the scene or any UI module.
 */
import { VOICE } from "./TaxiTranslatorSceneContracts";

export interface DriverLine {
    id: string;
    trTrack: string;
    /** The glasses' English translation (in-ear AI voice), not the driver. */
    enTrack: string;
    trText: string;
    enSubtitle: string;
}

export interface MyReply {
    id: string;
    trTrack: string;
    trText: string;
    phonetic: string;
    meaning: string;
}

export const ASKED_PRICE = 300;
export const FAIR_PRICE = 30;

export const DRIVER_WHERE_TO: DriverLine = {
    id: "whereTo",
    trTrack: VOICE.whereToTr,
    enTrack: VOICE.whereToEn,
    trText: "Nereye gidiyoruz abi?",
    enSubtitle: "Where are we going?",
};

export const DRIVER_PRICE: DriverLine = {
    id: "price",
    trTrack: VOICE.priceTr,
    enTrack: VOICE.priceEn,
    trText: "Tamam. Üç yüz avro.",
    enSubtitle: "OK. That's €300.",
};

export const DRIVER_AGREE: DriverLine = {
    id: "agree",
    trTrack: VOICE.agreeTr,
    enTrack: VOICE.agreeEn,
    trText: "Tamam, tamam. Otuz avro.",
    enSubtitle: "OK, OK. €30.",
};

export const DRIVER_EXPLAIN: DriverLine = {
    id: "explain",
    trTrack: VOICE.explainTr,
    enTrack: VOICE.explainEn,
    trText:
        "Kusura bakma abi, öbür sokakta küçük bir etkinlik var, yol kapalı. O yüzden buradan döndüm.",
    enSubtitle: "Sorry, there's a small event on the other street. It's closed, so I turned here.",
};

/** One-time reaction (user-requested): the first time I read a Turkish phrase myself. */
export const DRIVER_RESPECT: DriverLine = {
    id: "respect",
    trTrack: VOICE.respectTr,
    enTrack: VOICE.respectEn,
    trText: "Vay be! Türkçe mi konuşuyorsun? Helal olsun, saygı duyarım!",
    enSubtitle: "Wow! You speak Turkish? Well done. Respect!",
};

/** Arrival ending: the taxi stops and he asks for €300 again. */
export const DRIVER_ARRIVE: DriverLine = {
    id: "arrive",
    trTrack: VOICE.arriveTr,
    enTrack: VOICE.arriveEn,
    trText: "Geldik abi! Anlaştığımız gibi, üç yüz avro.",
    enSubtitle: "Here we are! As agreed, three hundred euros.",
};

/** Arrival ending: after hearing his own earlier words again, he laughs and takes €30. */
export const DRIVER_LAUGH: DriverLine = {
    id: "laugh",
    trTrack: VOICE.laughTr,
    enTrack: VOICE.laughEn,
    trText: "Ha ha ha! Haklısın abi. Tamam, otuz avro.",
    enSubtitle: "Ha ha! You're right. OK, thirty euros.",
};

/** Meter-off scene: he switches the meter on when asked. */
export const DRIVER_METER: DriverLine = {
    id: "meter",
    trTrack: VOICE.meterTr,
    enTrack: VOICE.meterEn,
    trText: "Tabii abi, pardon! Açtım bak.",
    enSubtitle: "Sure, sorry! It's on, look.",
};

export const METER_TIP_TRACK = VOICE.meterOffEn;
export const METER_TIP_TITLE = "Meter off";
export const METER_TIP_BODY = "The meter is off. Check it, or ask him to switch it on.";

export const REPLY_HOTEL: MyReply = {
    id: "hotel",
    trTrack: VOICE.meHotelTr,
    trText: "Çırağan Sarayı oteline, lütfen.",
    phonetic: "Chee-rah-AHN Sah-rah-YUH oh-teh-leen-EH, LEWT-fen.",
    meaning: "To the Çırağan Palace hotel, please.",
};

export const REPLY_POLITE: MyReply = {
    id: "polite",
    trTrack: VOICE.mePoliteTr,
    trText:
        "Anladım, sorun değil. Lütfen normal fiyat, otuz avro.",
    phonetic:
        "Ahn-lah-DUHM, soh-ROON deh-EEL. LEWT-fen nor-MAHL fee-YAHT, oh-TOOZ AHV-roh.",
    meaning: "I understand, no problem. The normal price, thirty euros, please.",
};

export const REPLY_WHY_TURN: MyReply = {
    id: "whyTurn",
    trTrack: VOICE.meWhyTurnTr,
    trText: "Neden buradan döndünüz?",
    phonetic: "NEH-den boo-rah-DAHN dern-dew-NEWZ?",
    meaning: "Why did you turn here?",
};

/** Arrival ending: I hold him to the agreed price, then the glasses replay his own words. */
export const REPLY_QUOTE: MyReply = {
    id: "quote",
    trTrack: VOICE.meQuoteTr,
    trText: "Hayır, otuz avroda anlaştık. İşte sizin kendi sözünüz:",
    phonetic: "Hah-YUHR, oh-TOOZ ahv-roh-DAH ahn-lahsh-TUHK. EESH-teh see-ZEEN ken-DEE sur-zew-NEWZ:",
    meaning: "No, we agreed on thirty euros. Here are your own words:",
};

/** Meter-off scene: I ask him to switch the meter on. */
export const REPLY_METER: MyReply = {
    id: "meter",
    trTrack: VOICE.meMeterTr,
    trText: "Taksimetreyi açar mısınız, lütfen?",
    phonetic: "Tahk-see-meh-TREH-yee ah-CHAHR muh-suh-NUZ, LEWT-fen?",
    meaning: "Could you turn on the meter, please?",
};

/** Reply for conversation round 1/2/3 (wrong turn)/4 (arrival ending)/5 (meter). */
export function replyForRound(round: number): MyReply {
    if (round === 1) return REPLY_HOTEL;
    if (round === 2) return REPLY_POLITE;
    if (round === 4) return REPLY_QUOTE;
    if (round === 5) return REPLY_METER;
    return REPLY_WHY_TURN;
}

export const SUSPICIOUS_TURN_TRACK = VOICE.suspiciousTurnEn;

export const WARNING_TITLE = "WARNING";
/** v20 (user-chosen, softer): states the price fact, not an accusation. */
export const WARNING_BODY = "This price is about " + Math.round(ASKED_PRICE / FAIR_PRICE) + "\u00D7 the fair fare.";

/** Label under every demo number (fare rate, estimate): the numbers are not real tariffs. */
export const SAMPLE_DATA_NOTE = "Sample data for this demo, not an official tariff.";

/**
 * The ONE fare card (v18: the fare estimate and the scam explanation merged): the estimate
 * worked out from the route (distance, time, rate) and the asked price (the x10 is on the WARNING stamp).
 */
export interface FareCardText {
    estimate: string; // "Estimate: 11.5 km, about 28 min, €3 start + €2.30/km"
    fair: string; // "Fair price: about €29"
    asked: string; // "Asked: €300" (v20: the x10 lives only on the WARNING stamp)
    note: string; // sample-data label
}
export function fareCardText(km: number): FareCardText {
    const f = fareEstimate(km);
    const kmText = (Math.round(km * 10) / 10).toFixed(1);
    const minutes = Math.round((km / CITY_SPEED_KMH) * 60);
    return {
        estimate: "Estimate: " + kmText + " km, about " + minutes + " min, €" + FARE_START_EUR + " start + €" + FARE_PER_KM_EUR.toFixed(2) + "/km",
        fair: "Fair price: about €" + Math.round(f.euros),
        asked: "Asked: €" + ASKED_PRICE,
        note: SAMPLE_DATA_NOTE,
    };
}

/** Real ride (v19b): the fare card as three large lines ("Fair ≈ €29", "Asked €300", "Sample data"). */
export function fareCardCompact(km: number): { fair: string; asked: string; note: string } {
    const f = fareEstimate(km);
    return {
        fair: "Fair \u2248 €" + Math.round(f.euros),
        asked: "Asked €" + ASKED_PRICE,
        note: "Sample data",
    };
}

/** Stereotype balance (v18): after the detour proves honest, a text-only line from the glasses. */
export const HONEST_DETOUR_LINE =
    "Good call: the road really was closed. Most drivers are honest; the glasses help you tell the difference.";
/** The same line split for the glasses' tip card (title + body). */
export const HONEST_DETOUR_TITLE = "Good call";
export const HONEST_DETOUR_BODY = "The road really was closed. Most drivers are honest; the glasses help you tell the difference.";
/** Small footer on the end recap card. */
export const RECAP_FOOTER = "Most drivers are honest. Know the fair price, and stay polite.";

/** WARNING again at arrival, when he asks €300 although he agreed to €30. */
export const ARRIVAL_WARNING_BODY = "Agreed: €" + FAIR_PRICE + " / Asked now: €" + ASKED_PRICE;

/** The yellow quote card shown while the glasses replay his own earlier agreement (his words, and when he said them). */
export function quoteRecordedLine(clock: string): string {
    return "Said at " + clock;
}

/** The green card at the end (a check icon sits next to it on the card). */
export const PAID_TITLE = "Paid: €" + FAIR_PRICE;
export const PAID_BODY = "The fair price you agreed on.";

/**
 * Fare estimate computed in the Lens from the route length: a sample city rate (start fee +
 * per km) and an average city speed. Labelled as an estimate, not an official tariff.
 */
export const FARE_START_EUR = 3;
export const FARE_PER_KM_EUR = 2.3;
export const CITY_SPEED_KMH = 25;

export interface FareEstimate {
    title: string;
    routeLine: string;
    fareLine: string;
    note: string;
    euros: number;
}

export function fareEstimate(km: number): FareEstimate {
    const kmText = (Math.round(km * 10) / 10).toFixed(1);
    const minutes = Math.round((km / CITY_SPEED_KMH) * 60);
    const euros = FARE_START_EUR + km * FARE_PER_KM_EUR;
    return {
        title: "Fare estimate",
        routeLine: "Route: " + kmText + " km, about " + minutes + " min",
        fareLine: "€" + FARE_START_EUR + " start + " + kmText + " km × €" + FARE_PER_KM_EUR.toFixed(2) + " = about €" + Math.round(euros),
        note: SAMPLE_DATA_NOTE,
        euros: euros,
    };
}

/** Ride log under the Paid card: what the driver said and when (device clock HH:MM). */
export interface LogEntry {
    clock: string;
    text: string;
}

/** Meter reading in euros (start fee + per-km rate x distance driven), as the meter shows it. */
export function meterEuros(km: number, progress: number): number {
    return FARE_START_EUR + km * FARE_PER_KM_EUR * Math.min(Math.max(progress, 0), 1);
}

export function rideLogSavedLine(): string {
    return "Paid €" + FAIR_PRICE + " instead of €" + ASKED_PRICE + ". Saved €" + (ASKED_PRICE - FAIR_PRICE) + ".";
}

/** Title of the phrase recap: honest about whether I said the phrases myself. */
export function learnTitle(readMyself: boolean): string {
    return readMyself ? "Phrases you learned" : "Phrases from this ride";
}

export const HOTEL_LABEL = "Çırağan Palace Kempinski";
export const ARRIVAL_TITLE = "You've arrived: " + HOTEL_LABEL;

export function arrivalPriceLine(price: number): string {
    return "Agreed price: €" + price;
}

export function arrivalDriverLine(driverWordsTr: string, driverWordsEn: string): string {
    return 'Driver said: "' + driverWordsTr + '" ("' + driverWordsEn + '")';
}
