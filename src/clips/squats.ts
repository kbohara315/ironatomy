import { plantedHand } from './plantedHand.ts'
import type { Arm, Clip, Clips, Key, Leg, Pose, Prop, Vec3 } from '../types.ts'

const deg = Math.PI/180
const hold = (t0: number, t1: number, pose: Pose): Key[] => [[t0, pose], [t1, pose]]

// Free-barbell squat set-up: bar on the trapezius, rack behind the lifter with safeties.
const rackProps = [
  { kind:'rack', pos:[0,0,-.72], height:1.6, hook:1.3 },
  { kind:'box', size:[.05,.03,.5], pos:[.53,.55,-.5] },
  { kind:'box', size:[.05,.03,.5], pos:[-.53,.55,-.5] },
] satisfies Prop[]

const back = {
  duration: 3.6, view: 50,
  props: [...rackProps, { kind:'barbell', in:'chest', pos:[0,1.42,-.085] }],
  base: {
    arms: { in:'chest', hand:[.3,1.41,-.09], elbow:[.2,-1,-.9], thumb:[-1,0,0], protract:-8 },
    legs: { foot:[.2,0,.19], knee:[.4,0,1], toeOut:12 },
    hips: [0,.884,.2],
  },
} satisfies Omit<Clip, 'keys'>
const front = {
  duration: 3.6, view: 50,
  props: [...rackProps, { kind:'barbell', in:'chest', pos:[0,1.41,.162] }],
  base: {
    // Clean grip: elbows high and forward, the bar resting on the front deltoids against open fingers.
    arms: { in:'chest', hand:[.23,1.435,.177], elbow:[.1,-.45,1], fingers:[.25,.3,-1], palm:[0,1,.3], grip:.55 },
    legs: { foot:[.2,0,.19], knee:[.4,0,1], toeOut:12 },
    hips: [0,.884,.2],
  },
} satisfies Omit<Clip, 'keys'>
const smith = {
  duration: 3.6, view: 50,
  props: [{ kind:'smith', pos:[0,0,0], width:1.2, height:2 }, { kind:'barbell', in:'chest', pos:[0,1.42,-.085] }],
  base: {
    arms: { in:'chest', hand:[.3,1.41,-.09], elbow:[.2,-1,-.9], thumb:[-1,0,0], protract:-8 },
    legs: { foot:[.2,0,.19], knee:[.4,0,1], toeOut:12 },
    hips: [0,.884,.2],
  },
} satisfies Omit<Clip, 'keys'>
const down = (h: Vec3, torso: number, neck: number) => ({ hips:h, torso:[torso,0,0], neck:[neck,0,0] } satisfies Pose)


// Fixed handles at the lifter's sides, fixed to the torso (seat machines and sleds).
const sideBars = (y: number, z: number): Prop[] => [1,-1].map(x => ({ kind:'bar', in:'chest', pos:[x*.28,y,z], rot:[0,90,0], length:.14, r:.016 }))
const sideGrip = (y: number, z: number) => ({ in:'chest', hand:[.28,y,z], elbow:[.5,-.3,-1], twist:90 } satisfies Arm)

