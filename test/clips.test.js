import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Matrix4, Quaternion, Vector3, Vector4 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { clips } from '../src/clips/index.js'
import { exercises } from '../src/exercises.js'
import { createGear } from '../src/props.js'
import { solve } from '../src/solver.js'

const bytes = readFileSync('public/models/anatomy.glb')
const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  .parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'')
const rig = {}
const bodies = []
scene.traverse(o => {
  if (o.isBone) rig[o.name] = o
  if (o.isSkinnedMesh) bodies.push(o)
})

// A bone matrix is constant within a pose; Three otherwise multiplies it per vertex.
for (const body of bodies) {
  const original = body.applyBoneTransform.bind(body)
  const matrices = body.skeleton.bones.map(() => new Matrix4())
  const index = new Vector4(), weight = new Vector4(), base = new Vector4(), part = new Vector4()
  body.prepareBounds = () => {
    body.skeleton.bones.forEach((bone,i) => matrices[i].multiplyMatrices(bone.matrixWorld,body.skeleton.boneInverses[i]))
  }
  body.applyBoneTransform = (i,target) => {
    index.fromBufferAttribute(body.geometry.attributes.skinIndex,i)
    weight.fromBufferAttribute(body.geometry.attributes.skinWeight,i)
    base.set(target.x,target.y,target.z,1).applyMatrix4(body.bindMatrix)
    target.set(0,0,0)
    for (let j=0; j<4; j++) if (weight.getComponent(j)) {
      target.addScaledVector(part.copy(base).applyMatrix4(matrices[index.getComponent(j)]),weight.getComponent(j))
    }
    return target.applyMatrix4(body.bindMatrixInverse)
  }
  body.prepareBounds()
  const position = body.geometry.attributes.position
  for (const i of [0,Math.floor(position.count/2),position.count-1]) {
    const p = new Vector3().fromBufferAttribute(position,i)
    assert.ok(original(i,p.clone()).distanceTo(body.applyBoneTransform(i,p.clone())) < 1e-10)
  }
}

test('every exercise has an animation', () => {
  // These two are fetched from public/models instead.
  const ids = [...Object.keys(clips),'push_up','squat']
  assert.deepEqual(ids.sort(),Object.keys(exercises).sort())
})

for (const [id,clip] of Object.entries(clips)) if (clip.keys) {
  test(id+' moves smoothly within reach, above the floor, and loops', () => {
    const gear = createGear(clip.props)
    const joints = () => Object.values(rig).map(bone => bone.getWorldPosition(new Vector3()))
    const frames = Math.round(clip.duration*60)
    assert.ok(frames >= 60 && frames < 600 && Number.isFinite(clip.view))
    assert.equal(clip.keys[0][0],0)
    assert.equal(clip.keys.at(-1)[0],1)
    let start, travel = 0, before
    for (let i=0; i<=frames; i++) {
      const issues = []
      gear.update(rig,solve(rig,clip,i/frames,issues))
      assert.deepEqual(issues,[],`${id} at ${(i/frames).toFixed(2)}`)
      const now = joints()
      assert.ok(now.every(p => Number.isFinite(p.x+p.y+p.z)),id)
      gear.group.traverse(o => assert.ok(o.matrix.elements.every(Number.isFinite),id+' equipment'))
      const turns = ['upper_arm_l','upper_arm_r','forearm_l','forearm_r','thigh_l','thigh_r','shin_l','shin_r','spine_05','head']
        .map(name => rig[name].getWorldQuaternion(new Quaternion()))
      before?.forEach((q,j) => assert.ok(q.angleTo(turns[j]) < .5,`${id} snaps at ${(i/frames).toFixed(2)}`))
      before = turns
      start ??= now
      travel = Math.max(travel,...now.map((p,j) => p.distanceTo(start[j])))
      if (i === frames) assert.ok(now.every((p,j) => p.distanceTo(start[j]) < .002),id+' loops')
      if (i % 30 === 0) {
        scene.updateMatrixWorld(true)
        for (const body of bodies) {
          body.skeleton.update()
          body.prepareBounds()
          body.computeBoundingBox()
          assert.ok(body.boundingBox.min.y > -.035,`${id} sinks ${body.boundingBox.min.y.toFixed(3)} at ${(i/frames).toFixed(2)}`)
        }
      }
    }
    assert.ok(travel > .03,id+' moves')
  })
}

const elbow = side => {
  const [a,b,c] = ['upper_arm_','forearm_','hand_'].map(name => rig[name+side].getWorldPosition(new Vector3()))
  return b.clone().sub(a).angleTo(c.sub(b))*180/Math.PI
}
const elbows = id => Array.from({ length:41 },(_,i) => { solve(rig,clips[id],i/40); return elbow('l') })
test('presses finish with straight arms and deadlifts keep them straight', () => {
  for (const id of ['bench_press','incline_press','chest_press','close_press','band_press','overhead_press','shoulder_press',
    'machine_shoulder','seated_press','arnold_press','push_press','kettlebell_press','thruster','extension','chin_up','pull_up']) {
    assert.ok(Math.min(...elbows(id)) < 35,id+' never straightens the arms')
  }
  for (const id of ['deadlift','sumo_deadlift','kettlebell_deadlift','romanian','dumbbell_rdl','trap_bar_deadlift']) {
    assert.ok(Math.max(...elbows(id)) < 35,id+' bends the arms')
  }
})
test('rigid bars and machine arms keep their length', () => {
  for (const [id,clip] of Object.entries(clips)) if (clip.keys) {
    const gear = createGear(clip.props), lengths = {}
    for (let i=0; i<=40; i++) {
      gear.update(rig,solve(rig,clip,i/40))
      clip.props?.forEach((prop,n) => prop.kind === 'line' && ['steel','frame'].includes(prop.material)
        && gear.group.children[n].children.forEach((part,k) => (lengths[n+'.'+k] ??= []).push(part.scale.y)))
    }
    for (const all of Object.values(lengths)) assert.ok(Math.max(...all)-Math.min(...all) < .04,id+' stretches its equipment')
  }
})
