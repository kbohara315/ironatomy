import { plantedHand } from './plantedHand.ts'
import type { Clips, Key, Leg, Pose, Prop, Space, Vec3 } from '../types.ts'

// Barbell hinge hold: bar through both fists, thumbs toward the midline (overhand), arms hanging straight.
const bell = (y: number, z: number, w = .28, elbow: Vec3 = [1, -.2, -1]): Pose => ({ arms: { hand: [w, y, z], elbow, thumb: [-1, 0, 0] } });
// Deadlift: the arms hang straight from the shoulders, so the lift carries the bar.
const hung = (x: number, z: number, bend = 10): Pose => ({ arms: { in: 'world', dir: [x, -1, z], bend, elbow: [1, -.2, -1], thumb: [-1, 0, 0] } });
const stance: Leg = { foot: [.13, 0, .078], knee: [.2, 0, 1], toeOut: 8 };

const dlMid: Pose = { hips: [0, .67, -.244], torso: [56, 0, 0], neck: [-10, 0, 0], ...hung(.5, -.122) };
const dlLow: Pose = { hips: [0, .58, -.3], torso: [70, 0, 0], neck: [-12, 0, 0], ...hung(.465, -.079, 2) };

const sumoStance: Leg = { foot: [.38, 0, .078], knee: [.8, 0, 1], toeOut: 34 };
const sumoLow: Pose = { hips: [0, .46, -.26], torso: [50, 0, 0], neck: [-10, 0, 0], ...hung(.167, -.089, 8), legs: sumoStance };
const sumoMid: Pose = { hips: [0, .62, -.22], torso: [40, 0, 0], neck: [-8, 0, 0], ...hung(.197, -.033, 12), legs: sumoStance };

const kbStance: Leg = { foot: [.26, 0, .078], knee: [.5, 0, 1], toeOut: 20 };
const kbLow: Pose = { hips: [0, .6, -.34], torso: [62, 0, 0], neck: [-12, 0, 0], ...hung(.014, -.125, 4), legs: kbStance };
const kbMid: Pose = { hips: [0, .66, -.32], torso: [52, 0, 0], neck: [-10, 0, 0], ...hung(.04, -.02, 8), legs: kbStance };

// Barbell Romanian deadlift: soft knees, hips travel back, bar slides down the thighs to just below the knees.
const rdlStance: Leg = { foot: [.12, 0, .078], knee: [.15, 0, 1], toeOut: 8 };
const rdlLow: Pose = { hips: [0, .8, -.24], torso: [58, 0, 0], neck: [-10, 0, 0], ...bell(.51, .18, .26), legs: rdlStance };
const rdlMid: Pose = { hips: [0, .85, -.14], torso: [41, 0, 0], neck: [-8, 0, 0], ...bell(.68, .2, .26), legs: rdlStance };

// Floor bridge: shoulder blades and head stay down at z -.4 while the pelvis rises about the shoulders.
const lie: Pose = { hips: [0, .114, .1], torso: [-90, 0, 0], neck: [-7, 0, 0],
  arms: plantedHand(.26, .14, [1, -.36, 0], [.14, 1]) };
const up: Pose = { hips: [0, .31, .057], torso: [-114, 0, 0], neck: [36, 0, 0] };
const bridgeKeys = (pose: Pose): Key[] => [[0, {}], [.4, pose, 'out'], [.55, pose], [.95, {}, 'smooth'], [1, {}]];

