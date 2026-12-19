import { groups } from './exercises.js'

// Families map to their main movement. ID overrides separate accessories and mixed families.
const family = {
  'Presses':['push_h','compound'], 'Flyes':['push_h','isolation'], 'Push-ups and dips':['push_h','secondary'],
  'Pull-ups':['pull_v','compound'], 'Pulldowns':['pull_v','compound'], 'Rows':['pull_h','compound'], 'Traps and lower back':['isolation','isolation'],
  'Overhead presses':['push_v','compound'], 'Side and front raises':['isolation','isolation'], 'Rear shoulder':['isolation','isolation'],
  'Biceps curls':['isolation','isolation'], 'Hammer and reverse curls':['isolation','isolation'], 'Triceps':['isolation','isolation'],
  'Squats':['squat','compound'], 'Lunges and step-ups':['squat','secondary'], 'Leg machines':['squat','isolation'], 'Hamstrings':['hinge','compound'], 'Calves and shins':['isolation','isolation'], 'Jumps':['conditioning','conditioning'],
  'Thrusts and bridges':['hinge','secondary'], 'Kickbacks and hinges':['hinge','secondary'], 'Side glutes':['isolation','isolation'],
  'Crunches and sit-ups':['core','core'], 'Leg raises':['core','core'], 'Planks and stability':['core','core'], 'Obliques and rotation':['core','core'],
  'Deadlifts':['hinge','compound'], 'Power and loaded lifts':['hinge','secondary'], 'Conditioning':['conditioning','conditioning'],
}
const overrides = {
  dip:['push_h','compound'], single_press:['push_h','secondary'], pullover:['pull_v','isolation'], scapular_pull_up:['pull_v','secondary'], straight_pulldown:['pull_v','isolation'],
  shrug:['isolation','isolation'], barbell_shrug:['isolation','isolation'], good_morning:['hinge','secondary'], superman:['hinge','secondary'],
  single_cable_row:['pull_h','secondary'], dumbbell_row:['pull_h','secondary'], kettlebell_row:['pull_h','secondary'], upright_row:['pull_h','secondary'], face_pull:['pull_h','secondary'], pull_apart:['isolation','isolation'], y_raise:['isolation','isolation'], close_press:['push_h','secondary'], diamond:['push_h','secondary'], bench_dip:['push_h','secondary'],
  pike_push_up:['push_v','secondary'], handstand_push_up:['push_v','compound'], wall_sit:['isolation','isolation'], sissy_squat:['isolation','isolation'], leg_press:['squat','compound'], leg_extension:['isolation','isolation'], adduction:['isolation','isolation'], romanian:['hinge','compound'], dumbbell_rdl:['hinge','compound'], single_rdl:['hinge','secondary'], leg_curl:['isolation','isolation'], lying_curl:['isolation','isolation'], ball_leg_curl:['isolation','isolation'], nordic_curl:['isolation','isolation'],
  calf_raise:['isolation','isolation'], single_calf_raise:['isolation','isolation'], seated_calf:['isolation','isolation'], leg_press_calf:['isolation','isolation'], shin_raise:['isolation','isolation'],
  hip_thrust:['hinge','compound'], single_hip_thrust:['hinge','secondary'], bridge:['hinge','secondary'], single_bridge:['hinge','secondary'], frog_pump:['hinge','isolation'], cable_kickback:['hinge','isolation'], donkey_kick:['hinge','isolation'], pull_through:['hinge','secondary'], back_extension:['hinge','secondary'], reverse_hyper:['hinge','secondary'],
  power_clean:['hinge','compound'], clean_press:['hinge','compound'], dumbbell_snatch:['hinge','compound'], thruster:['squat','compound'], swing:['hinge','compound'], wall_ball:['conditioning','conditioning'], ball_slam:['conditioning','conditioning'], farmer_carry:['carry','secondary'],
  burpee:['conditioning','conditioning'], mountain_climber:['conditioning','conditioning'], jumping_jack:['conditioning','conditioning'], high_knees:['conditioning','conditioning'], skater_jump:['conditioning','conditioning'], inchworm:['conditioning','conditioning'], jump_rope:['conditioning','conditioning'], battle_ropes:['conditioning','conditioning'], rowing_machine:['conditioning','conditioning'],
}
export const classification = Object.freeze(Object.fromEntries(Object.entries(groups).flatMap(([, families]) => Object.entries(families).flatMap(([name, ids]) => ids.map(id => {
  const [pattern, phase] = overrides[id] || family[name]
  return [id, { pattern, phase }]
})))))

