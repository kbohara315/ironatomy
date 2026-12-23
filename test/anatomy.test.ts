import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Box3, DefaultLoadingManager, Vector3 } from 'three'
import type { Bone, BufferGeometry, Material, SkinnedMesh } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { muscles, regions, names } from '../src/catalog.ts'
import { exercises, groups, searchScore } from '../src/exercises.ts'
import { createHead, loadModel } from '../src/model.ts'
import { solve } from '../src/solver.ts'
import { clips } from '../src/clips/index.ts'
import type { Rig } from '../src/types.ts'

type Skinned = SkinnedMesh<BufferGeometry, Material>

const demos = ['push_up','squat','curl']
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
for (const model of ['anatomy']) {
  test(model + ' includes every exercise target and supports the full motion set', async () => {
    const bytes = readFileSync('public/models/'+model+'.glb')
    const { scene } = await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'')
    const rig: Rig = {}
    const parts = new Set()
    if (model === 'anatomy') {
      const sculpt = (scene.getObjectsByProperty('isSkinnedMesh',true) as Skinned[]).find(o => o.material.name === 'sculpt')!
      const { uv, uv1 } = sculpt.geometry.attributes
      assert.equal(uv1.count,uv.count)
      const groups = new Set()
      for (let i=0; i<uv.count; i++) {
        groups.add(regions[Math.floor(uv.getX(i)*512)])
        assert.ok(Number.isFinite(uv1.getX(i)) && Number.isFinite(uv1.getY(i)))
      }
      const targets = demos.flatMap(id => [...exercises[id].primary,...exercises[id].secondary])
      for (const id of [...targets,'rectus_abdominis','external_oblique','sternocleidomastoid','infrahyoid_muscles']) {
        assert.ok(groups.has(id),id+' has a fiber map')
      }
    }
    scene.traverse(o => {
      if ((o as Bone).isBone) rig[o.name] = o as Bone
      if (!(o as Skinned).isSkinnedMesh) return
      const uv = (o as Skinned).geometry.attributes.uv
      for (let i=0; i<uv.count; i++) parts.add(regions[Math.floor(uv.getX(i)*512)])
    })
    assert.ok(!parts.has(undefined), 'Every rendered region has a name')
    for (const [id, exercise] of Object.entries(exercises)) {
      for (const target of [...exercise.primary, ...exercise.secondary]) {
        assert.ok(parts.has(target) && names[target], target)
      }
      if (!demos.includes(id)) continue
      const clip = clips[id]
      const joint = id === 'curl' ? rig.hand_l : rig.head
      const height = (progress: number) => {
        solve(rig,clip,progress)
        return joint.getWorldPosition(new Vector3()).y
      }
      const start = height(0)
      assert.ok(Number.isFinite(height(.253)))
      assert.ok((height(.5)-start)*(id==='curl'?1:-1) > .15, id+' has a visible range of motion')
      assert.ok(Math.abs(height(1)-start)<.001, id+' loops cleanly')
    }
  })
}

test('female anatomy preserves the rig hierarchy, layers, palette, occlusion and fibre coordinates', async () => {
  const read = async (name: string) => {
    const bytes = readFileSync('public/models/'+name+'.glb')
    const { scene } = await loader.parseAsync(Uint8Array.from(bytes).buffer,'')
    return scene.getObjectsByProperty('isSkinnedMesh',true) as Skinned[]
  }
  const [male,female] = await Promise.all(['anatomy','female'].map(read))
  const hierarchy = (mesh: Skinned) => mesh.skeleton.bones.map(b => [b.name,b.parent!.name])
  for (const mesh of female) {
    const { skeleton } = mesh
    skeleton.bones.forEach((bone,i) => {
      const bind = bone.matrixWorld.clone().multiply(skeleton.boneInverses[i])
      assert.ok(bind.elements.every((v,j) => Math.abs(v-mesh.matrixWorld.elements[j]) < 1e-6),bone.name)
    })
  }
  for (const layer of male) {
    const other = female.find(mesh => mesh.material.name === layer.material.name)!
    assert.ok(other,layer.material.name)
    assert.deepEqual(hierarchy(other),hierarchy(layer))
    const coordinates = (geometry: BufferGeometry) => {
      const { uv, uv1 } = geometry.attributes
      return [...new Set(Array.from({ length:uv.count },(_,i) =>
        [uv.getX(i),uv.getY(i),...(uv1 ? [uv1.getX(i),uv1.getY(i)] : [])].join(',')))].sort()
    }
    assert.deepEqual(coordinates(other.geometry),coordinates(layer.geometry))
  }
})

