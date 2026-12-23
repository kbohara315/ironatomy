import test from 'node:test'
import assert from 'node:assert/strict'
import { load, save } from '../src/library.ts'
import { addRest, endRest, finish, historyEntry, isComplete, latestSet, loggedItems, logSet, move, startWorkout, swap, tick, undoSet, workoutCue } from '../src/workout.ts'
import type { Workout, WorkoutItem } from '../src/types.ts'

const day = { label:'Full body A', exercises:[{ id:'a', sets:2, restSeconds:60 }, { id:'b', sets:1, restSeconds:30 }] as WorkoutItem[] } // only the fields these steps read

test('sets, rest, advance and finish', () => {
  let w = startWorkout(day, 0, 1000)
  w = logSet(w, 2000)
  assert.deepEqual([w.index, w.set, w.restEndsAt], [0, 1, 62000])
  assert.equal(logSet(w, 2500), w, 'no logging while resting')
  assert.equal(tick(w, 61999), w)
  w = tick(w, 500000) // the tab slept past the end
  assert.deepEqual([w.index, w.set, w.restEndsAt], [0, 1, null])
  assert.equal(tick(w, 500001), w)
  w = logSet(w, 500000)
  assert.deepEqual([w.index, w.set, w.restEndsAt], [0, 2, 560000], 'rest follows the last set of an exercise')
  w = endRest(w)
  assert.deepEqual([w.index, w.set], [1, 0])
  w = logSet(w, 600000)
  assert.deepEqual([w.index, w.set, w.restEndsAt, isComplete(w)], [1, 1, null, false], 'no rest after the final set, which can still be undone')
  assert.deepEqual(undoSet(w), { ...w, set:0, done:2, trail:[0, 0] })
  w = finish(w)
  assert.ok(isComplete(w))
  for (const same of [finish(w), undoSet(w), addRest(w, 30), swap(w, day.exercises[0])]) assert.equal(same, w)
  assert.equal(logSet(w, 1), w)
  assert.equal(endRest(w), w)
  assert.deepEqual(historyEntry(w, 601000), { day:0, label:'Full body A', at:601000, seconds:600, sets:3, items:[] })
})

test('coming back to an exercise keeps its logged sets', () => {
  const w = logSet(startWorkout(day, 0, 0), 0), back = move(move(w, 1), -1)
  assert.deepEqual([back.index, back.set, back.done], [0, 1, 1])
})

test('moving leaves the set behind and stays in range', () => {
  const w = logSet(startWorkout(day, 1, 0), 0)
  assert.equal(move(w, -1), w)
  const next = move(w, 1)
  assert.deepEqual([next.index, next.set, next.restEndsAt, next.done], [1, 0, null, 1])
  assert.equal(move(next, 1), next, 'only finish() ends the session')
})

test('a session survives storage with its set count', () => {
  const store = new Map(), storage = { getItem:(key: string) => store.get(key) ?? null, setItem:(key: string, value: string) => store.set(key, value) }
  const real = { label:'A', exercises:[{ id:'push_up', sets:2, reps:[8, 12] as [number, number], holdSeconds:null, perSide:false, restSeconds:60 }] }
  const workout = logSet(startWorkout(real, 0, Date.now()), Date.now())
  save({ ...load(storage), workout }, storage)
  assert.deepEqual(load(storage).workout, workout)
})

test('a revisited finished exercise never counts again, on any route', () => {
  const done = (w: ReturnType<typeof logSet>) => logSet(w, 0)
  const first = done(endRest(done(startWorkout(day, 0, 0)))) // both sets of the first exercise, resting
  for (const left of [move(first, 1), endRest(first)]) {
    const back = move(left, -1)
    assert.deepEqual([back.set, back.restEndsAt], [2, null])
    assert.equal(tick(back, 1e9), back, 'a reload does not advance it')
    const on = done(back)
    assert.deepEqual([on.index, on.done], [1, 2])
  }
  const redo = done(move(move(done(move(first, 1)), -1), -1)) // finished the last one, then went back
  assert.equal(redo.done, 3)
  assert.equal(done(redo).done, 3)
})

