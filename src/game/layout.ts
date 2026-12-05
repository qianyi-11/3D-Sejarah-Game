/** Where things stand on the Briggs Plan island. x runs east, z runs south, 1 unit = 1 metre. */

export type Zone = 'home' | 'village'

export interface Circle {
  x: number
  z: number
  r: number
}
/** Axis-aligned box on the ground the player cannot walk through. */
export interface Rect {
  x0: number
  x1: number
  z0: number
  z1: number
}
const box = (x: number, z: number, w: number, d: number): Rect => ({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2 })

/* ---------- the family's old home at the jungle's edge ---------- */

export const HOME_CENTRE = { x: 0, z: 0 }
export const HOME_BOUNDS = { minX: -12.5, maxX: 31, minZ: -12.5, maxZ: 14.8, maxR: 32 }
export const HOUSE = { x: 0, z: -3, w: 5.2, d: 4.2 }
export const TRUCK = { x: 9, z: 13 }
export const ROAD_Z = 13

export interface EstateTree {
  id: string
  x: number
  z: number
  latex: boolean
}
const LATEX_AT = new Set(['13.5,-3', '18,1.5', '22.5,-7.5'])
export const ESTATE: EstateTree[] = []
for (const x of [13.5, 18, 22.5, 27]) {
  for (const z of [-12, -7.5, -3, 1.5, 6]) {
    ESTATE.push({ id: `tree:${x},${z}`, x, z, latex: LATEX_AT.has(`${x},${z}`) })
  }
}
export const LATEX_TREES = ESTATE.filter((t) => t.latex)

export const POS = {
  start: [1, 3] as const,
  papaEstate: [11, 0.5] as const,
  papaHome: [3.6, 2.8] as const,
  papaRaid: [2.6, 1.6] as const,
  mama: [1.5, 0.7] as const,
  mei: [-1.6, 1.6] as const,
  stranger1: [-6, 1.5] as const,
  stranger2: [-7.3, 0.5] as const,
  ali: [-3, 11.4] as const,
  officer: [0.2, 5.2] as const,
  /** The family's one bundle of belongings, waiting in the yard. */
  luggage: [2.4, 3.6] as const,
  /** Behind the lorry's tailgate, where the family climbs in. */
  board: [5.2, 12.5] as const,
}

/** Soldiers ringed around the house on the morning of the move. */
export const RAID_SOLDIERS: [number, number, number][] = [
  [-5.5, 4.5, 2.2],
  [6.5, 4.8, -2.2],
  [-7.5, -3, 1.6],
  [8, -4, -1.6],
  [-2.5, 9.5, 0],
  [3.4, 10.6, 3.1],
  [-9.5, 11.5, 0.4],
]

/* ---------- the New Village ---------- */

export const VILLAGE = { minX: 100, maxX: 170, minZ: -22, maxZ: 42, gateZ: 10, gateHalf: 2.6, roadZ: 10, laneX: 135.5 }
export const VILLAGE_CENTRE = { x: 135, z: 10 }

export interface HouseDef {
  id: string
  x: number
  z: number
  /** 1: door faces south (+z); -1: door faces north. */
  face: 1 | -1
  roof: 'zinc' | 'thatch'
}
const W = 5
const D = 4.2
function row(z: number, face: 1 | -1, xs: number[], tag: string): HouseDef[] {
  return xs.map((x, i) => ({ id: `${tag}${i}`, x, z, face, roof: (i + (face > 0 ? 0 : 1)) % 3 === 0 ? 'thatch' : 'zinc' }))
}
export const HOUSES: HouseDef[] = [
  ...row(2, 1, [119, 143, 152, 161], 'n'),
  ...row(18, -1, [110, 119, 128, 152, 161], 's'),
  ...row(-13, 1, [112, 124, 148, 160], 'bn'),
  ...row(33, -1, [112, 124, 148], 'bs'),
]
export const HOUSE_SIZE = { w: W, d: D }

/** Point just outside a house's front door. */
export const doorOf = (h: HouseDef): [number, number] => [h.x + 0.6 * h.face, h.z + (D / 2 + 1.3) * h.face]

export const FAMILY_HOUSE = HOUSES.find((h) => h.id === 's1')!
export const NENEK_HOUSE = HOUSES.find((h) => h.id === 'n2')!