test('female model loads with clothing and poses shared clips', async () => {
  const bytes = readFileSync('public/models/female.glb')
  const { scene } = await loader.parseAsync(Uint8Array.from(bytes).buffer,'')
  const clothing = (scene.getObjectsByProperty('isSkinnedMesh',true) as Skinned[]).filter(o => ['top','shorts'].includes(o.material.name))
  assert.equal(clothing.length,2)
  const model = await loadModel([scene],'female')
  model.paint('muscular',{})
  model.pose(clips.squat,.5)
  assert.ok(clothing.every(mesh => mesh.visible && mesh.material.transparent))
  // Taps pass through the clothes because their palette cell is clear.
  const cell = Math.floor(clothing[0].geometry.attributes.uv.getX(0)*512)
  assert.equal(model.palette.image.data![cell*16+3],0)
  assert.ok(model.extent(clips.squat).every(p => Number.isFinite(p.x+p.y+p.z)))
})

test('the shorts bend with both thighs', async () => {
  const bytes = readFileSync('public/models/shorts.glb')
  const { scene } = await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'')
  const { position, color, skinIndex, skinWeight } = (scene.getObjectByProperty('isMesh',true) as Skinned).geometry.attributes
  assert.ok(position.count && color)
  const joints = new Set()
  for (let i=0; i<position.count; i++) {
    let sum = 0
    for (let j=0; j<4; j++) {
      sum += skinWeight.getComponent(i,j)
      if (skinWeight.getComponent(i,j) > .5) joints.add(skinIndex.getComponent(i,j))
    }
    assert.ok(Math.abs(sum-1) < 1e-4,'weights of vertex '+i)
  }
  const body = readFileSync('public/models/anatomy.glb')
  const anatomy = await loader.parseAsync(body.buffer.slice(body.byteOffset,body.byteOffset+body.length),'')
  const names = (anatomy.scene.getObjectByProperty('isSkinnedMesh',true) as Skinned).skeleton.bones.map(bone => bone.name)
  for (const name of ['pelvis','thigh_l','thigh_r']) assert.ok(joints.has(names.indexOf(name)),name)
})

test('the oval is taller than it is wide and picks as Head across its surface', () => {
  const { geometry } = createHead(null)
  geometry.computeBoundingBox()
  const size = geometry.boundingBox!.getSize(new Vector3())
  assert.ok(size.y > size.z && size.y > size.x)
  const { uv } = geometry.attributes
  for (let i=0; i<uv.count; i++) assert.equal(regions[Math.floor(uv.getX(i)*512)],'head')
})

test('library entries have equipment, instructions, distinct targets and local artwork', () => {
  const entries = Object.values(exercises)
  assert.equal(new Set(entries.map(e=>e.name)).size,entries.length)
  for (const id of demos) {
    assert.ok(exercises[id])
    assert.ok(readFileSync('public/thumbs/'+id+'.webp').length)
  }
  const targets = new Set()
  for (const {name,area,equipment,primary,secondary,steps} of entries) {
    assert.ok(name && area && equipment.length && equipment.every(Boolean), name)
    assert.ok(steps.length >= 2 && steps.every(Boolean), name)
    assert.ok(primary.length, name)
    const ids = [...primary, ...secondary]
    assert.equal(new Set(ids).size,ids.length,name)
    for (const id of ids) targets.add(id)
  }
  assert.deepEqual(targets,new Set(Object.keys(muscles)))
})

