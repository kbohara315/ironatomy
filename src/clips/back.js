// Hanging pull-ups: bar at y 2.1, hands fixed on it, hips rise with the chest.
const BAR = 2.1;
const hang = (thumb, ex = .6, ez = -1, hx = .34, tz = ez) => {
  const arms = (p, e) => ({ hand:[hx,BAR,.1], elbow:e, thumb, protract:p });
  const top = { hips:[0,1.5,.1], torso:[-14,0,0], neck:[-30,0,0],
    arms: arms(-14, [ex - .1,-.4,tz]), legs:{ foot:[.1,.7,-.25], knee:[.2,0,1], toeOut:8, pitch:25 } };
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
const tower = (z, h, p) => ({ kind:'tower', pos:[0,0,z], rot:[0,180,0], height:h, pulley:p });
const seat = { kind:'pad', pos:[0,.4,-.08], size:[.42,.1,.42] };
const seatBase = { kind:'box', pos:[0,.17,-.08], size:[.12,.34,.12], material:'frame' };

// Lat pulldown: thigh pads, wide overhand grip, bar to the upper chest.
const pdSit = {
  hips:[0,.55,-.06], torso:[-8,0,0],
  legs: { foot:[.17,0,.4], knee:[.1,1,.3], toeOut:6 },
};
const pdUp = { in:'world', hand:[.4,1.5,.12], elbow:[.7,-1,.2], thumb:[-1,0,0], protract:4 };
const pdDown = { in:'world', hand:[.34,1.0,.06], elbow:[.4,-1,-.8], thumb:[-1,0,0], protract:-14 };

export default {
  pull_up: hang([-1,0,0]),
  chin_up: { ...hang([1,0,0], 0, 1, .24, .3), view: 40 },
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
    const sh = (dir, bend, elbow) => ({ in:'world', dir, bend, elbow, twist:170 });
    const up = { arms: sh([0,.62,.78], 5, [0,-.78,.62]), torso:[26,0,0], hips:[0,.86,-.04], neck:[-14,0,0] };
    const dn = { arms: sh([0,-.95,.3], 5, [0,-.3,-.95]), torso:[26,0,0], hips:[0,.86,-.04], neck:[-14,0,0] };
    return {
      duration: 3.6, view: 60,
      props: [tower(.8, 2.2, 2.0), { kind:'bar', at:'hands', length:.6, r:.016 },
        { kind:'line', path:['hands',[0,2.0,.8]], r:.006, material:'cable' }],
      base: { legs: { foot:[.13,0,.02], knee:[.1,0,1], toeOut:8 } },
      keys: [[0,up], [.55,dn,'out'], [.62,dn], [1,up]],
    };
  })(),

  cable_row: (() => {
    const hand = (x, y, z) => ({ in:'world', hand:[x,y,z], elbow:[.5,.2,-1], thumb:[0,1,0] });
    const reach = { arms: hand(.1,.86,.52), torso:[12,0,0], spine:[0,0,0], neck:[-6,0,0] };
    const pull = { arms: hand(.1,.72,.16), torso:[-2,0,0], spine:[0,0,0], neck:[-4,0,0], arms2: 0 };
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
    const row = (y, z, e, p) => ({ in:'world', hand:[.3,y,z], elbow:e, thumb:[-1,0,0], protract:p });
    const stand = { hips:[0,.82,-.3], torso:[46,0,0], spine:[0,0,0], neck:[-30,0,0],
      legs:{ foot:[.14,0,.0], knee:[.12,0,1], toeOut:8 } };
    const low = { ...stand, arms: row(.64,.1,[.4,.3,-1],4) };
    const high = { ...stand, arms: row(.94,.18,[.6,.5,-1],-16) };
    return {
      duration: 3.4, view: 130,
      props: [{ kind:'barbell', at:'hands' }],
      base: {},
      keys: [[0,low], [.42,high,'out'], [.52,high], [1,low]],
    };
  })(),

  dumbbell_row: (() => {
    // Left hand rows; right hand and right knee brace on the bench.
    const pose = { hips:[0,.87,-.2], torso:[80,0,0], spine:[0,0,0], neck:[-48,0,0] };
    const brace = { in:'world', hand:[-.15,.43,.44], elbow:[-.5,.2,-1], fingers:[0,0,1], palm:[0,-1,0], grip:0 };
    const low = { in:'world', hand:[.2,.4,.3], elbow:[.2,.2,-1], thumb:[0,0,1], protract:6 };
    const high = { in:'world', hand:[.2,.7,.06], elbow:[.2,.65,-.76], thumb:[0,0,1], protract:-16 };
    return {
      duration: 3.6, view: 120,
      props: [{ kind:'bench', pos:[-.1,0,-.05], top:.4, length:.8, seat:.8, width:.3 }, { kind:'dumbbell', at:'handL' }],
      base: { ...pose, armR: brace,
        legR: { in:'world', dir:[0,-1,.1], bend:90, knee:[0,0,1], ankle:30 },
        legL: { foot:[.2,0,-.2], knee:[.2,.1,1], toeOut:12 } },
      keys: [[0,{ armL: low }], [.42,{ armL: high },'out'], [.52,{ armL: high }], [1,{ armL: low }]],
    };
  })(),

  supported_row: (() => {
    // Prone on a 40 degree pad (rises toward +z); dumbbells hang beside it.
    const hang = { in:'world', dir:[.2,-1,0], bend:4, elbow:[.1,0,-1], twist:90 };
    const pull = { in:'world', dir:[.75,-.25,-1], bend:80, elbow:[.1,1,0], twist:90, protract:-18 };
    const body = { hips:[0,.8,-.5], torso:[50,0,0], spine:[0,0,0], neck:[-38,0,0],
      legs:{ foot:[.14,.02,-.95], knee:[.1,-1,.2], heel:50 } };
    return {
      duration: 3.6, view: 130,
      props: [
        { kind:'pad', pos:[0,.81,-.26], size:[.3,.08,.7], rot:[-40,0,0] },
        { kind:'tube', path:[[0,.92,-.04],[0,0,.25]], r:.025 }, { kind:'tube', path:[[0,.7,-.28],[0,0,-.25]], r:.025 },
        { kind:'box', pos:[0,.03,0], size:[.5,.06,.7], material:'frame' },
        { kind:'dumbbell', at:'handL' }, { kind:'dumbbell', at:'handR' }],
      base: body,
      keys: [[0,{ arms: hang }], [.4,{ arms: pull },'out'], [.52,{ arms: pull }], [1,{ arms: hang }]],
    };
  })(),

  machine_row: (() => {
    const grip = (x, y, z) => ({ in:'world', hand:[x,y,z], elbow:[.35,-.45,-1], thumb:[0,1,0] });
    const pose = (z, p) => ({ arms: { ...grip(.24,.98,z), protract:p } });
    const out = pose(.55, 6), pulled = pose(.2, -18);
    return {
      duration: 3.6, view: 135,
      props: [seat, seatBase,
        { kind:'pad', pos:[0,1.12,.235], size:[.34,.3,.09] },
        { kind:'tube', path:[[0,1.0,.28],[0,.5,.75],[0,.06,.75]], r:.03 },
        { kind:'box', pos:[0,.03,.4], size:[.5,.06,1.0], material:'frame' },
        { kind:'tube', path:[[.3,.3,.8],[.3,.05,.8],[-.3,.05,.8],[-.3,.3,.8]], r:.03 },
        { kind:'bar', at:'handL', length:.14, r:.017 }, { kind:'bar', at:'handR', length:.14, r:.017 },
        { kind:'line', path:['handL',[.3,.3,.8]], r:.016, material:'frame' }, { kind:'line', path:['handR',[-.3,.3,.8]], r:.016, material:'frame' }],
      base: { hips:[0,.55,0], torso:[0,0,0], neck:[0,0,0], spine:[0,0,0],
        legs:{ foot:[.14,0,.4], knee:[.1,1,.2], toeOut:8 } },
      keys: [[0,out], [.42,pulled,'out'], [.54,pulled], [1,out]],
    };
  })(),

  band_row: (() => {
    const A = [0,1.25,1.3]; // anchor post
    const grip = (z, y, x, p, e) => ({ in:'world', hand:[x,y,z], elbow:e, thumb:[0,1,0], protract:p });
    const out = { arms: grip(.52,1.24,.1,6,[.5,.1,-1]) };
    const pulled = { arms: grip(.12,1.1,.14,-18,[.4,.3,-1]) };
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
    const arm = (sh, y) => ({ in:'world', hand:[.25,y,.08], elbow:[.3,0,-1], thumb:[0,0,1], shrug:sh });
    const up = { arms: arm(40, .9), neck:[0,0,0] };
    return {
      duration: 3, view: 145,
      props: [{ kind:'dumbbell', at:'handL' }, { kind:'dumbbell', at:'handR' }],
      base: {},
      keys: [[0,{ arms: arm(0, .82) }], [.35,up,'out'], [.5,up], [1,{ arms: arm(0, .82) }]],
    };
  })(),

  inverted_row: (() => {
    // Rigid body pivots about the planted heels; bar fixed at y 1.0 over the shoulders.
    const BARY = 1.0, ZA = 1.28, AY = .1; // ankle z / height
    const body = (th, p) => {
      const c = Math.cos(th * Math.PI / 180), s = Math.sin(th * Math.PI / 180);
      return { hips:[0, AY + .82 * s + .0, ZA - .82 * c], torso:[-(90 - th), 0, 0], neck:[8,0,0],
        arms:{ hand:[.3,BARY,0], elbow:[.6,-.3,1], thumb:[-1,0,0], protract:p } };
    };
    return {
      duration: 3.6, view: 60,
      props: [{ kind:'rack', pos:[0,0,-.25], width:1.0, height:1.3, hook:BARY }, { kind:'barbell', pos:[0,BARY,0] }],
      base: { legs:{ foot:[.1,0,ZA], knee:[.05,1,0], heel:-20 } },
      keys: [[0, body(16,4)], [.45, body(38,-14), 'out'], [.55, body(38,-14)], [1, body(16,4)]],
    };
  })(),
};
