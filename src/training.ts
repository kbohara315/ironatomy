// What the logged sets say: last time, what to try next, and how much each muscle has had this week. Pure functions.
import { exercises } from './exercises.ts'
import { daysAgo } from './history.ts'
import type { HistoryEntry, SetLog, Settings, WorkoutItem } from './types.ts'

// Weekly sets per muscle that fill the map.
export const WEEK_TARGET = 10
const KG_PER_LB = .45359237
const WEIGHTS = ['Barbell','Dumbbells','Kettlebell','EZ curl bar','Machine','Cable machine','Smith machine','Weight plate','Medicine ball','Landmine','Trap bar']
const OWN_WEIGHT = ['inverted_row','captains_chair'] // the bar or machine only holds you
const recorded = (set: SetLog | undefined) => set && set[1] > 0 ? set : undefined

export const lastSets = (history: HistoryEntry[], id: string): SetLog[] | null =>
  history.flatMap(entry => entry.items ?? []).find(item => item.id === id)?.sets ?? null

// `set` counts the sets already done, as in Workout.
export function suggest(item: WorkoutItem, set: number, history: HistoryEntry[], unit: Settings['unit']): { entry: SetLog; last: SetLog | null; raised: 'weight' | 'reps' | null } {
  const [bottom, top] = item.holdSeconds !== null ? [item.holdSeconds, item.holdSeconds] : item.reps!
  const sets = lastSets(history, item.id) ?? [], done = sets.filter(recorded)
  const last = recorded(sets[set]) ?? done.at(-1) ?? null, today = recorded(item.log?.[set - 1])
  if (!last) return { entry:[today?.[0] ?? null, bottom], last, raised:null }
  const [was, amount] = last
  const heavier = was !== null && done.every(([kg, n]) => kg !== null && n >= top) ? fromUnit(toUnit(was, unit) + (unit === 'lb' ? 5 : 2.5), unit) : was
  const kg = today ? today[0] : heavier
  if (toUnit(kg ?? 0, unit) > toUnit(was ?? 0, unit)) return { entry:[kg, bottom], last, raised:'weight' } // compared as shown: a change of unit rounds
  const next = item.holdSeconds === null ? Math.max(bottom, Math.min(top, amount + 1)) : Math.min(top, amount + 5)
  return { entry:[kg, next], last, raised:next > amount ? 'reps' : null }
}

export const takesWeight = (id: string): boolean => !OWN_WEIGHT.includes(id) && !!exercises[id]?.equipment.some(name => WEIGHTS.includes(name))

const thisWeek = (history: HistoryEntry[], now?: number) => history.filter(entry => daysAgo(entry.at, now) < 7)

export function weeklySets(history: HistoryEntry[], now?: number): Record<string, number> {
  const total: Record<string, number> = {}
  for (const { id, sets } of thisWeek(history, now).flatMap(entry => entry.items ?? [])) {
    for (const muscle of exercises[id].primary) total[muscle] = (total[muscle] ?? 0) + sets.length
    for (const muscle of exercises[id].secondary) total[muscle] = (total[muscle] ?? 0) + sets.length / 2
  }
  return total
}

export const heat = (sets: Record<string, number>): Record<string, number> =>
  Object.fromEntries(Object.entries(sets).filter(([, n]) => n > 0).map(([muscle, n]) => [muscle, Math.min(1, n / WEEK_TARGET)]))

export const sessionsThisWeek = (history: HistoryEntry[], now?: number): number => thisWeek(history, now).length

export const volume = (entry: Pick<HistoryEntry, 'items'>): number =>
  (entry.items ?? []).flatMap(item => item.sets).reduce((sum, [kg, amount]) => sum + (kg ?? 0) * amount, 0)

export const toUnit = (kg: number, unit: Settings['unit']): number => unit === 'lb' ? Math.round(kg / KG_PER_LB * 2) / 2 : Math.round(kg * 4) / 4
export const fromUnit = (value: number, unit: Settings['unit']): number => Math.round((unit === 'lb' ? value * KG_PER_LB : value) * 1000) / 1000

export function setText([kg, amount]: SetLog, item: Pick<WorkoutItem, 'holdSeconds'>, unit: Settings['unit']): string {
  const weight = kg === null ? '' : `${toUnit(kg, unit)} ${unit}`
  if (!amount) return weight || 'not recorded'
  if (item.holdSeconds !== null) return weight ? `${weight} × ${amount} s` : `${amount} s`
  return weight ? `${weight} × ${amount}` : `${amount} ${amount === 1 ? 'rep' : 'reps'}`
}
