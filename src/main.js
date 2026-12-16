import '@ui-sdk/web/drawer'
import '@ui-sdk/web/segmented-control'
import '@ui-sdk/web/slider'
import '@ui-sdk/web/tabs'
import '@ui-sdk/web/toggle'
import '@ui-sdk/web/menu'
import '@ui-sdk/web/dialog'
import { toast } from '@ui-sdk/web/toast'
import { createElement, Play, Pause, SkipBack, SkipForward, Repeat, Ellipsis, Search, X } from 'lucide'
import { muscles, names } from './catalog'
import { demos, exercises, groups, matchesExercise } from './exercises'
import { clips } from './clips'
import { loadModel } from './model'
import { createViewer } from './viewer'

const $ = selector => document.querySelector(selector)
const icons = { play:Play, prev:SkipBack, next:SkipForward, repeat:Repeat, more:Ellipsis, search:Search, close:X }
document.querySelectorAll('[data-icon]').forEach(i => i.replaceWith(createElement(icons[i.dataset.icon])))

const [drawer, stage, play, scrub, results, query, gear, views, layers] =
  ['ui-drawer', '#stage', '#play', '#scrub', '#results', '#query', '#gear', '#views', '#layers'].map($)
const wide = matchMedia('(min-width: 821px), (orientation: landscape) and (max-height: 520px)')
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
let viewer, model, selected, active = 'push_up', area = exercises[active].area, mode = 'muscular', wanted = mode
let labels = true, loop = true, rate = 1, playing = false, demo = false, progress = 0, previous, frame, ids = []

// Sheet height and snap points depend on the safe-area insets (read from a probe element).
const probe = getComputedStyle($('#inset')), root = document.documentElement.style
let sheetHeight
function snaps() {
  sheetHeight = innerHeight - (wide.matches ? 0 : 56 + parseFloat(probe.paddingTop))
  root.setProperty('--h', sheetHeight + 'px')
  drawer.setAttribute('snap-points', wide.matches ? '1' : `${132 + parseFloat(probe.paddingBottom)}px,0.5,1`)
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
    $('#selection p').textContent = muscles[selected]?.[2] ?? ''
  }
  for (const b of $('#targets').children) b.setAttribute('aria-pressed', b.dataset.id === selected)
}
function select(id, fromList = false) {
  if (id && id === selected) id = null
  if (id) pause()
  selected = id
  if (fromList && id) {
    muscular()
    lower()
    reset(muscles[id][3] ?? 'front')
  } else repaint()
}
$('#selection button').onclick = () => { select(null); $('canvas').focus() }
// Choosing a label rebuilds the labels, so move focus to the description.
$('#annotations').onclick = () => $('#selection button').focus()
const seconds = () => clips[active]?.duration ?? 3

function showExercise() {
  const exercise = exercises[active]
  $('#name').textContent = exercise.name
  $('#targets').replaceChildren(...['primary', 'secondary'].flatMap(role => exercise[role].map(id => {
    const button = document.createElement('button')
    button.className = role
    button.dataset.id = id
    button.innerHTML = `<strong>${muscles[id][0]}</strong><small>${role === 'primary' ? 'Primary' : 'Secondary'} · ${muscles[id][1]}</small>`
    button.onclick = () => select(id, true)
    return button
  })))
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
// Only the chosen body area is drawn; a search or equipment filter looks across all areas.
function renderList() {
  const search = query.value.trim() || gear.value
  const families = (search ? Object.values(groups) : [groups[area]]).flatMap(Object.entries)
    .map(([family, members]) => [family, members.filter(id => matchesExercise(exercises[id], query.value, '', gear.value))])
    .filter(([, members]) => members.length)
  ids = families.flatMap(([, members]) => members)
  results.scrollTop = 0 // before the swap, so no layout is forced
  results.replaceChildren(...families.flatMap(([family, members]) => {
    const heading = document.createElement('h3')
    heading.textContent = family
    return [heading, ...members.map(exerciseCard)]
  }))
  if (!ids.length) results.textContent = 'No exercises match. Try another search or equipment.'
  $('#count').textContent = search ? ids.length + (ids.length === 1 ? ' exercise' : ' exercises') : ''
  markCurrent()
}

const areas = $('#areas')
areas.append(...Object.keys(groups).map(name => {
  const chip = document.createElement('ui-toggle')
  chip.setAttribute('value', name)
  chip.innerHTML = `<button>${name}</button>`
  return chip
}))
areas.value = [area]
areas.addEventListener('valuechange', e => {
  area = e.detail.value[0]
  query.value = gear.value = ''
  renderList()
})
for (const item of [...new Set(Object.values(exercises).flatMap(e => e.equipment))].sort()) gear.add(new Option(item))
$('#filters').oninput = renderList
results.onclick = e => {
  const card = e.target.closest('.exercise-card')
  if (card && model) choose(card.dataset.id)
}

function choose(id, run = true) {
  active = id
  area = exercises[id].area
  selected = null
  demo = true
  muscular()
  if (!ids.includes(id)) {
    areas.value = [area]
    query.value = gear.value = ''
    renderList()
  } else markCurrent()
  showExercise()
  results.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest' })
  repaint()
  viewer.view('demo', id, clips[id])
  progress = 0
  if (run) start()
  else {
    seek(0)
    pause()
  }
  lower()
}
function step(direction) {
  if (model && ids.length) choose(ids[ids.includes(active) ? (ids.indexOf(active) + direction + ids.length) % ids.length : 0])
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
  select(null)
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
  select(null)
  seek(progress)
}
layers.addEventListener('valuechange', e => setMode(e.detail.value))
$('#more').addEventListener('action', e => {
  const action = { in:() => viewer.zoom(1.25), out:() => viewer.zoom(.8), reset:() => { select(null); reset() }, help:() => { $('#about').open = true } }[e.detail.value]
  action?.()
})
$('[value=labels]').addEventListener('checkedchange', e => { labels = e.detail.value; repaint() })
$('[value=pan]').addEventListener('checkedchange', e => viewer?.pan(e.detail.value))

// Tell the viewer how much of the stage the sheet covers.
function cover(point = drawer.snapPoint ?? .5) {
  const seen = Math.min(parseFloat(point) * (String(point).endsWith('px') ? 1 : innerHeight), sheetHeight)
  const px = wide.matches ? 0 : seen
  root.setProperty('--seen', seen + 'px')
  stage.style.setProperty('--inset', px + 'px')
  viewer?.inset(px + 62) // The view buttons sit above the sheet.
  $('ui-tabs').inert = !wide.matches && String(point).endsWith('px')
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
    choose(active, !reduced)
  } catch (error) {
    failed(error, 'Anatomy failed to load.')
  }
}
$('canvas').addEventListener('webglcontextlost', () => {
  pause()
  failed(Error('webglcontextlost'), '3D rendering was interrupted.')
})
init()

if (import.meta.env.PROD && 'serviceWorker' in navigator) addEventListener('load', () => navigator.serviceWorker.register('./sw.js').then(() => navigator.serviceWorker.ready).then(reg => reg.active.postMessage([location.href, ...performance.getEntriesByType('resource').map(entry => entry.name)])))
