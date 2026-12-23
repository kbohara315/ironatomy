// Run node tools/female.ts from the repository root.
import { readFileSync, writeFileSync, renameSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
const load = (name: string) => loader.parseAsync(Uint8Array.from(readFileSync('public/models/'+name+'.glb')).buffer,'')
const { scene, parser } = await load('anatomy')
const layers = scene.getObjectsByProperty('isSkinnedMesh',true) as T.SkinnedMesh[]
const { skeleton } = layers[0]
scene.updateMatrixWorld(true)
const basis = layers[0].matrixWorld.clone()
const smooth = (a: number,b: number,v: number) => T.MathUtils.smoothstep(v,a,b), mix = T.MathUtils.lerp
const bell = (v: number,center: number,width: number) => Math.exp(-(((v-center)/width)**2))
const height = (y: number) => .945*y - .028*Math.max(0,y-810) - 4*smooth(0,76,-y)

// Source height, lateral scale and posterior displacement. Follow the
// measured outer thigh and pelvis through the gluteal fold to the ribs.
const profile = [
  [500,.856,0], [560,.873,-6], [600,.901,-11], [640,.929,-15],
  [680,.953,-28], [710,.978,-41], [720,.99,-43], [740,1.017,-40],
  [765,1.025,-33], [790,1.002,-27], [820,.96,-21], [850,.914,-14],
  [870,.908,-10], [890,.887,-9], [910,.845,-7], [930,.848,-3], [950,.875,-1],
  [980,.86,0], [1040,.835,0], [1100,.834,0],
]
// three types only typed arrays, but plain arrays interpolate the same.
const pelvis = new T.CubicInterpolant(profile.map(p => p[0]) as ArrayLike<number> as Float32Array,profile.flatMap(p => p.slice(1)) as ArrayLike<number> as Float32Array,2)

// Work in millimetres from the source ankle plane. Use the same continuous
// deformation for every tissue layer, garment and joint on both sides.
function shape({x,y,z}: T.Vector3Like) {
  const side = Math.sign(x)
  x = Math.abs(x)
  const gap = smooth(870,980,y)
  const arm = smooth(180-29*gap,207-38*gap,x) * smooth(570,635,y) * (1-smooth(1110,1320,y))
  const hip = bell(y,740,165)
  const leg = 1-smooth(434,604,y)
  const foot = 1-smooth(30,300,y)
  const neck = smooth(1330,1410,y)
  const waist = bell(y,976,105)
  const chest = smooth(1100,1230,y)
  const [scale,back] = pelvis.evaluate(y)
  const width = scale - .047*chest - .04*chest*smooth(135,260,x)
  let u = x * mix(width,.758,neck)
  let v = 95 + (z-95)*(.73 + .037*waist + .19*hip + .058*neck)
  // Lower, softly rounded pectoral contour with a shallow central valley.
  const front = smooth(115,235,z)
  v += front * (49*bell(y,1193,63)*bell(x,86,78) - 24*bell(y,1303,67))
  v += back*(1-smooth(18,105,z))*(.89 + .11*bell(x,72,54))
  v -= 10*hip*smooth(105,190,z)
  const spread = smooth(0,38,x)
  const radius = .90 - .029*foot - .049*bell(y,405,85)
  const axis = 70 + 6*smooth(0,440,y) + 13*smooth(430,790,y)
  u = mix(u,(x-78*spread)*radius + spread*(axis-7*bell(y,380,160)),leg)
  v = mix(v,78+(z-78)*radius,leg)
  const hand = 1-smooth(758,1090,y)
  const bulk = .635 + .20*hand
  u = mix(u,(x-220)*bulk + 172 + 29*hand,arm)
  v = mix(v,86+(z-86)*bulk,arm)
  return new T.Vector3(side*u,height(y) - 9*chest*smooth(65,190,x),v)
}

function tailor(geometry: T.BufferGeometry,matrix: T.Matrix4,cloth=false) {
  const { position, normal } = geometry.attributes
  const points = [], normals = []
  const dx = new T.Vector3(.1,0,0), dy = new T.Vector3(0,.1,0), dz = new T.Vector3(0,0,.1)
  for (let i=0; i<position.count; i++) {
    const p = new T.Vector3().fromBufferAttribute(position,i).applyMatrix4(matrix).multiplyScalar(1000)
    const q = shape(p)
    // Transform the original smoothed normals by the local inverse transpose.
    const gradient = new T.Matrix4().makeBasis(...[dx,dy,dz].map(d => shape(p.clone().add(d)).sub(q)) as [T.Vector3,T.Vector3,T.Vector3])
    const n = new T.Vector3().fromBufferAttribute(normal,i).applyNormalMatrix(new T.Matrix3().getNormalMatrix(gradient))
    if (cloth) {
      // Leave room for hip flexion, tapering the allowance at both seams.
      const hem = 1-smooth(628,706,p.y)
      const band = smooth(842,897,p.y)
      const seat = smooth(635,742,p.y)*(1-smooth(833,907,p.y))
      const fold = smooth(98,130,p.z)*smooth(118,155,Math.abs(p.x))
      q.addScaledVector(n,2 + seat*(2 + 7*fold))
      q.z += (1-smooth(8,70,p.z))*(5*hem + 6*band) - smooth(110,180,p.z)*(2*hem + 2*band)
      q.x -= Math.sign(p.x)*smooth(110,165,Math.abs(p.x))*(5*hem + 4*band)
    }
    points.push(...q.multiplyScalar(.001).toArray())
    normals.push(...n.toArray())
  }
  geometry.setAttribute('position',new T.Float32BufferAttribute(points,3))
  geometry.setAttribute('normal',new T.Float32BufferAttribute(normals,3))
}

const rest = new Map<T.Object3D,T.Vector3>(skeleton.bones.map(b => [b,shape(b.getWorldPosition(new T.Vector3()).multiplyScalar(1000)).multiplyScalar(.001)] as const))
rest.get(skeleton.bones[0])!.setScalar(0)
for (const [bone,p] of rest) {
  bone.position.copy(p)
  if ((bone.parent as T.Bone).isBone) bone.position.sub(rest.get(bone.parent!)!)
}
const result = new T.Scene()
result.name = scene.name
result.add(skeleton.bones[0])
result.updateMatrixWorld(true)
skeleton.calculateInverses()
for (const layer of layers) {
  tailor(layer.geometry,basis)
  result.add(layer)
  layer.bind(skeleton,new T.Matrix4())
}
const shorts = (await load('shorts')).scene.getObjectByProperty('isMesh',true) as T.Mesh
shorts.updateMatrixWorld(true)
tailor(shorts.geometry,basis.clone().multiply(shorts.matrixWorld),true)
function dress(geometry: T.BufferGeometry,name: string) {
  // Relax the fabric between the measured sections and soften the seams.
  const points = geometry.attributes.position
  const adjacent = Array.from({ length:points.count },() => new Set<number>())
  const index = geometry.index!.array
  for (let i=0; i<index.length; i++) {
    const a = index[i], b = index[i%3===2 ? i-2 : i+1]
    adjacent[a].add(b)
    adjacent[b].add(a)
  }
  for (let pass=0; pass<(name==='top' ? 9 : 2); pass++) {
    const old = points.clone()
    adjacent.forEach((neighbors,i) => {
      const mean = new T.Vector3()
      for (const j of neighbors) mean.add(new T.Vector3().fromBufferAttribute(old,j))
      const p = new T.Vector3().fromBufferAttribute(old,i)
      p.lerp(mean.divideScalar(neighbors.size),.42)
      points.setXYZ(i,p.x,p.y,p.z)
    })
  }
  geometry.computeVertexNormals()
  const material = new T.MeshStandardMaterial({ vertexColors:true, roughness:.94, side:T.DoubleSide })
  material.name = name
  const mesh = new T.SkinnedMesh(geometry,material)
  mesh.bind(skeleton,new T.Matrix4())
  result.add(mesh)
}
dress(shorts.geometry,'shorts')
// Half-sections of the sports top, from the front hem over the shoulder
// to the back hem. Each row gives height, followed by (width, depth) pairs.
const sections = [
  [1022, 0,201, 47,201, 94,178, 126,143, 134,96],
  [1046, 0,213, 48,214, 95,195, 129,152, 140,96],
  [1065, 0,226, 50,228, 100,208, 132,152, 142,96],
  [1090, 0,246, 59,254, 101,232, 134,166, 147,96],
  [1116, 0,254, 61,265, 106,237, 131,190, 149,125],
  [1145, 0,246, 63,256, 106,231, 130,192, 145,155],
  [1169, 0,220, 61,230, 100,212, 119,192, 134,167],
  [1182, 0,208, 48,218, 88,208, 110,189, 127,166],
  [1190, 30,206, 57,211, 84,201, 103,186, 119,163],
  [1207, 52,191, 68,191, 83,187, 97,179, 112,164],
  [1227, 64,176, 74,175, 84,171, 94,165, 104,155],
  [1246, 68,156, 77,154, 86,149, 95,145, 104,139],
  [1258, 68,119, 77,119, 86,119, 95,119, 104,119],
  [1263, 68,89, 77,89, 86,89, 95,89, 104,89],
  [1272, 67,58, 76,58, 85,58, 94,58, 103,58],
  [1261, 62,30, 71,31, 80,32, 89,33, 98,34],
  [1233, 50,9, 60,10, 70,11, 80,13, 90,15],
  [1215, 22,-3, 35,-3, 48,-2, 62,2, 76,6],
  [1204, 0,-6, 18,-6, 37,-5, 55,-3, 74,3],
  [1181, 0,-7, 18,-7, 35,-7, 52,-7, 71,-3],
  [1148, 0,-9, 23,-9, 48,-10, 69,-10, 91,-3],
  [1116, 0,-6, 40,-9, 79,-10, 114,9, 139,41],
  [1090, 0,-5, 54,-4, 103,7, 134,46, 147,96],
  [1065, 0,-5, 52,-4, 100,12, 132,49, 142,96],
  [1046, 0,1, 50,-4, 98,14, 130,49, 140,96],
  [1022, 0,5, 49,-1, 96,14, 126,49, 134,96],
]
const rows = sections.map(([y,...xz]) => new T.CatmullRomCurve3(
  [0,2,4,6,8].map(i => new T.Vector3(xz[i],y + smooth(1210,1250,y)*(88-xz[i])*(xz[i+1]>90 ? -.12 : .45),xz[i+1]))))
const positions = [], colors = [], joints = [], weights = [], indices = []
const columns = 32, steps = 6, end = (rows.length-1)*steps
const center: number[] = []
for (const side of [1,-1]) {
  const grid: number[][] = []
  for (let i=0; i<=columns; i++) {
    grid[i] = []
    const curve = new T.CatmullRomCurve3(rows.map(row => row.getPoint(i/columns)),false,'catmullrom')
    for (let j=0; j<=end; j++) {
      const {x,y,z} = curve.getPoint(j/end)
      const seam = i===0 && (j<=7*steps || j>=18*steps)
      const hem = Math.min(j,end-j)
      let id = positions.length/3
      if (seam && side<0) id = center[j]
      else if (i===columns && j>=end-3*steps) id = grid[i][hem]
      grid[i][j] = id
      if (i && j) {
        const a = grid[i-1][j-1], b = grid[i-1][j], c = grid[i][j-1]
        if (side>0) indices.push(a,c,id, a,id,b)
        else indices.push(a,id,c, a,b,id)
      }
      if (id!==positions.length/3) continue
      if (seam) center[j] = id
      positions.push(seam ? 0 : side*x/1000,y/1000,z/1000)
      const trim = hem<=steps || (i===columns && hem>3*steps) || (i===0 && !seam)
      const shade = trim ? .04 : .072
      colors.push(shade,shade*.99,shade*1.1)
      // The back rides on the scapula. Across the chest the strap follows the spine.
      const back = 1-smooth(30,87,z)
      const shoulder = smooth(0,80,x)*smooth(1020,1155,y)*back
      const waist = (1-shoulder)*(1-smooth(980,1210,y))
      const clavicle = (1-shoulder)*smooth(1195,1255,y)*smooth(45,130,x)*(1-smooth(85,145,z))
      joints.push(6,5,side>0 ? 11 : 10,side>0 ? 13 : 12)
      weights.push(1-waist-shoulder-clavicle,waist,clavicle,shoulder)
    }
  }
}
const top = new T.BufferGeometry()
top.setAttribute('position',new T.Float32BufferAttribute(positions,3))
top.setAttribute('color',new T.Float32BufferAttribute(colors,3))
top.setAttribute('skinIndex',new T.Uint16BufferAttribute(joints,4))
top.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4))
top.setIndex(indices)
dress(top,'top')

