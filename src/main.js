import '@ui-sdk/web/drawer'
import '@ui-sdk/web/segmented-control'
import '@ui-sdk/web/slider'
import '@ui-sdk/web/tabs'
import '@ui-sdk/web/toggle'
import '@ui-sdk/web/menu'
import '@ui-sdk/web/dialog'
import '@ui-sdk/web/select'
import { toast } from '@ui-sdk/web/toast'
import { createElement, Play, Pause, SkipBack, SkipForward, Repeat, Ellipsis, Search, X, ChevronDown } from 'lucide'
import { muscles, names } from './catalog'
import { exercises, groups, searchScore } from './exercises'
import { equipment, idFromHash, load, remember, save, sections } from './library'
import { clips } from './clips'
import { loadModel } from './model'
import { createViewer } from './viewer'

const $ = selector => document.querySelector(selector)
const icons = { play:Play, prev:SkipBack, next:SkipForward, repeat:Repeat, more:Ellipsis, search:Search, close:X, down:ChevronDown }
document.querySelectorAll('[data-icon]').forEach(i => i.replaceWith(createElement(icons[i.dataset.icon])))

const [drawer, stage, play, scrub, results, views, layers, areas] =
  ['ui-drawer', '#stage', '#play', '#scrub', '#results', '#views', '#layers', '#areas'].map($)
const wide = matchMedia('(min-width: 821px), (orientation: landscape) and (max-height: 520px)')
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
const saved = load(), PAGE = 40
// Opens on the link, else the last body area. A first visit opens the push-up demo.
let active = idFromHash(location.hash) ?? saved.recent.find(id => exercises[id].area === saved.area) ?? (saved.area ? Object.values(groups[saved.area])[0][0] : 'push_up')
let viewer, model, selected, area = exercises[active].area, tab = area, muscle = null, gear = saved.gear, recent = saved.recent, limit = PAGE, mode = 'muscular', wanted = mode
let labels = true, loop = true, rate = 1, playing = false, demo = false, progress = 0, previous, frame, ids = []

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
  }
  if (fromList && id) {
    muscular()
    lower()
    reset(muscles[id][3] ?? 'front')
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
  card.setAttribute('aria-label', name)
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
  else if (ids.length > limit) {
    const button = document.createElement('button')
    button.className = 'more'
    button.textContent = `Show ${Math.min(PAGE, ids.length - limit)} more`
    button.onclick = () => { limit += PAGE; renderList(true) }
    results.append(button)
  }
  chips()
  markCurrent()
}

// Chips: muscle and equipment filters you can remove, and the body areas.
const recentChip = document.createElement('ui-toggle')
recentChip.setAttribute('value', 'Recent')
recentChip.innerHTML = '<button>Recent</button>'
function chips() {
  const filters = { muscle: muscle && names[muscle], equip: gear }
  for (const [id, text] of Object.entries(filters)) {
    const chip = $('#' + id)
    chip.hidden = !text
    chip.firstChild.textContent = text
    chip.setAttribute('aria-label', `Remove ${text} filter`)
  }
  if (recent.length && !recentChip.isConnected) areas.prepend(recentChip)
  areas.value = muscle ? [] : [tab]
}
areas.append(...Object.keys(groups).map(name => {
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
const persist = () => save({ area, gear, recent })
// select() toggles a selected muscle off, which also drops the filter.
$('#muscle').onclick = () => { selected = muscle; select(muscle) }
$('#equip').onclick = () => setGear('')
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
  if (at < 0) { // the exercise is outside this list: show its body area, and drop a filter that hides it
    muscle = null
    tab = area
    renderList()
    if (!ids.includes(id)) setGear('')
  } else if (at >= limit) {
    limit = Math.ceil((at + 1) / PAGE) * PAGE
    renderList(true)
  } else markCurrent()
  chips()
  if (nav) history[nav + 'State'](null, '', '#' + id)
  persist()
  showExercise()
  results.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest' })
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
  try { await model.need(layer) } catch (error) {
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
$('#more').addEventListener('action', e => {
  const action = { in:() => viewer.zoom(1.25), out:() => viewer.zoom(.8), reset:() => { selected = null; reset() }, copy:copyLink, help:() => { $('#about').open = true } }[e.detail.value]
  action?.()
})
$('[value=labels]').addEventListener('checkedchange', e => { labels = e.detail.value; repaint() })
$('[value=pan]').addEventListener('checkedchange', e => viewer?.pan(e.detail.value))

// Search. The field lives in the full-height filter row; the button in the chip row raises the sheet
// and focuses it. The combobox code loads on first use. Its list holds only the best matches.
const field = $('#search input')
let box, loading
function fill(text = field.value) {
  if (!box) return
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
  loading ??= import('@ui-sdk/web/combobox').then(() => {
    box = $('#search')
    box.filter = false
    box.addEventListener('querychange', e => fill(e.detail.value))
    box.addEventListener('valuechange', e => {
      if (!e.detail.value || !model) return
      pick(e.detail.value, 'push')
      box.api.clear()
      field.blur()
    })
    fill()
  }).catch(error => {
    console.error(error)
    loading = null
    toast('Search failed to load. Tap search to try again.')
  })
}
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
function half() {
  drawer.snapPoint = .5
  cover(.5)
}
function lower() {
  if (drawer.snapPoint === 1 && !wide.matches) half()
}
drawer.addEventListener('snappointchange', e => cover(e.detail.value))
addEventListener('resize', () => { snaps(); cover() })
wide.onchange = () => { if (!wide.matches) half() }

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
    model = await loadModel()
    viewer.attach(model)
    layers.disabled = play.disabled = scrub.disabled = $('#prev').disabled = $('#next').disabled = false
    choose(active, !reduced, 'replace')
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
  }
  navigator.serviceWorker.register('./sw.js').catch(console.warn)
}
