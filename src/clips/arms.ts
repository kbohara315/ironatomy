import { plantedHand } from './plantedHand.ts'
import type { Arm, Clips, Key, LinePoint, Pose, Prop, Vec3 } from '../types.ts'

// Standing curl family: upper arms hang still just clear of the hips, forearms fold forward (elbow hint points back).
const stand = { hips: [0, .884, .079], legs: { foot: [.13, 0, .078], knee: [.2, 0, 1], toeOut: 8 } } satisfies Pose;
const curl = (twist: number, bend: number, dir: Vec3 = [.22, -1, .06]) => ({ arms: { dir, bend, elbow: [0, 0, -1], twist } } satisfies Pose);
const curlKeys = (twist: number, top: number, extra: Pose = {}, dir?: Vec3): Key[] => [[0, {}], [.45, { ...curl(twist, top, dir), ...extra }, 'out'], [.55, { ...curl(twist, top, dir), ...extra }], [1, {}]];

// Bench setup shared by the lying/bench exercises.
const bench = { kind: 'bench', pos: [0, 0, -.1], length: .95, seat: .3 } satisfies Prop;
const lying = { hips: [0, .53, .02], torso: [-90, 0, 0], legs: { foot: [.2, 0, .36], knee: [.25, 1, .4] } } satisfies Pose;

// Plank geometry: straight body line rising alpha degrees from the ankles (fixed) to the hips.
const plank = (alpha: number) => {
  const r = alpha * Math.PI / 180;
  return { hips: [0, .15 + .82 * Math.sin(r), -1.27 + .82 * Math.cos(r)], torso: [90 - alpha, 0, 0] } satisfies Pose;
};

const weights = (['handL','handR'] as const).map(at => ({ kind:'dumbbell', at } satisfies Prop))
const sides = [1,-1]
const tower = (pulley: number, z: number, x = 0) => ({ kind:'tower', pos:[x,0,z], rot:[0,z > 0 ? 180 : 0,0], pulley } satisfies Prop)
const cable = (from: LinePoint, to: LinePoint) => ({ kind:'line', path:[from,to], r:.005 } satisfies Prop)
const rope = (y: number,z: number): Prop[] => [
  { kind:'bar', id:'clip', at:'hands', pos:[0,y,z], length:.035 },
  ...(['handL','handR'] as const).map((hand): Prop => ({ kind:'line', material:'rope', r:.014, path:[{id:'clip',pos:[0,0,0]},hand] })),
]
const both = (bend: number) => ({ arms:{ bend } } satisfies Pose)
const flex = (bend: number, start=.41): Key[] => [[0,{}],[start,both(bend)],[start+.07,both(bend)],[1,{}]]
const pressDown = { ...stand, arms:{ dir:[.15,-1,.23], elbow:[0,0,-1], bend:96, twist:170 } } satisfies Pose
const overhead = { dir:[.07,1,-.12], elbow:[0,0,1], bend:4, twist:90 } satisfies Arm
const idle = { dir:[-.22,-1,.04], elbow:[0,0,-1], bend:8, twist:90 } satisfies Arm

