import * as T from 'three'

// Aim the camera at a set of points from the given azimuth and measure how much room they need.
export function fit(points: T.Vector3[], azimuth: number, elevation = .17) {
  const toward = new T.Vector3(Math.sin(azimuth)*Math.cos(elevation),Math.sin(elevation),Math.cos(azimuth)*Math.cos(elevation))
  const right = new T.Vector3(Math.cos(azimuth),0,-Math.sin(azimuth))
  const up = toward.clone().cross(right)
  const middle = (axis: T.Vector3) => {
    const all = points.map(p => p.dot(axis)), low = Math.min(...all), high = Math.max(...all)
    return [(low+high)/2,high-low]
  }
  const [x,width] = middle(right), [y,height] = middle(up), [z] = middle(toward)
  const target = right.multiplyScalar(x).addScaledVector(up,y).addScaledVector(toward,z)
  return { target, position:target.clone().addScaledVector(toward,5), width, height }
}

