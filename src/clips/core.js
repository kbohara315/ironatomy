// Supine on the floor: hip joint .11 above the floor, head toward -z, knees bent, feet flat.
const SUP = { hips:[0,.11,0], torso:[-90,0,0], legs:{ foot:[.1,0,.4], knee:[.1,1,.3] } }
// Arms crossed over the chest, each fist on the opposite shoulder.
const CROSS = {
  armL: { in:'chest', hand:[-.09,1.36,.25], elbow:[.6,-.3,.8], twist:90, grip:.6 },
  armR: { in:'chest', hand:[.09,1.28,.29], elbow:[-.6,-.3,.8], twist:90, grip:.6 },
}
// Fingertips behind the ears, elbows wide.
const EARS = { arms:{ in:'head', hand:[.12,1.58,.0], elbow:[1,.4,.1], twist:90, grip:.4 } }

// Bicycle legs in hips space: knee drawn toward the chest, other leg reaching long and low.
const TUCK_L = { dir:[.08,.55,.8], bend:115, knee:[0,.8,-.55] }, TUCK_R = { dir:[-.08,.55,.8], bend:115, knee:[0,.8,-.55] }
const REACH_L = { dir:[.05,-.98,.2], bend:5, knee:[0,0,1] }, REACH_R = { dir:[-.05,-.98,.2], bend:5, knee:[0,0,1] }

const TOE_PLANK = { foot:[.08,.05,-.99], knee:[0,-1,0], heel:80 }
const KNEE_PLANK = { foot:[.08,.02,-.89], knee:[0,-1,0], heel:80 }

// Lying on the left side, body along x (head toward +x), chest facing +z. Feet stay planted at the same
// spot while the pelvis and trunk move, so each leg is solved from its hip joint to the fixed ankle.
const ANKLE = { L:[-.83,.115], R:[-.82,.22] }
function sideLeg(hx, hy, roll, side) {
  const r = roll * Math.PI / 180, s = side === 'L' ? 1 : -1
  const dx = ANKLE[side][0] - (hx + s * .087 * Math.cos(r)), dy = ANKLE[side][1] - (hy - s * .087 * Math.sin(r))
  const d = Math.min(Math.hypot(dx, dy), .81), a = .422, b = .399
  const alpha = Math.acos((a*a + d*d - b*b) / (2*a*d)), flex = Math.PI - Math.acos((a*a + b*b - d*d) / (2*a*b))
  const c = [dx / Math.hypot(dx, dy), dy / Math.hypot(dx, dy)]
  return { in:'world', dir:[c[0]*Math.cos(alpha), c[1]*Math.cos(alpha), Math.sin(alpha)], bend:flex*180/Math.PI, knee:[0,0,1] }
}
const sideKey = (hx, hy, roll) => ({ hips:[hx,hy,0], torso:[0,0,roll], legL:sideLeg(hx,hy,roll,'L'), legR:sideLeg(hx,hy,roll,'R') })

// Pallof: both fists together at the sternum.
const HOLD_L = { in:'chest', hand:[.045,1.26,.29], elbow:[.8,-1,-.3], twist:90 }, HOLD_R = { in:'chest', hand:[-.045,1.26,.29], elbow:[-.8,-1,-.3], twist:90 }

// Ab wheel: knees stay planted at z -.2; the thigh swings forward through angle th from vertical, so the
// hips, trunk pitch and the wheel (hands on the floor) roll out together. The shin lies on the floor.
function rollKey(th, pitch, hz, hint, flex) {
  const t = th * Math.PI / 180, dy = -.422 * Math.cos(t), dz = -.422 * Math.sin(t), L = Math.hypot(0, dy, dz)
  const shin = [0, .02, -1], dot = (dy * shin[1] + dz * shin[2]) / (L * Math.hypot(...shin))
  const leg = { in:'world', dir:[0, dy, dz], bend:Math.acos(dot) * 180 / Math.PI, knee:[0, -Math.sin(t), Math.cos(t)], ankle:60 }
  return {
    hips:[0, .065 - dy, -.2 - dz], torso:[pitch,0,0], spine:[flex,0,0],
    armL: { hand:[.15,.09,hz], elbow:hint, thumb:[-1,0,0] },
    armR: { hand:[-.15,.09,hz], elbow:[-hint[0],hint[1],hint[2]], thumb:[1,0,0] },
    legL: leg, legR: { ...leg, dir:[0, dy, dz] },
  }
}

