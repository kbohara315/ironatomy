import { plantedHand } from './plantedHand.ts'
import type { Arm, Clip, Clips, Key, Leg, LinePoint, Placement, Pose, Prop, Space, Vec3 } from '../types.ts'

type Footed = Leg & { foot: Vec3 }
// Shared pieces. s = +1 for the figure's left side, -1 for the right.
const limb = (s: number, v: Leg): Pose => (s > 0 ? { legL: v } : { legR: v })
const LEG: Footed = { foot:[.09,0,.078], knee:[.1,0,1] }
const sideLegs = (s: number, v: Footed) => ({ ...limb(s, { ...v, foot: [s * v.foot[0], v.foot[1], v.foot[2]] }) })
// Two half cycles (left then right) from one list of [u, poseFn(s), ease] with u 0..1.
const alternate = (f: (s: number) => Key[]): Key[] => [
  ...f(1).map(([u, p, e]): Key => [u * .5, p, e]),
  ...f(-1).filter(k => k[0] > 0).map(([u, p, e]): Key => [.5 + u * .5, p, e]),
]
const HANG: Arm = { in:'hips', hand:[.31,.83,.09], elbow:[1,-.3,-.4], twist:90 }
const HIPS_ARMS: Arm = { in:'hips', hand:[.2,.95,.07], elbow:[1,0,-.3], grip:.5, twist:60 }
const DB: Prop[] = [{ kind:'dumbbell', at:'handL' }, { kind:'dumbbell', at:'handR' }]

// Seated hip machine: pads on the inner (adduction) or outer (abduction) thighs, thigh yaw A degrees from straight ahead.
const SEATED: Pose = { hips:[0,.585,0], neck:[0,0,0] }
const padPose = (s: number, A: number, off: number): Required<Placement> => {
  const a = A * Math.PI / 180, d = [s * Math.sin(a), -.18, Math.cos(a)], n = Math.hypot(...d)
  return { pos:[s * .087 + .28 * d[0] / n + s * off * Math.cos(a), .56, .28 * d[2] / n - off * Math.sin(a)], rot:[0, s * A, 0] }
}
const hipMachine = (off: number, A0: number, A1: number): Clip => {
  const pose = (A: number): Pose => ({
    ...SEATED,
    legL: { dir:[Math.sin(A * Math.PI / 180), -.18, Math.cos(A * Math.PI / 180)], bend:85, knee:[0,1,0] },
    legR: { dir:[-Math.sin(A * Math.PI / 180), -.18, Math.cos(A * Math.PI / 180)], bend:85, knee:[0,1,0] },
    props: { padL: padPose(1, A, off), padR: padPose(-1, A, off) },
  })
  const [p0, p1] = [pose(A0), pose(A1)]
  const arm: Arm = { hand:[.31,.68,-.03], elbow:[1,-.3,-.5], twist:90 }
  return {
    duration: 3.4, view: 40,
    props: [
      { kind:'pad', pos:[0,.4,.04], size:[.36,.1,.47] },
      { kind:'pad', pos:[0,.82,-.17], size:[.4,.55,.09] },
      { kind:'box', pos:[0,.18,-.2], size:[.14,.36,.14], material:'frame' },
      { kind:'tube', path:[[.5,0,-.26],[.5,.72,-.26],[.31,.68,-.1],[.31,.68,.05]], r:.015 },
      { kind:'tube', path:[[-.5,0,-.26],[-.5,.72,-.26],[-.31,.68,-.1],[-.31,.68,.05]], r:.015 },
      { kind:'pad', id:'padL', size:[.04,.12,.26], ...padPose(1, A0, off) },
      { kind:'pad', id:'padR', size:[.04,.12,.26], ...padPose(-1, A0, off) },
      { kind:'line', path:[{ id:'padL', pos:[0,-.06,-.12] }, [0.09,.3,.06], [0.5,.3,-.26]], r:.02, material:'cable' },
      { kind:'line', path:[{ id:'padR', pos:[0,-.06,-.12] }, [-0.09,.3,.06], [-0.5,.3,-.26]], r:.02, material:'cable' },
    ],
    base: { arms: arm },
    keys: [[0, p0], [.17, pose((A0 + A1) / 2)], [.34, p1], [.46, p1], [.73, pose((A0 + A1) / 2)], [1, p0]],
  }
}

const sides = [1,-1]
const stance: Leg = { foot:[.15,0,.078], knee:[.35,0,1], toeOut:8 }
// Lifts from the floor keep the head in line with the back (neck = -.2 x torso pitch); other hinges look further ahead.
const hinge = (y: number, z: number, pitch: number, look=.4): Pose => ({ hips:[0,y,z], torso:[pitch,0,0], neck:[-pitch*look,0,0] })
const pull = (x: number, y: number, z: number, elbow: Vec3=[.4,0,-1], twist=90): Arm => ({ hand:[x,y,z], elbow, twist })
const ball: Prop = { kind:'ball', id:'ball', r:.135 }
const toss = (y: number, z: number, handY=y, handZ=z): Pose => ({
  props:{ ball:{ pos:[0,y,z] } },
  arms:{ hand:[.155,handY,handZ], elbow:[.6,-1,-.4], twist:90, grip:.18 },
})

