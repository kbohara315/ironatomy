import { plantedHand } from './plantedHand.ts'
import type { Arm, Clips, Ease, Key, Leg, Pose, Prop, Vec3 } from '../types.ts'

const stand = { foot:[.12,0,.078], knee:[.15,0,1] } satisfies Leg

const weights = [{ kind:'dumbbell', at:'handL' },{ kind:'dumbbell', at:'handR' }] satisfies Prop[]
const seat = { hips:[0,.53,0], legs:{ foot:[.16,0,.44], knee:[.15,.4,1] } } satisfies Pose
const bench = { kind:'bench', pos:[0,0,-.105], incline:89, length:.74 } satisfies Prop
const lift = (pose: Pose): Key[] => [[0,{}],[.39,pose],[.48,pose],[1,{}]]
const lateral = { dir:[.22,-1,0], bend:8, elbow:[0,0,-1], thumb:[0,0,1] } satisfies Arm
const raised = lift({ arms:{ dir:[1,.09,.2], elbow:[0,1,-.5] } })
const forward = { dir:[.08,-1,.17], bend:8, elbow:[0,0,-1], twist:90 } satisfies Arm
const front = { dir:[.09,-.23,1], elbow:[0,-1,-.25] } satisfies Arm
const reverse = { dir:[.15,0,1], bend:9, elbow:[1,0,0], twist:90 } satisfies Arm
const open = lift({ arms:{ dir:[1,0,-.3], elbow:[0,0,-1], protract:-9 } })
const restArm = { dir:[-.22,-1,0], bend:8, elbow:[0,0,-1], grip:.25, twist:90 } satisfies Arm
const drive = { arms:{ hand:[.25,1.68,.24] }, neck:[-10,0,0] } satisfies Pose
const lockout = { arms:{ hand:[.25,1.985,.075], elbow:[.45,-1,.1], shrug:8 } } satisfies Pose
const pivot = [.23,.045,1.57] satisfies Vec3
const landmine = (angle: number): Pose => {
  const a = angle*Math.PI/180
  const point = (d: number): Vec3 => [.23,pivot[1]+d*Math.sin(a),pivot[2]-d*Math.cos(a)]
  return { armL:{ hand:point(1.84) }, props:{ disc:{ pos:point(1.63), rot:[0,90,angle] } } }
}

