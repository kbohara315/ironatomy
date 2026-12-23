import type { Arm, Clip, Clips, Key, Pose, Prop, Vec3 } from '../types.ts'
// Hanging pull-ups: bar at y 2.1, hands fixed on it, hips rise with the chest.
const BAR = 2.1;
const hang = (thumb: Vec3, ex = .6, ez = -1, hx = .34, tz = ez): Required<Clip> => {
  const arms = (p: number, e: Vec3): Arm => ({ hand:[hx,BAR,.1], elbow:e, thumb, protract:p });
  const top = { hips:[0,1.5,.1], torso:[-14,0,0], neck:[-30,0,0],
    arms: arms(-14, [ex - .1,-.4,tz]), legs:{ foot:[.1,.7,-.25], knee:[.2,0,1], toeOut:8, pitch:25 } } satisfies Pose;
  return {
    duration: 4, view: 150,
    props: [{ kind:'pullup', pos:[0,0,.1], height:BAR, width:1.2 }],
    base: {
      hips:[0,1.05,.12], torso:[-4,0,0], neck:[-8,0,0],
      arms: arms(6, [ex,-.2,ez]),
      legs: { foot:[.1,.3,-.2], knee:[.2,0,1], toeOut:8, pitch:25 },
    },
    keys: [[0,{}], [.5,top], [.58,top], [1,{}]],
  };
};

// Seated cable tower in front of the figure (stack goes away from the body).
const tower = (z: number, h: number, p: number) => ({ kind:'tower', pos:[0,0,z], rot:[0,180,0], height:h, pulley:p } satisfies Prop);
const seat = { kind:'pad', pos:[0,.4,-.08], size:[.42,.1,.42] } satisfies Prop;
const seatBase = { kind:'box', pos:[0,.17,-.08], size:[.12,.34,.12], material:'frame' } satisfies Prop;

// Lat pulldown: thigh pads, wide overhand grip, bar to the upper chest.
const pdSit = {
  hips:[0,.58,-.06], torso:[-8,0,0],
  legs: { foot:[.17,0,.4], knee:[.1,1,.3], toeOut:6 },
} satisfies Pose;
const pdUp = { in:'world', hand:[.4,1.5,.12], elbow:[.7,-1,.2], thumb:[-1,0,0], protract:4 } satisfies Arm;
const pdDown = { in:'world', hand:[.34,1.0,.06], elbow:[.4,-1,-.8], thumb:[-1,0,0], protract:-14 } satisfies Arm;

