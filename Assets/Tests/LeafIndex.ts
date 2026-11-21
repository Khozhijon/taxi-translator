import {scenariosIndex} from "Leaf.lspkg/Scenarios/decorator/ScenarioIndexDecorator"
import {ScenarioMetadata} from "Leaf.lspkg/Scenarios/scenario/ScenarioMetadata"
import {TaxiDC1SceneStartScenario} from "./TaxiDC1SceneStartScenario"
import {TaxiDC2SpeakChoicesScenario} from "./TaxiDC2SpeakChoicesScenario"
import {TaxiDC3PriceWarningScenario} from "./TaxiDC3PriceWarningScenario"
import {TaxiDC4AgreeMapScenario} from "./TaxiDC4AgreeMapScenario"
import {TaxiDC5WrongTurnScenario} from "./TaxiDC5WrongTurnScenario"
import {TaxiDC6ArrivalScenario} from "./TaxiDC6ArrivalScenario"
import {TaxiIKReachScenario} from "./TaxiIKReachScenario"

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
  ]
}
