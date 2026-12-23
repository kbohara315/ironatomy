import { exercises, groups } from './exercises.ts'
import { historyEntry, isComplete, loggedItems } from './workout.ts'
import type { HistoryEntry, LoggedItem, Profile, SavedState, SetLog, Settings, Workout, WorkoutItem } from './types.ts'

export const KEY = 'ironatomy'
const MAX_RECENT = 8
export const equipment = [...new Set(Object.values(exercises).flatMap(e => e.equipment))].sort()
const known = (id: unknown): id is string => typeof id === 'string' && Object.hasOwn(exercises, id)
export const STEP_ORDER = ['body','level','goal','focus','gear','schedule','about','review']
export const PROFILE_DEFAULTS: Profile = { body:'male', level:'beginner', goal:'active', focus:[], gear:'', days:3, minutes:30, age:null, heightCm:null, weightKg:null, injuries:null }
const options = (values: [value: string, label: string][]) => values.map(([value,label]) => ({ value, label }))
export const PROFILE_FIELDS = {
  body:{ options:options([['male','Male'],['female','Female']]) },
  level:{ options:options([['beginner','Beginner'],['intermediate','Intermediate'],['advanced','Advanced']]) },
  goal:{ options:options([['muscle','Build muscle'],['fatloss','Lose fat'],['strength','Strength'],['endurance','Endurance'],['active','Stay active']]) },
  focus:{ options:Object.keys(groups).map(value => ({ value,label:value })) },
  gear:{ options:[{ value:'',label:'Full gym' },...equipment.map(value => ({ value,label:value }))] },
  days:{ min:1,max:7,default:3 }, minutes:{ min:15,max:120,step:5,default:30 }, age:{ min:1,max:120 },
  heightCm:{ min:30,max:300 }, weightKg:{ min:1,max:500 }, injuries:{ max:300 },
}
const valid = (value: unknown, field: 'body' | 'level' | 'goal' | 'focus' | 'gear') => PROFILE_FIELDS[field].options.some(option => option.value === value)
export function validateProfile(answers: unknown) {
  const a: Record<string, unknown> = answers && typeof answers === 'object' && !Array.isArray(answers) ? answers as Record<string, unknown> : {}, profile: Profile = { ...PROFILE_DEFAULTS }, errors: Record<string, string> = {}
  for (const field of ['body','level','goal','gear'] as const) {
    if (valid(a[field], field)) (profile as Record<keyof Profile, unknown>)[field] = a[field] // checked by valid()
    else if (a[field] !== undefined) errors[field] = 'Choose a valid option.'
  }
  if (Array.isArray(a.focus)) profile.focus = [...new Set(a.focus.filter((x: unknown): x is string => typeof x === 'string' && valid(x,'focus')))]
  else if (a.focus !== undefined) errors.focus = 'Choose valid areas.'
  for (const field of ['days','minutes'] as const) {
    const { min,max } = PROFILE_FIELDS[field], n = a[field]
    if (Number.isInteger(n) && (n as number) >= min && (n as number) <= max) profile[field] = n as number
    else if (n !== undefined) errors[field] = `Enter a whole number from ${min} to ${max}.`
  }
  for (const field of ['age','heightCm','weightKg'] as const) {
    const { min,max } = PROFILE_FIELDS[field], n = a[field]
    if (n == null || n === '') continue
    if (typeof n === 'number' && Number.isFinite(n) && (field !== 'age' || Number.isInteger(n)) && n >= min && n <= max) profile[field] = n
    else errors[field] = `Enter a number from ${min} to ${max}.`
  }
  if (typeof a.injuries === 'string') profile.injuries = a.injuries.trim().slice(0,300) || null
  else if (a.injuries != null) errors.injuries = 'Enter text.'
  return { profile, errors }
}

