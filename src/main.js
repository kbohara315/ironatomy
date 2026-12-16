import {
  createElement, PersonStanding, Dumbbell, Mouse, CircleHelp, BicepsFlexed, Bone, Tag, Plus,
  Minus, Move, RotateCcw, Maximize, Minimize, Play, Pause, Repeat, BookOpen, ChevronDown,
  ChevronRight, Search, X, Check, SlidersHorizontal, Scan,
} from 'lucide'
import { muscles, names } from './catalog'
import { demos, exercises, groups, matchesExercise } from './exercises'
import { clips } from './clips'
import { loadModel } from './model'
import { createViewer } from './viewer'

const $ = selector => document.querySelector(selector)
const icons = {
  tools:SlidersHorizontal, person:PersonStanding, weight:Dumbbell, mouse:Mouse, help:CircleHelp, biceps:BicepsFlexed,
  bone:Bone, tag:Tag, plus:Plus, minus:Minus, move:Move, reset:RotateCcw, expand:Maximize,
  play:Play, repeat:Repeat, book:BookOpen, next:ChevronRight, down:ChevronDown, search:Search, close:X,
}
document.querySelectorAll('[data-icon]').forEach(i => i.replaceWith(createElement(icons[i.dataset.icon])))
function pressed(button,on) {
  button.setAttribute('aria-pressed',on)
}
function toggle(button) {
  const on = button.getAttribute('aria-pressed') !== 'true'
  pressed(button,on)
  return on
}
const play = $('#play')
const scrub = $('#scrub')
const notice = $('#notice')
let viewer, selected, active = 'push_up', mode = 'muscular'
let exploring = false, labels = true, loop = true, rate = 1
let playing = false, demo = false, progress = 0, previous, frame
function message(text,retry) {
  notice.hidden = !text
  notice.querySelector('span').textContent = text
  const button = notice.querySelector('button')
  button.hidden = !retry
  button.onclick = retry
}
function repaint() {
  const exercise = exploring ? null : exercises[active]
  viewer?.paint(mode,exercise,selected)
  const targets = exercise ? [...exercise.primary,...exercise.secondary] :
    ['pecs','quads','traps','calves','biceps','latissimus_dorsi','rectus_abdominis']
  const ids = selected ? [selected] : mode === 'skeletal' ? ['skull','ribs','femur','scapula','hip_bone'] : targets
  viewer?.labels(labels && !demo ? ids : [],exercise?.secondary ?? [])
  $('#labels').disabled = demo
  $('#labels').title = demo ? 'Reset to standing to see labels' : 'Show labels'
  $('#selection').hidden = !selected
  $('#selection span').textContent = names[selected] ?? ''
}
function target(id,thumbnail) {
  const button = document.createElement('button')
  pressed(button,selected === id)
  button.className = 'target'
  button.dataset.id = id
  const [name,area] = muscles[id]
  button.innerHTML = (thumbnail ? `<img alt="" src="thumbs/${id}.png">` : '') +
    `<span>${name}<small>${area}</small></span>`
  button.append(createElement(ChevronRight))
  button.onclick = () => select(id,true)
  return button
}
function select(id,fromList=false) {
  if (id && id === selected) id = null
  if (id) pause()
  if (fromList && id && mode==='skeletal') setMode('muscular')
  selected = id
  if (fromList && id) {
    if (innerWidth <= 820 && stage.getBoundingClientRect().top < 0) stage.scrollIntoView({block:'start'})
    reset(muscles[id][3] ?? 'front')
  }
  document.querySelectorAll('.description').forEach(p=>p.remove())
  document.querySelectorAll('.target').forEach(b=>{
    const chosen = b.dataset.id===selected
    pressed(b,chosen)
    if (chosen) {
      const p = document.createElement('p')
      p.className = 'description'
      p.textContent = muscles[id][2]
      b.after(p)
    }
  })
  repaint()
}
$('#selection button').onclick = ()=>select(null)
const seconds = () => clips[active]?.duration ?? 3
function showTargets() {
  const exercise = exercises[active]
  $('#exercise-name').textContent = exercise.name
  const featured = demos.includes(active)
  $('#duration').textContent = '0:0' + Math.round(seconds())
  $('#demo-gear').textContent = featured ? exercise.equipment.join(' + ') : ''
  $('#options').hidden = !featured
  $('#chosen').hidden = featured
  if (!featured) $('#chosen').replaceChildren(exerciseCard(active))
  for (const option of $('#options').children) pressed(option,option.dataset.id === active)
  const list = $('#targets')
  list.replaceChildren()
  for (const role of ['primary','secondary']) {
    if (!exercise[role].length) continue
    const title = document.createElement('div')
    title.className = 'role '+role
    title.textContent = role === 'primary' ? 'Primary' : 'Secondary'
    list.append(title,...exercise[role].map(id=>target(id,true)))
  }
  $('#steps').innerHTML = exercise.steps.map(step=>`<li>${step}</li>`).join('')
}
const catalog = $('#catalog')
const results = $('#results')
const query = $('#query')
const zone = $('#zone')
const gear = $('#gear')
const all = Object.values(exercises)
const byArea = document.createElement('optgroup')
byArea.label = 'Body area'
for (const area of Object.keys(groups)) byArea.append(new Option(area))
const byMuscle = document.createElement('optgroup')
byMuscle.label = 'Muscle · primary or secondary'
for (const id of Object.keys(muscles).sort((a,b)=>names[a].localeCompare(names[b]))) {
  byMuscle.append(new Option(names[id],id))
}
zone.append(byArea,byMuscle)
for (const item of [...new Set(all.flatMap(e=>e.equipment))].sort()) gear.add(new Option(item))
$('#browse span').textContent = all.length

