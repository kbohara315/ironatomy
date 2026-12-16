const BENCH = { kind:'bench', pos:[0,0,-.1], length:.95, seat:.3 }
const SUPINE = { hips:[0,.53,.02], torso:[-90,0,0], legs:{ foot:[.2,0,.36], knee:[.25,1,.4] } }
const DB = [{ kind:'dumbbell', at:'handL' }, { kind:'dumbbell', at:'handR' }]
const INCL = { kind:'bench', pos:[0,0,-.1], length:.95, seat:.3, incline:30 }
const INCL_POSE = { hips:[0,.53,.03], torso:[-60,0,0], legs:{ foot:[.2,0,.4], knee:[.25,1,.4] } }
const DIP_LOW = { hips:[0,.92,-.06], torso:[28,0,0], neck:[-14,0,0] }
// A rigid plank from the ankles to the shoulders, pivoting on the toes at the given angle above the floor.
const inclinePlank = angle => {
  const a = angle*Math.PI/180
  return { hips:[0,.127+.812*Math.sin(a),-.856+.812*Math.cos(a)], torso:[90-angle,0,0] }
}
const inclineDown = [38.2,35.6,29.6,23.5,20.9]
const SEATED = { hips:[0,.535,0], legs:{ foot:[.17,0,.5], knee:[.1,.5,1] } }