const MAX_HISTORY = 100, WORKOUT_TTL = 12 * 3600000
const object = (value: unknown): value is Record<string, unknown> => (value && typeof value === 'object' && !Array.isArray(value)) as boolean
const whole = (n: unknown, min: number, max: number): n is number => Number.isInteger(n) && (n as number) >= min && (n as number) <= max
const text = (value: unknown): value is string => typeof value === 'string' && value.length > 0 && value.length <= 80
const item = (x: unknown): x is WorkoutItem => object(x) && known(x.id) && whole(x.sets,1,20) && typeof x.perSide === 'boolean' && (x.logged === undefined || whole(x.logged,0,x.sets)) && whole(x.restSeconds,0,3600)
  && (x.reps === null || Array.isArray(x.reps) && x.reps.length === 2 && whole(x.reps[0],1,1000) && whole(x.reps[1],x.reps[0],1000))
  && (x.holdSeconds === null || whole(x.holdSeconds,1,3600)) && (x.reps !== null || x.holdSeconds !== null)
const setLogs = (x: unknown, max: number): x is SetLog[] => Array.isArray(x) && x.length <= max && x.every(set => Array.isArray(set) && set.length === 2
  && (set[0] === null || Number.isFinite(set[0]) && set[0] >= 0 && set[0] <= 1000) && whole(set[1],0,3600))
const cleanItems = (list: unknown): LoggedItem[] => (Array.isArray(list) ? list as unknown[] : [])
  .flatMap(x => object(x) && known(x.id) && setLogs(x.sets,20) && x.sets.length ? [{ id:x.id, sets:x.sets }] : []).slice(0, 50)
function cleanWorkout(w: unknown): Workout | null {
  if (!object(w) || !whole(w.day,0,6) || !text(w.label)) return null
  const { day, label, index, set, done, restEndsAt, startedAt } = w, list = w.exercises, now = Date.now()
  if (!Array.isArray(list) || !list.length || list.length > 50 || !list.every(item)) return null
  if (!whole(index,0,list.length) || !whole(set,0,(list[index] ?? list.at(-1)!).sets)) return null
  if (done !== undefined && !whole(done,0,1000)) return null
  if (!Number.isFinite(startedAt)) return null
  if (restEndsAt !== null && !(Number.isFinite(restEndsAt) && (restEndsAt as number) > 0)) return null
  const exercisesList: WorkoutItem[] = list.map(({ id, sets, reps, holdSeconds, perSide, restSeconds, logged, log }) =>
    ({ id, sets, reps: reps && [...reps], holdSeconds, perSide, restSeconds, ...(logged !== undefined && { logged }), ...(setLogs(log,sets) && { log }) }))
  // A clock set back must not lose the session: no start in the future, no rest longer than the item's own.
  const rest = restEndsAt === null || !set || index === list.length ? null : Math.min(restEndsAt as number, now + (list[index] ?? list.at(-1)!).restSeconds * 1000)
  const setsAt = (i: number): number => i === index ? set : exercisesList[i].logged ?? 0
  const logged = () => list.reduce((sum, _, i) => sum + setsAt(i), 0)
  // Undo would get stuck on a trail that names a set nobody logged.
  const trail = Array.isArray(w.trail) && w.trail.every(i => whole(i,0,list.length - 1)) && list.every((_, i) => (w.trail as number[]).filter(x => x === i).length <= setsAt(i)) ? w.trail as number[] : null
  return { day, label, exercises:exercisesList, index, set, done: done ?? logged(), restEndsAt:rest, startedAt:Math.min(startedAt as number, now), ...(trail && { trail }) }
}
// Newest first, one entry per `at`; the first copy wins.
function cleanHistory(list: unknown): HistoryEntry[] {
  const byTime = new Map<number, HistoryEntry>()
  for (const x of (Array.isArray(list) ? list : []) as unknown[])
    if (object(x) && whole(x.day,0,6) && text(x.label) && whole(x.at,1,8.64e15) && whole(x.seconds,0,1e7) && whole(x.sets,0,1000) && !byTime.has(x.at)) {
      const items = cleanItems(x.items)
      byTime.set(x.at, { day:x.day, label:x.label, at:x.at, seconds:x.seconds, sets:x.sets, ...(items.length && { items }) })
    }
  return [...byTime.values()].sort((a, b) => b.at - a.at).slice(0, MAX_HISTORY)
}

