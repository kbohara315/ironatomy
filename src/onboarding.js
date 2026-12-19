import { PROFILE_FIELDS, PROFILE_DEFAULTS, validateProfile, STEP_ORDER } from './library.js'
import { buildPlan } from './recommendations.js'
import { exercises } from './exercises.js'

const steps = [
  { id: 'body', title: 'Who are you training as?', kind: 'single', fields: ['body'] },
  { id: 'level', title: 'What is your experience?', kind: 'single', fields: ['level'] },
  { id: 'goal', title: 'What is your main goal?', kind: 'single', fields: ['goal'] },
  { id: 'focus', title: 'What do you want to focus on?', kind: 'multi', fields: ['focus'], optional: true },
  { id: 'gear', title: 'What equipment do you have?', kind: 'select', fields: ['gear'], optional: true },
  { id: 'schedule', title: 'Set your schedule', kind: 'numbers', fields: ['days', 'minutes'] },
  { id: 'about', title: 'A little about you', kind: 'form', fields: ['age', 'heightCm', 'weightKg', 'injuries'], optional: true },
  { id: 'review', title: 'Your training profile', kind: 'summary', fields: [] },
]

const labels = { days: 'Days per week', minutes: 'Minutes per workout', age: 'Age', heightCm: 'Height (cm)', weightKg: 'Weight (kg)', injuries: 'Injury notes' }
const clone = value => structuredClone(value)

