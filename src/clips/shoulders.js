const stand = { foot:[.12,0,.078], knee:[.15,0,1] }

export default {
  overhead_press: {
    duration: 3.4, view: 55,
    props: [{ kind:'rack', pos:[0,0,.05], hook:1.4, height:2.15 }, { kind:'barbell', at:'hands' }],
    base: { legs: stand, arms: { elbow:[.4,-1,.4], thumb:[-1,0,0] } },
    keys: [
      [0, { arms:{ hand:[.25,1.42,.18] } }],
      [.3, { arms:{ hand:[.25,1.68,.23] }, neck:[-8,0,0] }],
      [.5, { arms:{ hand:[.25,1.92,.04], elbow:[.2,-1,-.1] }, neck:[0,0,0] }],
      [.6, { arms:{ hand:[.25,1.92,.04], elbow:[.2,-1,-.1] } }],
      [.85, { arms:{ hand:[.25,1.68,.23] }, neck:[-8,0,0] }],
      [1, { arms:{ hand:[.25,1.42,.18] } }],
    ],
  },
  shoulder_press: {
    duration: 3.4, view: 55,
    props: [{ kind:'dumbbell', at:'handL' }, { kind:'dumbbell', at:'handR' }],
    base: { legs: stand, arms: { in:'chest', thumb:[-1,0,0] } },
    keys: [
      [0, { arms:{ hand:[.36,1.46,.1], elbow:[.6,-1,.2] } }],
      [.4, { arms:{ hand:[.2,1.92,.04], elbow:[.3,-1,.1] } }],
      [.5, { arms:{ hand:[.2,1.92,.04], elbow:[.3,-1,.1] } }],
      [1, { arms:{ hand:[.36,1.46,.1], elbow:[.6,-1,.2] } }],
    ],
  },
  machine_shoulder: {
    duration: 3.4, view: 50,
    props: [
      { kind:'pad', pos:[0,.4,.08], size:[.42,.1,.44] }, { kind:'pad', pos:[0,.85,-.085], size:[.36,.7,.08] },
      { kind:'box', material:'frame', pos:[0,.18,-.05], size:[.5,.06,.9] }, { kind:'box', material:'frame', pos:[0,.75,-.22], size:[.08,1.5,.08] },
      { kind:'box', material:'frame', pos:[0,1.0,-.3], size:[.76,.06,.06] },
      { kind:'bar', id:'h', pos:[0,1.14,.18], length:.6, r:.02 },
      { kind:'line', material:'frame', r:.02, path:[[.34,1.0,-.35], { id:'h', pos:[.3,0,0] }] },
      { kind:'line', material:'frame', r:.02, path:[[-.34,1.0,-.35], { id:'h', pos:[-.3,0,0] }] },
    ],
    base: {
      hips:[0,.54,-.01], legs: { foot:[.15,0,.42], knee:[.12,.3,1] },
      arms: { in:'world', thumb:[-1,0,0], elbow:[.3,-1,.2] },
    },
    keys: [
      [0, { props:{ h:{ pos:[0,1.14,.18] } }, arms:{ hand:[.28,1.14,.18] } }],
      [.4, { props:{ h:{ pos:[0,1.55,.05] } }, arms:{ hand:[.28,1.55,.05] } }],
      [.5, { props:{ h:{ pos:[0,1.55,.05] } }, arms:{ hand:[.28,1.55,.05] } }],
      [1, { props:{ h:{ pos:[0,1.14,.18] } }, arms:{ hand:[.28,1.14,.18] } }],
    ],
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
      [0, { arms:{ hand:[.1,1.5,.6], elbow:[1,-.4,0] } }],
      [.4, { arms:{ hand:[.27,1.58,.16], elbow:[1,.1,-.2] } }],
      [.5, { arms:{ hand:[.27,1.58,.16], elbow:[1,.1,-.2] } }],
      [1, { arms:{ hand:[.1,1.5,.6], elbow:[1,-.4,0] } }],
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
      arms: { hand:[.2,.03,.66], fingers:[0,0,1], palm:[0,-1,0], grip:0, elbow:[.5,.3,-1] },
      legs: { foot:[.1,0,-.44], knee:[.1,.3,1], heel:40 },
    },
    keys: [
      [0, {}],
      [.48, { hips:[0,.77,.15], torso:[150,0,0], neck:[-8,0,0], legs:{ heel:58 } }],
      [.56, { hips:[0,.77,.15], torso:[150,0,0], neck:[-8,0,0], legs:{ heel:58 } }],
      [1, {}],
    ],
  },
}
