import * as T from 'three'
import type { Arm, Clip, Ease, Grip, Leg, Placement, Pose, Rig, Side, Space, Vec3 } from './types.ts'

// Poses the rig from a choreographed clip. src/clips/README.md describes the clip format.
// Limbs are solved in the frame of their parent (chest or pelvis) as a left limb, then mirrored.
const V = (x?: number,y?: number,z?: number) => new T.Vector3(x,y,z)
const Q = () => new T.Quaternion()
const rad = T.MathUtils.degToRad, deg = T.MathUtils.radToDeg
const spin = (axis: T.Vector3,degrees: number) => Q().setFromAxisAngle(axis,rad(degrees))
const X = V(1,0,0), Y = V(0,1,0)
const SOLE = .07418
// Joint axes and anchors published with human-muscle-rig, for the left side.
const ELBOW = V(-.9718,-.1935,.1348).normalize()
const KNEE = V(.9949,-.0223,.0987).normalize()
const PRONATE = V(.0915,-.9749,.2031).normalize()
const WRIST = V(-.9763,-.1819,-.1169).normalize()
const ANKLE = V(-.8373,.3339,.4329).normalize()
const UPWARD = V(-.5617,-.1935,.8044).normalize()
const ELEVATE = V(.8199,0,.5725).normalize()
const AC = V(.1435,1.3459,.0667)
const GRIP = V(.023,-.065,.041), PALM = V(.0015,-.0361,.0323)
const THUMB = V(.9713,-.2299,-.0619).normalize()
const FINGERS = V(.1992,-.9513,.2352).normalize()
const FACING = V(-.162,.26,.9519).normalize()
const HEEL = V(0,-.0641,-.045)

const spaces = { chest:'spine_05', hips:'pelvis', head:'head',
  shinL:'shin_l', shinR:'shin_r', thighL:'thigh_l', thighR:'thigh_r', footL:'foot_l', footR:'foot_r',
  upperArmL:'upper_arm_l', upperArmR:'upper_arm_r' }
const standing = {
  hips: [0,.884,.079], torso: [0,0,0], spine: [0,0,0], neck: [0,0,0],
  arms: { dir:[.2,-1,-.02], bend:10, elbow:[.3,0,-1], twist:75 },
  legs: { foot:[.1,0,.078], knee:[.12,0,1] },
} satisfies Pose

// A limb as a clip writes it; arm and leg fields together, since mirroring and blending treat them alike.
type Limb = Arm & Leg
// A keyframe pose with every default filled in.
type Full = Pose & Required<Pick<Pose,'hips'|'torso'|'spine'|'neck'|'props'>> & Record<'armL'|'armR'|'legL'|'legR',Limb>

