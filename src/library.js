import { exercises, groups } from './exercises.js'

const KEY = 'ironatomy', MAX_RECENT = 8
export const equipment = [...new Set(Object.values(exercises).flatMap(e => e.equipment))].sort()
const known = id => typeof id === 'string' && Object.hasOwn(exercises, id)
export const STEP_ORDER = ['body','level','goal','focus','gear','schedule','about','review']
export const PROFILE_DEFAULTS = { body:'male', level:'beginner', goal:'active', focus:[], gear:'', days:3, minutes:30, age:null, heightCm:null, weightKg:null, injuries:null }
const options = values => values.map(([value,label]) => ({ value, label }))
export const PROFILE_FIELDS = {
  body:{ options:options([['male','Boy'],['female','Girl']]) },
  level:{ options:options([['beginner','Beginner'],['intermediate','Intermediate'],['advanced','Advanced']]) },
  goal:{ options:options([['muscle','Build muscle'],['fatloss','Lose fat'],['strength','Strength'],['endurance','Endurance'],['active','Stay active']]) },
  focus:{ options:Object.keys(groups).map(value => ({ value,label:value })) },
  gear:{ options:[{ value:'',label:'Full gym' },...equipment.map(value => ({ value,label:value }))] },
  days:{ min:1,max:7,default:3 }, minutes:{ min:15,max:120,step:5,default:30 }, age:{ min:1,max:120 },
  heightCm:{ min:30,max:300 }, weightKg:{ min:1,max:500 }, injuries:{ max:300 },
}
const valid = (value, field) => PROFILE_FIELDS[field].options.some(option => option.value === value)
export function validateProfile(answers) {
  const a = answers && typeof answers === 'object' && !Array.isArray(answers) ? answers : {}, profile = { ...PROFILE_DEFAULTS }, errors = {}
  for (const field of ['body','level','goal','gear']) {
    if (valid(a[field], field)) profile[field] = a[field]
    else if (a[field] !== undefined) errors[field] = 'Choose a valid option.'
  }
  if (Array.isArray(a.focus)) profile.focus = [...new Set(a.focus.filter(x => typeof x === 'string' && valid(x,'focus')))]
  else if (a.focus !== undefined) errors.focus = 'Choose valid areas.'
  for (const field of ['days','minutes']) {
    const { min,max } = PROFILE_FIELDS[field], n = a[field]
    if (Number.isInteger(n) && n >= min && n <= max) profile[field] = n
    else if (n !== undefined) errors[field] = `Enter a whole number from ${min} to ${max}.`
  }
  for (const field of ['age','heightCm','weightKg']) {
    const { min,max } = PROFILE_FIELDS[field], n = a[field]
    if (n == null || n === '') continue
    if (typeof n === 'number' && Number.isFinite(n) && (field !== 'age' || Number.isInteger(n)) && n >= min && n <= max) profile[field] = n
    else errors[field] = `Enter a number from ${min} to ${max}.`
  }
  if (typeof a.injuries === 'string') profile.injuries = a.injuries.trim().slice(0,300) || null
  else if (a.injuries != null) errors.injuries = 'Enter text.'
  return { profile, errors }
}

const written = new WeakMap()
const clean = saved => {
  const { area, gear, recent, body } = saved && typeof saved === 'object' ? saved : {}
  return { body: body === 'female' ? 'female' : 'male', area: Object.hasOwn(groups, area) ? area : null,
    gear: equipment.includes(gear) ? gear : '', recent: Array.isArray(recent) ? [...new Set(recent.filter(known))].slice(0,MAX_RECENT) : [] }
}

// Storage can be blocked, empty or hold anything; keep only what is valid.
export function load(storage = globalThis.localStorage) {
  let saved, raw
  try { raw = storage?.getItem(KEY); saved = JSON.parse(raw) } catch {}
  const base = clean(saved), state = { ...base, version:1, profile:null, draft:null, setup:'first', readOnly:false }
  if (storage && raw !== null && raw !== undefined) written.set(storage, raw)
  if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return state
  if (Number.isInteger(saved.version) && saved.version > 1) return { ...state, setup:null, readOnly:true }
  if (saved.version !== 1) {
    if ((saved.body === 'male' || saved.body === 'female') || Object.hasOwn(groups,saved.area) || equipment.includes(saved.gear) || Array.isArray(saved.recent)) state.setup = null
    return state
  }
  state.profile = saved.profile == null ? null : validateProfile(saved.profile).profile
  const draft = saved.draft
  state.draft = draft && typeof draft === 'object' && !Array.isArray(draft)
    ? { step: STEP_ORDER.includes(draft.step) ? draft.step : 'body', answers: validateProfile(draft.answers).profile } : null // a hand-edited draft must not break the wizard
  if (state.draft) state.setup = 'resume'
  else if (saved.profile == null) state.setup = null
  else {
    const fields = validateProfile(saved.profile), missing = ['body','level','goal','focus','gear','days','minutes'].find(k => !Object.hasOwn(saved.profile,k) || fields.errors[k])
    if (missing) {
      state.draft = { step: ['days','minutes'].includes(missing) ? 'schedule' : ['age','heightCm','weightKg','injuries'].includes(missing) ? 'about' : missing, answers:fields.profile }
      state.setup = 'resume'
    } else state.setup = null
  }
  return state
}
export function save(state, storage = globalThis.localStorage) {
  if (state?.readOnly || !storage) return false
  const value = JSON.stringify({ version:1, body:state.body === 'female' ? 'female' : 'male', area:Object.hasOwn(groups,state.area) ? state.area : null,
    gear:equipment.includes(state.gear) ? state.gear : '', recent:clean(state).recent, profile:state.profile ?? null, draft:state.draft ?? null })
  if (written.get(storage) === value) return true
  try { storage.setItem(KEY,value); written.set(storage,value); return true } catch { return false }
}
export const remember = (recent, id) => [id, ...recent.filter(x => x !== id)].slice(0, MAX_RECENT)
export function idFromHash(hash) {
  try {
    const id = decodeURIComponent(hash.slice(1))
    return known(id) ? id : null
  } catch { return null }
}

// The list as [heading, ids] sections: a muscle (primary first), the recents, or a body area.
export function sections({ area, muscle, recent }, gear) {
  const keep = id => {
    const { equipment, primary, secondary } = exercises[id]
    return (!gear || equipment.includes(gear)) && (!muscle || primary.includes(muscle) || secondary.includes(muscle))
  }
  if (muscle) {
    const all = Object.keys(exercises).filter(keep), primary = all.filter(id => exercises[id].primary.includes(muscle))
    return [['Primary', primary], ['Supporting', all.filter(id => !primary.includes(id))]].filter(([, ids]) => ids.length)
  }
  if (area === 'Recent') return [['', recent.filter(keep)]].filter(([, ids]) => ids.length)
  return Object.entries(groups[area]).map(([family, ids]) => [family, ids.filter(keep)]).filter(([, ids]) => ids.length)
}