// ---- leg press: 45 degree sled, back pad reclined; s = 0 knees bent, 1 legs long ----
const A = 32*deg, U = [0,Math.sin(A),Math.cos(A)], W = [0,Math.cos(A),-Math.sin(A)]
const HP: Vec3 = [0,.42,-.5]
const D = [0,.56*Math.sin(38*deg),.56*Math.cos(38*deg)]          // hips to ankle with the knees closed
const du = D[1]*U[1]+D[2]*U[2], L = -du+Math.sqrt(du*du-.56*.56+.8*.8)
const ankle = (s: number): Vec3 => [0, HP[1]+D[1]+s*L*U[1], HP[2]+D[2]+s*L*U[2]]
const sole = (s: number) => ankle(s).map((v,i) => v+.064*U[i]) as Vec3
const plate = (s: number) => sole(s).map((v,i) => v+.02*U[i]+.06*W[i]) as Vec3
const press = (s: number) => ({
  legs: { foot:[.17,...sole(s).slice(1)] as Vec3, knee:[.25,.6,-.55], pitch:-(90+32), toeOut:8 },
  props: { sled:{ pos:plate(s) } },
} satisfies Pose)
const sled0 = plate(0)
const pressKeys = <T>(bottom: T, top: T): [number, T][] => [[0,top],[.5,bottom],[.58,bottom],[1,top]]
const legPress = {
  duration: 3.8, view: 60,
  props: [
    { kind:'pad', pos:[0,.289,HP[2]+.03], size:[.42,.08,.46] },
    { kind:'pad', in:'chest', pos:[0,1.12,-.105], size:[.42,.85,.07] },
    { kind:'box', pos:[0,.12,HP[2]], size:[.12,.24,.12] },
    { kind:'box', id:'sled', pos:sled0, rot:[90-32,0,0], size:[.66,.05,.54] },
    ...[.36,-.36].flatMap((x): Prop[] => [
      { kind:'tube', r:.02, path:[[x,.05,HP[2]-.3],[x,sled0[1]-.1,sled0[2]-.2],[x,sole(1)[1]+.45,sole(1)[2]+.3]] },
      { kind:'tube', r:.02, path:[[x,.05,sole(1)[2]+.4],[x,.05,HP[2]-.3]] },
      { kind:'tube', r:.02, path:[[x,sole(1)[1]+.45,sole(1)[2]+.3],[x,.05,sole(1)[2]+.3]] },
    ]),
    ...sideBars(.98,.02),
  ],
  base: { hips:HP, torso:[-42,0,0], neck:[8,0,0], arms:sideGrip(.98,.02) },
  keys: pressKeys(0,1).map(([t,s]): Key => [t, press(s)]),
} satisfies Clip


// ---- hack squat: shoulders under pads on a back carriage that slides on a 20 degree rail ----
const BH = 20*deg
const hackAt = (s: number): Vec3 => [0,.874-Math.cos(BH)*s,-.06+Math.sin(BH)*s]
const hackBack = (s: number): Vec3 => [0,hackAt(s)[1]-Math.sin(BH)*.3,hackAt(s)[2]-Math.cos(BH)*.3]
const hackLegs = { foot:[.17,.1,.2], knee:[.3,.2,1], toeOut:15 } satisfies Leg
const hack = {
  duration: 3.8, view: 60,
  props: [
    { kind:'box', pos:[0,.06,.25], size:[.8,.08,.8] },
    { kind:'box', in:'chest', pos:[0,.95,-.17], size:[.62,1.2,.04] },
    { kind:'pad', in:'chest', pos:[0,1.05,-.105], size:[.42,1,.07] },
    ...[1,-1].flatMap((x): Prop[] => [
      { kind:'pad', in:'chest', pos:[x*.17,1.49,.0], size:[.14,.08,.22] },
      { kind:'box', in:'chest', pos:[x*.17,1.5,-.12], size:[.1,.07,.1] },
      { kind:'tube', r:.025, path:[[x*.34,...hackBack(.45).slice(1)] as Vec3,[x*.34,...hackBack(-.9).slice(1)] as Vec3] },
      { kind:'tube', r:.025, path:[[x*.34,.05,-.75],[x*.34,.05,.6]] },
      { kind:'tube', r:.025, path:[[x*.34,...hackBack(-.9).slice(1)] as Vec3,[x*.34,.05,-.75]] },
      { kind:'tube', r:.025, path:[[x*.34,...hackBack(.45).slice(1)] as Vec3,[x*.34,.05,hackBack(.45)[2]]] },
    ]),
    ...sideBars(.95,.0),
  ],
  base: { torso:[-20,0,0], neck:[16,0,0], arms:sideGrip(.95,.0), legs:hackLegs },
  keys: [[0,{ hips:hackAt(0) }], [.5,{ hips:hackAt(.3) }], [.58,{ hips:hackAt(.3) }], [1,{ hips:hackAt(0) }]],
} satisfies Clip

