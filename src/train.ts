// The Train tab: today's session, the running workout and its summary.
import { createElement, Minus, Plus } from 'lucide'
import { muscles } from './catalog.ts'
import { exercises } from './exercises.ts'
import { whenText } from './history.ts'
import { WEEK_TARGET, fromUnit, lastSets, sessionsThisWeek, setText, suggest, takesWeight, toUnit, volume, weeklySets } from './training.ts'
import { isComplete, latestSet, loggedItems } from './workout.ts'
import type { Plan, PlanDay, SavedState, SetLog, Settings, Workout, WorkoutItem } from './types.ts'

export interface TrainActions {
  setup(): void // build or resume the profile
  openPlan(): void
  start(day: number): void
  map(kind: 'today' | 'week'): void // what the idle body shows
  log(entry: SetLog): void
  skipRest(): void
  addRest(seconds: number): void
  undo(): void
  alternatives(): WorkoutItem[]
  swap(item: WorkoutItem): void
  finish(): void // ends the session and keeps its sets; the summary follows
  discard(): void // leaves a session without logged sets
  close(): void // leaves the summary
  holdStart(): void // unlock audio from the user's tap
  holdCue(): void
}
export interface TrainView {
  saved: SavedState
  plan: Plan | null // null without a profile
  day: number // the plan day that is due
  map: 'today' | 'week'
  ready: boolean // the body has loaded
}

type Unit = Settings['unit']
type Child = Node | string
type Field = 'weight' | 'amount'

const MAX_KG = 1000, MAX_AMOUNT = 3600
const SETTLE = 500 // ms in which a tap was still aimed at what the button said before
export const holdCueOnTime = (now: number, at: number) => now >= at && now - at <= 5000
export const heldSeconds = (now: number, readyAt: number, target: number) => Math.max(0, Math.min(target, Math.floor((now - readyAt) / 1000)))

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className = '', ...children: Child[]) => {
  const node = document.createElement(tag)
  if (className) node.className = className
  node.append(...children)
  return node
}
const thumb = (id: string) => {
  const image = el('img')
  image.alt = ''; image.loading = 'lazy'; image.width = image.height = 56; image.src = `thumbs/${id}.webp`
  return image
}
const dots = (total: number, filled: number, fresh = false) => {
  const row = el('span', 'train-dots', ...Array.from({ length:total }, (_, i) => el('i', i >= filled ? '' : fresh && i === filled - 1 ? 'on new' : 'on')))
  row.ariaHidden = 'true'
  return row
}

