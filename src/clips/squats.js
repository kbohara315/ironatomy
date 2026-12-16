const deg = Math.PI/180
const hold = (t0, t1, pose) => [[t0, pose], [t1, pose]]

// Free-barbell squat set-up: bar on the trapezius, rack behind the lifter with safeties.
const rackProps = [
  { kind:'rack', pos:[0,0,-.72], height:1.6, hook:1.3 },
  { kind:'box', size:[.05,.03,.5], pos:[.53,.55,-.5] },
  { kind:'box', size:[.05,.03,.5], pos:[-.53,.55,-.5] },
]

const back = {
  duration: 3.6, view: 50,
  props: [...rackProps, { kind:'barbell', in:'chest', pos:[0,1.42,-.085] }],
  base: {
    arms: { in:'chest', hand:[.3,1.41,-.09], elbow:[.2,-1,-.9], thumb:[-1,0,0], protract:-8 },
    legs: { foot:[.2,0,.19], knee:[.4,0,1], toeOut:12 },
    hips: [0,.884,.2],
  },
}
const front = {
  duration: 3.6, view: 50,
  props: [...rackProps, { kind:'barbell', in:'chest', pos:[0,1.41,.15] }],
  base: {
    // Clean grip: elbows high and forward, the bar resting on the front deltoids against open fingers.
    arms: { in:'chest', hand:[.23,1.435,.165], elbow:[.1,-.45,1], fingers:[.25,.3,-1], palm:[0,1,.3], grip:.55 },
    legs: { foot:[.2,0,.19], knee:[.4,0,1], toeOut:12 },
    hips: [0,.884,.2],
  },
}
const smith = {
  duration: 3.6, view: 50,
  props: [{ kind:'smith', pos:[0,0,0], width:1.2, height:2 }, { kind:'barbell', in:'chest', pos:[0,1.42,-.085] }],
  base: {
    arms: { in:'chest', hand:[.3,1.41,-.09], elbow:[.2,-1,-.9], thumb:[-1,0,0], protract:-8 },
    legs: { foot:[.2,0,.19], knee:[.4,0,1], toeOut:12 },
    hips: [0,.884,.2],
  },
}
const down = (h, torso, neck) => ({ hips:h, torso:[torso,0,0], neck:[neck,0,0] })


// Fixed handles at the lifter's sides, fixed to the torso (seat machines and sleds).
const sideBars = (y, z) => [1,-1].map(x => ({ kind:'bar', in:'chest', pos:[x*.28,y,z], rot:[0,90,0], length:.14, r:.016 }))
const sideGrip = (y, z) => ({ in:'chest', hand:[.28,y,z], elbow:[.5,-.3,-1], twist:90 })

// ---- leg press: 45 degree sled, back pad reclined; s = 0 knees bent, 1 legs long ----
const A = 32*deg, U = [0,Math.sin(A),Math.cos(A)], W = [0,Math.cos(A),-Math.sin(A)]
const HP = [0,.42,-.5]
const D = [0,.56*Math.sin(38*deg),.56*Math.cos(38*deg)]          // hips to ankle with the knees closed
const du = D[1]*U[1]+D[2]*U[2], L = -du+Math.sqrt(du*du-.56*.56+.8*.8)
const ankle = s => [0, HP[1]+D[1]+s*L*U[1], HP[2]+D[2]+s*L*U[2]]
const sole = s => ankle(s).map((v,i) => v+.064*U[i])
const plate = s => sole(s).map((v,i) => v+.02*U[i]+.06*W[i])
const press = s => ({
  legs: { foot:[.17,...sole(s).slice(1)], knee:[.25,.6,-.55], pitch:-(90+32), toeOut:8 },
  props: { sled:{ pos:plate(s) } },
})
const sled0 = plate(0)
const pressKeys = (bottom, top) => [[0,top],[.5,bottom],[.58,bottom],[1,top]]
const legPress = {
  duration: 3.8, view: 60,
  props: [
    { kind:'pad', pos:[0,.26,HP[2]+.03], size:[.42,.08,.46] },
    { kind:'pad', in:'chest', pos:[0,1.12,-.105], size:[.42,.85,.07] },
    { kind:'box', pos:[0,.12,HP[2]], size:[.12,.24,.12] },
    { kind:'box', id:'sled', pos:sled0, rot:[90-32,0,0], size:[.66,.05,.54] },
    ...[.36,-.36].flatMap(x => [
      { kind:'tube', r:.02, path:[[x,.05,HP[2]-.3],[x,sled0[1]-.1,sled0[2]-.2],[x,sole(1)[1]+.45,sole(1)[2]+.3]] },
      { kind:'tube', r:.02, path:[[x,.05,sole(1)[2]+.4],[x,.05,HP[2]-.3]] },
      { kind:'tube', r:.02, path:[[x,sole(1)[1]+.45,sole(1)[2]+.3],[x,.05,sole(1)[2]+.3]] },
    ]),
    ...sideBars(.98,.02),
  ],
  base: { hips:HP, torso:[-42,0,0], neck:[8,0,0], arms:sideGrip(.98,.02) },
  keys: pressKeys(0,1).map(([t,s]) => [t, press(s)]),
}


