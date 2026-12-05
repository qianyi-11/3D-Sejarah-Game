import { Vector3 } from 'three'
import { useGame, type CineId } from '../state/store'
import { RATION_CARD, STAMP_LANDS, VPOS } from './layout'
import { placePlayer, rt } from './runtime'
import { thump } from './sound'

/* Scripted camera shots and cut-scenes, played in the game's own 3D world.

   A cut-scene is a list of camera shots on a clock, with optional subtitles, a name caption and
   things that happen at set moments. To add one: give it an id in the store's `CineId`, describe
   it in `CINES` below, and call `playCinematic(id, whatHappensNext)` from the story script.
   While one plays the player cannot move and the normal HUD is hidden. */

type P = readonly [number, number, number]

/** One camera shot. The camera can travel from `from` to `to` while its aim moves from `look` to `lookTo`. */
export interface Shot {
  /** Second on the cut-scene's clock at which this shot ends. */
  until: number
  from: P
  to?: P
  look: P
  lookTo?: P
  /** Vertical field of view in degrees; a small number is a close-up. */
  fov: number
  fovTo?: number
  /** Seconds the camera takes to travel; it then holds. Default: the whole shot. */
  move?: number
}

/** A subtitle. `who` and `text` are i18n keys. */
export interface Cue {
  at: number
  until: number
  who?: string
  text: string
}

export interface CineDef {
  /** Length in seconds. */
  duration: number
  /** Seconds taken to glide from the player's camera into the first shot, and back out at the end. */
  blendIn: number
  blendOut: number
  /** Black bars top and bottom. */
  letterbox: boolean
  /** Shows a "dramatised scene" tag, for invented dialogue involving real people. */
  dramatised?: boolean
  shots: Shot[]
  cues?: Cue[]
  /** A name and role shown at the lower left. Both are i18n keys. */
  title?: { at: number; until: number; name: string; role: string }
  /** Things that happen at a set moment. `always` ones still happen if the player skips past them. */
  actions?: { at: number; run: () => void; always?: boolean }[]
}

/* ---------- the scenes ---------- */

const [bx, bz] = VPOS.briggs
const [ax, az] = VPOS.aide
const clerk = VPOS.clerk
const FACE = 1.63

/** Which way Briggs and his officer look while their scene plays (see `cineAim`). */
const BRIGGS_TURN = 5
const briggsToAide = Math.atan2(ax - bx, az - bz)
const aideToBriggs = Math.atan2(bx - ax, bz - az)

export const CINES: Record<CineId, CineDef> = {
  // The family's ration card is stamped: the camera closes in on the card and the stamp comes
  // down on it once (the stamp itself is moved by RationStamp in models.tsx, in time with this clock).
  chop: {
    duration: 3.1,
    blendIn: 0.3,
    blendOut: 0.3,
    letterbox: false,
    shots: [
      // in from across the counter to just above the card, in time for the stamp to land
      {
        until: 1.9,
        from: [clerk[0] + 1.25, 1.95, clerk[1] + 2.2],
        to: [RATION_CARD[0] + 0.07, RATION_CARD[1] + 0.44, RATION_CARD[2] + 0.5],
        look: [clerk[0] + 0.05, 1.2, clerk[1] + 0.6],
        lookTo: RATION_CARD,
        fov: 50,
        fovTo: 32,
        move: 0.85,
      },
      // a slow drift closer while the mark is read
      {
        until: 3.1,
        from: [RATION_CARD[0] + 0.07, RATION_CARD[1] + 0.44, RATION_CARD[2] + 0.5],
        to: [RATION_CARD[0] + 0.06, RATION_CARD[1] + 0.39, RATION_CARD[2] + 0.45],
        look: RATION_CARD,
        fov: 32,
      },
    ],
    actions: [{ at: STAMP_LANDS, run: thump }],
  },

  // Sir Harold Briggs is introduced at the map table beside the police post. The two lines spoken
  // here are invented for the game; they are not recorded statements.
  briggs: {
    duration: 13,
    blendIn: 0.9,
    blendOut: 1.9,
    letterbox: true,
    dramatised: true,
    shots: [
      // 0–2 s: the officer and the map
      { until: 2.1, from: [bx - 1.5, 1.52, bz + 1.95], to: [bx - 1.15, 1.46, bz + 1.85], look: [ax - 0.65, 1.02, az + 0.5], fov: 36 },
      // 2–5 s: the camera comes round to Briggs and closes on his face
      {
        until: 5,
        from: [bx - 1.15, 1.46, bz + 1.85],
        to: [bx + 0.18, 1.66, bz + 1.72],
        look: [ax - 0.65, 1.02, az + 0.5],
        lookTo: [bx, FACE - 0.02, bz],
        fov: 36,
        fovTo: 29,
        move: 1.9,
      },
      // 5–9 s: the officer reports, seen over Briggs's shoulder
      { until: 9, from: [bx - 1.2, 1.62, bz + 0.1], to: [bx - 1.08, 1.62, bz - 0.04], look: [ax - 0.3, 1.5, az - 0.1], fov: 34 },
      // 9–11 s: Briggs answers
      { until: 11, from: [bx + 0.95, 1.63, bz + 1.6], to: [bx + 0.85, 1.63, bz + 1.45], look: [bx, FACE - 0.03, bz], fov: 29 },
      // 11–13 s: held while the camera glides back to the player
      { until: 13, from: [bx + 0.85, 1.63, bz + 1.45], look: [bx, FACE - 0.03, bz], fov: 29 },
    ],
    title: { at: 2.8, until: 5.3, name: 'name.briggs', role: 'cine.briggs.role' },
    cues: [
      { at: 5.1, until: 8.9, who: 'name.officer', text: 'cine.briggs.officer' },
      { at: 9.1, until: 11.3, who: 'name.briggs', text: 'cine.briggs.reply' },
    ],
    actions: [
      // once the camera has left the player, stand them where the scene will hand back to
      { at: 1.1, always: true, run: () => placePlayer(VPOS.briggsMark[0], VPOS.briggsMark[1], VPOS.briggsMark[2]) },
    ],
  },
}

