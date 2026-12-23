import { plantedHand } from './plantedHand.ts'
import type { Arm, Clips, Key, Leg, Placement, Pose, Prop } from '../types.ts'

const BENCH = { kind:'bench', pos:[0,0,-.1], length:.95, seat:.3 } satisfies Prop
const SUPINE = { hips:[0,.53,.02], torso:[-90,0,0], neck:[-10,0,0], legs:{ foot:[.2,0,.36], knee:[.25,1,.4] } } satisfies Pose
const DB = [{ kind:'dumbbell', at:'handL' }, { kind:'dumbbell', at:'handR' }] satisfies Prop[]
const INCL = { kind:'bench', pos:[0,0,-.1], length:.95, seat:.3, incline:30 } satisfies Prop
const INCL_POSE = { hips:[0,.53,.03], torso:[-60,0,0], legs:{ foot:[.2,0,.4], knee:[.25,1,.4] } } satisfies Pose
const DIP_LOW = { hips:[0,.92,-.06], torso:[28,0,0], neck:[-14,0,0] } satisfies Pose
// A rigid plank from the ankles to the shoulders, pivoting on the toes at the given angle above the floor.
// A straight leg measures .822; `aside` shifts the hips sideways and `rise` lifts the toes.
const inclinePlank = (angle: number,aside=0,rise=0) => {
  const a = angle*Math.PI/180, leg = Math.sqrt(.821**2-aside**2)
  return { hips:[aside,rise+.127+leg*Math.sin(a),-.856+leg*Math.cos(a)], torso:[90-angle,0,0] } satisfies Pose
}
// Pass through the middle of the arc, so the legs stay straight on the way down and up.
const plankPress = (half: Pose,low: Pose): Key[] => [[0,{}],[.255,half,'in'],[.51,low,'out'],[.57,low],[.785,half,'in'],[1,{},'out']]
const inclineDown = [36.5,35.6,29.6,26.1,24.5]
const SEATED = { hips:[0,.535,0], legs:{ foot:[.17,0,.5], knee:[.1,.5,1] } } satisfies Pose

const lower = (pose: Pose): Key[] => [[0,{}],[.51,pose],[.57,pose],[1,{}]]
const press = (arms: Arm): Key[] => [[0,{}],[.39,{ arms }],[.47,{ arms }],[1,{}]]
// Pullover: palms at height y, z; the dumbbell centre hangs 55 mm below, so its top plate's inner face sits 7 mm over the palms (the thumbs reach up there).
const pull = (y: number,z: number) => ({ arms:{ hand:[.066,y,z] }, props:{ db:{ pos:[0,y-.055,z], rot:[0,0,90] } } } satisfies Pose)
const cables = (height: number) => [1,-1].flatMap((side): Prop[] => {
  const at = side > 0 ? 'handL' : 'handR'
  return [
    { kind:'tower', pos:[side*.91,0,-.48], pulley:height },
    { kind:'line', path:[[side*.91,height,-.48],at], material:'cable' },
    { kind:'bar', at, length:.13, r:.015 },
  ]
})
const toes = { foot:[.1,0,-.95], knee:[0,-1,.4], heel:60 } satisfies Leg
// The hips shift level toward one hand and the spine bends after them. `low` runs from 0 at the top to 1 at the bottom.
const archer = (side: number,low=1): Pose => {
  return {
    ...inclinePlank(13-10.7*low,side*.097*low), spine:[0,side*15*low,0],
    armL:{ elbow:[1,.5,-.6+low*(side > 0 ? -.4 : .35)] },
    armR:{ elbow:[-1,.5,-.6+low*(side < 0 ? -.4 : .35)] },
  }
}

// Pec deck with the arms swung a degrees forward from straight out; each pad rides on the front of its forearm.
const deck = (angle: number): Pose => {
  const a = angle*Math.PI/180, c = Math.cos(a), z = Math.sin(a)
  const pad = (side: number): Placement => ({ pos:[side*(.146+.27*c-.075*z),1.2,-.016+.27*z+.075*c], rot:[0,-side*angle,0] })
  return { arms:{ in:'world', dir:[c,-.05,z], bend:90, elbow:[0,-1,0], twist:90, grip:.25 }, props:{ padL:pad(1), padR:pad(-1) } }
}

