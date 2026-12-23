import test from 'node:test'
import assert from 'node:assert/strict'
import { heldSeconds, holdCueOnTime } from '../src/train.ts'

test('hold cues only play within five seconds of their wall-clock moment', () => {
  assert.equal(holdCueOnTime(999, 1000), false)
  assert.equal(holdCueOnTime(1000, 1000), true)
  assert.equal(holdCueOnTime(6000, 1000), true)
  assert.equal(holdCueOnTime(6001, 1000), false)
})

test('a stopped hold records whole seconds and never exceeds its target', () => {
  assert.equal(heldSeconds(9000, 10000, 20), 0)
  assert.equal(heldSeconds(12999, 10000, 20), 2)
  assert.equal(heldSeconds(50000, 10000, 20), 20)
})