const rests = new WeakMap<Rig,Record<string,T.Vector3>>()
function restOf(rig: Rig) {
  if (!rests.has(rig)) {
    const at: Record<string,T.Vector3> = {}
    const walk = (bone: T.Object3D,from?: T.Vector3) => {
      at[bone.name] = bone.name === 'root' ? V(0,0,0) : from!.clone().add(bone.position)
      bone.children.forEach(child => (child as T.Bone).isBone && walk(child,at[bone.name]))
    }
    walk(rig.root)
    // Twisting about the wrong line would carry the hand off its target, so follow each body's own radius.
    const axis = at.hand_l.clone().sub(at.radius_l).normalize()
    at.pronate = axis.angleTo(PRONATE) < .001 ? PRONATE : axis
    rests.set(rig,at)
  }
  return rests.get(rig)!
}
const flip = (v: Vec3) => v.map((n,i) => i ? n : -n) as Vec3
const directions = ['dir','elbow','knee','thumb','fingers','palm'] as const
function mirrored(limb: Limb = {}) {
  const copy = { ...limb }
  for (const key of ['hand','foot',...directions] as const) if (copy[key]) copy[key] = flip(copy[key])
  return copy
}
function expand(pose: Pose, base?: Pose) {
  const full = { ...standing, ...base, ...pose } as Full // the loop fills the four limbs
  for (const [limb,L,R] of [['arms','armL','armR'],['legs','legL','legR']] as const) {
    // Switching between reaching (hand/foot) and joint angles (dir) replaces the standing default.
    const given: Limb = { ...base?.[limb], ...base?.[L], ...pose[limb], ...pose[L], ...base?.[R], ...pose[R] }
    const plain: Limb = limb === 'arms' ? (given.hand ? { elbow:[.5,0,-1], twist:90 } : standing.arms)
      : (given.dir ? { knee:[.12,0,1], bend:0 } : standing.legs)
    full[L] = { ...plain, ...base?.[limb], ...base?.[L], ...pose[limb], ...pose[L] }
    full[R] = { ...mirrored(plain), ...mirrored(base?.[limb]), ...base?.[R], ...mirrored(pose[limb]), ...pose[R] }
  }
  full.props = { ...base?.props, ...pose.props }
  return full
}
const timelines = new WeakMap<Clip,{ time: number; ease?: Ease; pose: Full }[]>()
function timeline(clip: Clip) {
  if (!timelines.has(clip)) {
    timelines.set(clip,clip.keys.map(([time,pose,ease]) => ({ time, ease, pose:expand(pose,clip.base) })))
  }
  return timelines.get(clip)!
}
const eases: Record<Ease,(u: number) => number> = { smooth: u => u*u*(3-2*u), linear: u => u, in: u => u*u, out: u => u*(2-u) }
export function sample(clip: Clip, progress: number) {
  const keys = timeline(clip)
  let i = keys.findIndex(key => key.time >= progress)
  if (i < 0) i = keys.length-1
  const b = keys[i], a = keys[Math.max(0,i-1)]
  const u = b === a ? 1 : (progress-a.time)/(b.time-a.time)
  return [a.pose,b.pose,eases[b.ease ?? 'smooth'](u)] as const
}
// Turn one direction into another at an even rate, so straight limbs travel in arcs.
function sweep(a: T.Vector3, b: T.Vector3, u: number) {
  const axis = a.clone().cross(b)
  if (axis.lengthSq() < 1e-8) return a.clone().lerp(b,u)
  return a.clone().applyAxisAngle(axis.normalize(),a.angleTo(b)*u)
}
const mix = <N extends Vec3 | number>(a: N,b: N,u: number) => (Array.isArray(a) ? a.map((n,i) => n+((b as Vec3)[i]-n)*u) : (a as number)+((b as number)-(a as number))*u) as N

// The frame that carries positions given in standing-pose coordinates.
function frameOf(rig: Rig, name?: Space) {
  if (!name || name === 'world') return { q:Q(), at:V(0,0,0), rest:V(0,0,0) }
  const bone = rig[spaces[name]]
  return { q:bone.getWorldQuaternion(Q()), at:bone.getWorldPosition(V()), rest:restOf(rig)[bone.name].clone().add(V(0,SOLE,0)) }
}
function place(frame: ReturnType<typeof frameOf>, p: Vec3) {
  return V(...p).sub(frame.rest).applyQuaternion(frame.q).add(frame.at)
}

function basis(main: T.Vector3, side: T.Vector3) {
  const x = main.clone().normalize()
  const y = side.clone().addScaledVector(x,-side.dot(x)).normalize()
  return Q().setFromRotationMatrix(new T.Matrix4().makeBasis(x,y,x.clone().cross(y)))
}
const align = (main: T.Vector3,side: T.Vector3,toMain: T.Vector3,toSide: T.Vector3) => basis(toMain,toSide).multiply(basis(main,side).invert())

function hinge(upper: T.Vector3, lower: T.Vector3, axis: T.Vector3, reach: number) {
  const along = axis.clone().multiplyScalar(lower.dot(axis))
  const across = lower.clone().sub(along)
  const c = upper.lengthSq()+lower.lengthSq()+2*upper.dot(along)
  const a = 2*upper.dot(across), b = 2*upper.dot(axis.clone().cross(across))
  const cosine = (reach*reach-c)/Math.hypot(a,b)
  return Math.atan2(b,a)+Math.acos(T.MathUtils.clamp(cosine,-1,1))
}
// Rotate a two-bone limb so its end meets the target with the middle joint toward the pole.
function reach(upper: T.Vector3, lower: T.Vector3, axis: T.Vector3, target: T.Vector3, pole: T.Vector3, issues: string[] | null | undefined, label: string) {
  const angle = hinge(upper,lower,axis,target.length())
  const bend = Q().setFromAxisAngle(axis,angle)
  const end = lower.clone().applyQuaternion(bend).add(upper)
  const miss = Math.abs(end.length()-target.length())
  if (miss > .012) issues?.push(`${label} misses its target by ${Math.round(miss*1000)} mm`)
  const limb = align(end,axis.clone().cross(end).negate(),target,pole)
  return { limb, bend, angle:deg(angle) }
}
function aim(upper: T.Vector3, axis: T.Vector3, dir: T.Vector3, pole: T.Vector3, angle: number) {
  return { limb:align(upper,axis.clone().cross(upper).negate(),dir,pole), bend:spin(axis,angle), angle }
}