// ---- seated leg extension / curl: roller carried on the shin, lever drawn to a pivot at the knee ----
const rollerLever = (z: number, y: number, pivotY: number, pivotZ: number): Prop[] => [
  { kind:'roller', in:'shinL', pos:[0,y,z], length:.46, r:.045 },
  ...[1,-1].map((x): Prop => ({ kind:'line', r:.02, material:'frame', path:[{ in:'shinL', pos:[x*.26,y,z] }, [x*.26,pivotY,pivotZ]] })),
  ...[1,-1].map((x): Prop => ({ kind:'box', pos:[x*.28,pivotY,pivotZ], size:[.06,.12,.12] })),
]
const seatedBase = { in:'world', dir:[.06,0,1], knee:[0,1,0], ankle:0 } satisfies Leg
const sideHandles = { in:'world', hand:[.27,.64,.0], elbow:[.5,-.4,-1], twist:90 } satisfies Arm
const handles = [1,-1].map(x => ({ kind:'bar', pos:[x*.27,.64,.0], rot:[0,90,0], length:.14, r:.016 } satisfies Prop))

const extHipZ = -.05
const legExtension = {
  duration: 3.8, view: 60,
  props: [
    { kind:'pad', pos:[0,.36,extHipZ+.08], size:[.4,.09,.5] },
    { kind:'pad', in:'chest', pos:[0,1.15,-.105], size:[.4,.7,.07] },
    { kind:'box', pos:[0,.15,extHipZ], size:[.1,.3,.1] },
    { kind:'box', pos:[0,.015,extHipZ+.2], size:[.5,.03,1] },
    ...rollerLever(.14,.17,.5,extHipZ+.42),
    ...handles,
  ],
  base: { hips:[0,.5,extHipZ], torso:[-8,0,0], neck:[8,0,0], arms:{ ...sideHandles, hand:[.27,.64,.0] } },
  keys: [[0,{ legs:{ ...seatedBase, bend:90 } }], [.34,{ legs:{ ...seatedBase, bend:3, ankle:-15 } }], [.5,{ legs:{ ...seatedBase, bend:3, ankle:-15 } }], [1,{ legs:{ ...seatedBase, bend:90 } }]],
} satisfies Clip

const curlHipZ = -.05
const seatedCurl = {
  duration: 3.8, view: 60,
  props: [
    { kind:'pad', pos:[0,.395,curlHipZ+.06], size:[.4,.09,.46] },
    { kind:'pad', in:'chest', pos:[0,1.15,-.105], size:[.4,.7,.07] },
    { kind:'box', pos:[0,.15,curlHipZ], size:[.1,.3,.1] },
    { kind:'box', pos:[0,.015,curlHipZ+.2], size:[.5,.03,1] },
    { kind:'pad', in:'thighL', pos:[0,.6,.19], size:[.5,.14,.07] },
    ...[1,-1].map((x): Prop => ({ kind:'line', r:.02, material:'frame', path:[{ in:'thighL', pos:[x*.27,.6,.19] }, [x*.38,.75,curlHipZ+.2], [x*.38,.95,curlHipZ-.3], [x*.38,.03,curlHipZ-.3]] })),
    ...rollerLever(-.05,.14,.565,curlHipZ+.42),
    ...handles.map((h): Prop => ({ ...h, pos:[h.pos[0],.7,.0] })),
  ],
  base: { hips:[0,.54,curlHipZ], torso:[-10,0,0], neck:[10,0,0], arms:{ ...sideHandles, hand:[.27,.7,.0] } },
  keys: [[0,{ legs:{ ...seatedBase, bend:8 } }], [.33,{ legs:{ ...seatedBase, bend:100, ankle:10 } }], [.43,{ legs:{ ...seatedBase, bend:100, ankle:10 } }], [1,{ legs:{ ...seatedBase, bend:8 } }]],
} satisfies Clip

