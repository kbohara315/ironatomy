import * as T from 'three'

const rotation = new T.Quaternion()
const axis = new T.Vector3()
const end = new T.Vector3()

export function poseRig(rig, clip, progress, classic = false) {
  for (const bone of Object.values(rig)) bone.quaternion.identity()
  if (clip && clip !== 'curl') {
    const { rotations, rootTranslation } = clip
    const time = progress * (rootTranslation.length - 1)
    const i = Math.floor(time), j = Math.ceil(time)
    rig.root.position.fromArray(rootTranslation[i]).lerp(end.fromArray(rootTranslation[j]), time - i)
    for (const [name, frames] of Object.entries(rotations)) {
      rig[name].quaternion.fromArray(frames[i]).slerp(rotation.fromArray(frames[j]), time - i)
    }
    return
  }
  rig.root.position.set(0, .07418, 0)
  // The rig has intermediate joints for progressive twist and elbow deformation.
  const curl = clip === 'curl'
  const angle = curl ? .04 + 2.13 * Math.sin(progress * Math.PI) ** 2 : 0
  if (classic) rig.head.rotation.set(-.055,.08,0)
  for (const side of ['l', 'r']) {
    const s = side === 'l' ? 1 : -1
    rotation.setFromAxisAngle(axis.set(-.972, -.193*s, .135*s).normalize(), angle)
    rig['forearm_'+side].quaternion.copy(rotation)
    rig['forearm_ease1_'+side].quaternion.slerp(rotation, .5)
    rotation.setFromAxisAngle(axis.set(.09, -s, .2*s).normalize(), curl ? 0 : .56)
    rig['radius_'+side].quaternion.copy(rotation)
    rig['radius_ease1_'+side].quaternion.slerp(rotation, 1/3)
    rig['radius_ease2_'+side].quaternion.slerp(rotation, 2/3)
    for (const finger of ['index', 'middle', 'ring', 'little']) {
      for (let i=1; i<=3; i++) rig[finger+'_0'+i+'_'+side].rotation.x = curl ? -1.05 : -.17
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
