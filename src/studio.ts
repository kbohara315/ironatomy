import * as T from 'three'

export function studio(canvas: HTMLCanvasElement) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true })
  const scene = new T.Scene()
  const camera = new T.OrthographicCamera(-1,1,1,-1,.02,30)
  scene.add(camera, new T.HemisphereLight(0xffffff,0xdde3eb,.91))
  function light(x: number,y: number,z: number,power: number) {
    const l = new T.DirectionalLight(0xffffff, power)
    l.position.set(x,y,z)
    camera.add(l, l.target)
  }
  light(-4,5,3,2.82)
  light(4,2,2,.46)
  light(2,3,-3,3.15)
  return { renderer, scene, camera }
}