export const PLACES = {
  gateIn: [103.5, 10] as const,
  gateOut: [95, 10] as const,
  post: { x: 110, z: 2.6, w: 4.4, d: 3.6 },
  stall: { x: 128, z: 3, w: 5.4, d: 3.4 },
  shop: { x: 143, z: 17.6, w: 5.4, d: 4 },
  school: { x: 160, z: 33, w: 8, d: 4.6 },
  well: { x: 132.4, z: 13.6 },
  lorry: { x: 108.5, z: 12.6 },
  /** The map table set up beside the police post on the day the families arrive. */
  command: { x: 114.5, z: 5.7, w: 1.7, d: 1 },
  towers: [
    [103.2, -1.5],
    [166.5, 38.5],
  ] as [number, number][],
}

export const VPOS = {
  arrive: [104.5, 10.4, 1.45] as const, // x, z, facing east into the village
  home: doorOf(FAMILY_HOUSE),
  nenekDoor: doorOf(NENEK_HOUSE),
  papaHome: [116.2, 13.7] as const,
  mamaHome: [120.6, 14.6] as const,
  meiHome: [121.8, 13.6] as const,
  sergeant: [110.4, 4.95] as const,
  /** Sir Harold Briggs, behind the map table, and the officer reporting to him. */
  briggs: [114.4, 4.7] as const,
  aide: [115.95, 5.5] as const,
  /** Walking in here, in front of the police post, starts the scene that introduces Briggs. */
  postSpot: [112, 7.2] as const,
  /** Where the player stands when that scene ends: x, z, facing Briggs. */
  briggsMark: [111.2, 6.9, 2.17] as const,
  clerk: [128, 3.9] as const,
  wong: [142.2, 16.5] as const,
  cikgu: [157.5, 29.6] as const,
  aliGate: [102.6, 6.8] as const,
  guard: [102.4, 12.9] as const,
  nenekLorry: [104.6, 15.4] as const,
  keong: [115.4, 12.6] as const,
  papaGate: [104.6, 11.4] as const,
  amin: [96.2, 7.9] as const,
  ravi: [95.6, 12] as const,
  curfewStart: [50, 10, 1.57] as const,
  leaflet: [122.6, 11.4] as const,
  radio: [144.7, 15.1] as const,
  child: [97, 9] as const,
}

/** The ration card lying on the ration centre's counter: x, y (the card's top face), z. */
export const RATION_CARD = [PLACES.stall.x + 0.12, 1.071, PLACES.stall.z + PLACES.stall.d / 2 - 0.08] as const
/** When, in seconds into the stamp shot, the stamp meets the card. */
export const STAMP_LANDS = 1.3

/** Set dressing in the village that the player cannot walk through: x, z (and facing where it matters). */
export const SPOTS = {
  booth: [102.2, 14.6] as const,
  sandbags: [101.9, 5] as const,
  gateNotice: [105.4, 3.8] as const,
  rationNotice: [132.4, 6.2] as const,
  villageNotice: [133.4, 16.8] as const,
  rationCrates: [124.3, 3.4] as const,
  rationBarrels: [131.6, 3] as const,
  shopCrates: [146.5, 17] as const,
  shopBarrels: [139.6, 17.4] as const,
  awningPosts: [
    [125.4, 6.3],
    [130.6, 6.3],
  ] as [number, number][],
  /** x, z, facing */
  benches: [
    [123.6, 6.8, Math.PI / 2],
    [130.4, 16.3, 0],
    [140.3, 13.8, 0],
    [158.2, 7.4, 0],
  ] as [number, number, number][],
  lamps: [
    [101.2, 16.6],
    [116, 7.2],
    [133, 7.2],
    [147.5, 7.2],
    [161.5, 7.2],
    [124.5, 12.9],
    [156.5, 12.9],
  ] as [number, number][],
}

/** Nenek Lim's bundles, dropped where the lorry unloaded. */
export const BUNDLES: { id: string; x: number; z: number }[] = [
  { id: 'b1', x: 103.2, z: 13.4 },
  { id: 'b2', x: 105.8, z: 16.6 },
  { id: 'b3', x: 106.5, z: 14.9 },
  { id: 'b4', x: 104.2, z: 18.2 },
]

/* ---------- collision ---------- */

const HOME_RECTS: Rect[] = [box(HOUSE.x, HOUSE.z, HOUSE.w + 0.4, HOUSE.d + 0.4)]
const HOME_CIRCLES: Circle[] = ESTATE.map((t) => ({ x: t.x, z: t.z, r: 0.2 }))
const TRUCK_RECT = box(TRUCK.x + 0.6, TRUCK.z, 7.4, 2.6)

