import '@ui-sdk/web/drawer'
import '@ui-sdk/web/segmented-control'
import '@ui-sdk/web/slider'
import '@ui-sdk/web/tabs'
import '@ui-sdk/web/toggle'
import '@ui-sdk/web/menu'
import '@ui-sdk/web/dialog'
import '@ui-sdk/web/select'
import '@ui-sdk/web/combobox'
import { toast } from '@ui-sdk/web/toast'
import { createElement, Play, Pause, SkipBack, SkipForward, Repeat, Ellipsis, Search, X, ChevronDown } from 'lucide'
import { muscles, names } from './catalog.ts'
import { exercises, groups, searchScore } from './exercises.ts'
import { equipment, idFromHash, load, remember, save, sections } from './library.ts'
import { buildPlan, recommend } from './recommendations.ts'
import { endRest, historyEntry, isComplete, logSet, move, startWorkout, tick as tickWorkout } from './workout.ts'
import type { Body, CameraView, Layer, Plan, Profile, SavedState, Workout } from './types.ts'
let saveFailureShown = false, saveFailureToast: string | undefined
const saveState = (state: SavedState) => {
  const ok = save(state)
  if (!ok && !saveFailureShown) saveFailureToast = toast('Changes could not be saved in this browser.', { duration: Infinity })
  else if (ok && saveFailureShown) toast.dismiss(saveFailureToast) // guarded: dismiss(undefined) closes every toast
  saveFailureShown = !ok
  return ok
}
const $ = <E extends HTMLElement = HTMLElement>(selector: string) => document.querySelector<E>(selector)!
// The app cannot start without these imports; a promise that never settles stops the module here.
const halt = (text: string) => (error: unknown) => { failed(error, text); return new Promise<never>(() => {}) }
// Another tab may write while the imports below load, before the storage listener exists.
let missed = false
const miss = (e: StorageEvent) => { if (e.key === 'ironatomy') missed = true }
addEventListener('storage', miss)
let saved = load()
let completedFirstSetup = false
// Fetched while the wizard is up, so the app opens promptly after it; a failure still surfaces at the await below.
const lazy = Promise.all([import('./clips/index.ts'), import('./model.ts'), import('./viewer.ts')])
lazy.catch(() => {})
if (saved.setup) {
  const { runOnboarding } = await import('./onboarding.ts').catch(halt('Setup failed to load.'))
  const profile = await runOnboarding({ mode:'first', state:saved, onCheckpoint:draft => saveState({ ...load(), draft }) })
  if (profile) {
    completedFirstSetup = true
    const fresh = load() // other tabs may have written while the wizard was open
    const area = recommend(profile, exercises).defaultArea ?? fresh.area
    saved = { ...fresh, profile, draft:null, body:profile.body, gear:profile.gear, area }
    saveState(saved)
  }
}
const [{ clips }, { loadModel }, { createViewer }] = await lazy.catch(halt('Anatomy failed to load.'))
removeEventListener('storage', miss)
if (missed) saved = { ...saved, ...fromStorage() }

const icons = { play:Play, prev:SkipBack, next:SkipForward, repeat:Repeat, more:Ellipsis, search:Search, close:X, down:ChevronDown }
document.querySelectorAll<HTMLElement>('[data-icon]').forEach(i => i.replaceWith(createElement(icons[i.dataset.icon as keyof typeof icons])))

type UI = HTMLElementTagNameMap
const [drawer, stage, play, scrub, results, views, layers, areas, bodies] =
  ['ui-drawer', '#stage', '#play', '#scrub', '#results', '#views', '#layers', '#areas', '#body'].map($) as
  [UI['ui-drawer'], HTMLElement, HTMLButtonElement, UI['ui-slider'], HTMLElement, UI['ui-segmented-control'], UI['ui-segmented-control'], UI['ui-toggle-group'], UI['ui-segmented-control']]
const wide = matchMedia('(min-width: 821px), (orientation: landscape) and (max-height: 520px)')
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
const PAGE = 40
// Opens on the link, else a recent exercise, then the selected area's first exercise.
const firstInArea = (name: string | null, equipmentFilter = saved.gear) => Object.values(groups[name!] ?? {}).flat().find(id => !equipmentFilter || exercises[id].equipment.includes(equipmentFilter)) ?? Object.values(groups[name!] ?? {}).flat()[0]
const openedOnLink = !!idFromHash(location.hash) // choose() rewrites the hash, so remember the incoming link now
// Reloading keeps the workout exercise's own link in the address bar, so that one is not an explicit deep link.
const workoutId = (w: Workout | null) => w?.exercises[w.index]?.id
const linked = idFromHash(location.hash) === workoutId(saved.workout) ? null : idFromHash(location.hash)
if (saved.workout) saved = { ...saved, workout:tickWorkout(saved.workout, Date.now()) } // a rest may have ended while the app was closed
let active = linked ?? workoutId(saved.workout) ?? saved.recent.find(id => exercises[id].area === saved.area && (!saved.gear || exercises[id].equipment.includes(saved.gear))) ?? firstInArea(saved.area) ?? 'push_up'
let viewer: ReturnType<typeof createViewer> | undefined, model: Awaited<ReturnType<typeof loadModel>> | undefined, body = saved.body, wantedBody = body, selected: string | null | undefined, area = exercises[active].area, tab = area, muscle: string | null = null, gear = saved.gear, recent = saved.recent, limit = PAGE, mode: Layer = 'muscular', wanted: Layer = mode
let labels = true, loop = true, rate = 1, playing = false, demo = false, progress = 0, previous: number | null | undefined, frame: number, ids: string[] = []
let lost: string | undefined // the toast shown while the WebGL context is lost
let dialogOpen = false, drafting = false, restOver = 0, shownRestEnd: number | null = null
let planCache: Plan | undefined, planProfileKey: string, planModule: typeof import('./plan.ts') | undefined

