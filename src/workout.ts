// Guided workout state, saved as is. `set` counts completed sets of the current exercise and `done` those of the session.
// index === exercises.length means complete. Every change returns a new object; no change returns the same one.
import type { Cue } from './feedback.ts'
import type { HistoryEntry, SetLog, Workout, WorkoutItem } from './types.ts'

export const isComplete = (w: Workout) => w.index >= w.exercises.length

export const startWorkout = (day: { label: string; exercises: WorkoutItem[] }, dayIndex: number, now: number): Workout =>
  ({ day:dayIndex, label:day.label, exercises:day.exercises, index:0, set:0, done:0, restEndsAt:null, startedAt:now })

export function endRest(w: Workout): Workout {
  if (isComplete(w)) return w
  const next = w.set >= w.exercises[w.index].sets ? move(w, 1) : w
  return next.restEndsAt === null ? next : { ...next, restEndsAt:null }
}

// A wall-clock end time stays right after the tab sleeps or reloads.
// Only a running rest advances: a finished exercise that is revisited after a reload has none.
export const tick = (w: Workout, now: number) => w.restEndsAt === null || now < w.restEndsAt ? w : endRest(w)

export function logSet(w: Workout, now: number, entry?: SetLog): Workout {
  if (isComplete(w) || w.restEndsAt !== null) return w
  const item = w.exercises[w.index]
  if (w.set >= item.sets) return move(w, 1) // revisited after finishing it: nothing left to count
  const set = w.set + 1
  // Sets logged before weights were recorded are padded, so log[i] is always set i.
  const log = entry && [...Array.from({ length:w.set }, (_, i): SetLog => item.log?.[i] ?? [null, 0]), entry]
  const next = { ...w, set, done:w.done! + 1, trail:[...w.trail ?? [], w.index], ...(log && { exercises:w.exercises.map((x, i) => i === w.index ? { ...x, log } : x) }) }
  // The session's last set waits for finish(), so that it can still be undone.
  return set >= item.sets && w.index === w.exercises.length - 1 ? next : { ...next, restEndsAt:now + item.restSeconds * 1000 }
}

// The set that Undo takes back. Its exercise may not be the current one: a rest moves on by itself.
// Sessions saved before the trail was kept have none, so the nearest set is the best guess.
export function latestSet(w: Workout) {
  const index = w.trail?.at(-1) ?? (w.set ? w.index : w.index - 1), item = w.exercises[index]
  const set = index === w.index ? w.set : item?.logged ?? 0
  return item && set && !isComplete(w) ? { index, item, set, entry:item.log?.[set - 1] } : null // a finished workout is already in the history
}
export function undoSet(w: Workout): Workout {
  const latest = latestSet(w)
  if (!latest) return w
  const back = move(w, latest.index - w.index), set = latest.set - 1
  return { ...back, set, done:w.done! - 1, restEndsAt:null, trail:w.trail?.slice(0, -1) ?? [], exercises:back.exercises.map((x, i) => i === back.index && x.log ? { ...x, log:x.log.slice(0, set) } : x) }
}

// The longer rest stays with this exercise.
export function addRest(w: Workout, seconds: number): Workout {
  if (w.restEndsAt === null || w.exercises[w.index].restSeconds + seconds > 3600) return w
  return { ...w, restEndsAt:w.restEndsAt + seconds * 1000, exercises:w.exercises.map((x, i) => i === w.index ? { ...x, restSeconds:x.restSeconds + seconds } : x) }
}

// Only before the first set: logged sets belong to the exercise they were done with.
export const swap = (w: Workout, item: WorkoutItem): Workout =>
  isComplete(w) || w.set ? w : { ...w, exercises:w.exercises.map((x, i) => i === w.index ? item : x) }

export function finish(w: Workout): Workout {
  if (isComplete(w)) return w
  return { ...w, exercises:w.exercises.map((x, i) => i === w.index ? { ...x, logged:w.set } : x), index:w.exercises.length, set:0, restEndsAt:null }
}

// Never past the last exercise: only finish() ends the session.
export function move(w: Workout, direction: number): Workout {
  if (isComplete(w)) return w
  const index = Math.max(0, Math.min(w.exercises.length - 1, w.index + direction))
  if (index === w.index) return w
  // Keep this exercise's sets, so that coming back after an accidental Next or swipe does not start it again.
  const exercises = w.exercises.map((item, i) => i === w.index ? { ...item, logged:w.set } : item), target = exercises[index]
  return { ...w, exercises, index, set:target.logged ?? 0, restEndsAt:null }
}

export const loggedItems = (w: Pick<Workout, 'exercises'>) => w.exercises.flatMap(({ id, log }) => log?.length ? [{ id, sets:log }] : [])
export const historyEntry = (w: Workout, now: number): HistoryEntry =>
  ({ day:w.day, label:w.label, at:now, seconds:Math.max(0, Math.round((now - w.startedAt) / 1000)), sets:w.done!, items:loggedItems(w) })

// Feedback describes the accepted transition, never the tap that requested it.
export function workoutCue(before: Workout | null, after: Workout | null, now: number, saved: boolean): Cue | null {
  if (!before || !after || before === after || before.startedAt !== after.startedAt) return null
  if (!isComplete(before) && isComplete(after)) {
    if (!saved) return null
    return after.exercises.every(item => (item.logged ?? 0) >= item.sets) ? 'finish' : 'tick'
  }
  if ((after.done ?? 0) > (before.done ?? 0))
    return after.set >= before.exercises[before.index].sets ? 'double' : 'tick'
  if ((after.done ?? 0) < (before.done ?? 0)) return 'tick'
  if (before.restEndsAt !== null && after.restEndsAt === null && now >= before.restEndsAt && now - before.restEndsAt <= 5000) return 'rest'
  return null
}