// ---- hack squat: shoulders under pads on a back carriage that slides on a 20 degree rail ----
const BH = 20*deg
const hackAt = s => [0,.874-Math.cos(BH)*s,-.06+Math.sin(BH)*s]
const hackBack = s => [0,hackAt(s)[1]-Math.sin(BH)*.3,hackAt(s)[2]-Math.cos(BH)*.3]
const hackLegs = { foot:[.17,.1,.2], knee:[.3,.2,1], toeOut:15 }
const hack = {
  duration: 3.8, view: 60,
  props: [
    { kind:'box', pos:[0,.06,.25], size:[.8,.08,.8] },
    { kind:'box', in:'chest', pos:[0,.95,-.17], size:[.62,1.2,.04] },
    { kind:'pad', in:'chest', pos:[0,1.05,-.105], size:[.42,1,.07] },
    ...[1,-1].flatMap(x => [
      { kind:'pad', in:'chest', pos:[x*.17,1.49,.0], size:[.14,.08,.22] },
      { kind:'box', in:'chest', pos:[x*.17,1.5,-.12], size:[.1,.07,.1] },
      { kind:'tube', r:.025, path:[[x*.34,...hackBack(.45).slice(1)],[x*.34,...hackBack(-.9).slice(1)]] },
      { kind:'tube', r:.025, path:[[x*.34,.05,-.75],[x*.34,.05,.6]] },
      { kind:'tube', r:.025, path:[[x*.34,...hackBack(-.9).slice(1)],[x*.34,.05,-.75]] },
      { kind:'tube', r:.025, path:[[x*.34,...hackBack(.45).slice(1)],[x*.34,.05,hackBack(.45)[2]]] },
    ]),
    ...sideBars(.95,.0),
  ],
  base: { torso:[-20,0,0], neck:[16,0,0], arms:sideGrip(.95,.0), legs:hackLegs },
  keys: [[0,{ hips:hackAt(0) }], [.5,{ hips:hackAt(.3) }], [.58,{ hips:hackAt(.3) }], [1,{ hips:hackAt(0) }]],
}

// ---- seated leg extension / curl: roller carried on the shin, lever drawn to a pivot at the knee ----
const rollerLever = (z, y, pivotY, pivotZ) => [
  { kind:'roller', in:'shinL', pos:[0,y,z], length:.46, r:.045 },
  ...[1,-1].map(x => ({ kind:'line', r:.02, material:'frame', path:[{ in:'shinL', pos:[x*.26,y,z] }, [x*.26,pivotY,pivotZ]] })),
  ...[1,-1].map(x => ({ kind:'box', pos:[x*.28,pivotY,pivotZ], size:[.06,.12,.12] })),
]
const seatedBase = { in:'world', dir:[.06,0,1], knee:[0,1,0], ankle:0 }
const sideHandles = { in:'world', hand:[.27,.64,.0], elbow:[.5,-.4,-1], twist:90 }
const handles = [1,-1].map(x => ({ kind:'bar', pos:[x*.27,.64,.0], rot:[0,90,0], length:.14, r:.016 }))

