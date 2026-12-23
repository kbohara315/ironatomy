import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { poseRig } from './motion.ts'
import { solve } from './solver.ts'
import { createGear } from './props.ts'
import { regions } from './catalog.ts'
import { female } from './clips/female.ts'
import type { Body, Clip, Exercise, Highlight, Layer, Rig } from './types.ts'

type Skinned = T.SkinnedMesh<T.BufferGeometry, T.MeshStandardMaterial>
type Shown = Partial<Exercise> & Partial<Highlight>
export type Model = Awaited<ReturnType<typeof loadModel>>

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
const down = new T.Vector3(0,-1,0)
const load = (name: string) => loader.loadAsync('models/' + name + '.glb').then(gltf => gltf.scene)

export function createHead(palette: T.Texture | null) {
  const geometry = new T.SphereGeometry(1, 64, 48)
  const { position, uv } = geometry.attributes
  for (let i = 0; i < position.count; i++) {
    const y = position.getY(i)
    // Taper the lower half and bring the chin slightly forward.
    position.setX(i, position.getX(i) * (1 + .14*y))
    position.setZ(i, position.getZ(i) - .15*y)
    uv.setXY(i, 480.5/512, .9375)
  }
  geometry.scale(.082, .12, .103)
  geometry.translate(0, .055, .023)
  geometry.computeVertexNormals()
  return new T.Mesh(geometry, new T.MeshStandardMaterial({ map: palette, roughness: .8 }))
}

