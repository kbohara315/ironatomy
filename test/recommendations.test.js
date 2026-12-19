import test from 'node:test'
import assert from 'node:assert/strict'
import { exercises, groups } from '../src/exercises.js'
import { recommend } from '../src/recommendations.js'

test('recommendation minutes, splits and exercise gear boundaries', () => {
  assert.equal(recommend({minutes:15},exercises).count,1)
  assert.equal(recommend({minutes:16},exercises).count,2)
  assert.equal(recommend({minutes:120},exercises).count,10)
  for (let days=1;days<=7;days++) assert.equal(recommend({days},exercises).split.length,days)
  const none = recommend({minutes:30,gear:'impossible'},exercises)
  assert.equal(none.count,0); assert.equal(none.defaultArea,null)
})

test('focus preference and returned areas use real exercise groups', () => {
  const result = recommend({focus:['Arms','Chest'],gear:''},exercises)
  assert.equal(result.defaultArea,'Arms')
  assert.ok(Object.hasOwn(groups,result.defaultArea))
  assert.deepEqual(recommend({goal:'strength',level:'advanced'},exercises),{
    count:3,sets:4,reps:'4–6',restSeconds:150,split:['Full body','Full body','Full body'],defaultArea:'Full body'
  })
})
