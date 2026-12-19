import test from 'node:test'
import assert from 'node:assert/strict'
import { exercises, groups } from '../src/exercises.js'
import { beginnerExcluded, buildPlan, classification, recommend } from '../src/recommendations.js'

const goals = ['muscle','strength','fatloss','endurance','active']
const levels = ['beginner','intermediate','advanced']
const minutesOptions = [15,16,30,60,120]
const gears = ['', ...new Set(Object.values(exercises).flatMap(exercise => exercise.equipment))]
const phaseOrder = ['compound','secondary','isolation','core','conditioning']
const patterns = plan => plan.days.flatMap(day => day.exercises.map(item => classification[item.id].pattern))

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
  assert.deepEqual(Object.keys(classification).sort(),Object.keys(exercises).sort(),`intentional exclusions: ${[]}`)
  for (const [id, movement] of Object.entries(classification)) {
    assert.ok(['squat','hinge','push_h','push_v','pull_h','pull_v','core','carry','conditioning','isolation'].includes(movement.pattern),id)
    assert.ok(['compound','secondary','isolation','core','conditioning'].includes(movement.phase),id)
  }
  assert.deepEqual(beginnerExcluded,['power_clean','clean_press','dumbbell_snatch','overhead_squat','zercher_squat','handstand_push_up'])
  for (const id of ['shrug','barbell_shrug','adduction','reverse_fly']) assert.equal(classification[id].phase,'isolation',id)
  assert.equal(classification.scapular_pull_up.phase,'secondary')
})

test('contract sweep: 7 day counts x 5 goals x 3 levels x every gear x 5 budgets', () => {
  for (let days=1;days<=7;days++) for (const goal of goals) for (const level of levels) for (const gear of gears) for (const minutes of minutesOptions) {
    const profile={days,goal,level,gear,minutes,focus:[]}, before=structuredClone(profile), plan=buildPlan(profile,exercises)
    assert.deepEqual(profile,before)
    assert.deepEqual(Object.keys(plan).sort(),['days','warnings'])
    assert.equal(plan.days.length,days,`${days}/${goal}/${level}/${gear}/${minutes}`)
    for (const day of plan.days) {
      assert.equal(day.warmupSeconds,180)
      assert.equal(day.cooldownSeconds,120)
      assert.equal(day.totalSeconds,300+day.exercises.reduce((sum,item)=>sum+item.sets*((item.holdSeconds ?? item.reps[1]*3)*(item.perSide?2:1)+item.restSeconds),0))
      assert.ok(day.totalSeconds<=minutes*60,`${day.label} ${gear}/${goal}/${minutes}: ${day.totalSeconds}`)
      assert.equal(new Set(day.exercises.map(item=>item.id)).size,day.exercises.length)
      assert.deepEqual(day.exercises.map(item=>phaseOrder.indexOf(item.phase)),day.exercises.map(item=>phaseOrder.indexOf(item.phase)).toSorted((a,b)=>a-b),`${day.label} phase order`)
      for (const item of day.exercises) {
        assert.equal(Object.keys(item).sort().join(','),'holdSeconds,id,perSide,phase,reps,restSeconds,sets')
        assert.ok(item.sets>=1)
        assert.ok(gear==='' || exercises[item.id].equipment.every(e=>e==='Bodyweight'||e===gear),`${gear}: ${item.id}`)
        if (level==='beginner') assert.ok(!beginnerExcluded.includes(item.id),item.id)
      }
    }
    if (!gear && minutes>=30) {
      const chosen=plan.days.flatMap(day=>day.exercises)
      assert.ok(chosen.some(item=>['squat','hinge'].includes(classification[item.id].pattern)),`${days}/${goal}/${level}/${minutes}: lower body missing`)
      assert.ok(chosen.some(item=>['push_h','push_v'].includes(classification[item.id].pattern) && ['compound','secondary'].includes(item.phase)),`${days}/${goal}/${level}/${minutes}: upper push missing`)
      assert.ok(chosen.some(item=>['pull_h','pull_v'].includes(classification[item.id].pattern) && ['compound','secondary'].includes(item.phase)),`${days}/${goal}/${level}/${minutes}: upper pull missing`)
    }
  }
})

