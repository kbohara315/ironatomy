import type { Bone } from 'three'

// Shared shapes. src/clips/README.md explains the clip fields.
export type Vec3 = [number, number, number]
export type Body = 'male' | 'female'
export type Layer = 'muscular' | 'skeletal'
export type Side = 'l' | 'r'
export type Rig = Record<string, Bone>

export type Space = 'world' | 'chest' | 'hips' | 'head' | 'thighL' | 'thighR' | 'shinL' | 'shinR' | 'footL' | 'footR' | 'upperArmL' | 'upperArmR'
export type Grip = 'hands' | 'handL' | 'handR'
export type Ease = 'smooth' | 'linear' | 'in' | 'out'
export interface Arm {
  in?: Space
  hand?: Vec3; elbow?: Vec3; dir?: Vec3; thumb?: Vec3; fingers?: Vec3; palm?: Vec3
  bend?: number; twist?: number; wrist?: number; grip?: number; shrug?: number; protract?: number
}
export interface Leg {
  in?: Space
  foot?: Vec3; knee?: Vec3; dir?: Vec3
  bend?: number; ankle?: number; heel?: number; toeOut?: number; pitch?: number; tilt?: number
}
export interface Placement { pos?: Vec3; rot?: Vec3 }
export interface Pose {
  hips?: Vec3; torso?: Vec3; spine?: Vec3; neck?: Vec3
  arms?: Arm; armL?: Arm; armR?: Arm
  legs?: Leg; legL?: Leg; legR?: Leg
  props?: Record<string, Placement>
}

export type Material = 'steel' | 'iron' | 'frame' | 'pad' | 'wood' | 'rope' | 'band' | 'cable'
export type LinePoint = Vec3 | Grip | { in: Space; pos: Vec3; id?: undefined } | { id: string; pos: Vec3; in?: undefined }
interface Placed extends Placement { id?: string; at?: Grip; in?: Space; material?: Material }
type Sized = Placed & { size: Vec3 }
// The options each kind of equipment takes; src/props.ts holds the defaults.
export interface PropKinds {
  bar: Placed & { length?: number; r?: number }
  barbell: Placed & { length?: number; plate?: number }
  ezbar: Placed & { length?: number; plate?: number }
  plate: Placed & { r?: number; width?: number }
  dumbbell: Placed & { r?: number }
  kettlebell: Placed & { r?: number }
  ball: Placed & { r?: number }
  wheel: Placed
  box: Sized
  pad: Sized
  roller: Placed & { length?: number; r?: number }
  tube: Placed & { path: Vec3[]; r?: number }
  bench: Placed & { top?: number; length?: number; seat?: number; incline?: number; width?: number }
  rack: Placed & { width?: number; height?: number; hook?: number }
  smith: Placed & { width?: number; height?: number }
  tower: Placed & { height?: number; pulley?: number }
  pullup: Placed & { height?: number; width?: number }
  dipbars: Placed & { height?: number; width?: number; length?: number }
  line: Placed & { path: LinePoint[]; r?: number }
}
export type Prop = { [K in keyof PropKinds]: { kind: K } & PropKinds[K] }[keyof PropKinds]

export type Key = [time: number, pose: Pose, ease?: Ease]
export interface Clip { duration: number; view: number; props?: Prop[]; base?: Pose; keys: Key[] }
export type Clips = Record<string, Clip>

export interface Exercise {
  name: string; area: string; upperBody: boolean; equipment: string[]
  primary: string[]; secondary: string[]; steps: string[]
  group?: string; nicknames?: string
}
export type Exercises = Record<string, Exercise>

// Camera framing per body and exercise, worked out by tools/fits.ts during the build.
export interface Frame { target: Vec3; position: Vec3; width: number; height: number }
export type CameraView = 'front' | 'side' | 'back' | 'demo'
export type Fits = Record<Body, Record<string, { legsStill: boolean } & Record<CameraView, Frame>>>

export type Level = 'beginner' | 'intermediate' | 'advanced'
export type Goal = 'muscle' | 'fatloss' | 'strength' | 'endurance' | 'active'
export interface Profile {
  body: Body; level: Level; goal: Goal; focus: string[]; gear: string; days: number; minutes: number
  age: number | null; heightCm: number | null; weightKg: number | null; injuries: string | null
}
export type Phase = 'compound' | 'secondary' | 'isolation' | 'core' | 'conditioning'
// One set as performed. `amount` is reps, or seconds for a hold; 0 means it was not recorded. Weights are stored in kg.
export type SetLog = [kg: number | null, amount: number]
export interface WorkoutItem {
  id: string; sets: number; reps: [number, number] | null; holdSeconds: number | null; perSide: boolean; restSeconds: number
  logged?: number
  log?: SetLog[] // one per completed set, in order
}
export interface PlanItem extends WorkoutItem { phase: Phase }
export interface PlanDay { label: string; warmupSeconds: number; exercises: PlanItem[]; cooldownSeconds: number; totalSeconds: number }
export interface Plan { days: PlanDay[]; warnings: string[] }
export interface Workout {
  day: number; label: string; exercises: WorkoutItem[]; index: number; set: number; done?: number
  restEndsAt: number | null; startedAt: number
  trail?: number[] // the exercise of each set in the order logged, so that Undo always takes back the latest
}
export interface LoggedItem { id: string; sets: SetLog[] }
export interface HistoryEntry { day: number; label: string; at: number; seconds: number; sets: number; items?: LoggedItem[] } // entries from before weights were logged have no items
export interface Settings { unit: 'kg' | 'lb'; theme: 'auto' | 'light' | 'dark'; sound: boolean; vibration: boolean; lockScreen: boolean }
// What the body shows besides an exercise. `heat` maps a muscle to how much of its weekly target is done, 0 to 1.
export interface Highlight { primary: string[]; secondary: string[]; upperBody?: boolean; heat?: Record<string, number> }
export interface Draft { step: string; answers: Partial<Profile> }
export interface SavedState {
  version: number; body: Body; area: string | null; gear: string; recent: string[]
  profile: Profile | null; draft: Draft | null; workout: Workout | null; history: HistoryEntry[]
  settings: Settings
  setup: 'first' | 'resume' | null; readOnly: boolean
}
