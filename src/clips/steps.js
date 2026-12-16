// Shared pieces. s = +1 for the figure's left side, -1 for the right.
const limb = (s, v) => (s > 0 ? { legL: v } : { legR: v })
const LEG = { foot:[.09,0,.078], knee:[.1,0,1] }
const sideLegs = (s, v) => ({ ...limb(s, { ...v, foot: [s * v.foot[0], v.foot[1], v.foot[2]] }) })
// Two half cycles (left then right) from one list of [u, poseFn(s), ease] with u 0..1.
const alternate = (f) => [
  ...f(1).map(([u, p, e]) => [u * .5, p, e]),
  ...f(-1).filter(k => k[0] > 0).map(([u, p, e]) => [.5 + u * .5, p, e]),
]
const HANG = { in:'hips', hand:[.23,.82,.09], elbow:[1,-.3,-.4], twist:90 }
const HIPS_ARMS = { in:'hips', hand:[.2,.95,.07], elbow:[1,0,-.3], grip:.5, twist:60 }
const DB = [{ kind:'dumbbell', at:'handL' }, { kind:'dumbbell', at:'handR' }]
const FLAT = { fingers:[0,0,1], palm:[0,-1,0], grip:0, elbow:[.6,0,-1] }

// Seated hip machine: pads on the inner (adduction) or outer (abduction) thighs, thigh yaw A degrees from straight ahead.
const SEATED = { hips:[0,.54,0], neck:[0,0,0] }
const padPose = (s, A, off) => {
  const a = A * Math.PI / 180, d = [s * Math.sin(a), -.18, Math.cos(a)], n = Math.hypot(...d)
  return { pos:[s * .087 + .21 * d[0] / n + s * off * Math.cos(a), .515, .21 * d[2] / n - off * Math.sin(a)], rot:[0, s * A, 0] }
}
const hipMachine = (off, A0, A1) => {
  const pose = (A) => ({
    ...SEATED,
    legL: { dir:[Math.sin(A * Math.PI / 180), -.18, Math.cos(A * Math.PI / 180)], bend:85, knee:[0,1,0] },
    legR: { dir:[-Math.sin(A * Math.PI / 180), -.18, Math.cos(A * Math.PI / 180)], bend:85, knee:[0,1,0] },
    props: { padL: padPose(1, A, off), padR: padPose(-1, A, off) },
  })
  const [p0, p1] = [pose(A0), pose(A1)]
  const arm = { hand:[.31,.68,-.03], elbow:[1,-.3,-.5], twist:90 }
  return {
    duration: 3.4, view: 40,
    props: [
      { kind:'pad', pos:[0,.4,.08], size:[.36,.1,.55] },
      { kind:'pad', pos:[0,.82,-.17], size:[.4,.55,.09] },
      { kind:'box', pos:[0,.18,-.2], size:[.14,.36,.14], material:'frame' },
      { kind:'tube', path:[[.5,0,-.26],[.5,.72,-.26],[.31,.68,-.1],[.31,.68,.05]], r:.015 },
      { kind:'tube', path:[[-.5,0,-.26],[-.5,.72,-.26],[-.31,.68,-.1],[-.31,.68,.05]], r:.015 },
      { kind:'pad', id:'padL', size:[.06,.14,.28], ...padPose(1, A0, off) },
      { kind:'pad', id:'padR', size:[.06,.14,.28], ...padPose(-1, A0, off) },
      { kind:'line', path:[{ id:'padL', pos:[0,0,-.14] }, [.5,.515,-.26]], r:.02, material:'cable' },
      { kind:'line', path:[{ id:'padR', pos:[0,0,-.14] }, [-.5,.515,-.26]], r:.02, material:'cable' },
    ],
    base: { arms: arm },
    keys: [[0, p0], [.34, p1], [.46, p1], [1, p0]],
  }
}