test('weekly templates and full-body sessions match their labels', () => {
  const make = days => buildPlan({days,goal:'muscle',level:'beginner',gear:'',minutes:45},exercises)
  assert.deepEqual(make(1).days.map(day=>day.label),['Full body A'])
  assert.deepEqual(make(2).days.map(day=>day.label),['Full body A','Full body B'])
  assert.deepEqual(make(3).days.map(day=>day.label),['Full body A','Full body B','Full body C'])
  assert.deepEqual(make(4).days.map(day=>day.label),['Upper A','Lower A','Upper B','Lower B'])
  assert.deepEqual(make(5).days.map(day=>day.label),['Upper','Lower','Push','Pull','Legs'])
  assert.deepEqual(make(6).days.map(day=>day.label),['Push','Pull','Legs','Push','Pull','Legs'])
  const seven=make(7)
  assert.deepEqual(seven.days.map(day=>day.label),['Push','Pull','Legs','Push','Pull','Legs','Active recovery'])
  assert.ok(seven.days[6].exercises.some(item=>['core','conditioning'].includes(item.phase)))

  for (const day of make(3).days) {
    const movement=day.exercises.map(item=>classification[item.id])
    assert.ok(movement.some(item=>['squat','hinge'].includes(item.pattern)),day.label)
    assert.ok(movement.some(item=>['push_h','push_v'].includes(item.pattern)),day.label)
    assert.ok(movement.some(item=>['pull_h','pull_v'].includes(item.pattern) && ['compound','secondary'].includes(item.phase)),day.label)
    assert.ok(movement.some(item=>item.phase==='core'),day.label)
  }
  const four=make(4)
  for (const day of [four.days[0],four.days[2]]) for (const item of day.exercises) {
    assert.ok(['Chest','Back','Shoulders','Arms'].includes(exercises[item.id].area),`${day.label}: ${item.id}`)
  }
  for (const day of [four.days[1],four.days[3]]) {
    const movements=day.exercises.map(item=>classification[item.id])
    assert.ok(movements.some(item=>item.pattern==='squat'),`${day.label}: squat`)
    assert.ok(movements.some(item=>item.pattern==='hinge'),`${day.label}: hinge`)
    assert.ok(movements.some(item=>item.phase==='core'),`${day.label}: core`)
    assert.ok(day.exercises.some(item=>exercises[item.id].group==='Calves and shins'),`${day.label}: calves`)
  }
})

test('full-gym time use, chest focus, gear warnings and prescriptions are truthful', () => {
  const chest=buildPlan({days:3,goal:'muscle',level:'beginner',focus:['Chest'],gear:'',minutes:45},exercises)
  assert.equal(chest.warnings.length,0)
  assert.ok(chest.days.every(day=>day.totalSeconds>=45*60*.75),chest.days.map(day=>day.totalSeconds))
  assert.ok(chest.days.flatMap(day=>day.exercises).filter(item=>classification[item.id].pattern==='push_h').length>=2)
  assert.ok(chest.days.every(day=>day.exercises.some(item=>['squat','hinge'].includes(classification[item.id].pattern))))

  assert.equal(classification.shoulder_press.pattern,'push_v')
  assert.equal(classification.arnold_press.pattern,'push_v')
  const dumbbells=buildPlan({days:4,goal:'active',level:'intermediate',gear:'Dumbbells',minutes:30},exercises)
  assert.ok(!dumbbells.warnings.some(warning=>/vertical pushing.*available/i.test(warning)))
  assert.ok(!dumbbells.warnings.some(warning=>/unavailable|push_v|pull_v/.test(warning)))
  const bodyweight=buildPlan({days:3,goal:'active',level:'beginner',gear:'Bodyweight',minutes:15},exercises)
  const chosen=bodyweight.days.flatMap(day=>day.exercises)
  assert.ok(chosen.some(item=>['squat','hinge'].includes(classification[item.id].pattern)))
  assert.ok(chosen.some(item=>['push_h','push_v'].includes(classification[item.id].pattern)))
  assert.ok(chosen.some(item=>item.phase==='core'))
  assert.ok(chosen.some(item=>['bridge','plank','side_plank'].includes(item.id)))
  assert.ok(bodyweight.warnings.some(warning=>/No pulling exercise is available with Bodyweight/.test(warning)))
  assert.ok(!bodyweight.warnings.some(warning=>/rows instead/i.test(warning)))

  const barbell=buildPlan({days:4,goal:'active',level:'intermediate',gear:'Barbell',minutes:30},exercises)
  assert.ok(barbell.warnings.some(warning=>/No vertical pulling exercise is available with Barbell, so the plan uses rows instead/.test(warning)))
  const strength=buildPlan({days:6,goal:'strength',level:'advanced',gear:'',minutes:60},exercises)
  for (const item of strength.days.flatMap(day=>day.exercises)) assert.deepEqual(item.reps,item.phase==='compound'?[4,6]:[8,12],item.id)
  const fatloss=buildPlan({days:4,goal:'fatloss',level:'intermediate',gear:'',minutes:30},exercises)
  for (const day of fatloss.days) assert.equal(day.exercises.at(-1)?.phase,'conditioning',day.label)
})
