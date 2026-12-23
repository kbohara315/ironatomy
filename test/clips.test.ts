import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Quaternion, Vector3 } from 'three'
import type { Bone, Mesh, SkinnedMesh } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { clips as shared } from '../src/clips/index.ts'
import { female } from '../src/clips/female.ts'
import { exercises } from '../src/exercises.ts'
import { createGear } from '../src/props.ts'
import { solve } from '../src/solver.ts'
import type { Prop, Rig } from '../src/types.ts'

// Each run checks one body and half of the clips; the other clips*.test.ts files import this one so the parts run in parallel.
const [name, half] = (new URL(import.meta.url).searchParams.get('part') ?? 'anatomy:0').split(':')
const clips = Object.fromEntries(Object.entries(shared).map(([id,clip]) => [id,name === 'female' ? female.get(clip) ?? clip : clip]))
const bytes = readFileSync('public/models/'+name+'.glb')
const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  .parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'')
const rig: Rig = {}
const bodies: SkinnedMesh[] = []
scene.traverse(o => {
  if ((o as Bone).isBone) rig[o.name] = o as Bone
  if ((o as SkinnedMesh).isSkinnedMesh) bodies.push(o as SkinnedMesh)
})

// Every eighth vertex of the dense model finds the lowest point of the body to within a few millimetres.
const lowest = () => {
  const at = new Vector3()
  let low = Infinity
  for (const body of bodies) for (let i=0; i<body.geometry.attributes.position.count; i+=8) {
    low = Math.min(low,body.getVertexPosition(i,at).applyMatrix4(body.matrixWorld).y)
  }
  return low
}

for (const [id,clip] of Object.entries(clips).filter((_,i) => i%2 === Number(half))) if (clip.keys) {
  test(name+' '+id+' moves smoothly within reach, above the floor, and loops', () => {
    const gear = createGear(clip.props)
    const joints = () => Object.values(rig).map(bone => new Vector3().setFromMatrixPosition(bone.matrixWorld))
    const frames = Math.round(clip.duration*60)
    assert.ok(frames >= 60 && frames < 600 && Number.isFinite(clip.view))
    assert.equal(clip.keys[0][0],0)
    assert.equal(clip.keys.at(-1)![0],1)
    let start: Vector3[] | undefined, travel = 0, before: Quaternion[] | undefined
    for (let i=0; i<=frames; i++) {
      const issues: string[] = []
      gear.update(rig,solve(rig,clip,i/frames,issues))
      assert.deepEqual(issues,[],`${id} at ${(i/frames).toFixed(2)}`)
      scene.updateMatrixWorld(true) // once per frame: asking each bone for its world pose walks its parents again
      const now = joints()
      assert.ok(now.every(p => Number.isFinite(p.x+p.y+p.z)),id)
      gear.group.traverse(o => assert.ok(o.matrix.elements.every(Number.isFinite),id+' equipment'))
      const turns = ['upper_arm_l','upper_arm_r','forearm_l','forearm_r','thigh_l','thigh_r','shin_l','shin_r','spine_05','head']
        .map(name => { const q = new Quaternion(); rig[name].matrixWorld.decompose(new Vector3(),q,new Vector3()); return q })
      before?.forEach((q,j) => assert.ok(q.angleTo(turns[j]) < .5,`${id} snaps at ${(i/frames).toFixed(2)}`))
      before = turns
      start ??= now
      travel = Math.max(travel,...now.map((p,j) => p.distanceTo(start![j])))
      if (i === frames) assert.ok(now.every((p,j) => p.distanceTo(start![j]) < .002),id+' loops')
      if (i % 30 === 0) {
        const low = lowest()
        assert.ok(low > -.035,`${id} sinks ${low.toFixed(3)} at ${(i/frames).toFixed(2)}`)
      }
    }
    assert.ok(travel > .03,id+' moves')
  })
}