function cleanSettings(value: unknown): Settings {
  const { unit, theme, sound, vibration, lockScreen } = object(value) ? value : {}
  return { unit: unit === 'kg' || unit === 'lb' ? unit : globalThis.navigator?.language === 'en-US' ? 'lb' : 'kg',
    theme: theme === 'light' || theme === 'dark' ? theme : 'auto', sound: typeof sound === 'boolean' ? sound : true,
    vibration: typeof vibration === 'boolean' ? vibration : true, lockScreen: lockScreen === true }
}

const written = new WeakMap<Pick<Storage, 'getItem'>, string>()
const clean = (saved: unknown): Pick<SavedState, 'body' | 'area' | 'gear' | 'recent'> => {
  const { area, gear, recent, body } = saved && typeof saved === 'object' ? saved as Record<string, unknown> : {} as Record<string, unknown>
  return { body: body === 'female' ? 'female' : 'male', area: Object.hasOwn(groups, area as string) ? area as string : null,
    gear: equipment.includes(gear as string) ? gear as string : '', recent: Array.isArray(recent) ? [...new Set(recent.filter(known))].slice(0,MAX_RECENT) : [] }
}

// With site data blocked, merely reading the property throws.
const localStore = (): Storage | undefined => { try { return globalThis.localStorage } catch { return undefined } }

