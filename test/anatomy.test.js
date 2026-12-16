import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { muscles, regions, names, surfaceRegion } from '../src/catalog.js'
import { exercises, demos, groups, matchesExercise } from '../src/exercises.js'
import { createHead } from '../src/model.js'
import { poseRig } from '../src/motion.js'

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
for (const model of ['anatomy','simple']) {
  test(model + ' includes every exercise target and supports the full motion set', async () => {
    const bytes = readFileSync('public/models/'+model+'.glb')
    const { scene } = await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'')
    const rig = {}
    const parts = new Set()
    if (model === 'anatomy') {
      const sculpt = scene.getObjectsByProperty('isSkinnedMesh',true).find(o => o.material.name === 'sculpt')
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
      if (o.isBone) rig[o.name] = o
      if (!o.isSkinnedMesh) return
      const uv = o.geometry.attributes.uv
      for (let i=0; i<uv.count; i++) parts.add(regions[Math.floor(uv.getX(i)*512)])
    })
    assert.ok(!parts.has(undefined), 'Every rendered region has a name')
    for (const [id, exercise] of Object.entries(exercises)) {
      for (const target of [...exercise.primary, ...exercise.secondary]) {
        assert.ok(parts.has(target) && names[target], target)
      }
      if (!demos.includes(id)) continue
      const clip = id === 'curl' ? id : JSON.parse(readFileSync('public/models/'+id+'.json'))
      const joint = id === 'curl' ? rig.hand_l : rig.head
      const height = progress => {
        poseRig(rig,clip,progress,model === 'anatomy')
        return joint.getWorldPosition(new Vector3()).y
      }
      const start = height(0)
      assert.ok(Number.isFinite(height(.253)))
      assert.ok((height(.5)-start)*(id==='curl'?1:-1) > .15, id+' has a visible range of motion')
      assert.ok(Math.abs(height(1)-start)<.001, id+' loops cleanly')
    }
  })
}

test('both garment fits are available', async () => {
  const bytes = readFileSync('public/models/shorts.glb')
  const { scene } = await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'')
  for (const fit of ['standing','plank']) assert.ok(scene.getObjectByName(fit).getObjectByProperty('isMesh',true).geometry.attributes.color)
})

test('the oval is taller than it is wide and picks as Head across its surface', () => {
  const { geometry } = createHead(null)
  geometry.computeBoundingBox()
  const size = geometry.boundingBox.getSize(new Vector3())
  assert.ok(size.y > size.z && size.y > size.x)
  const { uv } = geometry.attributes
  for (let i=0; i<uv.count; i++) assert.equal(regions[Math.floor(uv.getX(i)*512)],'head')
})

test('library entries have equipment, instructions, distinct targets and local artwork', () => {
  const entries = Object.values(exercises)
  assert.equal(new Set(entries.map(e=>e.name)).size,entries.length)
  for (const id of demos) {
    assert.ok(exercises[id])
    assert.ok(readFileSync('public/thumbs/'+id+'.png').length)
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
  for (const id of targets) assert.ok(readFileSync('public/thumbs/'+id+'.png').length)
})

test('every exercise sits in exactly one movement group of its body area', () => {
  const listed = Object.entries(groups).flatMap(([area,families]) => Object.values(families).flat().map(id => {
    assert.equal(exercises[id]?.area,area,id)
    return id
  }))
  assert.deepEqual(listed.sort(),Object.keys(exercises).sort())
})

test('search combines name, impact zone and any required equipment', () => {
  const press = exercises.bench_press
  assert.ok(matchesExercise(press,'bench press','Chest','Rack'))
  assert.ok(matchesExercise(press,'BARBELL chest','triceps','Bench'))
  assert.ok(!matchesExercise(press,'','quads','Bench'))
  assert.ok(!matchesExercise(press,'','Chest','Dumbbells'))
  assert.ok(matchesExercise(exercises.pull_up,'pullups lats','',''))
  assert.ok(matchesExercise(exercises.dumbbell_rdl,'rdl','hamstrings','Dumbbells'))
  assert.ok(!matchesExercise(exercises.squat,'press','',''))
})

test('the simplified lower back maps to the spinal extensors', () => {
  const cell = Object.keys(regions).find(id=>regions[id] === 'thoracolumbar_fascia')
  assert.equal(surfaceRegion(cell,'simplified'),'erector_spinae')
  assert.equal(surfaceRegion(cell,'muscular'),'thoracolumbar_fascia')
})
