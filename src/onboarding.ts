import { PROFILE_FIELDS, PROFILE_DEFAULTS, validateProfile } from './library.ts'
import { buildPlan } from './recommendations.ts'
import { exercises } from './exercises.ts'
import type { Draft, Profile } from './types.ts'

type Field = keyof Profile
type Step = { id: string; title: string; kind: 'single' | 'multi' | 'select' | 'numbers' | 'form' | 'summary'; fields: Field[]; optional?: boolean }
type Meta = { options?: { value: string; label: string }[]; min?: number; max?: number; step?: number }
type Options = { mode?: 'first' | 'edit'; state?: { profile?: Partial<Profile> | null; draft?: Draft | null }; onCheckpoint?: (draft: Draft) => void }

const steps: Step[] = [
  { id: 'body', title: 'Who are you training as?', kind: 'single', fields: ['body'] },
  { id: 'level', title: 'What is your experience?', kind: 'single', fields: ['level'] },
  { id: 'goal', title: 'What is your main goal?', kind: 'single', fields: ['goal'] },
  { id: 'focus', title: 'What do you want to focus on?', kind: 'multi', fields: ['focus'], optional: true },
  { id: 'gear', title: 'What equipment do you have?', kind: 'select', fields: ['gear'], optional: true },
  { id: 'schedule', title: 'Set your schedule', kind: 'numbers', fields: ['days', 'minutes'] },
  { id: 'about', title: 'A little about you', kind: 'form', fields: ['age', 'heightCm', 'weightKg', 'injuries'], optional: true },
  { id: 'review', title: 'Your training profile', kind: 'summary', fields: [] },
]

const labels = { body: 'Body', level: 'Experience', goal: 'Goal', focus: 'Focus', gear: 'Equipment', days: 'Days per week', minutes: 'Minutes per workout', age: 'Age', heightCm: 'Height (cm)', weightKg: 'Weight (kg)', injuries: 'Injury notes' } satisfies Record<Field, string>
const clone = <T>(value: T) => structuredClone(value)
const stepFor = (key: Field) => steps.find(step => step.fields.includes(key))!.id
const shown = (key: Field, value: Profile[Field]) => {
  const name = (option: unknown) => (PROFILE_FIELDS[key] as Meta).options!.find(item => item.value === option)?.label ?? option
  if (Array.isArray(value)) return value.map(name).join(', ') || 'None'
  return (PROFILE_FIELDS[key] as Meta).options ? name(value) : value ?? 'Not provided'
}

