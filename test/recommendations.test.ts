import test from 'node:test'
import assert from 'node:assert/strict'
import { exercises as library, groups } from '../src/exercises.ts'
import { load } from '../src/library.ts'
import { alternatives, beginnerExcluded, buildPlan, classification, plannerExcluded, recommend } from '../src/recommendations.ts'
import type { Pattern } from '../src/recommendations.ts'
import type { Exercises, Goal, Level, Plan, PlanDay, Profile, WorkoutItem } from '../src/types.ts'

const exercises: Exercises = library

const goals: Goal[] = ['muscle','strength','fatloss','endurance','active']
const levels: Level[] = ['beginner','intermediate','advanced']
const minutesOptions = [15,16,30,60,120]
const gears = ['', ...new Set(Object.values(exercises).flatMap(exercise => exercise.equipment))]
const phaseOrder = ['compound','secondary','isolation','core','conditioning']
const alternatingTotal = ['band_walk','bicycle','dead_bug','heel_tap','mountain_climber','russian_twist','shoulder_tap','skater_jump']
const patterns = (plan: Plan) => plan.days.flatMap(day => day.exercises.map(item => classification[item.id].pattern))
const primaries = (day: PlanDay, catalog=exercises) => new Set(day.exercises.flatMap(item => catalog[item.id].primary))

test('recommend keeps its established splits, presets and area preference', () => {
  assert.equal(recommend({minutes:15},exercises).count,1)
  assert.equal(recommend({minutes:16},exercises).count,2)
  assert.equal(recommend({minutes:120},exercises).count,10)
  for (let days=1;days<=7;days++) assert.equal(recommend({days},exercises).split.length,days)
  const none = recommend({minutes:30,gear:'impossible'},exercises)
  assert.equal(none.count,0); assert.equal(none.defaultArea,null)
  const result = recommend({focus:['Arms','Chest'],gear:''},exercises)
  assert.equal(result.defaultArea,'Arms')
  assert.ok(Object.hasOwn(groups,result.defaultArea))
  assert.deepEqual(recommend({goal:'strength',level:'advanced'},exercises),{
    count:3,sets:4,reps:'4–6',restSeconds:150,split:['Full body','Full body','Full body'],defaultArea:'Full body'
  })
})

test('every catalog exercise has a reviewed pattern and training phase', () => {
  assert.deepEqual(Object.keys(classification).sort(),Object.keys(exercises).sort(),`intentional planner exclusions: ${plannerExcluded.join(', ')}`)
  assert.ok(plannerExcluded.every(id=>Object.hasOwn(exercises,id)))
  assert.deepEqual(plannerExcluded,['curl','inchworm'])
  for (const id of ['archer_push_up','clap_push_up','nordic_curl','cossack_squat','chin_up','pike_push_up','high_knees','bench_dip','handstand_push_up','pistol_squat','pull_up','wide_pull_up','neutral_pull_up','box_jump']) assert.ok(beginnerExcluded.includes(id),id)
  assert.ok(!beginnerExcluded.includes('jumping_jack'))
  for (const [id, movement] of Object.entries(classification)) {
    assert.ok(['squat','hinge','push_h','push_v','pull_h','pull_v','core','carry','conditioning','isolation'].includes(movement.pattern),id)
    assert.ok(['compound','secondary','isolation','core','conditioning'].includes(movement.phase),id)
  }
  for (const id of ['shrug','barbell_shrug','adduction','reverse_fly']) assert.equal(classification[id].phase,'isolation',id)
  assert.equal(classification.scapular_pull_up.phase,'secondary')
})

