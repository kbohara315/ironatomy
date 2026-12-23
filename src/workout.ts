// Guided workout state, saved as is. `set` counts completed sets of the current exercise and `done` those of the session.
// index === exercises.length means complete. Every change returns a new object; no change returns the same one.
import type { HistoryEntry, Workout, WorkoutItem } from './types.ts'

export const isComplete = (w: Workout) => w.index >= w.exercises.length

export const startWorkout = (day: { label: string; exercises: WorkoutItem[] }, dayIndex: number, now: number): Workout =>
  ({ day:dayIndex, label:day.label, exercises:day.exercises, index:0, set:0, done:0, restEndsAt:null, startedAt:now })

export function endRest(w: Workout): Workout {
  if (isComplete(w)) return w
  if (w.set >= w.exercises[w.index].sets) return move(w, 1)
  return w.restEndsAt === null ? w : { ...w, restEndsAt:null }
}

// A wall-clock end time stays right after the tab sleeps or reloads.
// Only a running rest advances: a finished exercise that is revisited after a reload has none.
export const tick = (w: Workout, now: number) => w.restEndsAt === null || now < w.restEndsAt ? w : endRest(w)

export function logSet(w: Workout, now: number): Workout {
  if (isComplete(w) || w.restEndsAt !== null) return w
  const item = w.exercises[w.index]
  if (w.set >= item.sets) return move(w, 1) // revisited after finishing it: nothing left to count
  const set = w.set + 1, next = { ...w, set, done:w.done! + 1 }
  if (set >= item.sets && w.index === w.exercises.length - 1) return move(next, 1)
  return { ...next, restEndsAt:now + item.restSeconds * 1000 }
}

export function move(w: Workout, direction: number): Workout {
  const index = Math.max(0, Math.min(w.exercises.length, w.index + direction))
  if (index === w.index) return w
  // Keep this exercise's sets, so that coming back after an accidental Next or swipe does not start it again.
  const exercises = w.exercises.map((item, i) => i === w.index ? { ...item, logged:w.set } : item), target = exercises[index]
  return { ...w, exercises, index, set:target?.logged ?? 0, restEndsAt:null }
}

export const historyEntry = (w: Workout, now: number): HistoryEntry =>
  ({ day:w.day, label:w.label, at:now, seconds:Math.max(0, Math.round((now - w.startedAt) / 1000)), sets:w.done! })
