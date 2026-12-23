import { plantedHand } from './plantedHand.ts'
import type { Arm, Clip, Clips, Key, Leg, Pose, Prop, Vec3 } from '../types.ts'

// Supine on the floor: hip joint .11 above the floor, head toward -z, knees bent, feet flat.
const SUP: Pose = { hips:[0,.11,0], torso:[-90,0,0], neck:[-7,0,0], legs:{ foot:[.1,0,.4], knee:[.1,1,.3] } }
// Arms crossed over the chest, each fist on the opposite shoulder.
const CROSS: Pose = {
  armL: { in:'chest', hand:[-.09,1.36,.25], elbow:[.6,-.3,.8], twist:90, grip:.6 },
  armR: { in:'chest', hand:[.09,1.28,.29], elbow:[-.6,-.3,.8], twist:90, grip:.6 },
}
// Fingertips behind the ears, elbows wide.
const EARS: Pose = { arms:{ in:'head', hand:[.12,1.58,.0], elbow:[1,.4,.1], twist:90, grip:.4 } }

// Bicycle legs in hips space: knee drawn toward the chest, other leg reaching long and low.
const TUCK_L: Leg = { dir:[.08,.55,.8], bend:115, knee:[0,.8,-.55] }, TUCK_R: Leg = { dir:[-.08,.55,.8], bend:115, knee:[0,.8,-.55] }
const REACH_L: Leg = { dir:[.05,-.98,.2], bend:5, knee:[0,0,1] }, REACH_R: Leg = { dir:[-.05,-.98,.2], bend:5, knee:[0,0,1] }

const TOE_PLANK: Leg = { foot:[.08,.05,-.995], knee:[0,-1,0], heel:80 }
const KNEE_PLANK: Leg = { foot:[.08,.02,-.89], knee:[0,-1,0], heel:80 }

// Lying on the left side, body along x (head toward +x), chest facing +z. Feet stay planted at the same
// spot while the pelvis and trunk move, so each leg is solved from its hip joint to the fixed ankle.
const ANKLE = { L:[-.83,.13], R:[-.82,.235] }
function sideLeg(hx: number, hy: number, roll: number, side: 'L' | 'R'): Leg {
  const r = roll * Math.PI / 180, s = side === 'L' ? 1 : -1
  const dx = ANKLE[side][0] - (hx + s * .087 * Math.cos(r)), dy = ANKLE[side][1] - (hy - s * .087 * Math.sin(r))
  const d = Math.min(Math.hypot(dx, dy), .81), a = .422, b = .399
  const alpha = Math.acos((a*a + d*d - b*b) / (2*a*d)), flex = Math.PI - Math.acos((a*a + b*b - d*d) / (2*a*b))
  const c = [dx / Math.hypot(dx, dy), dy / Math.hypot(dx, dy)]
  return { in:'world', dir:[c[0]*Math.cos(alpha), c[1]*Math.cos(alpha), Math.sin(alpha)], bend:flex*180/Math.PI, knee:[0,0,1] }
}
const sideKey = (hx: number, hy: number, roll: number): Pose => ({ hips:[hx,hy,0], torso:[0,0,roll], legL:sideLeg(hx,hy,roll,'L'), legR:sideLeg(hx,hy,roll,'R') })

// Pallof: both fists together at the sternum.
const HOLD_L: Arm = { in:'chest', hand:[.045,1.26,.29], elbow:[.8,-1,-.3], twist:90 }, HOLD_R: Arm = { in:'chest', hand:[-.045,1.26,.29], elbow:[-.8,-1,-.3], twist:90 }