const VILLAGE_RECTS: Rect[] = [
  ...HOUSES.map((h) => box(h.x, h.z, W + 0.4, D + 0.4)),
  box(PLACES.post.x, PLACES.post.z, PLACES.post.w + 0.3, PLACES.post.d + 0.3),
  box(PLACES.stall.x, PLACES.stall.z, PLACES.stall.w + 0.2, PLACES.stall.d + 0.2),
  box(PLACES.shop.x, PLACES.shop.z, PLACES.shop.w + 0.2, PLACES.shop.d + 0.2),
  box(PLACES.school.x, PLACES.school.z, PLACES.school.w + 0.3, PLACES.school.d + 0.3),
]
const VILLAGE_LORRY = box(PLACES.lorry.x + 0.6, PLACES.lorry.z, 7.4, 2.6)
const VILLAGE_COMMAND = box(PLACES.command.x, PLACES.command.z, PLACES.command.w + 0.1, PLACES.command.d + 0.1)
const at = (p: readonly number[], r: number): Circle => ({ x: p[0], z: p[1], r })
const VILLAGE_CIRCLES: Circle[] = [
  { x: PLACES.well.x, z: PLACES.well.z, r: 0.75 },
  ...PLACES.towers.map(([x, z]) => ({ x, z, r: 1.3 })),
  at(SPOTS.booth, 1),
  at(SPOTS.sandbags, 1.6),
  at(SPOTS.gateNotice, 0.45),
  at(SPOTS.rationNotice, 0.45),
  at(SPOTS.villageNotice, 0.45),
  at(SPOTS.rationCrates, 0.8),
  at(SPOTS.rationBarrels, 0.65),
  at(SPOTS.shopCrates, 0.8),
  at(SPOTS.shopBarrels, 0.65),
  ...SPOTS.awningPosts.map((p) => at(p, 0.12)),
  ...SPOTS.benches.map((p) => at(p, 0.55)),
  ...SPOTS.lamps.map((p) => at(p, 0.12)),
]

/**
 * `lorry` says whether an army lorry is parked in this scene, and `command` whether the map table
 * stands by the police post; each is solid only while it is there.
 */
export function collidersFor(zone: Zone, lorry: boolean, command = false): { rects: Rect[]; circles: Circle[] } {
  if (zone === 'village') {
    const rects = [...VILLAGE_RECTS]
    if (lorry) rects.push(VILLAGE_LORRY)
    if (command) rects.push(VILLAGE_COMMAND)
    return { rects, circles: VILLAGE_CIRCLES }
  }
  return { rects: lorry ? [...HOME_RECTS, TRUCK_RECT] : HOME_RECTS, circles: HOME_CIRCLES }
}

/**
 * Keeps a point inside the area the player may walk in. `outside` is how far west of the gate they
 * may go (0 when the gate is shut); `prevX` is where they stood a moment ago, which tells us which
 * side of the fence they are on.
 */
export function confine(zone: Zone, p: { x: number; z: number }, outside: number, prevX: number) {
  if (zone === 'home') {
    const b = HOME_BOUNDS
    p.x = Math.min(b.maxX, Math.max(b.minX, p.x))
    p.z = Math.min(b.maxZ, Math.max(b.minZ, p.z))
    const r = Math.hypot(p.x, p.z)
    if (r > b.maxR) {
      p.x *= b.maxR / r
      p.z *= b.maxR / r
    }
    return
  }
  const v = VILLAGE
  const pad = 0.7
  const wasOutside = prevX < v.minX
  if (!wasOutside) {
    // the west fence: only the gate opening lets you through, and only while it is open
    const inOpening = Math.abs(p.z - v.gateZ) < v.gateHalf - 0.4
    if (p.x < v.minX + pad && !(outside > 0 && inOpening)) p.x = v.minX + pad
  }
  if (p.x < v.minX) {
    // out on the road beyond the gate
    p.x = Math.max(p.x, v.minX - outside)
    const half = p.x > v.minX - 1.5 ? v.gateHalf - 0.4 : 3.4
    p.z = Math.min(v.gateZ + half, Math.max(v.gateZ - half, p.z))
  } else {
    p.x = Math.min(v.maxX - pad, p.x)
    p.z = Math.min(v.maxZ - pad, Math.max(v.minZ + pad, p.z))
  }
}
