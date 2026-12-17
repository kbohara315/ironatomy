// The open rig still curls its fingertips. Pitch the hand so the palm and fingertips share the surface.
export function plantedHand(x, z, elbow, [dx, dz] = [0, 1], height = 0) {
  return { hand:[x,height+.009,z], elbow, fingers:[dx,.24*Math.hypot(dx,dz),dz], palm:[0,-1,0], grip:0 }
}