const extHipZ = -.05
const legExtension = {
  duration: 3.8, view: 60,
  props: [
    { kind:'pad', pos:[0,.36,extHipZ+.08], size:[.4,.09,.5] },
    { kind:'pad', in:'chest', pos:[0,1.15,-.105], size:[.4,.7,.07] },
    { kind:'box', pos:[0,.15,extHipZ], size:[.1,.3,.1] },
    { kind:'box', pos:[0,.025,extHipZ+.2], size:[.5,.05,1] },
    ...rollerLever(.14,.17,.5,extHipZ+.42),
    ...handles,
  ],
  base: { hips:[0,.5,extHipZ], torso:[-8,0,0], neck:[8,0,0], arms:{ ...sideHandles, hand:[.27,.64,.0] } },
  keys: [[0,{ legs:{ ...seatedBase, bend:90 } }], [.34,{ legs:{ ...seatedBase, bend:3, ankle:-15 } }], [.5,{ legs:{ ...seatedBase, bend:3, ankle:-15 } }], [1,{ legs:{ ...seatedBase, bend:90 } }]],
}

const curlHipZ = -.05
const seatedCurl = {
  duration: 3.8, view: 60,
  props: [
    { kind:'pad', pos:[0,.43,curlHipZ+.08], size:[.4,.09,.5] },
    { kind:'pad', in:'chest', pos:[0,1.15,-.105], size:[.4,.7,.07] },
    { kind:'box', pos:[0,.15,curlHipZ], size:[.1,.3,.1] },
    { kind:'box', pos:[0,.025,curlHipZ+.2], size:[.5,.05,1] },
    { kind:'pad', in:'thighL', pos:[0,.6,.17], size:[.5,.14,.07] },
    ...[1,-1].map(x => ({ kind:'line', r:.02, material:'frame', path:[{ in:'thighL', pos:[x*.27,.6,.17] }, [x*.38,.75,curlHipZ+.2], [x*.38,.95,curlHipZ-.3], [x*.38,.03,curlHipZ-.3]] })),
    ...rollerLever(-.02,.14,.52,curlHipZ+.42),
    ...handles.map(h => ({ ...h, pos:[h.pos[0],.7,.0] })),
  ],
  base: { hips:[0,.54,curlHipZ], torso:[-10,0,0], neck:[10,0,0], arms:{ ...sideHandles, hand:[.27,.7,.0] } },
  keys: [[0,{ legs:{ ...seatedBase, bend:8 } }], [.33,{ legs:{ ...seatedBase, bend:100, ankle:10 } }], [.43,{ legs:{ ...seatedBase, bend:100, ankle:10 } }], [1,{ legs:{ ...seatedBase, bend:8 } }]],
}

// ---- lying leg curl: prone on a pad, roller carried on the lower shin ----
const lyingBase = { in:'hips', dir:[.06,-1,.1], knee:[0,0,1], ankle:10 }
const lyingCurl = {
  duration: 3.8, view: 60,
  props: [
    { kind:'pad', pos:[0,.27,.2], size:[.36,.1,1.3] },
    { kind:'box', pos:[0,.11,.2], size:[.12,.22,.9] },
    { kind:'box', pos:[0,.025,.2], size:[.5,.05,1.1] },
    ...rollerLever(-.02,.15,.43,-.44),
    ...[1,-1].map(x => ({ kind:'bar', pos:[x*.24,.5,.6], rot:[0,0,90], length:.2, r:.016 })),
  ],
  base: { hips:[0,.46,0], torso:[90,0,0], neck:[-30,0,0], arms:{ in:'world', hand:[.24,.5,.6], elbow:[.6,.2,-1], twist:90 } },
  keys: [[0,{ legs:{ ...lyingBase, bend:5 } }], [.33,{ legs:{ ...lyingBase, bend:100 } }], [.43,{ legs:{ ...lyingBase, bend:100 } }], [1,{ legs:{ ...lyingBase, bend:5 } }]],
}

