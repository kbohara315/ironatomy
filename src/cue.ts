// The sound at the end of a rest. prime() must run inside a tap, which is when browsers allow audio.
let context: AudioContext | undefined, primed = false
const TONES = [660, 880], STEP = .22, LENGTH = .3
function sessionType(type: 'transient' | 'playback') {
  const session = (navigator as { audioSession?: { type: string } }).audioSession
  if (session) session.type = type
}

export function prime() {
  if (primed) return
  try {
    sessionType('transient') // music gets quieter for the cue instead of stopping
    context ??= new AudioContext()
    // Suspended again at once: a running context would keep the music quiet for the whole workout.
    context.resume().then(() => { primed = true; return context!.suspend() }).catch(() => {})
  } catch {}
}

export async function restCue() {
  try {
    if (!context || !primed) return
    await context.resume()
    const start = context.currentTime + .05
    const tones = TONES.map((pitch, i) => {
      const at = start + i * STEP, tone = context!.createOscillator(), gain = context!.createGain()
      tone.frequency.value = pitch
      gain.gain.setValueAtTime(0, at)
      gain.gain.linearRampToValueAtTime(.16, at + .02)
      gain.gain.exponentialRampToValueAtTime(.001, at + LENGTH)
      tone.connect(gain).connect(context!.destination)
      tone.start(at)
      tone.stop(at + .32)
      return tone
    })
    tones[1].onended = () => { context!.suspend().catch(() => {}) }
  } catch {}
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
    wav.setInt16(44 + i * 2, level * .4 * 32767, true)
  }
  return wav
}

let track: HTMLAudioElement | undefined, trackEnd: number | null = null, playing = false
export const tracks = (end: number | null) => end === trackEnd
// Whether the track gives the cue of the rest with this end. One that never got going does not.
export const cued = (end: number) => tracks(end) && playing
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
  if (end === null) return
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
