/* The one sound in the game so far: the curfew siren, made with the browser's own oscillator. */

let ctx: AudioContext | null = null
let stop: (() => void) | null = null

export function siren(on: boolean) {
  if (!on) {
    stop?.()
    stop = null
    return
  }
  if (stop) return
  try {
    ctx ??= new AudioContext()
    void ctx.resume()
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    const wobble = ctx.createOscillator()
    const depth = ctx.createGain()
    osc.type = 'sawtooth'
    osc.frequency.value = 520
    wobble.frequency.value = 0.22 // one slow rise and fall every few seconds
    depth.gain.value = 190
    wobble.connect(depth).connect(osc.frequency)
    gain.gain.value = 0
    gain.gain.linearRampToValueAtTime(0.05, ctx.currentTime + 1.2)
    osc.connect(gain).connect(ctx.destination)
    osc.start()
    wobble.start()
    const audio = ctx
    stop = () => {
      gain.gain.cancelScheduledValues(audio.currentTime)
      gain.gain.setTargetAtTime(0, audio.currentTime, 0.25)
      osc.stop(audio.currentTime + 1.2)
      wobble.stop(audio.currentTime + 1.2)
    }
  } catch {
    /* no audio available: the game plays on silently */
  }
}
