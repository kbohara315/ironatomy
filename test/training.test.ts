import test from 'node:test'
import assert from 'node:assert/strict'
import { load, mergeBackup, parseBackup, save } from '../src/library.ts'
import { fromUnit, heat, lastSets, sessionsThisWeek, setText, suggest, takesWeight, toUnit, volume, weeklySets } from '../src/training.ts'
import { addRest } from '../src/workout.ts'
import type { HistoryEntry, SetLog, WorkoutItem } from '../src/types.ts'

const memory = (value: string | null = null) => ({ getItem:() => value, setItem(_: string, next: string) { value = next } })
const read = (data: object) => load(memory(JSON.stringify({ version:1, ...data })))
const bench: WorkoutItem = { id:'bench_press', sets:3, reps:[8,12], holdSeconds:null, perSide:false, restSeconds:60 }
const plank: WorkoutItem = { id:'plank', sets:2, reps:null, holdSeconds:30, perSide:false, restSeconds:45 }
const past = (sets: SetLog[], id = 'bench_press', at = Date.now()): HistoryEntry => ({ day:0, label:'A', at, seconds:60, sets:sets.length, items:[{ id, sets }] })
const next = (sets: SetLog[], set = 0, log?: SetLog[], unit: 'kg' | 'lb' = 'kg') => { const { entry, raised } = suggest({ ...bench, log }, set, [past(sets)], unit); return [...entry, raised] }

test('the next set follows last time, then adds weight', () => {
  assert.deepEqual(suggest(bench, 0, [], 'kg'), { entry:[null,8], last:null, raised:null })
  assert.deepEqual(suggest(plank, 0, [], 'kg').entry, [null,30])
  assert.deepEqual(next([[60,10],[60,9]]), [60,11,'reps'])
  assert.deepEqual(next([[60,10],[60,9]], 1), [60,10,'reps'])
  assert.deepEqual(next([[60,10],[60,9]], 2), [60,10,'reps'])
  assert.deepEqual(next([[60,12],[60,12]]), [62.5,8,'weight'])
  assert.deepEqual(next([[60,12],[60,11]]), [60,12,null])
  assert.deepEqual(next([[null,12]]), [null,12,null])
  assert.deepEqual(next([[60,12],[60,0]]), [62.5,8,'weight']) // 0 was not recorded
  assert.equal(suggest(bench, 0, [past([[null,0]])], 'kg').last, null)
  assert.equal(toUnit(next([[fromUnit(135,'lb'),12]], 0, undefined, 'lb')[0] as number, 'lb'), 140)
  assert.deepEqual(next([[60,12],[60,12]], 1, [[62.5,8]]), [62.5,8,'weight'])
  assert.deepEqual(next([[60,12],[60,12]], 1, [[60,12]]), [60,12,null]) // kept the weight today
  assert.deepEqual(next([[60,10],[60,10]], 1, [[70,6]]), [70,8,'weight'])
  assert.equal(next([[60,10],[60,10]], 1, [[fromUnit(toUnit(60,'lb'),'lb'),10]], 'lb')[2], 'reps') // 60 kg shown as 132.5 lb is no raise
  assert.deepEqual(lastSets([past([[1,1]],'squat'), past([[2,2]]), past([[3,3]])], 'bench_press'), [[2,2]])
  assert.equal(lastSets([], 'squat'), null)
})

test('the week counts calendar days, main muscles once and supporting ones half', () => {
  const now = new Date(2026, 5, 20, 9).getTime(), at = (day: number) => new Date(2026, 5, day, 23).getTime()
  const history = [past([[60,10],[60,0]], 'push_up', at(14)), past([[60,10]], 'push_up', at(13))]
  assert.deepEqual(weeklySets(history, now), { pecs:2, deltoid_anterior:1, triceps:1 })
  assert.equal(sessionsThisWeek(history, now), 1)
  assert.deepEqual(heat({ pecs:15, triceps:5, lats:0 }), { pecs:1, triceps:.5 })
  assert.equal(volume(past([[60,10],[null,12],[50,2]])), 700)
  assert.equal(volume({}), 0)
})

test('weights survive a change of unit, and sets read plainly', () => {
  for (const lb of [2.5, 45, 135, 137.5, 315]) assert.equal(toUnit(fromUnit(lb,'lb'),'lb'), lb)
  assert.equal(fromUnit(135,'lb'), 61.235)
  assert.equal(setText([60,10], bench, 'kg'), '60 kg × 10')
  assert.equal(setText([null,12], bench, 'kg'), '12 reps')
  assert.equal(setText([null,30], plank, 'kg'), '30 s')
  assert.ok(takesWeight('bench_press') && takesWeight('leg_press') && !takesWeight('push_up') && !takesWeight('inverted_row') && !takesWeight('nope'))
})

