import test from 'node:test'
import assert from 'node:assert/strict'
import { nextDay, lastSession, daysAgo, whenText } from '../src/history.ts'

const plan = { days: [{ label: 'Push' }, { label: 'Pull' }, { label: 'Legs' }] }
const entry = (day: number, label: string) => ({ day, label, at: 0 })

test('opens on the session after the last one, wrapping', () => {
  assert.equal(nextDay(plan, []), 0)
  assert.equal(nextDay(plan, [entry(0, 'Push')]), 1)
  assert.equal(nextDay(plan, [entry(2, 'Legs'), entry(0, 'Push')]), 0)
})

test('skips entries from an older plan', () => {
  assert.equal(nextDay(plan, [entry(0, 'Full body A'), entry(5, 'Legs'), entry(1, 'Pull')]), 2)
  assert.equal(nextDay(plan, [entry(1, 'Upper')]), 0)
  assert.equal(lastSession(plan, [entry(0, 'Upper')], 0), undefined)
})

test('dates are relative for a week, then short', () => {
  const now = new Date(2026, 11, 23, 9).getTime(), at = (...d: [year: number, month: number, date?: number, hours?: number]) => new Date(...d).getTime()
  assert.equal(daysAgo(at(2026, 11, 22, 23), now), 1)
  assert.equal(whenText(at(2026, 11, 23, 1), now), 'today')
  assert.equal(whenText(at(2026, 11, 22, 23), now), 'yesterday')
  assert.equal(whenText(at(2026, 11, 17), now), '6 days ago')
  assert.equal(whenText(at(2026, 11, 16), now), '16 Dec')
  assert.equal(whenText(at(2025, 11, 16), now), '16 Dec 2025')
})
