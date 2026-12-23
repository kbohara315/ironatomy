// The Settings and backup dialog.
import type { SavedState, Settings } from './types.ts'

export interface SettingsActions {
  get(): SavedState
  set(change: Partial<Settings>): void
  restore(state: SavedState): void // a checked backup, already merged with what is stored
  resetProfile(): void
  message(text: string): void
}
export declare function initSettings(actions: SettingsActions): { render(): void }
export declare function applyTheme(theme: Settings['theme']): void
