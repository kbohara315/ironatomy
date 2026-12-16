// Barbell hinge hold: bar through both fists, thumbs toward the midline (overhand), arms hanging straight.
const bell = (y, z, w = .28, elbow = [1, -.2, -1]) => ({ arms: { hand: [w, y, z], elbow, thumb: [-1, 0, 0] } });
const stance = { foot: [.13, 0, .078], knee: [.2, 0, 1], toeOut: 8 };

const dlMid = { hips: [0, .67, -.244], torso: [56, 0, 0], neck: [-25, 0, 0], ...bell(.47, .17) };
const dlLow = { hips: [0, .55, -.3], torso: [66, 0, 0], neck: [-28, 0, 0], ...bell(.21, .17) };

const sumoStance = { foot: [.38, 0, .078], knee: [.8, 0, 1], toeOut: 34 };
const sumoLow = { hips: [0, .44, -.26], torso: [48, 0, 0], neck: [-28, 0, 0], ...bell(.21, .1, .13), legs: sumoStance };
const sumoMid = { hips: [0, .62, -.22], torso: [40, 0, 0], neck: [-22, 0, 0], ...bell(.47, .13, .13), legs: sumoStance };

// Kettlebell held by both hands on the handle.
const handle = (y, z, elbow = [1, -.2, -1]) => ({ arms: { hand: [.06, y, z], elbow, thumb: [-1, 0, 0] } });
const kbStance = { foot: [.26, 0, .078], knee: [.5, 0, 1], toeOut: 20 };
const kbLow = { hips: [0, .55, -.34], torso: [58, 0, 0], neck: [-28, 0, 0], ...handle(.27, .08), legs: kbStance };
const kbMid = { hips: [0, .66, -.32], torso: [52, 0, 0], neck: [-24, 0, 0], ...handle(.5, .13), legs: kbStance };

// Barbell Romanian deadlift: soft knees, hips travel back, bar slides down the thighs to just below the knees.
const rdlStance = { foot: [.12, 0, .078], knee: [.15, 0, 1], toeOut: 8 };
const rdlLow = { hips: [0, .78, -.2], torso: [50, 0, 0], neck: [-25, 0, 0], ...bell(.55, .18, .26), legs: rdlStance };
const rdlMid = { hips: [0, .84, -.1], torso: [32, 0, 0], neck: [-15, 0, 0], ...bell(.7, .2, .26), legs: rdlStance };

// Floor bridge: shoulder blades and head stay down at z -.4 while the pelvis rises about the shoulders.
const lie = { hips: [0, .11, .1], torso: [-90, 0, 0], neck: [0, 0, 0],
  arms: { hand: [.26, .04, .12], elbow: [.3, .5, 0], fingers: [0, 0, 1], palm: [0, -1, 0], grip: 0 } };
const up = { hips: [0, .31, .057], torso: [-114, 0, 0], neck: [24, 0, 0] };
const bridgeKeys = pose => [[0, {}], [.4, pose, 'out'], [.55, pose], [.95, {}, 'smooth'], [1, {}]];

// 45 degree back extension bench: hips fixed on the pad, ankles hooked under rollers, legs run down and back.
const beFrame = [
  { kind: 'pad', pos: [0, .62, -.04], rot: [-45, 0, 0], size: [.4, .1, .28] },
  { kind: 'roller', pos: [0, .39, -.63], length: .3, r: .04 }, { kind: 'roller', pos: [0, .5, -.52], length: .3, r: .04 },
  { kind: 'box', pos: [0, .27, -.64], rot: [-135, 0, 0], size: [.34, .03, .26] },
  ...[1, -1].flatMap(x => [
    { kind: 'tube', path: [[x * .24, .02, -.95], [x * .24, .02, .6]], r: .02 },
    { kind: 'tube', path: [[x * .24, .02, -.8], [x * .24, .26, -.62], [x * .24, .56, -.06], [x * .24, .6, -.05]], r: .02 },
    { kind: 'tube', path: [[x * .24, .02, .5], [x * .24, .55, .12], [x * .24, .6, -.05]], r: .02 }]),
];
const beBase = {
  hips: [0, .9, 0], torso: [45, 0, 0], neck: [0, 0, 0],
  armL: { in: 'chest', hand: [-.09, 1.37, .24], elbow: [.6, -.5, .6], twist: 90 }, armR: { in: 'chest', hand: [.09, 1.27, .29], elbow: [-.6, -.5, .6], twist: 90 },
  legs: { foot: [.12, .285, -.615], knee: [.1, -1, .3], pitch: 45, toeOut: 4 },
};