const skeletal = (await load('skeletal')).scene.getObjectByProperty('isSkinnedMesh',true) as T.SkinnedMesh
tailor(skeletal.geometry,basis)

// Bring the rig to the clip scale while preserving the approved proportions.
for (const bone of skeleton.bones) bone.position.multiplyScalar(1/.945)
for (const mesh of (result.children as T.SkinnedMesh[]).filter(o => o.isSkinnedMesh)) mesh.geometry.scale(1/.945,1/.945,1/.945)
skeletal.geometry.scale(1/.945,1/.945,1/.945)
result.updateMatrixWorld(true)
const before = skeleton.bones.map(b => b.getWorldPosition(new T.Vector3()))
for (const bone of skeleton.bones) {
  if (/^(forearm|radius|hand|upper_arm_ease|forearm_ease|radius_ease).*_[lr]$/.test(bone.name)) bone.position.multiplyScalar(1.08)
  if (/^scapula_[lr]$/.test(bone.name)) bone.position.x += bone.name.endsWith('_l') ? .02 : -.02
}
result.updateMatrixWorld(true)
const shifts = skeleton.bones.map((b,i) => b.getWorldPosition(new T.Vector3()).sub(before[i]))
// Soft tissue follows the arm bones as they move apart, but rigid bones would leave gaps at the elbow and wrist,
// so the arm bones (and fingers, about their hand) grow by the same 1.08 about their own joint.
const armJoint = /^(upper_arm|forearm|radius|hand)_[lr]$/
const anchor = (bone: T.Object3D) => { while ((bone as T.Bone).isBone && !armJoint.test(bone.name)) bone = bone.parent!; return (bone as T.Bone).isBone ? skeleton.bones.indexOf(bone as T.Bone) : -1 }
const anchors = skeleton.bones.map(anchor)
for (const mesh of [...(result.children as T.SkinnedMesh[]).filter(o => o.isSkinnedMesh),skeletal]) {
  const { position, skinIndex, skinWeight } = mesh.geometry.attributes
  const rigid = mesh === skeletal || (mesh.material as T.Material).name === 'bones'
  for (let i=0; i<position.count; i++) {
    const p = new T.Vector3().fromBufferAttribute(position,i), q = p.clone()
    for (let j=0; j<4; j++) {
      const bone = skinIndex.getComponent(i,j), weight = skinWeight.getComponent(i,j), arm = anchors[bone]
      q.addScaledVector(shifts[rigid && arm >= 0 ? arm : bone],weight)
      if (rigid && arm >= 0) q.addScaledVector(p.clone().sub(before[arm]),.08*weight)
    }
    position.setXYZ(i,q.x,q.y,q.z)
  }
}
skeleton.calculateInverses()
for (const mesh of (result.children as T.SkinnedMesh[]).filter(o => o.isSkinnedMesh)) mesh.bind(skeleton,new T.Matrix4())

