/**
 * TaxiTranslatorSteering
 * Owns: the local rotation of the steering wheel mesh (SteeringWheelMesh), turned about its own
 *       axis by TaxiTranslatorStreetWorld.steerDeg, so the wheel turns through every corner of
 *       the ride (including the scripted wrong turn) and straightens on the straights and while
 *       the taxi waits. TaxiTranslatorDriverArmPose takes its grip points from this mesh, so the
 *       lizard's hands turn with the wheel. Presentation only.
 */
import {TaxiTranslatorStreetWorld} from "./TaxiTranslatorStreetWorld"

@component
export class TaxiTranslatorSteering extends BaseScriptComponent {
  @input
  @hint("TaxiTranslatorStreetWorld (steering angle source)")
  street!: TaxiTranslatorStreetWorld

  @input
  @hint("The wheel mesh to turn (child of SteeringWheel, its local Z is the wheel axis)")
  wheelMesh!: SceneObject

  private base: quat = quat.quatIdentity()

  onAwake(): void {
    if (this.wheelMesh) this.base = this.wheelMesh.getTransform().getLocalRotation()
    this.createEvent("UpdateEvent").bind(() => {
      if (!this.wheelMesh || !this.street) return
      const a = (this.street.steerDeg * Math.PI) / 180
      this.wheelMesh.getTransform().setLocalRotation(this.base.multiply(quat.angleAxis(a, vec3.forward())))
    })
  }
}