// A limb blended into its parent's frame: points and directions are vectors, the rest stay numbers.
type VecKey = 'hand' | 'foot' | typeof directions[number]
type Goal = { [K in VecKey]?: T.Vector3 } & { [K in Exclude<keyof Limb,VecKey | 'in'>]?: number } & { sole?: T.Quaternion }

function handAt(goal: Goal, forearm: T.Quaternion, pronate: T.Vector3) {
  if (goal.fingers) return align(FINGERS,FACING,goal.fingers,goal.palm!)
  if (goal.thumb) return align(THUMB,FINGERS,goal.thumb,FINGERS.clone().applyQuaternion(forearm))
  return forearm.clone().multiply(spin(pronate,goal.twist!)).multiply(spin(WRIST,goal.wrist ?? 0))
}
function solveArm(goal: Goal, rest: Record<string,T.Vector3>, issues: string[] | undefined, label: string) {
  const chest = rest.spine_05
  const scapulaAt = rest.scapula_l.clone().sub(chest)
  const shoulder = rest.upper_arm_l.clone().sub(rest.scapula_l)
  const upper = rest.forearm_l.clone().sub(rest.upper_arm_l)
  const lower = rest.hand_l.clone().sub(rest.forearm_l)
  const anchor = goal.grip! < .5 ? PALM : GRIP
  let up = 0, arm!: ReturnType<typeof aim>, hand: T.Quaternion | undefined, forearm!: T.Quaternion, scapula!: T.Quaternion
  for (let i=0; i<9; i++) {
    scapula = spin(UPWARD,up).multiply(spin(ELEVATE,goal.shrug ?? 0)).multiply(spin(Y,-(goal.protract ?? 0)))
    const from = shoulder.clone().applyQuaternion(scapula).add(scapulaAt)
    if (goal.hand) {
      const wrist = goal.hand.clone().sub(from)
      if (hand) wrist.sub(anchor.clone().applyQuaternion(hand))
      arm = reach(upper,lower,ELBOW,wrist,goal.elbow!,i===8 ? issues : null,label+' hand')
    } else arm = aim(upper,ELBOW,goal.dir!,goal.elbow!,goal.bend!)
    forearm = arm.limb.clone().multiply(arm.bend)
    hand = handAt(goal,forearm,rest.pronate)
    const raised = deg(upper.angleTo(upper.clone().applyQuaternion(arm.limb)))
    const next = Math.min(55,.36*Math.max(0,raised-30))
    up += (next-up)*(i ? .7 : 1)
  }
  // Split the hand's orientation between forearm rotation and the wrist.
  const local = forearm.clone().invert().multiply(hand!)
  let twist = goal.fingers || goal.thumb
    ? deg(2*Math.atan2(V(local.x,local.y,local.z).dot(rest.pronate),local.w)) : goal.twist!
  twist = ((twist+120)%360+360)%360-120
  const turned = T.MathUtils.clamp(twist,-15,175)
  const radius = spin(rest.pronate,turned)
  const wrist = radius.clone().invert().multiply(local)
  const bent = deg(2*Math.acos(Math.min(1,Math.abs(wrist.w))))
  if (Math.abs(twist-turned) > 12) issues?.push(`${label} forearm twist ${Math.round(twist)}° is outside -15..175`)
  if (bent > 100) issues?.push(`${label} wrist bends ${Math.round(bent)}°`)
  if (arm.angle > 152) issues?.push(`${label} elbow bends ${Math.round(arm.angle)}°`)
  const ac = AC.clone().sub(rest.scapula_l).applyQuaternion(scapula).add(rest.scapula_l)
  return {
    scapula, forearm:arm.bend, radius, hand:wrist,
    clavicle:Q().setFromUnitVectors(AC.clone().sub(rest.clavicle_l).normalize(),ac.sub(rest.clavicle_l).normalize()),
    upper_arm:scapula.clone().invert().multiply(arm.limb),
  }
}
function solveLeg(goal: Goal, rest: Record<string,T.Vector3>, issues: string[] | undefined, label: string) {
  const hip = rest.thigh_l.clone().sub(rest.pelvis)
  const upper = rest.shin_l.clone().sub(rest.thigh_l)
  const lower = rest.foot_l.clone().sub(rest.shin_l)
  let leg, foot, toes = Q()
  if (goal.foot) {
    const ball = rest.toes_l.clone().sub(rest.foot_l)
    const heel = goal.heel ?? 0
    const pivot = heel > 0 ? ball : HEEL
    const lift = spin(X,heel)
    const ankle = V(0,.0641,0).add(pivot).sub(pivot.clone().applyQuaternion(lift)).applyQuaternion(goal.sole!).add(goal.foot)
    leg = reach(upper,lower,KNEE,ankle.sub(hip),goal.knee!,issues,label+' foot')
    foot = leg.limb.clone().multiply(leg.bend).invert().multiply(goal.sole!).multiply(lift)
    if (heel > 0) toes = spin(X,-heel)
  } else {
    leg = aim(upper,KNEE,goal.dir!,goal.knee!,goal.bend!)
    foot = spin(ANKLE,-(goal.ankle ?? 0))
  }
  if (leg.angle > 158) issues?.push(`${label} knee bends ${Math.round(leg.angle)}°`)
  const ankleBend = deg(2*Math.acos(Math.min(1,Math.abs(foot.w))))
  if (ankleBend > 62) issues?.push(`${label} ankle turns ${Math.round(ankleBend)}°`)
  return { thigh:leg.limb, shin:leg.bend, foot, toes }
}

