import { PROFILE_FIELDS, PROFILE_DEFAULTS, validateProfile } from './library.ts'
import { buildPlan } from './recommendations.ts'
import { exercises } from './exercises.ts'
import type { Draft, Profile } from './types.ts'

type Field = keyof Profile
type Step = { id: string; title: string; hint?: string; kind: 'single' | 'multi' | 'numbers' | 'form' | 'summary'; fields: Field[] }
type Meta = { options?: { value: string; label: string }[]; min?: number; max?: number; step?: number }
type Options = { mode?: 'first' | 'edit'; state?: { profile?: Partial<Profile> | null; draft?: Draft | null }; onCheckpoint?: (draft: Draft) => void }

// 'about' follows the review: only its rows lead there.
const steps: Step[] = [
  { id: 'goal', title: 'What is your main goal?', kind: 'single', fields: ['goal'] },
  { id: 'level', title: 'How much experience do you have?', kind: 'single', fields: ['level'] },
  { id: 'gear', title: 'What equipment do you have?', kind: 'single', fields: ['gear'] },
  { id: 'schedule', title: 'How often and how long?', kind: 'numbers', fields: ['days', 'minutes'] },
  { id: 'focus', title: 'What do you want to focus on?', hint: 'Optional. Leave it empty to train everything evenly.', kind: 'multi', fields: ['focus'] },
  { id: 'body', title: 'Which body do you want to see?', kind: 'single', fields: ['body'] },
  { id: 'review', title: 'Your training profile', kind: 'summary', fields: [] },
  { id: 'about', title: 'A little about you', hint: 'Injury notes are stored unencrypted in this browser. Reset profile deletes them.', kind: 'form', fields: ['age', 'heightCm', 'weightKg', 'injuries'] },
]
const REVIEW = steps.findIndex(step => step.id === 'review'), about = steps.find(step => step.id === 'about')!.fields
const COMMON_GEAR = ['', 'Dumbbells', 'Barbell', 'Kettlebell', 'Resistance band', 'Bodyweight', 'Machine', 'Cable machine']
const QUICK = { days: [1, 2, 3, 4, 5, 6, 7], minutes: [15, 30, 45, 60, 90] }

const labels = { goal: 'Goal', level: 'Experience', gear: 'Equipment', days: 'Days per week', minutes: 'Minutes per workout', focus: 'Focus', body: 'Body', age: 'Age', heightCm: 'Height (cm)', weightKg: 'Weight (kg)', injuries: 'Injury notes' } satisfies Record<Field, string>
const clone = <T>(value: T) => structuredClone(value)
const stepFor = (key: Field) => steps.find(step => step.fields.includes(key))!.id
const shown = (key: Field, value: Profile[Field]) => {
  const name = (option: unknown) => (PROFILE_FIELDS[key] as Meta).options!.find(item => item.value === option)?.label ?? option
  if (Array.isArray(value)) return value.map(name).join(', ') || 'None'
  return String((PROFILE_FIELDS[key] as Meta).options ? name(value) : value ?? 'Not provided')
}

