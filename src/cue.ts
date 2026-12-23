// The sound at the end of a rest. prime() must run inside a tap, which is when browsers allow audio.
let context: AudioContext | undefined, primed = false

export function prime() {
  if (primed) return
  try {
    const session = (navigator as { audioSession?: { type: string } }).audioSession
    if (session) session.type = 'transient' // music gets quieter for the cue instead of stopping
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
    const tones = [660, 880].map((pitch, i) => {
      const at = start + i * .22, tone = context!.createOscillator(), gain = context!.createGain()
      tone.frequency.value = pitch
      gain.gain.setValueAtTime(0, at)
      gain.gain.linearRampToValueAtTime(.16, at + .02)
      gain.gain.exponentialRampToValueAtTime(.001, at + .3)
      tone.connect(gain).connect(context!.destination)
      tone.start(at)
      tone.stop(at + .32)
      return tone
    })
    tones[1].onended = () => { context!.suspend().catch(() => {}) }
  } catch {}
}