test('contract sweep: 7 day counts x 5 goals x 3 levels x every gear x 5 budgets', () => {
  const catalogBefore=structuredClone(exercises)
  for (let days=1;days<=7;days++) for (const goal of goals) for (const level of levels) for (const gear of gears) for (const minutes of minutesOptions) {
    const profile={days,goal,level,gear,minutes,focus:[]}, before=structuredClone(profile), plan=buildPlan(profile,exercises)
    assert.deepEqual(profile,before)
    assert.deepEqual(Object.keys(plan).sort(),['days','warnings'])
    assert.equal(plan.days.length,days,`${days}/${goal}/${level}/${gear}/${minutes}`)
    for (const day of plan.days) {
      assert.equal(day.warmupSeconds,180)
      assert.equal(day.cooldownSeconds,120)
      assert.equal(day.totalSeconds,300+day.exercises.reduce((sum,item)=>sum+item.sets*((item.holdSeconds ?? item.reps![1]*3)*(item.perSide?2:1)+item.restSeconds),0))
      assert.ok(day.totalSeconds<=minutes*60,`${day.label} ${gear}/${goal}/${minutes}: ${day.totalSeconds}`)
      assert.equal(new Set(day.exercises.map(item=>item.id)).size,day.exercises.length)
      assert.deepEqual(day.exercises.map(item=>phaseOrder.indexOf(item.phase)),day.exercises.map(item=>phaseOrder.indexOf(item.phase)).toSorted((a,b)=>a-b),`${day.label} phase order`)
      for (const item of day.exercises) {
        assert.equal(Object.keys(item).sort().join(','),'holdSeconds,id,perSide,phase,reps,restSeconds,sets')
        assert.ok(item.sets>=1)
        assert.ok(!plannerExcluded.includes(item.id),item.id)
        assert.ok(gear==='' || exercises[item.id].equipment.every(e=>e==='Bodyweight'||e===gear),`${gear}: ${item.id}`)
        if (level==='beginner') assert.ok(!beginnerExcluded.includes(item.id),item.id)
        if (level!=='advanced') assert.notEqual(item.id,'handstand_push_up')
      }
      if (day.label==='Active recovery') assert.ok(day.exercises.every(item=>classification[item.id].phase!=='conditioning'),day.exercises.map(item=>item.id).join(','))
    }
  }
  assert.deepEqual(exercises,catalogBefore)
})

test('weekly templates and full-body anchors match their labels', () => {
  const make = (days: number) => buildPlan({days,goal:'muscle',level:'beginner',gear:'',minutes:45},exercises)
  assert.deepEqual(make(1).days.map(day=>day.label),['Full body A'])
  assert.deepEqual(make(2).days.map(day=>day.label),['Full body A','Full body B'])
  assert.deepEqual(make(3).days.map(day=>day.label),['Full body A','Full body B','Full body C'])
  assert.deepEqual(make(4).days.map(day=>day.label),['Upper A','Lower A','Upper B','Lower B'])
  assert.deepEqual(make(5).days.map(day=>day.label),['Upper','Lower','Push','Pull','Legs'])
  const six=make(6)
  assert.deepEqual(six.days.map(day=>day.label),['Push','Pull','Legs','Push','Pull','Legs'])
  for (const day of [six.days[0],six.days[3]]) for (const item of day.exercises) assert.ok(exercises[item.id].area!=='Back' && !['Biceps curls','Hammer and reverse curls'].includes(exercises[item.id].group!),`${day.label}: ${item.id}`)
  for (const day of [six.days[1],six.days[4]]) for (const item of day.exercises) assert.ok(!['Triceps'].includes(exercises[item.id].group!) && !['Chest','Legs','Glutes','Core'].includes(exercises[item.id].area),`${day.label}: ${item.id}`)
  for (const day of [six.days[2],six.days[5]]) for (const item of day.exercises) assert.ok(['Legs','Glutes','Core'].includes(exercises[item.id].area),`${day.label}: ${item.id}`)
  const seven=make(7)
  assert.deepEqual(seven.days.map(day=>day.label),['Push','Pull','Legs','Push','Pull','Legs','Active recovery'])
  assert.ok(seven.days[6].exercises.some(item=>['core','isolation'].includes(item.phase)))
  assert.ok(seven.days[6].exercises.length<=4)
  assert.ok(seven.days[6].exercises.every(item=>item.sets===1))

  for (const day of make(3).days) {
    const movement=day.exercises.map(item=>classification[item.id])
    assert.ok(movement.some(item=>item.pattern==='squat'),day.label)
    assert.ok(movement.some(item=>['hinge','pull_h','pull_v'].includes(item.pattern)),day.label)
    assert.ok(movement.some(item=>['push_h','push_v'].includes(item.pattern)),day.label)
  }
  const four=make(4)
  for (const day of [four.days[0],four.days[2]]) for (const item of day.exercises) assert.ok(['Chest','Back','Shoulders','Arms'].includes(exercises[item.id].area),`${day.label}: ${item.id}`)
  for (const day of [four.days[1],four.days[3]]) {
    const movements=day.exercises.map(item=>classification[item.id])
    assert.ok(movements.some(item=>item.pattern==='squat'),`${day.label}: squat`)
    assert.ok(movements.some(item=>item.pattern==='hinge'),`${day.label}: hinge`)
    assert.ok(movements.some(item=>item.phase==='core'),`${day.label}: core`)
    assert.ok(day.exercises.some(item=>exercises[item.id].group==='Calves and shins'),`${day.label}: calves`)
  }
  for (let d=0;d<four.days.length;d++) {
    const muscles=primaries(four.days[d]), next=primaries(four.days[(d+1)%four.days.length])
    assert.deepEqual([...muscles].filter(muscle=>next.has(muscle)),[],`${four.days[d].label} overlaps its next day`)
  }
})