export default {
  overhead_press: {
    duration: 3.4, view: 55,
    props: [{ kind:'rack', pos:[0,0,.05], hook:1.4, height:2.15 }, { kind:'barbell', at:'hands' }],
    base: { legs: stand, arms: { elbow:[.4,-1,.4], thumb:[-1,0,0] } },
    keys: [
      [0, { arms:{ hand:[.25,1.42,.25] } }],
      [.3, { arms:{ hand:[.25,1.68,.26] }, neck:[-8,0,0] }],
      [.5, { arms:{ hand:[.25,1.98,.08], elbow:[.2,-1,-.1] }, neck:[0,0,0] }],
      [.6, { arms:{ hand:[.25,1.98,.08], elbow:[.2,-1,-.1] } }],
      [.85, { arms:{ hand:[.25,1.68,.26] }, neck:[-8,0,0] }],
      [1, { arms:{ hand:[.25,1.42,.25] } }],
    ],
  },
  shoulder_press: {
    duration: 3.4, view: 55,
    props: [{ kind:'dumbbell', at:'handL' }, { kind:'dumbbell', at:'handR' }],
    base: { legs: stand, arms: { in:'chest', thumb:[-1,0,0] } },
    keys: [
      [0, { arms:{ hand:[.41,1.47,.1], elbow:[.6,-1,.2] } }],
      [.4, { arms:{ hand:[.2,2,.04], elbow:[.3,-1,.1] } }],
      [.5, { arms:{ hand:[.2,2,.04], elbow:[.3,-1,.1] } }],
      [1, { arms:{ hand:[.41,1.47,.1], elbow:[.6,-1,.2] } }],
    ],
  },
  machine_shoulder: {
    duration: 3.4, view: 50,
    props: [
      { kind:'pad', pos:[0,.37,.08], size:[.42,.1,.44] }, { kind:'pad', pos:[0,.85,-.165], size:[.34,.7,.08] },
      { kind:'box', material:'frame', pos:[0,.18,-.16], size:[.5,.06,.66] }, { kind:'box', material:'frame', pos:[0,.75,-.245], size:[.08,1.5,.08] },
      { kind:'box', material:'frame', pos:[0,1.238,-.3], size:[.76,.06,.06] },
      { kind:'bar', id:'h', pos:[0,1.14,.18], length:.6, r:.02 },
      { kind:'line', material:'frame', r:.02, path:[[.34,1.238,-.35], { id:'h', pos:[.3,0,0] }] },
      { kind:'line', material:'frame', r:.02, path:[[-.34,1.238,-.35], { id:'h', pos:[-.3,0,0] }] },
    ],
    base: {
      hips:[0,.54,-.01], legs: { foot:[.15,0,.42], knee:[.12,.3,1] },
      arms: { in:'world', thumb:[-1,0,0], elbow:[.3,-1,.2] },
    },
    keys: ([[0,[1.14,.18]],[.2,[1.398,.165],'in'],[.4,[1.62,.03],'out'],[.5,[1.62,.03]],[.75,[1.398,.165],'in'],[1,[1.14,.18],'out']] satisfies [number,[number,number],Ease?][])
      .map(([time,at,ease]) => [time,{ props:{ h:{ pos:[0,...at] } }, arms:{ hand:[.28,...at] } },ease]),
  },
  lateral_raise: {
    duration: 3.6, view: 40,
    props: [{ kind:'dumbbell', at:'handL' }, { kind:'dumbbell', at:'handR' }],
    base: { legs: stand, arms: { in:'chest', thumb:[0,0,1] } },
    keys: [
      [0, { arms:{ dir:[.22,-1,0], bend:8, elbow:[0,0,-1] } }],
      [.35, { arms:{ dir:[1,.12,.25], bend:8, elbow:[0,1,-.3] } }],
      [.45, { arms:{ dir:[1,.12,.25], bend:8, elbow:[0,1,-.3] } }],
      [1, { arms:{ dir:[.22,-1,0], bend:8, elbow:[0,0,-1] } }],
    ],
  },
  cable_raise: {
    duration: 3.6, view: 60,
    props: [{ kind:'tower', pos:[-.8,0,.35], rot:[0,90,0], pulley:.2 }, { kind:'bar', at:'handL', length:.12, r:.02 },
      { kind:'line', material:'cable', r:.008, path:[[-.8,.2,.35], 'handL'] }],
    base: { legs: stand, armR: { dir:[-.2,-1,0], bend:10, elbow:[0,0,-1] } },
    keys: [
      [0, { armL:{ dir:[-.15,-1,.45], bend:15, elbow:[0,0,-1], thumb:[0,0,1] } }],
      [.35, { armL:{ dir:[1,.05,.3], bend:15, elbow:[0,1,-.3], thumb:[0,0,1] } }],
      [.45, { armL:{ dir:[1,.05,.3], bend:15, elbow:[0,1,-.3], thumb:[0,0,1] } }],
      [1, { armL:{ dir:[-.15,-1,.45], bend:15, elbow:[0,0,-1], thumb:[0,0,1] } }],
    ],
  },
  front_raise: {
    duration: 3.6, view: 50,
    props: [{ kind:'dumbbell', at:'handL' }, { kind:'dumbbell', at:'handR' }],
    base: { legs: stand, arms: { in:'chest', thumb:[-1,0,0] } },
    keys: [
      [0, { arms:{ dir:[.03,-1,.14], bend:10, elbow:[0,0,-1] } }],
      [.35, { arms:{ dir:[.1,.05,1], bend:10, elbow:[0,-1,-.3] } }],
      [.45, { arms:{ dir:[.1,.05,1], bend:10, elbow:[0,-1,-.3] } }],
      [1, { arms:{ dir:[.03,-1,.14], bend:10, elbow:[0,0,-1] } }],
    ],
  },
  reverse_fly: {
    duration: 3.6, view: 140,
    props: [{ kind:'dumbbell', at:'handL' }, { kind:'dumbbell', at:'handR' }],
    base: {
      hips:[0,.83,-.2], torso:[55,0,0], neck:[-30,0,0],
      legs: { foot:[.12,0,-.02], knee:[.15,.3,1] },
      arms: { in:'world', thumb:[0,0,1] },
    },
    keys: [
      [0, { arms:{ dir:[.05,-1,0], bend:12, elbow:[0,0,-1] } }],
      [.4, { arms:{ dir:[1,0,-.1], bend:12, elbow:[0,1,0] } }],
      [.5, { arms:{ dir:[1,0,-.1], bend:12, elbow:[0,1,0] } }],
      [1, { arms:{ dir:[.05,-1,0], bend:12, elbow:[0,0,-1] } }],
    ],
  },
  face_pull: {
    duration: 3.4, view: 60,
    props: [{ kind:'tower', pos:[0,0,1.1], rot:[0,180,0], pulley:1.55 },
      { kind:'line', material:'rope', r:.014, path:[[0,1.55,1.1], 'handL'] }, { kind:'line', material:'rope', r:.014, path:[[0,1.55,1.1], 'handR'] }],
    base: { legs: stand, arms: { thumb:[-1,0,0] } },
    keys: [
      [0, { arms:{ hand:[.1,1.5,.64], elbow:[1,-.4,0] } }],
      [.4, { arms:{ hand:[.27,1.58,.16], elbow:[1,.1,-.2] } }],
      [.5, { arms:{ hand:[.27,1.58,.16], elbow:[1,.1,-.2] } }],
      [1, { arms:{ hand:[.1,1.5,.64], elbow:[1,-.4,0] } }],
    ],
  },
  pull_apart: {
    duration: 3.4, view: 50,
    props: [{ kind:'line', material:'band', r:.01, path:['handL','handR'] }],
    base: { legs: stand, arms: { in:'chest', thumb:[-1,0,0] } },
    keys: [
      [0, { arms:{ dir:[-.05,-.2,1], bend:6, elbow:[0,-1,0] } }],
      [.4, { arms:{ dir:[1,-.15,.2], bend:6, elbow:[0,-1,0] } }],
      [.5, { arms:{ dir:[1,-.15,.2], bend:6, elbow:[0,-1,0] } }],
      [1, { arms:{ dir:[-.05,-.2,1], bend:6, elbow:[0,-1,0] } }],
    ],
  },
  pike_push_up: {
    duration: 3.6, view: 75,
    base: {
      hips:[0,.85,0], torso:[140,0,0],
      arms: plantedHand(.2,.71,[.5,.3,-1]),
      legs: { foot:[.1,0,-.44], knee:[.1,.3,1], heel:40 },
    },
    keys: [
      [0, {}],
      [.48, { hips:[0,.77,.15], torso:[150,0,0], neck:[-8,0,0], legs:{ heel:58 } }],
      [.56, { hips:[0,.77,.15], torso:[150,0,0], neck:[-8,0,0], legs:{ heel:58 } }],
      [1, {}],
    ],
  },

  seated_press: {
    duration:3.3, view:52, props:[{ ...bench, pos:[0,0,-.12] },...weights],
    base:{ ...seat, hips:[0,.54,0], arms:{ hand:[.35,1.11,.1], elbow:[.65,-1,.27], thumb:[-1,0,0] } },
    keys:lift({ arms:{ hand:[.18,1.68,.02], shrug:7 } }),
  },
  arnold_press: {
    duration:3.6, view:40, props:weights,
    base:{ legs:stand, arms:{ hand:[.155,1.39,.35], elbow:[.12,-1,0], thumb:[1,0,0] } },
    keys:[
      [0,{}],[.2,{ arms:{ hand:[.36,1.53,.23], elbow:[.65,-1,.4], thumb:[0,0,-1] } },'in'],
      [.43,{ arms:{ hand:[.19,2.005,.07], elbow:[.5,-1,.15], thumb:[-1,0,0], shrug:8 } },'out'],
      [.52,{ arms:{ hand:[.19,2.005,.07], elbow:[.5,-1,.15], thumb:[-1,0,0], shrug:8 } }],
      [.76,{ arms:{ hand:[.36,1.53,.23], elbow:[.65,-1,.4], thumb:[0,0,-1] } },'in'],[1,{},'out'],
    ],
  },
  push_press: {
    duration:3.1, view:46,
    props:[{ kind:'rack', pos:[0,0,-.32], hook:1.4, height:2.1 },{ kind:'barbell', at:'hands' }],
    base:{ legs:stand, arms:{ hand:[.25,1.42,.19], elbow:[.45,-1,.65], thumb:[-1,0,0] } },
    keys:[
      [0,{}],[.21,{ hips:[0,.775,.02], torso:[5,0,0], arms:{ hand:[.25,1.31,.18] } }],
      [.33,drive,'in'],[.47,lockout,'out'],[.56,lockout],[.78,drive,'in'],[1,{},'out'],
    ],
  },
  smith_shoulder: {
    duration:3.2, view:44,
    props:[bench,{ kind:'smith', pos:[0,0,.185], height:1.85 },{ kind:'barbell', at:'hands' }],
    base:{ ...seat, hips:[0,.537,.01], arms:{ hand:[.29,1.12,.185], elbow:[.65,-1,.25], thumb:[-1,0,0] } },
    keys:lift({ arms:{ hand:[.29,1.57,.185], shrug:6 } }),
  },
  kettlebell_press: {
    duration:3.3, view:54,
    props:[{ kind:'kettlebell', at:'handL', rot:[112,0,0], r:.079 }],
    base:{
      legs:stand, armR:restArm,
      armL:{ hand:[.23,1.42,.26], elbow:[.5,-1,.3], thumb:[-.7,0,-.7] },
    },
    keys:lift({ armL:{ hand:[.19,2.005,.07], thumb:[-1,0,0], shrug:8 } }),
  },
  landmine_press: {
    duration:3.4, view:65,
    props:[
      { kind:'box', pos:[.23,.025,1.57], size:[.24,.05,.24] },
      { kind:'line', path:[pivot,'handL'], material:'steel', r:.017 },
      { kind:'plate', id:'disc', r:.145 },
    ],
    base:{
      hips:[0,.84,.06], torso:[8,0,0],
      legL:{ foot:[.14,0,-.2], knee:[.1,.3,1] }, legR:{ foot:[-.14,0,.35], knee:[-.1,.3,1] },
      armR:restArm, armL:{ elbow:[.35,-1,0], thumb:[0,.8,-.6] },
    },
    keys:[[0,landmine(46)],[.2,landmine(53),'in'],[.4,landmine(58.5),'out'],[.48,landmine(58.5)],[.74,landmine(53),'in'],[1,landmine(46),'out']],
  },
  handstand_push_up: {
    duration:3.6, view:122,
    props:[{ kind:'box', pos:[0,1,.37], size:[.85,2,.05], material:'frame' }],
    base:{
      hips:[0,1.058,.135], torso:[188,0,0],
      arms:plantedHand(.24,.01,[-.05,.25,1],[-.15,-1]),
      legs:{ dir:[0,-1,-.028], bend:1, knee:[0,0,1], ankle:25 },
    },
    keys:[[0,{}],[.51,{ hips:[0,.835,.135], torso:[196,0,0], legs:{ dir:[0,-1,.113] } }],
      [.57,{ hips:[0,.835,.135], torso:[196,0,0], legs:{ dir:[0,-1,.113] } }],[1,{}]],
  },
  seated_lateral_raise: {
    duration:3.4, view:38, props:[{ ...bench, incline:0 },...weights],
    base:{ ...seat, hips:[0,.537,0], arms:{ ...lateral, dir:[.255,-1,0] } }, keys:raised,
  },
  band_lateral_raise: {
    duration:3.4, view:38,
    props:[{ kind:'line', material:'band', r:.009, path:['handL',[.12,.007,.13],[-.12,.007,.13],'handR'] }],
    base:{ legs:stand, arms:lateral }, keys:raised,
  },
  plate_raise: {
    duration:3.4, view:54,
    props:[{ kind:'plate', at:'hands', id:'disc', r:.16 }],
    base:{ legs:stand, arms:{ ...forward, dir:[.08,-1,.2] }, props:{ disc:{ rot:[0,90,-90] } } },
    keys:lift({ arms:front, props:{ disc:{ rot:[0,90,0] } } }),
  },
  cable_front_raise: {
    duration:3.4, view:60,
    props:[
      { kind:'tower', pos:[0,0,-.5], pulley:.12 },
      { kind:'line', material:'cable', path:[[0,.12,-.5],{ id:'joint', pos:[0,0,0] }] },
      { kind:'ball', id:'joint', r:.021 },
      { kind:'line', material:'rope', r:.014, path:['handL',{ id:'joint', pos:[0,0,0] },'handR'] },
    ],
    base:{ legs:{ ...stand, foot:[.2,0,.08] }, arms:forward, props:{ joint:{ pos:[0,.62,.14] } } },
    keys:[
      [0,{}],[.2,{ arms:{ dir:[.08,-.77,.65] }, props:{ joint:{ pos:[0,.82,.3] } } },'in'],
      [.4,{ arms:front, props:{ joint:{ pos:[0,1.18,.46] } } },'out'],
      [.48,{ arms:front, props:{ joint:{ pos:[0,1.18,.46] } } }],
      [.74,{ arms:{ dir:[.08,-.77,.65] }, props:{ joint:{ pos:[0,.82,.3] } } },'in'],[1,{},'out'],
    ],
  },
  upright_row: {
    duration:3.1, view:43, props:[{ kind:'ezbar', at:'hands' }],
    base:{ legs:stand, arms:{ hand:[.19,.855,.27], elbow:[1,.3,-.15], thumb:[-1,0,0] } },
    keys:lift({ arms:{ hand:[.19,1.25,.3], elbow:[1,.68,0], shrug:6 } }),
  },
  cable_reverse_fly: {
    duration:3.5, view:145,
    props:[1,-1].flatMap((side): Prop[] => {
      const at = side > 0 ? 'handR' : 'handL'
      return [
        { kind:'tower', pos:[side*.88,0,.86], rot:[0,180,0], pulley:1.68 },
        { kind:'line', path:[[side*.88,1.68,.86],at], material:'cable' },
        { kind:'bar', at, length:.12, r:.015 },
      ]
    }),
    base:{ legs:stand, arms:reverse }, keys:open,
  },
  reverse_pec_deck: {
    duration:3.6, view:140,
    props:[
      { kind:'pad', pos:[0,.37,0], size:[.36,.09,.41] },
      { kind:'pad', pos:[0,.92,.245], size:[.21,.39,.08] },
      { kind:'tube', path:[[0,.37,0],[0,.035,0],[0,.035,.74],[0,1.66,.74],[0,1.66,0]], r:.035 },
      { kind:'tube', path:[[0,.83,.74],[0,.83,.275]], r:.025 },
      { kind:'tube', path:[[-.32,.03,0],[.32,.03,0]], r:.03 },
      ...[1,-1].flatMap((side): Prop[] => {
        const at = side > 0 ? 'handL' : 'handR'
        return [
          { kind:'bar', at, length:.18, r:.016 },
          { kind:'line', material:'frame', r:.02, path:[[0,1.66,0],[side*.14,1.66,0],at] },
        ]
      }),
    ],
    base:{ ...seat, arms:reverse }, keys:open,
  },
  y_raise: {
    duration:3.6, view:138,
    props:[{ ...bench, pos:[0,0,0], rot:[0,180,0], incline:35, length:.64, seat:.15 },...weights],
    base:{
      hips:[0,.595,-.07], torso:[55,0,0], legs:{ foot:[.21,0,-.75], knee:[.3,.2,1], heel:38 },
      arms:{ in:'world', dir:[.17,-1,0], bend:6, elbow:[0,0,-1], thumb:[0,0,1] },
    },
    keys:lift({ arms:{ dir:[.75,.59,.82], elbow:[0,-1,0], thumb:[0,1,0] } }),
  },
} satisfies Clips