// Beginner plans avoid explosive, technical lifts and difficult inverted pressing.
export const beginnerExcluded = Object.freeze(['power_clean','clean_press','dumbbell_snatch','overhead_squat','zercher_squat','handstand_push_up'])
const advanced = new Set(beginnerExcluded)
const holdIds = new Set(['plank','side_plank','wall_sit','hollow_rock','farmer_carry'])
const sideIds = new Set(['side_plank','single_press','single_pulldown','single_cable_row','dumbbell_row','single_rdl','single_calf_raise','single_hip_thrust','single_bridge','cable_kickback','cable_raise','single_extension','single_pushdown','lunge','reverse_lunge','split_squat','step_up','lateral_lunge','pallof','cable_abduction','side_leg_raise','fire_hydrant','single_calf_raise','dumbbell_snatch','clean_press'])
const GOALS = { muscle:[[8,12],90], strength:[[4,6],150], fatloss:[[10,15],45], endurance:[[15,20],45], active:[[8,12],60] }
const levels = { beginner:2, intermediate:3, advanced:4 }
const phaseOrder = ['compound','secondary','isolation','core','conditioning']
const primaryMuscles = (catalog, id) => catalog[id].primary || []
const itemCost = item => item.sets * ((item.holdSeconds ?? item.reps[1] * 3) * (item.perSide ? 2 : 1) + item.restSeconds)
const gearName = gear => gear || 'the selected equipment'
const byId = (a, b) => a < b ? -1 : a > b ? 1 : 0

const poolCache = new WeakMap()
function candidatePools(catalog, gear, level) {
  let cache = poolCache.get(catalog)
  if (!cache) poolCache.set(catalog, cache = new Map())
  const key = `${gear}\0${level}`
  if (cache.has(key)) return cache.get(key)
  const patterns = new Map()
  const candidates = Object.keys(catalog).filter(id => classification[id] && ( !gear || catalog[id].equipment.every(e => e === 'Bodyweight' || e === gear)) && !(level === 'beginner' && advanced.has(id)))
  for (const id of candidates) {
    const pattern = classification[id].pattern
    if (!patterns.has(pattern)) patterns.set(pattern, [])
    patterns.get(pattern).push(id)
  }
  for (const ids of patterns.values()) ids.sort(byId)
  const result = { candidates, patterns }
  cache.set(key, result)
  return result
}

export function recommend(profile = {}, exercises = {}) {
  const days = Number.isInteger(profile.days) && profile.days >= 1 && profile.days <= 7 ? profile.days : 3
  const split = days <= 3 ? Array(days).fill('Full body') : days === 4 ? ['Upper','Lower','Upper','Lower'] : days === 5 ? ['Upper','Lower','Push','Pull','Legs'] : ['Push','Pull','Legs','Push','Pull','Legs',...(days === 7 ? ['Rest'] : [])]
  const matching = Object.keys(exercises).filter(id => !profile.gear || exercises[id]?.equipment?.includes(profile.gear))
  const count = Math.min(10,Math.max(1,Math.floor((Number.isFinite(profile.minutes) ? profile.minutes : 30)/8)),matching.length)
  const goal = { muscle:['8–12',90], fatloss:['10–15',75], strength:['4–6',150], endurance:['15–20',60], active:['8–12',75] }[profile.goal] || ['8–12',75]
  const groupNames = Object.keys(groups), available = groupNames.filter(group => groups[group] && Object.values(groups[group]).flat().some(id => matching.includes(id)))
  const defaultArea = profile.focus?.find(area => available.includes(area)) || (available.includes('Full body') ? 'Full body' : available[0] || null)
  return { count, sets:{ beginner:2,intermediate:3,advanced:4 }[profile.level] || 2, reps:goal[0], restSeconds:goal[1], split, defaultArea }
}