test('weekly patterns are compared with the eligible pool and missing movement warnings stay truthful', () => {
  const profile: Partial<Profile>={days:3,goal:'muscle',level:'beginner',gear:'',minutes:45}, plan=buildPlan(profile,exercises)
  const selected=new Set(patterns(plan))
  for (const required of [['squat'],['hinge'],['push_h','push_v'],['pull_h','pull_v'],['core']] as Pattern[][]) {
    const eligible=Object.keys(exercises).some(id=>classification[id]&& !plannerExcluded.includes(id)&&!beginnerExcluded.includes(id)&&required.includes(classification[id].pattern))
    if (eligible) assert.ok(required.some(pattern=>selected.has(pattern)),required.join('/'))
  }
  const bodyweight=buildPlan({days:3,goal:'active',level:'beginner',gear:'Bodyweight',minutes:15},exercises)
  assert.equal(bodyweight.warnings.filter(warning=>/No pulling exercise is available with Bodyweight/.test(warning)).length,1)
  assert.ok(bodyweight.warnings.every(warning=>!/^No (?:squat|hinge|core|pushing)/.test(warning)))
})

test('advanced-only and beginner-excluded catalog moves stay out of those pools', () => {
  for(const id of beginnerExcluded){
    const plan=buildPlan({days:1,goal:'fatloss',level:'beginner',minutes:120},{[id]:exercises[id]})
    assert.ok(!plan.days[0].exercises.some(item=>item.id===id),id)
  }
  for(const id of ['handstand_push_up','box_jump','high_knees','ball_slam','power_clean']){
    const intermediate=buildPlan({days:1,goal:'fatloss',level:'intermediate',minutes:120},{[id]:exercises[id]})
    assert.ok(!intermediate.days[0].exercises.some(item=>item.id===id),id)
  }
  const bodyweight=buildPlan({days:3,goal:'active',level:'advanced',gear:'Bodyweight',minutes:30},exercises)
  assert.ok(!bodyweight.days.flatMap(day=>day.exercises).some(item=>item.id==='nordic_curl'))
})

test('anchors receive target sets before optional work, with short and long sessions using time sensibly', () => {
  const short=buildPlan({days:3,goal:'active',level:'beginner',gear:'Bodyweight',minutes:15},exercises)
  assert.ok(short.days.every(day=>day.exercises.length>=3&&day.exercises.length<=4))
  assert.ok(short.days.every(day=>day.exercises.filter(item=>item.phase!=='conditioning').every(item=>item.sets>=2)))
  assert.ok(short.days.every(day=>day.exercises.length===3))

  const strength=buildPlan({days:6,goal:'strength',level:'advanced',gear:'',minutes:60},exercises)
  for (const day of strength.days) for (const item of day.exercises) {
    if(item.phase==='compound') assert.equal(item.sets,4,`${day.label}: ${item.id}`)
    else assert.ok(item.sets<=3,`${day.label}: ${item.id}`)
  }

  const longPlan=buildPlan({days:1,goal:'muscle',level:'intermediate',gear:'',minutes:120},exercises), long=longPlan.days[0]
  assert.equal(long.exercises.length,10)
  assert.ok(long.totalSeconds>55*60,String(long.totalSeconds))
  assert.ok(long.exercises.every(item=>item.sets<=4))
  assert.ok(!longPlan.warnings.some(warning=>warning.startsWith('Some muscles are trained')))
})