// Ab wheel: knees stay planted at z -.2; the thigh swings forward through angle th from vertical, so the
// hips, trunk pitch and the wheel (hands on the floor) roll out together. The shin lies on the floor.
function rollKey(th: number, pitch: number, hz: number, hint: Vec3, flex: number): Pose {
  const t = th * Math.PI / 180, dy = -.422 * Math.cos(t), dz = -.422 * Math.sin(t), L = Math.hypot(0, dy, dz)
  const shin = [0, .02, -1], dot = (dy * shin[1] + dz * shin[2]) / (L * Math.hypot(...shin))
  const leg: Leg = { in:'world', dir:[0, dy, dz], bend:Math.acos(dot) * 180 / Math.PI, knee:[0, -Math.sin(t), Math.cos(t)], ankle:60 }
  return {
    hips:[0, .065 - dy, -.2 - dz], torso:[pitch,0,0], spine:[flex,0,0],
    armL: { hand:[.15,.09,hz], elbow:hint, thumb:[-1,0,0] },
    armR: { hand:[-.15,.09,hz], elbow:[-hint[0],hint[1],hint[2]], thumb:[1,0,0] },
    legL: leg, legR: { ...leg, dir:[0, dy, dz] },
  }
}


const crunchRep = (peak: Pose): Key[] => [[0,{}],[.4,peak],[.49,peak],[1,{}]]
const alternate = (left: Pose, right: Pose): Key[] => [[0,{}],[.2,left],[.28,left],[.5,{}],[.7,right],[.78,right],[1,{}]]
const longLeg = (angle: number, x=.025): Leg => {
  const a = angle*Math.PI/180
  return { dir:[x,-Math.cos(a),Math.sin(a)], knee:[0,Math.sin(a),Math.cos(a)], bend:3, ankle:22 }
}
const floorArms = plantedHand(.24,.04,[.5,0,-1],[.14,1])
const reach: Arm = { dir:[.04,.98,.2], elbow:[1,0,0], bend:4, grip:0, twist:90 }
const hang = {
  duration:3.6, view:68, props:[{ kind:'pullup', height:2.13, width:1.1, pos:[0,0,0] }],
  base:{ hips:[0,1.04,0], arms:{ hand:[.29,2.13,0], elbow:[.6,0,-1], thumb:[-1,0,0], shrug:8 }, legs:longLeg(5) },
} satisfies Omit<Clip, 'keys'>
const handsDown = plantedHand(.2,.59,[.4,0,-1])
const bird = (side: number): Pose => ({
  [side>0?'armL':'armR']:{ hand:[side*.18,.6,1.07], fingers:[0,0,1], elbow:[side,0,-.3] },
  [side>0?'legR':'legL']:{ dir:[0,0,-1], knee:[0,-1,0], bend:3, ankle:40 },
})
const chop = (turn: number, y: number, z: number): Pose => ({
  spine:[6,0,turn], arms:{ in:'chest', hand:[.05,y,z], elbow:[.2,-1,-.3], twist:90 },
})
// The bar is rigid: its end travels on a sphere around the floor pivot.
const sweep = (side: number): Pose => {
  const d = [side*.405,1.39-.33*Math.abs(side)**1.5,-1.34-.31*Math.abs(side)**1.5]
  const point = (far: number) => [0,.04,2].map((n,k) => n+far*d[k]/Math.hypot(...d)) as Vec3
  const [x,y,z] = point(1.96)
  return { spine:[6,0,side*42], arms:{ elbow:[.8,-1,-.3], twist:90 },
    armL:{ hand:[x+.05,y,z] }, armR:{ hand:[x-.05,y,z] },
    props:{ disc:{ pos:point(1.725), rot:[0,-90-Math.atan2(d[0],-d[2])*180/Math.PI,-Math.atan2(d[1],Math.hypot(d[0],d[2]))*180/Math.PI] } } }
}