const rep = (peak: Pose): Key[] => [[0,{}],[.4,peak],[.51,peak],[1,{}]];
const handles = (['handL','handR'] as const).map(at => ({ kind:'bar', at, length:.15 } satisfies Prop));
const overhead = (width: number, thumb: Vec3, neutral = false): Required<Clip> => {
  const clip = hang(thumb,.8,-1,width);
  const top = { ...clip.keys[1][1], neck:[-12,0,0],
    arms:{ hand:[width,BAR,.1], elbow:neutral ? [.35,-1,-.28] : [.9,-1,-.45], thumb, protract:-14 } } satisfies Pose;
  return { ...clip, base:{ ...clip.base, hips:[0,width>.4 ? 1.112 : width>.3 ? 1.03 : 1.006,.12],
    arms:{ hand:[width,BAR,.1], elbow:neutral ? [.72,-.3,-.4] : [1,-.2,-.45], thumb, shrug:10 } },
    props:neutral ? [{ ...clip.props[0], pos:[0,0,.31] },
      ...[width,-width].map((x): Prop => ({ kind:'bar', pos:[x,BAR,.15], rot:[0,90,0], length:.35 }))] : clip.props,
    keys:rep(top) };
};
const seatedPull = (neutral: boolean): Clip => {
  const x = neutral ? .105 : .22;
  return {
    duration:3.4, view:135,
    props:[tower(.8,2.15,2.1), seat, seatBase,
      { kind:'tube', path:[[0,2.1,.8],[0,2.1,.21]] },
      { kind:'roller', pos:[0,.61,.27], length:.5, r:.055 },
      { kind:'tube', path:[[-.25,.61,.27],[-.25,.67,0],[-.25,.4,0],[-.18,.4,0]] },
      ...(neutral ? handles : []), { kind:'bar', at:'hands', length:neutral ? .21 : .66 },
      { kind:'line', path:['hands',[0,2.1,.21]] }],
    base:{ ...pdSit, torso:[-14,0,0], arms:{ hand:[x,neutral ? 1.505 : 1.555,.14], thumb:neutral?[0,0,-1]:[1,0,0], elbow:neutral?[.2,-1,-.6]:[0,-1,.55], protract:5 } },
    keys:rep({ arms:{ hand:[x,1.02,.095], elbow:neutral?[.24,-1,-.7]:[0,-1,.2], protract:-12 } }),
  };
};
const kneeling = { hips:[0,.47,0], legs:{ in:'world', dir:[0,-1,.05], knee:[0,0,1], bend:101, ankle:43 } } satisfies Pose;
const reachHigh = { hand:[.21,1.54,.26], elbow:[.35,-1,-.5], twist:90, protract:6 } satisfies Arm;
const pullLow = { hand:[.22,.91,.29], protract:-14 } satisfies Arm;
const rowStance = { hips:[0,.76,-.31], torso:[58,0,0], legs:{ foot:[.16,0,0], knee:[.18,0,1] } } satisfies Pose;
const rowGrip = (hand: Vec3,thumb: Vec3) => ({ hand, thumb, elbow:[.35,.45,-1], protract:6 } satisfies Arm);
const rowTo = (hand: Vec3) => rep({ arms:{ hand, protract:-15 } });
const freeBar = { kind:'barbell', at:'hands' } satisfies Prop;

