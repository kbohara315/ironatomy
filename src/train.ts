// The Train tab: today's session, the running workout and its summary.
import type { Plan, SavedState, SetLog, WorkoutItem } from './types.ts'

export interface TrainActions {
  setup(): void // build or resume the profile
  openPlan(): void
  start(day: number): void
  map(kind: 'today' | 'week'): void // what the idle body shows
  log(entry: SetLog): void
  skipRest(): void
  addRest(seconds: number): void
  undo(): void
  alternatives(): WorkoutItem[]
  swap(item: WorkoutItem): void
  finish(): void // ends the session and keeps its sets; the summary follows
  discard(): void // leaves a session without logged sets
  close(): void // leaves the summary
}
export interface TrainView {
  saved: SavedState
  plan: Plan | null // null without a profile
  day: number // the plan day that is due
  map: 'today' | 'week'
  ready: boolean // the body has loaded
}
// render() may run at any time, for example when another tab saves, and must keep focus and half-typed values.
// countdown() runs about four times a second during a rest and must only touch the timer.
export declare function createTrain(root: HTMLElement, actions: TrainActions): { render(view: TrainView): void; countdown(secondsLeft: number, total: number): void }