const count = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`
const minutes = (seconds: number) => `${Math.max(1, Math.round(seconds / 60))} min`
const nameOf = (id: string) => exercises[id]?.name ?? id
const number = (n: number) => String(+n.toFixed(2))
const weightText = (kg: number, unit: Unit) => `${number(toUnit(kg, unit))} ${unit}`
const amountText = (amount: number, item: WorkoutItem) => item.holdSeconds ? `${amount} s` : count(amount, 'rep')
const targetText = ({ reps, holdSeconds, perSide }: WorkoutItem) =>
  `${holdSeconds ? `${holdSeconds} s hold` : `${[...new Set(reps)].join('–')} reps`}${perSide ? ' per side' : ''}`

// null means left empty, undefined that it is not a usable number.
function parse(text: string, max: number) {
  const clean = text.trim().replace(',', '.')
  if (!clean) return null
  const value = Number(clean)
  return value >= 0 ? Math.min(value, max) : undefined
}

const setKey = (w: Workout, unit: Unit, index = w.index, set = w.set) => [w.startedAt, index, set, w.exercises[index]?.id, unit].join()

const best = (sets: SetLog[]) => sets.filter(([kg, amount]) => kg !== null || amount)
  .reduce<SetLog | null>((top, set) => !top || (set[0] ?? -1) > (top[0] ?? -1) || set[0] === top[0] && set[1] > top[1] ? set : top, null)

function upFrom(now: SetLog, sets: SetLog[] | null, item: WorkoutItem, unit: Unit) {
  const before = sets && best(sets)
  if (!before) return ''
  if (now[0] !== null && before[0] !== null && now[0] > before[0]) return `up from ${weightText(before[0], unit)}`
  return now[0] === before[0] && before[1] && now[1] > before[1] ? `up from ${amountText(before[1], item)}` : ''
}

function spoken(w: Workout | null) {
  if (!w) return ''
  if (isComplete(w)) return `Workout complete, ${count(w.done ?? 0, 'set')}`
  const item = w.exercises[w.index], next = w.exercises[w.index + 1]
  if (w.restEndsAt !== null) return `Set ${w.set} done. Rest ${item.restSeconds} seconds. Next: ${w.set < item.sets ? `set ${w.set + 1} of ${item.sets}` : next ? nameOf(next.id) : 'finish'}`
  return `${nameOf(item.id)}, ${w.set < item.sets ? `set ${w.set + 1} of ${item.sets}, ${targetText(item)}` : 'all sets done'}`
}

export function createTrain(root: HTMLElement, actions: TrainActions, live: HTMLElement): { render(view: TrainView): void; countdown(secondsLeft: number, total: number): void } {
  const content = el('div', 'train-view')
  root.replaceChildren(content)

  let view: TrainView, signature = '', stage = ''
  let panel: 'end' | 'swap' | null = null
  let typed: { key: string } & Partial<Record<Field, string>> = { key:'' } // what the steppers hold, so that a redraw keeps it
  let meaning = '', settledAt = 0
  let announced: string | undefined
  let before: Workout | null = null, fresh = false // fresh: a set was logged since the last draw
  let timer: HTMLElement | null = null, bar: HTMLElement | null = null
  let hold: { key: string; readyAt: number; endsAt: number; target: number; phase: 'ready' | 'holding' | 'done' } | null = null
  let holdInterval: ReturnType<typeof setInterval> | null = null, holdSettled = 0
  let holdLabel: HTMLElement | null = null, holdClock: HTMLElement | null = null, holdButton: HTMLButtonElement | null = null
  let mapChoice: HTMLElementTagNameMap['ui-segmented-control'] | null = null

  // A second tap, a held key or a tap aimed at the previous state must not log, skip or undo.
  const guarded = (action: () => void) => (event: MouseEvent) => { if (event.detail <= 1 && performance.now() >= settledAt) action() }
  const button = (key: string, className: string, action: (event: MouseEvent) => void, ...children: Child[]) => {
    const node = el('button', className, ...children)
    node.type = 'button'; node.dataset.key = key; node.onclick = action
    return node
  }
  const primary = (text: string, action: () => void) => button('primary', 'train-primary', guarded(action), text)
  const quiet = (key: string, text: string, action: (event: MouseEvent) => void) => button(key, 'train-quiet', action, text)
  const focus = (key: string) => {
    const node = content.querySelector<HTMLElement>(`[data-key="${key}"]`)
    node?.focus({ preventScroll:true })
    return node
  }
  function cancelHold() {
    if (holdInterval !== null) clearInterval(holdInterval)
    holdInterval = null; hold = null
    holdLabel = holdClock = holdButton = null
  }
  const open = (next: typeof panel, target: string) => { if (next) cancelHold(); panel = next; draw(); focus(target) }

  function updateHold(now = Date.now()) {
    if (!hold) return
    if (hold.phase === 'ready' && now >= hold.readyAt) {
      hold.phase = 'holding'
      if (now < hold.endsAt && holdCueOnTime(now, hold.readyAt)) actions.holdCue() // woken after the end: only the end counts
      live.textContent = 'Hold started.'
    }
    if (hold.phase === 'holding' && now >= hold.endsAt) {
      if (holdCueOnTime(now, hold.endsAt)) actions.holdCue()
      hold.phase = 'done'
      if (holdInterval !== null) clearInterval(holdInterval)
      holdInterval = null
      live.textContent = 'Hold complete.'
      if (holdButton) holdButton.textContent = 'Start hold'
      holdSettled = performance.now() + SETTLE // a tap aimed at Stop must not start another hold
    }
    if (holdLabel && holdClock) {
      const ready = hold.phase === 'ready', done = hold.phase === 'done'
      const left = done ? 0 : Math.max(0, Math.ceil(((ready ? hold.readyAt : hold.endsAt) - now) / 1000))
      holdLabel.textContent = ready ? 'Get ready' : done ? 'Complete' : 'Hold'
      holdClock.textContent = `${left / 60 | 0}:${String(left % 60).padStart(2, '0')}`
    }
  }
  function startHold(key: string, target: number) {
    cancelHold()
    actions.holdStart()
    typed.amount = String(target)
    const readyAt = Date.now() + 5000
    hold = { key, readyAt, endsAt:readyAt + target * 1000, target, phase:'ready' }
    draw()
    live.textContent = 'Get ready.'
    holdInterval = setInterval(() => updateHold(), 200)
  }
  function stopHold(now = Date.now()) {
    if (!hold) return
    updateHold(now)
    if (!hold || hold.phase === 'done') return
    if (hold.phase === 'ready') { cancelHold(); draw(); live.textContent = 'Hold cancelled.'; return } // nothing was held yet
    const seconds = heldSeconds(now, hold.readyAt, hold.target)
    typed.amount = String(seconds)
    cancelHold()
    draw()
    live.textContent = `Hold stopped at ${count(seconds, 'second')}.`
  }

  // A. No profile
  function pitchView() {
    return [
      el('h2', '', 'Train with a plan'),
      el('p', '', 'Get a weekly plan that fits your level, time and equipment. Log your sets, and the muscles you train fill in on the body.'),
      primary(view.saved.draft ? 'Finish my setup' : 'Build my plan', actions.setup),
      el('p', 'train-note', 'Takes about a minute. Nothing leaves this browser.'),
      ...recentSessions(),
    ]
  }

  // B. A plan, no workout
  function idleView(day: PlanDay) {
    const goal = view.plan!.days.length, done = sessionsThisWeek(view.saved.history)
    const start = primary('Start workout', () => actions.start(view.day))
    start.disabled = !view.ready
    const preview = el('ul', 'train-preview', ...day.exercises.map(({ id }) => el('li', '', thumb(id), el('span', '', nameOf(id)))))
    preview.dataset.drawerNoDrag = ''
    return [
      el('div', 'train-row', el('h2', '', 'Today'), el('span', 'train-goal', dots(goal, done), `${done} of ${goal} in 7 days`)),
      el('p', '', el('strong', '', day.label), ` · ${minutes(day.totalSeconds)} · ${count(day.exercises.length, 'exercise')}`),
      preview,
      el('div', 'train-row', start, button('plan', 'train-secondary', actions.openPlan, 'Full plan')),
      ...muscleMap(),
      ...recentSessions(),
    ]
  }

  function muscleMap() {
    const sets = weeklySets(view.saved.history)
    const trained = Object.entries(sets).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1])
    const missing = Object.keys(muscles).filter(id => !sets[id]).map(id => muscles[id][0])
    const choice = mapChoice = el('ui-segmented-control', '', ...([['today', 'Today'], ['week', 'Last 7 days']] as const).map(([value, text]) => {
      const item = el('ui-segmented-control-item', '', text)
      item.setAttribute('value', value); item.dataset.key = `map-${value}`
      return item
    }))
    choice.setAttribute('aria-label', 'Muscle map'); choice.setAttribute('default-value', view.map)
    choice.addEventListener('valuechange', event => {
      const { value } = event.detail
      if ((value === 'today' || value === 'week') && value !== view.map) actions.map(value)
    })
    const rows = trained.slice(0, 8).map(([id, n]) => {
      const track = el('span', 'train-track', el('i'))
      track.ariaHidden = 'true'; track.style.setProperty('--fill', String(Math.min(1, n / WEEK_TARGET)))
      return el('li', '', el('span', '', muscles[id]?.[0] ?? id), track, el('span', '', `${number(n)} of ${WEEK_TARGET}`))
    })
    return [
      el('div', 'train-row', el('h2', '', 'Muscle map'), choice),
      ...rows.length ? [el('p', 'train-note', 'Sets per muscle in the last 7 days'), el('ul', 'train-muscles', ...rows)] : [],
      el('p', 'train-note', !rows.length ? 'No sets logged in the last 7 days.'
        : [trained.length > 8 && `${count(trained.length - 8, 'more muscle')} with fewer sets.`, missing.length && `Not trained in 7 days: ${missing.join(', ')}.`].filter(Boolean).join(' ')),
    ]
  }

  function recentSessions() {
    const { history, settings:{ unit } } = view.saved
    if (!history.length) return []
    return [el('h2', '', 'Recent sessions'), el('ul', 'train-lines', ...history.slice(0, 5).map(entry =>
      el('li', '', el('strong', '', entry.label), el('span', '', [whenText(entry.at), count(entry.sets, 'set'), volumeText(volume(entry), unit)].filter(Boolean).join(' · ')))))]
  }
  const volumeText = (kg: number, unit: Unit) => kg > 0 && `${Math.round(toUnit(kg, unit)).toLocaleString('en-GB')} ${unit}`

  // C. Running, not resting
  function setView(w: Workout) {
    const item = w.exercises[w.index], next = w.exercises[w.index + 1], { unit } = view.saved.settings
    const finished = w.set >= item.sets
    const top = [
      el('div', 'train-row', el('h2', 'train-headline', finished ? item.sets === 1 ? 'Set done' : `All ${item.sets} sets done` : `Set ${w.set + 1} of ${item.sets}`, ' ', el('span', '', targetText(item))), dots(item.sets, w.set, fresh)),
    ]
    const upNext = [el('p', 'train-note', `Exercise ${w.index + 1} of ${w.exercises.length}${next ? ` · Up next: ${nameOf(next.id)}` : ''}`)]
    if (finished) {
      const unfinished = w.exercises.slice(0, w.index).filter(x => (x.logged ?? 0) < x.sets)
      return [
        ...top,
        ...!next && unfinished.length ? [el('p', '', `Not finished: ${unfinished.map(x => nameOf(x.id)).join(', ')}`)] : [],
        ...controls(w, next ? primary('Next exercise', () => actions.log([null, 0])) : primary('Finish workout', actions.finish)),
        ...upNext,
      ]
    }

    const { entry, last, raised } = suggest(item, w.set, view.saved.history, unit), weighted = takesWeight(item.id)
    const key = setKey(w, unit)
    if (typed.key !== key) typed = { key }
    const mine = typed, maxWeight = toUnit(MAX_KG, unit)
    const read = (field: Field, max: number) => mine[field] === undefined ? undefined : parse(mine[field], max)
    const current = (): SetLog => {
      const weight = read('weight', maxWeight), amount = read('amount', MAX_AMOUNT)
      return [
        !weighted ? null : weight === undefined ? entry[0] : weight === null ? null : Math.min(MAX_KG, fromUnit(weight, unit)),
        amount === undefined ? entry[1] : Math.round(amount ?? 0),
      ]
    }
    const amountLabel = `${item.holdSeconds ? 'Seconds' : 'Reps'}${item.perSide ? ' per side' : ''}`
    const captions = [
      last ? `Last time ${setText(last, item, unit)}` : weighted && entry[0] === null && 'First time: start light',
      raised === 'weight' && entry[0] !== null ? `Try ${weightText(entry[0], unit)}` : raised === 'reps' && `Try ${amountText(entry[1], item)}`,
    ].filter(text => text !== false)
    const holdControls = item.holdSeconds !== null ? (() => {
      const active = hold?.key === key && hold.phase !== 'done'
      const row = el('div', 'train-hold')
      if (hold?.key === key) {
        holdLabel = el('span', 'train-hold-label')
        holdClock = el('strong', 'train-timer')
        holdClock.role = 'timer'
        row.append(el('div', 'train-hold-countdown', holdLabel, holdClock))
      } else holdLabel = holdClock = null
      holdButton = button('hold', 'train-secondary', guarded(() => { if (performance.now() >= holdSettled) hold?.key === key && hold.phase !== 'done' ? stopHold() : startHold(key, current()[1] || entry[1]) }), active ? 'Stop' : 'Start hold')
      row.append(holdButton)
      return row
    })() : null
    return [
      ...top,
      el('div', 'train-steppers',
        ...weighted ? [stepper(mine, 'weight', `Weight in ${unit}`, unit, entry[0] === null ? '' : number(toUnit(entry[0], unit)), unit === 'kg' ? 2.5 : 5, maxWeight)] : [],
        stepper(mine, 'amount', amountLabel, amountLabel.toLowerCase(), String(entry[1]), item.holdSeconds ? 5 : 1, MAX_AMOUNT)),
      ...captions.length ? [el('p', 'train-note', captions.join(' · '))] : [],
      ...(holdControls ? [holdControls] : []),
      ...controls(w, primary('Done', () => { cancelHold(); actions.log(current()) })),
      ...upNext,
    ]
  }

  function stepper(mine: typeof typed, field: Field, label: string, suffix: string, prefilled: string, step: number, max: number) {
    const input = el('input'), whole = field === 'amount'
    const show = (value: number) => input.value = mine[field] = number(whole ? Math.round(value) : value)
    input.type = 'text'; input.inputMode = whole ? 'numeric' : 'decimal'; input.enterKeyHint = 'done'; input.autocomplete = 'off'
    input.dataset.key = field; input.ariaLabel = label; input.placeholder = '0'; input.value = mine[field] ?? prefilled
    input.onfocus = () => input.select()
    input.oninput = () => { mine[field] = input.value }
    input.onchange = () => { // show what Done would log
      const value = parse(input.value, max)
      if (typeof value === 'number') show(value)
      else input.value = mine[field] = value === null ? '' : prefilled
    }
    input.onkeydown = event => { if (event.key === 'Enter') { event.preventDefault(); focus('primary') } }
    const change = (by: number) => {
      show(Math.max(0, Math.min(max, (parse(input.value, max) ?? 0) + by)))
      live.textContent = `${input.value} ${suffix}`
    }
    const less = button(`${field}-less`, 'train-step', () => change(-step), createElement(Minus)), more = button(`${field}-more`, 'train-step', () => change(step), createElement(Plus))
    less.ariaLabel = `${label}: ${step} less`; more.ariaLabel = `${label}: ${step} more`
    const row = el('div', 'train-stepper', less, el('label', '', input, el('span', '', suffix)), more)
    row.dataset.drawerNoDrag = ''
    return row
  }

  // The main button with the quiet ones below it. Asking to end takes their place.
  function controls(w: Workout, ...main: Child[]) {
    const end = quiet('end', 'End workout', () => w.done ? open('end', 'keep') : (cancelHold(), actions.discard()))
    if (panel === 'end') return [
      el('p', '', `Save ${count(w.done ?? 0, 'set')} and end?`),
      el('div', 'train-row train-confirm', button('keep', 'train-secondary', () => open(null, 'end'), 'Keep going'), button('save', 'train-primary', guarded(actions.finish), 'Save and end')),
    ]
    return [
      el('div', 'train-row', ...main),
      el('div', 'train-row train-quiets',
        ...w.restEndsAt === null && latestSet(w) ? [undo(w)] : [],
        ...w.set === 0 ? [quiet('swap', 'Swap', () => open('swap', 'cancel'))] : [],
        ...w.set < w.exercises[w.index].sets || w.index < w.exercises.length - 1 ? [end] : []), // else Finish workout already does it
    ]
  }

  function undo(w: Workout) {
    const node = quiet('undo', 'Undo', guarded(() => {
      const { index, set, entry } = latestSet(w)!, { unit } = view.saved.settings
      // The steppers start from what was taken back, so that a typo is quick to fix.
      if (entry) typed = { key:setKey(w, unit, index, set - 1), weight:entry[0] === null ? '' : number(toUnit(entry[0], unit)), amount:String(entry[1]) }
      actions.undo()
    }))
    node.ariaLabel = 'Undo last set'
    return node
  }

  function swapView(w: Workout) {
    const items = actions.alternatives()
    return [
      el('div', 'train-row', el('h2', '', `Swap ${nameOf(w.exercises[w.index].id)}`), quiet('cancel', 'Cancel', () => open(null, 'swap'))),
      ...items.length ? [el('ul', 'train-swaps', ...items.map(item =>
        el('li', '', button(`swap-${item.id}`, 'train-next', guarded(() => { panel = null; actions.swap(item) }), thumb(item.id), el('span', '', el('strong', '', nameOf(item.id)), targetText(item))))))]
        : [el('p', '', 'No other exercise fits your equipment.')],
    ]
  }

  // D. Resting
  function restView(w: Workout) {
    const item = w.exercises[w.index], next = w.exercises[w.index + 1], logged = latestSet(w)!
    const { entry } = logged
    timer = el('strong', 'train-timer'); timer.role = 'timer'
    bar = el('i')
    const track = el('span', 'train-track', bar)
    track.ariaHidden = 'true'
    const skip = primary('Skip rest', actions.skipRest)
    skip.classList.add('train-soft')
    return [
      el('div', 'train-row', el('p', 'train-logged', `Set ${logged.set} done${entry && (entry[0] !== null || entry[1]) ? `: ${setText(entry, item, view.saved.settings.unit)}` : ''}`), dots(item.sets, w.set, fresh), undo(w)),
      timer, track,
      w.set < item.sets || !next ? el('p', 'train-note', `Next: set ${w.set + 1} of ${item.sets}, ${targetText(item)}`)
        : el('div', 'train-next', thumb(next.id), el('span', '', el('strong', '', `Next: ${nameOf(next.id)}`), `${count(next.sets, 'set')}, ${targetText(next)}`)),
      ...controls(w, button('more-rest', 'train-secondary', () => actions.addRest(15), '+15 s'), skip),
    ]
  }

  // E. Complete
  function summaryView(w: Workout) {
    const { history, settings:{ unit } } = view.saved, done = w.done ?? 0
    const stat = (value: string, label: string) => el('li', '', el('strong', '', value), label)
    const kg = volume({ items:loggedItems(w) })
    return [
      el('h2', 'train-headline', 'Workout complete ', el('span', '', w.label)),
      el('ul', 'train-stats',
        ...done && history[0] ? [stat(String(Math.max(1, Math.round(history[0].seconds / 60))), 'min')] : [],
        stat(String(done), done === 1 ? 'set' : 'sets'),
        ...kg > 0 ? [stat(Math.round(toUnit(kg, unit)).toLocaleString('en-GB'), `${unit} lifted`)] : []),
      primary('Close', actions.close),
      el('ul', 'train-lines', ...w.exercises.flatMap(item => {
        const sets = item.log?.length || item.logged
        if (!sets) return []
        const top = best(item.log ?? [])
        // history[0] is this session.
        return [el('li', '', el('strong', '', nameOf(item.id)), el('span', '', [count(sets, 'set'), top && `best ${setText(top, item, unit)}`, top && upFrom(top, lastSets(history.slice(1), item.id), item, unit)].filter(Boolean).join(' · ')))]
      })),
    ]
  }

  function currentView() {
    const w = view.saved.workout, day = view.plan?.days[view.day]
    if (!w) return day ? idleView(day) : pitchView()
    if (isComplete(w)) return summaryView(w)
    if (panel === 'swap') return swapView(w)
    return w.restEndsAt === null ? setView(w) : restView(w)
  }

  function draw() {
    const w = view.saved.workout, running = w && !isComplete(w), resting = w?.restEndsAt != null
    if (!running || panel === 'swap' && (w.set || resting) || panel === 'end' && !w.done) panel = null
    const holdKey = running && !resting && panel === null && w.set < w.exercises[w.index].sets
      ? setKey(w, view.saved.settings.unit) : null
    if (hold && hold.key !== holdKey) cancelHold()
    fresh = !!w && before?.startedAt === w.startedAt && (w.done ?? 0) > (before.done ?? 0)
    before = w
    timer = bar = mapChoice = null
    holdLabel = holdClock = holdButton = null

    const focused = root.contains(document.activeElement) ? document.activeElement as HTMLElement : null
    const caret = focused instanceof HTMLInputElement && [focused.selectionStart, focused.selectionEnd] as const
    const key = focused?.dataset.key
    content.replaceChildren(...currentView())

    const main = content.querySelector('[data-key=primary]')
    const nextMeaning = [main?.textContent, panel, resting, w && setKey(w, 'kg')].join()
    if (nextMeaning !== meaning) { meaning = nextMeaning; settledAt = performance.now() + SETTLE }
    const nextStage = [w?.startedAt, w?.index, resting, panel === 'swap'].join()
    if (nextStage !== stage) { stage = nextStage; root.scrollTop = 0 }

    if (focused) {
      const target = key ? focus(key) : null
      if (!target) focus('primary')
      else if (caret && target instanceof HTMLInputElement) target.setSelectionRange(...caret)
    }
    if (resting && running) countdown(Math.max(0, (w.restEndsAt! - Date.now()) / 1000), w.exercises[w.index].restSeconds)
    const message = spoken(w)
    if (announced !== undefined && message !== announced) live.textContent = message
    announced = message
    updateHold()
  }

  function countdown(secondsLeft: number, total: number) {
    if (!timer || !bar) return
    const left = Math.max(0, Math.ceil(secondsLeft)), text = `${left / 60 | 0}:${String(left % 60).padStart(2, '0')}`
    if (timer.textContent !== text) timer.textContent = text
    bar.style.setProperty('--fill', String(Math.max(0, Math.min(1, secondsLeft / (total || 1)))))
  }

  // A held Enter repeats the click; only the steppers may repeat.
  root.addEventListener('keydown', event => {
    if (event.repeat && event.key === 'Enter' && !(event.target as Element).closest('.train-step')) event.preventDefault()
  })

  return {
    render(next) {
      view = next
      const { workout, history, settings, draft } = view.saved
      // Nothing is rebuilt under a finger or an open keyboard unless something shown has changed. The date is for "yesterday".
      const now = JSON.stringify([workout, history, settings.unit, !draft, view.plan, view.day, view.ready, new Date().toDateString()])
      if (now !== signature) { signature = now; draw() }
      else if (mapChoice && mapChoice.value !== view.map) mapChoice.value = view.map
    },
    countdown,
  }
}
