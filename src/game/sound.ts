/* The game's few sounds, made with the browser's own oscillator: the curfew siren and a rubber stamp. */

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

/** A dull thud: the ration clerk's rubber stamp coming down. */
export function thump() {
  try {
    ctx ??= new AudioContext()
    void ctx.resume()
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(150, ctx.currentTime)
    osc.frequency.exponentialRampToValueAtTime(55, ctx.currentTime + 0.1)
    gain.gain.setValueAtTime(0.25, ctx.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.14)
    osc.connect(gain).connect(ctx.destination)
    osc.start()
    osc.stop(ctx.currentTime + 0.16)
  } catch {
    /* no audio available */
  }
}