// Bring both keyframes into the parent joint's space, mirrored to the left, and blend them there.
function blend(rig: Rig, parent: T.Object3D, space: Space, right: boolean, a: Limb, b: Limb, u: number, issues?: string[]) {
  const inverse = parent.getWorldQuaternion(Q()).invert()
  const origin = parent.getWorldPosition(V())
  const side = (v: T.Vector3) => right ? v.setX(-v.x) : v
  const local = (limb: Limb) => {
    const frame = frameOf(rig,limb.in ?? (limb.hand || limb.foot ? 'world' : space))
    const out = { ...limb } as Goal & { in?: Space } // every raw vector is replaced below
    for (const key of ['hand','foot'] as const) if (limb[key]) {
      out[key] = side(place(frame,limb[key]).sub(origin).applyQuaternion(inverse))
    }
    for (const key of directions) if (limb[key]) {
      out[key] = side(V(...limb[key]).normalize().applyQuaternion(frame.q).applyQuaternion(inverse))
    }
    if (limb.foot) {
      const sole = Q().setFromEuler(new T.Euler(rad(limb.pitch ?? 0),rad(limb.toeOut ?? 0)*(right ? -1 : 1),rad(limb.tilt ?? 0)*(right ? -1 : 1),'YXZ'))
      out.sole = reflect(inverse.clone().multiply(frame.q).multiply(sole),right)
    }
    return out
  }
  type Values = Partial<Record<string,T.Vector3 | T.Quaternion | number>>
  const from = local(a) as Values, to = local(b) as Values, goal: Values = {}
  for (const key of new Set([...Object.keys(from),...Object.keys(to)])) {
    const p = from[key], q = to[key]
    if (key === 'in') continue
    if ((p as T.Vector3 | undefined)?.isVector3 || (q as T.Vector3 | undefined)?.isVector3) {
      if (!p || !q) { issues?.push(`"${key}" is set on one keyframe but not the next`); continue }
      goal[key] = (directions as readonly string[]).includes(key) ? sweep(p as T.Vector3,q as T.Vector3,u) : (p as T.Vector3).clone().lerp(q as T.Vector3,u)
    } else if ((p as T.Quaternion | undefined)?.isQuaternion) goal[key] = (p as T.Quaternion).clone().slerp((q ?? p) as T.Quaternion,u)
    else goal[key] = mix((p ?? 0) as number,(q ?? 0) as number,u)
  }
  return goal as Goal
}
const reflect = (q: T.Quaternion,right: boolean) => right ? q.set(q.x,-q.y,-q.z,q.w) : q

