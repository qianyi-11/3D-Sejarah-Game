import { BUNDLES, HOUSE, HOUSE_SIZE, HOUSES, ITEMS, PLACES, ROAD_Z, VILLAGE, VILLAGE_CENTRE } from './layout'

/* Shape of the land and what covers it. The two places the player walks (the old home and the
   New Village) and the road between them are flat; hills rise to the north and west and the
   ground falls to the sea in the south and east. */

const clamp01 = (t: number) => (t < 0 ? 0 : t > 1 ? 1 : t)
export const sstep = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}

function hash(x: number, y: number) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453
  return s - Math.floor(s)
}

function valueNoise(x: number, y: number) {
  const xi = Math.floor(x)
  const yi = Math.floor(y)
  const xf = x - xi
  const yf = y - yi
  const u = xf * xf * (3 - 2 * xf)
  const v = yf * yf * (3 - 2 * yf)
  const a = hash(xi, yi)
  const b = hash(xi + 1, yi)
  const c = hash(xi, yi + 1)
  const d = hash(xi + 1, yi + 1)
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v
}

/** Smooth noise in 0..1. */
export function fbm(x: number, y: number, octaves = 4) {
  let amp = 0.5
  let freq = 1
  let sum = 0
  let norm = 0
  for (let i = 0; i < octaves; i++) {
    sum += amp * valueNoise(x * freq, y * freq)
    norm += amp
    amp *= 0.5
    freq *= 2
  }
  return sum / norm
}

export const SEA_LEVEL = -3.2

/** Distance from a point to the village fence; 0 inside it. */
export function villageDist(x: number, z: number) {
  const dx = Math.max(VILLAGE.minX - x, x - VILLAGE.maxX, 0)
  const dz = Math.max(VILLAGE.minZ - z, z - VILLAGE.maxZ, 0)
  return Math.hypot(dx, dz)
}
const onRoadOut = (x: number, z: number, half: number) => x > 18 && x <= VILLAGE.minX + 1 && Math.abs(z - VILLAGE.roadZ) < half

export function heightAt(x: number, z: number) {
  let flat = Math.max(
    1 - sstep(40, 95, Math.hypot(x, z)),
    1 - sstep(62, 110, Math.hypot(x - VILLAGE_CENTRE.x, z - VILLAGE_CENTRE.z)),
  )
  if (x > 15 && x < 115) flat = Math.max(flat, 1 - sstep(9, 24, Math.abs(z - VILLAGE.roadZ)))
  if (flat >= 1) return 0
  const edge = 1 - flat
  const rolling = (fbm(x * 0.02 + 7, z * 0.02 + 3) - 0.42) * 7
  const inland = Math.max(sstep(10, 150, -z), sstep(10, 150, -x))
  const ridge = fbm(x * 0.008 + 20, z * 0.008 + 11)
  let h = edge * (rolling + inland * (10 + ridge * 52))
  h = Math.max(h, -1.2)
  const seaward = Math.max(sstep(120, 270, z), sstep(225, 345, x))
  return h * (1 - seaward) - seaward * 9
}

/** How bare the ground is at a spot: 1 is packed red earth (yards, lanes, roads), 0 is grass. */
export function dirtAt(x: number, z: number) {
  const wobble = (fbm(x * 0.55 + 3, z * 0.55 + 9, 3) - 0.5) * 1.6
  const vd = villageDist(x, z)
  if (vd < 12) {
    // the village: lanes and trodden ground between the houses, with weeds in patches
    const road = 1 - sstep(1.9, 3, Math.abs(z - VILLAGE.roadZ) + wobble * 0.4)
    const lane = z > VILLAGE.minZ + 3 && z < VILLAGE.maxZ - 3 ? 1 - sstep(1.2, 2.1, Math.abs(x - VILLAGE.laneX) + wobble * 0.35) : 0
    const trodden = sstep(0.4, 0.58, fbm(x * 0.11 + 31, z * 0.11 + 17, 3)) * 0.9
    const cleared = vd > 0 ? 0.75 * (1 - sstep(3, 8, vd + wobble)) : 0
    return vd > 0 ? Math.max(cleared, onRoadOut(x, z, 3) ? road : 0) : Math.max(road, lane, trodden)
  }
  if (onRoadOut(x, z, 3.2)) return (1 - sstep(1.7, 2.8, Math.abs(z - VILLAGE.roadZ) + wobble * 0.4)) * sstep(18, 30, x)
  const yard = 1 - sstep(5.4, 7.4, Math.hypot(x - HOUSE.x, z - (HOUSE.z + 2)) + wobble)
  const onPath = z > 2 && z < ROAD_Z ? 1 - sstep(0.7, 1.5, Math.abs(x - 0.6) + wobble * 0.35) : 0
  const road = x < 36 ? 1 - sstep(1.5, 2.5, Math.abs(z - ROAD_Z) + wobble * 0.4) : 0
  // the estate floor is kept weeded, so it is patchy rather than bare
  const inEstate = x > 11 && x < 29.5 && z > -14.5 && z < 8.5 ? 0.42 + wobble * 0.2 : 0
  return Math.max(yard, onPath, road, inEstate, 0)
}

/** Whether jungle stands here: thick around the village and over the hills, cleared where people live. */
export function forestAt(x: number, z: number) {
  const vd = villageDist(x, z)
  if (vd < 11) return 0
  if (onRoadOut(x, z, 6)) return 0
  if (x >= -15.5 && z >= -16 && Math.hypot(x, z) < 37) return 0
  if (vd < 75) return 1
  return x < -15.5 || z < -16 ? 1 : 0
}

const nearRect = (x: number, z: number, cx: number, cz: number, w: number, d: number, pad: number) =>
  Math.abs(x - cx) < w / 2 + pad && Math.abs(z - cz) < d / 2 + pad

/** Whether a tuft of grass may grow here. `roll` is a random number in 0..1. */
export function grassAllowed(x: number, z: number, roll: number) {
  if (villageDist(x, z) < 14) {
    for (const h of HOUSES) if (nearRect(x, z, h.x, h.z, HOUSE_SIZE.w, HOUSE_SIZE.d, 0.5)) return false
    for (const p of [PLACES.post, PLACES.stall, PLACES.shop, PLACES.school]) if (nearRect(x, z, p.x, p.z, p.w, p.d, 0.6)) return false
    for (const b of BUNDLES) if (Math.hypot(x - b.x, z - b.z) < 1) return false
    return dirtAt(x, z) < 0.2 + roll * 0.3
  }
  if (nearRect(x, z, HOUSE.x, HOUSE.z, HOUSE.w, HOUSE.d, 0.5)) return false
  if (Math.abs(x + 7.5) < 2.1 && Math.abs(z - 4.5) < 1.7) return false // vegetable bed
  for (const it of ITEMS) if (Math.hypot(x - it.x, z - it.z) < 1.1) return false
  if (dirtAt(x, z) > 0.25 + roll * 0.35) return false
  // under the jungle canopy little grass grows
  if (forestAt(x, z) > 0 && roll > 0.3) return false
  return true
}
