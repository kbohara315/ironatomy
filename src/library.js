import { exercises, groups } from './exercises.js'

const KEY = 'ironatomy', MAX_RECENT = 8
export const equipment = [...new Set(Object.values(exercises).flatMap(e => e.equipment))].sort()
const known = id => typeof id === 'string' && Object.hasOwn(exercises, id)

// Storage can be blocked, empty or hold anything; keep only what is valid.
export function load() {
  let saved
  try { saved = JSON.parse(localStorage.getItem(KEY)) } catch {}
  const { area, gear, recent, body } = saved && typeof saved === 'object' ? saved : {}
  return {
    body: body === 'female' ? 'female' : 'male',
    area: Object.hasOwn(groups, area) ? area : null,
    gear: equipment.includes(gear) ? gear : '',
    recent: Array.isArray(recent) ? [...new Set(recent.filter(known))].slice(0, MAX_RECENT) : [],
  }
}
export function save(state) {
  try { localStorage.setItem(KEY, JSON.stringify(state)) } catch {}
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