test('every exercise sits in exactly one movement group of its body area', () => {
  const listed = Object.entries(groups).flatMap(([area,families]) => Object.values(families).flat().map(id => {
    assert.equal(exercises[id]?.area,area,id)
    return id
  }))
  assert.deepEqual(listed.sort(),Object.keys(exercises).sort())
})

test('search covers name, muscles, equipment and common short names', () => {
  assert.ok(searchScore(exercises.bench_press,'BARBELL chest triceps rack'))
  assert.ok(searchScore(exercises.pull_up,'pullups lats'))
  assert.ok(searchScore(exercises.dumbbell_rdl,'rdl'))
  assert.ok(!searchScore(exercises.squat,'press'))
})

// The skeletal geometry arrives in a second file but is skinned to the body's bones, so both must agree in the rest pose.
for (const body of ['male','female'] as const) {
  test(body + ' skeletal bones sit on the same joints as the bones inside the muscles', async () => {
    const files = { male:['anatomy','skeletal'], female:['female','female-skeletal'] }[body]
    const read = (name: string) => { const bytes = readFileSync('public/models/'+name+'.glb'); return loader.parseAsync(Uint8Array.from(bytes).buffer,'') }
    const { scene } = await read(files[0])
    const inside = (scene.getObjectsByProperty('isSkinnedMesh',true) as Skinned[]).find(o => o.material.name === 'bones')!
    const { geometry:muscular } = inside
    const boxes = (mesh: Skinned) => {
      scene.updateMatrixWorld(true)
      const found = new Map<string, Box3>(), at = new Vector3(), { position, skinIndex, skinWeight } = mesh.geometry.attributes
      for (let i=0; i<position.count; i++) {
        let best = 0
        for (let j=1; j<4; j++) if (skinWeight.getComponent(i,j) > skinWeight.getComponent(i,best)) best = j
        const name = mesh.skeleton.bones[skinIndex.getComponent(i,best)].name
        if (!found.has(name)) found.set(name,new Box3())
        found.get(name)!.expandByPoint(mesh.getVertexPosition(i,at).applyMatrix4(mesh.matrixWorld))
      }
      return found
    }
    const expected = boxes(inside)
    const model = await loadModel(body === 'male' ? [scene,(await read('shorts')).scene] : [scene],body)
    const { fetch } = globalThis
    globalThis.ProgressEvent ??= Event as unknown as typeof ProgressEvent // Node has no ProgressEvent, and Event stands in
    DefaultLoadingManager.setURLModifier(url => 'http://test/'+url)
    globalThis.fetch = async request => new Response(readFileSync('public/'+new URL((request as Request).url).pathname))
    try { await model.need('skeletal') } finally { globalThis.fetch = fetch; DefaultLoadingManager.setURLModifier() }
    model.paint('skeletal',{})
    assert.notEqual(inside.geometry,muscular)
    const actual = boxes(inside)
    for (const name of ['upper_arm_l','forearm_l','hand_l','thigh_l','shin_l','foot_l','scapula_l','pelvis']) {
      for (const corner of ['min','max'] as const) for (const axis of ['x','y','z'] as const) {
        assert.ok(Math.abs(actual.get(name)![corner][axis]-expected.get(name)![corner][axis]) < .005,name+' '+corner+' '+axis)
      }
    }
    // Rigid bones must still meet at the elbow and wrist.
    const apart = (a: Box3,b: Box3) => Math.hypot(...(['x','y','z'] as const).map(k => Math.max(0,a.min[k]-b.max[k],b.min[k]-a.max[k])))
    for (const [a,b] of [['upper_arm_l','forearm_l'],['forearm_l','hand_l']]) assert.ok(apart(actual.get(a)!,actual.get(b)!) < .01,a+' meets '+b)
  })
}