export async function runOnboarding({ mode = 'first', state = {}, onCheckpoint = () => {} }) {
  const previousFocus = document.activeElement
  const answers = { ...PROFILE_DEFAULTS, ...(mode === 'edit' ? state.profile || {} : state.draft?.answers || {}) }
  let current = mode === 'first' && state.draft?.step ? state.draft.step : 'body'
  const overlay = document.createElement('dialog')
  overlay.className = 'onboarding-overlay'
  overlay.setAttribute('aria-modal', 'true'); overlay.setAttribute('aria-label', 'Training profile setup')
  const panel = document.createElement('section'); panel.className = 'onboarding-panel'
  overlay.append(panel); document.body.append(overlay); overlay.showModal()

  return new Promise(resolve => {
    let done = false
    const finish = value => { if (done) return; done = true; overlay.close(); overlay.remove(); previousFocus?.focus?.(); resolve(value) }
    // Tab past the last (or before the first) control would leave the page for the browser UI; wrap instead.
    overlay.addEventListener('keydown', event => {
      if (event.key !== 'Tab') return
      const items = [...overlay.querySelectorAll('input, textarea, button')].filter(el => !el.disabled)
      if (!items.length) return
      const first = items[0], last = items.at(-1)
      if (event.shiftKey && (document.activeElement === first || document.activeElement === overlay.querySelector('h1'))) { event.preventDefault(); last.focus() }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
    })
    overlay.addEventListener('cancel', event => { event.preventDefault(); if (mode === 'edit') finish(null) })
    const render = () => {
      const index = steps.findIndex(step => step.id === current), step = steps[index]
      panel.replaceChildren()
      const top = document.createElement('div'); top.className = 'onboarding-top'
      const progress = document.createElement('p'); progress.className = 'onboarding-progress'; progress.setAttribute('aria-label', `Step ${Math.min(index + 1, 7)} of 7`); progress.textContent = step.id === 'review' ? 'Review' : `Step ${index + 1} of 7`
      top.append(progress)
      if (mode === 'edit') { const close = document.createElement('button'); close.type = 'button'; close.textContent = 'Cancel'; close.onclick = () => finish(null); top.append(close) }
      panel.append(top)
      const heading = document.createElement('h1'); heading.tabIndex = -1; heading.textContent = step.title; panel.append(heading)
      const errors = document.createElement('div'); errors.className = 'onboarding-errors'; errors.setAttribute('aria-live', 'polite'); errors.setAttribute('role', 'status'); panel.append(errors)
      const content = document.createElement('div'); content.className = `onboarding-content${step.id === 'gear' ? ' onboarding-gear' : ''}`; panel.append(content)
      if (step.id === 'about') { const privacy = document.createElement('p'); privacy.className = 'onboarding-privacy'; privacy.textContent = 'Injury notes are stored unencrypted in this browser. You can delete them via Profile.'; content.append(privacy) }
      const field = (key, kind = 'number') => {
        const meta = PROFILE_FIELDS[key], wrap = document.createElement('label'); wrap.className = 'onboarding-field'; wrap.append(document.createTextNode(labels[key] || key))
        let input = document.createElement('input'); input.type = kind
        if (meta.min != null) input.min = meta.min; if (meta.max != null) input.max = meta.max; if (meta.step != null) input.step = meta.step
        input.value = answers[key] ?? ''; input.dataset.field = key
        if (key === 'injuries') { input = document.createElement('textarea'); input.maxLength = meta.max; input.value = answers[key] ?? ''; input.dataset.field = key }
        wrap.append(input); content.append(wrap)
      }
      if (['single', 'select', 'multi'].includes(step.kind)) {
        const key = step.fields[0], meta = PROFILE_FIELDS[key]
        for (const option of meta.options) {
          const label = document.createElement('label'); label.className = 'onboarding-option'
          const input = document.createElement('input'); input.type = step.kind === 'multi' ? 'checkbox' : 'radio'; input.name = key; input.value = option.value
          input.checked = step.kind === 'multi' ? answers[key].includes(option.value) : answers[key] === option.value
          input.onchange = () => { if (step.kind === 'multi') answers[key] = [...content.querySelectorAll('input:checked')].map(el => el.value); else answers[key] = option.value }
          label.append(input, document.createTextNode(option.label)); content.append(label)
        }
      }
      if (step.kind === 'numbers') step.fields.forEach(key => field(key))
      if (step.kind === 'form') step.fields.forEach(key => field(key, key === 'injuries' ? 'text' : 'number'))
      if (step.kind === 'summary') {
        const { profile } = validateProfile(answers), plan = buildPlan(profile, exercises)
        for (const key of Object.keys(profile)) { const row = document.createElement('p'); row.textContent = `${labels[key] || key}: ${Array.isArray(profile[key]) ? profile[key].join(', ') || 'None' : profile[key] ?? 'Not provided'} `; const edit = document.createElement('button'); edit.type = 'button'; edit.textContent = 'Edit'; edit.onclick = () => { current = ['days','minutes'].includes(key) ? 'schedule' : ['age','heightCm','weightKg','injuries'].includes(key) ? 'about' : key; render() }; row.append(edit); content.append(row) }
        const preview = document.createElement('p'); const first = plan.days[0]; const names = first.exercises.slice(0, 3).map(item => exercises[item.id].name); preview.textContent = `Plan preview: ${plan.days.length} days · ${plan.days.map(day => Math.round(day.totalSeconds / 60)).join(', ')} minutes per session · ${names.join(', ')}${plan.warnings.length ? ` · ${plan.warnings.length} warning${plan.warnings.length === 1 ? '' : 's'}` : ''}`; content.append(preview)
      }
      const actions = document.createElement('footer'); actions.className = 'onboarding-actions'; panel.append(actions)
      const button = (text, fn, primary = false) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = text; if (primary) b.className = 'primary'; b.onclick = fn; actions.append(b) }
      if (index > 0) button('Back', () => { read(); current = steps[index - 1].id; render() })
      if (step.optional) button('Skip', () => { step.fields.forEach(key => answers[key] = clone(PROFILE_DEFAULTS[key])); leave(true) })
      if (mode === 'first' && index === 0) button('Use defaults', () => finish(clone(PROFILE_DEFAULTS)))
      button(step.id === 'review' ? 'Confirm profile' : 'Continue', () => step.id === 'review' ? confirm() : leave(), true)
      heading.focus()
      function read() { for (const input of content.querySelectorAll('[data-field]')) answers[input.dataset.field] = input.value === '' ? null : input.type === 'number' ? Number(input.value) : input.value }
      function leave(skipped) {
        if (!skipped) read() // a skipped step keeps its defaults instead of rereading the typed values
        const result = validateProfile(answers)
        const relevant = Object.fromEntries(Object.entries(result.errors).filter(([key]) => step.fields.includes(key)))
        if (Object.keys(relevant).length) { errors.textContent = Object.values(relevant).join(' '); return }
        if (mode === 'first') {
          const safeAnswers = { ...answers }
          for (const key of steps.find(item => item.id === 'about').fields) delete safeAnswers[key]
          onCheckpoint({ step: steps[index + 1].id, answers: safeAnswers })
        }
        current = steps[index + 1].id; render()
      }
      function confirm() { const { profile, errors: invalid } = validateProfile(answers); if (Object.keys(invalid).length) { errors.textContent = Object.values(invalid).join(' '); return } finish(profile) }
    }
    render()
  })
}
