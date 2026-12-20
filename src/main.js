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
import { muscles, names } from './catalog'
import { exercises, groups, searchScore } from './exercises'
import { equipment, idFromHash, load, remember, save, sections } from './library'
import { recommend } from './recommendations'
let saveFailureShown = false
const saveState = state => {
  const ok = save(state)
  if (!ok && !saveFailureShown) { saveFailureShown = true; toast('Changes could not be saved in this browser.') }
  return ok
}
let saved = load()
let completedFirstSetup = false
if (saved.setup) {
  const { runOnboarding } = await import('./onboarding')
  const profile = await runOnboarding({ mode:'first', state:saved, onCheckpoint:draft => saveState({ ...saved, draft }) })
  if (profile) {
    completedFirstSetup = true
    const area = recommend(profile, exercises).defaultArea ?? saved.area
    saved = { ...saved, profile, draft:null, body:profile.body, gear:profile.gear, area }
    saveState(saved)
  }
}
const [{ clips }, { loadModel }, { createViewer }] = await Promise.all([
  import('./clips'), import('./model'), import('./viewer'),
])

const $ = selector => document.querySelector(selector)
const icons = { play:Play, prev:SkipBack, next:SkipForward, repeat:Repeat, more:Ellipsis, search:Search, close:X, down:ChevronDown }
document.querySelectorAll('[data-icon]').forEach(i => i.replaceWith(createElement(icons[i.dataset.icon])))

const [drawer, stage, play, scrub, results, views, layers, areas, bodies] =
  ['ui-drawer', '#stage', '#play', '#scrub', '#results', '#views', '#layers', '#areas', '#body'].map($)
const wide = matchMedia('(min-width: 821px), (orientation: landscape) and (max-height: 520px)')
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
const PAGE = 40
// Opens on the link, else a recent exercise, then the selected area's first exercise.
const firstInArea = (name, equipmentFilter = saved.gear) => Object.values(groups[name] ?? {}).flat().find(id => !equipmentFilter || exercises[id].equipment.includes(equipmentFilter)) ?? Object.values(groups[name] ?? {}).flat()[0]
const openedOnLink = !!idFromHash(location.hash) // choose() rewrites the hash, so remember the incoming link now
let active = idFromHash(location.hash) ?? saved.recent.find(id => exercises[id].area === saved.area && (!saved.gear || exercises[id].equipment.includes(saved.gear))) ?? firstInArea(saved.area) ?? 'push_up'
let viewer, model, body = saved.body, wantedBody = body, selected, area = exercises[active].area, tab = area, muscle = null, gear = saved.gear, recent = saved.recent, limit = PAGE, mode = 'muscular', wanted = mode
let labels = true, loop = true, rate = 1, playing = false, demo = false, progress = 0, previous, frame, ids = []
let planCache, planProfileKey, workout = null, planModule

// Sheet height and snap points depend on the safe-area insets (read from a probe element).
const probe = getComputedStyle($('#inset')), root = document.documentElement.style
let sheetHeight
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
  for (const b of $('#targets').children) b.setAttribute('aria-pressed', b.dataset.id === selected)
}
// A muscle you tap filters the list. Playing an exercise clears the highlight but keeps the filter.
function select(id, fromList = false) {
  const before = muscle
  if (id && id === selected) id = null
  if (id) pause()
  if (id && sections({ muscle: id }, '').length) muscle = id
  else if (!id && selected) muscle = null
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
    $('ui-tabs').value = 'list' // the tap filtered the exercises, so show them
    $('#selection button').focus()
  } else repaint()
}
function deselect() {
  selected = null
  repaint()
}
$('#targets').onclick = e => e.target.closest('button') && select(e.target.closest('button').dataset.id, true)
$('#selection button').onclick = () => { select(null); $('canvas').focus() }
// Choosing a label rebuilds the labels, so move focus to the description.
$('#annotations').onclick = () => $('#selection button').focus()
const seconds = () => clips[active]?.duration ?? 3