// Sheet height and snap points depend on the safe-area insets (read from a probe element).
const probe = getComputedStyle($('#inset')), root = document.documentElement.style
let sheetHeight: number
function snaps() {
  sheetHeight = innerHeight - (wide.matches ? 0 : 56 + parseFloat(probe.paddingTop))
  root.setProperty('--h', sheetHeight + 'px')
  drawer.setAttribute('snap-points', wide.matches ? '1' : `${116 + parseFloat(probe.paddingBottom)}px,0.5,1`)
}
snaps()

function repaint() {
  const exercise = exercises[active]
  viewer?.paint(mode, exercise, selected)
  const tagged = selected ? [selected] : mode === 'skeletal' ? ['skull','ribs','femur','scapula','hip_bone'] : [...exercise.primary, ...exercise.secondary]
  viewer?.labels(labels && !demo ? tagged : [], exercise.secondary)
  $('#selection').hidden = !selected
  if (selected) {
    $('#selection strong').textContent = names[selected]
    $('#selection p').textContent = [muscles[selected]?.[2], !sections({ muscle: selected }, '').length && 'No exercise trains it yet.'].filter(Boolean).join(' ')
  }
  for (const b of $('#targets').children as HTMLCollectionOf<HTMLElement>) b.setAttribute('aria-pressed', (b.dataset.id === selected) as unknown as string) // the DOM stringifies it
}
// A muscle you tap filters the list. Playing an exercise clears the highlight but keeps the filter.
function select(id: string | null | undefined, fromList = false) {
  const before = muscle
  if (id && id === selected) id = null
  if (id) pause()
  if (id && sections({ muscle: id }, '').length) muscle = id
  else if (!id && selected === muscle) muscle = null
  selected = id
  if (muscle !== before) {
    if (!muscle) tab = area // back to where the playing exercise lives
    renderList()
    $('#chips').scrollLeft = 0
  }
  if (fromList && id) {
    muscular()
    lower()
    reset(muscles[id][3] ?? 'front')
    $<UI['ui-tabs']>('ui-tabs').value = 'list' // the tap filtered the exercises, so show them
    $('#selection button').focus()
  } else repaint()
}
function deselect() {
  selected = null
  repaint()
}
$('#targets').onclick = e => (e.target as Element).closest('button') && select((e.target as Element).closest('button')!.dataset.id, true)
$('#selection button').onclick = () => { select(null); $('canvas').focus() }
// Choosing a label rebuilds the labels, so move focus to the description.
$('#annotations').onclick = () => $('#selection button').focus()
const seconds = () => clips[active]?.duration ?? 3

function showExercise() {
  const exercise = exercises[active]
  $('#name').textContent = lost ? 'Anatomy unavailable' : exercise.name
  $('#targets').innerHTML = (['primary', 'secondary'] as const).flatMap(role => exercise[role].map(id =>
    `<button class="${role}" data-id="${id}"><strong>${muscles[id][0]}</strong><small>${role === 'primary' ? 'Primary' : 'Secondary'} · ${muscles[id][1]}</small></button>`)).join('')
  $('#steps').innerHTML = exercise.steps.map(step => `<li>${step}</li>`).join('')
}
function markCurrent() {
  results.querySelector('[aria-current]')?.removeAttribute('aria-current')
  results.querySelector(`[data-id=${active}]`)?.setAttribute('aria-current', 'true')
}

