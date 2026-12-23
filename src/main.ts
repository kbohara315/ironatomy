import '@ui-sdk/web/drawer'
import '@ui-sdk/web/segmented-control'
import '@ui-sdk/web/slider'
import '@ui-sdk/web/tabs'
import '@ui-sdk/web/toggle'
import '@ui-sdk/web/menu'
import '@ui-sdk/web/dialog'
import '@ui-sdk/web/popover'
import '@ui-sdk/web/select'
import '@ui-sdk/web/combobox'
import { toast } from '@ui-sdk/web/toast'
import { createElement, Play, Pause, SkipBack, SkipForward, Repeat, Ellipsis, Search, X, ChevronDown, Layers, Plus, Minus } from 'lucide'
import { muscles, names } from './catalog.ts'
import { exercises, groups, searchScore } from './exercises.ts'
import { equipment, idFromHash, load, remember, save, sections } from './library.ts'
import { alternatives, buildPlan, recommend } from './recommendations.ts'
import { nextDay } from './history.ts'
import { addRest, endRest, finish, historyEntry, isComplete, logSet, move, startWorkout, swap, tick as tickWorkout, undoSet, workoutCue } from './workout.ts'
import { heat, weeklySets } from './training.ts'
import { createTrain } from './train.ts'
import { applyTheme, initSettings } from './settings.ts'
import { initInstall } from './install.ts'
import { startOffline } from './offline.ts'
import { ask } from './ask.ts'
import { bindKeys } from './keys.ts'
import { unlock, signal, restTrack, tracks } from './feedback.ts'
import type { Body, CameraView, Exercise, Highlight, Layer, Plan, Profile, SavedState, Workout } from './types.ts'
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
initInstall() // before the wait below: the browser offers installing only once
const [{ clips }, { loadModel }, { createViewer }] = await Promise.all([import('./clips/index.ts'), import('./model.ts'), import('./viewer.ts')]).catch(halt('Anatomy failed to load.'))
removeEventListener('storage', miss)
if (missed) saved = { ...saved, ...fromStorage() }

const icons = { play:Play, prev:SkipBack, next:SkipForward, repeat:Repeat, more:Ellipsis, search:Search, close:X, down:ChevronDown, layers:Layers, plus:Plus, minus:Minus }
document.querySelectorAll<HTMLElement>('[data-icon]').forEach(i => i.replaceWith(createElement(icons[i.dataset.icon as keyof typeof icons])))

type UI = HTMLElementTagNameMap
const [tabs, drawer, stage, play, scrub, results, views, layers, areas, bodies] =
  ['ui-tabs', 'ui-drawer', '#stage', '#play', '#scrub', '#results', '#views', '#layers', '#areas', '#body'].map($) as
  [UI['ui-tabs'], UI['ui-drawer'], HTMLElement, HTMLButtonElement, UI['ui-slider'], HTMLElement, UI['ui-segmented-control'], UI['ui-segmented-control'], UI['ui-toggle-group'], UI['ui-segmented-control']]