export async function runOnboarding({ mode = 'first', state = {}, onCheckpoint = () => {} }: Options): Promise<Profile | null> {
  const previousFocus = document.activeElement as HTMLElement | null
  const answers = { ...PROFILE_DEFAULTS, ...(mode === 'edit' ? state.profile || {} : state.draft?.answers || {}) }
  let current = mode === 'first' && state.draft?.step ? state.draft.step : 'body'
  const overlay = document.createElement('dialog')
  overlay.className = 'onboarding-overlay'
  overlay.setAttribute('aria-modal', 'true'); overlay.setAttribute('aria-label', 'Training profile setup')
  const panel = document.createElement('section'); panel.className = 'onboarding-panel'
  overlay.append(panel); document.body.append(overlay); overlay.showModal()

  return new Promise(resolve => {
    let done = false, returning = false, submit: () => void // returning: the step was opened from the review
    const finish = (value: Profile | null) => { if (done) return; done = true; overlay.close(); overlay.remove(); previousFocus?.focus?.(); resolve(value) }
    // Tab past the last (or before the first) control would leave the page for the browser UI; wrap instead.
    overlay.addEventListener('keydown', event => {
      // Cancelling the keydown also stops the browser force-closing the dialog on a repeated Escape.
      if (event.key === 'Escape') { event.preventDefault(); if (mode === 'edit') finish(null); return }
      if (event.key === 'Enter' && ['number', 'radio'].includes((event.target as HTMLInputElement).type) && !event.repeat) { event.preventDefault(); submit(); return }
      if (event.key !== 'Tab') return
      const items = [...overlay.querySelectorAll<HTMLInputElement>('input, textarea, button')].filter(el => !el.disabled && (el.type !== 'radio' || el.checked))
      if (!items.length) return
      const first = items[0], last = items.at(-1)!
      if (event.shiftKey && (document.activeElement === first || document.activeElement === overlay.querySelector('h1'))) { event.preventDefault(); last.focus() }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
    })
    overlay.addEventListener('cancel', event => { event.preventDefault(); if (mode === 'edit') finish(null) })
    overlay.addEventListener('close', () => { if (!done) overlay.showModal() }) // a repeated back gesture ignores the cancel handler
    const render = () => {
      const index = steps.findIndex(step => step.id === current), step = steps[index]
      panel.replaceChildren()
      const before = clone(answers)
      if (step.id === 'review') returning = false
      const top = document.createElement('div'); top.className = 'onboarding-top'
      const progress = document.createElement('p'); progress.className = 'onboarding-progress'; progress.setAttribute('aria-label', `Step ${Math.min(index + 1, 7)} of 7`); progress.textContent = step.id === 'review' ? 'Review' : `Step ${index + 1} of 7`
      top.append(progress)
      if (mode === 'edit') { const close = document.createElement('button'); close.type = 'button'; close.textContent = 'Cancel'; close.onclick = () => finish(null); top.append(close) }
      panel.append(top)
      const heading = document.createElement('h1'); heading.id = 'onboarding-title'; heading.tabIndex = -1; heading.textContent = step.title; panel.append(heading)
      const errors = document.createElement('div'); errors.className = 'onboarding-errors'; errors.setAttribute('aria-live', 'polite'); errors.setAttribute('role', 'status'); panel.append(errors)
      const content = document.createElement('div'); content.className = `onboarding-content${step.id === 'gear' ? ' onboarding-gear' : ''}`; panel.append(content)
      if (['single', 'select', 'multi'].includes(step.kind)) { content.setAttribute('role', step.kind === 'multi' ? 'group' : 'radiogroup'); content.setAttribute('aria-labelledby', heading.id) }
      if (step.id === 'about') { const privacy = document.createElement('p'); privacy.className = 'onboarding-privacy'; privacy.textContent = 'Injury notes are stored unencrypted in this browser. You can delete them via Profile.'; content.append(privacy) }
      const field = (key: Field, kind = 'number') => {
        const meta: Meta = PROFILE_FIELDS[key], wrap = document.createElement('label'); wrap.className = 'onboarding-field'; wrap.append(document.createTextNode(labels[key] || key))
        let input: HTMLInputElement | HTMLTextAreaElement = document.createElement('input'); input.type = kind
        if (meta.min != null) input.min = meta.min as number | string as string; if (meta.max != null) input.max = meta.max as number | string as string; if (meta.step != null) input.step = meta.step as number | string as string
        input.value = (answers[key] ?? '') as string; input.dataset.field = key
        if (key === 'injuries') { input = document.createElement('textarea'); input.maxLength = meta.max!; input.value = (answers[key] ?? '') as string; input.dataset.field = key }
        wrap.append(input); content.append(wrap)
      }
      if (['single', 'select', 'multi'].includes(step.kind)) {
        const key = step.fields[0], meta: Meta = PROFILE_FIELDS[key]
        for (const option of meta.options!) {
          const label = document.createElement('label'); label.className = 'onboarding-option'
          const input = document.createElement('input'); input.type = step.kind === 'multi' ? 'checkbox' : 'radio'; input.name = key; input.value = option.value
          input.checked = step.kind === 'multi' ? (answers[key] as string[]).includes(option.value) : answers[key] === option.value
          input.onchange = () => { if (step.kind === 'multi') (answers as Record<Field, unknown>)[key] = [...content.querySelectorAll<HTMLInputElement>('input:checked')].map(el => el.value); else (answers as Record<Field, unknown>)[key] = option.value }
          label.append(input, document.createTextNode(option.label)); content.append(label)
        }
      }
      if (step.kind === 'numbers') step.fields.forEach(key => field(key))
      if (step.kind === 'form') step.fields.forEach(key => field(key, key === 'injuries' ? 'text' : 'number'))
      if (step.kind === 'summary') {
        const { profile } = validateProfile(answers), plan = buildPlan(profile, exercises)
        const add = <K extends keyof HTMLElementTagNameMap>(parent: HTMLElement, tag: K, text: string) => { const el = document.createElement(tag); el.textContent = text; parent.append(el); return el }
        const names = plan.days[0].exercises.slice(0, 3).map(item => exercises[item.id].name)
        add(content, 'p', `Plan preview: ${plan.days.length} ${plan.days.length === 1 ? 'day' : 'days'} a week, ${plan.days.map(day => Math.round(day.totalSeconds / 60)).join(', ')} min. Day 1 starts with ${names.join(', ')}.`)
        for (const warning of plan.warnings) add(content, 'p', warning).className = 'onboarding-warning'
        for (const key of Object.keys(profile) as Field[]) {
          const row = add(content, 'div', ''); row.className = 'onboarding-row'
          add(row, 'span', `${labels[key]}: ${shown(key, profile[key])}`)
          const edit = add(row, 'button', 'Edit'); edit.type = 'button'; edit.setAttribute('aria-label', `Edit ${labels[key]}`)
          edit.onclick = () => { returning = true; current = stepFor(key); render() }
        }
      }
      const actions = document.createElement('footer'); actions.className = 'onboarding-actions'; panel.append(actions)
      const button = (text: string, fn: () => void, primary = false) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = text; if (primary) b.className = 'primary'; b.onclick = fn; actions.append(b) }
      submit = () => step.id === 'review' ? confirm() : leave()
      if (index > 0 || returning) button('Back', () => {
        read()
        if (returning) revert(before) // the review must not be left holding a value it cannot show
        current = returning ? 'review' : steps[index - 1].id; render()
      })
      // Skip never blocks: it keeps what is valid and defaults the rest.
      if (step.optional) button('Skip', () => { read(); revert(PROFILE_DEFAULTS); advance() })
      if (mode === 'first' && index === 0 && !returning) button('Use defaults', () => finish(validateProfile(answers).profile))
      button(step.id === 'review' ? 'Confirm profile' : 'Continue', () => submit(), true)
      heading.focus()
      function read() { for (const input of content.querySelectorAll<HTMLInputElement>('[data-field]')) (answers as Record<string, unknown>)[input.dataset.field!] = input.validity.badInput ? NaN : input.value === '' ? null : input.type === 'number' ? Number(input.value) : input.value }
      function revert(source: Profile) { for (const key of Object.keys(validateProfile(answers).errors) as Field[]) if (step.fields.includes(key)) (answers as Record<Field, unknown>)[key] = clone(source[key]) }
      function leave() {
        read()
        const invalid = Object.entries(validateProfile(answers).errors).filter(([key]) => step.fields.includes(key as Field))
        errors.replaceChildren()
        for (const input of content.querySelectorAll('[data-field]')) { input.removeAttribute('aria-invalid'); input.removeAttribute('aria-describedby') }
        for (const [key, text] of invalid) {
          const message = document.createElement('p'); message.id = `onboarding-error-${key}`; message.textContent = `${labels[key as Field]}: ${text}`; errors.append(message)
          const input = content.querySelector(`[data-field="${key}"]`); input?.setAttribute('aria-invalid', 'true'); input?.setAttribute('aria-describedby', message.id)
        }
        if (invalid.length) { content.querySelector<HTMLElement>('[aria-invalid]')?.focus(); return }
        advance()
      }
      function advance() {
        const next = returning ? 'review' : steps[index + 1].id
        if (mode === 'first') {
          const safeAnswers: Partial<Profile> = { ...answers }
          for (const key of steps.find(item => item.id === 'about')!.fields) delete safeAnswers[key]
          onCheckpoint({ step: next, answers: safeAnswers })
        }
        current = next; render()
      }
      function confirm() { const { profile, errors: invalid } = validateProfile(answers); if (Object.keys(invalid).length) { errors.textContent = Object.values(invalid).join(' '); return } finish(profile) }
    }
    render()
  })
}
