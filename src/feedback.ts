import type { Settings } from './types.ts'

export type Cue = 'tap' | 'tick' | 'double' | 'rest' | 'finish'
let context: AudioContext | undefined, primed = false, pending: Promise<void> | undefined, active = 0
const TONES = [660, 880], STEP = .22, LENGTH = .3
function sessionType(type: 'transient' | 'playback') {
  const session = (navigator as { audioSession?: { type: string } }).audioSession
  if (session) session.type = type
}

export function unlock(): void {
  if (primed) return
  try {
    if (!track?.src) sessionType('transient') // music gets quieter for the cue instead of stopping
    context ??= new AudioContext()
    // Suspended again at once: a running context would keep the music quiet for the whole workout.
    // Every tap retries until one succeeds: a resume() that never settles must not block the next.
    pending = context.resume().then(() => context!.suspend()).then(() => { primed = true }).catch(() => {})
  } catch {}
}

export function signal(cue: Cue, settings: Pick<Settings, 'sound' | 'vibration'>, restEnd?: number): void {
  if (settings.vibration) {
    try { navigator.vibrate?.({ tap: 10, tick: 20, double: [20, 60, 20], rest: [200, 100, 200], finish: [30, 60, 30, 60, 120] }[cue]) } catch {}
  }
  if (settings.sound && (cue === 'finish' || (cue === 'rest' && (restEnd === undefined || !cued(restEnd))))) void sound(cue)
}

async function sound(cue: 'rest' | 'finish') {
  let acquired = false, scheduled = false
  const asked = Date.now()
  try {
    await pending
    if (!context || !primed) return
    active++; acquired = true
    await context.resume()
    if (Date.now() - asked > 2000) return // the browser held the audio back: a late cue only confuses
    const start = context.currentTime + .05
    const tones = (cue === 'rest' ? TONES : [...TONES, 1320]).map((pitch, i) => {
      const at = start + i * (cue === 'rest' ? STEP : .16), tone = context!.createOscillator(), gain = context!.createGain()
      tone.frequency.value = pitch
      gain.gain.setValueAtTime(0, at)
      gain.gain.linearRampToValueAtTime(.16, at + .02)
      gain.gain.exponentialRampToValueAtTime(.001, at + LENGTH)
      tone.connect(gain).connect(context!.destination)
      tone.start(at)
      tone.stop(at + .32)
      return tone
    })
    tones[tones.length - 1].onended = () => { if (!--active) context!.suspend().catch(() => {}) }
    scheduled = true
  } catch {} finally { if (acquired && !scheduled && !--active) context?.suspend().catch(() => {}) }
}

// A rest as a WAV file: silence, then the cue. A locked phone stops this page's timers, but it goes on playing audio and shows it.
export function restWav(seconds: number) {
  const rate = 8000, silent = Math.round(seconds * rate), length = silent + Math.round((STEP + LENGTH) * rate), wav = new DataView(new ArrayBuffer(44 + length * 2))
  const text = (at: number, value: string) => [...value].forEach((c, i) => wav.setUint8(at + i, c.charCodeAt(0)))
  text(0, 'RIFF'); wav.setUint32(4, 36 + length * 2, true); text(8, 'WAVEfmt '); wav.setUint32(16, 16, true)
  wav.setUint16(20, 1, true); wav.setUint16(22, 1, true); wav.setUint32(24, rate, true); wav.setUint32(28, rate * 2, true)
  wav.setUint16(32, 2, true); wav.setUint16(34, 16, true); text(36, 'data'); wav.setUint32(40, length * 2, true)
  for (let i = silent; i < length; i++) {
    const t = (i - silent) / rate
    const level = TONES.reduce((sum, pitch, n) => { const s = t - n * STEP; return s < 0 || s > LENGTH ? sum : sum + Math.min(1, s / .02) * Math.exp(-s * 12) * Math.sin(2 * Math.PI * pitch * s) }, 0)
    wav.setInt16(44 + i * 2, level * .195 * 32767, true)
  }
  return wav
}

let track: HTMLAudioElement | undefined, trackEnd: number | null = null, playing = false
export const tracks = (end: number | null) => end === trackEnd
// Whether the track gives the cue of the rest with this end. One that never got going does not.
const cued = (end: number) => tracks(end) && playing
function silence() {
  sessionType('transient')
  if (navigator.mediaSession) navigator.mediaSession.metadata = null
  if (!track?.src) return
  track.pause()
  URL.revokeObjectURL(track.src)
  track.removeAttribute('src')
  track.load() // takes the player off the lock screen
}
// Must run inside a tap. Without a rest it stops the track.
export function restTrack(end: number | null, next = '', skip?: () => void) {
  if (tracks(end)) return
  silence()
  trackEnd = end
  playing = false
  if (end === null || end <= Date.now()) return // a rest already over gets the page's own cue, if it is not too late for one
  const start = Date.now(), audio = track ??= new Audio()
  sessionType('playback') // the only kind that goes on when the phone is locked
  audio.src = URL.createObjectURL(new Blob([restWav(Math.max(0, end - start) / 1000)], { type:'audio/wav' }))
  audio.onended = silence
  audio.onplaying = () => { playing = true }
  audio.onplay = () => { // paused and resumed from the lock screen: the rest went on
    const at = (Date.now() - start) / 1000
    if (at - audio.currentTime > 1) audio.currentTime = at
  }
  if (navigator.mediaSession) {
    navigator.mediaSession.metadata = new MediaMetadata({ title:'Rest', artist:next, album:'Ironatomy', artwork:[{ src:'icon-512.png', sizes:'512x512', type:'image/png' }] })
    navigator.mediaSession.setActionHandler('nexttrack', skip ?? null)
  }
  audio.play().catch(() => { if (tracks(end)) { silence(); trackEnd = null } }) // the page's own cue takes over
}
