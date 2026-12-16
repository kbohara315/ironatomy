import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { studio } from './studio'
import { regions, names } from './catalog'

// Surface landmarks for the standing pose, in metres. The last value is the label offset.
const landmarks = {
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

// Aim the camera at a set of points from the given azimuth and measure how much room they need.
export function fit(points, azimuth, elevation = .17) {
  const toward = new T.Vector3(Math.sin(azimuth)*Math.cos(elevation),Math.sin(elevation),Math.cos(azimuth)*Math.cos(elevation))
  const right = new T.Vector3(Math.cos(azimuth),0,-Math.sin(azimuth))
  const up = toward.clone().cross(right)
  const middle = axis => {
    const all = points.map(p => p.dot(axis)), low = Math.min(...all), high = Math.max(...all)
    return [(low+high)/2,high-low]
  }
  const [x,width] = middle(right), [y,height] = middle(up), [z] = middle(toward)
  const target = right.multiplyScalar(x).addScaledVector(up,y).addScaledVector(toward,z)
  return { target, position:target.clone().addScaledVector(toward,5), width, height }
}

export function createViewer(select, viewChanged, framingChanged) {
  const canvas = document.querySelector('canvas')
  const landscape = matchMedia('(orientation: landscape) and (max-height: 520px)')
  const phone = matchMedia('(max-width: 600px), (orientation: landscape) and (max-height: 520px)')
  const annotations = document.querySelector('#annotations')
  const ground = document.querySelector('#ground')
  const tooltip = document.querySelector('#tooltip')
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
  let model, mode, floorPose, frame, width, height, scale, pending, down, hover
  let framing, fullBody = false, classic = false, animating = false, center = .873, bottomInset = 0
  function project(x,y,z) {
    point.set(x,y,z).project(camera)
    return [(1+point.x)*width/2,(1-point.y)*height/2]
  }
  function positionLabels() {
    const facing = Math.cos(controls.getAzimuthalAngle())
    const small = width < 600
    const placed = []
    for (const pin of annotations.children) {
      const id = pin.dataset.id
      const [x,y,z,dy] = landmarks[id]
      // Follow the wider arm stance of the muscular rig.
      const out = classic && id === 'brachioradialis' ? .054 : classic && id === 'biceps' ? -.028 : 0
      const [px,py] = project(x+out,y+Math.abs(out)*.2,z)
      const dir = Math.sign(x*facing)
      const label = pin.lastChild
      const edge = dir > 0 ? width-px : px
      const above = framing === 'detail' && !selected
      const dist = above ? edge-label.offsetWidth/2-(landscape.matches ? Math.max(36,width*.16) : 12) :
        Math.min(edge-label.offsetWidth-9, small ? Math.max(45,width*.25-Math.abs(x)*scale) : Math.min(144,width*.14))
      const offset = above ? (landscape.matches ? 51 : 67) + scale*.145 - py : dy * (small ? .8 : 1)
      const hidden = (phone.matches && selected) || (rear.includes(id) ? facing > -.42 : facing < .42) ||
        placed.some(p=>p.dir === dir && Math.abs(p.y-py-offset) < (label.offsetHeight+p.height)/2+6) ||
        py+offset < 58 || py+offset > (height-bottomInset)-16 || (!above && dist < 5) || px<0 || px>width || py<48 || py>(height-bottomInset)
      pin.style.visibility = hidden ? 'hidden' : 'visible'
      if (hidden) continue
      placed.push({dir,y:py+offset,height:label.offsetHeight})
      pin.style.left = px+'px'
      pin.style.top = py+'px'
      label.style.left = (above ? dir*dist-label.offsetWidth/2 : dir>0 ? dist : -dist-label.offsetWidth)+'px'
      label.style.top = offset+'px'
      pin.querySelector('path').setAttribute('d',above
        ? `M10 10 l${dir*dist} ${offset+41} v-41`
        : `M10 10 l${dir*Math.min(dist*.72,Math.abs(offset))} ${offset} H${10+dir*dist}`)
    }
  }
  function draw() {
    pending = false
    renderer.render(scene,camera)
    const [x,y] = project(0,0,.1)
    const size = scale*camera.zoom*.83
    ground.style.cssText = `left:${x}px;top:${y}px;width:${size}px;height:${size*.142}px`
    ground.hidden = Math.abs(controls.getPolarAngle()-Math.PI/2) > .55 || floorPose || !!frame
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
    viewChanged(a < .4 ? 'front' : Object.keys(angle).find(key=>Math.abs(a-angle[key])<.055))
    invalidate()
  })
  function reframe() {
    const next = phone.matches && classic && exercise?.upperBody && !floorPose && !frame ? (fullBody ? 'full' : 'detail') : 'default'
    if (framing !== next) {
      framing = next
      framingChanged(framing)
      camera.zoom = 1
    }
    const detail = framing === 'detail'
    canvas.parentElement.classList.toggle('detail',detail)
    const top = landscape.matches ? 51 : width < 810 ? (width < 600 ? 66 : 80) : Math.min(76, Math.max(36, height*.064))
    const available = Math.max(120,(height-bottomInset)-top+(detail ? (landscape.matches ? 0 : 14) : -15))
    scale = frame ? Math.min(available/frame.height,width/frame.width)*.98 : detail ? Math.min(available/.86,width/.93) :
      Math.min(available / (floorPose ? 1.17 : 1.73), width / (floorPose ? (width < 600 ? 2.03 : 2.1) : .99))
    const y = frame ? center : floorPose ? .4 : detail ? 1.748-available/(2*scale) : .873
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
    width = canvas.parentElement.clientWidth
    height = canvas.parentElement.clientHeight
    const ratio = Math.min(devicePixelRatio,animating && phone.matches ? 1.25 : 2)
    if (renderer.getPixelRatio() !== ratio) renderer.setPixelRatio(ratio)
    if (canvas.width !== Math.floor(width*ratio) || canvas.height !== Math.floor(height*ratio)) renderer.setSize(width,height,false)
    reframe()
  }
  new ResizeObserver(resize).observe(canvas.parentElement)
  const fits = new WeakMap()
  function view(name,exercise,clip) {
    camera.zoom = 1
    frame = null
    if (clip?.keys) {
      floorPose = false
      const azimuth = name === 'demo' ? T.MathUtils.degToRad(clip.view) : angle[name]
      let views = fits.get(clip)
      if (!views) fits.set(clip,views = new Map())
      if (!views.has(azimuth)) views.set(azimuth,fit(model.extent(clip),azimuth))
      frame = views.get(azimuth)
      center = frame.target.y
      controls.target.copy(frame.target)
      camera.position.copy(frame.position)
      controls.update()
      return resize()
    }
    floorPose = exercise === 'push_up'
    const a = name === 'demo' ? (floorPose ? 1.15 : exercise === 'curl' ? .82 : 1.02) : angle[name]
    controls.target.set(0, center, floorPose ? .8 : .089)
    camera.position.set(Math.sin(a)*4, floorPose ? .97 : name === 'portrait' ? .065 : .18, Math.cos(a)*4).add(controls.target)
    controls.update()
    resize()
  }
  function labels(ids,secondary) {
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
  function pick(e) {
    if (!model) return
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
  canvas.addEventListener('pointerup',e=>{
    if (down && Math.hypot(e.clientX-down[0],e.clientY-down[1]) < 5) select(pick(e))
    down = null
  })
  canvas.addEventListener('pointercancel',()=>{down=null})
  canvas.addEventListener('pointerleave',clearHover)
  let queued = false, latest
  canvas.addEventListener('pointermove',e=>{
    if (e.buttons || e.pointerType==='touch') return
    latest = e
    if (queued) return
    queued = true
    requestAnimationFrame(()=>{
      queued = false
      if (down || !canvas.matches(':hover')) return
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
  let exercise, selected
  function repaint() {
    classic = mode === 'muscular'
    canvas.parentElement.classList.toggle('classic',mode !== 'skeletal')
    const changed = model?.paint(mode,exercise,selected,hover)
    if (changed !== undefined) invalidate(changed)
  }
  resize()
  view('front')
  return {
    attach(asset) {
      model = asset
      scene.add(asset.group)
      picking.map = asset.palette
    },
    paint(layer,targets,id) {
      const changed = mode !== layer || exercise !== targets
      if (changed || id !== selected) dirty = true
      mode = layer
      exercise = targets
      selected = id
      repaint()
      if (changed) resize()
    },
    toggleFraming() {
      if (framing === 'default') return false
      fullBody = !fullBody
      camera.position.sub(controls.target)
      controls.target.set(0,center,.089)
      camera.position.add(controls.target)
      resize()
      return true
    },
    playback(on) {
      if (on === animating) return
      animating = on
      if (phone.matches) resize()
    },
    pose(clip,t) {
      model?.pose(clip,t)
      invalidate()
    },
    pan(on) {
      controls.mouseButtons.LEFT = on ? T.MOUSE.PAN : T.MOUSE.ROTATE
      controls.touches.ONE = on ? T.TOUCH.PAN : T.TOUCH.ROTATE
    },
    zoom(factor) {
      camera.zoom = T.MathUtils.clamp(camera.zoom*factor,controls.minZoom,controls.maxZoom)
      camera.updateProjectionMatrix()
      invalidate()
    },
    inset(px) {
      px = Math.max(0,px)
      if (bottomInset === px) return
      bottomInset = px
      reframe()
    },
    view, labels,
  }
}