// 45 degree back extension bench: hips fixed on the pad, ankles hooked under rollers, legs run down and back.
const beFrame: Prop[] = [
  { kind: 'pad', pos: [0, .583, -.04], rot: [-45, 0, 0], size: [.4, .1, .28] },
  { kind: 'roller', pos: [0, .39, -.63], length: .3, r: .04 }, { kind: 'roller', pos: [0, .5, -.52], length: .3, r: .04 },
  { kind: 'box', pos: [0, .27, -.64], rot: [-135, 0, 0], size: [.34, .03, .26] },
  ...[1, -1].flatMap((x): Prop[] => [
    { kind: 'tube', path: [[x * .28, .02, -.95], [x * .28, .02, .6]], r: .02 },
    { kind: 'tube', path: [[x * .28, .02, -.8], [x * .28, .26, -.62], [x * .28, .56, -.06], [x * .28, .6, -.05]], r: .02 },
    { kind: 'tube', path: [[x * .28, .02, .5], [x * .28, .55, .12], [x * .28, .6, -.05]], r: .02 }]),
];
const beBase: Pose = {
  hips: [0, .9, 0], torso: [45, 0, 0], neck: [0, 0, 0],
  armL: { in: 'chest', hand: [-.09, 1.37, .24], elbow: [.6, -.5, .6], twist: 90 }, armR: { in: 'chest', hand: [.09, 1.27, .29], elbow: [-.6, -.5, .6], twist: 90 },
  legs: { foot: [.12, .285, -.615], knee: [.1, -1, .3], pitch: 45, toeOut: 4 },
};

// Kettlebell swing: arms stay straight, the bell is hiked between the thighs then floats out in line with the arms.
const swArm = (dir: Vec3, a: number): Pose => ({ arms: { in: 'world', dir, bend: 0, elbow: [1, 0, 0], twist: 90 }, props: { kb: { rot: [a, 0, 0] } } });
const swStance: Leg = { foot: [.28, 0, .078], knee: [.6, 0, 1], toeOut: 22 };
const swLow: Pose = { hips: [0, .62, -.25], torso: [60, 0, 0], neck: [-25, 0, 0], legs: swStance, ...swArm([-.04, -.8, -.5], 37) };
const swHang: Pose = { hips: [0, .8, -.03], torso: [18, 0, 0], neck: [-12, 0, 0], legs: swStance, ...swArm([-.03, -.9, .4], -24) };
const swTop: Pose = { hips: [0, .87, .1], torso: [-4, 0, 0], neck: [-3, 0, 0], legs: swStance, ...swArm([-.01, .02, .98], -91) };

const allFours: Pose = {
  hips:[0,.475,0], torso:[85,0,0],
  arms:plantedHand(.2,.59,[.45,0,-1]),
  legs:{ in:'world', dir:[.08,-1,0], bend:97, knee:[0,0,1], ankle:43 },
};
const sideLying: Pose = {
  hips:[0,.185,0], torso:[0,0,-90], spine:[0,6,0],
  armR:{ dir:[-.05,1,.2], elbow:[0,0,-1], bend:14, twist:110, grip:0 },
  armL:plantedHand(-.41,.31,[1,.3,0],[-.4,1]),
};
const cuff: { in: Space; pos: Vec3 } = { in:'shinL', pos:[.07,.115,.074] };
const ropePull = (y: number, z: number): Pose => ({ arms:{ hand:[.05,y,z], thumb:[0,0,1], elbow:[.4,0,-1] },
  props:{ knot:{ pos:[0,y-.055,z-.21] } } });