export default {
  pull_up: (() => {
    const clip = hang([-1,0,0])
    const top = { ...clip.keys[1][1], neck:[-5,0,0], arms:{ ...clip.keys[1][1].arms, elbow:[0,-1,-1] } } satisfies Pose
    return { ...clip, keys:[[0,{}],[.5,top],[.58,top],[1,{}]] }
  })(),
  chin_up: (clip => {
    const top = { ...clip.keys[1][1], neck:[-5,0,0] } satisfies Pose
    return { ...clip, view:40, base:{ ...clip.base, hips:[0,.985,.12], legs:{ ...clip.base.legs, foot:[.1,.235,-.2] } }, keys:[[0,{}],[.5,top],[.58,top],[1,{}]] }
  })(hang([1,0,0], 0, 1, .24, .3)),
  pulldown: {
    duration: 3.6, view: 140,
    props: [tower(.8, 2.25, 2.2), { kind:'tube', path:[[0,2.2,.8],[0,2.2,.3]], r:.025 }, seat, seatBase,
      { kind:'roller', pos:[0,.65,.3], length:.5, r:.05 },
      { kind:'tube', path:[[.25,.68,.3],[.25,.68,.0],[.25,.4,-.1]] },
      { kind:'bar', at:'hands', length:1.1, r:.017 },
      { kind:'line', path:['handL',[0,2.2,.3],'handR'], r:.006, material:'cable' }],
    base: { ...pdSit, arms: pdUp },
    keys: [[0,{}], [.45,{ arms: pdDown, torso:[-14,0,0], neck:[-4,0,0] }, 'out'], [.55,{ arms: pdDown, torso:[-14,0,0], neck:[-4,0,0] }], [1,{}]],
  },

  straight_pulldown: (() => {
    const sh = (dir: Vec3, bend: number, elbow: Vec3) => ({ in:'world', dir, bend, elbow, twist:170 } satisfies Arm);
    const up = { arms: sh([0,.62,.78], 5, [0,-.78,.62]), torso:[26,0,0], hips:[0,.86,-.04], neck:[-14,0,0] } satisfies Pose;
    const dn = { arms: sh([0,-.95,.3], 5, [0,-.3,-.95]), torso:[26,0,0], hips:[0,.86,-.04], neck:[-14,0,0] } satisfies Pose;
    return {
      duration: 3.6, view: 60,
      props: [tower(.8, 2.2, 2.0), { kind:'bar', at:'hands', length:.6, r:.016 },
        { kind:'line', path:['hands',[0,2.0,.8]], r:.006, material:'cable' }],
      base: { legs: { foot:[.13,0,.02], knee:[.1,0,1], toeOut:8 } },
      keys: [[0,up], [.55,dn,'out'], [.62,dn], [1,up]],
    };
  })(),

  cable_row: (() => {
    const hand = (x: number, y: number, z: number) => ({ in:'world', hand:[x,y,z], elbow:[.12,-.2,-1], thumb:[0,1,0] } satisfies Arm);
    const reach = { arms: hand(.1,.86,.52), torso:[12,0,0], spine:[0,0,0], neck:[-6,0,0] } satisfies Pose;
    const pull: Pose & { arms2?: number } = { arms: hand(.1,.8,.1), torso:[-2,0,0], spine:[0,0,0], neck:[-4,0,0], arms2: 0 };
    delete pull.arms2;
    pull.arms = { ...pull.arms, protract:-18 };
    return {
      duration: 3.6, view: 60,
      props: [tower(1.5, 1.2, .74), seat, seatBase,
        { kind:'box', pos:[0,.03,.65], size:[.3,.06,1.6], material:'frame' },
        { kind:'pad', pos:[0,.3,.78], size:[.4,.04,.32], rot:[-70,0,0] },
        { kind:'tube', path:[[0,.06,.9],[0,.28,.8]] },
        { kind:'bar', at:'handL', length:.12, r:.015 }, { kind:'bar', at:'handR', length:.12, r:.015 },
        { kind:'line', path:['handL',[0,.74,1.5],'handR'], r:.006, material:'cable' }],
      base: { hips:[0,.55,-.08], legs: { foot:[.12,.25,.68], knee:[.1,1,.1], pitch:-65 } },
      keys: [[0,reach], [.45,pull,'out'], [.55,pull], [1,reach]],
    };
  })(),

  barbell_row: (() => {
    const row = (y: number, z: number, e: Vec3, p: number) => ({ in:'world', hand:[.3,y,z], elbow:e, thumb:[-1,0,0], protract:p } satisfies Arm);
    const stand = { hips:[0,.82,-.3], torso:[46,0,0], spine:[0,0,0], neck:[-30,0,0],
      legs:{ foot:[.14,0,.0], knee:[.12,0,1], toeOut:8 } } satisfies Pose;
    const low = { ...stand, arms: row(.625,.1,[.15,-.1,-1],4) } satisfies Pose;
    const high = { ...stand, arms: row(.94,.18,[.2,.05,-1],-16) } satisfies Pose;
    return {
      duration: 3.4, view: 130,
      props: [{ kind:'barbell', at:'hands' }],
      base: {},
      keys: [[0,low], [.42,high,'out'], [.52,high], [1,low]],
    };
  })(),

  dumbbell_row: (() => {
    // Left hand rows; right hand and right knee brace on the bench.
    const pose = { hips:[0,.87,-.2], torso:[80,0,0], spine:[0,0,0], neck:[-48,0,0] } satisfies Pose;
    const brace = { in:'world', hand:[-.15,.43,.44], elbow:[-.5,.2,-1], fingers:[0,0,1], palm:[0,-1,0], grip:0 } satisfies Arm;
    const low = { in:'world', hand:[.2,.4,.3], elbow:[.2,.2,-1], thumb:[0,0,1], protract:6 } satisfies Arm;
    const high = { in:'world', hand:[.2,.66,.06], elbow:[.1,.15,-1], thumb:[0,0,1], protract:-16 } satisfies Arm;
    return {
      duration: 3.6, view: 120,
      props: [{ kind:'bench', pos:[-.1,0,.05], top:.395, length:.6, seat:.8, width:.3 }, { kind:'dumbbell', at:'handL' }],
      base: { ...pose, armR: brace,
        legR: { in:'world', dir:[0,-1,.1], bend:90, knee:[0,0,1], ankle:62 },
        legL: { foot:[.28,0,-.27], knee:[.3,.1,1], toeOut:12 } },
      keys: [[0,{ armL: low }], [.42,{ armL: high },'out'], [.52,{ armL: high }], [1,{ armL: low }]],
    };
  })(),

  supported_row: (() => {
    // Prone on a 40 degree pad (rises toward +z); dumbbells hang beside it.
    const hang = { in:'world', dir:[.2,-1,0], bend:4, elbow:[.1,0,-1], twist:90 } satisfies Arm;
    const pull = { in:'world', dir:[.6,-.3,-1], bend:80, elbow:[-.1,1,-.2], twist:90, protract:-18 } satisfies Arm;
    const body = { hips:[0,.8,-.5], torso:[50,0,0], spine:[0,0,0], neck:[-38,0,0],
      legs:{ foot:[.14,.02,-.95], knee:[.1,-1,.2], heel:50 } } satisfies Pose;
    return {
      duration: 3.6, view: 130,
      props: [
        { kind:'pad', pos:[0,.771,-.164], size:[.2,.08,.6], rot:[-40,0,0] },
        { kind:'tube', path:[[0,.92,-.04],[0,0,.25]], r:.025 }, { kind:'tube', path:[[0,.7,-.28],[0,0,-.25]], r:.025 },
        { kind:'box', pos:[0,.03,0], size:[.5,.06,.7], material:'frame' },
        { kind:'dumbbell', at:'handL' }, { kind:'dumbbell', at:'handR' }],
      base: body,
      keys: [[0,{ arms: hang }], [.4,{ arms: pull },'out'], [.52,{ arms: pull }], [1,{ arms: hang }]],
    };
  })(),

  machine_row: (() => {
    const grip = (x: number, y: number, z: number) => ({ in:'world', hand:[x,y,z], elbow:[.1,-.5,-1], thumb:[0,1,0] } satisfies Arm);
    const pose = (y: number, z: number, p: number) => ({ arms: { ...grip(.24,y,z), protract:p } } satisfies Pose);
    const out = pose(.98, .55, 6), half = pose(.969, .375, -6), pulled = pose(.912, .2, -18);
    return {
      duration: 3.6, view: 135,
      props: [seat, seatBase,
        { kind:'pad', pos:[0,.97,.235], size:[.34,.26,.09] },
        { kind:'tube', path:[[0,1.0,.28],[0,.5,.75],[0,.06,.75]], r:.03 },
        { kind:'box', pos:[0,.03,.4], size:[.5,.06,1.0], material:'frame' },
        { kind:'tube', path:[[.3,.3,.5],[.3,.05,.5],[.3,.05,.8],[-.3,.05,.8],[-.3,.05,.5],[-.3,.3,.5]], r:.03 },
        { kind:'bar', at:'handL', length:.14, r:.017 }, { kind:'bar', at:'handR', length:.14, r:.017 },
        { kind:'line', path:['handL',[.3,.3,.5]], r:.016, material:'frame' }, { kind:'line', path:['handR',[-.3,.3,.5]], r:.016, material:'frame' }],
      base: { hips:[0,.55,0], torso:[0,0,0], neck:[0,0,0], spine:[0,0,0],
        legs:{ foot:[.14,.06,.4], knee:[.1,1,.2], toeOut:8 } },
      keys: [[0,out], [.21,half,'in'], [.42,pulled,'out'], [.54,pulled], [.77,half,'in'], [1,out,'out']],
    };
  })(),

  band_row: (() => {
    const A: Vec3 = [0,1.25,1.3]; // anchor post
    const grip = (z: number, y: number, x: number, p: number, e: Vec3) => ({ in:'world', hand:[x,y,z], elbow:e, thumb:[0,1,0], protract:p } satisfies Arm);
    const out = { arms: grip(.52,1.24,.1,6,[.1,-.1,-1]) } satisfies Pose;
    const pulled = { arms: grip(.2,1.1,.2,-18,[.1,-.1,-1]) } satisfies Pose;
    return {
      duration: 3.4, view: 120,
      props: [{ kind:'tube', path:[[0,0,1.3],[0,1.25,1.3]], r:.03 }, { kind:'box', pos:[0,.03,1.3], size:[.5,.06,.4], material:'frame' },
        { kind:'bar', at:'handL', length:.12, r:.015 }, { kind:'bar', at:'handR', length:.12, r:.015 },
        { kind:'line', path:['handL',A,'handR'], r:.008, material:'band' }],
      base: { legs:{ foot:[.14,0,.06], knee:[.1,0,1], toeOut:8 }, torso:[-4,0,0], hips:[0,.87,.0] },
      keys: [[0,out], [.45,pulled,'out'], [.55,pulled], [1,out]],
    };
  })(),

  shrug: (() => {
    const arm = (sh: number, y: number) => ({ in:'world', hand:[.25,y,.08], elbow:[.3,0,-1], thumb:[0,0,1], shrug:sh } satisfies Arm);
    const up = { arms: arm(40, .872), neck:[0,0,0] } satisfies Pose;
    return {
      duration: 3, view: 145,
      props: [{ kind:'dumbbell', at:'handL' }, { kind:'dumbbell', at:'handR' }],
      base: {},
      keys: [[0,{ arms: arm(0, .82) }], [.35,up,'out'], [.5,up], [1,{ arms: arm(0, .82) }]],
    };
  })(),

  inverted_row: (() => {
    // Rigid body pivots about the planted heels; bar fixed at y 1.0 over the shoulders.
    const BARY = 1.0, ZA = 1.0, AY = .1; // ankle z / height
    const body = (th: number, p: number): Pose => {
      const c = Math.cos(th * Math.PI / 180), s = Math.sin(th * Math.PI / 180);
      return { hips:[0, AY + .82 * s + .0, ZA - .82 * c], torso:[-(90 - th), 0, 0], neck:[22,0,0],
        arms:{ hand:[.3,BARY,0], elbow:[.2,-.3,1], thumb:[-1,0,0], protract:p } };
    };
    return {
      duration: 3.6, view: 60,
      props: [{ kind:'rack', pos:[0,0,-.25], width:1.0, height:1.3, hook:BARY }, { kind:'barbell', pos:[0,BARY,0] }],
      base: { legs:{ foot:[.1,0,ZA], knee:[.05,1,0], heel:-20 } },
      keys: [[0, body(20,4)], [.45, body(38,-14), 'out'], [.55, body(38,-14)], [1, body(20,4)]],
    };
  })(),

  wide_pull_up: (clip => ({ ...clip, keys:rep({ ...clip.keys[1][1], neck:[-5,0,0] }) }))(overhead(.445,[-1,0,0])),
  neutral_pull_up: (clip => ({ ...clip,
    base:{ ...clip.base, arms:{ ...clip.base.arms, elbow:[0,-1,0] } },
    keys:rep({ ...clip.keys[1][1], neck:[8,0,0], arms:{ ...clip.keys[1][1].arms, elbow:[-.3,-1,0] } }),
  }))(overhead(.225,[0,0,-1],true)),
  assisted_pull_up: (() => {
    const clip = overhead(.33,[-1,0,0]);
    return { ...clip, base:{ ...clip.base, arms:{ ...clip.base.arms, elbow:[0,-.3,-1] }, legs:{ foot:[.11,.31,.16], knee:[.08,0,1], pitch:22 } },
      keys:rep({ ...clip.keys[1][1], neck:[8,0,0], arms:{ ...clip.keys[1][1].arms, elbow:[0,0,-1] }, legs:{ foot:[.11,.78,.16], knee:[.08,0,1], pitch:22 } }), props:[...clip.props,
      { kind:'line', material:'band', r:.012, path:[[.7,BAR,.1],
        { in:'shinL', pos:[.15,.389,.08] }, { in:'shinL', pos:[.13,.389,.12] },[.69,BAR,.1]] }] };
  })(),
  scapular_pull_up: {
    duration:2.8, view:155, props:[{ kind:'pullup', height:BAR, pos:[0,0,.08] }],
    base:{ hips:[0,1.005,.08], arms:{ hand:[.29,BAR,.08], thumb:[-1,0,0], elbow:[1,0,-.4], shrug:18 },
      legs:{ dir:[.02,-1,.1], bend:24, knee:[0,0,1], ankle:20 } },
    keys:rep({ hips:[0,1.03,.08], arms:{ shrug:-18, protract:-10 } }),
  },
  neutral_pulldown: seatedPull(true),
  reverse_pulldown: seatedPull(false),
  single_pulldown: {
    duration:3.2, view:125,
    props:[{ ...tower(.73,2,1.96), pos:[.21,0,.73] },handles[0],
      { kind:'line', path:['handL',[.21,1.96,.73]] }],
    base:{ ...kneeling, armL:reachHigh, armR:{ dir:[-.18,-1,0], bend:18, elbow:[0,0,-1], twist:90, grip:.15 } },
    keys:rep({ armL:pullLow }),
  },
  band_pulldown: {
    duration:3.2, view:140,
    props:[{ kind:'tube', path:[[0,0,.75],[0,2,.75],[0,2,.4]] },
      { kind:'line', path:['handL',[0,2,.4],'handR'], material:'band', r:.009 }],
    base:{ ...kneeling, arms:{ ...reachHigh, elbow:[0,-1,-1] } }, keys:rep({ arms:pullLow }),
  },
  t_bar_row: (() => {
    const pose = (angle: number): Pose => {
      const s = Math.sin(angle*Math.PI/180), c = Math.cos(angle*Math.PI/180);
      return { arms:{ hand:[.1,.125-(angle-13)*.004+1.48*s,-1.22+1.48*c], protract:6-(angle-12)*1.4 },
        props:{ load:{ pos:[0,.04+1.77*s,-1.22+1.77*c], rot:[-angle,-90,0] } } };
    };
    return {
      duration:3.4, view:120,
      props:[{ kind:'box', pos:[0,.04,-1.22], size:[.22,.08,.18] },
        { kind:'line', path:[[0,.04,-1.22],{ id:'load', pos:[0,0,0] }], material:'steel', r:.017 },
        { kind:'plate', id:'load', r:.155 }, ...handles,
        { kind:'tube', at:'hands', path:[[-.1,0,0],[0,-.085,0],[.1,0,0]], r:.014 }],
      base:{ ...rowStance, arms:{ thumb:[0,0,1], elbow:[0,-1,-1] } },
      keys:[[0,pose(13)],[.2,pose(20),'in'],[.4,pose(27),'out'],[.5,pose(27)],[.75,pose(20),'in'],[1,pose(13),'out']],
    };
  })(),
  pendlay_row: {
    duration:2.8, view:118, props:[{ ...freeBar, plate:.22 }],
    base:{ ...rowStance, hips:[0,.665,-.35], torso:[80,0,0], arms:rowGrip([.31,.22,.19],[-1,0,0]) },
    keys:[[0,{}],[.29,{ arms:{ hand:[.31,.525,.04], protract:-12 } }],[.78,{}],[1,{}]],
  },
  underhand_row: {
    duration:3.2, view:122, props:[freeBar],
    base:{ ...rowStance, arms:rowGrip([.245,.46,.14],[1,0,0]) },
    keys:rowTo([.245,.735,.045]),
  },
  kettlebell_row: {
    duration:3.2, view:125,
    props:[1,-1].map(x => ({ kind:'kettlebell', id:'bell'+x, r:.078, rot:[0,90,0] })),
    base:{ ...rowStance, arms:rowGrip([.31,.47,.14],[0,0,1]),
      props:{ bell1:{ pos:[.31,.47,.14] }, 'bell-1':{ pos:[-.31,.47,.14] } } },
    keys:rep({ arms:{ hand:[.31,.77,-.045], protract:-15 },
      props:{ bell1:{ pos:[.31,.77,-.045] }, 'bell-1':{ pos:[-.31,.77,-.045] } } }),
  },
  seal_row: {
    duration:3.3, view:124,
    props:[{ kind:'bench', top:.72, length:.95, seat:.39, width:.27 },
      { kind:'dumbbell', at:'handL' },{ kind:'dumbbell', at:'handR' }],
    base:{ hips:[0,.89,0], torso:[90,0,0], legs:{ dir:[.07,-1,0], knee:[0,0,1], bend:18, ankle:25 },
      arms:rowGrip([.29,.325,.49],[0,0,1]) },
    keys:rowTo([.29,.68,.26]),
  },
  suspension_row: (() => {
    const lean = (angle: number,y: number,z: number,p: number) => {
      const a = angle*Math.PI/180;
      return { hips:[0,.083+.821*Math.sin(a),.772-.821*Math.cos(a)], torso:[angle-90,0,0],
        arms:{ hand:[.23,y,z], elbow:[.1,-1,-.85], twist:90, protract:p } } satisfies Pose;
    };
    const low = lean(29,1.035,.107,7), mid = lean(41.5,1.093,.087,-4), high = { ...lean(54,1.15,.145,-14), neck:[10,0,0] } satisfies Pose;
    return { duration:3.5, view:65,
      props:[...handles,{ kind:'tube', path:[[0,0,1.15],[0,1.35,1.15],[0,1.35,.922]] },{ kind:'line', path:['handL',[0,1.35,.922],'handR'], material:'band', r:.012 }],
      base:{ legs:{ foot:[.11,0,.8], knee:[.04,1,0], heel:-26 } },
      keys:[[0,low],[.2,mid,'in'],[.4,high,'out'],[.51,high],[.755,mid,'in'],[1,low,'out']] };
  })(),
  single_cable_row: {
    duration:3.2, view:122,
    props:[{ ...tower(1.17,1.65,1.14), pos:[.24,0,1.17] }, handles[0],
      { kind:'line', path:['handL',[.24,1.14,1.17]] }],
    base:{ hips:[0,.83,0], legR:{ foot:[-.14,0,.29], knee:[-.2,0,1] }, legL:{ foot:[.14,0,-.26], knee:[.2,0,1] },
      armR:{ dir:[-.23,-1,.08], bend:22, elbow:[0,0,-1], twist:90, grip:.2 },
      armL:{ hand:[.245,1.19,.55], elbow:[.4,-.5,-1], thumb:[0,1,0], protract:10 } },
    keys:rep({ armL:{ hand:[.245,1.11,.2], protract:-16 } }),
  },
  barbell_shrug: {
    duration:2.8, view:132, props:[freeBar],
    base:{ arms:{ hand:[.27,.835,.235], thumb:[-1,0,0], elbow:[.5,0,-1] } },
    keys:rep({ arms:{ hand:[.27,.89,.235], shrug:38 } }),
  },
  good_morning: {
    duration:3.6, view:116,
    props:[{ kind:'rack', pos:[0,0,-.76], height:1.57, hook:1.3 },{ kind:'barbell', in:'chest', pos:[0,1.42,-.085] }],
    base:{ hips:[0,.88,.08], legs:{ foot:[.15,0,.08], knee:[.25,0,1] },
      arms:{ in:'chest', hand:[.3,1.41,-.09], elbow:[.2,-1,-.9], thumb:[-1,0,0], protract:-8 } },
    keys:[[0,{}],[.55,{ hips:[0,.77,-.28], torso:[62,0,0], neck:[-8,0,0] }],[.92,{}],[1,{}]],
  },
  superman: {
    duration:3.4, view:118, props:[],
    base:{ hips:[0,0.13,0], torso:[83,0,0], neck:[14,0,0],
      arms:{ dir:[.18,1,.3], bend:4, elbow:[1,0,0], twist:165, grip:0 },
      legs:{ dir:[.05,-1,-.08], bend:3, knee:[0,0,1], ankle:45 } },
    keys:rep({ spine:[-16,0,0], arms:{ dir:[.18,1,.02] }, legs:{ dir:[.05,-1,-.18] } }),
  },
} satisfies Clips;
