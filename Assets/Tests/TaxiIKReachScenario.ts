/**
 * Extra (reachability) — the IK avatar reaches for the Speak button and the reply choice on
 * the driver's seat back like a real rear-seat passenger. A reach that does not converge or
 * routes far-field is reported by LEAF diagnostics (fallback still fires the press).
 */
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {sleep, waitUntil} from "Leaf.lspkg/Utils/common/Utils"
import {findInteractableByName} from "Leaf.lspkg/Interactors/InteractableUtils"
import {createIKInteractor} from "Leaf.lspkg/Interactors/interactor/ik/visualizer/BitmojiAvatar"
import {TaxiKit, BUTTON_SHOW_GUARD_MS} from "./TaxiTestKit"

@component
export class TaxiIKReachScenario extends Scenario {
  async run(): Promise<void> {
    const k = new TaxiKit(this)
    k.main.fastVoice = true
    const ik = createIKInteractor()
    await k.waitPhase("awaitSpeak1", 10000)
    await sleep(BUTTON_SHOW_GUARD_MS)
    const speak = findInteractableByName("SpeakButton", undefined, true)
    if (!speak) throw new Error("SpeakButton not enabled: " + k.describe())
    k.log("IK direct/indirect for SpeakButton: indirect=" + ik.right.isIndirect(speak))
    const sPos = speak.getSceneObject().getTransform().getWorldPosition()
    k.log(`SpeakButton at ${sPos}, ${sPos.sub(k.worldPos("Camera Object")).length.toFixed(1)} cm from the eye`)
    await ik.trigger(speak)
    await waitUntil(() => k.main.state === "chooseReply1", 4000, () => "IK Speak did not advance: " + k.describe())
    await sleep(BUTTON_SHOW_GUARD_MS)
    const play = findInteractableByName("PlayItAloudButton", undefined, true)
    if (!play) throw new Error("PlayItAloudButton not enabled: " + k.describe())
    k.log("IK direct/indirect for PlayItAloudButton: indirect=" + ik.right.isIndirect(play))
    const eye = k.worldPos("Camera Object")
    const pPos = play.getSceneObject().getTransform().getWorldPosition()
    k.log(`PlayItAloudButton at ${pPos}, ${pPos.sub(eye).length.toFixed(1)} cm from the eye`)
    await ik.trigger(play)
    await waitUntil(() => k.main.phaseLog.indexOf("reply1Playing") >= 0, 4000, () => "IK Play it aloud did not advance: " + k.describe())
    expect(k.main.phaseLog.indexOf("reply1Playing") >= 0).toBe(true)
  }
}