/* ---------- playing one ---------- */

let run: { id: CineId; start: number; then?: () => void; timers: number[]; done: Set<number> } | null = null

function clear() {
  run?.timers.forEach((t) => window.clearTimeout(t))
  run = null
}

/** Seconds since the cut-scene began; -1 when none (or not `id`) is playing. */
export function cineTime(id?: CineId): number {
  if (!run || (id && run.id !== id)) return -1
  return (performance.now() - run.start) / 1000
}

/** Plays a cut-scene, then calls `then` (also when the player skips it). */
export function playCinematic(id: CineId, then?: () => void) {
  if (run) {
    if (useGame.getState().cine) return // one at a time
    clear() // left over from a scene the player walked away from
  }
  const def = CINES[id]
  rt.target = null
  rt.pending = null
  run = { id, start: performance.now(), then, timers: [], done: new Set() }
  useGame.setState({ cine: id, nearby: null, toast: null })
  def.actions?.forEach((a, i) => {
    run!.timers.push(
      window.setTimeout(() => {
        run?.done.add(i)
        a.run()
      }, a.at * 1000),
    )
  })
  run.timers.push(window.setTimeout(finish, def.duration * 1000))
}

function finish() {
  if (!run) return
  const { id, then } = run
  clear()
  const s = useGame.getState()
  if (s.cine !== id) return // the player has left the island meanwhile
  useGame.setState({ cine: null })
  if (s.screen === 'island') then?.()
}

/** Jumps to the end of the cut-scene: the camera glides back at once and the story carries on. */
export function skipCinematic() {
  if (!run) return
  const def = CINES[run.id]
  const outro = Math.min(def.blendOut, 0.55)
  if (cineTime() >= def.duration - outro) return
  run.timers.forEach((t) => window.clearTimeout(t))
  run.timers = []
  def.actions?.forEach((a, i) => {
    if (a.always && !run!.done.has(i)) a.run()
  })
  run.start = performance.now() - (def.duration - outro) * 1000
  run.timers.push(window.setTimeout(finish, outro * 1000))
}

/** Forgets a cut-scene without running what would follow it (the player left the island). */
export function stopCinematic() {
  clear()
}

/* ---------- what the camera, the actors and the HUD ask each frame ---------- */

const smooth = (k: number) => {
  const c = Math.min(1, Math.max(0, k))
  return c * c * (3 - 2 * c)
}
const mix = (a: number, b: number, k: number) => a + (b - a) * k

const pose = { pos: new Vector3(), look: new Vector3(), fov: 50, weight: 0 }

/**
 * Where the camera should be for the cut-scene that is playing, or null when there is none.
 * `weight` runs 0 → 1 → 0 as the scene glides in from, and back out to, the player's own camera.
 */
export function cinematicPose(): typeof pose | null {
  if (!run) return null
  const def = CINES[run.id]
  const t = Math.min(cineTime(), def.duration)
  let start = 0
  let shot = def.shots[def.shots.length - 1]
  for (const s of def.shots) {
    if (t < s.until) {
      shot = s
      break
    }
    start = s.until
  }
  const k = smooth((t - start) / (shot.move ?? shot.until - start))
  const to = shot.to ?? shot.from
  const lookTo = shot.lookTo ?? shot.look
  pose.pos.set(mix(shot.from[0], to[0], k), mix(shot.from[1], to[1], k), mix(shot.from[2], to[2], k))
  pose.look.set(mix(shot.look[0], lookTo[0], k), mix(shot.look[1], lookTo[1], k), mix(shot.look[2], lookTo[2], k))
  pose.fov = mix(shot.fov, shot.fovTo ?? shot.fov, k)
  const fadeIn = def.blendIn > 0 ? smooth(t / def.blendIn) : 1
  const fadeOut = def.blendOut > 0 ? smooth((def.duration - t) / def.blendOut) : 1
  pose.weight = Math.min(fadeIn, fadeOut)
  return pose
}

/** What the HUD should show at this moment of the cut-scene. */
export function cinematicHud(): { bars: boolean; cue: Cue | null; title: CineDef['title'] | null; dramatised: boolean } | null {
  if (!run) return null
  const def = CINES[run.id]
  const t = cineTime()
  const closing = t > def.duration - Math.max(def.blendOut, 0.4)
  return {
    bars: def.letterbox && !closing,
    cue: closing ? null : (def.cues?.find((c) => t >= c.at && t < c.until) ?? null),
    title: !closing && def.title && t >= def.title.at && t < def.title.until ? def.title : null,
    dramatised: !!def.dramatised && !closing,
  }
}

/** Which way an actor faces during their scene; null leaves them to behave as usual. */
export function cineAim(actor: 'briggs' | 'aide'): number | null {
  const t = cineTime('briggs')
  if (t < 0) return null
  if (actor === 'aide') return aideToBriggs
  // he studies the map, then turns part of the way to the officer who is speaking
  return t < BRIGGS_TURN ? 0 : briggsToAide * 0.72
}
