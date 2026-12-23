import type { Arm, Vec3 } from '../types.ts'
// The open rig still curls its fingertips. Pitch the hand so the palm and fingertips share the surface.
export function plantedHand(x: number, z: number, elbow: Vec3, [dx, dz]: [number, number] = [0, 1], height = 0): Arm {
  return { hand:[x,height+.009,z], elbow, fingers:[dx,.24*Math.hypot(dx,dz),dz], palm:[0,-1,0], grip:0 }
}