test('a later exercise reached again by automatic advance keeps its sets', () => {
  const two = { label:'A', exercises:[day.exercises[1], day.exercises[0]] }
  let w = logSet(move(startWorkout(two, 0, 0), 1), 0) // one set of the second
  w = endRest(logSet(move(w, -1), 0)) // finish the first, advance
  assert.deepEqual([w.index, w.set, w.done], [1, 1, 2])
})

test('sets logged without an entry are padded, so a log stays in line with its sets', () => {
  const w = logSet(endRest(logSet(startWorkout(day, 0, 0), 0)), 0, [60, 8])
  assert.deepEqual(w.exercises[0].log, [[null, 0], [60, 8]])
  assert.deepEqual(historyEntry(finish(w), 0).items, [{ id:'a', sets:[[null, 0], [60, 8]] }])
})

test('a longer rest survives storage, stays with its exercise and has a limit', () => {
  let raw: string | null = null
  const storage = { getItem:() => raw, setItem:(_: string, value: string) => { raw = value } }
  const item: WorkoutItem = { id:'push_up', sets:2, reps:[8, 12], holdSeconds:null, perSide:false, restSeconds:60 }, now = Date.now()
  const resting = logSet(startWorkout({ label:'A', exercises:[item, item] }, 0, now), now, [null, 10]), longer = addRest(addRest(resting, 30), 30)
  assert.deepEqual([longer.restEndsAt, longer.exercises.map(x => x.restSeconds)], [now + 120000, [120, 60]])
  save({ workout:longer }, storage)
  assert.deepEqual(load(storage).workout, longer)
  raw = raw!.replace('"trail":[0]', '"trail":[1]') // names a set nobody logged
  assert.equal(undoSet(load(storage).workout!).done, 0, 'a damaged trail does not block Undo')
  assert.equal(addRest(resting, 3541), resting)
  assert.equal(addRest(endRest(resting), 30).restEndsAt, null)
})