function choose(id) {
  const focus = catalog.open && muscles[zone.value] ? zone.value : exercises[id].primary[0]
  if (catalog.open) catalog.close()
  active = id
  if (mode === 'skeletal') setMode('muscular')
  showTargets()
  $('aside').scrollTop = 0
  if (innerWidth <= 820 && stage.getBoundingClientRect().top < 0) stage.scrollIntoView({block:'start'})
  select(null)
  reset(exerciseView(focus))
}
const areas = $('#areas')
for (const area of ['',...Object.keys(groups)]) {
  const button = document.createElement('button')
  button.textContent = area || 'All'
  button.value = area
  button.onclick = ()=>{ zone.value = area; filterLibrary() }
  areas.append(button)
}
const equipmentArt = {
  Barbell: 'M1 12h3m3 0h10m3 0h3M4 6h3v12H4zM17 6h3v12h-3z',
  'EZ curl bar': 'M2 12h4l3-2 3 4 3-4 3 2h4M5 6v12M19 6v12',
  Kettlebell: 'M7 10C3 3 7 2 12 2s9 1 5 8M8 21a7 7 0 1 1 8 0z',
  'Cable machine': 'M3 21h10M5 21V3h12a3 3 0 0 1 3 3v6m-3 3 3-3 2 3M9 3v10M5 13h8v8M5 17h8',
  'Resistance band': 'M4 13 13 4a5 5 0 0 1 7 7l-9 9a5 5 0 0 1-7-7Zm3 2 8-8a1.4 1.4 0 0 1 2 2l-8 8a1.4 1.4 0 0 1-2-2Z',
  'Pull-up bar': 'M2 6h20M5 6v14M19 6v14M9 6v3m6-3v3',
  'Parallel bars': 'M2 19V7h12v4m-4 10V11h12v10',
  Bench: 'M2 10h20v4H2zM6 14l-2 6m14-6 2 6',
  'Back extension bench': 'M2 19h20M6 19 17 8m-5 5 6 6M14 5l6 6',
  'Step box': 'M3 7h18v12H3zM3 11h18',
  'Medicine ball': 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM6 4q9 8 0 16M18 4q-9 8 0 16',
  'Weight plate': 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
  'Ab wheel': 'M1 12h7m8 0h7M16 12a4 9 0 1 1-8 0 4 9 0 1 1 8 0Z',
  Machine: 'M2 21h20M5 21V3h14v18M5 8h14m-10-5v5m6-5v5M9 21v-8h6v8m-6-4h6',
}
const similarArt = { 'Smith machine':'Machine', 'Rowing machine':'Machine', 'Stability ball':'Medicine ball', 'Trap bar':'Barbell', Landmine:'Barbell' }
function exerciseCard(id, filterMuscle) {
  const {name, area, primary, equipment} = exercises[id]
  const card = document.createElement('button')
  card.className = 'exercise-card'
  card.dataset.id = id
  const demo = demos.includes(id)
  card.innerHTML = `<img loading="lazy" alt="" src="thumbs/${demo ? id : primary[0]}.png">
    <span><strong>${name}</strong><small>${area} · ${primary.map(key=>muscles[key][0]).join(', ')}</small>
    <small class="gear">${equipment.join(' + ')}</small></span>`
  const gear = equipment[0]
  const d = equipmentArt[similarArt[gear] ?? gear]
  const icon = d ? [['path',{d}]] : gear === 'Bodyweight' ? PersonStanding : Dumbbell
  card.querySelector('.gear').prepend(createElement(icon))
  if (filterMuscle) {
    const label = card.querySelector('small')
    const main = primary.includes(filterMuscle)
    label.className = main ? 'role primary' : 'role secondary'
    label.textContent = (main ? 'Primary' : 'Secondary') + ' · ' + names[filterMuscle]
  }
  if (demo) {
    card.querySelector('img').style.objectFit = 'contain'
  }
  if (id === active) card.setAttribute('aria-current','true')
  card.append(createElement(ChevronRight))
  card.onclick = () => card.parentElement === results ? choose(id) : openLibrary()
  return card
}
function heading(level, text, count) {
  const title = document.createElement(level)
  title.innerHTML = `${text} <small>${count}</small>`
  return title
}
function filterLibrary() {
  let total = 0
  const muscle = muscles[zone.value] ? zone.value : null
  const listing = Object.entries(groups).flatMap(([area,families]) => {
    let count = 0
    const cards = Object.entries(families).flatMap(([group,members]) => {
      const ids = members.filter(id=>matchesExercise(exercises[id],query.value,zone.value,gear.value))
      count += ids.length
      return ids.length ? [heading('h4',group,ids.length),...ids.map(id=>exerciseCard(id,muscle))] : []
    })
    total += count
    return count ? [heading('h3',area,count),...cards] : []
  })
  for (const button of areas.children) pressed(button,button.value === zone.value)
  $('#count').textContent = total + (total === 1 ? ' exercise' : ' exercises')
  $('#clear').hidden = !(query.value || zone.value || gear.value)
  results.replaceChildren(...listing)
  if (!total) results.textContent = 'No exercises match. Try another muscle or clear the filters.'
  results.scrollTop = 0
}
function openLibrary() {
  pause()
  filterLibrary()
  catalog.showModal()
}
$('#browse').onclick = openLibrary
catalog.oninput = filterLibrary
$('#clear').onclick = ()=>{
  query.value = zone.value = gear.value = ''
  filterLibrary()
}
for (const id of demos) {
  const exercise = exercises[id]
  const button = document.createElement('button')
  button.className = 'option'
  button.dataset.id = id
  button.innerHTML = `<img src="thumbs/${id}.png" alt=""><span>${exercise.name}<small>${exercise.area} · ${exercise.equipment.join(' + ')}</small></span>`
  button.append(createElement(Check))
  button.onclick = ()=>choose(id)
  $('#options').append(button)
}
showTargets()
function search() {
  const text = $('#search').value.toLowerCase().trim()
  const ids = Object.keys(muscles).filter(id=>muscles[id].slice(0,2).join(' ').toLowerCase().includes(text))
  $('#muscle-list').replaceChildren(...ids.map(id=>target(id,false)))
  if (!ids.length) $('#muscle-list').textContent = 'No matching muscles.'
}
$('#search').oninput = search
search()
function workspace(anatomy) {
  exploring = anatomy
  pressed($('#anatomy'),anatomy)
  pressed($('#exercises'),!anatomy)
  $('#explorer').hidden = !anatomy
  $('#library').hidden = anatomy
  $('aside').scrollTop = 0
  select(null)
  reset()
}
$('#anatomy').onclick = ()=>workspace(true)
$('#exercises').onclick = ()=>workspace(false)