function makeDays(days, focus) {
  const specs = []
  if (days <= 3) {
    for (let d=0; d<days; d++) {
      const lower = d % 2 ? 'hinge' : 'squat'
      const push = focus.includes('Chest') || d % 2 === 0 ? 'push_h' : 'push_v'
      const pull = d % 2 ? 'pull_v' : 'pull_h'
      specs.push({ label:`Full body ${String.fromCharCode(65+d)}`, kind:'full', anchors:[{patterns:[lower,lower==='hinge'?'squat':'hinge'],phases:['compound','secondary']},{patterns:[push,push==='push_h'?'push_v':'push_h'],phases:['compound','secondary']},{patterns:[pull,pull==='pull_h'?'pull_v':'pull_h'],phases:['compound','secondary'],areas:['Back']}], extras:[{patterns:['core'],phases:['core']}] })
    }
    return specs
  }
  const split = days === 4 ? ['Upper A','Lower A','Upper B','Lower B'] : days === 5 ? ['Upper','Lower','Push','Pull','Legs'] : ['Push','Pull','Legs','Push','Pull','Legs','Active recovery']
  for (const label of split.slice(0,days)) {
    if (label.startsWith('Upper')) specs.push({label,kind:'upper',anchors:[{patterns:['push_h','push_v'],phases:['compound','secondary']},{patterns:['push_v','push_h'],phases:['compound','secondary']},{patterns:['pull_h','pull_v'],phases:['compound','secondary'],areas:['Back']},{patterns:['pull_v','pull_h'],phases:['compound','secondary'],areas:['Back']}]})
    else if (label === 'Push') specs.push({label,kind:'push',anchors:[{patterns:['push_h','push_v'],phases:['compound','secondary']},{patterns:['push_v','push_h'],phases:['compound','secondary']}]})
    else if (label === 'Pull') specs.push({label,kind:'pull',anchors:[{patterns:['pull_h','pull_v'],phases:['compound','secondary'],areas:['Back']},{patterns:['pull_v','pull_h'],phases:['compound','secondary'],areas:['Back']}]})
    else if (label.startsWith('Lower') || label === 'Legs') specs.push({label,kind:'lower',anchors:[{patterns:['squat'],phases:['compound','secondary']},{patterns:['hinge'],phases:['compound','secondary']},{patterns:['isolation'],areas:['Legs'],groups:['Calves and shins'],phases:['isolation']},{patterns:['core'],phases:['core']}]})
    else specs.push({label,kind:'recovery',anchors:[{patterns:['core'],phases:['core']},{patterns:['conditioning'],phases:['conditioning']}]})
  }
  return specs
}

function fitsDay(id, spec, catalog) {
  const { pattern } = classification[id], area = catalog[id].area
  if (spec.kind === 'full') return true
  if (spec.kind === 'upper') return ['Chest','Back','Shoulders','Arms'].includes(area) && (['push_h','push_v','pull_h','pull_v'].includes(pattern) || (pattern==='isolation' && ['Shoulders','Arms'].includes(area)))
  if (spec.kind === 'push') return ['Chest','Shoulders','Arms'].includes(area) && (['push_h','push_v'].includes(pattern) || (pattern==='isolation' && ['Shoulders','Arms'].includes(area)))
  if (spec.kind === 'pull') return ['Back','Shoulders','Arms'].includes(area) && (['pull_h','pull_v'].includes(pattern) || (pattern==='isolation' && ['Shoulders','Arms'].includes(area)))
  if (spec.kind === 'lower') return ['Legs','Glutes','Core'].includes(area) && ['squat','hinge','core','isolation'].includes(pattern)
  return ['Core','Full body','Legs','Glutes'].includes(area) && ['core','conditioning','isolation'].includes(pattern) && classification[id].phase !== 'compound'
}