const wide = matchMedia('(min-width: 821px), (orientation: landscape) and (max-height: 520px)')
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
const PAGE = 40
// Opens on the link, else a recent exercise, then the selected area's first exercise.
const firstInArea = (name: string | null, equipmentFilter = saved.gear) => Object.values(groups[name!] ?? {}).flat().find(id => !equipmentFilter || exercises[id].equipment.includes(equipmentFilter)) ?? Object.values(groups[name!] ?? {}).flat()[0]
// Reloading keeps the workout exercise's own link in the address bar, so that one is not an explicit deep link.
const workoutId = (w: Workout | null) => w?.exercises[w.index]?.id
const linked = idFromHash(location.hash) === workoutId(saved.workout) ? null : idFromHash(location.hash)
let active = linked ?? workoutId(saved.workout) ?? saved.recent.find(id => exercises[id].area === saved.area && (!saved.gear || exercises[id].equipment.includes(saved.gear))) ?? firstInArea(saved.area) ?? 'push_up'
let viewer: ReturnType<typeof createViewer> | undefined, model: Awaited<ReturnType<typeof loadModel>> | undefined, body = saved.body, wantedBody = body, selected: string | null | undefined, area = exercises[active].area, tab = area, muscle: string | null = null, gear = saved.gear, recent = saved.recent, limit = PAGE, mode: Layer = 'muscular', wanted: Layer = mode
let overview: Highlight | null = null, map: 'today' | 'week' = 'today' // the standing body on the Train tab, instead of an exercise
let labels = true, loop = true, laps = 0, rate = 1, playing = false, demo = false, progress = 0, previous: number | null | undefined, frame: number, ids: string[] = []
let lost: string | undefined // the toast shown while the WebGL context is lost
let dialogOpen = false, applyUpdate: (() => void) | undefined, updateToast: string | undefined
const state = document.body.dataset
let planCache: Plan | undefined, planProfileKey: string, planModule: typeof import('./plan.ts') | undefined

// Sheet height and snap points depend on the safe-area insets (read from a probe element).
const probe = getComputedStyle($('#inset')), root = document.documentElement.style
let sheetHeight: number
function snaps() {
  sheetHeight = innerHeight - (wide.matches ? 0 : 56 + parseFloat(probe.paddingTop))
  root.setProperty('--h', sheetHeight + 'px')
  drawer.setAttribute('snap-points', wide.matches ? '1' : `${158 + parseFloat(probe.paddingBottom)}px,0.5,1`)
}
snaps()