export default {
  deadlift: {
    duration: 4.6, view: 130,
    props: [{ kind: 'barbell', at: 'hands', plate: .21 }],
    base: { hips: [0, .886, .079], torso: [0, 0, 0], neck: [-5, 0, 0], ...hung(.481, .081, 12), legs: stance },
    keys: [[0, {}],
      [.3, dlMid, 'in'], [.48, dlLow, 'out'], [.6, dlLow],
      [.8, dlMid, 'in'], [1, {}, 'out']],
  },

  sumo_deadlift: {
    duration: 4.6, view: 130,
    props: [{ kind: 'barbell', at: 'hands', plate: .21 }],
    base: { hips: [0, .83, .079], torso: [0, 0, 0], neck: [-5, 0, 0], ...hung(.156, .11, 8), legs: sumoStance },
    keys: [[0, {}], [.3, sumoMid, 'in'], [.48, sumoLow, 'out'], [.6, sumoLow], [.8, sumoMid, 'in'], [1, {}, 'out']],
  },
  kettlebell_deadlift: {
    duration: 4, view: 130,
    props: [{ kind: 'kettlebell', at: 'hands' }],
    base: { hips: [0, .864, .079], torso: [0, 0, 0], neck: [-5, 0, 0], ...hung(.011, .211, 6.8), legs: kbStance },
    keys: [[0, {}], [.3, kbMid, 'in'], [.48, kbLow, 'out'], [.6, kbLow], [.8, kbMid, 'in'], [1, {}, 'out']],
  },
  romanian: {
    duration: 4.6, view: 130,
    props: [{ kind: 'barbell', at: 'hands' }],
    base: { hips: [0, .884, .079], torso: [0, 0, 0], neck: [-5, 0, 0], ...bell(.85, .22, .26), legs: rdlStance },
    keys: [[0, {}], [.3, rdlMid, 'in'], [.5, rdlLow, 'out'], [.6, rdlLow], [.8, rdlMid, 'in'], [1, {}, 'out']],
  },
  dumbbell_rdl: {
    duration: 4.6, view: 130,
    props: [{ kind: 'dumbbell', at: 'handL' }, { kind: 'dumbbell', at: 'handR' }],
    base: { hips: [0, .884, .079], torso: [0, 0, 0], neck: [-5, 0, 0], ...bell(.83, .2, .24), legs: rdlStance },
    keys: [[0, {}],
      [.15, { hips: [0, .87, -.03], torso: [20, 0, 0], ...bell(.78, .195, .23) }], [.3, { ...rdlMid, torso: [41, 0, 0], ...bell(.67, .19, .22) }, 'in'], [.5, { ...rdlLow, ...bell(.51, .17, .2) }, 'out'], [.6, { ...rdlLow, ...bell(.51, .17, .2) }],
      [.8, { ...rdlMid, torso: [41, 0, 0], ...bell(.67, .19, .22) }, 'in'], [.85, { hips: [0, .87, -.03], torso: [20, 0, 0], ...bell(.78, .195, .23) }], [1, {}, 'out']],
  },

  hip_thrust: {
    duration: 4, view: 60,
    props: [
      { kind: 'pad', pos: [0, .375, -.17], size: [.75, .07, .3] },
      ...[1, -1].map((x): Prop => ({ kind: 'box', pos: [x * .3, .175, -.17], size: [.06, .35, .28] })),
      { kind: 'roller', in: 'hips', pos: [0, .94, .27], r: .045, length: .4 },
      { kind: 'barbell', in: 'hips', pos: [0, .94, .27] },
    ],
    base: {
      hips: [0, .53, .38], torso: [-90, 0, 0], neck: [10, 0, 0],
      arms: { in: 'hips', hand: [.3, .94, .27], elbow: [.6, -.5, -1], thumb: [-1, 0, 0] },
      legs: { foot: [.17, 0, .8], knee: [.15, 1, .4], toeOut: 6 },
    },
    keys: [[0, {}], [.1, {}], [.5, { hips: [0, .26, .29], torso: [-47, 0, 0] }], [.6, { hips: [0, .26, .29], torso: [-47, 0, 0] }], [.88, {}], [1, {}]],
  },

  bridge: {
    duration: 3.6, view: 60,
    props: [],
    base: { ...lie, legs: { foot: [.17, 0, .45], knee: [.15, 1, .2], toeOut: 6 } },
    keys: bridgeKeys(up),
  },
  single_bridge: {
    duration: 4.2, view: 60,
    props: [],
    base: { ...lie, legR: { in: 'world', dir: [-.05, .77, .64], bend: 90, knee: [0, 0, -1] }, legL: { foot: [.1, 0, .45], knee: [.1, 1, .2], toeOut: 6 } },
    keys: bridgeKeys(up),
  },

  cable_kickback: {
    duration: 3.6, view: 130,
    props: [
      { kind: 'tower', pos: [0, 0, .55], rot: [0, 180, 0], height: 2, pulley: .2 },
      { kind: 'pad', in: 'shinR', pos: [-.07, .11, .074], size: [.11, .08, .11] },
      { kind: 'line', path: [[0, .2, .55], { in: 'shinR', pos: [-.07, .11, .074] }], r: .006 },
    ],
    base: {
      hips: [0, .878, -.04], torso: [20, 0, 0], neck: [-18, 0, 0],
      arms: { hand: [.13, 1.1, .59], elbow: [.6, -.5, -.3], thumb: [0, 1, 0] },
      legL: { foot: [.12, 0, 0], knee: [.1, 0, 1], toeOut: 6 },
      legR: { in: 'world', dir: [-.05, -1, .28], bend: 48, knee: [0, 0, 1], ankle: 0 },
    },
    keys: [[0, {}],
      [.35, { legR: { in: 'world', dir: [-.12, -.91, -.4], bend: 5, knee: [0, 0, 1], ankle: -5 } }, 'out'],
      [.47, { legR: { in: 'world', dir: [-.12, -.91, -.4], bend: 5, knee: [0, 0, 1], ankle: -5 } }],
      [.95, {}], [1, {}]],
  },

  back_extension: {
    duration: 4.2, view: 60,
    props: beFrame,
    base: beBase,
    keys: [[0, {}], [.1, {}], [.5, { torso: [125, 0, 0] }], [.6, { torso: [125, 0, 0] }], [.9, {}], [1, {}]],
  },
  swing: {
    duration: 3.2, view: 60,
    props: [{ kind: 'kettlebell', id: 'kb', at: 'hands' }],
    base: swLow,
    keys: [[0, {}], [.3, swTop, 'out'], [.4, swTop], [.55, swHang, 'in'], [.8, swLow, 'out'], [1, {}]],
  },

  single_hip_thrust: {
    duration:3.6, view:62,
    props:[{ kind:'pad', pos:[0,.375,-.17], size:[.75,.07,.3] },
      ...[1,-1].map((x): Prop => ({ kind:'box', pos:[x*.3,.175,-.17], size:[.06,.35,.28] }))],
    base:{ hips:[0,.29,.29], torso:[-50,0,0], neck:[14,0,0],
      arms:{ in:'chest', hand:[.064,1.323,.275], elbow:[.7,-1,.3], twist:80, grip:.2 },
      legL:{ foot:[.125,0,.8], knee:[.1,1,.4] },
      legR:{ in:'world', dir:[-.05,1,.22], bend:90, knee:[0,0,-1] } },
    keys:bridgeKeys({ hips:[0,.52,.38], torso:[-90,0,0] }),
  },
  frog_pump: {
    duration:2.6, view:36, props:[],
    base:{ ...lie, legs:{ foot:[0,.075,.535], knee:[1,.44,0], tilt:-80, toeOut:-2, pitch:-25 } },
    keys:bridgeKeys(up),
  },
  pull_through: {
    duration:3.4, view:68,
    props:[{ kind:'tower', pos:[0,0,-1.08], height:1.5, pulley:.18 },
      { kind:'ball', id:'knot', r:.025 },
      { kind:'line', path:[[0,.18,-1.08],{ id:'knot', pos:[0,0,0] }] },
      { kind:'line', path:['handL',{ id:'knot', pos:[0,0,0] },'handR'], material:'rope', r:.016 }],
    base:{ hips:[0,.854,.08], legs:{ foot:[.35,0,.078], knee:[1.2,0,1], toeOut:30 }, ...ropePull(.815,.277) },
    keys:[[0,{}],[.27,{ hips:[0,.775,-.13], torso:[34,0,0], ...ropePull(.635,.085) },'in'],
      [.55,{ hips:[0,.675,-.265], torso:[68,0,0], ...ropePull(.425,-.09) },'out'],
      [.74,{ hips:[0,.775,-.13], torso:[34,0,0], ...ropePull(.635,.085) },'in'],[.94,{},'out'],[1,{}]],
  },
  reverse_hyper: {
    duration:3.6, view:115,
    props:[{ kind:'bench', pos:[0,0,.43], top:.82, length:.39, seat:.27, width:.36 },
      { kind:'tube', path:[[0,.79,.6],[0,.79,.735],[0,.82,.735]] },
      { kind:'bar', pos:[0,.82,.735], length:.5 }],
    base:{ hips:[0,1,0], torso:[90,0,0],
      arms:{ hand:[.21,.82,.735], elbow:[1,0,-.4], thumb:[-1,0,0] },
      legs:{ in:'world', dir:[.03,-1,-.17], bend:7, knee:[0,-.17,1], ankle:28 } },
    keys:bridgeKeys({ legs:{ dir:[.03,0,-1], knee:[0,-1,0] } }),
  },
  donkey_kick: {
    duration:3.2, view:115, props:[], base:allFours,
    keys:bridgeKeys({ legL:{ dir:[.08,.06,-1], knee:[0,-1,0], bend:90, ankle:0 } }),
  },
  fire_hydrant: {
    duration:3, view:145, props:[], base:allFours,
    keys:bridgeKeys({ legL:{ dir:[1,-.32,0], bend:90, ankle:12 } }),
  },
  clamshell: {
    duration:3.2, view:145, props:[],
    // Own arms and head (sideLying is shared): head rests on the bottom arm, top hand rests on the top hip so it stays visible from behind.
    base:{ ...sideLying, neck:[0,10,0],
      armR:{ dir:[-.1,1,.25], elbow:[0,0,-1], bend:14, twist:110, grip:0 },
      armL:{ hand:[-.16,.325,-.01], elbow:[0,.3,-1], fingers:[.5,-.5,.75], palm:[0,-1,0], grip:.4 },
      legR:{ foot:[.64,.066,.04], knee:[0,0,1], tilt:-90, pitch:-19, toeOut:-43 },
      legL:{ foot:[.64,.12,.04], knee:[0,0,1], tilt:90, pitch:19, toeOut:43 } },
    keys:bridgeKeys({ legL:{ knee:[0,.68,.9] } }),
  },
  side_leg_raise: {
    duration:3.2, view:150, props:[],
    // Own arms and head (sideLying is shared): head rests on the bottom arm, top hand rests on the top hip.
    base:{ ...sideLying, neck:[0,10,0],
      armR:{ dir:[-.1,1,.25], elbow:[0,0,-1], bend:14, twist:110, grip:0 },
      armL:{ hand:[-.16,.325,-.01], elbow:[0,.3,-1], fingers:[.5,-.5,.75], palm:[0,-1,0], grip:.4 },
      legL:{ dir:[-.105,-1,0], bend:3, knee:[0,0,1] }, legR:{ dir:[.035,-1,0], bend:3, knee:[0,0,1] } },
    keys:bridgeKeys({ legL:{ dir:[.8,-1,0] } }),
  },
  cable_abduction: {
    duration:3, view:153,
    props:[{ kind:'tower', pos:[-.63,0,.05], rot:[0,90,0], height:1.65, pulley:.12 },
      { kind:'pad', ...cuff, size:[.105,.065,.11] },{ kind:'line', path:[[-.63,.12,.05],cuff] },
      { kind:'tube', path:[[-.56,1.09,.05],[-.78,1.09,.05]] },
      { kind:'bar', pos:[-.56,1.18,.05], length:.18, rot:[0,0,90] }],
    base:{ hips:[0,.88,.05], legR:{ foot:[-.06,0,.05], knee:[0,0,1] },
      legL:{ dir:[.02,-1,.19], knee:[0,0,1], bend:6 },
      armR:{ hand:[-.56,1.18,.05], elbow:[0,-1,-.45], thumb:[0,1,0] },
      armL:{ hand:[.2,.967,.125], elbow:[1,.2,-.5], twist:90, grip:.15 } },
    keys:bridgeKeys({ legL:{ dir:[.84,-1,.17] } }),
  },
} satisfies Clips;
