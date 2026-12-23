import { exercises } from './exercises.ts'
import { nextDay, lastSession, daysAgo, whenText } from './history.ts'
import './plan.css'
import { lastSets, setText, toUnit } from './training.ts'
import type { HistoryEntry, Plan, PlanItem, Profile, SetLog, Settings } from './types.ts'

type Result = { type: 'close' } | { type: 'edit' } | { type: 'view'; id: string } | { type: 'start'; day: number }

const PHASES = { compound: 'Main lift', secondary: 'Accessory', isolation: 'Isolation', core: 'Core', conditioning: 'Conditioning' }
const count = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`
const minutes = (seconds: number) => Math.round(seconds / 60)
// "60 kg × 10, 10, 9" while the weight stays the same, else every set in full.
function setsText(sets: SetLog[], item: PlanItem, unit: Settings['unit']) {
  const done = sets.filter(([, amount]) => amount > 0), kg = done[0]?.[0]
  if (done.length < 2 || done.some(set => set[0] !== kg)) return done.map(set => setText(set, item, unit)).join(', ')
  return `${kg === null ? '' : `${toUnit(kg, unit)} ${unit} × `}${done.map(set => set[1]).join(', ')}${item.holdSeconds ? ' s' : kg === null ? ' reps' : ''}`
}

export function openPlan({ plan, profile, history = [], unit = 'kg' }: { plan: Plan; profile?: Profile | null; history?: HistoryEntry[]; unit?: Settings['unit'] }): Promise<Result> {
  const previousFocus = document.activeElement as HTMLElement | null
  const dialog = document.createElement('dialog')
  dialog.className = 'plan-dialog'
  dialog.setAttribute('aria-label', 'My plan')
  const panel = document.createElement('section'); panel.className = 'plan-panel'
  dialog.append(panel); document.body.append(dialog); dialog.showModal()

  return new Promise(resolve => {
    let done = false, selected = nextDay(plan, history)
    const finish = (result: Result) => { if (done) return; done = true; dialog.close(); dialog.remove(); previousFocus?.focus?.(); resolve(result) }
    dialog.addEventListener('keydown', event => {
      if (event.key !== 'Tab') return
      const items = [...dialog.querySelectorAll<HTMLElement & { disabled?: boolean }>('button, summary')].filter(el => !el.disabled && el.tabIndex >= 0)
      if (!items.length) return
      const first = items[0], last = items.at(-1)!
      if (event.shiftKey && (document.activeElement === first || document.activeElement === panel.querySelector('h1'))) { event.preventDefault(); last.focus() }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
    })
    dialog.addEventListener('cancel', event => { event.preventDefault(); finish({ type: 'close' }) })
    dialog.addEventListener('close', () => finish({ type: 'close' })) // a back gesture may close it without a cancel event
    const button = (text: string, action: () => void, cls = '') => { const b = document.createElement('button'); b.type = 'button'; b.textContent = text; if (cls) b.className = cls; b.onclick = action; return b }
    const element = (tag: string, text: string, cls?: string) => { const el = document.createElement(tag); el.textContent = text; if (cls) el.className = cls; return el }
    const header = document.createElement('header'); header.className = 'plan-header'
    const title = document.createElement('div'), heading = element('h1', 'My plan'); heading.tabIndex = -1
    title.append(heading, element('p', `${count(plan.days.length, 'day')} · ${plan.days.reduce((n, d) => n + minutes(d.totalSeconds), 0)} min per week`))
    if (history.length) title.append(element('p', `${count(history.filter(entry => daysAgo(entry.at) < 7).length, 'session')} done in the last 7 days`))
    header.append(title, button('Edit profile', () => finish({ type: 'edit' }), 'plan-secondary'), button('Close', () => finish({ type: 'close' })))
    const tabs = document.createElement('div'); tabs.className = 'plan-tabs'; tabs.setAttribute('role', 'tablist'); tabs.setAttribute('aria-label', 'Workout days')
    const content = document.createElement('div'); content.className = 'plan-content'; content.id = 'plan-day'; content.setAttribute('role', 'tabpanel')
    // Only the panel is rebuilt, so focus stays on the tab and a screen reader is not sent back to the heading.
    const select = (i: number) => {
      selected = i
      ;[...tabs.children as HTMLCollectionOf<HTMLElement>].forEach((tab, n) => { tab.setAttribute('aria-selected', String(n === i)); tab.tabIndex = n === i ? 0 : -1 })
      content.setAttribute('aria-labelledby', `plan-tab-${i}`)
      render()
      content.scrollTop = 0
      tabs.children[i].scrollIntoView({ inline: 'nearest', block: 'nearest' })
    }
    plan.days.forEach((day, i) => {
      const tab = button(day.label, () => select(i), 'plan-tab'); tab.id = `plan-tab-${i}`; tab.setAttribute('role', 'tab'); tab.setAttribute('aria-controls', 'plan-day')
      tabs.append(tab)
    })
    tabs.onkeydown = event => {
      const n = plan.days.length, next = { ArrowRight: (selected + 1) % n, ArrowLeft: (selected + n - 1) % n, Home: 0, End: n - 1 }[event.key]
      if (next === undefined) return
      event.preventDefault(); select(next); (tabs.children[next] as HTMLElement).focus()
    }
    const footer = document.createElement('footer'); footer.className = 'plan-footer'; footer.append(button('Start workout', () => finish({ type: 'start', day: selected }), 'plan-primary'))
    panel.append(header, tabs, content, footer)
    const render = () => {
      content.replaceChildren()
      const day = plan.days[selected], last = lastSession(plan, history, selected)
      content.append(element('p', `${minutes(day.totalSeconds)} min · ${count(day.exercises.length, 'exercise')}`, 'plan-duration'),
        element('p', `Includes a ${minutes(day.warmupSeconds)} min warm-up and ${minutes(day.cooldownSeconds)} min cool-down`, 'plan-note'))
      if (last) content.append(element('p', `Last done ${whenText(last.at)}`, 'plan-note'))
      const list = document.createElement('ol'); list.className = 'plan-cards'; list.setAttribute('role', 'list') // Safari drops the role with the list style
      day.exercises.forEach(item => { const exercise = exercises[item.id]; if (!exercise) return
        const card = document.createElement('li'), image = document.createElement('img'), name = document.createElement('h2'); name.textContent = exercise.name
        image.alt = ''; image.loading = 'lazy'; image.width = image.height = 72; image.src = `thumbs/${item.id}.webp`; card.append(image, name)
        const area = document.createElement('p'); area.className = 'plan-area'; area.textContent = `${exercise.area} · ${PHASES[item.phase] ?? item.phase}`; card.append(area)
        const rx = document.createElement('p'); rx.className = 'plan-rx'; rx.textContent = item.holdSeconds ? `${item.sets} × ${item.holdSeconds} s hold${item.perSide ? ', per side' : ''}` : `${item.sets} × ${item.reps![0]}–${item.reps![1]} reps${item.perSide ? ', per side' : ''}`; card.append(rx)
        const before = setsText(lastSets(history, item.id) ?? [], item, unit)
        card.append(element('p', `Rest ${item.restSeconds} s${before && ` · Last time ${before}`}`))
        const details = document.createElement('details'), summary = document.createElement('summary'); summary.textContent = 'How to do it'; details.append(summary); const steps = document.createElement('ol'); exercise.steps.forEach(text => { const li = document.createElement('li'); li.textContent = text; steps.append(li) }); details.append(steps); card.append(details)
        const view = button('View in 3D', () => finish({ type: 'view', id: item.id }), 'plan-secondary'); view.setAttribute('aria-label', `View ${exercise.name} in 3D`); card.append(view); list.append(card)
      }); content.append(list)
      if (plan.warnings.length) { const warningList = document.createElement('ul'); warningList.className = 'plan-warnings'; plan.warnings.forEach(text => { const li = document.createElement('li'); li.textContent = text; warningList.append(li) }); content.append(warningList) }
      content.append(element('p', 'General guidance, not medical advice. If you have an injury or condition, check with a professional first.', 'plan-disclaimer'))
    }
    select(selected)
    heading.focus()
  })
}
