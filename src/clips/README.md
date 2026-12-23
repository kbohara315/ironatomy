# Exercise clips

Each file exports `{ exerciseId: clip }`, ending in `satisfies Clips` so `npx tsc` checks every field against the types in `src/types.ts` (`Clip`, `Key`, `Pose`, `Arm`, `Leg`, `Prop`). Give a constant or helper shared between clips its type too (`const stand = {...} satisfies Leg`, `(bend: number): Key[] => ...`). `src/solver.ts` turns a clip into joint rotations and `src/props.ts` draws the equipment. Units are metres and degrees. World axes: **+y up, +z the way the standing figure faces, +x the figure's LEFT**. The floor is y = 0.

```ts
goblet: {
  duration: 3.2,              // seconds for one full loop
  view: 60,                   // opening camera azimuth: 0 front, 90 = figure's left side, -90 right side, 180 back
  props: [...],               // equipment
  base: { ...pose },          // values shared by every keyframe
  keys: [                     // [time 0..1, pose overrides, ease of the segment that ENDS here]
    [0, {}], [.45, { hips: [0,.5,-.1] }], [.55, { hips: [0,.5,-.1] }], [1, {}],
  ],
}
```

Keyframes start at 0 and end at 1, and the last pose must equal the first. A key is `base` plus its own overrides. It does not inherit from the previous key. Ease: `smooth` (default, stops at both ends), `linear`, `in` (starts slow, ends fast), `out` (starts fast, ends slow). To pass through a middle key without stopping, use `in` then `out`.

## Pose

| field | meaning |
|---|---|
| `hips: [x,y,z]` | World position of the midpoint between the hip joints. Standing: `[0,.884,.079]`. |
| `torso: [pitch,yaw,roll]` | Pelvis orientation. Pitch +90 = prone with the head toward +z, -90 = supine with the head toward -z and feet toward +z. Yaw + turns to the figure's left. Roll + leans to its left. |
| `spine: [flex,side,twist]` | Total spinal bend above the pelvis: flex + rounds forward, side + leans left, twist + turns the chest left. Limits about ±60, 40, 45. |
| `neck: [flex,side,twist]` | Same, for neck and head. Limits about ±55. |
| `arms`, `legs` | Both limbs, written for the LEFT one and mirrored across the body. |
| `armL` `armR` `legL` `legR` | One limb, in true coordinates (the right side has negative x). Merged over `arms` / `legs`. |
| `props: { id: { pos, rot } }` | Moves the equipment that has this `id`. |

### A limb either reaches (IK) or uses joint angles (FK)

Use the same method in every key of a clip for a given limb.