test('a bad set log is dropped alone, never the workout or the session', () => {
  const workout = { day:0, label:'A', exercises:[bench], index:0, set:1, done:1, restEndsAt:null, startedAt:Date.now() - 1000 }
  const log = (log: unknown) => read({ workout:{ ...workout, exercises:[{ ...bench, log }] } }).workout!.exercises[0]
  assert.deepEqual(log([[60,10]]).log, [[60,10]])
  for (const bad of [5, 'abc', {}, [null], [[60]], [['60',10]], [[-1,10]], [[1001,10]], [[60,1.5]], [[60,3601]], [[1,1],[1,1],[1,1],[1,1]]]) assert.deepEqual(log(bad), bench, JSON.stringify(bad))
  const mixed = read({ workout:{ ...workout, exercises:[{ ...bench, log:'bad' }, { ...plank, log:[[null,30]] }] } }).workout!
  assert.deepEqual(mixed.exercises, [bench, { ...plank, log:[[null,30]] }])
  const kept = past([[60,10]]), { items:_, ...bare } = kept
  assert.deepEqual(read({ history:[kept] }).history, [kept])
  for (const items of [[], 5, [null], [{ id:'gone', sets:[[1,1]] }], [{ id:'squat', sets:[] }], [{ id:'squat', sets:[[1,'x']] }]]) assert.deepEqual(read({ history:[{ ...kept, items }] }).history, [bare])
  assert.deepEqual(read({ history:[{ ...kept, items:[{ id:'gone', sets:[[1,1]] }, ...kept.items!, null] }] }).history, [kept])
  for (const lost of [{ startedAt:Date.now() - 13 * 3600000 }, { exercises:[{ ...bench, log:[[60,10]] }, null] }])
    assert.deepEqual(read({ workout:{ ...workout, exercises:[{ ...bench, log:[[60,10]] }], ...lost } }).history[0].items, [{ id:'bench_press', sets:[[60,10]] }])
  const now = Date.now(), rested = addRest({ ...workout, restEndsAt:now + 60000 }, 30)
  assert.equal(read({ workout:rested }).workout!.restEndsAt, now + 90000)
})

test('settings fall back one by one, and saving without them keeps them', () => {
  assert.deepEqual(read({ settings:{ unit:'lb', theme:'pink', sound:false } }).settings, { unit:'lb', theme:'auto', sound:false, vibration:true, lockScreen:false })
  assert.equal(read({ settings:{ vibration:false } }).settings.vibration, false)
  assert.equal(read({ settings:'x' }).settings.sound, true)
  const storage = memory(), settings = { unit:'lb', theme:'dark', sound:false, vibration:false, lockScreen:true } as const
  save({ settings }, storage); save({ area:'Legs' }, storage)
  assert.deepEqual(load(storage).settings, settings)
})

test('a backup is checked, and restoring one keeps the sessions logged here', () => {
  for (const bad of ['', '{', '[]', 'null', '{"version":2,"body":"male"}', '{"version":1}', '{"body":"male"}',
    '{"version":1,"name":"other-app","settings":{}}', '{"version":1,"history":{}}', '{"version":"1","body":"male"}', '{"version":2,"history":[]}']) assert.equal(parseBackup(bad), null, bad)
  const here = past([[60,10]], 'squat', 2000000), there = past([[50,10]], 'squat', 1000000)
  const backup = parseBackup(JSON.stringify({ version:1, body:'female', history:[there] }))!
  const merged = mergeBackup(read({ history:[here] }), backup)
  assert.deepEqual([merged.body, merged.history], ['female', [here, there]])
  assert.deepEqual(mergeBackup(merged, backup), merged) // twice is the same as once
  assert.deepEqual(mergeBackup(read({}), backup).history, [there])
  // Saved halfway through a session that was finished here since.
  const now = Date.now(), startedAt = now - 60000, workout = { day:0, label:'A', exercises:[bench], index:0, set:1, done:1, restEndsAt:null, startedAt }
  const half = mergeBackup(read({ history:[past([[60,10]], 'squat', now)] }), parseBackup(JSON.stringify({ version:1, body:'male', workout }))!)
  assert.deepEqual([half.workout, half.history.length], [null, 1])
  const other = mergeBackup(read({ history:[here] }), parseBackup(JSON.stringify({ version:1, body:'male', workout }))!)
  assert.deepEqual([other.workout, other.history], [workout, [here]])
})

test('a suggestion stays in the rep range, and only a full last session adds weight', () => {
  let seed = 7
  const random = (n: number) => (seed = seed * 48271 % 2147483647) % n
  const raises = { weight:0, reps:0, none:0 }
  for (let i = 0; i < 5000; i++) {
    const bottom = random(12) + 1, top = bottom + random(6), unit = random(2) ? 'kg' : 'lb', weighted = random(4) > 0
    const sets = Array.from({ length:random(4) + 1 }, (): SetLog => [weighted ? 60 : null, random(5) ? Math.max(0, top + 2 - random(random(2) ? 3 : 20)) : 0])
    const item = { ...bench, reps:[bottom, top] as [number, number] }, set = random(3)
    const { entry:[kg, reps], raised } = suggest(item, set, [past(sets)], unit), at = JSON.stringify({ sets, set, unit, range:[bottom, top], kg, reps, raised })
    assert.ok(reps >= bottom && reps <= top, at)
    const recorded = sets.filter(([, n]) => n > 0), full = weighted && recorded.length > 0 && recorded.every(([, n]) => n >= top)
    assert.equal(raised === 'weight', full, at)
    if (recorded.length) assert.equal(toUnit(kg ?? 0, unit) - toUnit(weighted ? 60 : 0, unit), full ? unit === 'kg' ? 2.5 : 5 : 0, at)
    if (full) assert.equal(reps, bottom, at)
    raises[raised ?? 'none']++
  }
  assert.ok(Object.values(raises).every(n => n > 200), JSON.stringify(raises))
})
