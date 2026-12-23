import test from 'node:test'
import assert from 'node:assert/strict'
import { exercises, searchScore } from '../src/exercises.ts'
import { idFromHash, load, mergeBackup, parseBackup, remember, save, sections, PROFILE_DEFAULTS, validateProfile } from '../src/library.ts'
import type { Workout } from '../src/types.ts'

const store = (value: unknown) => Object.defineProperty(globalThis, 'localStorage', { configurable: true, value })
const speak = (language: string) => Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { language } })
speak('en-GB') // the first unit follows the language
const find = (query: string) => Object.keys(exercises).filter(id => searchScore(exercises[id], query) > 0)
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
  let recent: string[] = []
  for (const id of Object.keys(exercises).slice(0, 10)) recent = remember(recent, id)
  recent = remember(recent, Object.keys(exercises)[5])
  assert.equal(recent.length, 8)
  assert.equal(recent[0], Object.keys(exercises)[5])
  assert.equal(new Set(recent).size, 8)
  assert.deepEqual(sections({ area: 'Recent', recent }, '')[0][1], recent)
})

test('storage that is missing, blocked, old or invalid still gives a usable state', () => {
  const empty = { version:1, body:'male', area:null, gear:'', recent:[], workout:null, history:[], profile:null, draft:null, settings:{ unit:'kg', theme:'auto', sound:true, vibration:true, lockScreen:false }, setup:'first', readOnly:false }
  assert.deepEqual(load(undefined), empty)
  const blocked = { getItem() { throw new Error('blocked') }, setItem() { throw new Error('full') } }
  assert.deepEqual(load(blocked), empty)
  assert.equal(save({area:'Legs'},blocked),false)
  speak('en-US')
  assert.equal(load(undefined).settings.unit, 'lb')
  speak('en-GB')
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
  assert.equal(invalid.setup,'resume'); assert.equal(invalid.draft!.step,'body')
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
  assert.deepEqual(hostile.focus,['Chest']); assert.equal(hostile.injuries!.length,300)
})

test('links only open known exercises', () => {
  assert.equal(idFromHash('#bench_press'), 'bench_press')
  for (const bad of ['', '#', '#nope', '#__proto__', '#constructor', '#%E0%A4%A', '#toString']) assert.equal(idFromHash(bad), null, bad)
})

test('hand-edited drafts and fractional ages cannot break the wizard', () => {
  store({ getItem: () => JSON.stringify({ version: 1, profile: null, draft: { step: 'nope', answers: { focus: 'x', body: 7 } } }) })
  const s = load()
  assert.equal(s.setup, 'resume')
  assert.equal(s.draft!.step, 'body')
  assert.deepEqual(s.draft!.answers.focus, [])
  assert.ok(validateProfile({ age: 20.5 }).errors.age)
  assert.equal(validateProfile({ age: 20 }).profile.age, 20)
})

const memory = (value: string | null = null) => ({ getItem: () => value, setItem(_: string, next: string) { value = next } })
const session = (): Workout => ({ day:0, label:'Full body A', exercises:[{ id:'squat', sets:3, reps:[8,12], holdSeconds:null, perSide:false, restSeconds:60 },
  { id:'plank', sets:2, reps:null, holdSeconds:30, perSide:false, restSeconds:45 }], index:1, set:1, done:4, restEndsAt:Date.now() + 30000, startedAt:Date.now() - 1000 })
const entry = (at: number) => ({ day:1, label:'Upper', at, seconds:600, sets:9 })

test('a running workout and its history survive a round trip', () => {
  const storage = memory(), workout = session(), history = [entry(2000), entry(1000)]
  assert.equal(save({ profile:{ ...PROFILE_DEFAULTS }, recent:[], workout, history }, storage), true)
  const state = load(storage)
  assert.deepEqual(state.workout, workout)
  assert.deepEqual(state.history, history)
  assert.equal(state.setup, null)
  save({ ...state, workout:{ ...workout, index:2, set:0, restEndsAt:null } }, storage)
  assert.equal(load(storage).workout!.index, 2)
  const old = load(memory(JSON.stringify({ version:1, profile:PROFILE_DEFAULTS })))
  assert.deepEqual([old.setup, old.workout, old.history], [null, null, []])
})

