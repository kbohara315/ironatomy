import { clips } from './index.ts'
import type { Arm, Clip, Clips, Ease, Leg, Placement, Pose, Prop, Vec3 } from '../types.ts'

// A clip as the tweaks see it: each one reaches into fields it knows its own exercise sets.
type Posed = Required<Omit<Pose,'arms'|'armL'|'armR'|'legs'|'legL'|'legR'|'props'>>
  & Record<'arms'|'armL'|'armR',Required<Arm>> & Record<'legs'|'legL'|'legR',Required<Leg>> & { props: Record<string,Required<Placement>> }
type Full = {
  base: Posed; keys: [time: number, pose: Posed, ease?: Ease][]
  props: (Prop & Required<Placement> & { size: Vec3; top: number; path: Vec3[] })[]
}

// Her narrower shoulders and shorter reach need a slightly different position in a few exercises.
const adjust = (ids: string[], change: (clip: Full) => void) => ids.map((id): [Clip,Clip] => {
  const clip = structuredClone((clips as Clips)[id])
  change(clip as Clip & Full)
  return [(clips as Clips)[id],clip]
})
// Move every hand target by [x,y,z] metres. Poses can share one target, so move each only once.
const hands = (...offset: Vec3) => ({ base, keys }: Full) => {
  const targets = [base,...keys.map(key => key[1])].flatMap(pose => (['arms','armL','armR'] as const).map(limb => pose[limb]?.hand))
  for (const hand of new Set(targets)) if (hand) offset.forEach((d,i) => { hand[i] += d })
}

