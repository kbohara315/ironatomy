import test from 'node:test'
import assert from 'node:assert/strict'
import { restWav } from '../src/cue.ts'

test('a rest track is silent until the rest is over, then sounds', () => {
  const wav = restWav(90), rate = wav.getUint32(24, true), samples = (from: number, to: number) => {
    let peak = 0
    for (let i = Math.round(from * rate); i < Math.round(to * rate); i++) peak = Math.max(peak, Math.abs(wav.getInt16(44 + i * 2, true)))
    return peak
  }
  assert.equal(wav.getUint32(40, true) + 44, wav.byteLength)
  assert.equal(samples(0, 90), 0)
  assert.ok(samples(90, 90.2) > 5000 && samples(90.25, 90.5) > 5000)
  assert.ok(restWav(0).byteLength > 44)
})
