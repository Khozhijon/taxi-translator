import {scenariosIndex} from "Leaf.lspkg/Scenarios/decorator/ScenarioIndexDecorator"
import {ScenarioMetadata} from "Leaf.lspkg/Scenarios/scenario/ScenarioMetadata"
import {TaxiDC1SceneStartScenario} from "./TaxiDC1SceneStartScenario"
import {TaxiDC2SpeakChoicesScenario} from "./TaxiDC2SpeakChoicesScenario"
import {TaxiDC3PriceWarningScenario} from "./TaxiDC3PriceWarningScenario"
import {TaxiDC4AgreeMapScenario} from "./TaxiDC4AgreeMapScenario"
import {TaxiDC5WrongTurnScenario} from "./TaxiDC5WrongTurnScenario"
import {TaxiDC6ArrivalScenario} from "./TaxiDC6ArrivalScenario"
import {TaxiIKReachScenario} from "./TaxiIKReachScenario"
import {TaxiDC7RespectScenario} from "./TaxiDC7RespectScenario"
import {TaxiDC8ArrivalEndingScenario} from "./TaxiDC8ArrivalEndingScenario"
import {TaxiDC9MeterScenario} from "./TaxiDC9MeterScenario"
import {TaxiDC10KaraokeScenario} from "./TaxiDC10KaraokeScenario"
import {TaxiDC11WordCollectionScenario} from "./TaxiDC11WordCollectionScenario"
import {TaxiDC12RealRideScenario} from "./TaxiDC12RealRideScenario"
import {TaxiDC13RealRideHudScenario} from "./TaxiDC13RealRideHudScenario"

@component
export class LeafIndex extends BaseScriptComponent {
  @scenariosIndex
  static scenariosIndex: ScenarioMetadata[] = [
    {id: "DC1_scene_start_where_to", typename: TaxiDC1SceneStartScenario.getTypeName()},
    {id: "DC2_speak_read_or_play", typename: TaxiDC2SpeakChoicesScenario.getTypeName()},
    {id: "DC3_price_quote_warning", typename: TaxiDC3PriceWarningScenario.getTypeName()},
    {id: "DC4_agree_map_clock", typename: TaxiDC4AgreeMapScenario.getTypeName()},
    {id: "DC5_wrong_turn_alert", typename: TaxiDC5WrongTurnScenario.getTypeName()},
    {id: "DC6_arrival_reminder", typename: TaxiDC6ArrivalScenario.getTypeName()},
    {id: "IK_reach_seat_buttons", typename: TaxiIKReachScenario.getTypeName()},
    {id: "DC7_driver_respect_once", typename: TaxiDC7RespectScenario.getTypeName()},
    {id: "DC8_arrival_ending", typename: TaxiDC8ArrivalEndingScenario.getTypeName()},
    {id: "DC9_meter_scene", typename: TaxiDC9MeterScenario.getTypeName()},
    {id: "DC10_karaoke_words", typename: TaxiDC10KaraokeScenario.getTypeName()},
    {id: "DC11_word_collection", typename: TaxiDC11WordCollectionScenario.getTypeName()},
    {id: "DC12_real_ride", typename: TaxiDC12RealRideScenario.getTypeName()},
    {id: "DC13_real_ride_hud", typename: TaxiDC13RealRideHudScenario.getTypeName()},
  ]
}