test('catalog side cues are prescribed per side or named as alternating-total', () => {
  const cue=/\b(?:switch(?: sides?| legs?| arms?)|alternate(?:s|d)?|other (?:side|leg|arm)|each (?:leg|arm)|one leg|one arm|side to side|then the other)\b/i
  for (const [id,exercise] of Object.entries(exercises)) if (cue.test(exercise.steps.join(' '))) {
    const item=buildPlan({days:1,goal:'fatloss',level:'advanced',minutes:120}, {[id]:exercise}).days[0].exercises.find(candidate=>candidate.id===id)
    assert.ok(item,`${id} was not selected by the isolated catalog check`)
    assert.ok(item.perSide||alternatingTotal.includes(id),`${id} needs per-side or alternating-total prescription`)
    assert.equal(item.perSide, !alternatingTotal.includes(id),`${id} prescription semantics`)
  }
  const unilateral=['cossack_squat','curtsy_lunge','barbell_lunge','bird_dog','side_bend','archer_push_up','single_rdl','single_calf_raise','single_hip_thrust','donkey_kick','clamshell','side_plank']
  for(const id of unilateral){
    const exercise=exercises[id], item=buildPlan({days:1,goal:'fatloss',level:'advanced',minutes:120},{[id]:exercise}).days[0].exercises.find(candidate=>candidate.id===id)
    assert.equal(item?.perSide,true,id)
  }
})

test('adjacent repair checks all boundaries and all primary muscles', () => {
  for (const profile of [
    {days:4,goal:'active',level:'intermediate',gear:'',minutes:45},
    {days:3,goal:'muscle',level:'beginner',gear:'',focus:['Chest'],minutes:45},
    {days:3,goal:'fatloss',level:'beginner',gear:'Resistance band',minutes:30},
  ] satisfies Partial<Profile>[]) {
    const plan=buildPlan(profile,exercises), overlaps=[]
    for(let d=0;d<plan.days.length;d++){
      const current=primaries(plan.days[d]), next=primaries(plan.days[(d+1)%plan.days.length])
      overlaps.push([...current].filter(muscle=>next.has(muscle)))
    }
    if(profile.days===4) assert.ok(overlaps.every(list=>list.length===0),JSON.stringify(overlaps))
    else {
      // Rest days separate up to three sessions, so each one can pull and nothing is flagged.
      assert.ok(plan.days.every(day=>day.exercises.some(item=>['pull_h','pull_v'].includes(classification[item.id].pattern))),JSON.stringify(overlaps))
      assert.ok(!plan.warnings.some(warning=>warning.startsWith('Some muscles are trained')))
    }
    assert.ok(plan.warnings.filter(warning=>warning.startsWith('Some muscles are trained')).length<=1)
  }
})

test('labels, holds, finishers and warnings have the intended semantics', () => {
  const recovery=buildPlan({days:7,goal:'endurance',level:'beginner',gear:'',minutes:30},exercises).days.at(-1)!
  assert.ok(recovery.exercises.every(item=>!['ball_slam','burpee','jump_squat','skater_jump','high_knees','wall_ball'].includes(item.id)))
  const hollow=buildPlan({days:1,goal:'active',level:'advanced',minutes:120},{hollow_rock:exercises.hollow_rock}).days[0].exercises.find(item=>item.id==='hollow_rock')!
  assert.equal(hollow.holdSeconds,null)
  assert.deepEqual(hollow.reps,[8,12])
  assert.ok(!buildPlan({days:4,goal:'fatloss',level:'intermediate',minutes:30},exercises).days.flatMap(day=>day.exercises).some(item=>item.id==='inchworm'))

  const reduced=buildPlan({days:6,goal:'strength',level:'advanced',minutes:15},exercises)
  const volumeWarnings=reduced.warnings.filter(warning=>warning.startsWith('Volume was reduced'))
  assert.equal(volumeWarnings.length,1)
  assert.match(volumeWarnings[0],/Push \(day 1\).*Push \(day 4\)/)
  assert.equal(reduced.warnings.filter(warning=>/volume was reduced/i.test(warning)).length,1)
})

test('default full-gym picks are staples, without bands or near-duplicates', () => {
  const plan=buildPlan({days:3,goal:'active',level:'beginner',gear:'',minutes:45},exercises)
  const ids=plan.days.flatMap(day=>day.exercises.map(item=>item.id))
  assert.ok(ids.includes('bench_press'),ids.join())
  assert.ok(ids.every(id=>!exercises[id].equipment.includes('Resistance band')),ids.join())
  assert.deepEqual(plan.warnings,[])
  for (const gear of ['','Barbell']) for (const day of buildPlan({days:4,goal:'muscle',level:'intermediate',gear,minutes:60},exercises).days) {
    const families=day.exercises.map(item=>exercises[item.id].group)
    for (const family of families) assert.ok(families.filter(other=>other===family).length<=2,`${day.label}: ${family}`)
  }
})