const cardTemplate = document.createElement('button')
cardTemplate.className = 'exercise-card'
cardTemplate.innerHTML = '<img loading="lazy" alt=""><span><strong></strong><small></small><small></small></span>'
function exerciseCard(id: string) {
  const { name, area, primary, equipment } = exercises[id]
  const card = cardTemplate.cloneNode(true) as HTMLButtonElement
  const [img, title, muscle, gear] = card.querySelectorAll('img, strong, small') as unknown as [HTMLImageElement, HTMLElement, HTMLElement, HTMLElement] // the template above fixes these
  card.dataset.id = id
  img.src = `thumbs/${id}.webp`
  title.textContent = name
  muscle.textContent = `${area} · ${primary.map(key => muscles[key][0]).join(', ')}`
  gear.textContent = equipment.join(' + ')
  return card
}
// At most PAGE cards per page keep the list small and instant; ids still holds every match.
function renderList(more = false) {
  if (!more) limit = PAGE
  const found = sections({ area: tab, muscle, recent }, gear)
  ids = found.flatMap(([, members]) => members)
  let room = limit
  if (!more) results.scrollTop = $('ui-drawer-content').scrollTop = 0 // before the swap, so no layout is forced; the panel itself scrolls on short screens
  results.replaceChildren(...found.flatMap(([heading, members]) => {
    const page = members.slice(0, Math.max(room, 0))
    room -= page.length
    if (!page.length) return []
    const title = document.createElement('h3')
    title.textContent = heading
    return [...heading ? [title] : [], ...page.map(exerciseCard)]
  }))
  if (!ids.length) results.textContent = gear ? `No ${tab === 'Recent' ? 'recent ' : ''}exercises here use ${gear}.` : 'Nothing here yet. Play an exercise and it will show up.'
  $('#count').textContent = ids.length ? ids.length + ' exercises' : results.textContent
  $<HTMLButtonElement>('#prev').disabled = $<HTMLButtonElement>('#next').disabled = !model || !ids.length
  if (!ids.length && gear) {
    const button = document.createElement('button')
    button.className = 'more'
    button.textContent = 'Show all equipment'
    button.onclick = () => { setGear(''); areaButton().focus() }
    results.append(button)
  }
  if (ids.length > limit) {
    const button = document.createElement('button')
    button.className = 'more'
    button.textContent = `Show ${Math.min(PAGE, ids.length - limit)} more`
    button.onclick = () => {
      const shown = limit
      limit += PAGE
      renderList(true)
      results.querySelectorAll<HTMLElement>('.exercise-card')[shown].focus()
    }
    results.append(button)
  }
  chips()
  markCurrent()
}