test('no order of steps loses, invents or misplaces a set', () => {
  let seed = 20261224
  const random = (n: number) => (seed = seed * 48271 % 2147483647) % n
  const item = (id: string, sets: number): WorkoutItem => ({ id, sets, reps:[8, 12], holdSeconds:null, perSide:false, restSeconds:60 })
  const start = () => startWorkout({ label:'A', exercises:[item('squat', 3), item('push_up', 1), item('plank', 2), item('bench_press', 4)] }, 0, Date.now())
  const freeze = (w: Workout) => { for (const x of w.exercises) { x.log?.forEach(Object.freeze); Object.freeze(x.log); Object.freeze(x) } Object.freeze(w.exercises); return Object.freeze(w) }
  const setsOf = (w: Workout) => w.exercises.map((x, i) => i === w.index ? w.set : x.logged ?? 0)
  const counted = (w: Workout) => ({ index:w.index, set:w.set, done:w.done, logs:loggedItems(w) })
  const seen = { log:0, undo:0, swap:0, finish:0, rest:0 }
  let w = freeze(start()), now = Date.now()
  for (let step = 1; step <= 5000; step++) {
    const before = w, entry: [number, number] = [step % 1000, step % 12 + 1], action = random(50)
    now += random(50) * 1000
    if (action < 18) {
      w = logSet(w, now, entry)
      if (w.done! > before.done!) {
        seen.log++
        assert.deepEqual([w.done, w.set, w.exercises[w.index].log?.at(-1)], [before.done! + 1, before.set + 1, entry])
        assert.deepEqual(counted(undoSet(w)), counted(before), `undo after step ${step}`)
        // Also once its rest has moved on to an exercise that already has sets of its own.
        const on = endRest(w)
        if (!isComplete(on)) assert.deepEqual(counted(undoSet(on)), counted(before), `undo after the rest of step ${step}`)
      } else assert.deepEqual(loggedItems(w), loggedItems(before))
    } else if (action < 23) {
      w = undoSet(w)
      if (w !== before) seen.undo++
      const latest = latestSet(before)
      assert.equal(w.done, before.done! - (latest ? 1 : 0), `undo at step ${step}`)
      if (latest) assert.deepEqual([w.index, w.set], [latest.index, latest.set - 1], `undo at step ${step}`)
    } else if (action < 29) w = endRest(w)
    else if (action < 34) {
      w = tick(w, now)
      assert.ok(w.restEndsAt === null || w.restEndsAt > now)
    } else if (action < 41) w = move(w, random(2) ? 1 : -1)
    else if (action < 45) {
      w = addRest(w, 30)
      if (w !== before) { seen.rest++; assert.equal(w.restEndsAt, before.restEndsAt! + 30000) }
    } else if (action < 49) {
      w = swap(w, item('dip', random(4) + 1))
      if (w !== before) seen.swap++
      assert.equal(w === before, before.set > 0)
    } else {
      w = finish(w); seen.finish++
      assert.ok(isComplete(w))
      assert.deepEqual(historyEntry(w, now).items, loggedItems(before))
      assert.equal(historyEntry(w, now).sets, before.done)
      let all = before
      for (let i = before.done!; i > 0 && !isComplete(before); i--) all = undoSet(all)
      if (!isComplete(before)) assert.deepEqual([all.done, setsOf(all), loggedItems(all)], [0, [0, 0, 0, 0], []], 'Undo can take back a whole session')
    }
    freeze(w)
    const sets = setsOf(w), at = `step ${step}, action ${action}`
    assert.equal(w.done, sets.reduce((sum, n) => sum + n, 0), at)
    assert.ok(sets.every((n, i) => n >= 0 && n <= w.exercises[i].sets), at)
    assert.deepEqual(w.exercises.map(x => x.log?.length ?? 0), sets, at)
    assert.ok(w.restEndsAt === null || !isComplete(w) && w.set > 0, at)
    const stored = load({ getItem:() => JSON.stringify({ version:1, workout:w }) }).workout
    assert.deepEqual(stored && { ...stored, restEndsAt:null }, { ...w, restEndsAt:null }, at)
    if (isComplete(w)) {
      for (const same of [logSet(w, now, entry), undoSet(w), endRest(w), tick(w, now), addRest(w, 30), swap(w, item('dip', 1)), finish(w)]) assert.equal(same, w, at)
      w = freeze(start())
    }
  }
  assert.ok(Object.values(seen).every(n => n > 50), JSON.stringify(seen))
})

test('feedback follows accepted workout transitions', () => {
  const start = startWorkout(day, 0, 1000), first = logSet(start, 2000), second = logSet(endRest(first), 70000)
  const last = logSet(endRest(second), 140000), complete = finish(last)
  assert.equal(workoutCue(start, start, 1000, false), null)
  assert.equal(workoutCue(start, first, 2000, true), 'tick')
  assert.equal(workoutCue(endRest(first), second, 70000, true), 'double')
  assert.equal(workoutCue(first, undoSet(first), 3000, true), 'tick')
  assert.equal(workoutCue(first, tick(first, 62000), 62000, true), 'rest')
  assert.equal(workoutCue(first, tick(first, 67000), 67000, true), 'rest')
  assert.equal(workoutCue(first, tick(first, 67001), 67001, true), null)
  assert.equal(workoutCue(first, addRest(first, 15), 62000, true), null)
  assert.equal(workoutCue(start, move(start, 1), 1000, true), null)
  assert.equal(workoutCue(last, complete, 140000, true), 'finish')
  assert.equal(workoutCue(last, complete, 140000, false), null)
  assert.equal(workoutCue(first, finish(first), 3000, true), 'tick')
  assert.equal(workoutCue(start, null, 1000, true), null)
  assert.equal(workoutCue(start, startWorkout(day, 0, 2000), 2000, true), null)
})