function repaint() {
  const target: Exercise | Highlight = overview ?? exercises[active]
  viewer?.paint(mode, target, selected)
  stage.toggleAttribute('data-heat', !!overview?.heat && !selected)
  const tagged = selected ? [selected] : overview?.heat ? Object.keys(overview.heat) : mode === 'skeletal' && !overview ? ['skull','ribs','femur','scapula','hip_bone'] : [...target.primary, ...target.secondary]
  viewer?.labels(labels && !demo ? tagged : [], target.secondary)
  $('#selection').hidden = !selected
  if (selected) {
    const count = sections({ muscle: selected }, '').flatMap(([, members]) => members).length, sets = weeklySets(saved.history)[selected]
    $('#selection strong').textContent = names[selected]
    $('#selection small').textContent = muscles[selected]?.[1] ?? ''
    $('#selection p').textContent = [muscles[selected]?.[2], sets && `${sets} ${sets === 1 ? 'set' : 'sets'} in the last 7 days.`, !count && 'No exercise trains it yet.'].filter(Boolean).join(' ')
    $('#selection-go').hidden = !count
    $('#selection-go').textContent = `See ${count} ${count === 1 ? 'exercise' : 'exercises'}`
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
    showSelected()
  } else repaint()
}
// The tap already filtered the exercises, so show them. The body keeps the muscle, not an exercise.
function showSelected() {
  overview = null
  repaint()
  tabs.value = state.tab = 'list'
  raise()
  $('#selection-close').focus()
}
function deselect() {
  selected = null
  repaint()
}
$('#targets').onclick = e => (e.target as Element).closest('button') && select((e.target as Element).closest('button')!.dataset.id, true)
$('#selection-close').onclick = () => { select(null); $('canvas').focus() }
$('#selection-go').onclick = showSelected
// Choosing a label rebuilds the labels, so move focus to the description.
$('#annotations').onclick = () => $('#selection-close').focus()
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
  const { name, primary, equipment } = exercises[id]
  const card = cardTemplate.cloneNode(true) as HTMLButtonElement
  const [img, title, muscle, gear] = card.querySelectorAll('img, strong, small') as unknown as [HTMLImageElement, HTMLElement, HTMLElement, HTMLElement] // the template above fixes these
  card.dataset.id = id
  img.src = `thumbs/${id}.webp`
  title.textContent = name
  muscle.textContent = primary.map(key => muscles[key][0]).join(', ')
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
  $('#count').textContent = ids.length ? `${ids.length} ${ids.length === 1 ? 'exercise' : 'exercises'}` : results.textContent
  stepButtons()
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
  const { workout, history:logged, profile, draft, settings, gear:storedGear, body, setup, readOnly } = load()
  const shared = saveFailureShown || readOnly || setup === 'first' ? {} : { workout, profile, draft, settings, gear:storedGear, body } // else storage lags behind this tab, or is empty
  // load() drops an abandoned workout and keeps its sets only in the history it returns, so take both before saving.
  if (!('workout' in own) && 'workout' in shared && !workout) {
    const running = saved.workout
    saved = { ...saved, workout:null, history:logged }
    if (running) paintTrain()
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
  try { await flow() } finally {
    dialogOpen = false
    matchStage() // another tab may have moved the session on meanwhile
  }
}
const showMyPlan = () => exclusive(planFlow)
const editProfile = () => exclusive(editFlow)
// Retry reloads: a browser may keep a failed import failed until then.
const lazyDialog = <T>(module: Promise<T>) => module.catch(error => {
  console.error(error)
  toast('That screen failed to load.', { action: { label: 'Retry', onAction: () => location.reload() } })
  return undefined
})
async function planFlow(): Promise<void> {
  if (!saved.profile) return editFlow()
  planModule ??= await lazyDialog(import('./plan.ts'))
  const profile = saved.profile
  if (!planModule || !profile) return
  const plan = getPlan(profile)
  pause()
  const result = await planModule.openPlan({ plan, profile, history:saved.history, unit:saved.settings.unit })
  if (result.type === 'view') {
    choose(result.id, true, 'push')
    goTo('details')
    play.focus()
  } else if (result.type === 'start') await beginWorkout(result.day)
  else if (result.type === 'edit') await editFlow()
}
async function editFlow(): Promise<void> {
  const wizard = await lazyDialog(import('./onboarding.ts'))
  if (!wizard) return
  const profile = await wizard.runOnboarding(saved.profile ? { mode:'edit', state:saved }
    : { mode:'first', state:{ draft:saved.draft, profile:{ body, gear } }, onCheckpoint:draft => { saved = { ...saved, draft }; persist({ draft }) } })
  if (profile) applyProfile(profile)
  else paintTrain() // a draft may be waiting now
}
async function resetProfile() {
  if (!await ask({ title:'Reset your profile?', text:'Your plan is removed. Logged workouts and recent exercises stay.', yes:'Reset', no:'Cancel' })) return
  updateWorkout(() => null)
  saved = { ...saved, profile:null, draft:null }
  persist({ profile:null, draft:null })
  goTo('train')
  $('#train [data-key=primary]')?.focus()
}