// Chips: muscle and equipment filters you can remove, and the body areas.
function chips() {
  const filters = { muscle: muscle && names[muscle], equip: gear }
  for (const [id, text] of Object.entries(filters)) {
    const chip = $('#' + id)
    chip.hidden = !text
    chip.firstChild!.textContent = text
    chip.setAttribute('aria-label', `Remove ${text} filter`)
  }
  (areas.firstChild as HTMLElement).hidden = !recent.length
  areas.value = muscle ? [] : [tab]
}
const areaButton = () => areas.querySelector<HTMLButtonElement>(`[value="${tab}"] button`)!
areas.replaceChildren(...['Recent', ...Object.keys(groups)].map(name => {
  const chip = document.createElement('ui-toggle')
  chip.setAttribute('value', name)
  chip.innerHTML = `<button>${name}</button>`
  return chip
}))
areas.addEventListener('valuechange', e => {
  const next = e.detail.value[0]
  if (!next || next === tab && !muscle) return
  tab = next
  if (next !== 'Recent') area = next
  muscle = null
  persist()
  deselect()
  renderList()
})
// Pass what this call changes. Another tab's change can still be queued behind the tap that led here, so the rest of the shared
// record comes from storage. saved.body is the preference, not necessarily the body shown.
function persist(own: Partial<SavedState> = {}) {
  const { workout, history:logged, profile, draft, gear:storedGear, body, setup, readOnly } = load()
  const shared = saveFailureShown || readOnly || setup === 'first' ? {} : { workout, profile, draft, gear:storedGear, body } // else storage lags behind this tab, or is empty
  // load() drops an abandoned workout and keeps its sets only in the history it returns, so take both before saving.
  if (!('workout' in own) && 'workout' in shared && saved.workout && !workout) {
    saved = { ...saved, workout:null, history:logged }
    paintWorkout()
  }
  return saveState({ ...saved, area, gear, recent, ...shared, ...own })
}
function getPlan(profile: Profile) {
  const key = JSON.stringify(profile)
  if (key !== planProfileKey) {
    planProfileKey = key
    planCache = buildPlan(profile, exercises)
  }
  return planCache!
}
// These replace the exercise on screen, which needs the body.
const onceLoaded = (action: () => void) => model ? action() : toast('The anatomy is still loading.')
// One dialog at a time, from the first lazy import until it closes. The flows call each other directly.
async function exclusive(flow: () => Promise<void>) {
  if (dialogOpen) return
  dialogOpen = true
  try { await flow() } finally { dialogOpen = false }
}
const showMyPlan = () => exclusive(planFlow)
const editProfile = () => exclusive(() => editFlow(true))
const resetProfile = () => exclusive(resetFlow)
// Retry reloads: a browser may keep a failed import failed until then.
const lazyDialog = <T>(module: Promise<T>) => module.catch(error => {
  console.error(error)
  toast('That screen failed to load.', { action: { label: 'Retry', onAction: () => location.reload() } })
  return undefined
})
async function planFlow(): Promise<void> {
  if (!saved.profile) {
    await editFlow(false)
    if (!saved.profile) return
  }
  planModule ??= await lazyDialog(import('./plan.ts'))
  const profile = saved.profile
  if (!planModule || !profile) return
  const plan = getPlan(profile)
  pause()
  const result = await planModule.openPlan({ plan, profile, history: saved.history ?? [] })
  if (result.type === 'view') choose(result.id)
  else if (result.type === 'start') beginWorkout(plan, result.day)
  else if (result.type === 'edit') await editFlow(true)
}
async function editFlow(openPlan: boolean): Promise<void> {
  const wizard = await lazyDialog(import('./onboarding.ts'))
  if (!wizard) return
  const profile = await wizard.runOnboarding({ mode:'edit', state:{ ...saved, profile:saved.profile ?? { body, gear } } }) // a migrated user has no profile yet: start from what they use now
  if (profile) { applyProfile(profile); if (openPlan) await planFlow() }
}
async function resetFlow() {
  if (!confirm('Reset your profile? Your recent exercises and logged workouts will be kept.')) return
  const wizard = await lazyDialog(import('./onboarding.ts')) // before anything is cleared
  if (!wizard) return
  setWorkout(null)
  saved = { ...saved, area, gear, recent, profile:null, draft:{ step:'body', answers:{} } } // live viewer choices; the draft makes an immediate reload resume setup
  saveState(saved)
  drafting = true
  const profile = await wizard.runOnboarding({ mode:'first', state:saved, onCheckpoint:draft => { saved = { ...saved, draft }; persist({ draft }) } })
  drafting = false
  if (profile) { applyProfile(profile); await planFlow() }
}
function paintWorkout() {
  const workout = saved.workout, bar = $('#workout')
  bar.hidden = !workout
  if (workout) {
    const item = workout.exercises[workout.index], resting = workout.restEndsAt !== null
    const set = item && `Set ${Math.min(workout.set + 1, item.sets)} of ${item.sets}`
    const logged = item && !resting && workout.set >= item.sets // revisited after all its sets
    const next = item && (workout.set < item.sets ? set.toLowerCase() : exercises[workout.exercises[workout.index + 1]?.id]?.name ?? 'finish')
    const text = (selector: string, value: string) => { const el = $(selector); if (el.textContent !== value) el.textContent = value } // live regions repeat rewritten text
    text('#workout-title', item ? `${workout.index + 1} / ${workout.exercises.length} · ${exercises[item.id].name}` : 'Workout complete')
    text('#workout-status', !item ? `${workout.done} sets logged` : resting ? `Rest, then ${next}` : logged ? item.sets === 1 ? 'Set done' : `All ${item.sets} sets done` : set)
    text('#workout-rx', !item ? '' : `${item.holdSeconds ? `${item.holdSeconds} s hold` : `${item.reps!.join('-')} reps`}${item.perSide ? ' · per side' : ''} · rest ${item.restSeconds} s`)
    text('#workout-done', !item ? 'My plan' : resting ? 'Skip rest' : logged ? 'Next' : 'Done')
    $('#workout-prev').hidden = $('#workout-next').hidden = !item // a finished workout is already in the history
    $<HTMLButtonElement>('#workout-prev').disabled = workout.index === 0
    text('#workout-next', workout.index === workout.exercises.length - 1 ? 'Finish' : 'Next')
  }
  countdown()
  keepAwake()
  cover()
}
// auto: the rest timer made the change, not a tap.
function setWorkout(next: Workout | null, auto = false) {
  const before = saved.workout
  if (next === before) return
  let history = saved.history ?? []
  // Exit and starting another workout also end this one, and its logged sets still count.
  const ended = (before && !isComplete(before) && (next?.startedAt !== before.startedAt ? before : isComplete(next!) ? next : null)) as Workout | null // false acts as null below
  if (ended?.done) history = [historyEntry(ended, Date.now()), ...history].slice(0, 100)
  saved = { ...saved, workout:next, history }
  const failing = saveFailureShown
  if (!persist({ workout:next }) && failing && ended?.done) toast('This workout could not be saved.')
  if (model && workoutId(next) && (next!.startedAt !== before?.startedAt || next!.index !== before!.index)) pick(next!.exercises[next!.index].id, 'replace', !(auto && reduced))
  paintWorkout()
}
// What tabs share. Body and area are left out: each tab keeps its own viewer choices.
function fromStorage(): Partial<SavedState> {
  const { workout, history, profile, draft, gear, recent, readOnly } = load()
  // A newer version's record: keep what this tab has in memory.
  return readOnly ? { readOnly } : { workout, history, profile, draft, gear, recent, readOnly }
}
// Another tab saved: adopt it, or this tab's next save would undo it. Nothing is written back here.
addEventListener('storage', e => {
  if (e.key !== 'ironatomy') return
  const next = fromStorage()
  saved = { ...saved, ...next, ...(drafting && { draft:saved.draft }) }
  const { gear:nextGear = gear, recent:nextRecent = recent } = next
  const geared = nextGear !== gear, played = String(nextRecent) !== String(recent)
  if (geared || played) {
    gear = nextGear
    recent = nextRecent
    picker.value = gear || 'all'
    if (geared || tab === 'Recent' && !muscle) renderList()
    else chips()
    fill()
  }
  paintWorkout()
})
function mayEndWorkout() {
  const workout = saved.workout
  return !workout?.done || isComplete(workout) || confirm(`End this workout? Your ${workout.done} logged ${workout.done === 1 ? 'set' : 'sets'} will be saved.`)
}
function beginWorkout(plan: Plan, dayIndex: number) {
  const day = plan.days[dayIndex]
  if (day?.exercises.length && mayEndWorkout()) setWorkout(startWorkout(day, dayIndex, Date.now()))
}
let restTimer: ReturnType<typeof setInterval>
function countdown() {
  clearInterval(restTimer)
  const end = saved.workout?.restEndsAt ?? null
  // However the end arrived (this timer or another tab), note a rest that ran out by itself.
  if (shownRestEnd !== null && end === null && Date.now() >= shownRestEnd) restOver = Date.now()
  shownRestEnd = end
  const show = () => {
    const left = Math.max(0, Math.ceil((end! - Date.now()) / 1000))
    $('#workout-time').textContent = end === null ? '' : `${left / 60 | 0}:${String(left % 60).padStart(2, '0')}`
  }
  show()
  if (end !== null) restTimer = setInterval(() => {
    if (Date.now() < end) return show()
    navigator.vibrate?.(300)
    setWorkout(tickWorkout(saved.workout!, Date.now()), true)
  }, 250)
}
// The screen stays on during a session. The browser drops the lock when the page hides, so it is asked for again.
let wakeLock: WakeLockSentinel | null | undefined
async function keepAwake() {
  const wanted = () => saved.workout && !isComplete(saved.workout)
  const held = () => wakeLock && !wakeLock.released
  if (!wanted()) {
    wakeLock?.release().catch(() => {})
    wakeLock = null
  } else if (!held() && document.visibilityState === 'visible') {
    try {
      const lock = await navigator.wakeLock?.request('screen')
      if (!wanted() || held()) lock?.release().catch(() => {})
      else wakeLock = lock
    } catch {} // refused, for example on low battery
  }
}
document.addEventListener('visibilitychange', keepAwake)
$('#workout-prev').onclick = () => setWorkout(move(saved.workout!, -1))
$('#workout-next').onclick = () => setWorkout(move(saved.workout!, 1))
$('#workout-done').onkeydown = e => { if (e.repeat) e.preventDefault() } // a held key must not log set after set
$('#workout-done').onclick = e => {
  const workout = saved.workout! // the button only shows during a workout
  if (e.detail > 1) return // a double tap would log the set and skip its rest
  if (workout.restEndsAt === null && Date.now() - restOver < 500) return // aimed at Skip rest as the rest ran out
  if (isComplete(workout)) {
    setWorkout(null)
    showMyPlan()
  } else setWorkout(workout.restEndsAt === null ? logSet(workout, Date.now()) : endRest(workout))
}
$('#workout-exit').onclick = () => { if (mayEndWorkout()) setWorkout(null) }
$('#plan-open').onclick = () => onceLoaded(showMyPlan)
// select() toggles a selected muscle off, which also drops the filter.
$('#muscle').onclick = () => { selected = muscle; select(muscle); areaButton().focus() }
$('#equip').onclick = () => { setGear(''); areaButton().focus() }
results.onclick = e => {
  const card = (e.target as Element).closest<HTMLElement>('.exercise-card')
  if (card) onceLoaded(() => pick(card.dataset.id!, 'push'))
}

