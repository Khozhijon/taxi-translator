/**
 * TaxiTranslatorDialogue — conversation data (plain TS, no component).
 *
 * Owns: driver lines (TR/EN tracks + English subtitle), my replies (TR track,
 *       phonetic Turkish, English meaning), WARNING / explanation / arrival strings,
 *       and the prices. The prices are tied to the recorded audio, so they are
 *       constants, not Inspector settings.
 * Inputs: none.
 * Must not: touch the scene or any UI module.
 */
import { VOICE } from "./TaxiTranslatorSceneContracts";

export interface DriverLine {
    id: string;
    trTrack: string;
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
    trText: "Nereye gidiyoruz?",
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
    trText: "Tamam, otuz avro.",
    enSubtitle: "OK, €30.",
};

export const DRIVER_EXPLAIN: DriverLine = {
    id: "explain",
    trTrack: VOICE.explainTr,
    enTrack: VOICE.explainEn,
    trText:
        "Kusura bakmayın, öbür sokakta küçük bir etkinlik var, yol kapalı, o yüzden buradan döndüm.",
    enSubtitle: "Sorry, there's a small event on the other street, it's closed, so I turned here.",
};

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
        "Anladım, beni kandırmaya çalıştınız. Sorun değil. Lütfen normal fiyat, otuz avro.",
    phonetic:
        "Ahn-lah-DUHM, beh-NEE kahn-duhr-mah-YAH chah-luhsh-tuh-NUHZ. Soh-ROON deh-EEL. LEWT-fen nor-MAHL fee-YAHT, oh-TOOZ AHV-roh.",
    meaning: "I see, you tried to catch me. No problem. Please, the normal price, €30.",
};

export const REPLY_WHY_TURN: MyReply = {
    id: "whyTurn",
    trTrack: VOICE.meWhyTurnTr,
    trText: "Neden buradan döndünüz?",
    phonetic: "NEH-den boo-rah-DAHN dun-dew-NEWZ?",
    meaning: "Why did you turn here?",
};

/** Reply for conversation round 1/2/3. */
export function replyForRound(round: number): MyReply {
    if (round === 1) return REPLY_HOTEL;
    if (round === 2) return REPLY_POLITE;
    return REPLY_WHY_TURN;
}

export const SUSPICIOUS_TURN_TRACK = VOICE.suspiciousTurnEn;

export const WARNING_TITLE = "WARNING";
export const WARNING_BODY = "This driver may be trying to cheat you.";

export const EXPLANATION_BODY =
    "Quoting visitors many times the normal fare is a common tourist trap. Taxi apps nearby average about €30 for this ride: 10x less.";
export const EXPLANATION_FAIR = "Average fare on other taxi apps: about €" + FAIR_PRICE;
export const EXPLANATION_ASKED = "Asked: €" + ASKED_PRICE + " (10x more)";

export const HOTEL_LABEL = "Çırağan Palace Kempinski";
export const ARRIVAL_TITLE = "You've arrived: " + HOTEL_LABEL;

export function arrivalPriceLine(price: number): string {
    return "Agreed price: €" + price;
}

export function arrivalDriverLine(driverWordsTr: string, driverWordsEn: string): string {
    return 'Driver said: "' + driverWordsTr + '" ("' + driverWordsEn + '")';
}
