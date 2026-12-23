// What the logged sets say: last time, what to try next, and how much each muscle has had this week. Pure functions.
import type { HistoryEntry, SetLog, Settings, WorkoutItem } from './types.ts'

// Weekly sets per muscle that fill the map.
export const WEEK_TARGET = 10

export declare function lastSets(history: HistoryEntry[], id: string): SetLog[] | null
export declare function suggest(item: WorkoutItem, set: number, history: HistoryEntry[], unit: Settings['unit']): { entry: SetLog; last: SetLog | null; raised: 'weight' | 'reps' | null }
export declare function takesWeight(id: string): boolean
export declare function weeklySets(history: HistoryEntry[], now?: number): Record<string, number>
export declare function heat(sets: Record<string, number>): Record<string, number>
export declare function sessionsThisWeek(history: HistoryEntry[], now?: number): number
export declare function volume(entry: Pick<HistoryEntry, 'items'>): number
export declare function toUnit(kg: number, unit: Settings['unit']): number
export declare function fromUnit(value: number, unit: Settings['unit']): number
export declare function setText(set: SetLog, item: Pick<WorkoutItem, 'holdSeconds'>, unit: Settings['unit']): string