// Equipment: remembered, and applies to areas, muscles and search.
const picker = $<UI['ui-select']>('#gear')
picker.items = [{ value: 'all', label: 'All equipment' }, ...equipment]
picker.value = gear || 'all'
picker.addEventListener('valuechange', e => setGear(e.detail.value === 'all' ? '' : e.detail.value as string))
function setGear(value: string) {
  if (value === gear) return
  gear = value
  picker.value = value || 'all'
  persist({ gear })
  renderList()
  fill()
}

// nav: 'push' adds a history entry, 'replace' swaps the current one (next and previous), none leaves it (back button).
function pick(id: string, nav?: 'push' | 'replace', run = true) {
  recent = remember(recent, id)
  choose(id, run, nav)
}
function choose(id: string, run = true, nav?: 'push' | 'replace') {
  active = id
  area = exercises[id].area
  demo = true
  muscular()
  deselect()
  const at = ids.indexOf(id)
  if (at < 0) { // outside this list, so show its body area; the equipment filter stays and may still hide it
    muscle = null
    tab = area
    renderList()
  } else if (at >= limit) {
    limit = Math.ceil((at + 1) / PAGE) * PAGE
    renderList(true)
  } else markCurrent()
  chips()
  if (nav) history[(nav + 'State') as `${typeof nav}State`](null, '', '#' + id)
  persist()
  showExercise()
  results.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest' })
  if (!muscle) areaButton().scrollIntoView({ block: 'nearest', inline: 'nearest' })
  viewer!.view('demo', id, clips[id])
  progress = 0
  if (run && !lost) start()
  else {
    seek(0)
    pause()
  }
  lower()
}
addEventListener('popstate', () => {
  const id = idFromHash(location.hash)
  if (!id) history.replaceState(null, '', '#' + active)
  else if (id !== active && model) choose(id, !reduced)
})
function step(direction: number) {
  const workout = saved.workout
  if (workout && !isComplete(workout)) { // a swipe never finishes a workout
    if (direction < 0 || workout.index < workout.exercises.length - 1) setWorkout(move(workout, direction))
    return
  }
  if (model && ids.length) pick(ids[ids.includes(active) ? (ids.indexOf(active) + direction + ids.length) % ids.length : 0], 'replace')
}
$('#prev').onclick = () => step(-1)
$('#next').onclick = () => step(1)
let swipe: PointerEvent | null | undefined // only the pointer that started it may end or cancel it
const player = $('#player')
player.onpointerdown = e => { if (e.isPrimary) swipe = (e.target as Element).closest('ui-slider, button') ? null : e }
document.addEventListener('pointerup', e => {
  if (e.pointerId !== swipe?.pointerId) return
  const x = e.clientX - swipe?.clientX!, y = e.clientY - swipe?.clientY!
  if (Math.abs(x) > Math.max(48, 2 * Math.abs(y))) step(x < 0 ? 1 : -1)
  swipe = null
})
document.addEventListener('pointercancel', e => { if (e.pointerId === swipe?.pointerId) swipe = null })