// The Train tab: today's session, the running workout or its summary.
const session = () => !saved.workout ? 'none' : isComplete(saved.workout) ? 'done' : 'active'
const train = createTrain($('#train'), {
  setup:editProfile,
  openPlan:() => onceLoaded(showMyPlan),
  start:day => onceLoaded(() => beginWorkout(day)),
  holdStart:() => { if (saved.settings.sound) unlock() },
  holdCue:() => signal('rest', saved.settings),
  map:kind => { map = kind; showOverview(); paintTrain() },
  log:entry => { if (saved.settings.sound) unlock(); updateWorkout(w => w && logSet(w, Date.now(), entry)) },
  skipRest:() => updateWorkout(w => w && endRest(w)),
  addRest:seconds => { if (saved.settings.sound) unlock(); updateWorkout(w => w && addRest(w, seconds)) },
  undo:() => updateWorkout(w => w && undoSet(w)),
  alternatives:() => saved.workout ? alternatives(saved.workout.exercises[saved.workout.index], saved.profile ?? { gear }, exercises, saved.workout.exercises.map(item => item.id)) : [],
  swap:item => updateWorkout(w => w && swap(w, item)),
  finish:() => {
    if (saved.settings.sound) unlock()
    updateWorkout(w => w && finish(w))
    navigator.storage?.persist?.().catch(() => {}) // a request: the browser may still clear the data
  },
  discard:() => updateWorkout(() => null),
  close:() => updateWorkout(() => null),
}, $('#live'))
function paintTrain() {
  state.session = session()
  $('#name').ariaLive = state.session === 'active' ? 'off' : 'polite' // the Train panel announces the session
  const plan = saved.profile ? getPlan(saved.profile) : null
  train.render({ saved, plan, day:plan ? nextDay(plan, saved.history) : 0, map, ready:!!model })
  countdown()
  keepAwake()
  offerUpdate()
  stepButtons()
}
// Its plan may use exercises that the list hides, so a session can always move on.
function stepButtons() {
  $<HTMLButtonElement>('#prev').disabled = $<HTMLButtonElement>('#next').disabled = !model || !ids.length && session() !== 'active'
}
// The standing body, showing what the due session trains, what this one trained or what the last seven days did.
function showOverview() {
  const plan = saved.profile && getPlan(saved.profile), done = session() === 'done' && saved.workout
  if (!plan && !done) return
  const ids = (done ? done.exercises.filter(item => item.logged) : plan!.days[nextDay(plan!, saved.history)].exercises).map(item => item.id)
  const all = (role: 'primary' | 'secondary') => [...new Set(ids.flatMap(id => exercises[id][role]))], primary = all('primary')
  overview = map === 'week' && !done ? { primary:[], secondary:[], heat:heat(weeklySets(saved.history)) } : { primary, secondary:all('secondary').filter(id => !primary.includes(id)) }
  selected = null
  history.replaceState(null, '', location.pathname + location.search) // no exercise is open, so a reload comes back here
  reset('front')
}
// Puts on the body what the open tab is about.
function matchStage() {
  if (!model) return
  const current = session() === 'active' && workoutId(saved.workout)
  if (state.tab === 'train') {
    if (current) { if (active !== current || overview || !demo) choose(current, !reduced, 'replace') }
    else if (saved.profile || session() === 'done') showOverview()
    else if (!demo) choose(active, !reduced)
  } else if (overview) choose(active, !reduced, 'replace')
}
function goTo(tab: 'train' | 'list' | 'details') {
  tabs.value = state.tab = tab
  paintTrain()
  matchStage()
  raise()
}
function raise() {
  if (state.snap === 'low') { drawer.snapPoint = .5; cover(.5) }
}
tabs.addEventListener('valuechange', e => goTo(e.detail.value as 'train'))
const stepOf = (w: Workout | null) => w && [w.startedAt, w.index, w.exercises[w.index]?.id, w.set, w.done, w.restEndsAt !== null].join()
// Reads, changes and writes in one go: another tab may have moved the session on while this page was frozen and got no storage event.
// A tap counts for the step it was aimed at, or not at all. auto: the rest timer made the change, not a tap.
function updateWorkout(change: (w: Workout | null) => Workout | null, auto = false) {
  const seen = stepOf(saved.workout), stored = load(), failing = saveFailureShown
  if (!failing && !stored.readOnly && stored.setup !== 'first') saved = { ...saved, workout:stored.workout, history:stored.history, settings:stored.settings }
  const before = saved.workout, moved = stepOf(before) !== seen, next = moved ? before : change(before)
  if (moved) persist({ workout:before }) // after the clock was set back, load() changes the times every time and every tap would look late
  let didSave = false
  if (next !== before) {
    // Ending early and starting another workout also end this one, and its logged sets still count.
    const ended = (before && !isComplete(before) && (next?.startedAt !== before.startedAt ? before : isComplete(next!) ? next : null)) as Workout | null // false acts as null below
    saved = { ...saved, workout:next, history:ended?.done ? [historyEntry(ended, Date.now()), ...saved.history].slice(0, 100) : saved.history }
    didSave = persist({ workout:next })
    if (!didSave && failing && ended?.done) toast('This workout could not be saved.')
  }
  const cue = workoutCue(before, next, Date.now(), didSave)
  if (cue && (cue !== 'rest' || auto)) signal(cue, saved.settings, before?.restEndsAt ?? undefined)
  const id = workoutId(next)
  if (model && id && next !== before && (next!.startedAt !== before?.startedAt || next!.index !== before!.index || id !== workoutId(before))) pick(id, 'replace', !(auto && reduced))
  paintTrain()
  if (!auto) lockScreen()
  if (state.tab === 'train' && session() !== 'active' && (moved || next !== before)) matchStage()
  return { before, after:next, saved:didSave }
}
function lockScreen() {
  const w = saved.workout, item = w?.exercises[w.index], next = item && w!.set >= item.sets ? w!.exercises[w!.index + 1] : item
  restTrack(saved.settings.sound && saved.settings.lockScreen && w && next ? w.restEndsAt : null,
    next && `Next: ${exercises[next.id].name}, set ${(next === item ? w!.set : next.logged ?? 0) + 1} of ${next.sets}`, () => updateWorkout(w => w && endRest(w)))
}
async function beginWorkout(day: number) {
  if (!saved.profile) return
  const items = getPlan(saved.profile).days[day], running = saved.workout
  if (!items?.exercises.length) return
  if (running?.done && !isComplete(running) && !await ask({ title:'End the current workout?', text:`Its ${running.done} logged ${running.done === 1 ? 'set' : 'sets'} will be saved.`, yes:'Save and start new', no:'Keep going' })) return
  if (saved.settings.sound) unlock()
  tabs.value = state.tab = 'train'
  updateWorkout(() => startWorkout(items, day, Date.now()))
}
// What tabs share. Body and area are left out: each tab keeps its own viewer choices.
function fromStorage(): Partial<SavedState> {
  const { workout, history, profile, draft, settings, gear, recent, readOnly } = load()
  // A newer version's record: keep what this tab has in memory.
  return readOnly ? { readOnly } : { workout, history, profile, draft, settings, gear, recent, readOnly }
}
// Another tab saved: adopt it, or this tab's next save would undo it. Nothing is written back here.
function adopt() {
  if (saveFailureShown) return // this tab holds changes that storage does not
  const next = fromStorage(), before = stepOf(saved.workout), planned = !!saved.profile
  saved = { ...saved, ...next }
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
  applyTheme(saved.settings.theme)
  settings.render()
  paintTrain()
  if (!saved.settings.sound || !saved.settings.lockScreen || !tracks(saved.workout?.restEndsAt ?? null)) restTrack(null) // the tab that started a rest plays it
  if (state.tab === 'train' && !dialogOpen && (stepOf(saved.workout) !== before || !!saved.profile !== planned)) matchStage()
}
addEventListener('storage', e => { if (e.key === 'ironatomy') adopt() })
// A page kept by the back button gets no storage events meanwhile.
addEventListener('pageshow', e => { if (e.persisted) adopt() })
const trainTab = $('#train-label').closest('button')!
let restTimer: ReturnType<typeof setInterval>
function countdown() {
  clearInterval(restTimer)
  const workout = saved.workout, end = workout?.restEndsAt ?? null, item = workout?.exercises[workout.index]
  const show = () => {
    const left = Math.max(0, Math.ceil((end! - Date.now()) / 1000))
    if (end !== null) train.countdown(left, item!.restSeconds)
    // The tab carries the session, so it stays in view from every tab.
    $('#train-label').textContent = !workout ? 'Train' : !item ? 'Finished' : end !== null ? `Rest ${left / 60 | 0}:${String(left % 60).padStart(2, '0')}` : `Set ${Math.min(workout.set + 1, item.sets)}/${item.sets}`
  }
  show()
  // Without the seconds, or a screen reader would hear the name change all the time.
  const name = !workout ? 'Train' : `Train, ${!item ? 'finished' : end !== null ? 'resting' : `set ${Math.min(workout.set + 1, item.sets)} of ${item.sets}`}`
  if (trainTab.ariaLabel !== name) trainTab.ariaLabel = name
  if (end !== null) restTimer = setInterval(() => {
    if (Date.now() < end) return show()
    updateWorkout(w => w && w.startedAt === workout?.startedAt && w.restEndsAt === end ? tickWorkout(w, Date.now()) : w, true)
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
  overview = null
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
  if (!id) goTo('train') // the Train tab has no link of its own
  else if (model && (id !== active || overview)) {
    choose(id, !reduced)
    if (state.tab === 'train') goTo('details')
  }
})
function step(direction: number, swiped = false) {
  const workout = saved.workout
  if (workout && !isComplete(workout) && active === workoutId(workout)) { // not while browsing another exercise; a swipe never finishes a workout
    if (direction < 0 || workout.index < workout.exercises.length - 1) {
      const result = updateWorkout(w => w && move(w, direction))
      if (swiped && result.before && result.after && result.before.index !== result.after.index) signal('tick', saved.settings)
    }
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
  if (Math.abs(x) > Math.max(48, 2 * Math.abs(y))) step(x < 0 ? 1 : -1, true)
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
  if (next >= 1 && session() === 'active' && ++laps >= 6) { // enough to copy the movement; the battery has to last the session
    seek(0)
    return pause()
  }
  seek(next % 1)
  frame = requestAnimationFrame(tick)
}
function begin() {
  if (demo) return
  demo = true
  overview = null
  deselect()
  viewer!.view('demo', active, clips[active])
}
function start() {
  if (lost) return
  laps = 0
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
  const action = { plan:() => onceLoaded(showMyPlan), profile:() => onceLoaded(editProfile), copy:copyLink,
    settings:() => { settings.render(); $<UI['ui-dialog']>('#settings').open = true }, help:() => { $<UI['ui-dialog']>('#about').open = true } }[e.detail.value]
  action?.()
})
$('#zoom-in').onclick = () => viewer?.zoom(1.25)
$('#zoom-out').onclick = () => viewer?.zoom(.8)
$('#reset').onclick = () => { selected = null; reset() }
const settings = initSettings({
  get:() => ({ ...saved, area, gear, recent }),
  set:change => {
    saved = { ...saved, settings:{ ...saved.settings, ...change } }
    persist({ settings:saved.settings })
    applyTheme(saved.settings.theme)
    paintTrain()
    // Only these two may start the track: a unit or theme change in a second tab must not play the same rest twice.
    if ('sound' in change || 'lockScreen' in change) lockScreen()
  },
  restore:next => {
    const done = saveState(next)
    if (done) location.reload()
    return done
  },
  resetProfile:() => { $<UI['ui-dialog']>('#settings').open = false; onceLoaded(resetProfile) },
  message:text => { toast(text) },
})
applyTheme(saved.settings.theme)
function applyProfile(profile: Profile) {
  saved = { ...saved, profile, draft:null }
  gear = profile.gear
  picker.value = gear || 'all'
  const focus = profile.focus.length ? recommend(profile, exercises).defaultArea : null
  const fits = (id: string) => exercises[id].area === focus && (!gear || exercises[id].equipment.includes(gear))
  const next = !focus || session() === 'active' || fits(active) ? active : recent.find(fits) ?? firstInArea(focus, gear)
  if (focus) {
    area = tab = focus
    muscle = null
    deselect()
  }
  if (profile.body !== wantedBody) setBody(profile.body)
  else if (profile.body === body) saved = { ...saved, body }
  active = next
  renderList()
  fill()
  showExercise()
  persist({ profile, draft:null, gear, ...(profile.body === body && { body }) }) // a pending body saves itself once it has loaded
  goTo('train')
}
$<HTMLInputElement>('#labels').onchange = e => { labels = (e.target as HTMLInputElement).checked; repaint() }
$<HTMLInputElement>('#pan').onchange = e => viewer?.pan((e.target as HTMLInputElement).checked)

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
function search() {
  if (state.tab !== 'list') goTo('list')
  if (!wide.matches) {
    drawer.snapPoint = 1
    cover(1)
  }
  field.focus() // inside the tap, so phones raise the keyboard
  fill()
}
$('#find').onclick = search
bindKeys({
  toggle:() => { if (!overview && !play.disabled) play.click() },
  step:direction => { if (!overview) step(direction) },
  view:name => { views.value = name; look(name) },
  search,
})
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
  const px = wide.matches ? 0 : seen, full = wide.matches || point === 1
  state.snap = full ? 'full' : String(point).endsWith('px') ? 'low' : 'half'
  if (full && !wide.matches && playing) pause() // hidden behind the sheet
  root.setProperty('--seen', seen + 'px')
  stage.style.setProperty('--inset', px + 'px')
  viewer?.inset(px + 62) // the view buttons sit above the sheet
  for (const panel of tabs.querySelectorAll<HTMLElement>('ui-tabs-panel')) panel.inert = state.snap === 'low'
  // The search field and equipment picker need the room of the full sheet or the side panel.
  $('#filters').hidden = !full
  $('#find').hidden = full
}
// Programmatic moves fire no snappointchange.
function lower() {
  if (drawer.snapPoint !== 1 || wide.matches) return
  drawer.snapPoint = .5
  cover(.5)
}
// Always open and never modal. As the dialog that the library makes it on every move, a screen reader would read all of it on each return.
const region = () => { if (sheet.role !== 'region') sheet.role = 'region' }, sheet = $('ui-drawer-content')
region()
new MutationObserver(region).observe(sheet, { attributeFilter:['role'] })
drawer.addEventListener('snappointchange', e => cover(e.detail.value))
addEventListener('resize', () => { snaps(); cover() })
wide.onchange = lower