export default {
  sit_up: {
    duration: 3.6, view: 80, props: [],
    base: { ...SUP, ...CROSS },
    keys: [[0,{}],
      [.45,{ torso:[-38,0,0], spine:[50,0,0], neck:[-10,0,0], hips:[0,.13,-.02] }],
      [.52,{ torso:[-38,0,0], spine:[50,0,0], neck:[-10,0,0], hips:[0,.13,-.02] }],
      [1,{}]],
  },
  crunch: {
    duration: 3.2, view: 80, props: [],
    base: { ...SUP, ...CROSS },
    keys: [[0,{}], [.4,{ spine:[42,0,0], neck:[-8,0,0] }], [.5,{ spine:[42,0,0], neck:[-8,0,0] }], [1,{}]],
  },
  reverse_crunch: {
    duration: 3.6, view: 80, props: [],
    base: {
      hips:[0,.11,0], torso:[-90,0,0],
      arms: { hand:[.2,.04,-.15], elbow:[.3,1,0], fingers:[0,0,1], palm:[0,-1,0], grip:0 },
      legs: { in:'hips', dir:[.08,0,1], bend:90, knee:[0,1,0] },
    },
    keys: [[0,{}],
      [.45,{ hips:[0,.26,.0], torso:[-126,0,0], spine:[38,0,0], legs:{ dir:[.08,.5,.85], bend:105 } }],
      [.52,{ hips:[0,.26,.0], torso:[-126,0,0], spine:[38,0,0], legs:{ dir:[.08,.5,.85], bend:105 } }],
      [1,{}]],
  },
  bicycle: {
    duration: 6, view: 60, props: [],
    base: { hips:[0,.11,0], torso:[-90,0,0], ...EARS, legs:{ in:'hips', dir:[.08,0,1], bend:90, knee:[0,1,0] } },
    keys: [[0,{}],
      [.22,{ spine:[36,0,34], neck:[-6,0,0], legL:TUCK_L, legR:REACH_R }],
      [.5,{ spine:[36,0,0], neck:[-6,0,0] }],
      [.78,{ spine:[36,0,-34], neck:[-6,0,0], legR:TUCK_R, legL:REACH_L }],
      [1,{}]],
  },
  dead_bug: {
    duration: 6.4, view: 60, props: [],
    base: {
      hips:[0,.11,0], torso:[-90,0,0],
      arms: { hand:[.17,.66,-.5], elbow:[1,0,0], twist:90, grip:.3 },
      legs: { in:'hips', dir:[.08,0,1], bend:90, knee:[0,1,0] },
    },
    keys: [[0,{}],
      [.2,{ armL:{ hand:[.17,.3,-1.05], elbow:[1,0,0], twist:90, grip:.3 }, legR:{ dir:[-.05,-.98,.2], bend:5, knee:[0,0,1] } }],
      [.28,{ armL:{ hand:[.17,.3,-1.05], elbow:[1,0,0], twist:90, grip:.3 }, legR:{ dir:[-.05,-.98,.2], bend:5, knee:[0,0,1] } }],
      [.5,{}],
      [.7,{ armR:{ hand:[-.17,.3,-1.05], elbow:[-1,0,0], twist:90, grip:.3 }, legL:{ dir:[.05,-.98,.2], bend:5, knee:[0,0,1] } }],
      [.78,{ armR:{ hand:[-.17,.3,-1.05], elbow:[-1,0,0], twist:90, grip:.3 }, legL:{ dir:[.05,-.98,.2], bend:5, knee:[0,0,1] } }],
      [1,{}]],
  },
  plank: {
    duration: 8.4, view: 70, props: [],
    base: {
      torso:[83,0,0], neck:[-12,0,0],
      arms: { hand:[.12,.04,.76], elbow:[.2,-.5,-.8], fingers:[0,0,1], palm:[0,-1,0], grip:0 },
    },
    keys: [
      [0, { hips:[0,.30,-.05], torso:[85,0,0], legs:KNEE_PLANK }],
      [.2, { hips:[0,.275,-.05], legs:TOE_PLANK }],
      [.35, { hips:[0,.282,-.05], torso:[84,0,0], legs:TOE_PLANK }],
      [.5, { hips:[0,.275,-.05], legs:TOE_PLANK }],
      [.65, { hips:[0,.282,-.05], torso:[84,0,0], legs:TOE_PLANK }],
      [.8, { hips:[0,.275,-.05], legs:TOE_PLANK }],
      [1, { hips:[0,.30,-.05], torso:[85,0,0], legs:KNEE_PLANK }],
    ],
  },
  side_plank: {
    duration: 8.4, view: 15, props: [],
    base: {
      armL: { hand:[.45,.04,.33], elbow:[0,-1,-.4], fingers:[0,0,1], palm:[0,-1,0], grip:0 },
      armR: { hand:[.5,1.1,.0], elbow:[0,0,1], twist:90, grip:.3 },
    },
    keys: [
      [0, sideKey(.04,.17,55)],
      [.2, sideKey(-.05,.35,78)],
      [.35, sideKey(-.05,.356,78)],
      [.5, sideKey(-.05,.35,78)],
      [.65, sideKey(-.05,.356,78)],
      [.8, sideKey(-.05,.35,78)],
      [1, sideKey(.04,.17,55)],
    ],
  },
  cable_crunch: {
    duration: 3.6, view: 55,
    props: [
      { kind:'tower', pos:[0,0,.45], rot:[0,180,0], height:2, pulley:1.95 },
      { kind:'line', path:[[.0,1.95,.45],'handL'], material:'rope', r:.012 },
      { kind:'line', path:[[.0,1.95,.45],'handR'], material:'rope', r:.012 },
    ],
    base: {
      hips:[0,.48,-.02], torso:[8,0,0],
      arms: { in:'head', hand:[.1,1.6,.0], elbow:[.5,-.3,-1], twist:90, grip:.8 },
      legs: { foot:[.1,.05,-.43], knee:[0,-1,0], heel:80 },
    },
    keys: [[0,{}],
      [.45,{ torso:[18,0,0], spine:[52,0,0], neck:[-4,0,0] }],
      [.55,{ torso:[18,0,0], spine:[52,0,0], neck:[-4,0,0] }],
      [1,{}]],
  },
  russian_twist: {
    duration: 5.6, view: 40,
    props: [{ kind:'ball', in:'chest', pos:[0,1.2,.39], r:.14 }],
    base: {
      hips:[0,.1,0], torso:[-36,0,0], neck:[24,0,0], spine:[0,0,0],
      armL: { in:'chest', hand:[.12,1.2,.36], elbow:[.8,-.4,-.2], fingers:[0,-.3,1], palm:[-1,0,0], grip:.2 },
      armR: { in:'chest', hand:[-.12,1.2,.36], elbow:[-.8,-.4,-.2], fingers:[0,-.3,1], palm:[1,0,0], grip:.2 },
      legs: { foot:[.1,0,.5], knee:[0,1,.2] },
    },
    keys: [[0,{}],
      [.22,{ spine:[0,0,42] }],
      [.28,{ spine:[0,0,42] }],
      [.5,{}, 'in'],
      [.72,{ spine:[0,0,-42] }, 'out'],
      [.78,{ spine:[0,0,-42] }],
      [1,{}]],
  },
  pallof: {
    duration: 4.6, view: 35,
    props: [
      { kind:'tube', path:[[1.2,0,.2],[1.2,1.45,.2]], r:.03 },
      { kind:'box', size:[.4,.04,.4], material:'steel', pos:[1.2,.02,.2] },
      { kind:'line', path:[[1.2,1.28,.2],'hands'], material:'band', r:.01 },
    ],
    base: {
      hips:[0,.87,.07],
      legs: { foot:[.16,0,.08], knee:[0,0,1] },
      neck:[0,0,0],
    },
    keys: [
      [0, { armL:HOLD_L, armR:HOLD_R }],
      [.4, { armL:{ ...HOLD_L, hand:[.045,1.3,.62] }, armR:{ ...HOLD_R, hand:[-.045,1.3,.62] } }],
      [.6, { armL:{ ...HOLD_L, hand:[.045,1.3,.62] }, armR:{ ...HOLD_R, hand:[-.045,1.3,.62] } }],
      [1, { armL:HOLD_L, armR:HOLD_R }],
    ],
  },
  rollout: {
    duration: 5.6, view: 70,
    props: [{ kind:'wheel', at:'hands' }],
    base: { neck:[-18,0,0] },
    keys: [
      [0, rollKey(0, 70, .27, [.5,0,-1], 10)],
      [.25, rollKey(40, 80, .97, [.45,.2,-.7], 10), 'out'],
      [.44, rollKey(72, 84, 1.25, [.3,.9,-.3], 8)],
      [.54, rollKey(72, 84, 1.25, [.3,.9,-.3], 8)],
      [.78, rollKey(40, 80, .97, [.45,.2,-.7], 10), 'in'],
      [1, rollKey(0, 70, .27, [.5,0,-1], 10)],
    ],
  },
  hanging_raise: {
    duration: 4.4, view: 60,
    props: [{ kind:'pullup', pos:[0,0,.1], height:2.1, width:1.1 }],
    base: {
      hips:[0,1.05,.12], torso:[-6,0,0], neck:[-6,0,0],
      arms: { hand:[.3,2.1,.1], elbow:[.6,-.2,-1], thumb:[-1,0,0], protract:6 },
      legs: { foot:[.1,.24,-.06], knee:[.1,0,1], toeOut:8, pitch:25 },
    },
    keys: [[0,{}],
      [.42,{ torso:[-24,0,0], spine:[18,0,0], legs:{ foot:[.1,.86,.3], knee:[.1,.5,1], toeOut:8, pitch:25 } }],
      [.54,{ torso:[-24,0,0], spine:[18,0,0], legs:{ foot:[.1,.86,.3], knee:[.1,.5,1], toeOut:8, pitch:25 } }],
      [1,{}]],
  },
}
