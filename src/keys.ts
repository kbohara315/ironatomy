// Keyboard shortcuts for the whole page.
export interface KeyActions { toggle(): void; step(direction: 1 | -1): void; view(name: 'front' | 'side' | 'back'): void; search(): void }

// These handle the same keys themselves, or take text.
const busy = 'input, textarea, select, [contenteditable], [role=slider], [role=tablist], [role=tab], [role=radiogroup], [role=radio], [role=combobox], [role^=menu], ui-segmented-control'
const open = 'dialog[open], :is(ui-dialog-content, ui-alert-dialog-content, ui-popover-content, ui-menu-content, ui-select-content)[data-open]'

export function bindKeys(actions: KeyActions): void {
  const shortcuts: Record<string, () => void> = {
    ' ': actions.toggle, ArrowLeft: () => actions.step(-1), ArrowRight: () => actions.step(1),
    1: () => actions.view('front'), 2: () => actions.view('side'), 3: () => actions.view('back'), '/': actions.search,
  }
  document.addEventListener('keydown', event => {
    const { key, target } = event, run = Object.hasOwn(shortcuts, key) && shortcuts[key]
    // Some layouts need Shift to type a digit or a slash.
    if (!run || event.defaultPrevented || event.repeat || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey && (key === ' ' || key.length > 1)) return
    if (target instanceof Element && target.closest(key === ' ' ? `${busy}, button, summary, a, [role=button]` : busy) || document.querySelector(open)) return
    event.preventDefault() // a slash must not be typed into the search it opens, nor Space scroll
    run()
  })
}