// ---- lying leg curl: prone on a pad, roller carried on the lower shin ----
const lyingBase = { in:'hips', dir:[.06,-1,.1], knee:[0,0,1], ankle:10 } satisfies Leg
const lyingCurl = {
  duration: 3.8, view: 60,
  props: [
    { kind:'pad', pos:[0,.228,.2], size:[.36,.1,1.3] },
    { kind:'box', pos:[0,.11,.2], size:[.12,.22,.9] },
    { kind:'box', pos:[0,.025,.2], size:[.5,.05,1.1] },
    ...rollerLever(-.05,.15,.405,-.42),
    ...[1,-1].map((x): Prop => ({ kind:'bar', pos:[x*.24,.5,.6], rot:[0,0,90], length:.2, r:.016 })),
  ],
  base: { hips:[0,.46,0], torso:[90,0,0], neck:[-30,0,0], arms:{ in:'world', hand:[.24,.5,.6], elbow:[.6,.2,-1], twist:90 } },
  keys: [[0,{ legs:{ ...lyingBase, bend:5 } }], [.33,{ legs:{ ...lyingBase, bend:100 } }], [.43,{ legs:{ ...lyingBase, bend:100 } }], [1,{ legs:{ ...lyingBase, bend:5 } }]],
} satisfies Clip

// ---- seated calf raise ----
const calfKnee = .42
const calfPose = (heel: number, pitch: number, kneeY: number) => ({ legs:{ foot:[.17,.131,calfKnee], knee:[.2,1,.3], heel, pitch, toeOut:8 }, arms:{ hand:[.14,kneeY+.06,.3] }, props:{ kneepad:{ pos:[0,kneeY,.33] } } } satisfies Pose)
const calf = {
  duration: 3.2, view: 60,
  props: [
    { kind:'pad', pos:[0,.44,.03], size:[.42,.09,.5] },
    { kind:'box', pos:[0,.2,.0], size:[.1,.4,.1] },
    { kind:'box', pos:[0,.025,.4], size:[.5,.05,1.1] },
    { kind:'box', pos:[0,.06,.62], size:[.7,.12,.5] },
    { kind:'pad', id:'kneepad', pos:[0,.67,.33], size:[.56,.1,.22] },
    ...[1,-1].map((x): Prop => ({ kind:'line', r:.02, material:'frame', path:[{ id:'kneepad', pos:[x*.32,0,0] }, [x*.34,.9,-.25], [x*.34,.03,-.25]] })),
  ],
  base: { hips:[0,.58,0], torso:[0,0,0], neck:[0,0,0], arms:{ in:'world', hand:[.14,.73,.3], elbow:[.6,-.2,-.8], fingers:[0,0,1], palm:[0,-1,0], grip:0 } },
  keys: [[0,calfPose(0,-20,.71)], [.3,calfPose(40,0,.78)], [.42,calfPose(40,0,.78)], [1,calfPose(0,-20,.71)]],
} satisfies Clip

