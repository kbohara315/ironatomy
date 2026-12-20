import { exercises } from './exercises.js'
import './plan.css'

export function openPlan({ plan, profile }) {
  const previousFocus = document.activeElement
  const dialog = document.createElement('dialog')
  dialog.className = 'plan-dialog'
  dialog.setAttribute('aria-label', 'My plan')
  const panel = document.createElement('section'); panel.className = 'plan-panel'
  dialog.append(panel); document.body.append(dialog); dialog.showModal()

  return new Promise(resolve => {
    let done = false, selected = 0
    const finish = result => { if (done) return; done = true; dialog.close(); dialog.remove(); previousFocus?.focus?.(); resolve(result) }
    dialog.addEventListener('keydown', event => {
      if (event.key !== 'Tab') return
      const items = [...dialog.querySelectorAll('button, summary')].filter(el => !el.disabled)
      if (!items.length) return
      const first = items[0], last = items.at(-1)
      if (event.shiftKey && (document.activeElement === first || document.activeElement === panel.querySelector('h1'))) { event.preventDefault(); last.focus() }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
    })
    dialog.addEventListener('cancel', event => { event.preventDefault(); finish({ type: 'close' }) })
    const button = (text, action, cls = '') => { const b = document.createElement('button'); b.type = 'button'; b.textContent = text; if (cls) b.className = cls; b.onclick = action; return b }
    const render = () => {
      panel.replaceChildren()
      const header = document.createElement('header'); header.className = 'plan-header'
      const title = document.createElement('div'), heading = document.createElement('h1'); heading.textContent = 'My plan'; heading.tabIndex = -1
      const summary = document.createElement('p'); summary.textContent = `${plan.days.length} days · ${plan.days.reduce((n, d) => n + d.totalSeconds, 0) / 60 | 0} min per week`; title.append(heading, summary)
      header.append(title, button('Close', () => finish({ type: 'close' }))); panel.append(header)
      const tabs = document.createElement('div'); tabs.className = 'plan-tabs'; tabs.setAttribute('role', 'tablist'); tabs.setAttribute('aria-label', 'Workout days')
      plan.days.forEach((day, i) => { const tab = button(day.label, () => { selected = i; render(); const t = dialog.querySelector(`#plan-tab-${i}`); t.focus(); t.scrollIntoView({ inline: 'nearest', block: 'nearest' }) }, 'plan-tab'); tab.id = `plan-tab-${i}`; tab.setAttribute('role','tab'); tab.setAttribute('aria-selected', String(selected === i)); tab.tabIndex = selected === i ? 0 : -1; tab.setAttribute('aria-controls','plan-day'); tab.onkeydown = event => { let next = selected; if (event.key === 'ArrowRight') next = (selected + 1) % plan.days.length; else if (event.key === 'ArrowLeft') next = (selected + plan.days.length - 1) % plan.days.length; else return; event.preventDefault(); selected = next; render(); const t = dialog.querySelector(`#plan-tab-${next}`); t.focus(); t.scrollIntoView({ inline: 'nearest', block: 'nearest' }) }; tabs.append(tab) })
      panel.append(tabs)
      const day = plan.days[selected], content = document.createElement('main'); content.className = 'plan-content'; content.id = 'plan-day'; content.setAttribute('role','tabpanel'); content.setAttribute('aria-labelledby', `plan-tab-${selected}`)
      const duration = document.createElement('p'); duration.className = 'plan-duration'; duration.textContent = `${day.totalSeconds / 60 | 0} min · ${day.exercises.length} exercises`; content.append(duration)
      const list = document.createElement('ol'); list.className = 'plan-cards'
      day.exercises.forEach(item => { const exercise = exercises[item.id]; if (!exercise) return
        const card = document.createElement('li'), name = document.createElement('h2'); name.textContent = exercise.name; card.append(name)
        const area = document.createElement('p'); area.className = 'plan-area'; area.textContent = exercise.area; card.append(area)
        const rx = document.createElement('p'); rx.className = 'plan-rx'; rx.textContent = item.holdSeconds ? `${item.sets} x ${item.holdSeconds} s hold${item.perSide ? ', per side' : ''}` : `${item.sets} x ${item.reps[0]}-${item.reps[1]} reps${item.perSide ? ', per side' : ''}`; card.append(rx)
        const prescription = document.createElement('p'); prescription.textContent = `Rest ${item.restSeconds} s · ${item.phase}`; card.append(prescription)
        const details = document.createElement('details'), summary = document.createElement('summary'); summary.textContent = 'How to do it'; details.append(summary); const steps = document.createElement('ol'); exercise.steps.forEach(text => { const li = document.createElement('li'); li.textContent = text; steps.append(li) }); details.append(steps); card.append(details)
        card.append(button('View in 3D', () => finish({ type: 'view', id: item.id }), 'plan-secondary')); list.append(card)
      }); content.append(list)
      if (plan.warnings.length) { const warningList = document.createElement('ul'); warningList.className = 'plan-warnings'; plan.warnings.forEach(text => { const li = document.createElement('li'); li.textContent = text; warningList.append(li) }); content.append(warningList) }
      const disclaimer = document.createElement('p'); disclaimer.className = 'plan-disclaimer'; disclaimer.textContent = 'General guidance, not medical advice. If you have an injury or condition, check with a professional first.'; content.append(disclaimer); panel.append(content)
      const footer = document.createElement('footer'); footer.className = 'plan-footer'; footer.append(button('Edit profile', () => finish({ type: 'edit' }), 'plan-secondary'), button('Start workout', () => finish({ type: 'start', day: selected }), 'plan-primary')); panel.append(footer)
      heading.focus()
    }
    render()
  })
}