export default {
  lunge: {
    duration: 6, view: 60,
    props: [],
    base: { arms: HIPS_ARMS, legs: { ...LEG } },
    keys: alternate(s => {
      const lead = (v) => sideLegs(s, v)
      const rear = (v) => sideLegs(-s, v)
      return [
        [0, {}],
        [.12, { hips:[0,.884,.12], ...lead({ foot:[.09,.14,.45], knee:[.1,.3,1] }) }, 'in'],
        [.24, { hips:[0,.74,.4], ...lead({ foot:[.09,0,.82], knee:[.1,0,1], heel:-4 }), ...rear({ foot:[.09,0,.078], heel:20, knee:[.1,0,1] }) }, 'out'],
        [.5, { hips:[0,.52,.4], ...lead({ foot:[.09,0,.82], knee:[.05,0,1] }), ...rear({ foot:[.09,0,.078], heel:55, knee:[.05,-.3,1] }) }],
        [.6, { hips:[0,.52,.4], ...lead({ foot:[.09,0,.82], knee:[.05,0,1] }), ...rear({ foot:[.09,0,.078], heel:55, knee:[.05,-.3,1] }) }],
        [.76, { hips:[0,.74,.3], ...lead({ foot:[.09,.03,.66], knee:[.1,0,1], heel:-10 }), ...rear({ foot:[.09,0,.078], heel:35, knee:[.1,-.2,1] }) }],
        [.88, { hips:[0,.88,.15], ...lead({ foot:[.09,.1,.5], knee:[.1,.3,1] }) }, 'out'],
        [1, {}],
      ]
    }),
  },
  reverse_lunge: {
    duration: 6, view: 55,
    props: DB,
    base: { arms: HANG, legs: { ...LEG } },
    keys: alternate(s => {
      const step = (v) => sideLegs(s, v)
      const front = (v) => sideLegs(-s, v)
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
    const front = { foot:[.09,0,.46], knee:[.1,0,1] }
    const rear = { foot:[-.09,.5,-.62], pitch:141, knee:[-.1,-1,-.3] }
    const top = { hips:[0,.8,.1], torso:[8,0,0], legL: front, legR: rear }
    const low = { hips:[0,.52,.15], torso:[12,0,0], legL: front, legR: rear }
    return {
      duration: 3.6, view: 60,
      props: [{ kind:'bench', pos:[0,0,-.47], top:.42, length:.7, seat:.05 }, ...DB],
      base: { arms: HANG, neck:[-8,0,0] },
      keys: [[0, top], [.38, low], [.46, low], [.86, top, 'out'], [1, top]],
    }
  })(),
  step_up: (() => {
    const box = [0, .4, .6]
    const on = (s, z = .66) => limb(s, { foot:[s * .09, .4, z], knee:[s * .1, 0, 1] })
    const down = (s, z = .078) => limb(s, { foot:[s * .09, 0, z], knee:[s * .1, 0, 1] })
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
        [.76, { hips:[0,1.1,.5], torso:[8,0,0], ...on(s), ...limb(-s, { foot:[-s*.09,.32,.35], knee:[-s*.1,.3,1] }) }],
        [.86, { hips:[0,.82,.3], torso:[10,0,0], ...on(s), ...down(-s) }],
        [.94, { hips:[0,.884,.14], ...limb(s, { foot:[s*.09,.3,.4], knee:[s*.1,.2,1] }) }, 'out'],
        [1, {}],
      ]),
    }
  })(),
  lateral_lunge: {
    duration: 6, view: 20,
    props: [],
    base: { arms: HIPS_ARMS, legs: { foot:[.16,0,.078], knee:[.1,0,1] } },
    keys: alternate(s => {
      const w = (x, y = 0, o = {}) => limb(s, { foot:[s * x, y, .078], knee:[s * (x + .05), 0, 1], ...o })
      const o = (x) => limb(-s, { foot:[-s * x, 0, .078], knee:[-s * (x + .1), 0, 1] })
      const dip = { torso:[22,0,0], neck:[-14,0,0] }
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
    const flat = { foot:[.12,0,.078], knee:[.1,0,1] }
    const up = { foot:[.12,0,.078], knee:[.1,0,1], heel:45 }
    return {
      duration: 3.2, view: 55,
      props: [{ kind:'tube', path:[[.3,0,.4],[.3,.98,.4],[.3,.98,-.1],[.3,0,-.1]], r:.018 }],
      base: { legs: flat, armR: { in:'hips', hand:[-.2,.95,.07], elbow:[-1,0,-.3], grip:.5, twist:60 }, armL: { hand:[.3,.98,.14], elbow:[1,-.3,-.2], twist:90 } },
      keys: [[0, {}], [.4, { hips:[0,.937,.142], legs: up }], [.55, { hips:[0,.937,.142], legs: up }], [1, {}]],
    }
  })(),
  shin_raise: (() => {
    const lean = { hips:[0,.78,0] }
    return {
      duration: 2.8, view: 80,
      props: [{ kind:'box', pos:[0,1,-.17], size:[1.3,2,.06], material:'wood' }],
      base: { ...lean, arms: { hand:[.25,.8,-.1], fingers:[0,-1,0], palm:[0,0,-1], grip:0, elbow:[1,0,-.5] }, legs: { foot:[.14,0,.4], knee:[.1,0,1] } },
      keys: [[0, {}], [.4, { legs: { foot:[.14,0,.4], knee:[.1,0,1], heel:-28 } }], [.55, { legs: { foot:[.14,0,.4], knee:[.1,0,1], heel:-28 } }], [1, {}]],
    }
  })(),
  adduction: hipMachine(-.105, 32, 6),
  hip_abduction: hipMachine(.105, 6, 32),
  band_walk: (() => {
    const th = (side, x, z, y = .56) => ({ in: 'thigh' + side, pos: [x, y, z] })
    const sq = (L, R, hx, lL = 0, lR = 0) => ({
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
    const rack = { in:'chest', hand:[.2,1.4,.2], elbow:[.2,-1,.6], twist:90 }
    const press = { in:'chest', hand:[.18,1.93,.05], elbow:[1,0,0], twist:90 }
    const deep = { hips:[0,.42,-.12], torso:[28,0,0], neck:[-20,0,0] }
    return {
      duration: 4.6, view: 55,
      props: DB,
      base: { arms: rack, legs: { foot:[.15,0,.078], knee:[.45,0,1], toeOut:10 } },
      keys: [
        [0, {}], [.32, deep], [.38, deep],
        [.5, { hips:[0,.7,-.04], torso:[14,0,0], neck:[-8,0,0], arms:{ ...rack, hand:[.2,1.5,.17] } }, 'in'],
        [.62, { arms: press }, 'out'], [.7, { arms: press }],
        [.78, { arms:{ ...rack, hand:[.2,1.62,.12], elbow:[.4,-.6,.5] } }],
        [.86, {}], [1, {}],
      ],
    }
  })(),
  mountain_climber: (() => {
    const out = (x) => ({ foot:[x,0,-.99], heel:50, knee:[x,-1,0] })
    const mid = (x) => ({ foot:[x,.3,-.64], pitch:90, knee:[x,-.3,1] })
    const inn = (x) => ({ foot:[x * 1.3,.28,-.1], pitch:90, knee:[x,-.3,1] })
    const pike = { hips:[0,.54,-.18], torso:[89,0,0] }
    return {
      duration: 3.2, view: 60,
      props: [],
      base: { hips:[0,.45,-.17], torso:[81,0,0], neck:[-30,0,0], arms: { hand:[.16,.02,.4], ...FLAT } },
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
    const A = (hand, elbow) => ({ in:'chest', hand, elbow, twist:90 })
    const down = A([.23,.84,.09], [1,-.3,-.4]), side = A([.73,1.39,.0], [0,-.3,-1]), up = A([.26,1.97,.03], [1,0,-.3])
    const out = A([.4,1.05,.06], [1,-.2,-.5])
    const feet = (x, y = 0) => ({ foot:[x,y,.078], knee:[x + .25,0,1], toeOut: x > .15 ? 18 : 0 })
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
    const stand = { foot:[.14,0,.078], knee:[.3,0,1], toeOut:12 }
    const palms = { in:'world', hand:[.22,.02,.4], twist:170, wrist:-80, grip:0, elbow:[.6,0,-1] }
    const hang = { in:'hips', hand:[.22,.86,.1], elbow:[1,-.3,-.4], twist:90, wrist:0, grip:.4 }
    const air = (z, y, p = 90) => ({ foot:[.1,y,z], pitch:p, knee:[.1,-.3,1] })
    const toes = { foot:[.1,0,-.99], heel:50, knee:[.1,-1,0] }
    const plank = { hips:[0,.45,-.17], torso:[81,0,0], neck:[-30,0,0], arms: palms, legs: toes }
    const squat = { hips:[0,.36,-.08], torso:[72,0,0], neck:[-25,0,0], arms: palms, legs: { ...stand, foot:[.16,0,.078] } }
    const raise = (hand, elbow, extra = {}) => ({ in:'chest', hand, elbow, twist:90, wrist:0, grip:.4, ...extra })
    return {
      duration: 6, view: 60,
      props: [],
      base: { arms: hang, legs: stand },
      keys: [
        [0, {}],
        [.05, { hips:[0,.72,-.03], torso:[12,0,0], arms:{ in:'world', hand:[.22,.8,.2], elbow:[1,-.3,-.4], twist:110, wrist:-10 } }],
        [.1, { hips:[0,.5,-.1], torso:[40,0,0], neck:[-12,0,0], arms:{ in:'world', hand:[.22,.4,.34], elbow:[1,-.3,-.4], twist:140, wrist:-40 } }],
        [.17, squat],
        [.3, { hips:[0,.46,-.17], torso:[84,0,0], neck:[-30,0,0], arms: palms, legs: air(-.5, .3) }, 'in'],
        [.36, plank, 'out'],
        [.44, { ...plank, hips:[0,.22,-.12], torso:[87,0,0] }],
        [.5, plank],
        [.56, { hips:[0,.46,-.12], torso:[82,0,0], neck:[-30,0,0], arms: palms, legs: air(-.4, .3) }, 'in'],
        [.62, squat, 'out'],
        [.68, { hips:[0,.78,.0], torso:[25,0,0], neck:[-10,0,0], arms:{ in:'world', hand:[.22,.75,.38], elbow:[.6,-.2,-1], twist:110, wrist:-10, grip:.3 } }],
        [.705, { hips:[0,.92,.04], torso:[8,0,0], arms: raise([.2,1.4,.5], [1,-.6,-.2]), legs: { foot:[.1,.06,.078], knee:[.1,0,1] } }],
        [.73, { hips:[0,1.08,.079], arms: raise([.13,1.96,.05], [1,0,-.3]), legs: { foot:[.1,.2,.078], knee:[.1,0,1] } }],
        [.765, { hips:[0,.95,.079], arms: raise([.65,1.55,.0], [0,-.3,-1]), legs: { foot:[.1,.1,.078], knee:[.1,0,1] } }],
        [.8, { hips:[0,.72,.079], torso:[10,0,0], arms: raise([.4,1.2,.05], [1,-.3,-.3]), legs: { ...stand, foot:[.12,0,.078] } }],
        [.9, {}],
        [1, {}],
      ],
    }
  })(),
}