// Kettlebell swing: arms stay straight, the bell is hiked between the thighs then floats out in line with the arms.
const swArm = (dir, a) => ({ arms: { in: 'world', dir, bend: 0, elbow: [1, 0, 0], twist: 90 }, props: { kb: { rot: [a, 0, 0] } } });
const swStance = { foot: [.28, 0, .078], knee: [.6, 0, 1], toeOut: 22 };
const swLow = { hips: [0, .62, -.25], torso: [60, 0, 0], neck: [-25, 0, 0], legs: swStance, ...swArm([-.04, -.8, -.5], 37) };
const swHang = { hips: [0, .8, -.03], torso: [18, 0, 0], neck: [-12, 0, 0], legs: swStance, ...swArm([-.03, -.9, .4], -24) };
const swTop = { hips: [0, .87, .1], torso: [-4, 0, 0], neck: [-3, 0, 0], legs: swStance, ...swArm([-.01, .02, .98], -91) };

export default {
  deadlift: {
    duration: 4.6, view: 130,
    props: [{ kind: 'barbell', at: 'hands', plate: .21 }],
    base: { hips: [0, .886, .079], torso: [0, 0, 0], neck: [-5, 0, 0], ...bell(.85, .2, .26), legs: stance },
    keys: [[0, {}],
      [.3, dlMid, 'in'], [.48, dlLow, 'out'], [.6, dlLow],
      [.8, dlMid, 'in'], [1, {}, 'out']],
  },

  sumo_deadlift: {
    duration: 4.6, view: 130,
    props: [{ kind: 'barbell', at: 'hands', plate: .21 }],
    base: { hips: [0, .83, .079], torso: [0, 0, 0], neck: [-5, 0, 0], ...bell(.8, .19, .13), legs: sumoStance },
    keys: [[0, {}], [.3, sumoMid, 'in'], [.48, sumoLow, 'out'], [.6, sumoLow], [.8, sumoMid, 'in'], [1, {}, 'out']],
  },
  kettlebell_deadlift: {
    duration: 4, view: 130,
    props: [{ kind: 'kettlebell', at: 'hands' }],
    base: { hips: [0, .864, .079], torso: [0, 0, 0], neck: [-5, 0, 0], ...handle(.84, .24), legs: kbStance },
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
    base: { hips: [0, .884, .079], torso: [0, 0, 0], neck: [-5, 0, 0], ...bell(.85, .2, .24), legs: rdlStance },
    keys: [[0, {}],
      [.3, { ...rdlMid, ...bell(.7, .2, .22) }, 'in'], [.5, { ...rdlLow, ...bell(.55, .17, .2) }, 'out'], [.6, { ...rdlLow, ...bell(.55, .17, .2) }],
      [.8, { ...rdlMid, ...bell(.7, .2, .22) }, 'in'], [1, {}, 'out']],
  },

  hip_thrust: {
    duration: 4, view: 60,
    props: [
      { kind: 'pad', pos: [0, .385, -.17], size: [.75, .07, .3] },
      ...[1, -1].map(x => ({ kind: 'box', pos: [x * .3, .175, -.17], size: [.06, .35, .28] })),
      { kind: 'roller', in: 'hips', pos: [0, .886, .24], r: .045, length: .4 },
      { kind: 'barbell', in: 'hips', pos: [0, .886, .24] },
    ],
    base: {
      hips: [0, .5, .38], torso: [-90, 0, 0], neck: [10, 0, 0],
      arms: { in: 'hips', hand: [.3, .886, .24], elbow: [.6, -.5, -1], thumb: [-1, 0, 0] },
      legs: { foot: [.17, 0, .8], knee: [.15, 1, .4], toeOut: 6 },
    },
    keys: [[0, {}], [.1, {}], [.5, { hips: [0, .22, .29], torso: [-55, 0, 0] }], [.6, { hips: [0, .22, .29], torso: [-55, 0, 0] }], [.88, {}], [1, {}]],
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
    base: { ...lie, legR: { in: 'world', dir: [-.05, 1, .1], bend: 90, knee: [0, 0, -1] }, legL: { foot: [.1, 0, .45], knee: [.1, 1, .2], toeOut: 6 } },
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
      hips: [0, .87, -.06], torso: [20, 0, 0], neck: [-18, 0, 0],
      arms: { hand: [.13, 1.1, .59], elbow: [.6, -.5, -.3], thumb: [0, 1, 0] },
      legL: { foot: [.12, 0, 0], knee: [.1, 0, 1], toeOut: 6 },
      legR: { in: 'world', dir: [-.05, -1, .15], bend: 16, knee: [0, 0, 1], ankle: 0 },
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
};