// ---- seated calf raise ----
const calfKnee = .42
const calfPose = (heel, pitch, kneeY) => ({ legs:{ foot:[.17,.12,calfKnee], knee:[.2,1,.3], heel, pitch, toeOut:8 }, arms:{ hand:[.14,kneeY+.06,.3] }, props:{ kneepad:{ pos:[0,kneeY,.33] } } })
const calf = {
  duration: 3.2, view: 60,
  props: [
    { kind:'pad', pos:[0,.44,.03], size:[.42,.09,.5] },
    { kind:'box', pos:[0,.2,.0], size:[.1,.4,.1] },
    { kind:'box', pos:[0,.025,.4], size:[.5,.05,1.1] },
    { kind:'box', pos:[0,.06,.62], size:[.7,.12,.5] },
    { kind:'pad', id:'kneepad', pos:[0,.67,.33], size:[.56,.1,.22] },
    ...[1,-1].map(x => ({ kind:'line', r:.02, material:'frame', path:[{ id:'kneepad', pos:[x*.32,0,0] }, [x*.34,.9,-.25], [x*.34,.03,-.25]] })),
  ],
  base: { hips:[0,.58,0], torso:[0,0,0], neck:[0,0,0], arms:{ in:'world', hand:[.14,.73,.3], elbow:[.6,-.2,-.8], fingers:[0,0,1], palm:[0,-1,0], grip:0 } },
  keys: [[0,calfPose(0,-20,.67)], [.3,calfPose(40,0,.74)], [.42,calfPose(40,0,.74)], [1,calfPose(0,-20,.67)]],
}

// ---- jump squat ----
const armsAt = (dir, hint, bend=12) => ({ dir, elbow:hint, bend })
const jumpArms = {
  down: armsAt([.22,-1,0],[0,0,-1],3),
  back: armsAt([.4,-.75,-.65],[1,0,0],12),
  fwd: armsAt([.2,-.2,1],[1,0,0],12),
  up: armsAt([.1,.9,.45],[1,0,0],10),
  low: armsAt([.2,-.3,.95],[1,0,0],14),
}
const stand = { legs:{ foot:[.15,0,.078], knee:[.4,0,1], toeOut:10 } }
const jump = {
  duration: 3.6, view: 55,
  props: [],
  base: stand,
  keys: [
    [0,{ arms:jumpArms.down }],
    [.2,{ hips:[0,.45,-.14], torso:[32,0,0], neck:[-20,0,0], arms:jumpArms.back }],
    [.27,{ hips:[0,.45,-.14], torso:[32,0,0], neck:[-20,0,0], arms:jumpArms.back }],
    [.34,{ hips:[0,.93,.06], torso:[6,0,0], arms:jumpArms.fwd, legs:{ ...stand.legs, heel:35 } }],
    [.43,{ hips:[0,1.1,.08], torso:[0,0,0], neck:[-5,0,0], arms:jumpArms.up, legs:{ foot:[.14,.24,.078], knee:[.4,0,1], toeOut:10, pitch:25 } }],
    [.53,{ hips:[0,.86,.07], torso:[8,0,0], arms:jumpArms.low }],
    [.63,{ hips:[0,.52,-.1], torso:[26,0,0], neck:[-15,0,0], arms:jumpArms.low }],
    [.82,{ hips:[0,.884,.079], arms:jumpArms.down }],
    [1,{ arms:jumpArms.down }],
  ],
}

export default {
  goblet: {
    duration: 3.2, view: 55,
    props: [{ kind:'kettlebell', in:'chest', pos:[0,1.31,.33] }],
    base: {
      arms: { in:'chest', hand:[.06,1.27,.33], elbow:[.35,-1,-.1], twist:90 },
      legs: { foot:[.15,0,.078], knee:[.45,0,1], toeOut:10 },
    },
    keys: [[0,{}], [.45,{ hips:[0,.42,-.12], torso:[28,0,0], neck:[-20,0,0] }], [.55,{ hips:[0,.42,-.12], torso:[28,0,0], neck:[-20,0,0] }], [1,{}]],
  },
  back_squat: { ...back, keys: [[0,{}], [.5,down([0,.42,-.04],34,-12)], [.58,down([0,.42,-.04],34,-12)], [1,{}]] },
  front_squat: { ...front, keys: [[0,{}], [.5,down([0,.42,-.06],24,-8)], [.58,down([0,.42,-.06],24,-8)], [1,{}]] },
  leg_press: legPress,
  hack_squat: hack,
  leg_extension: legExtension,
  leg_curl: seatedCurl,
  lying_curl: lyingCurl,
  seated_calf: calf,
  jump_squat: jump,
  smith_squat: { ...smith, keys: [[0,{}], [.5,down([0,.42,-.02],26,-8)], [.58,down([0,.42,-.02],26,-8)], [1,{}]] },
}