// GLTFExporter reads the binary Blob through the browser FileReader API.
globalThis.FileReader = class {
  async readAsArrayBuffer(this: { result?: ArrayBuffer; onloadend(): void },blob: Blob) {
    this.result = await blob.arrayBuffer()
    this.onloadend()
  }
} as unknown as typeof FileReader // Node has no FileReader, and this is only the part the exporter calls
const exporter = new GLTFExporter().register(writer => ({
  afterParse() { (writer as typeof writer & { json: { asset: { extras: unknown } } }).json.asset.extras = parser.json.asset.extras }
}))
writeFileSync('public/models/female.glb',new Uint8Array(await exporter.parseAsync(result,{ binary:true }) as ArrayBuffer))

const bones = new T.Scene()
bones.add(skeleton.bones[0])
skeletal.bind(skeleton,new T.Matrix4())
bones.add(skeletal)
writeFileSync('public/models/female-skeletal.glb',new Uint8Array(await exporter.parseAsync(bones,{ binary:true }) as ArrayBuffer))

// Preserve the palette coordinates as floats while compressing and quantizing geometry.
for (const name of ['female','female-skeletal']) {
  const file = 'public/models/'+name+'.glb', packed = file+'.tmp.glb'
  execFileSync('node_modules/.bin/gltfpack',['-i',file,'-o',packed,'-c','-kn','-km','-ke','-kv','-vtf'])
  renameSync(packed,file)
}
