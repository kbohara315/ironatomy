import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { studio } from './studio.ts'
import { regions, names } from './catalog.ts'
import fits from 'virtual:exercise-fits'
import { clips } from './clips/index.ts'
import { createGear } from './props.ts'
import type { loadModel } from './model.ts'
import type { Body, CameraView, Clip, Exercise, Layer, Prop } from './types.ts'

type Model = Awaited<ReturnType<typeof loadModel>>

// Surface landmarks for the standing pose, in metres. The last value is the label offset.
const landmarks: Record<string, [x: number, y: number, z: number, dy: number]> = {
  skull: [-.047,1.627,.15,23], ribs: [.092,1.224,.181,-29], femur: [-.106,.67,.07,29],
  scapula: [-.108,1.305,.02,-33], hip_bone: [.106,.947,.05,36],
  pecs: [-.114,1.31,.23,45], deltoid_anterior: [.19,1.37,.128,-40],
  triceps: [-.22,1.213,.018,-27], biceps: [-.221,1.225,.124,-55],
  brachioradialis: [.261,1.033,.133,32], quads: [.115,.707,.166,-43],
  gluteus_maximus: [.083,.878,-.014,-35], hamstrings: [-.105,.69,.018,32],
  rectus_abdominis: [.036,1.111,.22,29], tibialis_anterior: [-.135,.321,.132,-24],
  calves: [.13,.33,.018,36], traps: [-.075,1.345,0,-33],
  latissimus_dorsi: [.105,1.211,-.013,24], deltoid_lateral: [-.25,1.348,.078,-33],
  deltoid_posterior: [.202,1.344,.007,-55], brachialis: [-.24,1.158,.102,34],
  erector_spinae: [-.03,1.045,-.002,19], external_oblique: [-.094,1.097,.157,-40],
  gluteus_medius: [-.14,.93,.018,-41], adductor_magnus: [.055,.741,.027,22],
  soleus: [-.138,.253,.035,30],
}
const rear = ['scapula','hip_bone','triceps','gluteus_maximus','hamstrings','calves','traps','latissimus_dorsi',
  'deltoid_posterior','erector_spinae','gluteus_medius','adductor_magnus','soleus']
const angle = {front:0,side:Math.PI/2,back:Math.PI,portrait:-.305,shoulder:-.94}