// ---- jump squat ----
const armsAt = (dir: Vec3, hint: Vec3, bend=12) => ({ dir, elbow:hint, bend } satisfies Arm)
const jumpArms = {
  down: armsAt([.22,-1,0],[0,0,-1],3),
  back: armsAt([.4,-.75,-.65],[1,0,0],12),
  fwd: armsAt([.2,-.2,1],[1,0,0],12),
  up: armsAt([.1,.9,.45],[1,0,0],10),
  low: armsAt([.2,-.3,.95],[1,0,0],14),
}
const stand = { legs:{ foot:[.15,0,.078], knee:[.4,0,1], toeOut:10 } } satisfies Pose
const jump = {
  duration: 3.6, view: 55,
  props: [],
  base: stand,
  keys: [
    [0,{ arms:jumpArms.down }],
    [.2,{ hips:[0,.45,-.14], torso:[32,0,0], neck:[-20,0,0], arms:jumpArms.back }],
    [.27,{ hips:[0,.45,-.14], torso:[32,0,0], neck:[-20,0,0], arms:jumpArms.back }],
    [.34,{ hips:[0,.93,.06], torso:[6,0,0], arms:jumpArms.fwd, legs:{ ...stand.legs, heel:35 } }],
    [.43,{ hips:[0,1.1,.08], torso:[0,0,0], neck:[-5,0,0], arms:jumpArms.up, legs:{ foot:[.14,.24,.078], knee:[.4,0,1], toeOut:10, pitch:25 } }],
    [.53,{ hips:[0,.86,.07], torso:[8,0,0], arms:jumpArms.low }],
    [.63,{ hips:[0,.52,-.1], torso:[26,0,0], neck:[-15,0,0], arms:jumpArms.low }],
    [.82,{ hips:[0,.884,.079], arms:jumpArms.down }],
    [1,{ arms:jumpArms.down }],
  ],
} satisfies Clip


const squatRep = (bottom: Pose): Key[] => [[0,{}],...hold(.52,.6,bottom),[1,{}]]
const guard = { in:'chest', hand:[.055,1.32,.34], elbow:[.6,-1,-.2], twist:90 } satisfies Arm
const forward = { in:'world', dir:[.1,0,1], elbow:[1,-.2,0], bend:4, grip:0 } satisfies Arm
const stepBox = (h: number,z: number,d: number) => ({ kind:'box', material:'wood', pos:[0,h/2,z], size:[.62,h,d] } satisfies Prop)
const landSquat = (h: number,z: number,p: number,y: number,end: number): Pose => ({
  ...down([0,h,z],p,-p/2), arms:{ hand:[.048,y,end], elbow:[.65,-1,-.3], twist:90 },
  props:{ disc:{ pos:[0,y*.86+.006,end+.14*(1.85-end)], rot:[0,-90,-Math.atan2(y-.04,1.85-end)/deg] } },
})
const sissy = (a: number): Pose => {
  const b = a*1.7*deg
  return { ...down([0,.12+.4*Math.cos(b)+.42*Math.cos(a*deg),.13+.4*Math.sin(b)-.42*Math.sin(a*deg)],-a,a/2),
    legs:{ foot:[.13,0,.078], heel:40, knee:[.12,0,1] } }
}
const cossack = (side: number): Pose => ({
  ...down([side*.393,.405,-.105],28,-15),
  [side>0?'legR':'legL']:{ foot:[-side*.47,0,.08], knee:[-side*.7,1,.3], heel:-44, toeOut:53 } satisfies Leg,
})
const lunge = (side: number,cross: boolean,low: boolean): Pose => ({
  ...down([side*(cross ? .115 : .04),low ? .51 : .755,low ? -.13 : 0],cross ? (low ? 13 : 5) : (low ? 27 : 18),cross ? -5 : -13),
  [side>0?'legR':'legL']:{ foot:[side*(cross ? .23 : -.13),low ? 0 : .09,low ? -.64 : -.34], heel:low ? 72 : 42, knee:[-side*(cross ? .6 : .12),.1,1] } satisfies Leg,
})
const lunges = (cross: boolean): Key[] => [[0,{}],...[1,-1].flatMap((s,i): Key[] => [
  [.1+i*.5,lunge(s,cross,false),'in'],[.24+i*.5,lunge(s,cross,true),'out'],
  [.38+i*.5,lunge(s,cross,false),'in'],[.5+i*.5,{},'out'],
])]
const nordic = (a: number): Pose => ({
  hips:[0,.11+.422*Math.cos(a*deg),.422*Math.sin(a*deg)], torso:[a,0,0],
  legs:{ in:'world', dir:[0,-Math.cos(a*deg),-Math.sin(a*deg)], knee:[0,-Math.sin(a*deg),Math.cos(a*deg)], bend:90-a, ankle:60 },
})
const curlBall = (y: number,z: number,p: number,fy: number,fz: number,angle: number): Pose => ({
  hips:[0,y,z], torso:[p,0,0], legs:{ foot:[.09,fy,fz], knee:[.03,1,-.3], pitch:angle },
  props:{ ball:{ pos:[0,.28,fz+.045], rot:[(fz-.83)/.28/deg,0,0] } },
})
// Keep the ankle still while the ball of the foot pushes the sled along its rails.
const calfPress = (a: number): Pose => {
  const s = Math.sin(a*deg), c = Math.cos(a*deg)
  const foot = ankle(1).map((v,i) => v+.064*(c*U[i]-s*W[i]))
  return {
    legs:{ ...press(1).legs, foot:[.17,foot[1],foot[2]], pitch:-122+a, toeOut:0 },
    props:{ sled:{ pos:ankle(1).map((v,i) => v+(.047+.064*c+.125*s)*U[i]+.335*W[i]) as Vec3 } },
  }
}