export default {
  // Legs stay locked straight, and the upper arms stop level with the back.
  push_up: {
    duration:3, view:66, props:[],
    base:{
      ...inclinePlank(16.8), legs:{ ...toes, foot:[.071,0,-.95] },
      arms:plantedHand(.258,.515,[.25,.4,-1]),
    },
    keys:lower(inclinePlank(10.5)),
  },
  bench_press: {
    duration: 3, view: 70,
    props: [{ kind:'bench', pos:[0,0,-.1], length:.95, seat:.3 }, { kind:'rack', pos:[0,0,-.95], hook:1.02, height:1.2 }, { kind:'barbell', at:'hands' }],
    base: {
      ...SUPINE, hips:[0,.535,.02],
      arms: { hand:[.3,1.06,-.5], elbow:[.8,-1,.35], thumb:[-1,0,0], protract:-8 },
    },
    keys: [[0,{}], [.45,{ arms:{ hand:[.3,.721,-.36] } }], [.52,{ arms:{ hand:[.3,.721,-.36] } }], [1,{}]],
  },

  band_press: {
    duration: 3.2, view: 50,
    props: [
      { kind:'tube', path:[[0,.02,-1.1],[0,1.6,-1.1]], r:.03 },
      { kind:'line', path:[[0,1.3,-1.1],{ in:'chest', pos:[.2,1.19,-.08] },'handL'], material:'band', r:.008 },
      { kind:'line', path:[[0,1.3,-1.1],{ in:'chest', pos:[-.2,1.19,-.08] },'handR'], material:'band', r:.008 },
    ],
    base: {
      hips:[0,.84,.05], torso:[8,0,0],
      legL: { foot:[.12,0,.34], knee:[.1,.3,1] }, legR: { foot:[-.12,0,-.25], knee:[-.1,.3,1] },
      arms: { hand:[.28,1.26,.2], elbow:[1,-.4,-.6], thumb:[-1,0,0] },
    },
    keys: [[0,{}], [.4,{ arms:{ hand:[.12,1.32,.69] } }], [.5,{ arms:{ hand:[.12,1.32,.69] } }], [1,{}]],
  },

  smith_press: {
    duration: 3.2, view: 70,
    props: [BENCH, { kind:'smith', pos:[0,0,-.42], width:1.1, height:1.6 }, { kind:'barbell', at:'hands' }],
    base: {
      ...SUPINE,
      arms: { hand:[.3,1.06,-.44], elbow:[.8,-1,.35], thumb:[-1,0,0], protract:-8 },
    },
    keys: [[0,{}], [.45,{ arms:{ hand:[.3,.718,-.44] } }], [.52,{ arms:{ hand:[.3,.718,-.44] } }], [1,{}]],
  },

  dumbbell_press: {
    duration: 3.2, view: 60,
    props: [BENCH, ...DB],
    base: { ...SUPINE, arms: { hand:[.22,1.08,-.48], elbow:[1,-1,.2], thumb:[-1,0,0], protract:-8 } },
    keys: [[0,{}], [.45,{ arms:{ hand:[.34,.74,-.43] } }], [.52,{ arms:{ hand:[.34,.74,-.43] } }], [1,{}]],
  },

  incline_press: {
    duration: 3.2, view: 60,
    props: [INCL, ...DB],
    // Back and head rest on the pad (INCL_POSE left the back 5 cm off it): hips slid back, a little more lean.
    base: { ...INCL_POSE, hips:[0,.55,-.03], torso:[-65,0,0], arms: { hand:[.22,1.308,-.477], elbow:[1,-1,.2], thumb:[-1,0,0], protract:-8 } },
    keys: [[0,{}], [.45,{ arms:{ hand:[.34,.879,-.42] } }], [.52,{ arms:{ hand:[.34,.879,-.42] } }], [1,{}]],
  },

  incline_barbell: {
    duration: 3.2, view: 70,
    props: [INCL, { kind:'rack', pos:[0,0,-.55], hook:1.289, height:1.6 }, { kind:'barbell', at:'hands' }],
    // Back and head rest on the pad (INCL_POSE left the back 5 cm off it): hips slid back, a little more lean. Hands follow the shoulders.
    base: { ...INCL_POSE, hips:[0,.55,-.03], torso:[-65,0,0], arms: { hand:[.3,1.288,-.477], elbow:[.8,-1,.35], thumb:[-1,0,0], protract:-8 } },
    keys: [[0,{}], [.45,{ arms:{ hand:[.3,.911,-.38] } }], [.52,{ arms:{ hand:[.3,.911,-.38] } }], [1,{}]],
  },

  chest_press: {
    duration: 3.4, view: 55,
    props: [
      { kind:'pad', pos:[0,.37,.06], size:[.42,.1,.42] },
      { kind:'pad', pos:[0,.95,-.155], size:[.38,.85,.08] },
      { kind:'box', pos:[0,.3,-.47], size:[.08,.6,.54], material:'frame' },
      { kind:'box', pos:[0,.02,-.2], size:[.5,.04,1.1], material:'frame' },
      { kind:'bar', at:'handL', length:.14, r:.016 }, { kind:'bar', at:'handR', length:.14, r:.016 },
      { kind:'tube', path:[[0,.5,-.3],[0,1.68,-.3],[0,1.68,.431]], r:.03 }, { kind:'tube', path:[[.44,1.68,.431],[-.44,1.68,.431]], r:.025 },
      { kind:'line', path:[[.44,1.68,.431],'handL'], r:.018, material:'frame' },
      { kind:'line', path:[[-.44,1.68,.431],'handR'], r:.018, material:'frame' },
    ],
    base: { ...SEATED, arms: { hand:[.3,1.0,.2], elbow:[1,-.3,-.15], thumb:[-1,0,0] } },
    keys: [[0,{}], [.2,{ arms:{ hand:[.25,.975,.378] } },'in'], [.4,{ arms:{ hand:[.2,1.0,.555] } },'out'], [.5,{ arms:{ hand:[.2,1.0,.555] } }],
      [.75,{ arms:{ hand:[.25,.975,.378] } },'in'], [1,{},'out']],
  },

  floor_press: {
    duration: 3.2, view: 60,
    props: [...DB],
    base: {
      hips:[0,.11,0], torso:[-90,0,0], neck:[-10,0,0], legs:{ foot:[.2,0,.45], knee:[.2,1,.5] },
      arms: { hand:[.19,.65,-.48], elbow:[1,-1,.2], thumb:[-1,0,0], protract:-8 },
    },
    keys: [[0,{}], [.45,{ arms:{ hand:[.4,.4,-.46] } }], [.55,{ arms:{ hand:[.4,.4,-.46] } }], [1,{}]],
  },

  fly: {
    duration: 3.6, view: 60,
    props: [BENCH, ...DB],
    base: { ...SUPINE, arms: { in:'world', dir:[.18,1,0], bend:12, elbow:[1,0,0], thumb:[0,0,-1], protract:-8 } },
    keys: [[0,{}], [.5,{ arms:{ dir:[1,-.12,0], bend:25, elbow:[0,-1,0] } }], [.58,{ arms:{ dir:[1,-.12,0], bend:25, elbow:[0,-1,0] } }], [1,{}]],
  },

  cable_fly: {
    duration: 3.6, view: 40,
    props: [
      { kind:'tower', pos:[1.4,0,-.1], height:2, pulley:1.8 }, { kind:'tower', pos:[-1.4,0,-.1], height:2, pulley:1.8 },
      { kind:'line', path:[[1.4,1.8,-.1],'handL'], material:'cable' }, { kind:'line', path:[[-1.4,1.8,-.1],'handR'], material:'cable' },
      { kind:'bar', at:'handL', length:.12, r:.015 }, { kind:'bar', at:'handR', length:.12, r:.015 },
    ],
    base: {
      hips:[0,.86,.05], torso:[14,0,0],
      legs: { foot:[.12,0,.1], knee:[.1,.3,1] },
      arms: { in:'world', dir:[1,-.2,-.15], bend:20, elbow:[0,0,-1], twist:90 },
    },
    keys: [[0,{}], [.25,{ arms:{ dir:[.65,-.5,.55], elbow:[0,0,-1] } },'in'], [.5,{ arms:{ dir:[.18,-.55,.8], elbow:[1,0,0] } },'out'], [.58,{ arms:{ dir:[.18,-.55,.8], elbow:[1,0,0] } }], [1,{}]],
  },

  pec_deck: {
    duration: 3.6, view: 55,
    props: [
      { kind:'pad', pos:[0,.37,.06], size:[.42,.1,.42] },
      { kind:'pad', pos:[0,.95,-.155], size:[.38,.85,.08] },
      { kind:'box', pos:[0,.3,-.47], size:[.08,.6,.54], material:'frame' },
      { kind:'tube', path:[[0,.02,-.3],[0,1.82,-.3],[0,1.82,-.01]], r:.03 }, { kind:'tube', path:[[.17,1.82,-.01],[-.17,1.82,-.01]], r:.03 },
      ...['padL','padR'].map((id): Prop => ({ kind:'pad', id, pos:[0,0,0], size:[.1,.3,.05] })),
      ...([['padL',.17],['padR',-.17]] satisfies [string,number][]).map(([id,x]): Prop => ({ kind:'line', path:[[x,1.82,-.01],{ id, pos:[0,.5,.05] },{ id, pos:[0,0,.05] },{ id, pos:[0,0,0] }], r:.016, material:'frame' })),
    ],
    base: SEATED,
    keys: [[0,deck(-24)], [.13,deck(6),'in'], [.26,deck(40),'linear'], [.38,deck(74),'linear'], [.5,deck(97),'out'], [.58,deck(97)],
      [.7,deck(74),'in'], [.79,deck(40),'linear'], [.88,deck(6),'linear'], [1,deck(-24),'out']],
  },

  incline_push_up: {
    duration: 3.4, view: 70,
    props: [{ kind:'bench', pos:[.4,0,.4], rot:[0,90,0], length:.95, seat:.3 }],
    base: {
      arms: plantedHand(.2,.37,[.45,.5,-1],[0,1],.42),
      legs: { foot:[.1,0,-.95], knee:[0,-1,.4], heel:60 },
    },
    keys: [
      ...inclineDown.map((angle,i): Key => [i*.125,inclinePlank(i === 0 ? 37.08 : angle),'linear']),
      [.56,inclinePlank(24.5)],
      ...inclineDown.slice(0,-1).reverse().map((angle,i): Key => [.67+i*.11,inclinePlank(i === 3 ? 37.08 : angle),'linear']),
    ],
  },

  knee_push_up: {
    duration: 3.4, view: 70,
    props: [],
    base: {
      hips:[0,.28,-.04], torso:[62,0,0],
      arms: plantedHand(.2,.49,[.3,.5,-1]),
      legs: { in:'world', dir:[0,-.56,-.83], bend:70, knee:[0,-1,.2] },
    },
    keys: [[0,{}], [.5,{ hips:[0,.15,.02], torso:[78,0,0], legs:{ dir:[0,-.2,-.98] } }], [.58,{ hips:[0,.15,.02], torso:[78,0,0], legs:{ dir:[0,-.2,-.98] } }], [1,{}]],
  },

  dip: {
    duration: 3.6, view: 70,
    props: [{ kind:'dipbars', height:1.15, width:.52, length:.7 }],
    base: {
      hips:[0,1.24,-.15], torso:[12,0,0],
      arms: { hand:[.26,1.15,0], elbow:[.45,.1,-1], thumb:[0,0,1] },
      legs: { in:'world', dir:[0,-1,.1], bend:115, knee:[0,0,1] },
    },
    keys: [[0,{}], [.5,{ ...DIP_LOW, hips:[0,1.02,-.06] }], [.58,{ ...DIP_LOW, hips:[0,1.02,-.06] }], [1,{}]],
  },

  decline_press: {
    duration:3.2, view:68,
    props:[
      { ...BENCH, top:.59, incline:-12, pos:[0,0,.11], seat:.28, length:1.04 },
      { kind:'tube', path:[[0,.47,.3],[0,.35,.53],[0,.51,.53]] },
      { kind:'roller', pos:[0,.51,.53], length:.46 },
      { kind:'rack', pos:[0,0,-.9], hook:1.08, height:1.36 },
      { kind:'barbell', at:'hands' },
    ],
    base:{
      hips:[0,.706,0], torso:[-102,0,0], neck:[5,0,0],
      legs:{ foot:[.15,.33,.47], knee:[.2,1,.25], pitch:18 },
      arms:{ hand:[.3,1.09,-.46], elbow:[.8,-1,.45], thumb:[-1,0,0], protract:-8 },
    },
    keys:lower({ arms:{ hand:[.3,.81,-.28] } }),
  },
  incline_smith: {
    duration:3.2, view:62,
    props:[INCL,{ kind:'smith', pos:[0,0,-.33], width:1.1, height:1.62 },{ kind:'barbell', at:'hands' }],
    // Back and head rest on the pad (INCL_POSE left the back 4 cm off it): hips slid back, more lean. Machine and hands follow the shoulders.
    base:{ ...INCL_POSE, hips:[0,.55,-.03], torso:[-65,0,0], arms:{ hand:[.3,1.268,-.33], elbow:[.85,-1,.32], thumb:[-1,0,0], protract:-8 } },
    keys:lower({ arms:{ hand:[.3,.9,-.33] } }),
  },
  single_press: {
    duration:3.2, view:58, props:[BENCH,DB[0]],
    base:{
      ...SUPINE, hips:[0,.535,.02], armL:{ hand:[.17,1.08,-.48], elbow:[1,-1,.4], thumb:[-1,0,0], protract:-8 },
      armR:{ hand:[-.32,.44,.04], elbow:[-1,-1,0], grip:0, twist:90 },
    },
    keys:lower({ armL:{ hand:[.36,.72,-.37] } }),
  },
  squeeze_press: {
    duration:3.2, view:48, props:[BENCH,...DB],
    base:{ ...SUPINE, hips:[0,.535,.02], arms:{ hand:[.056,1.09,-.43], elbow:[.6,-1,1], thumb:[0,0,-1] } },
    keys:lower({ arms:{ hand:[.056,.76,-.31] } }),
  },
  cable_press: {
    duration:3.2, view:38, props:cables(1.65),
    base:{
      hips:[0,.84,.05], torso:[8,0,0],
      legL:{ foot:[.12,0,.34], knee:[.1,.3,1] }, legR:{ foot:[-.12,0,-.25], knee:[-.1,.3,1] },
      arms:{ hand:[.31,1.26,.23], elbow:[1,-1.2,-.3], thumb:[-1,0,0] },
    },
    keys:press({ hand:[.13,1.31,.69], protract:8 }),
  },
  svend_press: {
    duration:3, view:55, props:[{ kind:'plate', at:'hands', r:.115 }],
    base:{
      legs:{ foot:[.13,0,.078], knee:[.1,0,1] },
      arms:{ hand:[.052,1.28,.33], elbow:[.7,-1,0], fingers:[0,0,1], palm:[-1,0,0], grip:0 },
    },
    keys:press({ hand:[.052,1.28,.605] }),
  },
  incline_fly: {
    duration:3.6, view:40, props:[INCL,...DB],
    // Back and head rest on the pad (INCL_POSE left the back 5 cm off it): hips slid back, a little more lean.
    base:{ ...INCL_POSE, hips:[0,.55,-.03], torso:[-65,0,0], arms:{ in:'world', dir:[.255,1,.08], bend:18, elbow:[1,0,0], thumb:[0,0,-1], protract:-8 } },
    keys:lower({ arms:{ dir:[1,-.13,.07], elbow:[0,-1,0] } }),
  },
  low_cable_fly: {
    duration:3.5, view:32, props:cables(.13),
    base:{
      legs:{ foot:[.15,0,.08], knee:[.1,0,1] },
      arms:{ dir:[.62,-1,-.47], bend:19, elbow:[.7,0,-1], twist:75 },
    },
    keys:press({ dir:[.205,-.19,1], elbow:[1,-.45,0] }),
  },
  pullover: {
    // The dumbbell hangs vertically; both open palms press up under the inside of its top plate, the handle between them.
    duration:3.7, view:72, props:[BENCH,{ kind:'dumbbell', id:'db', rot:[0,0,90], r:.08 }],
    base:{ ...SUPINE, ...pull(1.03,-.43), arms:{ ...pull(1.03,-.43).arms, elbow:[1,-.2,1.2], fingers:[0,0,-1], palm:[0,1,0], grip:0 } },
    keys:[
      [0,{}],[.26,pull(.96,-.84),'in'],
      [.51,pull(.64,-1.08),'out'],[.58,pull(.64,-1.08)],
      [.79,pull(.96,-.84),'in'],[1,{},'out'],
    ],
  },
  wide_push_up: {
    duration:3, view:48, props:[],
    base:{ ...inclinePlank(15), legs:toes, arms:plantedHand(.39,.48,[1,.4,-1],[.4,1]) },
    keys:plankPress(inclinePlank(9.25),inclinePlank(2)),
  },
  decline_push_up: {
    duration:3.2, view:68, props:[{ ...BENCH, pos:[.38,0,-.85], rot:[0,90,0] }],
    base:{
      ...inclinePlank(-1.2,0,.42), legs:{ ...toes, foot:[.1,.42,-.95] },
      arms:plantedHand(.22,.565,[.55,.4,-1]),
    },
    keys:plankPress({ ...inclinePlank(-8,0,.42), neck:[-6,0,0] },{ ...inclinePlank(-16,0,.42), neck:[-12,0,0] }),
  },
  archer_push_up: {
    duration:5.8, view:32, props:[],
    base:{
      ...inclinePlank(13), legs:toes,
      arms:plantedHand(.485,.445,[1,.5,-.6],[.55,.84]),
    },
    keys:[[0,{}],...[1,-1].flatMap((side,i) => ([[.12,archer(side,.5),'in'],[.24,archer(side),'out'],[.28,archer(side)],[.39,archer(side,.5),'in'],[.5,{},'out']] satisfies Key[])
      .map(([time,...key]): Key => [time+i/2,...key]))],
  },
  clap_push_up: {
    duration:2.4, view:42, props:[],
    base:{ ...inclinePlank(17.04), legs:toes, arms:plantedHand(.23,.5,[.55,.4,-1]) },
    keys:[
      [0,{}],[.19,inclinePlank(10),'in'],[.38,inclinePlank(2),'out'],[.486,inclinePlank(10),'in'],[.53,inclinePlank(17.04),'linear'],
      [.62,{ ...inclinePlank(28), arms:{ hand:[.028,.27,.38], fingers:[0,0,1], palm:[-1,0,0] } },'out'],
      [.71,inclinePlank(17.04),'in'],[.82,inclinePlank(12),'out'],[1,{}],
    ],
  },
  suspension_push_up: {
    duration:3.4, view:58,
    props:(['handL','handR'] as const).flatMap((at,i): Prop[] => [
      { kind:'line', path:[[(i ? -1 : 1)*.18,1.95,.79],at], material:'band', r:.012 },
      { kind:'bar', at, length:.17, r:.016 },
    ]),
    base:{ ...inclinePlank(35.5), legs:toes, arms:{ hand:[.18,.35,.39], elbow:[.65,.4,-1], thumb:[0,0,1] } },
    keys:plankPress({ ...inclinePlank(31), arms:{ hand:[.26,.36,.355] } },{ ...inclinePlank(26.6), arms:{ hand:[.34,.37,.32] } }),
  },
} satisfies Clips