// Glossy gel: clear where it faces the viewer, so the working muscles show, with grey edges and white reflections.
function createGel() {
  const gel = new T.MeshStandardMaterial({ roughness:.35, transparent:true, opacity:.2 })
  gel.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
      float rim = .6*pow(1.-abs(dot(normal,normalize(vViewPosition))),.466);
      float shine = 1.53*min(1.,1.5*max(reflectedLight.directSpecular.r,reflectedLight.directSpecular.g));
      outgoingLight = mix(mix(outgoingLight,vec3(.479),rim),vec3(1.),min(1.,shine));
      diffuseColor.a = min(.48,opacity+rim+shine);
      #include <opaque_fragment>
    `)
  }
  return gel
}

export async function loadModel(assets?: T.Object3D[], body: Body = 'male') {
  const [main, scene] = assets ?? (body === 'female' ? [await load('female')] : await Promise.all([load('anatomy'), load('shorts')]))
  const group = new T.Group()
  group.add(main)
  const pixels = new Uint8Array(2048 * 8 * 4)
  const palette = new T.DataTexture(pixels, 2048, 8)
  palette.magFilter = palette.minFilter = T.LinearFilter
  palette.colorSpace = T.SRGBColorSpace
  const head = createHead(palette)
  const layers: Record<string, Skinned> = {}
  function bind(scene: T.Object3D): Rig {
    let skeleton: T.Skeleton | undefined
    scene.traverse(o => {
      if (!(o as Skinned).isSkinnedMesh) return
      skeleton = (o as Skinned).skeleton
      layers[(o as Skinned).material.name] = o as Skinned
      o.frustumCulled = false
      ;(o as Skinned).material = new T.MeshStandardMaterial({ map: palette, alphaTest: .5, roughness: .69 })
    })
    return Object.fromEntries(skeleton!.bones.map(bone => [bone.name, bone]))
  }
  const bones = bind(main)
  // The shorts carry the bone weights of the muscles beneath them, so they bend with the legs.
  const cloth = body === 'female' ? layers.shorts : scene!.getObjectByProperty('isMesh',true) as T.Mesh
  const shorts = body === 'female' ? cloth : new T.SkinnedMesh(cloth.geometry, new T.MeshStandardMaterial({ vertexColors: true, roughness: .94 }))
  if (body === 'female') {
    shorts.material = layers.top.material = createGel()
    head.scale.set(.875,.91,.88)
  } else {
    scene!.updateMatrixWorld(true)
    ;(shorts as T.SkinnedMesh).bind(layers.sculpt.skeleton, cloth.matrixWorld)
  }
  shorts.frustumCulled = false
  // Reserve the last palette cell for clothing so it cannot select a muscle. Her sheer clothes use the
  // clear cell before it, which lets a tap reach the muscle beneath.
  for (const { geometry } of body === 'female' ? [shorts,layers.top] : [shorts]) {
    const cell = body === 'female' ? 510 : 511
    const { count } = geometry.attributes.position
    geometry.setAttribute('uv',new T.BufferAttribute(new Float32Array(count*2).map((_,i) => i%2 ? 0 : (cell+.5)/512),2))
  }
  if (body !== 'female') group.add(shorts)
  let muscular: boolean, dressed: boolean, legsStill = true
  bones.head.add(head)
  // The sculpt's second UV set follows each muscle from origin to insertion.
  layers.sculpt.material.roughness = .58
  layers.sculpt.material.onBeforeCompile = shader => {
    const varying = 'varying vec2 flow;\n'
    shader.vertexShader = 'attribute vec2 uv1;\n' + varying + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\nflow = uv1;')
    shader.fragmentShader = varying + shader.fragmentShader.replace('#include <normal_fragment_maps>', `
      #include <normal_fragment_maps>
      float cell = floor(vMapUv.x * 512.);
      float across = 2.*flow.x-1., along = flow.y;
      float scale = cell < 420. ? (cell == 240. || cell == 241. ? 32. : 23.) :
                    cell < 422. ? 41. : cell < 424. ? 32. : cell < 428. ? 27. : cell < 430. ? 63. : 19.;
      float p = across*scale;
      float footprint = length(vec2(dFdx(p),dFdy(p)));
      p += .17*sin(1.84*p+2.6*along) + .24*cos(.87*p-3.7*along);
      float phase = p*6.2831853;
      float bundle = phase*.327 + .61*sin(phase*.154+along*3.);
      float strand = phase + .50*sin(phase*.37+4.8*along);
      float density = .91 + .18*sin(phase*.12-6.*along) + .1*cos(phase*.36+8.*along);
      float fine = phase*2.16 + .61*sin(phase*.58+6.*along);
      float detail = 1.-smoothstep(.17,.54,footprint);
      float micro = 1.-smoothstep(.08,.24,footprint);
      float broad = 1.-smoothstep(.56,1.4,footprint);
      float groove = .5-.5*cos(strand);
      float seam = .5-.5*cos(bundle);
      float relief = .087*cos(fine)*micro + (.15-.52*groove*groove)*detail*density
                    + (.09-.424*seam*seam*seam)*broad*density;
      float tendon = 1.-smoothstep(.0,cell < 420. ? .135 : cell < 422. ? .054 : .16,min(along,1.-along));
      float light = smoothstep(-.7,.7,normal.y-.28*normal.x);
      diffuseColor.rgb *= mix(vec3(.77,.68,.63),vec3(1.26,1.23,1.17),light);
      diffuseColor.rgb *= 1.09 + relief;
      diffuseColor.rgb += vec3(.16,.115,.083)*pow(1.-abs(normal.z),3.);
      diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.91,.73,.53)*vMapUv.y, .78*tendon);
      // Convert the ridge height in metres to a surface gradient in view space.
      vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition);
      vec3 tx = cross(dy,normal), ty = cross(normal,dx);
      float det = dot(dx,tx);
      float slope = -.47*groove*sin(strand)*detail - .21*seam*seam*sin(bundle)*broad;
      vec3 grad = slope * (dFdx(phase)*tx + dFdy(phase)*ty);
      normal = normalize(abs(det)*normal - sign(det)*.00068*density*grad);
    `)
  }
  // Keep striations attached to the tissue as it bends by sampling the rest position.
  layers.muscles.material.onBeforeCompile = shader => {
    const varying = 'varying vec3 rest;\n'
    shader.vertexShader = varying + shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      rest = (modelMatrix * vec4(position, 1.)).xyz;
    `)
    shader.fragmentShader = varying + shader.fragmentShader.replace('#include <map_fragment>', `
      #include <map_fragment>
      float cell = floor(vMapUv.x * 512.);
      float x = abs(rest.x), y = rest.y, z = rest.z;
      float band = x + .10*z + .003*sin(y*17. + x*12.);
      if (cell >= 182. && cell <= 185.) {
        band = .065*atan(z-.058,x-.18) + .26*(y-1.28);
      } else if (cell >= 198. && cell <= 199.) {
        band = .042*atan(x-.213+.13*(y-1.16),.070-z) - .065*y;
      } else if (cell >= 214. && cell <= 239.) {
        band = .032*atan(x-.248+.18*(y-.93),z-.11+.37*(y-.93)) + .071*y;
      } else if (cell >= 178. && cell <= 179.) {
        band = .063*atan(x-.015,y-1.31) + .023*z;
      } else if (cell >= 138. && cell <= 141.) {
        band = .54*y - .39*x;
      }
      float f = band*1530. + 1.8*sin(band*162.) + .68*sin(37.*y+54.*x+31.*z);
      float fine = 1.-smoothstep(2.8,6.2,fwidth(f));
      float fiber = .139*sin(f)+.077*sin(f*1.58)+.09*cos(.44*f);
      diffuseColor.rgb *= 1.+fiber*fine+.026*cos(f*.32);
    `)
  }

  const muscularBones = layers.bones.geometry, muscularSkeleton = layers.bones.skeleton
  let skeletalBones: T.BufferGeometry, skeletalSkeleton: T.Skeleton, loading: Promise<void> | null
  function need(mode: Layer) {
    if (mode !== 'skeletal' || skeletalBones) return Promise.resolve()
    return loading ??= load(body === 'female' ? 'female-skeletal' : 'skeletal').then(scene => {
      const { geometry, skeleton } = scene.getObjectByProperty('isSkinnedMesh',true) as Skinned
      // gltfpack bakes each file's own position quantization into its inverse bind matrices, so keep these with the geometry.
      skeletalSkeleton = new T.Skeleton(muscularSkeleton.bones,skeleton.boneInverses)
      skeletalBones = geometry
    }).catch(error => { loading = null; throw error })
  }
  const fascia = layers.connective.geometry
  const fasciaIndex = fascia.index!
  const fasciaUV = fascia.attributes.uv
  const exposed: number[] = []
  for (let i=0; i<fasciaIndex.count; i+=3) {
    if ([0,1,2].every(j => regions[Math.floor(fasciaUV.getX(fasciaIndex.getX(i+j))*512)] === 'thoracolumbar_fascia')) continue
    exposed.push(fasciaIndex.getX(i),fasciaIndex.getX(i+1),fasciaIndex.getX(i+2))
  }
  const exposedIndex = new T.BufferAttribute(new (fasciaIndex.array.constructor as new (values: number[]) => T.TypedArray)(exposed),1)
  let previousMode: Layer, previousExercise: Shown | null | undefined, previousSelected: string | null | undefined, previousHover: string | null | undefined, painted = false
  const isSculpt = (cell: number) => cell >= 420 && cell <= 433
  function paint(mode: Layer, exercise?: Shown | null, selected?: string | null, hover?: string | null) {
    if (painted && previousMode === mode && previousExercise === exercise && previousSelected === selected && previousHover === hover) return
    const bonesOnly = mode === 'skeletal'
    if (bonesOnly && !skeletalBones) throw Error('Await model.need(mode) before painting Skeletal')
    painted = true
    previousMode = mode; previousExercise = exercise; previousSelected = selected; previousHover = hover
    layers.bones.geometry = bonesOnly ? skeletalBones : muscularBones
    layers.bones.skeleton = bonesOnly ? skeletalSkeleton : muscularSkeleton
    muscular = mode === 'muscular'
    layers.sculpt.visible = muscular
    head.visible = !bonesOnly
    dressed = body === 'female' ? !bonesOnly : muscular && !!exercise?.upperBody
    shorts.visible = dressed && (body === 'female' || legsStill)
    if (body === 'female') layers.top.visible = dressed
    layers.shell.visible = layers.muscles.visible = layers.connective.visible = !bonesOnly
    const colors: Record<string, number[]> = {}
    const flesh = [226, 199, 171], bone = [230, 222, 207], green = [0, 96, 48]
    const heat = exercise?.heat
    if (heat) {
      // Even one set starts a quarter of the way to green, so it reads as darker as well as greener.
      for (const [id, value] of Object.entries(heat)) if (value > 0) colors[id] = (bonesOnly ? bone : flesh).map((tone, i) => T.MathUtils.lerp(tone, green[i], .25 + .75 * Math.min(1, value)))
    } else {
      for (const id of exercise?.primary ?? []) colors[id] = bonesOnly ? [252, 54, 30] : [191, 78, 62]
      for (const id of exercise?.secondary ?? []) colors[id] = bonesOnly ? [255, 151, 43] : [220, 147, 64]
    }
    if (selected) {
      for (const key of Object.keys(colors)) if (heat || key !== selected) delete colors[key]
      colors[selected] ??= [255, 61, 28]
    }
    if (hover) colors[hover] = [255, 113, 72]
    const nextIndex = muscular && colors.erector_spinae ? exposedIndex : fasciaIndex
    const visibilityChanged = fascia.index !== nextIndex
    fascia.setIndex(nextIndex)
    for (let cell = 0; cell < 512; cell++) {
      const muscle = (cell >= 128 && cell < 384) || isSculpt(cell)
      const ivory = muscle ? flesh : [242, 219, 190]
      const neutral = bonesOnly ? bone : [226, 204, 182]
      const color = colors[regions[cell]] ?? (muscular ? ivory : neutral)
      // The U coordinate encodes a structure and V encodes baked occlusion.
      const hidden = cell === 510 || muscular && colors.erector_spinae && regions[cell] === 'thoracolumbar_fascia'
      for (let row = 0; row < 8; row++) {
        const shade = 1 - (1 - row / 7) * .55
        const start = (row * 2048 + cell * 4) * 4
        for (let i = start; i < start + 16; i += 4) {
          pixels[i] = color[0] * shade
          pixels[i+1] = color[1] * shade
          pixels[i+2] = color[2] * shade
          pixels[i+3] = hidden ? 0 : 255
        }
      }
    }
    palette.needsUpdate = true
    return visibilityChanged
  }

  let gear: ReturnType<typeof createGear> | null, geared: Clip | null | undefined, fitData: Map<Clip, boolean>
  const cache = new Map<Clip, { gear: ReturnType<typeof createGear>, still: boolean }>()
  // Build the equipment once per clip. The fitted shorts only suit straight, still legs.
  function equip(clip?: Clip | null) {
    if (geared === clip) return
    gear?.group.removeFromParent()
    gear = null
    geared = clip
    if (!clip?.keys) { legsStill = true; return }
    let entry = cache.get(clip)
    if (entry) cache.delete(clip)
    else {
      gear = createGear(clip.props)
      const still = fitData?.get(clip) ?? clip.keys.every(([time]) => {
        solve(bones,clip,time)
        return ['l','r'].every(s => down.clone().applyQuaternion(bones['thigh_'+s].quaternion).angleTo(down) < .3)
      })
      entry = { gear, still }
    }
    cache.set(clip,entry)
    if (cache.size > 12) {
      const oldest = cache.keys().next().value!
      cache.get(oldest)!.gear.dispose()
      cache.delete(oldest)
    }
    gear = entry.gear
    legsStill = entry.still
    group.add(gear.group)
  }
  function pose(clip: Clip | null | undefined, progress: number) {
    if (body === 'female') clip = female.get(clip!) ?? clip
    equip(clip)
    if (gear) {
      shorts.visible = dressed && (body === 'female' || legsStill)
      gear.update(bones,solve(bones,clip!,progress))
      return
    }
    shorts.visible = dressed
    poseRig(bones, clip, progress, muscular)
    if (body === 'female') {
      bones.head.rotation.set(0,0,0)
      for (const [side,s] of [['l',1],['r',-1]] as const) {
        bones['thigh_'+side].rotation.z = .037*s
        bones['foot_'+side].rotation.z = -.037*s
        bones['upper_arm_'+side].rotation.z = .17*s
      }
    }
  }
  // Points covering the body and equipment through a whole repetition.
  function extent(clip: Clip) {
    const points: T.Vector3[] = [], box = new T.Box3()
    for (let t=0; t<=1; t+=1/12) {
      pose(clip,t)
      for (const bone of Object.values(bones)) {
        const at = bone.getWorldPosition(new T.Vector3())
        const r = bone.name === 'head' ? .17 : .06
        for (const x of [-r,r]) for (const y of [-r,r]) points.push(at.clone().add(new T.Vector3(x,y,0)),at.clone().add(new T.Vector3(0,y,x)))
      }
      for (const item of gear!.group.children.slice(0,-1)) {
        box.setFromObject(item)
        for (let i=0; i<8; i++) points.push(new T.Vector3(box[i&1?'max':'min'].x,box[i&2?'max':'min'].y,box[i&4?'max':'min'].z))
      }
    }
    return points
  }
  return { group, palette, paint, pose, extent, need, setFits(data: Map<Clip, boolean>) { fitData = data }, get legsStill() { return legsStill } }
}
