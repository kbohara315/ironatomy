// A small yes-or-no dialog in the app's own style. Resolves false when dismissed.
import { bindPersistentLayer } from '@ui-sdk/core'

export function ask({ title, text, yes, no }: { title: string; text: string; yes: string; no: string }): Promise<boolean> {
  const previousFocus = document.activeElement as HTMLElement | null
  const dialog = document.createElement('dialog'), panel = document.createElement('div')
  const heading = document.createElement('h2'), body = document.createElement('p'), actions = document.createElement('footer')
  dialog.className = 'ask'
  dialog.setAttribute('role', 'alertdialog')
  dialog.setAttribute('aria-labelledby', 'ask-title'); dialog.setAttribute('aria-describedby', 'ask-text')
  heading.id = 'ask-title'; heading.textContent = title
  body.id = 'ask-text'; body.textContent = text
  const button = (label: string, value: string) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = label; b.onclick = () => dialog.close(value); return b }
  const safe = button(no, ''), sure = button(yes, 'yes')
  safe.autofocus = true; sure.className = 'primary'
  actions.append(safe, sure); panel.append(heading, body, actions); dialog.append(panel); document.body.append(dialog)
  const release = bindPersistentLayer(dialog) // a ui-dialog below would take a press in here as one outside itself
  dialog.onclick = event => { if (event.target === dialog) dialog.close('') } // the panel fills the dialog, so this is the backdrop
  dialog.onkeydown = event => {
    event.stopPropagation() // Escape must not reach the dialog below, nor other keys the page's shortcuts
    if (event.key === 'Escape') { event.preventDefault(); dialog.close('') }
  }
  dialog.showModal()
  return new Promise(resolve => {
    dialog.onclose = () => { release(); dialog.remove(); previousFocus?.focus?.(); resolve(dialog.returnValue === 'yes') }
  })
}