test('an invalid or stale workout is dropped whole, history entry by entry', () => {
  const read = (data: object) => load(memory(JSON.stringify({ version:1, ...data })))
  const [first] = session().exercises
  for (const bad of [{ day:7 }, { label:5 }, { exercises:[] }, { exercises:[first, { ...first, id:'__proto__' }] }, { exercises:[null] },
    { exercises:[{ ...first, sets:1e9 }] }, { exercises:[{ ...first, reps:[12,8] }] }, { exercises:[{ ...first, reps:null }] },
    { index:3 }, { index:-1 }, { set:3 }, { done:-1 }, { restEndsAt:'soon' }, { startedAt:null }, { startedAt:Date.now() - 13 * 3600000 }])
    assert.equal(read({ workout:{ ...session(), ...bad } }).workout, null, JSON.stringify(bad))
  for (const bad of [5, 'x', [], {}]) assert.equal(read({ workout:bad, history:bad }).workout, null)
  assert.deepEqual(read({ history:[null, entry(5), { ...entry(6), seconds:-1 }, entry(7), 'x'] }).history, [entry(7), entry(5)])
  assert.equal(read({ history:Array.from({ length:130 }, (_, i) => entry(i + 1)) }).history.length, 100)
})

test('saving from a second tab keeps the history the first one wrote', () => {
  const storage = memory(), a = load(storage), b = load(storage)
  save({ ...a, history:[entry(1000)] }, storage)
  save({ ...b, history:[entry(2000)] }, storage)
  save({ ...a, history:[entry(1000)] }, storage)
  assert.deepEqual(load(storage).history, [entry(2000), entry(1000)])
})

test('search understands abbreviations, plurals and other names', () => {
  const first = { ohp:'overhead_press', rdl:'romanian', pullups:'pull_up', 'chinups':'chin_up', 'situps':'sit_up', 'press ups':'push_up',
    'db press':'dumbbell_press', 'bb row':'barbell_row', 'kb swing':'swing', skullcrusher:'skull_crusher', 'military press':'overhead_press',
    benchpress:'bench_press', 'side raise':'lateral_raise', 'farmers carry':'farmer_carry', skipping:'jump_rope', erg:'rowing_machine',
    dips:'dip', 'incline db':'incline_press', 'mtn climber':'mountain_climber', crunches:'crunch', calf:'calf_raise' }
  for (const [query, id] of Object.entries(first)) assert.equal(find(query)[0], id, query)
  assert.ok(find('no equipment').every(id => exercises[id].equipment.includes('Bodyweight')) && find('no equipment').length)
  assert.ok(exercises[find('traps')[0]].primary.includes('traps'))
  assert.ok(exercises[find('lats')[0]].primary.includes('latissimus_dorsi'))
  assert.ok(exercises[find('forearms')[0]].primary.includes('brachioradialis') || exercises[find('forearms')[0]].secondary.includes('brachioradialis'))
})

test('an abandoned workout is not resumed, but its logged sets reach the history once', () => {
  const startedAt = Date.now() - 13 * 3600000
  const workout = { day:0, label:'Full body A', exercises:[{ id:'push_up', sets:3, reps:[8,12], holdSeconds:null, perSide:false, restSeconds:60 }], index:0, set:2, done:2, restEndsAt:null, startedAt }
  let raw = JSON.stringify({ version:1, workout, history:[] })
  const storage = { getItem:() => raw, setItem:(_: string, value: string) => { raw = value } }
  const state = load(storage)
  assert.equal(state.workout, null)
  assert.deepEqual(state.history, [{ day:0, label:'Full body A', at:startedAt, seconds:0, sets:2 }])
  save(state, storage)
  assert.equal(load(storage).history.length, 1)
})

test('a clock set back keeps the running workout, with a sane start and rest', () => {
  const now = Date.now(), ahead = 3 * 86400000
  const state = load(memory(JSON.stringify({ version:1, workout:{ ...session(), startedAt:now + ahead, restEndsAt:now + ahead } })))
  assert.ok(state.workout!.startedAt <= Date.now())
  assert.ok(state.workout!.restEndsAt! <= Date.now() + 45000) // the current item rests 45 s
})

test('a stored workout without a set count gets it from its logged sets', () => {
  const { done:_, ...workout } = session()
  const read = (w: object) => load(memory(JSON.stringify({ version:1, workout:w }))).workout!.done
  assert.equal(read(workout), 1)
  assert.equal(read({ ...workout, exercises:[{ ...workout.exercises[0], logged:3 }, workout.exercises[1]] }), 4)
})

test('a tab loaded before a newer version wrote the record does not overwrite it', () => {
  const storage = memory(), state = load(storage)
  storage.setItem('ironatomy', '{"version":2}')
  assert.equal(save(state, storage), false)
  assert.equal(storage.getItem(), '{"version":2}')
})

