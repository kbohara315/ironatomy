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

// Beginner plans avoid hard variations, setup-heavy moves and high-impact work.
export const beginnerExcluded = Object.freeze(['archer_push_up','bench_dip','box_jump','burpee','chin_up','clap_push_up','clean_press','cossack_squat','decline_push_up','diamond','dip','dumbbell_snatch','handstand_push_up','high_knees','jump_rope','jump_squat','neutral_pull_up','nordic_curl','overhead_squat','pike_push_up','pistol_squat','pull_up','push_press','rollout','sissy_squat','skater_jump','toes_to_bar','v_up','hanging_leg_raise','wide_pull_up','wall_ball','zercher_squat'])
const beginner = new Set(beginnerExcluded)
const advancedOnly = new Set(['ball_slam','box_jump','burpee','chin_up','clap_push_up','clean_press','dumbbell_snatch','handstand_push_up','high_knees','jump_rope','jump_squat','neutral_pull_up','overhead_squat','power_clean','pull_up','skater_jump','swing','thruster','wall_ball','wide_pull_up'])
// This catalog entry is only an unloaded practice motion, not a usable resistance exercise.
export const plannerExcluded = Object.freeze(['curl','inchworm'])
const excluded = new Set(plannerExcluded)
const holdIds = new Set(['plank','side_plank','wall_sit','farmer_carry'])
const sideIds = new Set(['archer_push_up','barbell_lunge','bird_dog','cable_abduction','cable_kickback','cable_raise','clamshell','concentration_curl','cossack_squat','cross_hammer','curtsy_lunge','dumbbell_row','dumbbell_snatch','donkey_kick','fire_hydrant','kettlebell_press','landmine_press','lateral_lunge','lunge','pallof','pistol_squat','reverse_lunge','side_bend','side_leg_raise','side_plank','single_bridge','single_calf_raise','single_cable_row','single_extension','single_hip_thrust','single_press','single_pulldown','single_pushdown','single_rdl','split_squat','step_up','woodchop'])
// These movements alternate sides within the prescribed rep count.
const alternatingTotal = new Set(['band_walk','bicycle','dead_bug','heel_tap','mountain_climber','russian_twist','shoulder_tap','skater_jump'])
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
  // Nordic curls need an anchored partner or equipment, so they aren't a bodyweight fallback.
  const candidates = Object.keys(catalog).filter(id => classification[id] && !excluded.has(id) && (!gear || catalog[id].equipment.every(e => e === 'Bodyweight' || e === gear)) && !(level === 'beginner' && beginner.has(id)) && !(level !== 'advanced' && advancedOnly.has(id)) && !(gear === 'Bodyweight' && id === 'nordic_curl'))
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
      const push = focus.includes('Chest') || d % 2 === 0 ? 'push_h' : 'push_v'
      specs.push({ label:`Full body ${String.fromCharCode(65+d)}`, kind:'full', anchors:[{patterns:['squat'],phases:['compound','secondary']},{patterns:['hinge','pull_h','pull_v'],phases:['compound','secondary'],areas:['Legs','Glutes','Back','Shoulders']},{patterns:[push,push==='push_h'?'push_v':'push_h'],phases:['compound','secondary']}], extras:[{patterns:['pull_h','pull_v'],phases:['compound','secondary'],areas:['Back','Shoulders']},{patterns:['core'],phases:['core']}] })
    }
    return specs
  }
  const split = days === 4 ? ['Upper A','Lower A','Upper B','Lower B'] : days === 5 ? ['Upper','Lower','Push','Pull','Legs'] : ['Push','Pull','Legs','Push','Pull','Legs','Active recovery']
  for (const label of split.slice(0,days)) {
    if (label.startsWith('Upper')) specs.push({label,kind:'upper',anchors:[{patterns:['push_h','push_v'],phases:['compound','secondary']},{patterns:['push_v','push_h'],phases:['compound','secondary']},{patterns:['pull_h','pull_v'],phases:['compound','secondary'],areas:['Back','Shoulders']},{patterns:['pull_v','pull_h'],phases:['compound','secondary'],areas:['Back','Shoulders']}]})
    else if (label === 'Push') specs.push({label,kind:'push',anchors:[{patterns:['push_h','push_v'],phases:['compound','secondary']},{patterns:['push_v','push_h'],phases:['compound','secondary']}]})
    else if (label === 'Pull') specs.push({label,kind:'pull',anchors:[{patterns:['pull_h','pull_v'],phases:['compound','secondary'],areas:['Back','Shoulders']},{patterns:['pull_v','pull_h'],phases:['compound','secondary'],areas:['Back','Shoulders']}]})
    else if (label.startsWith('Lower') || label === 'Legs') specs.push({label,kind:'lower',anchors:[{patterns:['squat'],phases:['compound','secondary']},{patterns:['hinge'],phases:['compound','secondary']},{patterns:['isolation'],areas:['Legs'],groups:['Calves and shins'],phases:['isolation']},{patterns:['core'],phases:['core']}]})
    else specs.push({label,kind:'recovery',anchors:[{patterns:['core'],phases:['core']},{patterns:['conditioning'],phases:['conditioning']}]})
  }
  return specs
}

