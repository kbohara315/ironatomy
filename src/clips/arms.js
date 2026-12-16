// Standing curl family: upper arms hang still just clear of the hips, forearms fold forward (elbow hint points back).
const stand = { hips: [0, .884, .079], legs: { foot: [.13, 0, .078], knee: [.2, 0, 1], toeOut: 8 } };
const curl = (twist, bend, dir = [.22, -1, .06]) => ({ arms: { dir, bend, elbow: [0, 0, -1], twist } });
const curlKeys = (twist, top, extra = {}) => [[0, {}], [.45, { ...curl(twist, top), ...extra }, 'out'], [.55, { ...curl(twist, top), ...extra }], [1, {}]];

// Bench setup shared by the lying/bench exercises.
const bench = { kind: 'bench', pos: [0, 0, -.1], length: .95, seat: .3 };
const lying = { hips: [0, .53, .02], torso: [-90, 0, 0], legs: { foot: [.2, 0, .36], knee: [.25, 1, .4] } };

// Plank geometry: straight body line rising alpha degrees from the ankles (fixed) to the hips.
const plank = (alpha) => {
  const r = alpha * Math.PI / 180;
  return { hips: [0, .15 + .82 * Math.sin(r), -1.27 + .82 * Math.cos(r)], torso: [90 - alpha, 0, 0] };
};