function seek(t) {
  progress = t
  scrub.value = Math.round(t*1000)
  scrub.setAttribute('aria-valuetext', (t*seconds()).toFixed(1)+' of '+seconds()+' seconds')
  scrub.style.setProperty('--pos',t*100+'%')
  $('#current').textContent = '0:0' + Math.floor(t*seconds())
  viewer?.pose(demo ? clips[active] : null,t)
}
function pause() {
  viewer?.playback(false)
  playing = false
  cancelAnimationFrame(frame)
  play.replaceChildren(createElement(Play))
  play.setAttribute('aria-label','Play animation')
}
function tick(now) {
  const next = progress + (now - (previous ?? now))*rate/(seconds()*1000)
  previous = now
  if (next>=1 && !loop) {
    seek(1)
    pause()
    return
  }
  seek(next%1)
  frame = requestAnimationFrame(tick)
}
function begin() {
  if (demo) return
  demo = true
  select(null)
  viewer.view('demo',active,clips[active])
}
play.onclick = ()=>{
  if (playing) return pause()
  begin()
  seek(progress===1 ? 0 : progress)
  playing = true
  viewer.playback(true)
  play.replaceChildren(createElement(Pause))
  play.setAttribute('aria-label','Pause animation')
  previous = null
  frame = requestAnimationFrame(tick)
}
scrub.oninput = ()=>{
  pause()
  begin()
  seek(Number(scrub.value)/1000)
}
$('#speed').onclick = e=>{
  rate = rate===2 ? .5 : rate+.5
  e.currentTarget.textContent = rate+'×'
}
$('#repeat').onclick = e=>{ loop = toggle(e.currentTarget) }
function exerciseView(muscle) {
  if (muscle === 'deltoid_lateral') return 'shoulder'
  if (muscles[muscle][3] === 'back') return 'back'
  return exercises[active].upperBody && mode === 'muscular' ? 'portrait' : 'front'
}
function reset(view) {
  $('#player').hidden = exploring
  $('#camera-row').classList.toggle('solo',exploring)
  view ??= exploring ? 'front' : exerciseView(exercises[active].primary[0])
  pause()
  demo = false
  repaint()
  viewer?.view(view)
  seek(0)
}
$('#reset').onclick = ()=>{
  cameraTools(false)
  pressed($('#pan'),false)
  viewer?.pan(false)
  select(null)
  reset()
}
$('#plus').onclick = ()=>viewer?.zoom(1.25)
$('#minus').onclick = ()=>viewer?.zoom(.8)
$('#pan').onclick = e=>viewer?.pan(toggle(e.currentTarget))
$('#labels').onclick = e=>{
  labels = toggle(e.currentTarget)
  repaint()
}
for (const button of $('#views').children) button.onclick = ()=>demo ? viewer.view(button.dataset.view,active,clips[active]) : viewer?.view(button.dataset.view)
function setMode(layer) {
  mode = layer
  for (const b of $('#layers').children) pressed(b,b.dataset.mode===mode)
  select(null)
  seek(progress)
}
for (const b of $('#layers').children) b.onclick = ()=>setMode(b.dataset.mode)

