import { Vector3 } from 'three'

/** Per-frame player and camera state, kept outside React so moving does not re-render the UI. */
export const rt = {
  pos: new Vector3(1, 0, 3),
  /** Height above the ground while jumping. */
  y: 0,
  vy: 0,
  target: null as Vector3 | null,
  /** Interactable the player tapped; it runs once the player is close enough. */
  pending: null as string | null,
  keys: new Set<string>(),
  /** Direction the player faces: 0 looks south (+z), PI looks north. */
  facing: Math.PI,
  moving: false,
  /** Held down on the touch "sprint" button (the keyboard uses Shift). */
  sprint: false,
  /** A shove from someone else (metres per second), fading out quickly. */
  push: new Vector3(),
  /** Camera shake strength, fading out. */
  shake: 0,
  /** Direction the camera looks, same convention as `facing`. */
  camYaw: Math.PI,
  camPitch: 0.2,
  /** When the player last dragged to look around (ms), so the camera stops auto-following for a moment. */
  lastLook: 0,
}

/** What a tap on the 3D world would do. Set on pointer-down, run on pointer-up unless it became a drag. */
export const tap = { action: null as null | (() => void) }

/** DOM elements the 3D scene writes to directly each frame. */
export const ui = { waypoint: null as HTMLDivElement | null }

/** Phones and small screens get fewer grass blades and leaves. */
export const LOW_QUALITY =
  typeof window !== 'undefined' && (window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 700)

export function placePlayer(x: number, z: number, facing = Math.PI) {
  rt.pos.set(x, 0, z)
  rt.y = 0
  rt.vy = 0
  rt.push.set(0, 0, 0)
  rt.target = null
  rt.pending = null
  rt.facing = facing
  rt.camYaw = facing
  rt.camPitch = 0.2
}