function itemFor(id, goal, level) {
  const { phase } = classification[id], [goalReps, restSeconds] = GOALS[goal] || GOALS.active
  const reps = goal === 'strength' && phase !== 'compound' ? [8,12] : goalReps
  const holdSeconds = holdIds.has(id) ? ({beginner:20,intermediate:30,advanced:40}[level] || 20) : null
  return { id, phase, sets:1, reps:holdSeconds ? null : reps, holdSeconds, perSide:sideIds.has(id), restSeconds }
}

function overlap(catalog, a, b) {
  const muscles = new Set(a.flatMap(item => primaryMuscles(catalog,item.id)))
  return new Set(b.flatMap(item => primaryMuscles(catalog,item.id))).size
    ? [...new Set(b.flatMap(item => primaryMuscles(catalog,item.id)))].filter(muscle => muscles.has(muscle)).length : 0
}

export function buildPlan(profile = {}, catalog = {}) {
  const days = Math.max(1,Math.min(7,Number.isInteger(profile.days) ? profile.days : 3))
  const minutes = Number.isFinite(profile.minutes) ? profile.minutes : 30
  const goal = GOALS[profile.goal] ? profile.goal : 'active'
  const level = levels[profile.level] ? profile.level : 'beginner'
  const gear = profile.gear || ''
  const focus = Array.isArray(profile.focus) ? profile.focus : []
  const targetSets = levels[level], budget = Math.max(0,minutes*60-300)
  const pool = candidatePools(catalog,gear,level)
  const specs = makeDays(days,focus), schedule = specs.map(() => [])
  const weeklyPatternCount = new Map(), weeklyExerciseCount = new Map()
  const dayFamilyCount = schedule.map(()=>new Map()), dayMuscles = schedule.map(()=>new Set())
  const warnings = []
  const add = (dayIndex,item) => {
    schedule[dayIndex].push(item)
    weeklyExerciseCount.set(item.id,(weeklyExerciseCount.get(item.id)||0)+1)
    const group=catalog[item.id].group
    if (group) dayFamilyCount[dayIndex].set(group,(dayFamilyCount[dayIndex].get(group)||0)+1)
    for (const muscle of primaryMuscles(catalog,item.id)) dayMuscles[dayIndex].add(muscle)
    weeklyPatternCount.set(classification[item.id].pattern,(weeklyPatternCount.get(classification[item.id].pattern)||0)+1)
  }

  const score = (id, dayIndex) => {
    const ex = catalog[id], info = classification[id]
    const weeklyRepeats = weeklyExerciseCount.get(id)||0
    const familyRepeats = ex.group ? dayFamilyCount[dayIndex].get(ex.group)||0 : 0
    const adjacent = [dayMuscles[(dayIndex+days-1)%days],dayMuscles[(dayIndex+1)%days]]
    const muscleOverlap = primaryMuscles(catalog,id).reduce((n,muscle)=>n+adjacent.filter(set=>set.has(muscle)).length,0)
    let value = (6 / (1 + (weeklyPatternCount.get(info.pattern) || 0)))
    if (focus.includes(ex.area)) value += 4
    if (gear && ex.equipment.includes(gear)) value += 3
    if ((goal === 'strength' || goal === 'muscle') && info.phase === 'compound') value += 3
    if ((goal === 'fatloss' || goal === 'endurance') && info.phase === 'conditioning') value += 3
    if (familyRepeats) value -= familyRepeats * 4
    if (weeklyRepeats) value -= weeklyRepeats * 3
    return value - muscleOverlap * 2
  }
  const choose = (patterns, dayIndex, spec, {areas, phases, groups:exerciseGroups, exclude=[], requireNonOverlap=true}={}) => {
    for (const pattern of patterns) {
      let ids = (pool.patterns.get(pattern) || []).filter(id => fitsDay(id,spec,catalog) && (!areas || areas.includes(catalog[id].area)) && (!exerciseGroups || exerciseGroups.includes(catalog[id].group)) && (!phases || phases.includes(classification[id].phase)) && !exclude.includes(id) && !schedule[dayIndex].some(item => item.id === id))
      if (!ids.length) continue
      if (requireNonOverlap) {
        const neighbors = [dayMuscles[(dayIndex+days-1)%days],dayMuscles[(dayIndex+1)%days]]
        const clean = ids.filter(id => primaryMuscles(catalog,id).every(muscle=>neighbors.every(set=>!set.has(muscle))))
        if (clean.length) ids = clean
      }
      ids = ids.map(id=>[id,score(id,dayIndex)])
      ids.sort((a,b) => b[1]-a[1] || byId(a[0],b[0]))
      return ids[0][0]
    }
    return null
  }

  // First place each split's main lifts. The first fitting alternative keeps low-time days usable.
  for (let d=0; d<days; d++) {
    const spec = specs[d]
    for (const slot of spec.anchors) {
      const id = choose(slot.patterns,d,spec,{areas:slot.areas, groups:slot.groups, phases:slot.phases})
      if (!id) continue
      const item = itemFor(id,goal,level)
      if (schedule[d].reduce((n,x)=>n+itemCost(x),0)+itemCost(item) <= budget) {
        add(d,item)
      } else warnings.push(`${spec.label}: the time budget cannot fit every main movement.`)
    }
  }

  const increaseSets = d => {
    let changed = true
    while (changed) {
      changed = false
      for (const item of schedule[d]) {
        if (goal==='fatloss' && item.phase==='conditioning') continue
        const dailyTarget = specs[d].kind==='recovery' ? 1 : targetSets
        const limit = item.phase === 'compound' ? dailyTarget : Math.min(3,dailyTarget)
        if (item.sets >= limit) continue
        item.sets++
        if (schedule[d].reduce((n,x)=>n+itemCost(x),0) <= budget) changed = true
        else item.sets--
      }
    }
  }

  for (let d=0; d<days; d++) {
    const spec = specs[d]
    const maxExercises = spec.kind==='recovery' ? 4 : minutes <= 15 ? 5 : 8, finisherNeeded = goal === 'fatloss'
    for (const extra of spec.extras || []) {
      if (schedule[d].length >= maxExercises - (finisherNeeded ? 1 : 0)) break
      const id = choose(extra.patterns,d,spec,{areas:extra.areas,groups:extra.groups,phases:extra.phases})
      if (!id) continue
      const item = itemFor(id,goal,level)
      if (schedule[d].reduce((n,x)=>n+itemCost(x),0)+itemCost(item) <= budget) add(d,item)
    }
    let hasFinisher = false
    if (finisherNeeded && schedule[d].length < maxExercises) {
      const id = choose(['conditioning'],d,{...spec,kind:'full'},{requireNonOverlap:false})
      if (id) {
        const finisher = itemFor(id,goal,level)
        if (schedule[d].reduce((n,x)=>n+itemCost(x),0)+itemCost(finisher)<=budget) {
          add(d,finisher)
          hasFinisher = true
        }
      }
    }
    const limit = maxExercises - (hasFinisher ? 1 : 0)
    while (schedule[d].length < limit) {
      const used = new Set(schedule[d].map(item=>item.id))
      let options = pool.candidates.filter(id => fitsDay(id,spec,catalog) && !used.has(id) && !(classification[id].phase==='conditioning' && spec.kind!=='recovery') && !(spec.kind==='full' && gear==='Bodyweight' && level==='beginner' && !['Legs','Glutes','Chest','Core','Full body'].includes(catalog[id].area)))
      if (!options.length) break
      const ranked=options.map(id=>[id,score(id,d)]).sort((a,b)=>b[1]-a[1]||byId(a[0],b[0]))
      const currentCost=schedule[d].reduce((n,x)=>n+itemCost(x),0)
      const next=ranked.find(([id])=>currentCost+itemCost(itemFor(id,goal,level))<=budget)
      if (!next) break
      const item = itemFor(next[0],goal,level)
      add(d,item)
    }
    increaseSets(d)
  }

  // One final adjacent-day pass checks every listed primary muscle, including week wrap.
  for (const d of [0]) {
    const prev=(d+days-1)%days, next=(d+1)%days
    if (prev===d) continue
    for (let i=0; i<schedule[d].length; i++) {
      const current=schedule[d][i]
      if (!overlap(catalog,schedule[prev], [current]) && !overlap(catalog,schedule[next], [current])) continue
      const spec=specs[d], alternatives=(pool.patterns.get(classification[current.id].pattern)||[]).filter(id=>fitsDay(id,spec,catalog)&&classification[id].phase===current.phase&&(current.phase!=='isolation'||catalog[id].group===catalog[current.id].group)&&!schedule[d].some((item,j)=>j!==i&&item.id===id)&&!overlap(catalog,schedule[prev],[{id}])&&!overlap(catalog,schedule[next],[{id}]))
      alternatives.sort((a,b)=>score(b,d)-score(a,d)||byId(a,b))
      if(alternatives.length) current.id=alternatives[0]
    }
  }

  const result = schedule.map((items,d) => {
    const ordered = [...items].sort((a,b)=>phaseOrder.indexOf(a.phase)-phaseOrder.indexOf(b.phase)||byId(a.id,b.id))
    const totalSeconds=300+ordered.reduce((n,item)=>n+itemCost(item),0)
    const dailyTarget=specs[d].kind==='recovery'?1:targetSets
    if (ordered.some(item=>item.sets < (item.phase==='compound'?dailyTarget:Math.min(3,dailyTarget)) && item.phase!=='conditioning')) warnings.push(`${specs[d].label}: volume was reduced to fit ${minutes} minutes.`)
    return {label:specs[d].label,warmupSeconds:180,exercises:ordered,cooldownSeconds:120,totalSeconds}
  })

  const selected = new Set(result.flatMap(day=>day.exercises.map(item=>classification[item.id].pattern)))
  const has = pattern => (pool.patterns.get(pattern)||[]).length>0
  if (!selected.has('push_h') && !selected.has('push_v') && !has('push_h') && !has('push_v')) warnings.push(`No pushing exercise is available with ${gearName(gear)}.`)
  const hasRow = (pool.patterns.get('pull_h')||[]).some(id=>catalog[id].area==='Back' && classification[id].phase!=='isolation')
  const hasVerticalPull = (pool.patterns.get('pull_v')||[]).some(id=>catalog[id].area==='Back' && classification[id].phase!=='isolation')
  if (!selected.has('pull_h') && !selected.has('pull_v') && !hasRow && !hasVerticalPull) warnings.push(`No pulling exercise is available with ${gearName(gear)}; back work is limited.`)
  else if (!selected.has('pull_v') && !hasVerticalPull && hasRow) warnings.push(`No vertical pulling exercise is available with ${gearName(gear)}, so the plan uses rows instead.`)
  if (!selected.has('squat') && !has('squat')) warnings.push(`No squat movement is available with ${gearName(gear)}.`)
  if (!selected.has('hinge') && !has('hinge')) warnings.push(`No hinge movement is available with ${gearName(gear)}.`)
  if (!selected.has('core') && !has('core')) warnings.push(`No core exercise is available with ${gearName(gear)}.`)
  for (const area of focus) if (!pool.candidates.some(id=>catalog[id].area===area)) warnings.push(`${area} exercises are not available with ${gearName(gear)}.`)
  return { days:result, warnings:[...new Set(warnings)] }
}