test('blocked site data, where reading localStorage throws, still gives a usable app', () => {
  const before = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { throw new Error('SecurityError') } })
  try {
    const state = load()
    assert.deepEqual([state.setup, state.readOnly, state.workout, state.history], ['first', false, null, []])
    assert.equal(save({}), false)
  } finally {
    if (before) Object.defineProperty(globalThis, 'localStorage', before)
    else Reflect.deleteProperty(globalThis, 'localStorage')
  }
})

test('one invalid item does not erase the logged sets of a running workout', () => {
  const workout = session(), [first, second] = workout.exercises
  for (const bad of [{ exercises:[first, { ...second, id:'gone' }] }, { exercises:[first, { ...second, sets:21 }] }, { label:'x'.repeat(81) }]) {
    const broken = { ...workout, ...bad }, storage = memory(JSON.stringify({ version:1, workout:broken }))
    const expected = [{ day:0, label:broken.label.slice(0,80), at:workout.startedAt, seconds:0, sets:4 }]
    const state = load(storage)
    assert.equal(state.workout, null)
    assert.deepEqual(state.history, expected)
    assert.deepEqual(load(storage).history, expected)
    save(state, storage)
    assert.deepEqual(load(storage).history, expected)
  }
  const gone = { ...workout, exercises:[first, { ...second, id:'gone' }] }
  for (const none of [{ ...workout, index:2, set:0 }, { ...gone, index:2 }, { ...gone, done:0 }, { ...gone, done:1.5 }, { ...gone, day:7 },
    { ...gone, label:'' }, { ...gone, startedAt:-1 }, { ...gone, exercises:'x' }, { ...gone, index:'0' }, 5, 'x', [], {}, null])
    assert.deepEqual(load(memory(JSON.stringify({ version:1, workout:none }))).history, [], JSON.stringify(none))
})

test('a record from before weights and settings loads unchanged', () => {
  const startedAt = Date.now() - 60000
  const old = { version:1, body:'female', area:'Legs', gear:'Barbell', recent:['squat', 'plank'], profile:{ ...PROFILE_DEFAULTS, body:'female', focus:['Legs'] }, draft:null,
    workout:{ day:2, label:'Legs', exercises:[{ id:'squat', sets:3, reps:[8,12], holdSeconds:null, perSide:false, restSeconds:60, logged:3 },
      { id:'plank', sets:2, reps:null, holdSeconds:30, perSide:false, restSeconds:45 }], index:1, set:1, done:4, restEndsAt:null, startedAt },
    history:[entry(2000), entry(1000)] }
  const storage = memory(JSON.stringify(old)), state = load(storage)
  assert.deepEqual(state, { ...old, settings:{ unit:'kg', theme:'auto', sound:true, vibration:true, lockScreen:false }, setup:null, readOnly:false })
  save(state, storage)
  assert.deepEqual(load(storage), state)
})

test('restoring a backup keeps the sets of the workout in progress', () => {
  const now = Date.now(), item = { id:'back_squat', sets:3, reps:[8, 12], holdSeconds:null, perSide:false, restSeconds:60 }
  const running = (set: number, startedAt = now - 60000) => ({ day:0, label:'A', exercises:[{ ...item, log:Array(set).fill([60, 8]) }], index:0, set, done:set, restEndsAt:null, startedAt })
  const read = (workout: object | null) => parseBackup(JSON.stringify({ version:1, body:'male', history:[], workout }))!
  const other = mergeBackup(read(running(2)), read(null))
  assert.deepEqual([other.workout, other.history.map(h => [h.sets, h.items])], [null, [[2, [{ id:'back_squat', sets:[[60, 8], [60, 8]] }]]]])
  const same = mergeBackup(read(running(2)), read(running(1)))
  assert.deepEqual([same.workout!.done, same.history.length], [2, 0], 'an older copy of this session does not roll it back')
  assert.equal(mergeBackup(read(null), read(running(1))).workout!.done, 1)
})

test('a rest without a set behind it is dropped', () => {
  const workout = { day:0, label:'A', exercises:[{ id:'back_squat', sets:3, reps:[8, 12], holdSeconds:null, perSide:false, restSeconds:60 }], index:0, set:0, done:0, restEndsAt:8e15, startedAt:Date.now() }
  assert.equal(parseBackup(JSON.stringify({ version:1, body:'male', workout }))!.workout!.restEndsAt, null)
})