function seek(t: number) {
  progress = t
  scrub.value = Math.round(t * 1000)
  viewer?.pose(demo ? clips[active] : null, t)
}
scrub.format = value => ((value as number) / 1000 * seconds()).toFixed(1) + ' of ' + seconds() + ' seconds'
function setPlaying(on: boolean) {
  playing = on
  viewer?.playback(on)
  cancelAnimationFrame(frame)
  play.replaceChildren(createElement(on ? Pause : Play))
  play.setAttribute('aria-label', on ? 'Pause' : 'Play')
}
const pause = () => setPlaying(false)
function tick(now: number) {
  const next = progress + (now - (previous ?? now)) * rate / (seconds() * 1000)
  previous = now
  if (next >= 1 && !loop) {
    seek(1)
    return pause()
  }
  seek(next % 1)
  frame = requestAnimationFrame(tick)
}
function begin() {
  if (demo) return
  demo = true
  deselect()
  viewer!.view('demo', active, clips[active])
}
function start() {
  if (lost) return
  if (selected) deselect()
  begin()
  seek(progress === 1 ? 0 : progress)
  setPlaying(true)
  previous = null
  frame = requestAnimationFrame(tick)
}
play.onclick = () => playing ? pause() : start()
scrub.addEventListener('valuechange', e => {
  pause()
  begin()
  seek((e.detail.value as number) / 1000)
})
$('#speed').onclick = e => {
  rate = rate === 2 ? .5 : rate + .5
  ;(e.currentTarget as HTMLElement).textContent = rate + '×'
  ;(e.currentTarget as HTMLElement).setAttribute('aria-label', `Playback speed ${rate}×`)
}
$<UI['ui-toggle']>('#loop').addEventListener('pressedchange', e => { loop = e.detail.value })