export default {
  sit_up: {
    duration: 3.6, view: 80, props: [],
    base: { ...SUP, ...CROSS },
    keys: [[0,{}],
      [.45,{ torso:[-38,0,0], spine:[50,0,0], neck:[-10,0,0], hips:[0,.11,-.02] }],
      [.52,{ torso:[-38,0,0], spine:[50,0,0], neck:[-10,0,0], hips:[0,.11,-.02] }],
      [1,{}]],
  },
  crunch: {
    duration: 3.2, view: 80, props: [],
    base: { ...SUP, ...CROSS },
    keys: [[0,{}], [.4,{ spine:[36,0,0], neck:[-8,0,0], torso:[-94,0,0] }], [.5,{ spine:[36,0,0], neck:[-8,0,0], torso:[-94,0,0] }], [1,{}]],
  },
  reverse_crunch: {
    duration: 3.6, view: 80, props: [],
    base: {
      hips:[0,.118,0], torso:[-90,0,0],
      arms: floorArms,
      legs: { in:'hips', dir:[.08,0,1], bend:90, knee:[0,1,0] },
    },
    keys: [[0,{}],
      [.45,{ hips:[0,.26,-.025], torso:[-126,0,0], spine:[38,0,0], legs:{ dir:[.08,.5,.85], bend:105 } }],
      [.52,{ hips:[0,.26,-.025], torso:[-126,0,0], spine:[38,0,0], legs:{ dir:[.08,.5,.85], bend:105 } }],
      [1,{}]],
  },
  bicycle: {
    duration: 6, view: 60, props: [],
    base: { hips:[0,.118,0], torso:[-90,0,0], neck:[8,0,0], ...EARS, legs:{ in:'hips', dir:[.08,0,1], bend:90, knee:[0,1,0] } },
    keys: [[0,{}],
      [.22,{ spine:[36,0,34], neck:[-6,0,0], legL:TUCK_L, legR:REACH_R }],
      [.5,{ spine:[36,0,0], neck:[-6,0,0] }],
      [.78,{ spine:[36,0,-34], neck:[-6,0,0], legR:TUCK_R, legL:REACH_L }],
      [1,{}]],
  },
  dead_bug: {
    duration: 6.4, view: 60, props: [],
    base: {
      hips:[0,.118,0], torso:[-90,0,0],
      arms: { hand:[.17,.66,-.5], elbow:[1,0,0], twist:90, grip:.3 },
      legs: { in:'hips', dir:[.08,0,1], bend:90, knee:[0,1,0] },
    },
    keys: [[0,{}],
      [.2,{ armL:{ hand:[.17,.3,-1.05], elbow:[1,0,0], twist:90, grip:.3 }, legR:{ dir:[-.05,-.98,.2], bend:5, knee:[0,0,1] } }],
      [.28,{ armL:{ hand:[.17,.3,-1.05], elbow:[1,0,0], twist:90, grip:.3 }, legR:{ dir:[-.05,-.98,.2], bend:5, knee:[0,0,1] } }],
      [.5,{}],
      [.7,{ armR:{ hand:[-.17,.3,-1.05], elbow:[-1,0,0], twist:90, grip:.3 }, legL:{ dir:[.05,-.98,.2], bend:5, knee:[0,0,1] } }],
      [.78,{ armR:{ hand:[-.17,.3,-1.05], elbow:[-1,0,0], twist:90, grip:.3 }, legL:{ dir:[.05,-.98,.2], bend:5, knee:[0,0,1] } }],
      [1,{}]],
  },
  plank: {
    duration: 8.4, view: 70, props: [],
    base: {
      torso:[86.5,0,0], neck:[-12,0,0],
      arms: plantedHand(.15,.76,[.2,-.5,-.8]),
    },
    keys: [
      [0, { hips:[0,.315,-.05], torso:[88.5,0,0], legs:KNEE_PLANK }],
      [.2, { hips:[0,.275,-.05], legs:TOE_PLANK }],
      [.35, { hips:[0,.282,-.05], torso:[87.5,0,0], legs:TOE_PLANK }],
      [.5, { hips:[0,.275,-.05], legs:TOE_PLANK }],
      [.65, { hips:[0,.282,-.05], torso:[87.5,0,0], legs:TOE_PLANK }],
      [.8, { hips:[0,.275,-.05], legs:TOE_PLANK }],
      [1, { hips:[0,.315,-.05], torso:[88.5,0,0], legs:KNEE_PLANK }],
    ],
  },
  side_plank: {
    duration: 8.4, view: 15, props: [],
    base: {
      armL: plantedHand(.49,.29,[0,-1,-.4]),
      armR: { hand:[.5,1.1,.0], elbow:[0,0,1], twist:90, grip:.3 },
    },
    keys: [
      [0, sideKey(.04,.17,55)],
      [.2, sideKey(-.05,.35,78)],
      [.35, sideKey(-.05,.356,78)],
      [.5, sideKey(-.05,.35,78)],
      [.65, sideKey(-.05,.356,78)],
      [.8, sideKey(-.05,.35,78)],
      [1, sideKey(.04,.17,55)],
    ],
  },
  cable_crunch: {
    duration: 3.6, view: 55,
    props: [
      { kind:'tower', pos:[0,0,.45], rot:[0,180,0], height:2, pulley:1.95 },
      { kind:'line', path:[[.0,1.95,.45],'handL'], material:'rope', r:.012 },
      { kind:'line', path:[[.0,1.95,.45],'handR'], material:'rope', r:.012 },
    ],
    base: {
      hips:[0,.44,-.06], torso:[8,0,0],
      arms: { in:'head', hand:[.1,1.6,.0], elbow:[.5,-.3,-1], twist:90, grip:.8 },
      legs: { foot:[.1,.02,-.43], knee:[0,-1,0], heel:80 },
    },
    keys: [[0,{}],
      [.45,{ torso:[18,0,0], spine:[52,0,0], neck:[-4,0,0] }],
      [.55,{ torso:[18,0,0], spine:[52,0,0], neck:[-4,0,0] }],
      [1,{}]],
  },
  russian_twist: {
    duration: 5.6, view: 40,
    props: [{ kind:'ball', in:'chest', pos:[0,1.2,.39], r:.14 }],
    base: {
      hips:[0,.1,0], torso:[-36,0,0], neck:[24,0,0], spine:[0,0,0],
      armL: { in:'chest', hand:[.12,1.2,.36], elbow:[.8,-.4,-.2], fingers:[0,-.3,1], palm:[-1,0,0], grip:.2 },
      armR: { in:'chest', hand:[-.12,1.2,.36], elbow:[-.8,-.4,-.2], fingers:[0,-.3,1], palm:[1,0,0], grip:.2 },
      legs: { foot:[.1,0,.5], knee:[0,1,.2] },
    },
    keys: [[0,{}],
      [.22,{ spine:[0,0,42] }],
      [.28,{ spine:[0,0,42] }],
      [.5,{}, 'in'],
      [.72,{ spine:[0,0,-42] }, 'out'],
      [.78,{ spine:[0,0,-42] }],
      [1,{}]],
  },
  pallof: {
    duration: 4.6, view: 35,
    props: [
      { kind:'tube', path:[[1.2,0,.2],[1.2,1.45,.2]], r:.03 },
      { kind:'box', size:[.4,.04,.4], material:'steel', pos:[1.2,.02,.2] },
      { kind:'line', path:[[1.2,1.28,.2],'hands'], material:'band', r:.01 },
    ],
    base: {
      hips:[0,.87,.07],
      legs: { foot:[.16,0,.08], knee:[0,0,1] },
      neck:[0,0,0],
    },
    keys: [
      [0, { armL:HOLD_L, armR:HOLD_R }],
      [.4, { armL:{ ...HOLD_L, hand:[.045,1.3,.62] }, armR:{ ...HOLD_R, hand:[-.045,1.3,.62] } }],
      [.6, { armL:{ ...HOLD_L, hand:[.045,1.3,.62] }, armR:{ ...HOLD_R, hand:[-.045,1.3,.62] } }],
      [1, { armL:HOLD_L, armR:HOLD_R }],
    ],
  },
  rollout: {
    duration: 5.6, view: 70,
    props: [{ kind:'wheel', at:'hands' }],
    base: { neck:[-18,0,0] },
    keys: [
      [0, rollKey(0, 70, .46, [.5,0,-1], 10)],
      [.25, rollKey(40, 80, 1.045, [.45,.2,-.7], 10), 'out'],
      [.44, rollKey(72, 84, 1.29, [.3,.9,-.3], 8)],
      [.54, rollKey(72, 84, 1.29, [.3,.9,-.3], 8)],
      [.78, rollKey(40, 80, 1.045, [.45,.2,-.7], 10), 'in'],
      [1, rollKey(0, 70, .46, [.5,0,-1], 10)],
    ],
  },
  hanging_raise: {
    duration: 4.4, view: 60,
    props: [{ kind:'pullup', pos:[0,0,.1], height:2.1, width:1.1 }],
    base: {
      hips:[0,1.05,.12], torso:[-6,0,0], neck:[-6,0,0],
      arms: { hand:[.3,2.1,.1], elbow:[.6,-.2,-1], thumb:[-1,0,0], protract:6 },
      legs: { foot:[.1,.24,-.06], knee:[.1,0,1], toeOut:8, pitch:25 },
    },
    keys: [[0,{}],
      [.42,{ torso:[-24,0,0], spine:[18,0,0], legs:{ foot:[.1,.86,.3], knee:[.1,.5,1], toeOut:8, pitch:25 } }],
      [.54,{ torso:[-24,0,0], spine:[18,0,0], legs:{ foot:[.1,.86,.3], knee:[.1,.5,1], toeOut:8, pitch:25 } }],
      [1,{}]],
  },
  toe_touch: {
    duration:2.8, view:72, props:[],
    base:{ ...SUP, legs:longLeg(92), arms:{ ...reach, dir:[0,-.2,1] } },
    keys:crunchRep({ spine:[50,0,0], arms:{ dir:[0,.44,1] } }),
  },
  heel_tap: {
    duration:3.6, view:26, props:[],
    base:{ ...SUP, spine:[20,0,0], legs:{ foot:[.2,0,.19], knee:[.1,1,.3] },
      arms:{ hand:[.31,.11,-.06], elbow:[1,.3,0], grip:0, twist:90 } },
    keys:alternate({ spine:[20,24,0], armL:{ hand:[.22,.09,.15] } },
      { spine:[20,-24,0], armR:{ hand:[-.22,.09,.15] } }),
  },
  ball_crunch: {
    duration:3.2, view:68, props:[{ kind:'ball', r:.28, pos:[0,.28,-.23] }],
    base:{ ...EARS, hips:[0,.59,0], torso:[-63,0,0], spine:[-35,0,0], legs:{ foot:[.2,0,.46], knee:[.3,1,.5] } },
    keys:crunchRep({ spine:[36,0,0] }),
  },
  decline_sit_up: {
    duration:3.8, view:66,
    props:[
      { kind:'pad', size:[.35,.08,1.31], pos:[0,.41,-.25], rot:[-16,0,0] },
      { kind:'roller', pos:[0,.554,.34], length:.42, r:.055 },
      { kind:'roller', pos:[0,.4,.644], length:.42, r:.05 },
      { kind:'tube', path:[[0,.02,-.8],[0,.2,-.8],[0,.54,.42],[0,.554,.34],[0,.4,.644],[0,.02,.63]], r:.033 },
      ...[-.8,.63].map((z): Prop => ({ kind:'bar', pos:[0,.03,z], length:.55, r:.03 })),
    ],
    base:{ ...CROSS, hips:[0,.642,0], torso:[-106,0,0], legs:{ foot:[.12,.26,.54], knee:[.05,1,.9], pitch:15 } },
    keys:crunchRep({ torso:[-30,0,0], spine:[42,0,0] }),
  },
  v_up: {
    duration:3.3, view:73, props:[], base:{ ...SUP, arms:reach, legs:longLeg(4) },
    keys:crunchRep({ hips:[0,.13,0], torso:[-51,0,0], spine:[35,0,0], arms:{ dir:[0,.32,1] }, legs:longLeg(108) }),
  },
  leg_raise: {
    duration:3.4, view:64, props:[], base:{ ...SUP, arms:floorArms, legs:longLeg(7) },
    keys:crunchRep({ legs:longLeg(92) }),
  },
  flutter_kick: {
    duration:2.6, view:58, props:[], base:{ ...SUP, legs:longLeg(7), arms:floorArms, spine:[16,0,0] },
    keys:[0,.25,.5,.75,1].map((t,i) => [t,{ legL:longLeg(i%2?7:26), legR:longLeg(i%2?26:7,-.025) }]),
  },
  hollow_rock: {
    duration:2.5, view:74, props:[], base:{ ...SUP, arms:reach, legs:longLeg(22), spine:[32,0,0] },
    keys:[[0,{ torso:[-101,0,0], hips:[0,.138,0] }],[.5,{ torso:[-80,0,0] }],[1,{ torso:[-101,0,0], hips:[0,.138,0] }]],
  },
  hanging_leg_raise: {
    ...hang, keys:crunchRep({ torso:[-14,0,0], spine:[12,0,0], hips:[0,1.06,.06], legs:longLeg(85) }),
  },
  toes_to_bar: {
    ...hang, duration:4.4,
    keys:crunchRep({ hips:[0,1.33,.43], torso:[-69,0,0], spine:[32,0,0], neck:[15,0,0], legs:longLeg(132) }),
  },
  captains_chair: {
    duration:3.4, view:56,
    props:[
      { kind:'pad', size:[.42,.58,.08], pos:[0,1.26,-.17] },
      ...[-.27,.27].flatMap((x): Prop[] => [
        { kind:'pad', size:[.16,.075,.37], pos:[x,1.17,.08] },
        { kind:'tube', path:[[x,.03,.4],[x,.03,-.25],[x,1.43,-.25],[0,1.43,-.25]], r:.033 },
        { kind:'tube', path:[[x,1.1,-.25],[x,1.1,.33],[x,1.34,.33]], r:.016 },
      ]),
    ],
    base:{ hips:[0,1,0], arms:{ hand:[.27,1.24,.33], elbow:[.5,-1,-1], twist:90 }, legs:longLeg(2) },
    keys:crunchRep({ legs:{ dir:[.08,.45,1], knee:[0,1,-.45], bend:112 }, spine:[9,0,0] }),
  },
  bird_dog: {
    duration:6.2, view:123, props:[],
    base:{ hips:[0,.485,0], torso:[86,0,0], arms:handsDown, legs:{ in:'world', dir:[0,-1,.06], knee:[0,0,1], bend:92, ankle:62 } },
    keys:alternate(bird(1),bird(-1)),
  },
  shoulder_tap: {
    duration:4, view:37, props:[],
    base:{ hips:[0,.39,0], torso:[75.5,0,0], arms:handsDown, legs:{ foot:[.24,.005,-.891], heel:78, knee:[0,-1,.3] } },
    keys:alternate({ armL:{ ...CROSS.armL, hand:[-.075,1.41,.225], fingers:[-1,0,0], palm:[0,0,-1], grip:0 } },{ armR:{ ...CROSS.armR, hand:[.075,1.41,.225], fingers:[1,0,0], palm:[0,0,-1], grip:0 } }),
  },
  side_bend: {
    duration:3.2, view:25, props:[{ kind:'dumbbell', at:'handL' }],
    base:{ hips:[0,.875,.08], legs:{ foot:[.17,0,.08] }, armR:{ ...EARS.arms, hand:[-.12,1.58,0], elbow:[-1,.4,.1] },
      armL:{ in:'world', dir:[.21,-1,0], elbow:[0,0,-1], bend:4, twist:90 } },
    keys:[[0,{}],[.54,{ spine:[0,34,0] }],[1,{}]],
  },
  woodchop: {
    duration:3.6, view:26,
    props:[{ kind:'tower', pos:[-1.13,0,.62], rot:[0,90,0], pulley:2.1 },
      { kind:'line', path:[[-1.13,2.1,.62],'hands'] }, { kind:'bar', at:'hands', length:.22 }],
    base:{ hips:[0,.845,.06], legs:{ foot:[.24,0,.08], knee:[.35,0,1] } },
    keys:[[0,chop(-44,1.7,.52)],[.41,chop(44,.99,.47)],[.48,chop(44,.99,.47)],[1,chop(-44,1.7,.52)]],
  },
  landmine_twist: {
    duration:4.8, view:30,
    props:[{ kind:'line', path:[[0,.04,2],'hands'], material:'steel', r:.016 },
      { kind:'plate', id:'disc', r:.14 }, { kind:'box', size:[.25,.08,.2], pos:[0,.04,2] }],
    base:{ hips:[0,.86,.07], legs:{ foot:[.22,0,.08], knee:[.3,0,1] } },
    keys:Array.from({ length:25 },(_,i) => [i/24,sweep(Math.sin(i/12*Math.PI)),'linear']),
  },
} satisfies Clips
