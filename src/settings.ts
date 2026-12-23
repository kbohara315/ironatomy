// The Settings and backup dialog.
import { ask } from './ask.ts'
import { unlock } from './feedback.ts'
import { KEY, mergeBackup, parseBackup } from './library.ts'
import type { SavedState, Settings } from './types.ts'

const MAX_BYTES = 5 * 1024 * 1024
const $ = <E extends HTMLElement = HTMLElement>(selector: string) => document.querySelector<E>(selector)!
type UI = HTMLElementTagNameMap

export interface SettingsActions {
  get(): SavedState
  set(change: Partial<Settings>): void
  restore(state: SavedState): boolean // a checked backup, already merged with what is stored; false when it cannot be saved
  resetProfile(): void
  message(text: string): void
}

export function applyTheme(theme: Settings['theme']): void {
  if (theme === 'auto') delete document.documentElement.dataset.theme
  else document.documentElement.dataset.theme = theme
  // index.html has one colour per scheme, light first: a forced theme picks one for both.
  document.querySelectorAll<HTMLMetaElement>('meta[name=theme-color]').forEach((meta, i) => {
    const scheme = i ? 'dark' : 'light'
    meta.media = theme === 'auto' ? `(prefers-color-scheme: ${scheme})` : theme === scheme ? 'all' : 'not all'
  })
}

export function initSettings({ get, set, restore, resetProfile, message }: SettingsActions): { render(): void } {
  const unit = $<UI['ui-segmented-control']>('#unit'), theme = $<UI['ui-segmented-control']>('#theme')
  const sound = $<HTMLInputElement>('#sound'), vibration = $<HTMLInputElement>('#vibration'), vibrationRow = $('#vibration-row'), lockScreen = $<HTMLInputElement>('#lock-screen'), file = $<HTMLInputElement>('#import-file')
  const render = () => {
    const { settings } = get()
    unit.value = settings.unit
    theme.value = settings.theme
    sound.checked = settings.sound
    vibration.checked = settings.vibration
    vibrationRow.hidden = !('vibrate' in navigator && matchMedia('(pointer: coarse)').matches)
    lockScreen.checked = settings.lockScreen
    lockScreen.disabled = !settings.sound
  }
  unit.addEventListener('valuechange', e => set({ unit:e.detail.value as Settings['unit'] }))
  theme.addEventListener('valuechange', e => {
    const value = e.detail.value as Settings['theme']
    set({ theme:value })
    applyTheme(value)
  })
  sound.onchange = () => { if (sound.checked) unlock(); set({ sound:sound.checked }); lockScreen.disabled = !sound.checked }
  vibration.onchange = () => set({ vibration:vibration.checked })
  lockScreen.onchange = () => set({ lockScreen:lockScreen.checked })

  $('#export').onclick = () => {
    let raw: string | null = null
    try { raw = localStorage.getItem(KEY) } catch {}
    const state = get(), link = document.createElement('a')
    // What this tab holds: storage lacks it when saving fails. A newer version's record is kept whole for that version.
    const text = raw && state.readOnly ? raw : JSON.stringify(state)
    link.href = URL.createObjectURL(new Blob([text], { type:'application/json' }))
    link.download = `ironatomy-backup-${new Date().toLocaleDateString('sv-SE')}.json` // Swedish dates are YYYY-MM-DD
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 60000)
    message('Backup file created.')
  }

  $('#import').onclick = () => {
    if (get().readOnly) message('A newer version saved the data here. Reload the page, then restore.')
    else file.click()
  }
  file.onchange = async () => {
    const picked = file.files?.[0]
    file.value = '' // so that the same file can be picked again
    if (!picked) return
    if (picked.size > MAX_BYTES) return message('That file is too large to be a backup. Nothing was changed.')
    let text: string
    try { text = await picked.text() } catch { return message('That file could not be read. Nothing was changed.') }
    const backup = parseBackup(text)
    if (!backup) return message('That file is not a backup this version can read. Nothing was changed.')
    const n = backup.history.length
    const yes = await ask({ title:'Restore this backup?', yes:'Restore', no:'Cancel',
      text:`It has ${n || 'no'} ${n === 1 ? 'session' : 'sessions'} and ${backup.profile ? 'a' : 'no'} profile. It replaces your profile and settings here${get().workout ? ' and ends the workout in progress' : ''}. Sets already logged here are kept.` })
    if (!yes) return
    const merged = mergeBackup(get(), backup)
    if (!restore(merged)) return message('The backup could not be saved on this device, so it was not restored.')
    applyTheme(merged.settings.theme)
    render()
    message('Backup restored.')
  }

  $('#reset-profile').onclick = () => {
    $<UI['ui-dialog']>('#settings').open = false // it would block the setup that opens over it
    resetProfile()
  }
  render()
  return { render }
}