function fitsDay(id, spec, catalog) {
  const { pattern } = classification[id], { area, group } = catalog[id]
  if (spec.kind === 'full') return true
  if (spec.kind === 'upper') return ['Chest','Back','Shoulders','Arms'].includes(area) && (['push_h','push_v','pull_h','pull_v'].includes(pattern) || pattern==='isolation')
  if (spec.kind === 'push') return (area==='Chest' && ['push_h','push_v','isolation'].includes(pattern)) || (area==='Shoulders' && group!=='Rear shoulder' && ['push_h','push_v','isolation'].includes(pattern)) || (group==='Triceps' && ['push_h','push_v','isolation'].includes(pattern))
  if (spec.kind === 'pull') return (area==='Back' && ['pull_h','pull_v','isolation'].includes(pattern)) || (area==='Shoulders' && (['pull_h','pull_v'].includes(pattern) || group==='Rear shoulder')) || (['Biceps curls','Hammer and reverse curls'].includes(group)) || (area==='Chest' && pattern==='pull_v')
  if (spec.kind === 'lower') return ['Legs','Glutes','Core'].includes(area) && ['squat','hinge','core','isolation'].includes(pattern)
  return ['Core','Full body','Legs','Glutes'].includes(area) && ['core','isolation'].includes(pattern) && classification[id].phase !== 'compound'
}