function showExercise() {
  const exercise = exercises[active]
  $('#name').textContent = exercise.name
  $('#targets').innerHTML = ['primary', 'secondary'].flatMap(role => exercise[role].map(id =>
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
function exerciseCard(id) {
  const { name, area, primary, equipment } = exercises[id]
  const card = cardTemplate.cloneNode(true)
  const [img, title, muscle, gear] = card.querySelectorAll('img, strong, small')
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
  $('#prev').disabled = $('#next').disabled = !model || !ids.length
  if (ids.length > limit) {
    const button = document.createElement('button')
    button.className = 'more'
    button.textContent = `Show ${Math.min(PAGE, ids.length - limit)} more`
    button.onclick = () => {
      const shown = limit
      limit += PAGE
      renderList(true)
      results.querySelectorAll('.exercise-card')[shown].focus()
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
    chip.firstChild.textContent = text
    chip.setAttribute('aria-label', `Remove ${text} filter`)
  }
  areas.firstChild.hidden = !recent.length
  areas.value = muscle ? [] : [tab]
}
const areaButton = () => areas.querySelector(`[value="${tab}"] button`)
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
const persist = () => saveState({ ...saved, body, area, gear, recent })
async function getPlan(profile = saved.profile) {
  const { buildPlan } = await import('./recommendations')
  const key = JSON.stringify(profile)
  if (key !== planProfileKey) {
    planProfileKey = key
    planCache = buildPlan(profile, exercises)
  }
  return planCache
}
async function showMyPlan() {
  if (!saved.profile) {
    await editProfile(false)
    if (!saved.profile) return
  }
  planModule ??= await import('./plan')
  const result = await planModule.openPlan({ plan: await getPlan(), profile: saved.profile })
  if (result.type === 'view') choose(result.id)
  else if (result.type === 'start') startWorkout(result.day)
  else if (result.type === 'edit') await editProfile()
}
function paintWorkout() {
  if (!workout) return
  const item = workout.day.exercises[workout.index]
  if (!item) {
    $('#workout-title').textContent = 'Workout complete'
    $('#workout-rx').textContent = 'Reopen My plan to choose another session.'
    $('#workout-prev').disabled = !workout.index
    $('#workout-next').textContent = 'My plan'
    return
  }
  $('#workout-title').textContent = `${workout.index + 1} / ${workout.day.exercises.length} · ${exercises[item.id].name}`
  $('#workout-rx').textContent = item.holdSeconds ? `${item.sets} x ${item.holdSeconds}s hold · rest ${item.restSeconds}s${item.perSide ? ' · per side' : ''}` : `${item.sets} x ${item.reps.join('-')} · rest ${item.restSeconds}s${item.perSide ? ' · per side' : ''}`
  $('#workout-prev').disabled = workout.index === 0
  $('#workout-next').textContent = 'Next'
}
function showWorkoutItem() {
  const item = workout?.day.exercises[workout.index]
  if (item) { pick(item.id, 'replace'); paintWorkout() }
  else paintWorkout()
}
function startWorkout(dayIndex) {
  const plan = planCache
  if (!plan?.days[dayIndex]) return
  workout = { day: plan.days[dayIndex], index: 0 }
  $('#workout').hidden = false
  showWorkoutItem()
}
$('#workout-prev').onclick = () => { if (workout?.index > 0) { workout.index--; showWorkoutItem() } }
$('#workout-next').onclick = () => {
  if (!workout) return
  if (workout.index >= workout.day.exercises.length) { showMyPlan(); return }
  workout.index++
  showWorkoutItem()
}
$('#workout-exit').onclick = () => { workout = null; $('#workout').hidden = true }
// select() toggles a selected muscle off, which also drops the filter.
$('#muscle').onclick = () => { selected = muscle; select(muscle); areaButton().focus() }
$('#equip').onclick = () => { setGear(''); areaButton().focus() }
results.onclick = e => {
  const card = e.target.closest('.exercise-card')
  if (card && model) pick(card.dataset.id, 'push')
}

// Equipment: remembered, and applies to areas, muscles and search.
const picker = $('#gear')
picker.items = [{ value: 'all', label: 'All equipment' }, ...equipment]
picker.value = gear || 'all'
picker.addEventListener('valuechange', e => setGear(e.detail.value === 'all' ? '' : e.detail.value))
function setGear(value) {
  if (value === gear) return
  gear = value
  picker.value = value || 'all'
  persist()
  renderList()
  fill()
}

// nav: 'push' adds a history entry, 'replace' swaps the current one (next and previous), none leaves it (back button).
function pick(id, nav) {
  recent = remember(recent, id)
  choose(id, true, nav)
}
function choose(id, run = true, nav) {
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
  if (nav) history[nav + 'State'](null, '', '#' + id)
  persist()
  showExercise()
  results.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest' })
  if (!muscle) areaButton().scrollIntoView({ block: 'nearest', inline: 'nearest' })
  viewer.view('demo', id, clips[id])
  progress = 0
  if (run) start()
  else {
    seek(0)
    pause()
  }
  lower()
}
addEventListener('popstate', () => {
  const id = idFromHash(location.hash)
  if (!id) history.replaceState(null, '', '#' + active)
  else if (id !== active && model) choose(id)
})
function step(direction) {
  if (workout) {
    if (direction < 0 && workout.index > 0) { workout.index--; showWorkoutItem() }
    else if (direction > 0) { workout.index++; showWorkoutItem() }
    return
  }
  if (model && ids.length) pick(ids[ids.includes(active) ? (ids.indexOf(active) + direction + ids.length) % ids.length : 0], 'replace')
}
$('#prev').onclick = () => step(-1)
$('#next').onclick = () => step(1)
let swipe
const player = $('#player')
player.onpointerdown = e => { swipe = e.target.closest('ui-slider, button') ? null : e }
document.addEventListener('pointerup', e => {
  const x = e.clientX - swipe?.clientX, y = e.clientY - swipe?.clientY
  if (Math.abs(x) > Math.max(48, 2 * Math.abs(y))) step(x < 0 ? 1 : -1)
  swipe = null
})
document.addEventListener('pointercancel', () => { swipe = null })

function seek(t) {
  progress = t
  scrub.value = Math.round(t * 1000)
  viewer?.pose(demo ? clips[active] : null, t)
}
scrub.format = value => (value / 1000 * seconds()).toFixed(1) + ' of ' + seconds() + ' seconds'
function setPlaying(on) {
  playing = on
  viewer?.playback(on)
  cancelAnimationFrame(frame)
  play.replaceChildren(createElement(on ? Pause : Play))
  play.setAttribute('aria-label', on ? 'Pause' : 'Play')
}
const pause = () => setPlaying(false)
function tick(now) {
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
  viewer.view('demo', active, clips[active])
}
function start() {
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
  seek(e.detail.value / 1000)
})
$('#speed').onclick = e => {
  rate = rate === 2 ? .5 : rate + .5
  e.currentTarget.textContent = rate + '×'
  e.currentTarget.setAttribute('aria-label', `Playback speed ${rate}×`)
}
$('#loop').addEventListener('pressedchange', e => { loop = e.detail.value })

function reset(view) {
  view ??= exercises[active].upperBody && mode === 'muscular' ? 'portrait' : 'front'
  pause()
  demo = false
  repaint()
  viewer?.view(view)
  seek(0)
}
const look = view => demo ? viewer.view(view, active, clips[active]) : viewer?.view(view)
views.addEventListener('valuechange', e => look(e.detail.value))
// Choosing the current view again re-centres the body.
views.onclick = e => {
  const view = e.target.closest('ui-segmented-control-item')?.getAttribute('value')
  if (view && view === views.value) look(view)
}
// Muscular is always loaded, so this also overrides a layer that is still loading.
function muscular() {
  wanted = mode = layers.value = 'muscular'
}
async function setMode(layer) {
  wanted = layer
  try {
    await model.need(layer)
    await model.need(layer) // the body may have changed meanwhile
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
layers.addEventListener('valuechange', e => setMode(e.detail.value))
// Each body downloads once, on first use, and stays in memory. The last choice wins; a failed one leaves the current body on screen.
const models = {}
const getModel = name => models[name] ??= loadModel(undefined, name).catch(error => { delete models[name]; throw error })
async function setBody(next) {
  wantedBody = next
  try {
    const target = await getModel(next)
    await viewer.prepare(target)
    for (let layer; layer !== mode;) await target.need(layer = mode) // the layer may change while it downloads
    if (wantedBody !== next || next === body) return
    model = target
    body = next
    viewer.attach(model, body)
    persist()
    repaint()
    seek(progress)
  } catch (error) {
    console.error(error)
    if (wantedBody !== next) return
    wantedBody = bodies.value = body
    toast(`The ${next} body failed to load.`, { action: { label: 'Retry', onAction: () => setBody(next) } })
  }
}
bodies.addEventListener('valuechange', e => setBody(e.detail.value))
$('#more').addEventListener('action', e => {
  const action = { in:() => viewer.zoom(1.25), out:() => viewer.zoom(.8), reset:() => { selected = null; reset() }, copy:copyLink, help:() => { $('#about').open = true } }[e.detail.value]
  if (e.detail.value === 'plan') showMyPlan()
  else if (e.detail.value === 'profile') editProfile()
  else if (e.detail.value === 'reset-profile') resetProfile()
  else action?.()
})
async function editProfile(openPlan = true) {
  const { runOnboarding } = await import('./onboarding')
  const profile = await runOnboarding({ mode:'edit', state:{ ...saved, profile:saved.profile ?? { body, gear } } }) // a migrated user has no profile yet: start from what they use now
  if (profile) { applyProfile(profile); if (openPlan) showMyPlan() }
}
async function resetProfile() {
  if (!confirm('Reset your profile? Your recent exercises will be kept.')) return
  saved = { ...saved, body, area, gear, recent, profile:null, draft:{ step:'body', answers:{} } } // live viewer choices; the draft makes an immediate reload resume setup
  saveState(saved)
  const { runOnboarding } = await import('./onboarding')
  const profile = await runOnboarding({ mode:'first', state:saved, onCheckpoint:draft => { saved = { ...saved, draft }; persist() } })
  if (profile) { applyProfile(profile); showMyPlan() }
}
function applyProfile(profile) {
  planCache = null
  const nextArea = recommend(profile, exercises).defaultArea ?? area
  saved = { ...saved, profile, draft:null }
  gear = profile.gear
  area = tab = nextArea
  const candidate = idFromHash(location.hash) ?? recent.find(id => exercises[id].area === area && (!gear || exercises[id].equipment.includes(gear))) ?? firstInArea(area, gear)
  if (candidate) active = candidate
  picker.value = gear || 'all'
  renderList()
  if (profile.body === body) persist()
  else setBody(profile.body)
  choose(active, false, 'replace')
}
$('[value=labels]').addEventListener('checkedchange', e => { labels = e.detail.value; repaint() })
$('[value=pan]').addEventListener('checkedchange', e => viewer?.pan(e.detail.value))

// Search. The field lives in the full-height filter row; the button in the chip row raises the sheet
// and focuses it. The list holds only the best matches.
const box = $('#search'), field = box.querySelector('input')
box.filter = false
function fill(text = field.value) {
  const pool = Object.keys(exercises).filter(id => !gear || exercises[id].equipment.includes(gear))
  const best = text.trim()
    ? pool.map(id => [id, searchScore(exercises[id], text)]).filter(([, score]) => score).sort((a, b) => b[1] - a[1]).map(([id]) => id)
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
  if (!e.detail.value || !model) return
  pick(e.detail.value, 'push')
  play.focus() // also puts the phone keyboard away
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
    if (error.name !== 'AbortError') toast('Could not copy the link.')
  }
}

// Tell the viewer how much of the stage the sheet covers.
function cover(point = drawer.snapPoint ?? .5) {
  const seen = Math.min(parseFloat(point) * (String(point).endsWith('px') ? 1 : innerHeight), sheetHeight)
  const px = wide.matches ? 0 : seen
  root.setProperty('--seen', seen + 'px')
  stage.style.setProperty('--inset', px + 'px')
  viewer?.inset(px + 62) // The view buttons sit above the sheet.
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

function failed(error, text) {
  console.error(error)
  $('#name').textContent = 'Anatomy unavailable'
  toast(text, { duration: Infinity, action: { label: 'Retry', onAction: () => location.reload() } })
}
async function init() {
  renderList()
  try {
    viewer = createViewer(select, view => { views.value = ['front', 'side', 'back'].includes(view) ? view : null })
    cover()
  } catch (error) {
    return failed(error, 'Unable to start 3D. Enable WebGL 2 and reload.')
  }
  try {
    try { model = await getModel(body) } catch (error) {
      if (body === 'male') throw error // the remembered body is unavailable, so fall back to the default
      console.error(error)
      toast(`The ${body} body failed to load.`)
      wantedBody = body = 'male'
      model = await getModel(body)
    }
    viewer.attach(model, body)
    layers.disabled = bodies.disabled = play.disabled = scrub.disabled = false
    bodies.value = body
    $('#prev').disabled = $('#next').disabled = !ids.length
    choose(active, !reduced, 'replace')
    if (completedFirstSetup && !openedOnLink) showMyPlan()
    saveOffline()
  } catch (error) {
    failed(error, 'Anatomy failed to load.')
  }
}
$('canvas').addEventListener('webglcontextlost', () => {
  pause()
  failed(Error('webglcontextlost'), '3D rendering was interrupted.')
})
init()

// Saves the app for offline use once it has loaded. The first pictures were fetched before that, so ask for them again.
function saveOffline() {
  if (!import.meta.env.PROD || !navigator.serviceWorker) return
  navigator.serviceWorker.oncontrollerchange = () => {
    for (const { src, naturalWidth } of results.querySelectorAll('img')) if (naturalWidth) fetch(src).catch(() => {})
    for (const { name } of performance.getEntriesByType('resource')) if (/\/models\/[\w-]+\.glb$/.test(name)) fetch(name).catch(() => {}) // models are no longer precached
  }
  navigator.serviceWorker.register('./sw.js').catch(console.warn)
}