type View = Parameters<ReturnType<typeof createViewer>['view']>[0]
function reset(view?: View) {
  view ??= exercises[active].upperBody && mode === 'muscular' ? 'portrait' : 'front'
  pause()
  demo = false
  repaint()
  viewer?.view(view)
  seek(0)
}
const look = (view: View) => demo ? viewer!.view(view, active, clips[active]) : viewer?.view(view)
views.addEventListener('valuechange', e => look(e.detail.value as CameraView))
// Choosing the current view again re-centres the body.
views.onclick = e => {
  const view = (e.target as Element).closest('ui-segmented-control-item')?.getAttribute('value')
  if (view && view === views.value) look(view as View)
}
// Muscular is always loaded, so this also overrides a layer that is still loading.
function muscular() {
  wanted = mode = layers.value = 'muscular'
}
async function setMode(layer: Layer): Promise<unknown> {
  wanted = layer
  try {
    await model!.need(layer)
    await model!.need(layer) // the body may have changed meanwhile
  } catch (error) {
    console.error(error)
    if (wanted !== layer) return
    wanted = layers.value = mode
    return toast('That layer failed to load.', { action: { label: 'Retry', onAction: () => setMode(layer) } })
  }
  if (wanted !== layer) return
  mode = layer
  layers.value = layer
  deselect()
  seek(progress)
}
layers.addEventListener('valuechange', e => setMode(e.detail.value as Layer))
// Each body downloads once, on first use, and stays in memory. The last choice wins; a failed one leaves the current body on screen.
const models: Partial<Record<Body, ReturnType<typeof loadModel>>> = {}
const getModel = (name: Body) => models[name] ??= loadModel(undefined, name).catch(error => { delete models[name]; throw error })
let bodyToast: string | undefined
async function setBody(next: Body) {
  if (bodyToast) toast.dismiss(bodyToast)
  wantedBody = bodies.value = next
  try {
    const target = await getModel(next)
    await viewer!.prepare(target)
    for (let layer: Layer | undefined; layer !== mode;) await target.need(layer = mode) // the layer may change while it downloads
    if (wantedBody !== next) return
    saved = { ...saved, body:next } // only a switch that worked changes the preference
    if (next !== body) {
      model = target
      body = next
      viewer!.attach(model, body)
      repaint()
      seek(progress)
    }
    persist({ body:next })
  } catch (error) {
    console.error(error)
    if (wantedBody !== next) return
    wantedBody = bodies.value = body
    bodyToast = toast(`The ${next} body failed to load.`, { duration: Infinity, action: { label: 'Retry', onAction: () => setBody(next) } })
  }
}
bodies.addEventListener('valuechange', e => setBody(e.detail.value as Body))
$<UI['ui-menu']>('#more').addEventListener('action', e => {
  const action = { in:() => viewer!.zoom(1.25), out:() => viewer!.zoom(.8), reset:() => { selected = null; reset() }, copy:copyLink, help:() => { $<UI['ui-dialog']>('#about').open = true } }[e.detail.value]
  if (e.detail.value === 'plan') onceLoaded(showMyPlan)
  else if (e.detail.value === 'profile') onceLoaded(editProfile)
  else if (e.detail.value === 'reset-profile') onceLoaded(resetProfile)
  else action?.()
})
function applyProfile(profile: Profile) {
  saved = { ...saved, profile, draft:null }
  gear = profile.gear
  picker.value = gear || 'all'
  const focus = profile.focus.length ? recommend(profile, exercises).defaultArea : null
  const fits = (id: string) => exercises[id].area === focus && (!gear || exercises[id].equipment.includes(gear))
  const running = saved.workout && !isComplete(saved.workout)
  const next = !focus || running || fits(active) ? active : recent.find(fits) ?? firstInArea(focus, gear)
  if (focus) {
    area = tab = focus
    muscle = null
    deselect()
  }
  if (profile.body !== wantedBody) setBody(profile.body)
  else if (profile.body === body) saved = { ...saved, body }
  renderList()
  fill()
  if (next !== active) choose(next, false, 'replace')
  else if (focus) areaButton().scrollIntoView({ block: 'nearest', inline: 'nearest' })
  persist({ profile, draft:null, gear, ...(profile.body === body && { body }) }) // a pending body saves itself once it has loaded
}
$<UI['ui-menu-checkbox-item']>('[value=labels]').addEventListener('checkedchange', e => { labels = e.detail.value; repaint() })
$<UI['ui-menu-checkbox-item']>('[value=pan]').addEventListener('checkedchange', e => viewer?.pan(e.detail.value))

// Search. The field lives in the full-height filter row; the button in the chip row raises the sheet
// and focuses it. The list holds only the best matches.
const box = $<UI['ui-combobox']>('#search'), field = box.querySelector('input')!
box.filter = false
function fill(text = field.value) {
  const pool = Object.keys(exercises).filter(id => !gear || exercises[id].equipment.includes(gear))
  const best = text.trim()
    ? pool.map(id => [id, searchScore(exercises[id], text)] as const).filter(([, score]) => score).sort((a, b) => b[1] - a[1]).map(([id]) => id)
    : recent.filter(id => pool.includes(id))
  box.items = best.slice(0, 20).map(id => ({ value: id, label: exercises[id].name }))
}
$('#find').onclick = () => {
  if (!wide.matches) {
    drawer.snapPoint = 1
    cover(1)
  }
  field.focus() // inside the tap, so phones raise the keyboard
  fill()
}
box.addEventListener('querychange', e => fill(e.detail.value))
box.addEventListener('valuechange', e => {
  if (!e.detail.value) return
  onceLoaded(() => {
    pick(e.detail.value as string, 'push')
    play.focus() // also puts the phone keyboard away
  })
  setTimeout(() => box.api.clear()) // the combobox writes the chosen name after this event
})
fill()
async function copyLink() {
  const data = { title: exercises[active].name, url: location.href }
  try {
    if (navigator.share) await navigator.share(data)
    else {
      await navigator.clipboard.writeText(data.url)
      toast('Link copied.')
    }
  } catch (error) {
    if ((error as Error).name !== 'AbortError') toast('Could not copy the link.')
  }
}