export default {
  dumbbell_curl: {
    duration: 3.4, view: 50,
    props: [{ kind: 'dumbbell', at: 'handL', rot: [0, 0, 0] }, { kind: 'dumbbell', at: 'handR' }],
    base: { ...stand, ...curl(0, 4) },
    keys: curlKeys(0, 112),
  },
  barbell_curl: {
    duration: 3.6, view: 50,
    props: [{ kind: 'barbell', at: 'hands', plate: .17 }],
    base: { ...stand, ...curl(0, 4) },
    keys: curlKeys(0, 125),
  },
  hammer_curl: {
    duration: 3.4, view: 50,
    props: [{ kind: 'dumbbell', at: 'handL' }, { kind: 'dumbbell', at: 'handR' }],
    base: { ...stand, ...curl(90, 4) },
    keys: curlKeys(90, 128),
  },
  reverse_curl: {
    duration: 3.6, view: 50,
    props: [{ kind: 'barbell', at: 'hands', plate: .17 }],
    base: { ...stand, ...curl(170, 4) },
    keys: curlKeys(170, 115),
  },
  preacher_curl: {
    duration: 3.6, view: 60,
    props: [
      { kind: 'box', pos: [0, .2, -.12], size: [.3, .4, .3], material: 'frame' },
      { kind: 'pad', pos: [0, .43, -.1], size: [.34, .05, .34] },
      { kind: 'tube', path: [[0, .02, -.3], [0, .02, .62], [0, .78, .2]], r: .025 },
      { kind: 'pad', pos: [0, .844, .137], rot: [53, 0, 0], size: [.3, .06, .32] },
      { kind: 'ezbar', at: 'hands' },
    ],
    base: {
      hips: [0, .55, .0], torso: [8, 0, 0],
      legs: { foot: [.15, 0, .45], knee: [.1, 1, 1] },
      arms: { dir: [0, -.8, .6], elbow: [0, -1, -1], twist: 0, bend: 12, in: 'world' },
    },
    keys: [[0, {}], [.45, { arms: { dir: [0, -.8, .6], elbow: [0, -1, -1], twist: 0, bend: 135, in: 'world' } }, 'out'],
      [.52, { arms: { dir: [0, -.8, .6], elbow: [0, -1, -1], twist: 0, bend: 135, in: 'world' } }], [1, {}]],
  },
  cable_curl: {
    duration: 3.6, view: 50,
    props: [{ kind: 'tower', pos: [0, 0, .95], rot: [0, 180, 0], pulley: .25, height: 2 },
      { kind: 'bar', at: 'hands', length: .7, r: .015 },
      { kind: 'line', path: [[0, .25, .95], 'hands'], r: .006, material: 'cable' }],
    base: { ...stand, ...curl(0, 8) },
    keys: curlKeys(0, 125),
  },
  band_curl: {
    duration: 3.6, view: 50,
    props: [{ kind: 'line', path: ['handL', [.17, .02, .1], [-.17, .02, .1], 'handR'], r: .012, material: 'band' }],
    base: { ...stand, ...curl(0, 4) },
    keys: curlKeys(0, 125),
  },
  pushdown: {
    duration: 3.2, view: 55,
    props: [{ kind: 'tower', pos: [0, 0, .5], rot: [0, 180, 0], pulley: 1.85, height: 2 },
      { kind: 'line', path: [[0, 1.85, .5], 'hands'], r: .007, material: 'cable' },
      { kind: 'line', path: ['hands', 'handL'], r: .014, material: 'rope' },
      { kind: 'line', path: ['hands', 'handR'], r: .014, material: 'rope' }],
    base: { ...stand, arms: { dir: [.2, -1, .05], bend: 95, elbow: [.3, 0, -1], twist: 90 } },
    keys: [[0, {}], [.45, { arms: { dir: [.2, -1, .05], bend: 4, elbow: [.3, 0, -1], twist: 90 } }, 'out'],
      [.52, { arms: { dir: [.2, -1, .05], bend: 4, elbow: [.3, 0, -1], twist: 90 } }], [1, {}]],
  },
  extension: {
    duration: 4, view: 55,
    props: [{ kind: 'dumbbell', at: 'hands', rot: [0, 0, 90] }],
    base: { ...stand, arms: { hand: [.06, 1.88, 0], elbow: [.6, 0, .8], twist: 90 } },
    keys: [[0, {}], [.25, { arms: { hand: [.06, 1.74, -.17], elbow: [.35, .6, .7] } }, 'in'], [.5, { arms: { hand: [.06, 1.5, -.2], elbow: [.2, 1, .3] } }, 'out'],
      [.58, { arms: { hand: [.06, 1.5, -.2], elbow: [.2, 1, .3] } }], [.8, { arms: { hand: [.06, 1.74, -.17], elbow: [.35, .6, .7] } }, 'in'], [1, {}, 'out']],
  },
  skull_crusher: {
    duration: 3.6, view: 70,
    props: [bench, { kind: 'ezbar', at: 'hands' }],
    base: { ...lying, arms: { in: 'world', dir: [.02, 1, 0], bend: 6, elbow: [0, 0, 1], twist: 170 } },
    keys: [[0, {}], [.5, { arms: { in: 'world', dir: [.02, 1, 0], bend: 100, elbow: [0, 0, 1], twist: 170 } }], [.56, { arms: { in: 'world', dir: [.02, 1, 0], bend: 100, elbow: [0, 0, 1], twist: 170 } }], [1, {}]],
  },
  kickback: {
    duration: 3.4, view: 80,
    props: [{ kind: 'dumbbell', at: 'handL' }, { kind: 'dumbbell', at: 'handR' }],
    base: {
      hips: [0, .83, -.1], torso: [55, 0, 0], neck: [-30, 0, 0], legs: { foot: [.13, 0, .078], knee: [.2, 0, 1], toeOut: 8 },
      arms: { in: 'world', dir: [.36, -.4, -.85], elbow: [0, .9, -.42], bend: 90, twist: 90 },
    },
    keys: [[0, {}], [.45, { arms: { in: 'world', dir: [.36, -.4, -.85], elbow: [0, .9, -.42], bend: 6, twist: 90 } }, 'out'],
      [.55, { arms: { in: 'world', dir: [.36, -.4, -.85], elbow: [0, .9, -.42], bend: 6, twist: 90 } }], [1, {}]],
  },
  close_press: {
    duration: 3.2, view: 55,
    props: [bench, { kind: 'rack', pos: [0, 0, -.95], hook: 1.02, height: 1.2 }, { kind: 'barbell', at: 'hands' }],
    base: { ...lying, arms: { hand: [.16, 1.06, -.5], elbow: [.2, -1, .3], thumb: [-1, 0, 0], protract: -8 } },
    keys: [[0, {}], [.45, { arms: { hand: [.16, .79, -.4] } }], [.52, { arms: { hand: [.16, .79, -.4] } }], [1, {}]],
  },
  diamond: {
    duration: 3.4, view: 60,
    props: [],
    base: {
      ...plank(18), neck: [8, 0, 0],
      arms: { hand: [.07, .035, .05], elbow: [1, 2, -.3], fingers: [-1.5, 0, 1], palm: [-.5, -1, 0], grip: 0 },
      legs: { foot: [.08, .02, -1.36], knee: [0, -1, 0], heel: 60 },
    },
    keys: [[0, {}], [.5, { ...plank(4) }], [.58, { ...plank(4) }], [1, {}]],
  },
}