export default {
  curl: { duration:3, view:47, props:[], base:{ ...stand, legs:{ dir:[.051,-1,.003], bend:0, knee:[-.096,0,1] }, ...curl(0, 4) }, keys:curlKeys(0, 122) },
  dumbbell_curl: {
    duration: 3.4, view: 50,
    props: [{ kind: 'dumbbell', at: 'handL', rot: [0, 0, 0] }, { kind: 'dumbbell', at: 'handR' }],
    base: { ...stand, ...curl(0, 4) },
    keys: curlKeys(0, 106, {}, [.22,-1,.4]),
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
    keys: curlKeys(90, 120, {}, [.22,-1,.4]),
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
      { kind: 'pad', pos: [0, .42, -.1], size: [.34, .05, .34] },
      { kind: 'tube', path: [[0, .02, -.3], [0, .02, .62], [0, .78, .2]], r: .025 },
      { kind: 'pad', pos: [0, .789, .239], rot: [53, 0, 0], size: [.3, .06, .11] },
      { kind: 'ezbar', at: 'hands' },
    ],
    base: {
      hips: [0, .555, -.02], torso: [8, 0, 0],
      legs: { foot: [.15, 0, .45], knee: [.1, 1, 1] },
      arms: { dir: [0, -.72, .69], elbow: [0, -1, -1], twist: 0, bend: 12, in: 'world' },
    },
    keys: [[0, {}], [.45, { arms: { dir: [0, -.72, .69], elbow: [0, -1, -1], twist: 0, bend: 118, in: 'world' } }, 'out'],
      [.52, { arms: { dir: [0, -.72, .69], elbow: [0, -1, -1], twist: 0, bend: 118, in: 'world' } }], [1, {}]],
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
    base: { ...stand, arms: { hand: [.06, 2, 0], elbow: [.6, 0, .8], twist: 90 } },
    keys: [[0, {}], [.25, { arms: { hand: [.06, 1.74, -.17], elbow: [.35, .6, .7] } }, 'in'], [.5, { arms: { hand: [.06, 1.5, -.2], elbow: [.2, 1, .3] } }, 'out'],
      [.58, { arms: { hand: [.06, 1.5, -.2], elbow: [.2, 1, .3] } }], [.8, { arms: { hand: [.06, 1.74, -.17], elbow: [.35, .6, .7] } }, 'in'], [1, {}, 'out']],
  },
  skull_crusher: {
    duration: 3.6, view: 70,
    props: [bench, { kind: 'ezbar', at: 'hands' }],
    base: { ...lying, neck: [-9, 0, 0], arms: { in: 'world', dir: [.02, 1, 0], bend: 6, elbow: [0, 0, 1], twist: 170 } },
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
    base: { ...lying, hips: [0, .528, .02], torso: [-88, 0, 0], neck: [-18, 0, 0], arms: { hand: [.16, 1.092, -.5], elbow: [.2, -1, .3], thumb: [-1, 0, 0], protract: -8 } },
    keys: [[0, {}], [.12, { hips: [0, .533, .02] }], [.45, { hips: [0, .533, .02], arms: { hand: [.16, .802, -.4] } }], [.52, { hips: [0, .533, .02], arms: { hand: [.16, .802, -.4] } }], [.8, { hips: [0, .533, .02] }], [1, {}]],
  },
  diamond: {
    duration: 3.4, view: 60,
    props: [],
    base: {
      ...plank(16.3), neck: [8, 0, 0],
      arms: plantedHand(.09, .075, [.6, .3, -1], [-.68, 1]),
      legs: { foot: [.08, .02, -1.36], knee: [0, -1, 0], heel: 60 },
    },
    keys: [[0, {}], [.5, { ...plank(4) }], [.58, { ...plank(4) }], [1, {}]],
  },
  ez_curl: {
    duration:3.3, view:55, props:[{ kind:'ezbar', at:'hands' }],
    base:{ ...stand, ...curl(12,6,[.15,-1,.18]) }, keys:flex(122),
  },
  incline_curl: {
    duration:3.5, view:62, props:[{ ...bench, incline:56 }, ...weights],
    base:{ hips:[0,.54,-.025], torso:[-34,0,0], neck:[12,0,0], legs:{ foot:[.18,0,.45], knee:[.25,.6,1] },
      arms:{ ...curl(0,5,[.27,-1,0]).arms, elbow:[-.82,0,-1], in:'world' } },
    keys:flex(117),
  },
  concentration_curl: {
    duration:3.6, view:32, props:[bench,weights[0]],
    base:{ hips:[0,.55,.09], torso:[49,0,6], neck:[-12,0,0],
      legs:{ foot:[.41,0,.4], knee:[.85,1,1], toeOut:26 },
      armL:{ dir:[.18,-1,.16], elbow:[.48,0,-1], twist:0, bend:7, in:'world' },
      armR:{ hand:[-.36,.55,.42], elbow:[-1,.2,-1], fingers:[0,-.5,1], palm:[0,-1,0], grip:0 } },
    keys:[[0,{}],[.4,{armL:{bend:110}}],[.49,{armL:{bend:110}}],[1,{}]],
  },
  spider_curl: {
    duration:3.4, view:65, props:[{ ...bench, pos:[0,0,-.16], rot:[0,180,0], length:.55, seat:0, incline:45 },...weights],
    base:{ hips:[0,.78,-.165], torso:[45,0,0], legs:{ foot:[.22,0,-.56], knee:[.15,-1,1], heel:24 },
      arms:{ ...curl(0,5,[.21,-1,0]).arms, in:'world' } },
    keys:flex(122),
  },
  drag_curl: {
    duration:3.5, view:72, props:[{ kind:'barbell', at:'hands', plate:.14 }],
    base:{ ...stand, arms:{ hand:[.255,.82,.245], elbow:[.1,0,-1], thumb:[1,0,0] } },
    keys:[[0,{}],[.41,{arms:{hand:[.255,1.205,.306]}}],[.49,{arms:{hand:[.255,1.205,.306]}}],[1,{}]],
  },
  zottman_curl: {
    duration:4, view:40, props:weights, base:{ ...stand,arms:{ ...curl(0,5,[.27,-1,.65]).arms, elbow:[-.29,0,-1] } },
    keys:[[0,{}],[.33,both(119)],[.47,{arms:{bend:119,twist:170}}],[.87,{arms:{twist:170}}],[1,{}]],
  },
  cross_hammer: {
    duration:5.4, view:25, props:weights, base:{ ...stand, arms:{ hand:[.29,.82,.15], elbow:[.8,-1,-.2], twist:90 } },
    keys:sides.flatMap((s,i): Key[] => {
      const reach = (x: number,y: number,z: number): Pose => ({ [s>0?'armL':'armR']:{hand:[s*x,y,z]} satisfies Arm })
      return [[i*.5,{}],[i*.5+.1,reach(.16,1.05,.41),'in'],[i*.5+.21,reach(-.055,1.34,.38),'out'],
        [i*.5+.34,reach(.16,1.05,.41),'in']]
    }).concat([[1,{},'out']]),
  },
  rope_hammer_curl: {
    duration:3.3, view:52, props:[tower(.14,.92),...rope(-.14,.16),cable([0,.14,.92],{id:'clip',pos:[0,0,0]})],
    base:{ ...stand, ...curl(90,7,[.1,-1,.26]) }, keys:flex(116),
  },
  high_cable_curl: {
    duration:3.5, view:22,
    props:sides.flatMap((s): Prop[] => {
      const hand = s>0?'handL':'handR'
      return [tower(1.76,0,s*1.06),cable([s*1.06,1.76,0],hand),{ kind:'bar', at:hand, length:.15 }]
    }),
    base:{ ...stand, arms:{ dir:[1,0,.14], elbow:[0,-1,0], twist:0, bend:6 } }, keys:flex(127),
  },
  machine_curl: {
    duration:3.5, view:52,
    props:[
      { kind:'pad', pos:[0,.39,.01], size:[.34,.07,.32] },
      { kind:'box', pos:[0,.2,0], size:[.12,.4,.12], material:'frame' },
      { kind:'tube', path:[[0,.025,-.18],[0,.025,.67],[0,.68,.3]], r:.03 },
      { kind:'pad', pos:[0,.68,.3], rot:[45,0,0], size:[.48,.065,.22] },
      { kind:'bar', at:'hands', id:'lever', length:.65 },
      ...sides.flatMap((s): Prop[] => [
        { kind:'tube', path:[[0,.74,.26],[s*.31,.74,.26],[s*.31,.83,.23]], r:.023 },
        { kind:'plate', pos:[s*.31,.83,.23], r:.066 },
        { kind:'line', path:[[s*.31,.83,.23],{id:'lever',pos:[s*.31,0,0]}], r:.018, material:'steel' },
      ]),
    ],
    base:{ hips:[0,.55,0], torso:[8,0,0], legs:{ foot:[.17,0,.44], knee:[.2,1,1] },
      arms:{ dir:[.09,-.8,.6], elbow:[0,-1,-1], twist:0, bend:12, in:'world' } }, keys:flex(120),
  },
  bar_pushdown: {
    duration:3.2, view:125, props:[tower(1.9,.75),cable([0,1.9,.75],'hands'),{kind:'bar',at:'hands',length:.6}],
    base:pressDown, keys:flex(3),
  },
  single_pushdown: {
    duration:3.2, view:115, props:[tower(1.9,.75,.23),cable([.23,1.9,.75],'handL'),{kind:'bar',at:'handL',length:.16}],
    base:{ ...pressDown, armR:idle }, keys:[[0,{}],[.4,{armL:{bend:3}}],[.48,{armL:{bend:3}}],[1,{}]],
  },
  band_pushdown: {
    duration:3.2, view:125, props:[{kind:'tube',path:[[0,0,.8],[0,2,.8],[0,2,.57]],r:.024},
      {kind:'line',path:['handL',[0,2,.57],'handR'],material:'band',r:.01}],
    base:{ ...pressDown, arms:{ ...pressDown.arms, twist:90 } }, keys:flex(3),
  },
  cable_extension: {
    duration:3.4, view:125, props:[tower(1.25,-.65),...rope(-.07,-.23),cable([0,1.25,-.65],{id:'clip',pos:[0,0,0]})],
    base:{ hips:[0,.84,.08], torso:[24,0,0], legL:{foot:[.13,0,.33]}, legR:{foot:[-.13,0,-.16]},
      arms:{ ...overhead, dir:[0,1,.08], bend:110 } }, keys:flex(5),
  },
  single_extension: {
    duration:3.5, view:138, props:[weights[0]], base:{ ...stand, armL:overhead, armR:idle },
    keys:[[0,{}],[.51,{armL:{bend:113}}],[.57,{armL:{bend:113}}],[1,{}]],
  },
  dumbbell_skull: {
    duration:3.4, view:65, props:[bench,...weights], base:{ ...lying, neck:[-9,0,0], arms:{ ...overhead,dir:[.32,1,-.04],in:'world' } }, keys:flex(85,.51),
  },
  bench_dip: {
    duration:3.3, view:67, props:[{ ...bench,pos:[0,0,-.2],rot:[0,90,0],length:.62,seat:.62 }],
    base:{ hips:[0,.445,.09], legs:{ foot:[.12,0,.78], knee:[.1,1,.5], heel:-18 },
      arms:{ hand:[.225,.445,-.09], elbow:[.3,0,-1], fingers:[0,-.35,1], palm:[0,-1,0], grip:0 } },
    keys:[[0,{}],[.49,{hips:[0,.265,.09]}],[.57,{hips:[0,.265,.09]}],[1,{}]],
  },
} satisfies Clips
