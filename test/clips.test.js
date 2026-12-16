import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Quaternion, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { clips } from '../src/clips/index.js'
import { exercises } from '../src/exercises.js'
import { createGear } from '../src/props.js'
import { solve } from '../src/solver.js'

const bytes = readFileSync('public/models/simple.glb')
const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  .parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'')
const rig = {}
let body
scene.traverse(o => {
  if (o.isBone) rig[o.name] = o
  if (o.isSkinnedMesh) body = o
})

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
        body.skeleton.update()
        body.computeBoundingBox()
        assert.ok(body.boundingBox.min.y > -.035,`${id} sinks ${body.boundingBox.min.y.toFixed(3)} at ${(i/frames).toFixed(2)}`)
      }
    }
    assert.ok(travel > .03,id+' moves')
  })
}