// Tell the viewer how much of the stage the sheet covers.
function cover(point: NonNullable<typeof drawer.snapPoint> = drawer.snapPoint ?? .5) {
  const seen = Math.min(parseFloat(point as string) * (String(point).endsWith('px') ? 1 : innerHeight), sheetHeight)
  const px = wide.matches ? 0 : seen
  root.setProperty('--seen', seen + 'px')
  stage.style.setProperty('--inset', px + 'px')
  viewer?.inset(px + Math.max(62, $('#workout').offsetHeight + 16)) // The view buttons, or the taller workout bar, sit above the sheet.
  $('ui-tabs').inert = !wide.matches && String(point).endsWith('px')
  // The search field and equipment picker need the room of the full sheet or the side panel.
  $('#filters').hidden = !(wide.matches || point === 1)
  $('#find').hidden = !$('#filters').hidden
}
// Programmatic moves fire no snappointchange.
function lower() {
  if (drawer.snapPoint !== 1 || wide.matches) return
  drawer.snapPoint = .5
  cover(.5)
}
drawer.addEventListener('snappointchange', e => cover(e.detail.value))
addEventListener('resize', () => { snaps(); cover() })
wide.onchange = lower

function failed(error: unknown, text: string) {
  console.error(error)
  $('#name').textContent = 'Anatomy unavailable'
  return toast(text, { duration: Infinity, action: { label: 'Retry', onAction: () => location.reload() } })
}
async function init() {
  renderList()
  paintWorkout()
  try {
    viewer = createViewer(select, view => { views.value = ['front', 'side', 'back'].includes(view!) ? view! : null })
    cover()
  } catch (error) {
    return failed(error, 'Unable to start 3D. Enable WebGL 2 and reload.')
  }
  // These controls work while the imports load, before their listeners exist.
  loop = $<UI['ui-toggle']>('#loop').pressed === true
  labels = $('[value=labels]').getAttribute('aria-checked') !== 'false'
  viewer.pan($('[value=pan]').getAttribute('aria-checked') === 'true')
  // Added after createViewer, so three.js has restored its GPU state before the redraw.
  $('canvas').addEventListener('webglcontextrestored', () => {
    toast.dismiss(lost)
    lost = undefined
    $('#name').textContent = model ? exercises[active].name : 'Loading anatomy…'
    viewer!.restored()
  })
  try {
    try { model = await getModel(body) } catch (error) {
      if (body === 'male') throw error // the remembered body is unavailable, so fall back to the default
      console.error(error)
      toast(`The ${body} body failed to load.`)
      wantedBody = body = 'male'
      model = await getModel(body)
    }
    viewer!.attach(model, body)
    layers.disabled = bodies.disabled = play.disabled = scrub.disabled = false
    bodies.value = body
    $<HTMLButtonElement>('#prev').disabled = $<HTMLButtonElement>('#next').disabled = !ids.length
    choose(linked ?? workoutId(saved.workout) ?? active, !reduced, 'replace') // the workout may have moved on while loading
    if (completedFirstSetup && !openedOnLink) showMyPlan()
    saveOffline()
  } catch (error) {
    failed(error, 'Anatomy failed to load.')
  }
}
$('canvas').addEventListener('webglcontextlost', () => {
  pause()
  lost ??= failed(Error('webglcontextlost'), '3D rendering was interrupted.')
})
init()

// Saves the app for offline use once it has loaded. The first pictures were fetched before that, so ask for them again.
// Blocked site data makes these APIs throw; none of it may reach the caller.
async function saveOffline() {
  if (!import.meta.env.PROD) return
  try {
    const worker = navigator.serviceWorker
    if (!worker) return
    worker.oncontrollerchange = () => {
      for (const { src, naturalWidth } of results.querySelectorAll('img')) if (naturalWidth) fetch(src).catch(() => {})
      for (const { name } of performance.getEntriesByType('resource')) if (/\/models\/[\w-]+\.glb$/.test(name)) fetch(name).catch(() => {}) // models are no longer precached
    }
    // A first visit may end before the worker takes over. Its install copies models from any ironatomy- cache.
    if (!worker.controller) try {
      const seen = new Set(performance.getEntriesByType('resource').map(entry => entry.name).filter(name => /\/models\/[\w-]+\.glb$/.test(name)))
      const cache = await caches.open('ironatomy-first')
      await Promise.all([...seen].map(url => cache.add(url).catch(console.warn))) // one by one: a model that failed must not drop the rest
    } catch (error) {
      console.warn(error)
    }
    await worker.register('./sw.js')
  } catch (error) {
    console.warn(error)
  }
}