function failed(error: unknown, text: string) {
  console.error(error)
  $('#name').textContent = 'Anatomy unavailable'
  return toast(text, { duration: Infinity, action: { label: 'Retry', onAction: () => location.reload() } })
}
async function init() {
  state.tab = linked ? 'details' : 'train'
  tabs.value = state.tab
  renderList()
  updateWorkout(w => w && tickWorkout(w, Date.now()), true) // a rest may have ended while the app was closed; this also paints the tab
  try {
    viewer = createViewer(id => { if (id && muscles[id] && id !== selected) signal('tap', saved.settings); select(id) }, view => { views.value = ['front', 'side', 'back'].includes(view!) ? view! : null })
    cover()
  } catch (error) {
    return failed(error, 'Unable to start 3D. Enable WebGL 2 and reload.')
  }
  // These controls work while the imports load, before their listeners exist.
  loop = $<UI['ui-toggle']>('#loop').pressed === true
  labels = $<HTMLInputElement>('#labels').checked
  viewer.pan($<HTMLInputElement>('#pan').checked)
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
    stepButtons()
    if (state.tab === 'train') {
      showExercise()
      paintTrain()
      matchStage()
    } else choose(linked ?? active, !reduced, 'replace')
    startOffline({ offer:apply => { applyUpdate = apply; offerUpdate() }, images:() => [...results.querySelectorAll('img')].filter(img => img.naturalWidth).map(img => img.src) })
  } catch (error) {
    failed(error, 'Anatomy failed to load.')
  }
}
$('canvas').addEventListener('webglcontextlost', () => {
  pause()
  lost ??= failed(Error('webglcontextlost'), '3D rendering was interrupted.')
})
init()

// Never during a workout: the page reloads.
function offerUpdate() {
  const busy = session() === 'active'
  if (busy && updateToast) {
    toast.dismiss(updateToast)
    updateToast = undefined
  }
  if (applyUpdate && !busy) updateToast ??= toast('A new version is ready.', { duration: Infinity, action: { label: 'Update', onAction() {
    adopt() // another tab may have started a workout
    if (session() !== 'active') applyUpdate!()
  } } })
}