export function createViewer(select: (id: string | undefined) => void, viewChanged: (view: string | undefined) => void) {
  const canvas = document.querySelector('canvas')!
  const landscape = matchMedia('(orientation: landscape) and (max-height: 520px)')
  const phone = matchMedia('(max-width: 600px), (orientation: landscape) and (max-height: 520px)')
  const annotations = document.querySelector<HTMLElement>('#annotations')!
  const ground = document.querySelector<HTMLElement>('#ground')!
  const tooltip = document.querySelector<HTMLElement>('#tooltip')!
  const {renderer,scene,camera} = studio(canvas)
  const controls = new OrbitControls(camera,canvas)
  controls.minZoom = .5
  controls.maxZoom = 6
  controls.minPolarAngle = .18
  controls.maxPolarAngle = Math.PI-.18
  // Render the structure ID once per pose/view instead of skinning every triangle on each mouse move.
  const ids = new T.WebGLRenderTarget(1,1)
  const pixel = new Uint8Array(4)
  const picking = new T.MeshBasicMaterial({ alphaTest: .5 })
  picking.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
      float id = floor(vMapUv.x * 512.);
      gl_FragColor = vec4(mod(id, 256.), floor(id / 256.), 0., 255.) / 255.;
    `)
  }
  let dirty = true
  const point = new T.Vector3()
  let model: Model | undefined, body: Body, shot: [exercise: string, view: CameraView] | null, mode: Layer
  let frame: { target: T.Vector3; position: T.Vector3; width: number; height: number } | null
  let width: number, height: number, scale: number, pending: boolean, down: [number, number] | null, hover: string | null | undefined
  let framing: 'detail' | 'default', grounded: string, classic = false, animating = false, center = .873, bottomInset = 0
  function project(x: number,y: number,z: number) {
    point.set(x,y,z).project(camera)
    return [(1+point.x)*width/2,(1-point.y)*height/2]
  }
  function positionLabels() {
    const facing = Math.cos(controls.getAzimuthalAngle())
    const small = width < 600
    const placed: { dir: number; y: number; height: number }[] = []
    // Measure every label before moving any, so a frame costs one layout rather than one per label.
    const sizes = Array.from(annotations.children as HTMLCollectionOf<HTMLElement>,pin => [pin,(pin.lastChild as HTMLElement).offsetWidth,(pin.lastChild as HTMLElement).offsetHeight] as const)
    for (const [pin,w,h] of sizes) {
      const id = pin.dataset.id!
      const [lx,y,z,dy] = landmarks[id]
      const x = lx*(body === 'female' ? .92 : 1) // her shoulders and torso are narrower
      // Follow the wider arm stance of the muscular rig.
      const out = classic && id === 'brachioradialis' ? .054 : classic && id === 'biceps' ? -.028 : 0
      const [px,py] = project(x+out,y+Math.abs(out)*.2,z)
      const dir = Math.sign(x*facing)
      const label = pin.lastChild as HTMLElement
      const edge = dir > 0 ? width-px : px
      const above = framing === 'detail' && !selected
      const dist = above ? edge-w/2-(landscape.matches ? Math.max(36,width*.16) : 12) :
        Math.min(edge-w-9, small ? Math.max(45,width*.25-Math.abs(x)*scale) : Math.min(144,width*.14))
      const offset = above ? (landscape.matches ? 51 : 67) + scale*.145 - py : dy * (small ? .8 : 1)
      const hidden = (phone.matches && selected) || (rear.includes(id) ? facing > -.42 : facing < .42) ||
        placed.some(p=>p.dir === dir && Math.abs(p.y-py-offset) < (h+p.height)/2+6) ||
        py+offset < 58 || py+offset > (height-bottomInset)-16 || (!above && dist < 5) || px<0 || px>width || py<48 || py>(height-bottomInset)
      pin.style.visibility = hidden ? 'hidden' : 'visible'
      if (hidden) continue
      placed.push({dir,y:py+offset,height:h})
      pin.style.left = px+'px'
      pin.style.top = py+'px'
      label.style.left = (above ? dir*dist-w/2 : dir>0 ? dist : -dist-w)+'px'
      label.style.top = offset+'px'
      pin.querySelector('path')!.setAttribute('d',above
        ? `M10 10 l${dir*dist} ${offset+41} v-41`
        : `M10 10 l${dir*Math.min(dist*.72,Math.abs(offset))} ${offset} H${10+dir*dist}`)
    }
  }
  function draw() {
    pending = false
    renderer.render(scene,camera)
    const [x,y] = project(0,0,.1)
    const size = scale*camera.zoom*.83
    const box = `left:${x}px;top:${y}px;width:${size}px;height:${size*.142}px`
    if (box !== grounded) ground.style.cssText = grounded = box
    ground.hidden = Math.abs(controls.getPolarAngle()-Math.PI/2) > .55 || !!frame
    positionLabels()
  }
  function invalidate(changed = true) {
    if (changed) dirty = true
    if (!pending) {
      pending = true
      requestAnimationFrame(draw)
    }
  }
  controls.addEventListener('change', () => {
    const a = Math.abs(controls.getAzimuthalAngle())
    viewChanged(a < .4 ? 'front' : (Object.keys(angle) as (keyof typeof angle)[]).find(key=>Math.abs(a-angle[key])<.055))
    invalidate()
  })
  function reframe() {
    const next = phone.matches && classic && exercise?.upperBody && !frame ? 'detail' : 'default'
    if (framing !== next) {
      framing = next
      camera.zoom = 1
    }
    const detail = framing === 'detail'
    const top = landscape.matches ? 51 : width < 810 ? (width < 600 ? 66 : 80) : Math.min(76, Math.max(36, height*.064))
    const available = Math.max(120,(height-bottomInset)-top+(detail ? (landscape.matches ? 0 : 14) : -15))
    scale = frame ? Math.min(available/frame.height,width/frame.width)*.98 : detail ? Math.min(available/.86,width/.93) :
      Math.min(available / 1.73, width / .99)
    const y = frame ? center : detail ? 1.748-available/(2*scale) : .873
    camera.position.y += y-center
    controls.target.y += y-center
    center = y
    camera.top = (top + available/2)/scale
    camera.bottom = camera.top - height/scale
    camera.left = -width/scale/2
    camera.right = -camera.left
    camera.updateProjectionMatrix()
    invalidate()
  }
  function resize() {
    width = canvas.parentElement!.clientWidth
    height = canvas.parentElement!.clientHeight
    const ratio = Math.min(devicePixelRatio,animating && phone.matches ? 1.25 : 2)
    if (renderer.getPixelRatio() !== ratio) renderer.setPixelRatio(ratio)
    if (canvas.width !== Math.floor(width*ratio) || canvas.height !== Math.floor(height*ratio)) renderer.setSize(width,height,false)
    reframe()
  }
  // Resizing clears the canvas after this frame's animation callbacks have run, so redraw at once to avoid a blank frame.
  new ResizeObserver(() => { resize(); renderer.render(scene,camera) }).observe(canvas.parentElement!)
  // Moving to another screen can change the pixel ratio without changing the size.
  const watchRatio = () => matchMedia(`(resolution: ${devicePixelRatio}dppx)`).addEventListener('change',() => { resize(); watchRatio() },{ once:true })
  watchRatio()
  function view(name: CameraView | keyof typeof angle,exercise?: string,clip?: Clip | null) {
    camera.zoom = 1
    frame = null
    shot = clip?.keys ? [exercise!,name as CameraView] : null
    if (shot) {
      const data = fits[body][exercise!][name as CameraView]
      frame = { ...data, target:new T.Vector3(...data.target), position:new T.Vector3(...data.position) }
      center = frame.target.y
      controls.target.copy(frame.target)
      camera.position.copy(frame.position)
      controls.update()
      return resize()
    }
    const a = name === 'demo' ? 1.02 : angle[name]
    controls.target.set(0, center, .089)
    camera.position.set(Math.sin(a)*4, name === 'portrait' ? .065 : .18, Math.cos(a)*4).add(controls.target)
    controls.update()
    resize()
  }
  function labels(ids: string[],secondary: string[]) {
    annotations.replaceChildren()
    for (const id of ids.filter(id=>landmarks[id])) {
      const pin = document.createElement('button')
      pin.className = 'pin' + (secondary.includes(id) ? ' secondary' : '')
      pin.dataset.id = id
      pin.innerHTML = `<svg aria-hidden="true"><path/></svg><b></b><span>${names[id]}</span>`
      pin.onclick = () => select(id)
      annotations.append(pin)
    }
    invalidate(false)
  }
  function pick(e: MouseEvent) {
    if (!model || renderer.getContext().isContextLost()) return
    const rect = canvas.getBoundingClientRect()
    const x = Math.floor(e.clientX-rect.left), y = Math.floor(e.clientY-rect.top)
    if (x<0 || y<0 || x>=width || y>=height) return
    if (dirty) {
      ids.setSize(width,height)
      scene.overrideMaterial = picking
      renderer.setRenderTarget(ids)
      renderer.render(scene,camera)
      renderer.setRenderTarget(null)
      scene.overrideMaterial = null
      dirty = false
    }
    renderer.readRenderTargetPixels(ids,x,height-1-y,1,1,pixel)
    if (pixel[3]) return regions[pixel[0]+pixel[1]*256]
  }
  function clearHover() {
    if (hover) {
      hover = null
      tooltip.hidden = true
      canvas.style.cursor = ''
      repaint()
    }
  }
  canvas.addEventListener('pointerdown',e=>{
    down = e.button===0 && e.isPrimary ? [e.clientX,e.clientY] : null
    clearHover()
  })
  // Selecting on click, not on release, keeps the tap from also reaching the card that then appears.
  canvas.addEventListener('click',e=>{
    if (down && Math.hypot(e.clientX-down[0],e.clientY-down[1]) < 5) select(pick(e))
    down = null
  })
  canvas.addEventListener('pointerleave',clearHover)
  let queued = false, latest: PointerEvent
  canvas.addEventListener('pointermove',e=>{
    if (e.buttons || e.pointerType==='touch') return
    latest = e
    if (queued) return
    queued = true
    requestAnimationFrame(()=>{
      queued = false
      if (animating || !canvas.matches(':hover')) return // each frame would redraw the picking image, for a hover nobody can read
      const e = latest
      const id = pick(e)
      if (!id) return clearHover()
      if (hover!==id) {
        hover = id
        repaint()
        canvas.style.cursor = 'pointer'
        tooltip.textContent = names[id]
        tooltip.hidden = false
      }
      tooltip.style.left = Math.min(e.offsetX+15,width-tooltip.offsetWidth-10)+'px'
      tooltip.style.top = Math.max(e.offsetY-43,5)+'px'
    })
  })
  let exercise: Exercise | undefined, selected: string | null | undefined
  function repaint() {
    classic = mode === 'muscular'
    canvas.parentElement!.classList.toggle('classic',mode !== 'skeletal')
    const changed = model?.paint(mode,exercise,selected,hover)
    if (changed !== undefined) invalidate(changed)
  }
  resize()
  view('front')
  return {
    // Builds a body's shaders before it appears, so the swap does not stall a frame.
    prepare: (asset: Model) => renderer.compileAsync(asset.group,camera,scene).catch(console.error),
    attach(asset: Model,name: Body) {
      const first = !model
      if (model) scene.remove(model.group)
      model = asset
      body = name
      asset.setFits(new Map(Object.entries(clips).map(([id,clip]) => [clip,fits[name][id].legsStill])))
      scene.add(asset.group)
      picking.map = asset.palette
      dirty = true
      // A body swap keeps the camera direction and zoom; only the fitted target moves.
      if (shot) {
        const data = fits[name][shot[0]][shot[1]], target = new T.Vector3(...data.target)
        camera.position.add(target).sub(controls.target)
        controls.target.copy(target)
        frame = { ...data, target, position:new T.Vector3(...data.position) }
        center = target.y
        controls.update()
        resize()
      }
      if (!first) return clearHover()
      requestAnimationFrame(() => requestAnimationFrame(() => {
        const warm = createGear((['steel','iron','frame','wood','rope','band','cable'] as const).map((material): Prop => ({ kind:'box', size:[.1,.1,.1], material })))
        renderer.compileAsync(warm.group,camera,scene).catch(console.error).finally(() => warm.dispose())
      }))
    },
    paint(layer: Layer,targets?: Exercise,id?: string | null) {
      const changed = mode !== layer || exercise !== targets
      if (changed || id !== selected) dirty = true
      mode = layer
      exercise = targets
      selected = id
      repaint()
      if (changed) resize()
    },
    playback(on: boolean) {
      if (on === animating) return
      animating = on
      if (on) clearHover()
      if (!phone.matches) return
      resize()
      renderer.render(scene,camera) // this runs after the frame's draw, which the resize just cleared
    },
    pose(clip: Clip | null | undefined,t: number) {
      model?.pose(clip,t)
      invalidate()
    },
    pan(on: boolean) {
      controls.mouseButtons.LEFT = on ? T.MOUSE.PAN : T.MOUSE.ROTATE
      controls.touches.ONE = on ? T.TOUCH.PAN : T.TOUCH.ROTATE
    },
    zoom(factor: number) {
      camera.zoom = T.MathUtils.clamp(camera.zoom*factor,controls.minZoom,controls.maxZoom)
      camera.updateProjectionMatrix()
      invalidate()
    },
    inset(px: number) {
      px = Math.max(0,px)
      if (bottomInset === px) return
      bottomInset = px
      reframe()
    },
    // three rebuilds its own GPU state on restore; the picking buffer and the canvas are ours to redraw.
    restored() {
      clearHover()
      invalidate()
    },
    view, labels,
  }
}