const stage = $('#stage')
const tools = $('#tools-toggle')
function cameraTools(open) {
  tools.setAttribute('aria-expanded',open)
  $('#camera-tools').classList.toggle('open',open)
}
tools.onclick = () => cameraTools(tools.getAttribute('aria-expanded') !== 'true')
document.addEventListener('pointerdown',e=>{
  if (tools.getAttribute('aria-expanded') === 'true' && !e.target.closest('#camera-tools,#tools-toggle')) cameraTools(false)
})
$('#framing').onclick = () => {
  if (!viewer?.toggleFraming()) $('#reset').click()
}
const expand = $('#expand')
function expanded() {
  const on = document.fullscreenElement || stage.classList.contains('expanded')
  expand.replaceChildren(createElement(on ? Minimize : Maximize))
  expand.title = on ? 'Exit full screen' : 'Full screen'
  expand.setAttribute('aria-label',expand.title)
}
document.onfullscreenchange = expanded
expand.onclick = async ()=>{
  cameraTools(false)
  if (document.fullscreenElement) return document.exitFullscreen()
  if (document.fullscreenEnabled && !stage.classList.contains('expanded')) {
    try { await stage.requestFullscreen(); return } catch { /* Embedded browsers may deny fullscreen. */ }
  }
  stage.classList.toggle('expanded')
  expanded()
}
document.addEventListener('keydown',e=>{
  if (e.key==='Escape') cameraTools(false)
  if (e.key==='Escape' && stage.classList.contains('expanded')) expand.click()
})
function guide(about) {
  $('#instructions').hidden = about
  $('#credits').hidden = !about && innerWidth>600
  $('#guide').showModal()
}
$('#controls').onclick = ()=>guide(false)
$('#about').onclick = ()=>guide(innerWidth>600)
document.querySelector('details').ontoggle = e=>{
  if (e.currentTarget.open) e.currentTarget.scrollIntoView({block:'nearest'})
}

async function init() {
  let model
  play.disabled = scrub.disabled = true
  const simple = $('[data-mode=simplified]')
  simple.disabled = true
  try {
    viewer = createViewer(select,view=>{
      for (const b of $('#views').children) pressed(b,b.dataset.view===view)
    },framing=>{
      const button = $('#framing')
      const [icon,label] = framing === 'detail' ? [PersonStanding,'Show full body']
        : framing === 'full' ? [Scan,'Focus on upper body'] : [RotateCcw,'Reset view and pose']
      button.replaceChildren(createElement(icon))
      button.setAttribute('aria-label',label)
    })
    model = await loadModel()
    viewer.attach(model)
    reset()
    message()
  } catch (error) {
    console.error(error)
    message(viewer ? 'Anatomy failed to load.' : 'Unable to start 3D. Enable WebGL 2 and reload.',()=>location.reload())
    return
  }
  try {
    await Promise.all([model.loadSimple(), ...['push_up','squat'].map(async id=>{
      const response = await fetch('models/'+id+'.json')
      if (!response.ok) throw Error('Missing exercise motion')
      clips[id] = await response.json()
    })])
    simple.disabled = play.disabled = scrub.disabled = false
  } catch (error) {
    console.error(error)
    message('Some viewer assets did not load.',()=>location.reload())
  }
}
$('canvas').addEventListener('webglcontextlost',()=>{
  pause()
  message('3D rendering was interrupted.',()=>location.reload())
})
init()
