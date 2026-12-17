import { clips } from './index.js'

// Her narrower shoulders and shorter reach need a slightly different position in a few exercises.
const adjust = (ids, change) => ids.map(id => {
  const clip = structuredClone(clips[id])
  change(clip)
  return [clips[id],clip]
})
// Move every hand target by [x,y,z] metres. Poses can share one target, so move each only once.
const hands = (...offset) => ({ base, keys }) => {
  const targets = [base,...keys.map(key => key[1])].flatMap(pose => ['arms','armL','armR'].map(limb => pose[limb]?.hand))
  for (const hand of new Set(targets)) if (hand) offset.forEach((d,i) => { hand[i] += d })
}

export const female = new Map([
  ...adjust(['bench_press','incline_press'],hands(0,.02,0)),
  ...adjust(['close_press'],hands(0,.03,0)),
  ...adjust(['chest_press','band_press'],hands(0,0,.03)),
  ...adjust(['romanian','dumbbell_rdl'],hands(0,-.035,0)),
  ...adjust(['reverse_crunch','leg_raise','flutter_kick','bridge','single_bridge','frog_pump','ball_leg_curl'],hands(0,0,.03)),
  ...adjust(['handstand_push_up'],({ base }) => { base.arms.hand[0] = .21 }),
  ...adjust(['pike_push_up'],hands(0,0,-.015)),
  ...adjust(['superman'],({ base }) => { base.hips[1] += .02 }),
  ...adjust(['ball_slam'],({ keys }) => { keys[0][1].hips[1] = keys.at(-1)[1].hips[1] = .908 }),
  ...adjust(['pull_apart'],({ keys }) => { keys[1][1].arms.dir[2] = keys[2][1].arms.dir[2] = .26 }),
  // The plates stay on the floor, so only the upper positions change.
  ...adjust(['trap_bar_deadlift'],clip => {
    const floor = clip.keys[0][1].arms.hand[1]
    hands(0,-.035,0)(clip)
    for (const [,pose] of clip.keys) if (pose.arms?.hand[1] < floor) {
      pose.arms.hand[1] = floor
      pose.hips[1] += .02
    }
  }),
])
