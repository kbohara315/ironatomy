import test from 'node:test'
import assert from 'node:assert/strict'
import { load, save } from '../src/library.ts'
import { endRest, historyEntry, isComplete, logSet, move, startWorkout, tick } from '../src/workout.ts'
import type { WorkoutItem } from '../src/types.ts'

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
  assert.ok(isComplete(w))
  assert.equal(w.restEndsAt, null, 'no rest after the final set')
  assert.equal(logSet(w, 1), w)
  assert.equal(endRest(w), w)
  assert.deepEqual(historyEntry(w, 601000), { day:0, label:'Full body A', at:601000, seconds:600, sets:3 })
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
  assert.ok(isComplete(move(next, 1)))
  assert.equal(move(move(next, 1), 1).index, 2)
})

test('a session survives storage with its set count', () => {
  const store = new Map(), storage = { getItem:(key: string) => store.get(key) ?? null, setItem:(key: string, value: string) => store.set(key, value) }
  const real = { label:'A', exercises:[{ id:'push_up', sets:2, reps:[8, 12] as [number, number], holdSeconds:null, perSide:false, restSeconds:60 }] }
  const workout = logSet(startWorkout(real, 0, Date.now()), Date.now())
  save({ ...load(storage), workout }, storage)
  assert.deepEqual(load(storage).workout, workout)
})
