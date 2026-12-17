import test from 'node:test'
import assert from 'node:assert/strict'
import { exercises, searchScore } from '../src/exercises.js'
import { idFromHash, load, remember, save, sections } from '../src/library.js'

const store = value => Object.defineProperty(globalThis, 'localStorage', { configurable: true, value })
const find = query => Object.keys(exercises).filter(id => searchScore(exercises[id], query) > 0)
  .sort((a, b) => searchScore(exercises[b], query) - searchScore(exercises[a], query))

test('search ignores word order and forgives small typos', () => {
  assert.ok(find('press bench').includes('bench_press'))
  for (const typo of ['bnech press', 'benhc', 'bech', 'dumbell curl', 'squats', 'romanain']) assert.ok(find(typo).length, typo)
  assert.equal(find('dumbell curl')[0], 'dumbbell_curl')
  assert.deepEqual(find('xqzv'), [])
  assert.ok(!searchScore(exercises.squat, 'bench'))
})

test('a muscle lists its exercises, primary first, and equipment narrows them', () => {
  const [primary, supporting] = sections({ muscle: 'triceps' }, '')
  assert.deepEqual([primary[0], supporting[0]], ['Primary', 'Supporting'])
  assert.ok(primary[1].every(id => exercises[id].primary.includes('triceps')))
  assert.ok(supporting[1].every(id => exercises[id].secondary.includes('triceps')))
  assert.ok(sections({ muscle: 'triceps' }, 'Bench').flatMap(([, ids]) => ids).every(id => exercises[id].equipment.includes('Bench')))
  assert.deepEqual(sections({ muscle: 'biceps_femoris' }, ''), []) // a muscle no exercise trains
})

test('recents keep the last 8, newest first, without repeats', () => {
  let recent = []
  for (const id of Object.keys(exercises).slice(0, 10)) recent = remember(recent, id)
  recent = remember(recent, Object.keys(exercises)[5])
  assert.equal(recent.length, 8)
  assert.equal(recent[0], Object.keys(exercises)[5])
  assert.equal(new Set(recent).size, 8)
  assert.deepEqual(sections({ area: 'Recent', recent }, '')[0][1], recent)
})

test('storage that is missing, blocked, old or invalid still gives a usable state', () => {
  const empty = { body: 'male', area: null, gear: '', recent: [] }
  store(undefined)
  assert.deepEqual(load(), empty)
  save({ area: 'Legs' }) // must not throw
  store({ getItem() { throw new Error('blocked') }, setItem() { throw new Error('full') } })
  assert.deepEqual(load(), empty)
  save({ area: 'Legs' })
  for (const bad of ['{nope', 'null', '5', '"x"', '[]', '{"area":{},"gear":3,"recent":"x"}'])
    assert.deepEqual(load(store({ getItem: () => bad })), empty, bad)
  const mixed = { area: 'Nope', gear: 'Jetpack', recent: ['x', null, '__proto__', 'squat', 'squat', 7, ...Object.keys(exercises).slice(0, 9)] }
  const state = load(store({ getItem: () => JSON.stringify(mixed) }))
  assert.equal(state.area, null)
  assert.equal(state.gear, '')
  assert.equal(state.recent.length, 8)
  assert.equal(state.recent[0], 'squat')
  assert.deepEqual(load(store({ getItem: () => '{"area":"Legs","gear":"Barbell","recent":["squat"]}' })), { body: 'male', area: 'Legs', gear: 'Barbell', recent: ['squat'] })
  assert.equal(load(store({ getItem: () => '{"body":"female"}' })).body, 'female')
  for (const bad of ['"Female"', '{}', '1', 'null']) assert.equal(load(store({ getItem: () => `{"body":${bad}}` })).body, 'male', bad)
})

test('links only open known exercises', () => {
  assert.equal(idFromHash('#bench_press'), 'bench_press')
  for (const bad of ['', '#', '#nope', '#__proto__', '#constructor', '#%E0%A4%A', '#toString']) assert.equal(idFromHash(bad), null, bad)
})