export async function runOnboarding({ mode = 'first', state = {}, onCheckpoint = () => {} }: Options): Promise<Profile | null> {
  const previousFocus = document.activeElement as HTMLElement | null
  const answers = { ...PROFILE_DEFAULTS, ...state.profile, ...(mode === 'first' && state.draft?.answers) }
  const resumed = state.draft?.step === 'about' ? 'review' : state.draft?.step // drafts from when it was a numbered step
  let current = mode === 'edit' ? 'review' : resumed ?? steps[0].id
  const overlay = document.createElement('dialog')
  overlay.className = 'onboarding-overlay'
  overlay.setAttribute('aria-label', 'Training profile setup')
  const panel = document.createElement('section'); panel.className = 'onboarding-panel'
  overlay.append(panel); document.body.append(overlay); overlay.showModal()

  return new Promise(resolve => {
    let done = false, submit: () => void, beat: ReturnType<typeof setTimeout> | undefined
    let edited: Field | null = null // the review row that opened this step
    const finish = (value: Profile | null) => { if (done) return; done = true; clearTimeout(beat); overlay.close(); overlay.remove(); previousFocus?.focus?.(); resolve(value) }
    for (const type of ['pointerdown', 'keydown', 'wheel']) overlay.addEventListener(type, () => clearTimeout(beat), { capture: true, passive: true })
    // Tab past the last (or before the first) control would leave the page for the browser UI; wrap instead.
    overlay.addEventListener('keydown', event => {
      if (event.key === 'Enter' && ['number', 'radio', 'checkbox'].includes((event.target as HTMLInputElement).type) && !event.repeat) { event.preventDefault(); submit(); return }
      if (event.key !== 'Tab') return
      const items = [...overlay.querySelectorAll<HTMLInputElement>('input, textarea, button')].filter(el => !el.disabled && (el.type !== 'radio' || el.checked))
      const first = items[0], last = items.at(-1)!
      if (event.shiftKey && (document.activeElement === first || document.activeElement === overlay.querySelector('h1'))) { event.preventDefault(); last.focus() }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
    })
    overlay.addEventListener('cancel', event => { event.preventDefault(); finish(null) })
    overlay.addEventListener('close', () => finish(null)) // a back gesture may close it without a cancel event
    const element = <K extends keyof HTMLElementTagNameMap>(parent: HTMLElement, tag: K, className = '', text = '') => { const el = document.createElement(tag); el.className = className; el.textContent = text; parent.append(el); return el }
    const button = (parent: HTMLElement, text: string, fn: () => void, className = '') => { const b = element(parent, 'button', className, text); b.type = 'button'; b.onclick = fn; return b }
    const render = () => {
      clearTimeout(beat)
      const index = steps.findIndex(step => step.id === current), step = steps[index], opened = performance.now()
      panel.replaceChildren()
      const before = clone(answers), returned = step.id === 'review' ? edited : null
      if (step.id === 'review') edited = null
      const top = element(panel, 'div', 'onboarding-top')
      const progress = element(top, 'p', 'onboarding-progress', step.id === 'review' ? 'Review' : edited ? 'Edit' : `${index + 1} of ${REVIEW}`); progress.id = 'onboarding-progress'
      button(top, 'Cancel', () => finish(null))
      if (mode === 'first' && !edited) {
        const bar = element(panel, 'div', 'onboarding-bar'); bar.setAttribute('aria-hidden', 'true')
        for (let i = 0; i < REVIEW; i++) element(bar, 'i', i <= index ? 'done' : '')
      }
      const heading = element(panel, 'h1', '', step.title); heading.id = 'onboarding-title'; heading.tabIndex = -1; heading.setAttribute('aria-describedby', 'onboarding-progress onboarding-hint')
      if (step.hint) element(panel, 'p', 'onboarding-hint', step.hint).id = 'onboarding-hint'
      const errors = element(panel, 'div', 'onboarding-errors'); errors.setAttribute('role', 'status')
      const content = element(panel, 'div', 'onboarding-content')

      const group = (parent: HTMLElement, className: string, name: string, role = 'radiogroup') => { const el = element(parent, 'div', className); el.setAttribute('role', role); el.setAttribute('aria-labelledby', name); return el }
      const option = (parent: HTMLElement, name: string, label: string, checked: boolean, change: (input: HTMLInputElement) => void, type = 'radio') => {
        const wrap = element(parent, 'label', 'onboarding-option'), input = element(wrap, 'input'); input.type = type; input.name = name; input.checked = checked
        input.onchange = () => change(input); wrap.append(label)
        return { wrap, input }
      }
      const field = (parent: HTMLElement, key: Field) => {
        const meta: Meta = PROFILE_FIELDS[key], input = element(parent, key === 'injuries' ? 'textarea' : 'input')
        if (input instanceof HTMLTextAreaElement) input.maxLength = meta.max!
        else { input.type = 'number'; input.inputMode = key === 'weightKg' || key === 'heightCm' ? 'decimal' : 'numeric'; input.min = `${meta.min}`; input.max = `${meta.max}`; input.step = `${meta.step ?? 1}` }
        input.value = `${answers[key] ?? ''}`; input.dataset.field = key
        return input
      }
      if (step.kind === 'single') {
        const key = step.fields[0], all = (PROFILE_FIELDS[key] as Meta).options!, list = group(content, 'onboarding-options', heading.id)
        const add = ({ value, label }: { value: string; label: string }) => {
          const { wrap, input } = option(list, key, label, answers[key] === value, () => { (answers as Record<Field, unknown>)[key] = value })
          wrap.onclick = event => {
            if (!event.detail) return // the keyboard, or the click a label passes on to its input
            if (event.timeStamp - opened < 250) return event.preventDefault() // the second tap of a double tap on the step before
            clearTimeout(beat); beat = setTimeout(() => submit(), 180)
          }
          return input
        }
        const first = key === 'gear' ? COMMON_GEAR.map(value => all.find(item => item.value === value)!) : all, rest = all.filter(item => !first.includes(item))
        list.classList.toggle('onboarding-grid', key === 'gear')
        first.forEach(add)
        if (rest.some(item => item.value === answers[key])) rest.forEach(add)
        else if (rest.length) { const more = button(content, 'More equipment', () => { more.remove(); rest.map(add)[0].focus() }, 'onboarding-more') }
      }
      if (step.kind === 'multi') {
        const list = group(content, 'onboarding-options onboarding-grid', heading.id, 'group')
        for (const { value, label } of PROFILE_FIELDS.focus.options)
          option(list, 'focus', label, answers.focus.includes(value), input => { answers.focus = input.checked ? [...answers.focus, value] : answers.focus.filter(item => item !== value) }, 'checkbox')
      }
      if (step.kind === 'numbers') for (const key of ['days', 'minutes'] as const) {
        const box = element(content, 'div', 'onboarding-number'), name = element(box, 'label', '', labels[key]); name.id = `onboarding-${key}-label`; name.htmlFor = `onboarding-${key}`
        const stepper = element(box, 'div', 'onboarding-stepper')
        const nudge = (up: boolean) => { if (up) input.stepUp(); else input.stepDown(); sync(); said.textContent = `${labels[key]}: ${input.value}` }
        button(stepper, '−', () => nudge(false)).setAttribute('aria-label', `Fewer ${key}`)
        const input = field(stepper, key) as HTMLInputElement; input.id = `onboarding-${key}`
        button(stepper, '+', () => nudge(true)).setAttribute('aria-label', `More ${key}`)
        const said = element(box, 'p', 'sr'); said.setAttribute('role', 'status') // the buttons change a field that is not in focus
        const quick = group(box, 'onboarding-quick', name.id)
        const choices = QUICK[key].map(value => ({ value, input: option(quick, `quick-${key}`, `${value}`, false, () => { input.value = `${value}` }).input }))
        const sync = () => { for (const choice of choices) choice.input.checked = input.valueAsNumber === choice.value }
        input.oninput = sync; sync()
      }
      if (step.kind === 'form') for (const key of step.fields) { const wrap = element(content, 'label', 'onboarding-field', labels[key]); field(wrap, key) }
      if (step.kind === 'summary') {
        const { profile } = validateProfile(answers), plan = buildPlan(profile, exercises)
        const names = plan.days[0].exercises.slice(0, 3).map(item => exercises[item.id].name)
        element(content, 'p', 'onboarding-preview', `${plan.days.length} ${plan.days.length === 1 ? 'day' : 'days'} a week, about ${Math.max(...plan.days.map(day => Math.round(day.totalSeconds / 60)))} min each. Day 1 starts with ${names.join(', ')}.`)
        for (const warning of plan.warnings) element(content, 'p', 'onboarding-warning', warning)
        const rows = element(content, 'div', 'onboarding-rows')
        for (const key of Object.keys(labels) as Field[]) {
          if (mode === 'first' && about.includes(key) && profile[key] == null) continue
          const row = button(rows, '', () => { edited = key; current = stepFor(key); render() }, 'onboarding-row'); row.dataset.row = key
          element(row, 'span', '', labels[key]); row.append(' '); element(row, 'strong', '', shown(key, profile[key])); row.append(' '); element(row, 'span', 'onboarding-edit', 'Edit')
        }
      }
      const actions = element(panel, 'footer', 'onboarding-actions')
      submit = () => step.id === 'review' ? confirm() : leave()
      if (edited || mode === 'first' && index > 0) button(actions, 'Back', () => {
        read()
        if (edited) Object.assign(answers, before) // Back from an edit leaves the answer as it was
        current = edited ? 'review' : steps[index - 1].id; render()
      })
      if (mode === 'first' && index === 0 && !edited) button(actions, 'Use defaults', () => finish(validateProfile(answers).profile))
      button(actions, step.id !== 'review' ? edited ? 'Done' : 'Continue' : mode === 'first' ? 'Create my plan' : 'Save', () => submit(), 'primary')
      ;(returned && content.querySelector<HTMLElement>(`[data-row=${returned}]`) || heading).focus()
      function read() { for (const input of content.querySelectorAll<HTMLInputElement>('[data-field]')) (answers as Record<string, unknown>)[input.dataset.field!] = input.validity.badInput ? NaN : input.value === '' ? null : input.type === 'number' ? Number(input.value) : input.value }
      function leave() {
        read()
        const invalid = Object.entries(validateProfile(answers).errors).filter(([key]) => step.fields.includes(key as Field))
        errors.replaceChildren()
        for (const input of content.querySelectorAll('[data-field]')) { input.removeAttribute('aria-invalid'); input.removeAttribute('aria-describedby') }
        for (const [key, text] of invalid) {
          element(errors, 'p', '', `${labels[key as Field]}: ${text}`).id = `onboarding-error-${key}`
          const input = content.querySelector(`[data-field="${key}"]`); input?.setAttribute('aria-invalid', 'true'); input?.setAttribute('aria-describedby', `onboarding-error-${key}`)
        }
        if (invalid.length) { content.querySelector<HTMLElement>('[aria-invalid]')?.focus(); return }
        advance()
      }
      function advance() {
        const next = edited ? 'review' : steps[index + 1].id
        if (mode === 'first') {
          const safeAnswers: Partial<Profile> = { ...answers }
          for (const key of about) delete safeAnswers[key]
          onCheckpoint({ step: next, answers: safeAnswers })
        }
        current = next; render()
      }
      function confirm() { const { profile, errors: invalid } = validateProfile(answers); if (Object.keys(invalid).length) { errors.textContent = Object.values(invalid).join(' '); return } finish(profile) }
    }
    render()
  })
}