function itemFor(id, goal, level) {
  const { phase } = classification[id], [goalReps, restSeconds] = GOALS[goal] || GOALS.active
  const reps = goal === 'strength' && phase !== 'compound' ? [8,12] : goalReps
  const holdSeconds = holdIds.has(id) ? ({beginner:20,intermediate:30,advanced:40}[level] || 20) : null
  return { id, phase, sets:1, reps:holdSeconds ? null : reps, holdSeconds, perSide:sideIds.has(id) && !alternatingTotal.has(id), restSeconds }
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
  const weeklyPatternCount = new Map(), weeklyExerciseCount = new Map(), anchorSlots = schedule.map(()=>[])
  const dayFamilyCount = schedule.map(()=>new Map()), dayMuscles = schedule.map(()=>new Set())
  const warnings = []
  const dayCost = d => schedule[d].reduce((n,item)=>n+itemCost(item),0)
  const rebuildMuscles = d => {
    dayMuscles[d] = new Set(schedule[d].flatMap(item=>primaryMuscles(catalog,item.id)))
  }
  const adjustCounts = (item, amount, d) => {
    const exerciseCount = (weeklyExerciseCount.get(item.id)||0)+amount
    const pattern = classification[item.id].pattern, patternCount = (weeklyPatternCount.get(pattern)||0)+amount
    exerciseCount ? weeklyExerciseCount.set(item.id,exerciseCount) : weeklyExerciseCount.delete(item.id)
    patternCount ? weeklyPatternCount.set(pattern,patternCount) : weeklyPatternCount.delete(pattern)
    const group = catalog[item.id].group, groupCount = group ? (dayFamilyCount[d].get(group)||0)+amount : 0
    if (group) groupCount ? dayFamilyCount[d].set(group,groupCount) : dayFamilyCount[d].delete(group)
  }
  const add = (dayIndex,item) => {
    schedule[dayIndex].push(item)
    adjustCounts(item,1,dayIndex)
    rebuildMuscles(dayIndex)
  }
  const replace = (d,index,item) => {
    const previous = schedule[d][index]
    adjustCounts(previous,-1,d)
    schedule[d][index] = item
    adjustCounts(item,1,d)
    const anchor = anchorSlots[d].find(entry=>entry.id===previous.id)
    if (anchor) anchor.id = item.id
    rebuildMuscles(d)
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
    return value - muscleOverlap * 2 - (minutes<=20 ? itemCost(itemFor(id,goal,level))*targetSets/20 : 0)
  }
  const choose = (patterns, dayIndex, spec, {areas, phases, groups:exerciseGroups, exclude=[], requireNonOverlap=true, preferLowCost=false}={}) => {
    let fallback
    for (const pattern of patterns) {
      let ids = (pool.patterns.get(pattern) || []).filter(id => fitsDay(id,spec,catalog) && (!areas || areas.includes(catalog[id].area)) && (!exerciseGroups || exerciseGroups.includes(catalog[id].group)) && (!phases || phases.includes(classification[id].phase)) && !exclude.includes(id) && !schedule[dayIndex].some(item => item.id === id))
      if (!ids.length) continue
      if (requireNonOverlap) {
        const neighbors = [dayMuscles[(dayIndex+days-1)%days],dayMuscles[(dayIndex+1)%days]]
        const clean = ids.filter(id => primaryMuscles(catalog,id).every(muscle=>neighbors.every(set=>!set.has(muscle))))
        if (clean.length) ids = clean
        else { fallback ||= ids; continue }
      }
      ids = ids.map(id=>[id,score(id,dayIndex)])
      ids.sort((a,b) => (preferLowCost ? itemCost(itemFor(a[0],goal,level))-itemCost(itemFor(b[0],goal,level)) : 0) || b[1]-a[1] || byId(a[0],b[0]))
      return ids[0][0]
    }
    if (!fallback) return null
    fallback = fallback.map(id=>[id,score(id,dayIndex)])
    fallback.sort((a,b)=>(preferLowCost?itemCost(itemFor(a[0],goal,level))-itemCost(itemFor(b[0],goal,level)):0)||b[1]-a[1]||byId(a[0],b[0]))
    return fallback[0][0]
  }

  // Place every day's required movements before spending time on accessories.
  for (let d=0; d<days; d++) {
    const spec = specs[d]
    for (const slot of spec.anchors) {
      const id = choose(slot.patterns,d,spec,{areas:slot.areas, groups:slot.groups, phases:slot.phases,preferLowCost:minutes<=20})
      if (!id) continue
      const item = itemFor(id,goal,level)
      if (schedule[d].reduce((n,x)=>n+itemCost(x),0)+itemCost(item) <= budget) {
        add(d,item)
        anchorSlots[d].push({id,slot})
      }
    }
  }

  const setAnchors = d => {
    let changed = true
    while (changed) {
      changed = false
      for (const item of schedule[d].filter(x=>anchorSlots[d].some(anchor=>anchor.id===x.id))) {
        if (item.sets >= anchorTarget(item,d)) continue
        item.sets++
        if (dayCost(d) <= budget) changed = true
        else item.sets--
      }
    }
  }
  const anchorTarget = (item,d) => specs[d].kind==='recovery' ? 1 : ['core','isolation'].includes(classification[item.id].pattern) ? Math.min(3,targetSets) : targetSets
  for (let d=0;d<days;d++) setAnchors(d)

  // Session cap: four exercises at 20 minutes or less, up to ten for 90+ minute sessions.
  const exerciseCap = spec => spec.kind==='recovery' ? 4 : minutes<=20 ? 4 : minutes<=30 ? 6 : minutes<90 ? 8 : 10
  const optionalSets = (id,spec) => spec.kind==='recovery' ? 1 : classification[id].phase==='compound' ? targetSets : Math.min(3,targetSets)
  const tryAdd = (d,id,sets=optionalSets(id,specs[d])) => {
    const spec=specs[d], item=itemFor(id,goal,level)
    item.sets=sets
    if (schedule[d].length>=exerciseCap(spec) || dayCost(d)+itemCost(item)>budget) return false
    add(d,item)
    return true
  }

  // Fill weekly patterns that exist in the selected gear pool before general accessories.
  const patternGroups = [['squat'],['hinge'],['push_h','push_v'],['pull_h','pull_v'],['core']]
  const weekHas = patterns => schedule.some(items=>items.some(item=>patterns.includes(classification[item.id].pattern)))
  for (const patterns of patternGroups) {
    if (weekHas(patterns) || !patterns.some(pattern=>(pool.patterns.get(pattern)||[]).length)) continue
    for (let d=0;d<days;d++) {
      if (schedule[d].length>=exerciseCap(specs[d])-(goal==='fatloss'?1:0)) continue
      const id=choose(patterns,d,specs[d])
      if (id && tryAdd(d,id)) break
    }
  }

  for (let d=0;d<days;d++) {
    const spec=specs[d], reserve=goal==='fatloss'?1:0
    for (const extra of spec.extras||[]) {
      if (schedule[d].length>=exerciseCap(spec)-reserve) break
      const id=choose(extra.patterns,d,spec,{areas:extra.areas,groups:extra.groups,phases:extra.phases})
      if (id && primaryMuscles(catalog,id).every(muscle=>[dayMuscles[(d+days-1)%days],dayMuscles[(d+1)%days]].every(set=>!set.has(muscle)))) tryAdd(d,id)
    }
    while (schedule[d].length<exerciseCap(spec)-reserve) {
      const used=new Set(schedule[d].map(item=>item.id))
      let options=pool.candidates.filter(id=>fitsDay(id,spec,catalog)&&!used.has(id)&&classification[id].phase!=='conditioning'&&!(spec.kind==='full'&&gear==='Bodyweight'&&level==='beginner'&&!['Legs','Glutes','Chest','Core','Full body'].includes(catalog[id].area)))
      if (!options.length) break
      const neighbors=[dayMuscles[(d+days-1)%days],dayMuscles[(d+1)%days]]
      options=options.filter(id=>primaryMuscles(catalog,id).every(muscle=>neighbors.every(set=>!set.has(muscle))))
      if (!options.length) break
      options.sort((a,b)=>score(b,d)-score(a,d)||byId(a,b))
      const id=options.find(candidate=>dayCost(d)+itemCost(Object.assign(itemFor(candidate,goal,level),{sets:optionalSets(candidate,spec)}))<=budget)
      if (!id || !tryAdd(d,id)) break
    }
    if (goal==='fatloss'&&spec.kind!=='recovery'&&schedule[d].length<exerciseCap(spec)) {
      const id=choose(['conditioning'],d,{...spec,kind:'full'},{requireNonOverlap:false})
      if (id) tryAdd(d,id,1)
    }
  }

  // Repair all adjacent boundaries, including the week wrap, while keeping each anchor's slot.
  for (let d=0; d<days; d++) {
    const prev=(d+days-1)%days, next=(d+1)%days
    if (prev===d) continue
    for (let i=0; i<schedule[d].length; i++) {
      const current=schedule[d][i]
      if (!overlap(catalog,schedule[prev], [current]) && !overlap(catalog,schedule[next], [current])) continue
      const spec=specs[d], anchor=anchorSlots[d].find(entry=>entry.id===current.id)
      const allowedPatterns=anchor?anchor.slot.patterns:[classification[current.id].pattern]
      const alternatives=pool.candidates.filter(id=>{
        if(!allowedPatterns.includes(classification[id].pattern)||!fitsDay(id,spec,catalog)||schedule[d].some((item,j)=>j!==i&&item.id===id)||overlap(catalog,schedule[prev],[{id}])||overlap(catalog,schedule[next],[{id}])) return false
        if(!anchor) return true
        const slot=anchor.slot
        return slot.patterns.includes(classification[id].pattern)&&(!slot.phases||slot.phases.includes(classification[id].phase))&&(!slot.areas||slot.areas.includes(catalog[id].area))&&(!slot.groups||slot.groups.includes(catalog[id].group))
      }).map(id=>[id,score(id,d)]).sort((a,b)=>b[1]-a[1]||byId(a[0],b[0]))
      for(const [id] of alternatives){
        const replacement=itemFor(id,goal,level);replacement.sets=current.sets
        if(dayCost(d)-itemCost(current)+itemCost(replacement)<=budget){replace(d,i,replacement);break}
      }
    }
  }

  const remainingOverlap = schedule.some((items,d)=>items.some((item,i)=>{
    const prev=(d+days-1)%days,next=(d+1)%days
    if(prev===d) return false
    if(!overlap(catalog,schedule[prev],[item])&&!overlap(catalog,schedule[next],[item])) return false
    const anchor=anchorSlots[d].find(entry=>entry.id===item.id), spec=specs[d]
    const allowedPatterns=anchor?anchor.slot.patterns:[classification[item.id].pattern]
    return !pool.candidates.some(id=>{
      if(!allowedPatterns.includes(classification[id].pattern)||!fitsDay(id,spec,catalog)||schedule[d].some((other,j)=>j!==i&&other.id===id)||overlap(catalog,schedule[prev],[{id}])||overlap(catalog,schedule[next],[{id}])) return false
      if(anchor&&(!anchor.slot.patterns.includes(classification[id].pattern)||anchor.slot.phases&&!anchor.slot.phases.includes(classification[id].phase)||anchor.slot.areas&&!anchor.slot.areas.includes(catalog[id].area)||anchor.slot.groups&&!anchor.slot.groups.includes(catalog[id].group))) return false
      const replacement=itemFor(id,goal,level);replacement.sets=item.sets
      return dayCost(d)-itemCost(item)+itemCost(replacement)<=budget
    })
  }))
  if (remainingOverlap) warnings.push('Some adjacent-day primary muscles repeat because no eligible alternative fits those movement slots.')

  const reducedDays=[]
  const result = schedule.map((items,d) => {
    const ordered = [...items].sort((a,b)=>phaseOrder.indexOf(a.phase)-phaseOrder.indexOf(b.phase)||byId(a.id,b.id))
    const totalSeconds=300+ordered.reduce((n,item)=>n+itemCost(item),0)
    if (anchorSlots[d].some(anchor=>{
      const item=items.find(item=>item.id===anchor.id)
      return item.sets<anchorTarget(item,d)
    })) reducedDays.push({label:specs[d].label,index:d})
    return {label:specs[d].label,warmupSeconds:180,exercises:ordered,cooldownSeconds:120,totalSeconds}
  })
  if(reducedDays.length){
    const counts=new Map()
    for(const {label} of specs) counts.set(label,(counts.get(label)||0)+1)
    const labels=reducedDays.map(day=>counts.get(day.label)>1?`${day.label} (day ${day.index+1})`:day.label)
    warnings.push(`Volume was reduced to fit ${minutes} minutes on: ${labels.join(', ')}.`)
  }

  const selected = new Set(result.flatMap(day=>day.exercises.map(item=>classification[item.id].pattern)))
  const has = pattern => (pool.patterns.get(pattern)||[]).length>0
  if (!has('push_h') && !has('push_v')) warnings.push(`No pushing exercise is available with ${gearName(gear)}.`)
  const hasHorizontalPull = (pool.patterns.get('pull_h')||[]).some(id=>classification[id].phase!=='isolation')
  const hasRow = (pool.patterns.get('pull_h')||[]).some(id=>catalog[id].area==='Back' && classification[id].phase!=='isolation')
  const hasVerticalPull = (pool.patterns.get('pull_v')||[]).some(id=>catalog[id].area==='Back' && classification[id].phase!=='isolation')
  if (!hasHorizontalPull && !hasVerticalPull) warnings.push(`No pulling exercise is available with ${gearName(gear)}; back work is limited.`)
  else if (!selected.has('pull_v') && !hasVerticalPull && hasHorizontalPull) warnings.push(`No vertical pulling exercise is available with ${gearName(gear)}, so the plan uses ${hasRow?'rows':'horizontal pulling'} instead.`)
  if (!has('squat')) warnings.push(`No squat movement is available with ${gearName(gear)}.`)
  if (!has('hinge')) warnings.push(`No hinge movement is available with ${gearName(gear)}.`)
  if (!has('core')) warnings.push(`No core exercise is available with ${gearName(gear)}.`)
  for (const area of focus) if (!pool.candidates.some(id=>catalog[id].area===area)) warnings.push(`${area} exercises are not available with ${gearName(gear)}.`)
  return { days:result, warnings:[...new Set(warnings)] }
}
