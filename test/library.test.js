import test from 'node:test'
import assert from 'node:assert/strict'
import { exercises, searchScore } from '../src/exercises.js'
import { idFromHash, load, remember, save, sections, PROFILE_DEFAULTS, validateProfile } from '../src/library.js'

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
  const empty = { version:1, body:'male', area:null, gear:'', recent:[], profile:null, draft:null, setup:'first', readOnly:false }
  assert.deepEqual(load(undefined), empty)
  const blocked = { getItem() { throw new Error('blocked') }, setItem() { throw new Error('full') } }
  assert.deepEqual(load(blocked), empty)
  assert.equal(save({area:'Legs'},blocked),false)
  for (const bad of ['{nope', 'null', '5', '"x"', '[]', '{"area":{},"gear":3,"recent":"x"}'])
    assert.deepEqual(load({ getItem: () => bad }), empty, bad)
  const mixed = { area: 'Nope', gear: 'Jetpack', recent: ['x', null, '__proto__', 'squat', 'squat', 7, ...Object.keys(exercises).slice(0, 9)] }
  const state = load({ getItem: () => JSON.stringify(mixed) })
  assert.equal(state.area, null)
  assert.equal(state.gear, '')
  assert.equal(state.recent.length, 8)
  assert.equal(state.recent[0], 'squat')
  assert.equal(load({ getItem: () => '{"area":"Legs","gear":"Barbell","recent":["squat"]}' }).setup,null)
  assert.equal(load({ getItem: () => '{"body":"female"}' }).body, 'female')
  for (const bad of ['"Female"', '{}', '1', 'null']) assert.equal(load({ getItem: () => `{"body":${bad}}` }).body, 'male', bad)
})

test('versioned profile state migrates, resumes and protects future records', () => {
  const legacy = load({ getItem:() => JSON.stringify({body:'female',gear:'Barbell',recent:Object.keys(exercises).slice(0,9)}) })
  assert.equal(legacy.setup,null); assert.equal(legacy.profile,null); assert.equal(legacy.recent.length,8)
  assert.equal(load({ getItem:() => '{bad' }).setup,'first')
  const profile = { ...PROFILE_DEFAULTS }
  assert.equal(load({ getItem:() => JSON.stringify({version:1,profile}) }).setup,null)
  assert.equal(load({ getItem:() => JSON.stringify({version:1,profile,draft:{step:'goal',answers:{}}}) }).setup,'resume')
  const invalid = load({ getItem:() => JSON.stringify({version:1,profile:{...profile,body:'wat'}}) })
  assert.equal(invalid.setup,'resume'); assert.equal(invalid.draft.step,'body')
  const storage = { getItem:() => '{"version":2}', setItem(){ throw new Error('must not write') } }
  assert.equal(load(storage).readOnly,true); assert.equal(save(load(storage),storage),false)
  let writes=0; const writable={getItem:()=>null,setItem(){writes++}}
  const state={...PROFILE_DEFAULTS,area:null,recent:[],profile:null,draft:null}
  assert.equal(save(state,writable),true); assert.equal(save(state,writable),true); assert.equal(writes,1)
})

test('profile validation applies defaults, bounds, nulls and hostile input safely', () => {
  assert.deepEqual(validateProfile({}).profile,PROFILE_DEFAULTS)
  const {profile,errors}=validateProfile({...PROFILE_DEFAULTS,days:8,minutes:14,age:121,heightCm:NaN,weightKg:0,injuries:'  sore  '})
  assert.equal(profile.age,null); assert.equal(profile.heightCm,null); assert.equal(profile.weightKg,null); assert.equal(profile.injuries,'sore')
  for (const key of ['days','minutes','age','heightCm','weightKg']) assert.ok(errors[key])
  assert.doesNotThrow(()=>validateProfile({__proto__:{polluted:1},focus:['__proto__',{},'Chest'],injuries:'x'.repeat(10000)}))
  const hostile=validateProfile({focus:['__proto__',{},'Chest'],injuries:'x'.repeat(10000)}).profile
  assert.deepEqual(hostile.focus,['Chest']); assert.equal(hostile.injuries.length,300)
})

test('links only open known exercises', () => {
  assert.equal(idFromHash('#bench_press'), 'bench_press')
  for (const bad of ['', '#', '#nope', '#__proto__', '#constructor', '#%E0%A4%A', '#toString']) assert.equal(idFromHash(bad), null, bad)
})

test('hand-edited drafts and fractional ages cannot break the wizard', () => {
  store({ getItem: () => JSON.stringify({ version: 1, profile: null, draft: { step: 'nope', answers: { focus: 'x', body: 7 } } }) })
  const s = load()
  assert.equal(s.setup, 'resume')
  assert.equal(s.draft.step, 'body')
  assert.deepEqual(s.draft.answers.focus, [])
  assert.ok(validateProfile({ age: 20.5 }).errors.age)
  assert.equal(validateProfile({ age: 20 }).profile.age, 20)
})