export default {
  bench_press: {
    duration: 3, view: 70,
    props: [{ kind:'bench', pos:[0,0,-.1], length:.95, seat:.3 }, { kind:'rack', pos:[0,0,-.95], hook:1.02, height:1.2 }, { kind:'barbell', at:'hands' }],
    base: {
      hips:[0,.53,.02], torso:[-90,0,0],
      arms: { hand:[.3,1.06,-.5], elbow:[.8,-1,.35], thumb:[-1,0,0], protract:-8 },
      legs: { foot:[.2,0,.36], knee:[.25,1,.4] },
    },
    keys: [[0,{}], [.45,{ arms:{ hand:[.3,.79,-.36] } }], [.52,{ arms:{ hand:[.3,.79,-.36] } }], [1,{}]],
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
    keys: [[0,{}], [.4,{ arms:{ hand:[.12,1.32,.62] } }], [.5,{ arms:{ hand:[.12,1.32,.62] } }], [1,{}]],
  },

  smith_press: {
    duration: 3.2, view: 70,
    props: [BENCH, { kind:'smith', pos:[0,0,-.42], width:1.1, height:1.6 }, { kind:'barbell', at:'hands' }],
    base: {
      ...SUPINE,
      arms: { hand:[.3,1.06,-.44], elbow:[.8,-1,.35], thumb:[-1,0,0], protract:-8 },
    },
    keys: [[0,{}], [.45,{ arms:{ hand:[.3,.79,-.44] } }], [.52,{ arms:{ hand:[.3,.79,-.44] } }], [1,{}]],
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
    base: { ...INCL_POSE, arms: { hand:[.22,1.3,-.4], elbow:[1,-1,.2], thumb:[-1,0,0], protract:-8 } },
    keys: [[0,{}], [.45,{ arms:{ hand:[.34,.9,-.3] } }], [.52,{ arms:{ hand:[.34,.9,-.3] } }], [1,{}]],
  },

  incline_barbell: {
    duration: 3.2, view: 70,
    props: [INCL, { kind:'rack', pos:[0,0,-.5], hook:1.27, height:1.6 }, { kind:'barbell', at:'hands' }],
    base: { ...INCL_POSE, arms: { hand:[.3,1.31,-.4], elbow:[.8,-1,.35], thumb:[-1,0,0], protract:-8 } },
    keys: [[0,{}], [.45,{ arms:{ hand:[.3,.9,-.3] } }], [.52,{ arms:{ hand:[.3,.9,-.3] } }], [1,{}]],
  },

  chest_press: {
    duration: 3.4, view: 55,
    props: [
      { kind:'pad', pos:[0,.39,.06], size:[.42,.1,.42] },
      { kind:'pad', pos:[0,.95,-.155], size:[.38,.85,.08] },
      { kind:'box', pos:[0,.3,-.4], size:[.08,.6,.7], material:'frame' },
      { kind:'box', pos:[0,.02,-.1], size:[.5,.04,1.4], material:'frame' },
      { kind:'bar', at:'handL', length:.14, r:.016 }, { kind:'bar', at:'handR', length:.14, r:.016 },
      { kind:'tube', path:[[0,.5,-.3],[0,1.68,-.3],[0,1.68,.05]], r:.03 }, { kind:'tube', path:[[.44,1.68,.05],[-.44,1.68,.05]], r:.025 },
      { kind:'line', path:[[.44,1.68,.05],'handL'], r:.018, material:'frame' },
      { kind:'line', path:[[-.44,1.68,.05],'handR'], r:.018, material:'frame' },
    ],
    base: { ...SEATED, arms: { hand:[.3,1.0,.2], elbow:[1,-.3,-.15], thumb:[-1,0,0] } },
    keys: [[0,{}], [.4,{ arms:{ hand:[.2,1.0,.5] } }], [.5,{ arms:{ hand:[.2,1.0,.5] } }], [1,{}]],
  },

  floor_press: {
    duration: 3.2, view: 60,
    props: [...DB],
    base: {
      hips:[0,.11,0], torso:[-90,0,0], legs:{ foot:[.2,0,.45], knee:[.2,1,.5] },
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
      { kind:'tower', pos:[.85,0,-.4], height:2, pulley:1.8 }, { kind:'tower', pos:[-.85,0,-.4], height:2, pulley:1.8 },
      { kind:'line', path:[[.85,1.8,-.4],'handL'], material:'cable' }, { kind:'line', path:[[-.85,1.8,-.4],'handR'], material:'cable' },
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
      { kind:'pad', pos:[0,.39,.06], size:[.42,.1,.42] },
      { kind:'pad', pos:[0,.95,-.155], size:[.38,.85,.08] },
      { kind:'box', pos:[0,.3,-.4], size:[.08,.6,.7], material:'frame' },
      { kind:'tube', path:[[0,.02,-.3],[0,1.82,-.3],[0,1.82,-.08]], r:.03 }, { kind:'tube', path:[[.1,1.82,-.08],[-.1,1.82,-.08]], r:.03 },
      { kind:'pad', id:'padL', pos:[.39,1.2,-.05], size:[.06,.34,.07] }, { kind:'pad', id:'padR', pos:[-.39,1.2,-.05], size:[.06,.34,.07] },
      { kind:'line', path:[[.1,1.82,-.08],{ id:'padL', pos:[0,.62,.13] },{ id:'padL', pos:[0,0,.13] },{ id:'padL', pos:[0,0,0] }], r:.016, material:'frame' },
      { kind:'line', path:[[-.1,1.82,-.08],{ id:'padR', pos:[0,.62,.13] },{ id:'padR', pos:[0,0,.13] },{ id:'padR', pos:[0,0,0] }], r:.016, material:'frame' },
    ],
    base: { ...SEATED, arms: { in:'world', dir:[1,-.05,-.45], bend:90, elbow:[0,-1,0], twist:90 } },
    keys: [
      [0,{ props:{ padL:{ pos:[.39,1.2,-.05] }, padR:{ pos:[-.39,1.2,-.05] } } }],
      [.25,{ arms:{ dir:[.4,-.05,1] }, props:{ padL:{ pos:[.22,1.2,.32] }, padR:{ pos:[-.22,1.2,.32] } } }, 'in'],
      [.5,{ arms:{ dir:[-.12,-.05,.95] }, props:{ padL:{ pos:[.11,1.2,.33] }, padR:{ pos:[-.11,1.2,.33] } } }, 'out'],
      [.58,{ arms:{ dir:[-.12,-.05,.95] }, props:{ padL:{ pos:[.11,1.2,.33] }, padR:{ pos:[-.11,1.2,.33] } } }],
      [1,{ props:{ padL:{ pos:[.39,1.2,-.05] }, padR:{ pos:[-.39,1.2,-.05] } } }],
    ],
  },

  incline_push_up: {
    duration: 3.4, view: 70,
    props: [{ kind:'bench', pos:[.4,0,.4], rot:[0,90,0], length:.95, seat:.3 }],
    base: {
      arms: { hand:[.2,.45,.37], elbow:[.45,.5,-1], fingers:[0,0,1], palm:[0,-1,0], grip:0 },
      legs: { foot:[.1,0,-.95], knee:[0,-1,.4], heel:60 },
    },
    keys: [
      ...inclineDown.map((angle,i) => [i*.125,inclinePlank(angle),'linear']),
      [.56,inclinePlank(20.9)],
      ...inclineDown.slice(0,-1).reverse().map((angle,i) => [.67+i*.11,inclinePlank(angle),'linear']),
    ],
  },

  knee_push_up: {
    duration: 3.4, view: 70,
    props: [],
    base: {
      hips:[0,.28,-.04], torso:[57,0,0],
      arms: { hand:[.2,.04,.38], elbow:[.3,.5,-1], fingers:[0,0,1], palm:[0,-1,0], grip:0 },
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
    keys: [[0,{}], [.5,DIP_LOW], [.58,DIP_LOW], [1,{}]],
  },
}