// Storage can be blocked, empty or hold anything; keep only what is valid.
export function load(storage: Pick<Storage, 'getItem'> | undefined = localStore()): SavedState {
  let saved: Record<string, unknown> | undefined, raw: string | null | undefined
  try { raw = storage?.getItem(KEY); saved = JSON.parse(raw as string) } catch {}
  const base = clean(saved), state: SavedState = { ...base, version:1, workout:null, history:[], profile:null, draft:null, settings:cleanSettings(saved?.settings), setup:'first', readOnly:false }
  if (storage && raw !== null && raw !== undefined) written.set(storage, raw)
  if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return state
  if (Number.isInteger(saved.version) && (saved.version as number) > 1) return { ...state, setup:null, readOnly:true }
  if (saved.version !== 1) {
    if ((saved.body === 'male' || saved.body === 'female') || Object.hasOwn(groups,saved.area as string) || equipment.includes(saved.gear as string) || Array.isArray(saved.recent)) state.setup = null
    return state
  }
  state.workout = cleanWorkout(saved.workout)
  state.history = cleanHistory(saved.history)
  const old = state.workout, stale = !!old && Date.now() - old.startedAt > WORKOUT_TTL
  if (stale) state.workout = null
  // Abandoned (too old to resume) or no longer readable: its logged sets still count.
  const lost: unknown = stale ? old : old ? null : saved.workout
  if (object(lost) && whole(lost.day,0,6) && typeof lost.label === 'string' && lost.label && whole(lost.done,1,1000)
    && typeof lost.startedAt === 'number' && Number.isFinite(lost.startedAt) && lost.startedAt > 0
    && Array.isArray(lost.exercises) && typeof lost.index === 'number' && lost.index < lost.exercises.length)
    state.history = cleanHistory([{ day:lost.day, label:lost.label.slice(0,80), at:Math.round(Math.min(lost.startedAt, Date.now())), seconds:0, sets:lost.done,
      items:loggedItems({ exercises:lost.exercises.filter(object) as unknown as WorkoutItem[] }) }, ...state.history])
  state.profile = saved.profile == null ? null : validateProfile(saved.profile).profile
  const draft = saved.draft as Record<string, unknown> | null | undefined
  state.draft = draft && typeof draft === 'object' && !Array.isArray(draft)
    ? { step: STEP_ORDER.includes(draft.step as string) ? draft.step as string : 'body', answers: validateProfile(draft.answers).profile } : null // a hand-edited draft must not break the wizard
  if (state.draft) state.setup = 'resume'
  else if (saved.profile == null) state.setup = null
  else {
    const fields = validateProfile(saved.profile), missing = ['body','level','goal','focus','gear','days','minutes'].find(k => !Object.hasOwn(saved.profile as object,k) || fields.errors[k])
    if (missing) {
      state.draft = { step: ['days','minutes'].includes(missing) ? 'schedule' : ['age','heightCm','weightKg','injuries'].includes(missing) ? 'about' : missing, answers:fields.profile }
      state.setup = 'resume'
    } else state.setup = null
  }
  return state
}
// The text of a backup file; null unless it holds something this version saved.
export function parseBackup(text: string): SavedState | null {
  let saved: unknown
  try { saved = JSON.parse(text) } catch { return null }
  if (!object(saved) || saved.version !== 1 || !(saved.body === 'male' || saved.body === 'female' || object(saved.profile) || Array.isArray(saved.history))) return null
  return load({ getItem:() => text })
}
// The backup, plus the sessions logged here and the sets of the one in progress; a backup of that same session does not roll it back. A session the backup caught halfway but finished here must not come back.
export function mergeBackup(current: SavedState, backup: SavedState): SavedState {
  const finished = (startedAt: number) => current.history.some(h => h.seconds > 0 && Math.abs(h.at - h.seconds * 1000 - startedAt) <= 500)
  const own = current.workout?.done && !isComplete(current.workout) ? current.workout : null, same = own?.startedAt === backup.workout?.startedAt
  return { ...backup, history:cleanHistory([...own && !same ? [historyEntry(own, Date.now())] : [], ...current.history, ...backup.history.filter(h => h.seconds || !finished(h.at))]),
    workout:same ? own : backup.workout && finished(backup.workout.startedAt) ? null : backup.workout }
}
export function save(state: Partial<Pick<SavedState, 'body' | 'area' | 'gear' | 'recent' | 'readOnly' | 'history' | 'profile' | 'draft' | 'workout' | 'settings'>>, storage: Pick<Storage, 'getItem' | 'setItem'> | undefined = localStore()) {
  if (state?.readOnly || !storage) return false
  // Another tab may have logged workouts since we loaded: keep its history.
  // shortcut: merge-only, so deleting history would need its own path here.
  let stored: Record<string, unknown> | null | undefined
  try { stored = JSON.parse(storage.getItem(KEY) as string) } catch {}
  if (Number.isInteger(stored?.version) && (stored!.version as number) > 1) return false // a newer app wrote it since we loaded
  const history = cleanHistory([state.history, stored?.history].flatMap(list => Array.isArray(list) ? list : []))
  const value = JSON.stringify({ version:1, body:state.body === 'female' ? 'female' : 'male', area:Object.hasOwn(groups,state.area as string) ? state.area : null,
    gear:equipment.includes(state.gear as string) ? state.gear : '', recent:clean(state).recent, profile:state.profile ?? null, draft:state.draft ?? null,
    workout:cleanWorkout(state.workout), history, settings:cleanSettings(state.settings ?? stored?.settings) })
  if (written.get(storage) === value) return true
  try { storage.setItem(KEY,value); written.set(storage,value); return true } catch { return false }
}
export const remember = (recent: string[], id: string) => [id, ...recent.filter(x => x !== id)].slice(0, MAX_RECENT)
export function idFromHash(hash: string) {
  try {
    const id = decodeURIComponent(hash.slice(1))
    return known(id) ? id : null
  } catch { return null }
}

// The list as [heading, ids] sections: a muscle (primary first), the recents, or a body area.
export function sections({ area, muscle, recent }: { area?: string | null; muscle?: string | null; recent?: string[] }, gear: string): [string, string[]][] {
  const keep = (id: string) => {
    const { equipment, primary, secondary } = exercises[id]
    return (!gear || equipment.includes(gear)) && (!muscle || primary.includes(muscle) || secondary.includes(muscle))
  }
  if (muscle) {
    const all = Object.keys(exercises).filter(keep), primary = all.filter(id => exercises[id].primary.includes(muscle))
    return ([['Primary', primary], ['Supporting', all.filter(id => !primary.includes(id))]] satisfies [string, string[]][]).filter(([, ids]) => ids.length)
  }
  if (area === 'Recent') return ([['', recent!.filter(keep)]] satisfies [string, string[]][]).filter(([, ids]) => ids.length)
  return Object.entries(groups[area!]).map(([family, ids]): [string, string[]] => [family, ids.filter(keep)]).filter(([, ids]) => ids.length)
}