export default {
  squat: {
    duration:3.2, view:58, props:[],
    base:{ arms:{ in:'world', dir:[.1,-.2,1], bend:0, elbow:[0,-1,0], twist:170, grip:0 }, legs:{ foot:[.15,0,.078], knee:[.45,0,1], toeOut:10 } },
    keys:[[0,{}], [.45,{ hips:[0,.42,-.12], torso:[28,0,0], neck:[-20,0,0] }], [.55,{ hips:[0,.42,-.12], torso:[28,0,0], neck:[-20,0,0] }], [1,{}]],
  },
  goblet: {
    duration: 3.2, view: 55,
    props: [{ kind:'kettlebell', in:'chest', pos:[0,1.31,.37] }],
    base: {
      arms: { in:'chest', hand:[.06,1.27,.37], elbow:[.35,-1,-.1], twist:90 },
      legs: { foot:[.15,0,.078], knee:[.45,0,1], toeOut:10 },
    },
    keys: [[0,{}], [.45,{ hips:[0,.42,-.12], torso:[28,0,0], neck:[-20,0,0] }], [.55,{ hips:[0,.42,-.12], torso:[28,0,0], neck:[-20,0,0] }], [1,{}]],
  },
  back_squat: { ...back, keys: [[0,{}], [.5,down([0,.42,-.04],34,-12)], [.58,down([0,.42,-.04],34,-12)], [1,{}]] },
  front_squat: { ...front, keys: [[0,{}], [.5,down([0,.42,-.06],24,-8)], [.58,down([0,.42,-.06],24,-8)], [1,{}]] },
  leg_press: legPress,
  hack_squat: hack,
  leg_extension: legExtension,
  leg_curl: seatedCurl,
  lying_curl: lyingCurl,
  seated_calf: calf,
  jump_squat: jump,
  smith_squat: { ...smith, keys: [[0,{}], [.5,down([0,.42,-.02],26,-8)], [.58,down([0,.42,-.02],26,-8)], [1,{}]] },
  box_squat: {
    ...back, view:62, props:[...back.props,stepBox(.37,-.18,.46)],
    base:{ ...back.base, torso:[17,0,0], neck:[-9,0,0] },
    keys:squatRep(down([0,.49,-.045],45,-23)),
  },
  sumo_squat: {
    duration:3.4, view:35, props:[{ kind:'dumbbell', at:'hands', rot:[0,0,90], r:.074 }],
    base:{ hips:[0,.84,.06], legs:{ foot:[.34,0,.08], knee:[.95,0,1], toeOut:35 },
      arms:{ in:'chest', hand:[.066,.88,.32], elbow:[1,0,-.4], twist:90 } },
    keys:squatRep({ ...down([0,.4,-.08],18,-10), arms:{ hand:[.066,.88,.33] } }),
  },
  overhead_squat: {
    duration:3.6, view:57, props:[{ kind:'barbell', at:'hands' }],
    base:{ ...stand, arms:{ in:'world', dir:[.72,1,0], bend:1, elbow:[.3,0,-1], thumb:[-1,0,0], shrug:10 } },
    keys:squatRep(down([0,.41,-.13],29,-14)),
  },
  zercher_squat: {
    duration:3.4, view:58, props:[{ kind:'barbell', in:'chest', pos:[0,1.18,.284] }],
    base:{ ...stand, arms:{ in:'chest', hand:[.06,1.38,.365], elbow:[.5,-1,.2], twist:40 } },
    keys:squatRep(down([0,.43,-.145],21,-10)),
  },
  landmine_squat: {
    duration:3.6, view:65,
    props:[{ kind:'box', pos:[0,.04,1.85], size:[.25,.08,.22] },
      { kind:'line', path:[[0,.04,1.85],'hands'], material:'steel', r:.016 }, { kind:'plate', id:'disc', r:.14 }],
    base:stand, keys:[[0,landSquat(.88,.06,9,1.29,.43)],...hold(.52,.6,landSquat(.43,-.22,21,.8,.13)),[1,landSquat(.88,.06,9,1.29,.43)]],
  },
  wall_sit: {
    duration:6.6, view:61, props:[{ kind:'box', size:[.94,1.8,.065], pos:[0,.9,-.16] }],
    base:{ hips:[0,.76,0], legs:{ foot:[.14,0,.42], knee:[.13,0,1] }, arms:guard },
    keys:[[0,{}],...hold(.22,.81,{ hips:[0,.47,0] }),[1,{}]],
  },
  sissy_squat: {
    duration:3.5, view:68, props:[], base:{ arms:forward },
    keys:[[0,sissy(0)],[.27,sissy(21),'in'],[.54,sissy(42),'out'],[.6,sissy(42)],[.8,sissy(21),'in'],[1,sissy(0),'out']],
  },
  pistol_squat: {
    duration:3.8, view:63, props:[],
    base:{ arms:forward, hips:[.08,.88,.08], legL:{ foot:[.16,0,.08], knee:[.16,0,1] },
      legR:{ in:'world', dir:[-.1,-.6,1], knee:[0,1,.6], bend:3 } },
    keys:squatRep({ ...down([.15,.315,-.09],36,-21), legR:{ dir:[-.1,.04,1], knee:[0,1,0] } }),
  },
  cossack_squat: {
    duration:5.8, view:22, props:[], base:{ arms:guard, hips:[0,.78,.08], legs:{ foot:[.47,0,.08], knee:[.75,0,1], toeOut:29 } },
    keys:[[0,{}],[.26,cossack(1)],[.5,{}],[.76,cossack(-1)],[1,{}]],
  },
  curtsy_lunge: {
    duration:6, view:144, props:[], base:{ arms:guard, legs:{ foot:[.13,0,.08], knee:[.15,0,1] } }, keys:lunges(true),
  },
  barbell_lunge: {
    ...back, duration:6, base:{ torso:[16,0,0], neck:[-9,0,0], arms:back.base.arms, legs:{ foot:[.13,0,.08], knee:[.15,0,1] } }, keys:lunges(false),
  },
  box_jump: {
    duration:4.6, view:65, props:[stepBox(.32,.68,.6)], base:stand,
    keys:[
      [0,{ arms:jumpArms.down }],[.16,{ ...down([0,.49,-.13],34,-24), arms:jumpArms.back }],
      [.24,{ ...down([0,.91,.21],13,-9), arms:jumpArms.fwd, legs:{ heel:34 } },'in'],
      [.31,{ hips:[0,1.18,.4], arms:jumpArms.up, legs:{ foot:[.15,.45,.36], pitch:12 } },'out'],
      [.37,{ ...down([0,1.08,.57],15,-10), arms:jumpArms.fwd, legs:{ foot:[.15,.32,.64] } },'in'],
      [.44,{ ...down([0,.88,.49],27,-15), arms:jumpArms.low, legs:{ foot:[.15,.32,.64] } },'out'],
      [.58,{ hips:[0,1.2,.64], arms:jumpArms.down, legs:{ foot:[.15,.32,.64] } }],
      [.7,{ arms:armsAt([.6,-1,0],[0,0,-1]), hips:[-.08,1.11,.54], legR:{ foot:[-.15,.32,.64] }, legL:{ foot:[.15,.39,.26] } }],
      [.81,{ arms:armsAt([.6,-1,0],[0,0,-1]), ...down([-.07,.84,.34],19,-10), legR:{ foot:[-.15,.32,.64] }, legL:{ foot:[.15,0,.08], heel:25 } }],
      [.91,{ arms:armsAt([.48,-1,0],[0,0,-1]), hips:[.06,.85,.12], legR:{ foot:[-.15,.33,.21] } }],[1,{ arms:jumpArms.down }],
    ],
  },
  nordic_curl: {
    duration:4.6, view:117, props:[{ kind:'pad', pos:[0,.025,-.17], size:[.41,.05,.68] },
      { kind:'roller', pos:[0,.2,-.335], r:.054, length:.45 },
      ...[-.22,.22].map((x): Prop => ({ kind:'tube', path:[[x,0,-.335],[x,.2,-.335]], r:.02 }))],
    base:{ arms:guard }, keys:[[0,nordic(0)],[.32,nordic(32),'in'],[.65,nordic(64),'out'],[.82,nordic(32),'in'],[1,nordic(0),'out']],
  },
  ball_leg_curl: {
    duration:3.8, view:117, props:[{ kind:'ball', id:'ball', r:.28 }],
    base:{ neck:[42,0,0], arms:plantedHand(.46,-.027,[1,-.32,-.5],[.7,1]) },
    keys:pressKeys(curlBall(.49,-.095,-131,.56,.29,-40),curlBall(.32,0,-113,.6,.83,-112)),
  },
  single_rdl: {
    duration:3.8, view:124, props:[{ kind:'kettlebell', at:'handR', r:.079 }],
    base:{ hips:[.065,.88,.08], legL:{ foot:[.15,0,.08], knee:[.12,0,1] },
      legR:{ dir:[-.09,-1,-.14], knee:[0,0,1], bend:24 },
      armR:{ in:'world', dir:[.1,-1,.32], bend:4, elbow:[0,0,-1], thumb:[1,0,0] },
      armL:{ dir:[.6,-1,0], elbow:[0,0,-1], bend:6, grip:0 } },
    keys:squatRep({ ...down([.12,.82,-.13],71,-6), armR:{ dir:[.1,-1,-.12] }, armL:{ dir:[1,-.1,0] } }),
  },
  leg_press_calf: { ...legPress, duration:2.9, view:70, keys:pressKeys(calfPress(25),calfPress(-13)) },
  single_calf_raise: {
    duration:3.1, view:132, props:[stepBox(.17,.29,.25),{ kind:'tube', path:[[-.24,0,.44],[-.24,1.53,.44]], r:.016 }],
    base:{ armL:jumpArms.down, armR:{ hand:[-.24,1.38,.44], elbow:[-.6,-1,0], twist:90 },
      legL:{ foot:[.14,.17,.08], knee:[.05,0,1] }, legR:{ dir:[-.15,-1,0], knee:[0,0,1], bend:53 } },
    keys:pressKeys<Pose>({ hips:[.05,1.102,.14], legL:{ heel:39 } },{ hips:[.05,1.019,.06], legL:{ foot:[.14,.14,.08], pitch:-16 } }),
  },
} satisfies Clips