**Arm, reaching:** `{ hand:[x,y,z], elbow:[x,y,z], in, <hand orientation>, grip }`
`hand` is the centre of the closed fist, where a bar passes through (or the palm's contact point when `grip` is 0). `elbow` is the direction the elbow points.

**Arm, joint angles:** `{ dir:[x,y,z], bend, elbow:[x,y,z], in, <hand orientation>, grip }`
`dir` is the direction from shoulder to elbow, `bend` is elbow flexion, and the forearm folds AWAY from `elbow`. For a curl: `dir:[.1,-1,0], elbow:[0,0,-1], bend:130`. Use this method whenever the hand should travel in an arc (raises, curls, flies, extensions, kickbacks). Reaching moves the hand in a straight line between keys, which suits presses, rows and anything gripping a fixed object.

**Hand orientation, one of:**
- `twist`: forearm rotation. 0 = palm up/forward (supinated), 90 = neutral (hammer), 170 = palm down/back (pronated). Optional `wrist` bends the wrist, + toward the palm.
- `thumb:[x,y,z]`: direction the thumb side of the fist points along the bar. Overhand grip on a bar in front of the body: left thumb points to the midline `[-1,0,0]`. Underhand: `[1,0,0]`. The wrist stays as straight as it can.
- `fingers:[x,y,z], palm:[x,y,z]`: flat hand. Fingers' direction and the direction the palm faces. For a hand resting on the floor, use `plantedHand(x,z,elbow)` from `./plantedHand.ts`. The optional fourth argument sets the finger direction `[dx,dz]` and the fifth sets the surface height. It accounts for the slight curl of the open fingers.

Other arm fields: `grip` 0 open to 1 fist (default 1), `shrug` degrees of shoulder lift, `protract` degrees of shoulder blade moving forward (negative = squeezed back).

**Leg, reaching:** `{ foot:[x,y,z], knee:[x,y,z], heel, toeOut, pitch, tilt, in }`
`foot` is the point on the sole directly below the ankle. `knee` is the direction the knee points. `heel` + raises the heel with the ball of the foot planted (25 = walking push-off, 60 = on the toes in a plank); `heel` - lifts the toes around the heel. `pitch` + tips the whole sole toe-down, `pitch:-90` presses against a wall in front. The foot naturally points slightly outward; `toeOut` adds to that.

**Leg, joint angles:** `{ dir:[x,y,z], bend, knee:[x,y,z], ankle, in }`
`dir` is hip to knee, `bend` is knee flexion, `ankle` + points the toes. Default space is `hips`.

### Spaces

`in` sets the frame for that limb's vectors: `world` (default when reaching), `chest` (default for arm angles), `hips` (default for leg angles), `head`, or a limb segment `thighL` `thighR` `shinL` `shinR` `footL` `footR` `upperArmL` `upperArmR`. Positions inside a space use **standing-pose coordinates** and then travel with that body part. `{ in:'chest', hand:[.2,1.36,.16] }` keeps the fist in front of the shoulder however the torso moves. You may change `in` between keys; the hand blends from one to the other.

### Body landmarks, standing (left side)

Shoulder `[.161,1.389,.075]`, elbow `[.21,1.123,.065]`, wrist `[.248,.884,.117]`, hip `[.087,.886,.079]`, knee `[.074,.464,.078]`, ankle `[.07,.064,.074]`, ball of foot `[.124,.014,.175]`. Upper arm .271, forearm .248, wrist to fist centre .08, thigh .422, shin .399. Base of neck y 1.44, crown y 1.71, upper traps `[0,1.43,.0]`, sternum front `[0,1.29,.19]`, navel front `[0,1.06,.2]`, buttocks back z -.06, upper back z -.03. Shoulder to fist reaches about .59. Knee radius .05. Lying on a surface: hips centre is about .11 above it supine; kneeling: knee joint .05 above the floor.

Directions (`dir`, `elbow`, `thumb`...) sweep along the shortest arc between keys. If a limb must go from pointing down to pointing up, add a middle key so it takes the intended side. `elbow`/`knee` must never be parallel to the limb itself; give it a sensible perpendicular at every key, or the limb will spin.

## Equipment

`{ kind, id?, at? | in?, pos, rot, ...options }`. Without `at` or `in`, `pos` and `rot` (degrees, x/y/z) are in the world. `at` is `'hands'` (midpoint of both fists, x along the line between them), `'handL'` or `'handR'` (x along the handle, -y toward the knuckles); `pos` is then an extra offset. `in: 'chest'` etc. fixes equipment to a body part in standing coordinates.

| kind | options |
|---|---|
| `bar` | `length, r` plain bar along x |
| `barbell` | `length` 1.75, `plate` radius .19 |
| `ezbar` | `length` 1.05, `plate` .12 |
| `plate` | `r` .17, `width` .045 weight disc, its axis along x |
| `dumbbell` | `r` .055, normally `at:'handL'` and `at:'handR'` |
| `kettlebell` | `r` .1; handle at origin, bell below |
| `ball` | `r` .14 |
| `wheel` | ab wheel, axle along x |
| `bench` | `top` .42, `length` .85 (back pad, toward -z), `seat` .34 (toward +z), `incline` degrees, `width`; origin on the floor below the hinge |
| `rack` | `width, height, hook`; hooks face +z |
| `smith` | `width, height` vertical rails |
| `tower` | cable column, `height` 2, `pulley` height; pulley at the origin's x/z, weight stack behind it toward -z. Turn it with `rot:[0,180,0]`. |
| `pullup` | `height` 2.1, `width`; bar along x |
| `dipbars` | `height, width, length` along z |
| `box` | `size:[w,h,d]`, `material` steel, iron, frame, wood; centred |
| `pad` | `size:[w,h,d]` upholstered, centred |
| `roller` | `length, r` padded roller along x |
| `tube` | `path:[[x,y,z],...]`, `r` rigid frame tube |
| `line` | `path` of points, `r`, `material` cable, band, rope; a point is `[x,y,z]`, `'handL'`, `'handR'`, `'hands'`, `{in:'shinL',pos:[..]}` or `{id:'sled',pos:[local]}` |

Compose machines from pads, rollers, tubes and boxes, and give moving parts an `id`. A pivoting lever is a prop whose `pos` is the pivot, with its arm drawn by a `line` from a fixed point to the moving pad.