if (half === '0') {

test('every exercise has an animation', () => {
  const ids = Object.keys(clips)
  assert.deepEqual(ids.sort(),Object.keys(exercises).sort())
})

const elbow = (side: string) => {
  const [a,b,c] = ['upper_arm_','forearm_','hand_'].map(name => rig[name+side].getWorldPosition(new Vector3()))
  return b.clone().sub(a).angleTo(c.sub(b))*180/Math.PI
}
const elbows = (id: string) => Array.from({ length:41 },(_,i) => { solve(rig,clips[id],i/40); return elbow('l') })

test('planted hands touch the support surface and supine arms stay extended', () => {
  const parts: Record<string,[SkinnedMesh,number][]> = {}
  for (const body of bodies) {
    const { skinIndex, skinWeight } = body.geometry.attributes
    for (let i=0; i<skinIndex.count; i++) for (let j=0; j<4; j++) {
      if (skinWeight.getComponent(i,j) <= .5) continue
      const name = body.skeleton.bones[skinIndex.getComponent(i,j)].name
      if (!/^(hand|forearm|index|middle|ring|little|thumb)_/.test(name)) continue
      const part = name.startsWith('hand_') ? 'palm' : name.startsWith('forearm_') ? 'forearm' : 'fingers'
      const key = part+'_'+name.at(-1)
      parts[key] ??= []
      parts[key].push([body,i])
    }
  }
  const at = new Vector3()
  const supine = ['reverse_crunch','leg_raise','flutter_kick','bridge','single_bridge','frog_pump','ball_leg_curl']
  const both = [...supine,'plank','donkey_kick','fire_hydrant','mountain_climber','diamond','push_up',
    'incline_push_up','knee_push_up','wide_push_up','decline_push_up','archer_push_up','pike_push_up','handstand_push_up']
  function check(id: string,t: number,sides: string) {
    solve(rig,clips[id],t)
    scene.updateMatrixWorld(true)
    const surface = id === 'incline_push_up' ? .42 : 0
    for (const side of sides) {
      if (supine.includes(id)) assert.ok(elbow(side) < 35, `${id} elbow at ${t}`)
      for (const part of ['palm','fingers','forearm']) {
        let low = Infinity
        for (const [body,i] of parts[part+'_'+side]) {
          low = Math.min(low,body.getVertexPosition(i,at).applyMatrix4(body.matrixWorld).y - surface)
        }
        assert.ok(low > -.012 && (part === 'forearm' || low < .012), `${id} ${side} ${part} is ${low.toFixed(3)} at ${t}`)
      }
    }
  }
  for (const id of both) for (let i=0; i<=10; i++) check(id,i/10,'lr')
  for (const id of ['side_plank']) for (const t of [0,.5]) check(id,t,'l')
  for (const id of ['bird_dog','shoulder_tap']) {
    check(id,.2,'r')
    check(id,.7,'l')
  }
  for (const t of [.17,.36,.44,.62]) check('burpee',t,'lr')
  for (const t of [0,.38,.71]) check('clap_push_up',t,'lr')
  check('inchworm',.18,'r')
  check('inchworm',.246,'l')
})

test('reverse crunch keeps both hands in place during the pelvic curl', () => {
  const start: Record<string,Vector3> = {}
  for (let i=0; i<=20; i++) {
    solve(rig,clips.reverse_crunch,i/20)
    for (const side of ['l','r']) {
      const hand = rig['hand_'+side].getWorldPosition(new Vector3())
      start[side] ??= hand
      assert.ok(hand.distanceTo(start[side]) < .002, `${side} hand moves at ${i/20}`)
    }
  }
})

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
    const gear = createGear(clip.props), lengths: Record<string,number[]> = {}
    for (let i=0; i<=40; i++) {
      gear.update(rig,solve(rig,clip,i/40))
      clip.props?.forEach((prop,n) => prop.kind === 'line' && ['steel','frame'].includes(prop.material!)
        && gear.group.children[n].children.forEach((part,k) => (lengths[n+'.'+k] ??= []).push(part.scale.y)))
    }
    for (const all of Object.values(lengths)) assert.ok(Math.max(...all)-Math.min(...all) < .04,id+' stretches its equipment')
  }
})

test('equipment shares geometry until its last user is disposed', () => {
  const spec: Prop[] = [{ kind:'box', size:[.123,.234,.345] }]
  const a = createGear(spec), b = createGear(spec)
  const geometry = (a.group.children[0].children[0] as Mesh).geometry
  assert.equal(geometry,(b.group.children[0].children[0] as Mesh).geometry)
  let disposed = 0
  geometry.addEventListener('dispose',() => disposed++)
  a.dispose()
  assert.equal(disposed,0)
  b.dispose()
  assert.equal(disposed,1)
})

test('push-ups on the toes keep the legs straight', () => {
  for (const id of ['push_up','incline_push_up','wide_push_up','decline_push_up','archer_push_up','clap_push_up','suspension_push_up']) {
    for (let i=0; i<=48; i++) {
      solve(rig,clips[id],i/48)
      for (const side of ['l','r']) {
        const [hip,knee,ankle] = ['thigh_','shin_','foot_'].map(name => rig[name+side].getWorldPosition(new Vector3()))
        const bend = knee.clone().sub(hip).angleTo(ankle.sub(knee))*180/Math.PI
        assert.ok(bend < 13,`${id} knee bends ${bend.toFixed()}° at ${(i/48).toFixed(2)}`)
      }
    }
  }
})

}