test('short weeks still pull, and unloaded moves are not prescribed for heavy low reps', () => {
  for (const minutes of [15,20]) assert.ok(patterns(buildPlan({days:3,goal:'muscle',level:'beginner',gear:'',minutes},exercises)).some(pattern=>pattern.startsWith('pull')),`${minutes}`)
  const items=buildPlan({days:3,goal:'strength',level:'intermediate',gear:'Bodyweight',minutes:45},exercises).days.flatMap(day=>day.exercises)
  assert.ok(items.filter(item=>item.reps&&item.id!=='pistol_squat').every(item=>item.reps![0]===8),items.map(item=>item.id).join())
})

test('injury notes are acknowledged as unused without echoing them or changing the plan', () => {
  const profile: Partial<Profile>={days:3,goal:'muscle',level:'beginner',gear:'',minutes:45}
  const plain=buildPlan(profile,exercises), noted=buildPlan({...profile,injuries:'bad left knee'},exercises)
  assert.deepEqual(noted.days,plain.days)
  assert.match(noted.warnings[0],/injury notes were not used/)
  assert.ok(!noted.warnings.join(' ').includes('knee'))
  assert.deepEqual(buildPlan({...profile,injuries:'   '},exercises).warnings,plain.warnings)
})

test('gear, prescriptions and finisher behavior remain valid', () => {
  const dumbbells=buildPlan({days:4,goal:'active',level:'intermediate',gear:'Dumbbells',minutes:30},exercises)
  assert.ok(!dumbbells.warnings.some(warning=>/vertical pushing.*available/i.test(warning)))
  assert.ok(!dumbbells.warnings.some(warning=>/unavailable|push_v|pull_v/.test(warning)))
  const bodyweight=buildPlan({days:3,goal:'active',level:'beginner',gear:'Bodyweight',minutes:15},exercises)
  assert.ok(bodyweight.days.flatMap(day=>day.exercises).some(item=>['bridge','plank','side_plank'].includes(item.id)))
  const barbell=buildPlan({days:4,goal:'active',level:'intermediate',gear:'Barbell',minutes:30},exercises)
  assert.ok(barbell.warnings.some(warning=>/No vertical pulling exercise is available with Barbell, so the plan uses rows instead/.test(warning)))
  const fatloss=buildPlan({days:4,goal:'fatloss',level:'intermediate',gear:'',minutes:60},exercises)
  for (const day of fatloss.days) assert.equal(day.exercises.at(-1)?.phase,'conditioning',day.label)
})

test('stand-ins are available, train the same main muscle and keep the sets, for every exercise', () => {
  const none = new Set<string>(), startedAt = Date.now()
  for (const id of Object.keys(exercises)) for (const level of levels) for (const gear of gears) {
    const current: WorkoutItem = { id, sets:5, reps:[8,12], holdSeconds:null, perSide:false, restSeconds:77 }, at = `${id}/${level}/${gear}`
    const all = alternatives(current,{level,gear},exercises,[],Infinity), ids = all.map(item=>item.id)
    assert.equal(new Set(ids).size,ids.length,at)
    for (const item of all) {
      const { equipment, primary } = exercises[item.id]
      assert.ok(item.id!==id && !plannerExcluded.includes(item.id),`${at}: ${item.id}`)
      assert.ok(!gear || equipment.every(e=>e==='Bodyweight'||e===gear),`${at}: ${item.id}`)
      assert.ok(level!=='beginner' || !beginnerExcluded.includes(item.id),`${at}: ${item.id}`)
      assert.ok(primary.some(muscle=>exercises[id].primary.includes(muscle)),`${at}: ${item.id}`)
      assert.deepEqual([item.sets,item.restSeconds],[5,77],`${at}: ${item.id}`)
    }
    // Leaving out the two best moves the next ones up.
    assert.deepEqual(alternatives(current,{level,gear},exercises,ids.slice(0,2)),all.slice(2,6),at)
    if (gear) continue
    if (!all.length) { none.add(id); continue }
    // Storage drops a workout with an invalid item, so each stand-in must be one it accepts.
    const workout = { day:0, label:'A', exercises:all.slice(0,50), index:0, set:0, done:0, restEndsAt:null, startedAt }
    assert.ok(load({ getItem:()=>JSON.stringify({version:1,workout}) }).workout,at)
  }
  assert.deepEqual([...none],['shin_raise']) // the only exercise for its muscle
})