export default {
  lunge: {
    duration: 6, view: 60,
    props: [],
    base: { arms: HIPS_ARMS, legs: { ...LEG } },
    keys: alternate(s => {
      const lead = (v: Footed) => sideLegs(s, v)
      const rear = (v: Footed) => sideLegs(-s, v)
      return [
        [0, {}],
        [.12, { hips:[0,.884,.12], ...lead({ foot:[.17,.14,.45], knee:[.16,.3,1] }) }, 'in'],
        [.24, { hips:[0,.74,.4], ...lead({ foot:[.17,0,.82], knee:[.16,0,1], heel:-4 }), ...rear({ foot:[.17,0,.078], heel:20, knee:[.16,0,1] }) }, 'out'],
        [.5, { hips:[0,.57,.4], ...lead({ foot:[.17,0,.82], knee:[.1,0,1] }), ...rear({ foot:[.17,0,.078], heel:70, knee:[.1,-.3,1] }) }],
        [.6, { hips:[0,.57,.4], ...lead({ foot:[.17,0,.82], knee:[.1,0,1] }), ...rear({ foot:[.17,0,.078], heel:70, knee:[.1,-.3,1] }) }],
        [.76, { hips:[0,.74,.3], ...lead({ foot:[.17,.03,.66], knee:[.16,0,1], heel:-10 }), ...rear({ foot:[.17,0,.078], heel:35, knee:[.16,-.2,1] }) }],
        [.88, { hips:[0,.88,.15], ...lead({ foot:[.17,.1,.5], knee:[.16,.3,1] }) }, 'out'],
        [1, {}],
      ]
    }),
  },
  reverse_lunge: {
    duration: 6, view: 55,
    props: DB,
    base: { arms: { ...HANG, hand:[.33,.83,.09] }, legs: { ...LEG } },
    keys: alternate(s => {
      const step = (v: Footed) => sideLegs(s, v)
      const front = (v: Footed) => sideLegs(-s, v)
      const plant = front({ foot:[.09,0,.078], knee:[.12,0,1] })
      return [
        [0, {}],
        [.14, { hips:[0,.884,.04], ...step({ foot:[.09,.16,-.3], knee:[.1,-.3,1], heel:30 }) }, 'in'],
        [.3, { hips:[0,.66,-.12], ...step({ foot:[.09,0,-.7], knee:[.1,-.3,1], heel:55 }), ...plant }, 'out'],
        [.5, { hips:[0,.52,-.2], torso:[8,0,0], ...step({ foot:[.09,0,-.7], knee:[.1,-.5,1], heel:55 }), ...plant }],
        [.58, { hips:[0,.52,-.2], torso:[8,0,0], ...step({ foot:[.09,0,-.7], knee:[.1,-.5,1], heel:55 }), ...plant }],
        [.76, { hips:[0,.72,-.14], torso:[5,0,0], ...step({ foot:[.09,.04,-.6], knee:[.1,-.5,1], heel:50 }), ...plant }],
        [.9, { hips:[0,.87,.0], ...step({ foot:[.09,.1,-.25], knee:[.1,-.3,1], heel:20 }) }, 'out'],
        [1, {}],
      ]
    }),
  },
  split_squat: (() => {
    const front: Leg = { foot:[.09,0,.46], knee:[.1,0,1] }
    const rear: Leg = { foot:[-.09,.53,-.62], pitch:141, knee:[-.1,-1,-.3] }
    const top: Pose = { hips:[0,.8,.1], torso:[8,0,0], legL: front, legR: rear }
    const low: Pose = { hips:[0,.52,.15], torso:[12,0,0], legL: front, legR: rear }
    return {
      duration: 3.6, view: 60,
      props: [{ kind:'bench', pos:[0,0,-.47], top:.4, length:.7, seat:.05 }, ...DB],
      base: { arms: { ...HANG, hand:[.32,.83,.09] }, neck:[-8,0,0] },
      keys: [[0, top], [.38, low], [.46, low], [.86, top, 'out'], [1, top]],
    }
  })(),
  step_up: (() => {
    const on = (s: number, z = .66) => limb(s, { foot:[s * .09, .4, z], knee:[s * .1, 0, 1] })
    const down = (s: number, z = .078) => limb(s, { foot:[s * .09, 0, z], knee:[s * .1, 0, 1] })
    return {
      duration: 6.4, view: 55,
      props: [{ kind:'box', pos:[0,.2,.72], size:[.5,.4,.4], material:'wood' }],
      base: { arms: { in:'hips', hand:[.22,.85,.06], elbow:[1,-.2,-.5], twist:90 }, legs: { ...LEG } },
      keys: alternate(s => [
        [0, {}],
        [.1, { hips:[0,.884,.1], torso:[6,0,0], ...limb(s, { foot:[s*.09,.56,.52], knee:[s*.1,.4,1] }) }, 'in'],
        [.2, { hips:[0,.82,.3], torso:[10,0,0], ...on(s), ...down(-s) }, 'out'],
        [.46, { hips:[0,1.22,.6], torso:[8,0,0], ...on(s), ...limb(-s, { foot:[-s*.09,.58,.5], knee:[-s*.1,.5,1] }) }],
        [.56, { hips:[0,1.284,.66], ...on(s), ...on(-s, .6) }, 'out'],
        [.64, { hips:[0,1.284,.66], ...on(s), ...on(-s, .6) }],
        [.76, { hips:[0,1.1,.5], torso:[8,0,0], ...on(s), ...limb(-s, { foot:[-s*.09,.44,.3], knee:[-s*.1,.3,1] }) }],
        [.86, { hips:[0,.82,.3], torso:[10,0,0], ...on(s), ...down(-s) }],
        [.94, { hips:[0,.884,.14], ...limb(s, { foot:[s*.09,.5,.3], knee:[s*.1,.2,1] }) }, 'out'],
        [1, {}],
      ]),
    }
  })(),
  lateral_lunge: {
    duration: 6, view: 20,
    props: [],
    base: { arms: HIPS_ARMS, legs: { foot:[.16,0,.078], knee:[.1,0,1] } },
    keys: alternate(s => {
      const w = (x: number, y = 0, o: Leg = {}) => limb(s, { foot:[s * x, y, .078], knee:[s * (x + .05), 0, 1], ...o })
      const o = (x: number) => limb(-s, { foot:[-s * x, 0, .078], knee:[-s * (x + .1), 0, 1] })
      const dip: Pose = { torso:[22,0,0], neck:[-14,0,0] }
      return [
        [0, {}],
        [.14, { hips:[s * .05,.884,.079], ...w(.4, .16) }, 'in'],
        [.28, { hips:[s * .22,.76,.0], torso:[10,0,0], ...w(.72), ...o(.2) }, 'out'],
        [.5, { hips:[s * .4,.62,-.1], ...dip, ...w(.72), ...o(.2) }],
        [.6, { hips:[s * .4,.62,-.1], ...dip, ...w(.72), ...o(.2) }],
        [.76, { hips:[s * .3,.74,-.02], torso:[10,0,0], ...w(.72), ...o(.2) }],
        [.88, { hips:[s * .1,.865,.07], ...w(.4, .1) }, 'out'],
        [1, {}],
      ]
    }),
  },
  calf_raise: (() => {
    const flat: Leg = { foot:[.12,0,.078], knee:[.1,0,1] }
    const up: Leg = { foot:[.12,0,.078], knee:[.1,0,1], heel:45 }
    return {
      duration: 3.2, view: 55,
      props: [{ kind:'tube', path:[[.3,0,.4],[.3,.98,.4],[.3,.98,-.1],[.3,0,-.1]], r:.018 }],
      base: { legs: flat, armR: { in:'hips', hand:[-.2,.95,.07], elbow:[-1,0,-.3], grip:.5, twist:60 }, armL: { hand:[.3,.98,.14], elbow:[1,-.3,-.2], twist:90 } },
      keys: [[0, {}], [.4, { hips:[0,.937,.142], legs: up }], [.55, { hips:[0,.937,.142], legs: up }], [1, {}]],
    }
  })(),
  shin_raise: (() => {
    const lean: Pose = { hips:[0,.78,0] }
    return {
      duration: 2.8, view: 80,
      props: [{ kind:'box', pos:[0,1,-.17], size:[1.3,2,.06], material:'wood' }],
      base: { ...lean, arms: { hand:[.25,.8,-.1], fingers:[0,-1,0], palm:[0,0,-1], grip:0, elbow:[1,0,-.5] }, legs: { foot:[.14,0,.4], knee:[.1,0,1] } },
      keys: [[0, {}], [.4, { legs: { foot:[.14,-.011,.4], knee:[.1,0,1], heel:-28 } }], [.55, { legs: { foot:[.14,-.011,.4], knee:[.1,0,1], heel:-28 } }], [1, {}]],
    }
  })(),
  adduction: hipMachine(-.105, 32, 6),
  hip_abduction: hipMachine(.12, 6, 32),
  band_walk: (() => {
    const th = (side: 'L' | 'R', x: number, z: number, y = .56): LinePoint => ({ in: ('thigh' + side) as Space, pos: [x, y, z] })
    const sq = (L: number, R: number, hx: number, lL = 0, lR = 0): Pose => ({
      hips:[hx,.72,-.04], torso:[16,0,0], neck:[-10,0,0],
      legL: { foot:[L,lL,.078], knee:[L + .25,0,1] }, legR: { foot:[R,lR,.078], knee:[R - .25,0,1] },
    })
    return {
      duration: 6, view: 25,
      props: [{ kind:'line', path:[th('L', .09, .15), th('R', -.09, .15), th('R', -.16, .08), th('R', -.09, .0), th('L', .09, .0), th('L', .16, .08), th('L', .09, .15)], r:.012, material:'band' }],
      base: { arms: HIPS_ARMS },
      keys: [
        [0, sq(.22, -.22, 0)],
        [.12, sq(.33, -.22, .05, .1)],
        [.25, sq(.44, -.22, .11)],
        [.37, sq(.44, -.11, .2, 0, .1)],
        [.5, sq(.44, 0, .22)],
        [.62, sq(.44, -.11, .18, 0, .1)],
        [.75, sq(.44, -.22, .11)],
        [.87, sq(.33, -.22, .05, .1)],
        [1, sq(.22, -.22, 0)],
      ],
    }
  })(),
  thruster: (() => {
    const rack: Arm = { in:'chest', hand:[.2,1.4,.26], elbow:[.2,-1,.6], twist:90 }
    const press: Arm = { in:'chest', hand:[.18,1.995,.05], elbow:[1,0,0], twist:90 }
    const deep: Pose = { hips:[0,.42,-.12], torso:[28,0,0], neck:[-20,0,0] }
    return {
      duration: 4.6, view: 55,
      props: DB,
      base: { arms: rack, legs: { foot:[.15,0,.078], knee:[.45,0,1], toeOut:10 } },
      keys: [
        [0, {}], [.32, deep], [.38, deep],
        [.5, { hips:[0,.7,-.04], torso:[14,0,0], neck:[-8,0,0], arms:{ ...rack, hand:[.24,1.5,.22] } }, 'in'],
        [.62, { arms: press }, 'out'], [.7, { arms: press }],
        [.78, { arms:{ ...rack, hand:[.26,1.62,.16], elbow:[.4,-.6,.5] } }],
        [.86, {}], [1, {}],
      ],
    }
  })(),
  mountain_climber: (() => {
    const out = (x: number): Leg => ({ foot:[x,0,-.99], heel:50, knee:[x,-1,0] })
    const mid = (x: number): Leg => ({ foot:[x,.3,-.64], pitch:90, knee:[x,-.3,1] })
    const inn = (x: number): Leg => ({ foot:[x * 1.3,.28,-.56], pitch:90, knee:[x,-.3,1] })
    const pike: Pose = { hips:[0,.54,-.18], torso:[92,0,0] }
    return {
      duration: 3.2, view: 60,
      props: [],
      base: { hips:[0,.45,-.17], torso:[83,0,0], neck:[-30,0,0], arms: plantedHand(.16,.445,[.6,0,-1]) },
      keys: [
        [0, { legL: inn(.1), legR: out(-.1) }],
        [.25, { ...pike, legL: mid(.1), legR: mid(-.1) }],
        [.5, { legL: out(.1), legR: inn(-.1) }],
        [.75, { ...pike, legL: mid(.1), legR: mid(-.1) }],
        [1, { legL: inn(.1), legR: out(-.1) }],
      ],
    }
  })(),
  jumping_jack: (() => {
    const A = (hand: Vec3, elbow: Vec3): Arm => ({ in:'chest', hand, elbow, twist:90 })
    const down = A([.23,.84,.09], [1,-.3,-.4]), side = A([.73,1.39,.0], [0,-.3,-1]), up = A([.26,1.97,.03], [1,0,-.3])
    const out = A([.4,1.05,.06], [1,-.2,-.5])
    const feet = (x: number, y = 0): Leg => ({ foot:[x,y,.078], knee:[x + .25,0,1], toeOut: x > .15 ? 18 : 0 })
    return {
      duration: 2.8, view: 15,
      props: [],
      base: { arms: down, legs: feet(.06) },
      keys: [
        [0, {}],
        [.1, { hips:[0,.82,.079], arms: out, legs: feet(.06) }, 'in'],
        [.2, { hips:[0,.98,.079], arms: side, legs: feet(.2, .13) }, 'out'],
        [.3, { hips:[0,.8,.079], arms: up, legs: feet(.3) }],
        [.44, { hips:[0,.86,.079], arms: up, legs: feet(.3) }],
        [.5, { hips:[0,.82,.079], arms: up, legs: feet(.3) }, 'in'],
        [.6, { hips:[0,.98,.079], arms: side, legs: feet(.2, .13) }, 'out'],
        [.7, { hips:[0,.8,.079], arms: down, legs: feet(.06) }],
        [.85, {}],
        [1, {}],
      ],
    }
  })(),
  burpee: (() => {
    const stand: Leg = { foot:[.12,0,.078], knee:[.12,0,1], toeOut:6 }
    const palms: Arm = { in:'world', ...plantedHand(.24,.455,[.6,0,-1]) }
    const hang: Arm = { in:'hips', hand:[.28,.85,.1], elbow:[1,-.3,-.4], fingers:[0,-1,0], palm:[-1,0,0], grip:.4 }
    const air = (z: number, y: number, p = 90): Leg => ({ foot:[.1,y,z], pitch:p, knee:[.1,-.3,1] })
    const toes: Leg = { foot:[.1,0,-.99], heel:50, knee:[.1,-1,0] }
    const plank: Pose = { hips:[0,.45,-.17], torso:[85,0,0], neck:[-30,0,0], arms: palms, legs: toes }
    const squat: Pose = { hips:[0,.36,-.08], torso:[76,0,0], neck:[-25,0,0], arms: palms, legs: { ...stand, foot:[.1,0,.078] } }
    const raise = (hand: Vec3, elbow: Vec3, fingers: Vec3, palm: Vec3): Arm => ({ in:'chest', hand, elbow, fingers, palm })
    return {
      duration: 6, view: 60,
      props: [],
      base: { arms: hang, legs: stand },
      keys: [
        [0, {}],
        [.05, { hips:[0,.72,-.03], torso:[12,0,0], arms:{ in:'world', hand:[.3,.8,.2], elbow:[1,-.3,-.4] } }],
        [.1, { hips:[0,.5,-.1], torso:[40,0,0], neck:[-12,0,0], arms:{ in:'world', hand:[.3,.4,.34], elbow:[1,-.3,-.4], fingers:[0,-.6,1], palm:[0,-1,0] } }],
        [.17, squat],
        [.3, { hips:[0,.46,-.17], torso:[88,0,0], neck:[-30,0,0], arms: palms, legs: air(-.5, .3) }, 'in'],
        [.36, plank, 'out'],
        [.44, { ...plank, hips:[0,.22,-.12], torso:[87,0,0] }],
        [.5, plank],
        [.56, { hips:[0,.46,-.12], torso:[86,0,0], neck:[-30,0,0], arms: palms, legs: air(-.4, .3) }, 'in'],
        [.62, squat, 'out'],
        [.68, { hips:[0,.78,.0], torso:[25,0,0], neck:[-10,0,0], arms:{ in:'world', hand:[.28,.75,.38], elbow:[.6,-.2,-1], grip:.3 } }],
        [.705, { hips:[0,.92,.04], torso:[8,0,0], arms: raise([.2,1.4,.5], [1,-.6,-.2], [0,0,1], [-1,0,0]), legs: { foot:[.1,.06,.078], knee:[.1,0,1] } }],
        [.73, { hips:[0,1.08,.079], arms: raise([.13,1.96,.05], [1,0,-.3], [0,1,0], [-.7,0,1]), legs: { foot:[.1,.2,.078], knee:[.1,0,1] } }],
        [.765, { hips:[0,.95,.079], arms: raise([.65,1.55,.0], [0,-.3,-1], [1,0,0], [0,-.5,1]), legs: { foot:[.1,.1,.078], knee:[.1,0,1] } }],
        [.8, { hips:[0,.72,.079], torso:[10,0,0], arms: raise([.4,1.2,.05], [1,-.3,-.3], [0,-1,0], [-1,0,0]), legs: { ...stand, foot:[.12,0,.078] } }],
        [.9, {}],
        [1, {}],
      ],
    }
  })(),
  trap_bar_deadlift: (() => {
    const floor: Pose = { ...hinge(.51,-.155,43,.2), arms:pull(.31,.315,.14) }
    const knees: Pose = { ...hinge(.677,-.132,36,.2), arms:pull(.31,.53,.14) }
    return {
      duration:3.5, view:55,
      props:sides.flatMap((s): Prop[] => [
        { kind:'tube', at:'hands', path:[[0,-.1,.39],[s*.43,-.1,.24],[s*.43,-.1,-.24],[0,-.1,-.39]], r:.02 },
        { kind:'tube', at:'hands', path:[[s*.31,-.1,.28],[s*.31,0,.16],[s*.31,0,-.16],[s*.31,-.1,-.28]], r:.015 },
        { kind:'bar', at:'hands', pos:[s*.55,-.1,0], length:.26, r:.023 },
        { kind:'plate', at:'hands', pos:[s*.52,-.1,0], r:.215, width:.072 },
      ]),
      base:{ legs:stance, arms:pull(.31,.831,.14) },
      keys:[[0,floor],[.2,knees,'in'],[.43,{},'out'],[.54,{}],[.77,knees,'in'],[.96,floor,'out'],[1,floor]],
    }
  })(),
  power_clean: (() => {
    const bar = (y: number, z: number, elbow: Vec3=[.55,0,-1]): Pose => ({ arms:{ hand:[.28,y,z], elbow, thumb:[-1,0,0] } })
    const floor: Pose = { ...hinge(.46,-.17,52,.2), ...bar(.215,.21) }
    const knee: Pose = { ...hinge(.645,-.15,39,.2), ...bar(.5,.29) }
    const hang: Pose = { ...hinge(.785,-.046,19), ...bar(.725,.216) }
    const rack: Pose = { arms:{ in:'chest', hand:[.27,1.435,.165], elbow:[.1,-.12,1], thumb:[-1,0,0] } }
    const high = bar(1.19,.315,[1,-.32,-.15])
    return {
      duration:4, view:60,
      props:[{kind:'barbell',at:'hands',plate:.215}], base:{ legs:{...stance,foot:[.115,0,.078],knee:[.14,0,1]} },
      keys:[[0,floor],[.07,{...hinge(.57,-.165,45),...bar(.4,.29)},'in'],[.14,knee,'in'],[.21,hang,'linear'],
        [.26,{hips:[0,.92,.11],legs:{heel:26},arms:{...bar(.94,.26,[1,0,-.4]).arms,shrug:18}},'linear'],
        [.304,high,'linear'],[.335,bar(1.345,.298,[.78,-1,.3]),'linear'],[.376,{...hinge(.739,-.026,12),...rack},'out'],[.4,{...hinge(.739,-.026,12),...rack}],
        [.53,rack],[.61,rack],[.672,bar(1.345,.298,[.78,-1,.3]),'in'],[.71,high,'in'],[.8,hang,'out'],[.89,knee,'in'],[.93,{...hinge(.57,-.165,45),...bar(.4,.29)},'in'],[1,floor,'out']],
    }
  })(),
  clean_press: (() => {
    const start: Pose = { ...hinge(.639,-.15,44,.2), arms:pull(.31,.49,.235) }
    const tall: Pose = { arms:pull(.31,.84,.18) }
    const rack: Pose = { arms:pull(.25,1.41,.29,[.7,-1,.4]) }
    const turn: Pose = { arms:pull(.33,1.13,.36,[1,-.3,-.65]) }
    const press: Pose = { arms:pull(.205,2.02,.08,[1,-.2,-.3]) }
    return {
      duration:4.5, view:54, props:DB, base:{legs:stance},
      keys:[[0,start],[.14,tall,'in'],[.2,turn,'linear'],[.26,{ ...hinge(.806,.02,7), arms:pull(.24,1.32,.27,[.7,-1,.4]) },'out'],
        [.34,rack],[.39,rack],[.53,press],[.6,press],[.76,rack],[.8,rack],[.9,tall],[1,start]],
    }
  })(),
  dumbbell_snatch: (() => {
    const start: Pose = { ...hinge(.357,-.115,58,.2), armL:pull(.04,.075,.31,[.8,0,-1],165) }
    const hip: Pose = { ...hinge(.783,-.05,19), armL:pull(.14,.723,.26,[1,0,-.4],165) }
    const high: Pose = { armL:pull(.215,1.29,.328,[1,.45,0],163) }
    const lock: Pose = { armL:pull(.21,2.025,.09,[1,0,-.3],175) }
    return {
      duration:3.65, view:48, props:[DB[0]],
      base:{ legs:{ foot:[.2,0,.078], knee:[.7,0,1], toeOut:18 }, armR:{ dir:[-.6,-1,-.34], elbow:[0,0,-1], bend:16, twist:90, grip:.3 } },
      keys:[[0,start],[.22,hip,'in'],[.31,high,'linear'],[.384,{...hinge(.804,.01,6),armL:pull(.21,1.9,.125,[1,0,-.3],155)},'out'],
        [.45,lock],[.55,lock],[.7,{armL:pull(.28,1.4,.33,[1,-1,0],110)}],[.82,hip],[1,start]],
    }
  })(),
  farmer_carry: {
    duration:1.65, view:48, props:DB, base:{ arms:{ dir:[.30,-1,0], bend:2, elbow:[0,0,-1], twist:90 } },
    keys:alternate(s => {
      const stride = (side: number): Pose => ({ hips:[0,.857,.078], ...sideLegs(side,{foot:[.1,0,.27],heel:-7}), ...sideLegs(-side,{foot:[.1,0,-.115],heel:19}) })
      return [[0,stride(s)],[.5,{ hips:[s*.045,.882,.078], ...sideLegs(s,LEG), ...sideLegs(-s,{foot:[.1,.084,.035],pitch:14}) },'linear'],[1,stride(-s),'linear']]
    }),
  },
  wall_ball: (() => {
    const chest = toss(1.31,.395)
    const launch: Pose = { ...toss(1.87,.47), hips:[0,.932,.133], legs:{heel:36}, neck:[-24,0,0] }
    return {
      duration:2.8,view:112,
      props:[ball,{kind:'box',pos:[0,1.28,1.04],size:[.78,2.56,.05],material:'wood'},
        {kind:'pad',pos:[0,2.32,.99],size:[.42,.42,.045]}],
      base:{ legs:stance },
      keys:[[0,chest],[.3,{...hinge(.43,-.12,28),neck:[-32,0,0],...toss(.714,.405)}],
        [.47,{...chest,neck:[-19,0,0]},'in'],[.54,launch,'linear'],
        [.62,{...toss(2.25,.69,1.808,.43),neck:[-32,0,0]},'linear'],
        [.69,{...toss(2.36,.832,1.78,.422),neck:[-35,0,0]},'linear'],
        [.76,{...toss(2.25,.69,1.808,.43),neck:[-32,0,0]},'linear'],
        [.84,launch,'linear'],[1,chest,'out']],
    }
  })(),
  ball_slam: (() => {
    const up: Pose = {...toss(2.01,.19), hips:[0,.926,.125], legs:{heel:30}}
    const pick: Pose = {...hinge(.36,-.115,60),...toss(.135,.445)}
    return {
      duration:3,view:65,props:[ball],base:{legs:{foot:[.22,0,.078],knee:[.76,0,1],toeOut:17}},
      keys:[[0,up],[.09,up],[.19,{...hinge(.84,.02,16),...toss(1.46,.688)},'in'],
        [.25,{...hinge(.71,-.1,40),...toss(.872,.69)},'linear'],
        [.311,{...hinge(.605,-.16,55),...toss(.135,.54,.509,.54)},'linear'],
        [.38,{...hinge(.52,-.15,59),...toss(.227,.485,.372,.488)},'out'],
        [.46,pick,'in'],[.53,pick],[.69,{...hinge(.672,-.115,34),...toss(.69,.447)},'in'],
        [.82,toss(1.329,.53),'linear'],[.9,toss(1.7,.481),'linear'],[1,up,'out']],
    }
  })(),
  battle_ropes: (() => {
    const points = sides.flatMap(s => Array.from({length:14},(_,i) => ({id:'wave'+s+'_'+i,s,u:(i+1)/15})))
    const wave = (t: number): Pose => {
      const height = (s: number, u: number) => (1+.226*s*Math.cos(2*Math.PI*(t-1.65*u)))*(1-u)+.07*u
      const hand = (s: number) => pull(s*.35,height(s,0),.5,[s*.6,-.7,-1])
      return { armL:hand(1), armR:hand(-1), props:Object.fromEntries(points.map(({id,s,u}) =>
        [id,{pos:[s*(.35-.29*u),height(s,u),.5+2.04*u]}])) }
    }
    return {
      duration:1.2, view:55,
      props:[
        {kind:'box',pos:[0,.06,2.54],size:[.24,.12,.11],material:'iron'},
        ...points.map(({id}): Prop => ({kind:'bar',id,length:.012,r:.012,material:'iron'})),
        ...sides.map((s): Prop => ({kind:'line',material:'rope',r:.022,path:[s>0?'handL':'handR',
          ...points.filter(p=>p.s===s).map(({id}): LinePoint=>({id,pos:[0,0,0]})),[s*.06,.07,2.54]]})),
      ],
      base:{ ...hinge(.735,-.056,24), legs:{...stance,foot:[.22,0,.078]} },
      keys:Array.from({length:13},(_,i)=>[i/12,wave(i/12),'linear']),
    }
  })(),
  rowing_machine: (() => {
    const row = (z: number, angle: number, y: number, reach: number, hips=.418): Pose => ({
      ...hinge(hips,z,angle), arms:{hand:[.22,y,reach],elbow:[.6,-.25,-1],thumb:[-1,0,0]},
      props:{seat:{pos:[0,.272,z-.035]}},
    })
    const catchPose = row(-.414,21,.81,.32)
    const drive = row(-.865,19,.83,-.132,.418)
    const swing = row(-.865,-12,.87,-.425)
    const finish = row(-.865,-12,.789,-.69)
    return {
      duration:2.9,view:72,
      props:[
        {kind:'box',pos:[0,.16,-.42],size:[.095,.12,1.36],material:'frame'},
        ...[-1,.21].map((z): Prop =>({kind:'box',pos:[0,.056,z],size:[.53,.112,.11],material:'frame'})),
        {kind:'pad',id:'seat',size:[.34,.096,.19]},
        {kind:'plate',pos:[0,.42,.48],r:.252,width:.205},
        {kind:'tube',path:[[0,.15,.17],[0,.42,.48],[0,.76,.48]],r:.037},
        {kind:'bar',at:'hands',length:.56},
        {kind:'line',path:[[0,.76,.48],'hands'],r:.007},
        ...sides.flatMap((s): Prop[]=>[
          {kind:'box',pos:[s*.125,.209,.034],rot:[-53,0,0],size:[.25,.04,.28],material:'iron'},
          {kind:'line',material:'band',r:.014,path:[[s*.125-.12,.232,.04],[s*.125-.085,.315,-.02],[s*.125+.085,.315,-.02],[s*.125+.12,.232,.04]]},
        ]),
      ],
      base:{ legs:{foot:[.125,.18,-.02],pitch:-53,knee:[.12,1,.1]} },
      keys:[[0,catchPose],[.24,drive,'in'],[.32,swing,'linear'],[.42,finish,'out'],[.47,finish],[.58,swing],[.69,drive],[1,catchPose]],
    }
  })(),
  jump_rope: (() => {
    const loop = Array.from({length:25},(_,i): LinePoint => {
      const a = Math.PI*i/24
      return {id:'spin',pos:[.37*(Math.cos(a)-1)+.3*Math.sin(2*a),-.928*Math.sin(a),-.07*Math.sin(a)]}
    })
    return {
      duration:2.4,view:42,
      props:[{kind:'bar',id:'spin',length:.001,r:.001},
        ...(['handL','handR'] as const).map((at): Prop =>({kind:'bar',at,length:.165,r:.015})),
        {kind:'line',material:'rope',r:.006,path:['handL',...loop,'handR']}],
      base:{ legs:LEG, arms:{ hand:[.37,.97,.19], elbow:[.8,0,-1], twist:38 } },
      keys:Array.from({length:17},(_,i)=>{
        const air = i%8===4, mid = i%4===2
        const y = air ? .984 : mid ? .92 : .852
        const a = i*45+180
        const h = .97-.035*Math.cos(a*Math.PI/180)
        const z = .19-.035*Math.sin(a*Math.PI/180)
        return [i/16,{ hips:[0,y,.079], legs:{foot:[.09,air ? .117 : 0,.078],heel:mid?25:0,pitch:air?15:0},
          arms:{hand:[.37,h,z]},props:{spin:{pos:[.37,h,z],rot:[a,0,0]}} },'linear']
      }),
    }
  })(),
  high_knees: {
    duration:1.18,view:53,props:[],
    keys:alternate(s=>{
      const drive = (side: number): Pose => ({
        hips:[-side*.033,.906,.116],
        ...sideLegs(side,{foot:[.107,.44,.429],knee:[.1,.6,1],pitch:20}),
        ...sideLegs(-side,{foot:[.095,0,.078],heel:19}),
        [side>0?'armR':'armL']:{dir:[-side*.40,-1,-.3],bend:90,elbow:[0,-.7,-1],twist:90,grip:.55},
        [side>0?'armL':'armR']:{dir:[side*.50,-1,-.93],bend:40,elbow:[0,1,-1],twist:90,grip:.55},
      })
      return [[0,drive(s)],[.5,{hips:[0,.96,.103],legs:{foot:[.1,.122,.062],knee:[.1,0,1],pitch:19},
        arms:{dir:[.36,-1,0],elbow:[0,0,-1],bend:87,twist:90,grip:.55}}],[1,drive(-s)]]
    }),
  },
  skater_jump: {
    duration:2.3,view:28,props:[],
    keys:alternate(s=>{
      const land = (side: number): Pose => ({
        hips:[side*.415,.667,-.054],torso:[31,-side*16,side*9],neck:[-19,0,0],
        ...sideLegs(side,{foot:[.56,0,.078],knee:[.17,0,1]}),
        ...sideLegs(-side,{foot:[-.62,.18,-.52],knee:[.26,0,1],pitch:48}),
        [side>0?'armR':'armL']:pull(side*.52,.79,.42,[-side,-.5,-.4]),
        [side>0?'armL':'armR']:pull(side*.85,.86,-.18,[side,0,-1]),
      })
      const push = (side: number): Pose => ({ hips:[side*.294,.824,.04],torso:[15,0,-side*9],
        ...sideLegs(side,{foot:[.56,0,.078],heel:16,knee:[.15,0,1]}),
        ...sideLegs(-side,{foot:[.13,.19,-.21],pitch:31,knee:[.2,0,1]}),
        armL:pull(side*.294+.38,.93,.22,[1,0,-1]),armR:pull(side*.294-.38,.93,.22,[-1,0,-1]) })
      return [[0,land(s)],[.14,land(s)],[.38,push(s),'in'],[.55,{hips:[0,.941,.062],legs:{foot:[.33,.165,.05],knee:[.25,0,1],pitch:15},
        arms:pull(.51,1.05,.29,[1,0,-1])},'linear'],[.72,push(-s),'linear'],[1,land(-s),'out']]
    }),
  },
  inchworm: (() => {
    const relaxed: Arm = { grip:0, elbow:[.6,0,-1] }
    const walk = (y: number, z: number, angle: number, left: number, right: number, lift=0, heel=0): Pose => ({
      ...hinge(y,z,angle),neck:[-16,0,0],legs:{...LEG,heel,knee:[.12,-.65,1]},
      armL:plantedHand(.21,left,[.6,0,-1],[0,1],Math.max(0,lift)),
      armR:plantedHand(-.21,right,[-.6,0,-1],[0,1],Math.max(0,-lift)),
    })
    const out: Key[] = [
      [0,{arms:{...relaxed,hand:[.29,.89,.15],fingers:[0,-1,.2],palm:[-1,0,0]},legs:LEG}],
      [.046,{...hinge(.86,-.065,29),arms:{...relaxed,hand:[.29,.8,.27],fingers:[0,-1,.3],palm:[-1,0,0]},legs:LEG}],
      [.082,{...hinge(.82,-.163,55),arms:{...relaxed,hand:[.27,.61,.336],fingers:[0,-1,.65],palm:[-.85,-.4,-.56]},legs:LEG}],
      [.15,walk(.845,-.1,128,.384,.384)],
      [.18,walk(.835,-.08,130,.53,.384,.092)],
      [.21,walk(.845,-.03,134,.62,.384)],
      [.246,walk(.85,.06,135,.62,.69,-.096,6)],
      [.282,walk(.83,.306,139,.62,1.01,0,17)],
      [.32,walk(.84,.39,135,1.075,1.01,.092,28)],
      [.36,walk(.73,.63,125,1.448,1.01,0,39)],
      [.399,walk(.64,.77,111,1.448,1.246,-.088,49)],
      [.445,walk(.413,.924,80,1.448,1.448,0,50)],
    ]
    return { duration:7.6,view:66,props:[],keys:[...out,...out.slice().reverse().map(([t,p]): Key=>[1-t,p])] }
  })(),
} satisfies Clips