export const female = new Map([
  // The handle sat 20 mm inside her upper torso at the bottom: move the whole handle and its arm pivots 3 cm forward.
  // Her back stood 2.4 cm off the backrest and her pelvis and thighs sank into the seat: lean her back 3 degrees and drop the seat 3 cm more.
  ...adjust(['machine_shoulder'],({ base, keys, props }) => {
    base.torso = [-3,0,0]; props[0].pos[1] -= .03
    for (const prop of props) if (prop.kind === 'line') prop.path[0][2] += .03
    for (const [,pose] of keys) { pose.props.h.pos[2] += .03; pose.arms.hand[2] += .03 }
  }),
  ...adjust(['inverted_row'],({ keys }) => { for (const [,pose] of keys) pose.neck = [13,0,0] }),
  ...adjust(['dip'],({ base, keys }) => { base.hips[1] += .035; for (const [,pose] of keys) if (pose.hips) pose.hips[1] += .02 }),
  ...adjust(['bench_press','dumbbell_press','single_press','squeeze_press','smith_press','fly'],clip => {
    Object.assign(clip.base,{ torso:[-93,0,0], hips:[0,.54,.02], neck:[-5,0,0] })
    if (clip.base.armR) Object.assign(clip.base.armR,{ hand:[-.3,.42,.08], elbow:[-.3,-1,0] })
    if (clip.props.some(prop => prop.kind === 'rack')) { hands(0,.02,0)(clip); clip.base.arms.hand[1] -= .02 }
    if (clip.props.some(prop => prop.kind === 'barbell')) for (const [,pose] of clip.keys) if (pose.arms?.hand) pose.arms.hand[1] = clip.props.some(prop => prop.kind === 'smith') ? .676 : .735
  }),
  ...adjust(['decline_press'],({ base, keys }) => { Object.assign(base,{ torso:[-103,0,0], hips:[0,.70,0], neck:[5,0,0] }); for (const [,pose] of keys) if (pose.arms?.hand) pose.arms.hand[1] = .78 }),
  ...adjust(['floor_press'],({ base }) => { Object.assign(base,{ torso:[-93,0,0], hips:[0,.12,0], neck:[-5,0,0] }) }),
  // Her back also stood off the incline pad: lean her 2 degrees more than him (see incline_fly).
  ...adjust(['incline_press'],clip => { hands(0,.02,0)(clip); clip.base.torso = [-67,0,0]; clip.base.neck = [4,0,0] }),
  // Same as incline_press: lean her 2 degrees more so back and head rest on the pad.
  ...adjust(['incline_barbell'],({ base, keys }) => { base.torso = [-67,0,0]; base.neck = [4,0,0]; for (const [,pose] of keys) if (pose.arms?.hand) pose.arms.hand[1] = .873 }),
  // Her back and head hovered 2-4 cm over the pad and her pelvis sank 1.6 cm: tilt her back onto it.
  ...adjust(['skull_crusher','dumbbell_skull'],({ base }) => { Object.assign(base,{ torso:[-95,0,0], hips:[0,.55,.02], neck:[3,0,0] }) }),
  ...adjust(['close_press'],clip => { hands(0,.003,0)(clip); Object.assign(clip.base,{ torso:[-95,0,0], hips:[0,.55,.02], neck:[3,0,0] }); for (const [,pose] of clip.keys) if (pose.hips) pose.hips = [0,.565,.02] }),
  ...adjust(['band_press'],hands(0,0,.03)),
  // The plate sank 14 mm into her chest at the start: hold it 1.5 cm further out.
  ...adjust(['svend_press'],({ base }) => { base.arms.hand[2] += .015 }),
  // Her thighs sank 1.8 cm into the box at the bottom: use a 2.5 cm lower box. The zercher bar sank 4 mm into her forearm: move it 1 cm out.
  ...adjust(['box_squat'],({ props }) => { const box = props.at(-1)!; box.size[1] -= .025; box.pos[1] -= .0125 }),
  ...adjust(['zercher_squat'],({ props }) => { props[0].pos[2] += .01 }),
  // Her top elbow stayed 40 degrees bent: lift her hips 4.5 cm at the top.
  ...adjust(['bench_dip'],({ base }) => { base.hips[1] += .045 }),
  // Her arms bent 50 degrees at the top of the diamond push-up (130 degrees at the elbow): raise her shoulders 5 cm.
  ...adjust(['diamond'],({ base }) => { const r = 17.8*Math.PI/180; Object.assign(base,{ hips:[0,.15+.82*Math.sin(r),-1.27+.82*Math.cos(r)], torso:[72.2,0,0] }) }),
  // Her upper back stood 25 mm off the backrest; recline her about the hips until it rests on the pad.
  // The lean moves her shoulders back 2 cm, so the fully pressed hands come in by the same amount.
  ...adjust(['chest_press'],clip => {
    hands(0,0,.03)(clip)
    clip.props[0].pos[1] -= .015 // her pelvis and thighs sank 3-4 cm into the seat
    clip.base.torso = [-3,0,0]
    for (const [,pose] of clip.keys) if (pose.arms?.hand[2] > .5) pose.arms.hand[2] -= .02
  }),
  // Same backrest gap as chest_press: recline her 3 degrees so her upper back rests on the pad.
  // The lean moves her forearms back 2 cm, so the arm pads follow.
  ...adjust(['pec_deck'],({ base, keys, props }) => {
    base.torso = [-3,0,0]; props[0].pos[1] -= .015
    // Her forearms sit about 1 cm further back than his: each pad moves that far along its own normal.
    const gap = .0105
    for (const [,pose] of keys) for (const pad of Object.values(pose.props)) {
      const turn = pad.rot[1]*Math.PI/180
      pad.pos[0] -= gap*Math.sin(turn)
      pad.pos[2] -= .02 + gap*Math.cos(turn)
    }
  }),
  // Her back also stood off the incline pad: lean her 2 degrees more than him so back and head rest on it.
  ...adjust(['incline_fly'],({ base }) => { base.torso = [-67,0,0]; base.neck = [4,0,0] }),
  // Same lean for her on the Smith incline so back and head rest on the pad.
  ...adjust(['incline_smith'],({ base, keys }) => { base.torso = [-67,0,0]; base.neck = [4,0,0]; for (const pose of new Set(keys.map(key => key[1]))) if (pose.arms) pose.arms.hand[1] = .893 }),
  // Lying flat her upper back stood 20 mm off the pad while her pelvis sank 16 mm: lean her 3 degrees back and lift the hips 1 cm.
  // Her arms are shorter too: the bottom of the stretch comes in 3 cm.
  ...adjust(['pullover'],({ base, keys }) => {
    base.torso = [-93,0,0]; base.neck = [-5,0,0]; base.hips = [0,.54,.02]
    for (const [,pose] of keys.slice(2,4)) { pose.arms.hand[2] += .03; pose.props.db.pos[2] += .03 }
  }),
  // Dumbbells sank into her thighs: hands 4 cm further out; her soles stood 5 mm into the box top.
  ...adjust(['reverse_lunge','split_squat'],hands(.01,0,0)),
  ...adjust(['step_up'],({ keys }) => { for (const pose of new Set(keys.map(key => key[1]))) for (const leg of [pose.legL,pose.legR]) if (leg?.foot[1] === .4) leg.foot[1] = .405 }),
  // Her shorter arms bent 40-50 degrees at the floor and shin: start the pull with her hips 3.5 cm higher so the arms hang straight.
  ...adjust(['power_clean'],({ keys }) => { for (const pose of new Set(keys.filter(([t]) => t < .15 || t > .88).map(key => key[1]))) pose.hips[1] += .035 }),
  ...adjust(['pull_through'],({ base, keys }) => { for (const pose of new Set([base,...keys.map(key => key[1])])) if (pose.props) { pose.props.knot.pos[1] -= .06; pose.props.knot.pos[2] += .21 } }),
  // The dumbbell sat 7 mm in the floor at the bottom: start the pull 1.2 cm higher.
  // Her shorter arm stayed 60 degrees bent at the floor and on the first pull (his is 35): hold her hips 4 cm (floor) and 3 cm (pull) higher.
  ...adjust(['dumbbell_snatch'],({ keys }) => { keys[0][1].hips[1] += .04; keys[1][1].hips[1] += .03; keys[0][1].armL.hand[1] += .012; for (const [,pose] of keys) if (pose.armL?.hand[1] > 2.01) pose.armL.hand[1] = 2.005 }),
  // Her thighs sank 2 mm into the seat, and at the open end her inner thighs took 5 mm of each pad: drop the seat 3 mm and move the open pads 6 mm inward.
  ...adjust(['hip_abduction'],({ props }) => { props[0].pos[1] -= .003 }),
  ...adjust(['adduction'],({ props, keys }) => {
    props[0].pos[1] -= .003
    const inward = (pad: Required<Placement>,k: number) => { pad.pos[0] -= Math.sign(pad.pos[0])*.006*k }
    for (const pad of props.filter(prop => prop.id)) inward(pad,1)
    keys.forEach(([t,pose]) => Object.values(pose.props).forEach(pad => inward(pad,t < .1 || t > .9 ? 1 : t < .3 || t > .5 && t < .9 ? .25 : 0)))
  }),
  // Her arms hang from lower shoulders at the bottom, so the weight sank 3-4 cm into the floor: hold her hips higher there.
  ...Object.entries({ deadlift:.03, sumo_deadlift:.04, kettlebell_deadlift:.03 }).flatMap(([id,lift]) => adjust([id],({ keys }) => {
    for (const pose of new Set(keys.filter(([t]) => t > .4 && t < .7).map(key => key[1]))) pose.hips[1] += lift
  })),
  ...adjust(['romanian'],hands(0,-.035,0)),
  // Her dumbbells sank 5 mm into her thighs at the top: hold them 4 cm further out.
  ...adjust(['dumbbell_rdl'],hands(.04,-.035,0)),
  ...adjust(['reverse_crunch','ball_leg_curl'],hands(0,0,.03)),
  // Seated on the floor her pelvis sank 2.6 cm: lift the hips; the ball sank 1.5 cm into her torso: move it 2 cm out.
  ...adjust(['russian_twist'],({ base, props }) => { base.hips[1] = .135; base.legs.foot[1] = .005; props[0].pos[2] = .41 }),
  // Lying on the floor her back and head stood 2-4 cm up and her pelvis sank 1 cm: lean her 3 degrees back and lift the hips 1 cm (as floor_press).
  ...adjust(['sit_up','crunch'],({ base, keys }) => {
    Object.assign(base,{ torso:[-93,0,0], hips:[0,.12,0], neck:[-5,0,0] })
    for (const [,pose] of keys) if (pose.torso?.[0] === -94) pose.torso = [-97,0,0] // crunch: keep her lower back down too
    for (const [,pose] of keys) if (pose.hips) pose.hips[1] += .02 // sit_up: her pelvis sank 1.6 cm when he sits up
  }),
  // Lying on the floor her pelvis and thighs sank 1-2 cm while her upper body floated: lift the hips 1.5 cm, tuck the neck and ease the lumbar curl.
  ...Object.entries({ heel_tap:[0,0], v_up:[0,0], leg_raise:[0,.03], flutter_kick:[0,.03], hollow_rock:[.005,0] }).flatMap(([id,[extra,reach]]) => adjust([id],clip => {
    const { base, keys } = clip
    hands(0,0,reach)(clip) // her shorter arms
    base.hips = [0,base.hips[1]+.015+extra,0]; base.neck = [-5,0,0]; base.torso = [-93,0,0]
    if (base.spine?.[0] === 16) base.spine = [4,0,0]
    for (const [,pose] of keys) if (pose.hips && pose.torso?.[0] !== -101) pose.hips = [0,pose.hips[1]+.015,0]
  })),
  // Her pelvis and thighs sank 3 cm into the decline pad: lift the hips.
  ...adjust(['decline_sit_up'],({ base }) => { base.hips[1] += .018 }),
  ...adjust(['bridge','single_bridge'],clip => {
    hands(0,0,.03)(clip); Object.assign(clip.base,{ torso:[-93,0,0], hips:[0,.12,.1], neck:[-5,0,0] })
    // At the top her upper back stood 4 cm off the floor and her head 2 cm: tip her further back, lower the hips, tuck the neck less.
    for (const pose of new Set(clip.keys.map(key => key[1]))) if (pose.torso?.[0] === -114) Object.assign(pose,{ torso:[-117,0,0], neck:[44,0,0] }, { hips:[0,.31,.057] })
  }),
  // Her feet sit 4 mm further out, so the soles need 4 mm more to touch.
  ...adjust(['frog_pump'],clip => { hands(0,0,.03)(clip); clip.base.legs.foot[0] = .004 }),
  ...adjust(['handstand_push_up'],({ base }) => { base.arms.hand[0] = .21 }),
  ...adjust(['pike_push_up'],hands(0,0,-.015)),
  // Her arms are shorter, so at his 16.8° plank her elbows stay 30° bent at the top: raise the top of the plank to 18.2°.
  // Same straight-leg plank (.821 from toe pivot to hip) as inclinePlank in chest.ts.
  ...adjust(['push_up'],({ base }) => {
    const a = 18.2*Math.PI/180
    Object.assign(base,{ hips:[0,.127+.821*Math.sin(a),-.856+.821*Math.cos(a)], torso:[90-18.2,0,0] })
  }),
  // Her chest also sank 2-3 cm into the floor at the bottom of the wide and clap push-ups: stop 3.5 degrees above the floor.
  ...adjust(['clap_push_up'],({ base, keys }) => {
    const a = 18.46*Math.PI/180
    for (const pose of [base,keys[4][1],keys[6][1]]) Object.assign(pose,{ hips:[0,.127+.821*Math.sin(a),-.856+.821*Math.cos(a)], torso:[90-18.46,0,0] })
    Object.assign(keys[2][1],{ hips:[0,.127+.821*Math.sin(.0611),-.856+.821*Math.cos(.0611)], torso:[86.5,0,0] })
  }),
  // Her shorter arms need a higher top plank to match his elbow bend.
  ...adjust(['wide_push_up'],({ base, keys }) => {
    const a = 16.4*Math.PI/180
    Object.assign(base,{ hips:[0,.127+.821*Math.sin(a),-.856+.821*Math.cos(a)], torso:[90-16.4,0,0] })
    Object.assign(keys[2][1],{ hips:[0,.127+.821*Math.sin(.0611),-.856+.821*Math.cos(.0611)], torso:[86.5,0,0] })
  }),
  ...adjust(['archer_push_up'],({ base, keys }) => {
    base.arms.hand[0] = .47
    for (const pose of [base,...keys.map(key => key[1])]) {
      const low = pose.hips ? Math.abs(pose.hips[0])/.097 : 0
      const angle = 15-11*low, a = angle*Math.PI/180, x = Math.sign(pose.hips?.[0] ?? 0)*.12*low
      const leg = Math.sqrt(.821**2-x**2)
      Object.assign(pose,{ hips:[x,.127+leg*Math.sin(a),-.856+leg*Math.cos(a)], torso:[90-angle,0,0] })
    }
  }),
  // Her shorter reach needs a higher plank to extend the elbows at the top.
  ...adjust(['incline_push_up'],({ keys }) => {
    const a = 38.75*Math.PI/180
    for (const pose of [keys[0][1],keys.at(-1)![1]]) Object.assign(pose,{ hips:[0,.127+.821*Math.sin(a),-.856+.821*Math.cos(a)], torso:[90-38.75,0,0] })
  }),
  // Her shorter reach needs a higher plank to extend the elbows at the top.
  ...adjust(['decline_push_up'],({ base }) => {
    const a = -.14*Math.PI/180
    Object.assign(base,{ hips:[0,.547+.821*Math.sin(a),-.856+.821*Math.cos(a)], torso:[90.14,0,0] })
  }),
  ...adjust(['suspension_push_up'],({ base }) => {
    const a = 37*Math.PI/180
    Object.assign(base,{ hips:[0,.127+.821*Math.sin(a),-.856+.821*Math.cos(a)], torso:[53,0,0] })
  }),
  // Her shorter reach needs a steeper straight body line about the planted knees.
  ...adjust(['knee_push_up'],({ base }) => {
    const a = 33.3*Math.PI/180
    Object.assign(base,{ hips:[0,.044+.422*Math.sin(a),-.39+.422*Math.cos(a)], torso:[90-33.3,0,0] })
    base.legs.dir = [0,-Math.sin(a),-Math.cos(a)]
  }),
  // Her waist is 1.5 cm lower, so the hand drops onto it, and her head rests on the arm with a slight lean toward the floor.
  ...adjust(['clamshell','side_leg_raise'],({ base }) => { base.armL.hand[1] -= .015; base.neck[1] = -5 }),
  // Her pelvis sank 2.4 cm into the seat top (his rests on it): lift her hips.
  // Her thighs sank 4 cm into the seat: lift her and the arm pad together.
  // Her pelvis and thighs sank 1.5-3 cm further into the bench/seat than his.
  ...adjust(['incline_curl'],({ base }) => { base.hips[1] += .03 }),
  ...adjust(['machine_curl'],({ props }) => { props[0].pos[1] -= .012 }),
  ...adjust(['concentration_curl'],({ base }) => { base.hips[1] += .02 }),
  ...adjust(['preacher_curl'],({ base, props }) => { base.hips[1] += .04; props[3].pos[1] += .026; props[3].pos[2] -= .018 }),
  // Seat pads sat in or above her pelvis: leg_press pad stays at its old height (his is 3 cm higher), extension/curl pads lower, lying pad lower.
  ...adjust(['seated_calf'],({ props }) => { props[0].pos[1] -= .025 }),
  ...adjust(['leg_press'],({ props }) => { props[0].pos[1] -= .029 }),
  ...adjust(['leg_press_calf'],({ props }) => { props[0].pos[1] -= .035 }),
  ...adjust(['leg_extension'],({ props }) => { props[0].pos[1] -= .039 }),
  ...adjust(['leg_curl'],({ props }) => { props[0].pos[1] -= .036 }),
  ...adjust(['lying_curl'],({ props }) => { props[0].pos[1] -= .018 }),
  // On the machine her thighs still sank 1.1 cm into the seat: drop it 1.2 cm.
  ...adjust(['cable_row','machine_row'],({ base, props }) => { base.hips[1] += .024; if (props.some(prop => prop.kind === 'tube')) props[0].pos[1] -= .012 }),
  // Her back hovered 2-3 cm over the pad: lower her and the bar with her.
  // Her back sank 2 cm into the reverse-hyper bench: lower the pad.
  ...adjust(['reverse_hyper'],({ props }) => { props[0].top -= .02 }),
  ...adjust(['hip_thrust'],({ base, keys }) => { base.hips[1] -= .02; for (const [,pose] of keys) if (pose.hips) pose.hips[1] -= .02 }),
  // Her pelvis sank into the backrest frame: slide the bench back.
  ...adjust(['seated_press'],({ base, props }) => { props[0].pos[2] -= .025; base.hips[1] += .02 }),
  // Her chest sank 1.9 cm into the pad.
  ...adjust(['seal_row'],({ props }) => { props[0].top -= .03 }),
  // Her fuller chest needs a little more lift to clear the floor.
  ...adjust(['superman'],({ base }) => { base.torso[0] = 81; base.arms.dir[2] = .44; base.legs.dir[2] = -.08 }),
  // Her thighs and pelvis sank 2-3 cm into the seat: lift her (reverse_pec_deck lowers the pad 2 cm more instead).
  ...adjust(['smith_shoulder','seated_lateral_raise'],({ base, props }) => { base.hips[1] += props.some(prop => prop.kind === 'smith') ? .02 : .027; if (props.some(prop => prop.kind === 'smith')) base.hips[2] += .02 }),
  // The cable crossed her groin: pull the low pulley 20 cm closer and lower, so it passes under her pelvis.
  ...adjust(['cable_front_raise'],({ props }) => { props[1].path[0][1] = .04; props[1].path[0][2] = -.3; props[0].pos[2] = -.3 }),
  // Her back and thighs also sank into the incline pad: lift her a little further.
  ...adjust(['y_raise'],({ base }) => { base.hips[1] += .015; base.hips[2] -= .017 }),
  ...adjust(['reverse_pec_deck'],({ props }) => { props[0].pos[1] -= .02; props[2].path[0][1] -= .02 }),
  ...adjust(['ball_slam'],({ keys }) => { keys[0][1].hips[1] = keys.at(-1)![1].hips[1] = .908 }),
  ...adjust(['pull_apart'],({ keys }) => { keys[1][1].arms.dir[2] = keys[2][1].arms.dir[2] = .26 }),
  // The plates stay on the floor, so only the upper positions change.
  // Her arms are shorter: plant the hands further out so the support elbows straighten like his.
  ...adjust(['bird_dog'],({ base }) => { base.hips[1] += .03; base.legs.dir[2] = .05; base.legs.ankle = 62 }),
  // Same for the shoulder tap: raise her hips along the arc about her toes (leg .971 m) so her support elbows straighten.
  ...adjust(['shoulder_tap'],({ base }) => {
    const y = base.hips[1]+.02, dz = Math.sqrt(.971**2-(y-.005)**2)-Math.sqrt(.971**2-(base.hips[1]-.005)**2)
    base.torso[0] -= Math.asin((y-.005)/.971)*180/Math.PI-Math.asin((base.hips[1]-.005)/.971)*180/Math.PI
    base.hips = [0,y,base.hips[2]+dz]
  }),
  ...adjust(['trap_bar_deadlift'],clip => {
    const floor = clip.keys[0][1].arms.hand[1]
    hands(0,-.035,0)(clip)
    for (const [,pose] of clip.keys) if (pose.arms?.hand[1] < floor) {
      pose.arms.hand[1] = floor
      pose.hips[1] += .05
    }
  }),
  // Her thighs and pelvis sank 3-5 cm into the seat pad: lower the pad 2.5 cm.
  // Her toes touched the footplates: move each plate 6 mm back along its normal.
  ...adjust(['rowing_machine'],({ keys, props }) => { for (const [,pose] of keys) pose.props.seat.pos[1] -= .025; for (const i of [8,10]) { props[i].pos[1] -= .0036; props[i].pos[2] += .0048 } }),
])
