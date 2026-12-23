import test from 'node:test'
import assert from 'node:assert/strict'
import { restWav, signal, unlock } from '../src/feedback.ts'

test('a rest track is silent until the rest is over, then sounds', () => {
  const wav = restWav(90), rate = wav.getUint32(24, true), samples = (from: number, to: number) => {
    let peak = 0
    for (let i = Math.round(from * rate); i < Math.round(to * rate); i++) peak = Math.max(peak, Math.abs(wav.getInt16(44 + i * 2, true)))
    return peak
  }
  assert.equal(wav.getUint32(40, true) + 44, wav.byteLength)
  assert.equal(samples(0, 90), 0)
  assert.ok(samples(90, 90.2) > 2000 && samples(90.25, 90.5) > 2000)
  assert.ok(samples(90, 90.52) < 5500)
  assert.ok(restWav(0).byteLength > 44)
})

test('vibration follows the preference and requested cue, and unsupported devices are safe', () => {
  const calls: (number | number[])[] = []
  Object.defineProperty(navigator, 'vibrate', { configurable: true, value: (pattern: number | number[]) => calls.push(pattern) })
  for (const cue of ['tap', 'tick', 'double', 'rest', 'finish'] as const) signal(cue, { sound: false, vibration: true })
  signal('tap', { sound: false, vibration: false })
  assert.deepEqual(calls, [10, 20, [20, 60, 20], [200, 100, 200], [30, 60, 30, 60, 120]])
  Object.defineProperty(navigator, 'vibrate', { configurable: true, value: () => { throw Error('unsupported') } })
  assert.doesNotThrow(() => signal('tap', { sound: false, vibration: true }))
  delete (navigator as unknown as { vibrate?: unknown }).vibrate
  assert.doesNotThrow(() => signal('tap', { sound: false, vibration: true }))
})

test('same-tap sounds wait for unlock and overlapping cues finish before suspension', async () => {
  const tones: { onended?: () => void; frequency: { value: number }; connect: () => { connect: () => void }; start: () => void; stop: () => void }[] = []
  let release!: () => void, suspends = 0, resumes = 0
  class AudioContextStub {
    currentTime = 0; destination = {}
    resume = () => resumes++ ? Promise.resolve() : new Promise<void>(resolve => { release = resolve })
    suspend = async () => { suspends++ }
    createOscillator = () => {
      const tone = { frequency: { value: 0 }, connect: () => ({ connect: () => {} }), start: () => {}, stop: () => {}, onended: undefined as (() => void) | undefined }
      tones.push(tone); return tone
    }
    createGain = () => ({ gain: { setValueAtTime: () => {}, linearRampToValueAtTime: () => {}, exponentialRampToValueAtTime: () => {} } })
  }
  Object.defineProperty(globalThis, 'AudioContext', { configurable: true, value: AudioContextStub })
  unlock()
  signal('tap', { sound: true, vibration: false })
  signal('tick', { sound: true, vibration: false })
  signal('double', { sound: true, vibration: false })
  signal('finish', { sound: false, vibration: false })
  signal('rest', { sound: true, vibration: false })
  assert.equal(tones.length, 0)
  release()
  await new Promise(resolve => setTimeout(resolve, 0))
  assert.equal(tones.length, 2)
  signal('finish', { sound: true, vibration: false })
  await new Promise(resolve => setTimeout(resolve, 0))
  assert.equal(tones.length, 5)
  tones[1].onended?.()
  assert.equal(suspends, 1)
  tones[4].onended?.()
  assert.equal(suspends, 2)

  // Held back by the browser for longer than a cue stays meaningful.
  const now = Date.now
  signal('rest', { sound: true, vibration: false })
  Date.now = () => now() + 3000
  await new Promise(resolve => setTimeout(resolve, 0))
  Date.now = now
  assert.equal(tones.length, 5)
  delete (globalThis as { AudioContext?: unknown }).AudioContext
})