const curls = { '01':[.1,1.31], '02':[.14,1.6], '03':[.1,.35] } satisfies Record<string,[number,number]>
const thumb = [['01',V(-.62,-.6,-.5).normalize(),18],['02',V(.163,-.372,-.914).normalize(),14],['03',V(.184,-.404,-.896).normalize(),50]] satisfies [string,T.Vector3,number][]
export function solve(rig: Rig, clip: Clip, progress: number, issues?: string[]): (id: string) => Placement {
  const [a,b,u] = sample(clip,progress)
  const rest = restOf(rig)
  const at = (key: 'hips' | 'torso' | 'spine' | 'neck') => mix(a[key],b[key],u)
  for (const bone of Object.values(rig)) bone.quaternion.identity()
  const [pitch,yaw,roll] = at('torso')
  rig.root.quaternion.setFromEuler(new T.Euler(rad(pitch),rad(yaw),-rad(roll),'YXZ'))
  const hips = V(0,rest.thigh_l.y,rest.thigh_l.z).applyQuaternion(rig.root.quaternion)
  rig.root.position.set(...at('hips')).sub(hips)
  const bendAll = (names: string[],[flex,side,turn]: Vec3) => {
    const n = names.length
    for (const name of names) rig[name].quaternion.setFromEuler(new T.Euler(rad(flex/n),rad(turn/n),-rad(side/n),'YXZ'))
  }
  bendAll(['spine_01','spine_02','spine_03','spine_04','spine_05'],at('spine'))
  bendAll(['neck_01','neck_02','head'],at('neck'))
  const set = (name: string,s: Side,q: T.Quaternion) => {
    const bone = rig[name+'_'+s]
    bone.quaternion.copy(q.w < 0 ? q.set(-q.x,-q.y,-q.z,-q.w) : q)
    reflect(bone.quaternion,s === 'r')
  }
  const eased = (name: string,s: Side,count: number) => {
    for (let i=1; i<=count; i++) rig[`${name}_ease${i}_${s}`].quaternion.identity().slerp(rig[name+'_'+s].quaternion,i/(count+1))
  }
  // Legs first, so a hand can be placed relative to a thigh or foot.
  for (const s of ['l','r'] as const) {
    const limb = 'leg'+s.toUpperCase() as 'legL' | 'legR'
    const leg = solveLeg(blend(rig,rig.pelvis,'hips',s==='r',a[limb],b[limb],u,issues),rest,issues,limb)
    for (const name in leg) set(name,s,leg[name as keyof typeof leg])
    eased('thigh',s,2)
    eased('shin',s,1)
  }
  for (const s of ['l','r'] as const) {
    const limb = 'arm'+s.toUpperCase() as 'armL' | 'armR'
    const goal = blend(rig,rig.spine_05,'chest',s==='r',{grip:1,...a[limb]},{grip:1,...b[limb]},u,issues)
    const arm = solveArm(goal,rest,issues,limb)
    for (const name in arm) set(name,s,arm[name as keyof typeof arm])
    eased('upper_arm',s,2)
    eased('forearm',s,1)
    eased('radius',s,2)
    for (const finger of ['index','middle','ring','little']) for (const joint in curls) {
      rig[`${finger}_${joint}_${s}`].rotation.x = -T.MathUtils.lerp(...curls[joint as keyof typeof curls],goal.grip!)
    }
    for (const [joint,axis,angle] of thumb) {
      rig[`thumb_${joint}_${s}`].quaternion.copy(reflect(spin(axis,angle*goal.grip!),s === 'r'))
    }
  }
  return id => {
    const from: Partial<Record<string,Vec3>> = { ...a.props[id] }, to: Partial<Record<string,Vec3>> = { ...b.props[id] }, now: Partial<Record<string,Vec3>> = {}
    for (const key in { ...from, ...to }) now[key] = mix(from[key] ?? to[key]!,to[key] ?? from[key]!,u)
    return now
  }
}

const sided = { l:1, r:-1 }
// World position and orientation of a grip, a joint space or a fixed point.
export function locate(rig: Rig, target: Vec3 | Grip | { in?: Space; pos: Vec3 }): { at: T.Vector3; q: T.Quaternion } {
  if (Array.isArray(target)) return { at:V(...target), q:Q() }
  if (target === 'hands') {
    const l = locate(rig,'handL').at, r = locate(rig,'handR').at
    return { at:l.clone().lerp(r,.5), q:Q().setFromUnitVectors(X,l.clone().sub(r).normalize()) }
  }
  if (target === 'handL' || target === 'handR') {
    const s = target.at(-1)!.toLowerCase() as Side, k = sided[s]
    const bone = rig['hand_'+s]
    const q = bone.getWorldQuaternion(Q())
    const at = V(GRIP.x*k,GRIP.y,GRIP.z).applyQuaternion(q).add(bone.getWorldPosition(V()))
    // Local x follows the handle toward the thumb on the left and away from it on the right.
    const axis = V(THUMB.x,THUMB.y*k,THUMB.z*k), knuckles = V(FINGERS.x*k,FINGERS.y,FINGERS.z)
    return { at, q:q.multiply(align(X,Y.clone().negate(),axis,knuckles)) }
  }
  const frame = frameOf(rig,target.in)
  return { at:place(frame,target.pos), q:frame.q }
}
