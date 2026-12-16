import {
  createElement, PersonStanding, Dumbbell, Mouse, CircleHelp, BicepsFlexed, Bone, Tag, Plus,
  Minus, Move, RotateCcw, Maximize, Minimize, Play, Pause, Repeat, BookOpen, ChevronDown,
  ChevronRight, Search, X, Check, SlidersHorizontal, Scan,
} from 'lucide'
import { exercises, muscles, names } from './catalog'
import { loadModel } from './model'
import { createViewer } from './viewer'

const $ = selector => document.querySelector(selector)
const icons = {
  tools:SlidersHorizontal, person:PersonStanding, weight:Dumbbell, mouse:Mouse, help:CircleHelp, biceps:BicepsFlexed,
  bone:Bone, tag:Tag, plus:Plus, minus:Minus, move:Move, reset:RotateCcw, expand:Maximize,
  play:Play, repeat:Repeat, book:BookOpen, down:ChevronDown, search:Search, close:X,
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
const clips = {curl:'curl'}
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
  button.innerHTML = (thumbnail ? `<img alt="" src="/thumbs/${id}.png">` : '') +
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
function showTargets() {
  const exercise = exercises[active]
  $('#exercise-name').textContent = exercise.name
  const list = $('#targets')
  list.replaceChildren()
  for (const role of ['primary','secondary']) {
    const title = document.createElement('div')
    title.className = 'role '+role
    title.textContent = role === 'primary' ? 'Primary' : 'Secondary'
    list.append(title,...exercise[role].map(id=>target(id,true)))
  }
  $('#steps').innerHTML = exercise.steps.map(step=>`<li>${step}</li>`).join('')
}
for (const [id, exercise] of Object.entries(exercises)) {
  const button = document.createElement('button')
  button.className = 'option'
  button.dataset.id = id
  button.innerHTML = `<img src="/thumbs/${id}.png" alt=""><span>${exercise.name}<small>${exercise.area}</small></span>`
  button.append(createElement(Check))
  pressed(button,id===active)
  button.onclick = ()=>{
    active = id
    if (innerWidth <= 820 && stage.getBoundingClientRect().top < 0) stage.scrollIntoView({block:'start'})
    for (const b of $('#options').children) pressed(b,b===button)
    showTargets()
    select(null)
    reset()
  }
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
  $('#library').hidden = play.parentElement.hidden = anatomy
  $('#camera-row').classList.toggle('solo',anatomy)
  $('aside').scrollTop = 0
  select(null)
  reset()
}
$('#anatomy').onclick = ()=>workspace(true)
$('#exercises').onclick = ()=>workspace(false)

function seek(t) {
  progress = t
  scrub.value = Math.round(t*1000)
  scrub.setAttribute('aria-valuetext', (t*3).toFixed(1)+' of 3 seconds')
  scrub.style.setProperty('--pos',t*100+'%')
  $('#current').textContent = '0:0' + Math.floor(t*3)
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
  const next = progress + (now - (previous ?? now))*rate/3000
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
  viewer.view('demo',active)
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
function reset(view= !exploring && exercises[active].upperBody && mode==='muscular' ? 'portrait' : 'front') {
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
for (const button of $('#views').children) button.onclick = ()=>viewer?.view(button.dataset.view,demo && active)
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
      const response = await fetch('/models/'+id+'.json')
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
