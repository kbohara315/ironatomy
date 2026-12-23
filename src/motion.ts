import * as T from 'three'
import type { Clip, Rig } from './types.ts'

const rotation = new T.Quaternion()
const axis = new T.Vector3()

export function poseRig(rig: Rig, clip: Clip | null | undefined, progress: number, classic = false) {
  for (const bone of Object.values(rig)) bone.quaternion.identity()
  rig.root.position.set(0, .07418, 0)
  // The rig has intermediate joints for progressive twist and elbow deformation.
  if (classic) rig.head.rotation.set(-.055,.08,0)
  for (const side of ['l', 'r']) {
    const s = side === 'l' ? 1 : -1
    rotation.setFromAxisAngle(axis.set(.09, -s, .2*s).normalize(), .56)
    rig['radius_'+side].quaternion.copy(rotation)
    rig['radius_ease1_'+side].quaternion.slerp(rotation, 1/3)
    rig['radius_ease2_'+side].quaternion.slerp(rotation, 2/3)
    for (const finger of ['index', 'middle', 'ring', 'little']) {
      for (let i=1; i<=3; i++) rig[finger+'_0'+i+'_'+side].rotation.x = -.17
    }
    const stance = (classic ? .081 : .035)*s
    rig['thigh_'+side].rotation.z = stance
    rig['foot_'+side].rotation.z = -stance
    if (classic) {
      rig['upper_arm_'+side].rotation.z = .205*s
      rig['upper_arm_ease1_'+side].rotation.z = .068*s
      rig['upper_arm_ease2_'+side].rotation.z = .136*s
    }
  }
}
