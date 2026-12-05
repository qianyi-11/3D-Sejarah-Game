import { useLayoutEffect, useMemo, useRef } from 'react'
import {
  BoxGeometry,
  CapsuleGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  IcosahedronGeometry,
  LatheGeometry,
  MeshStandardMaterial,
  Object3D,
  TorusGeometry,
  Vector2,
  type BufferGeometry,
  type InstancedMesh,
  type Material,
} from 'three'
import { HOUSE_SIZE, HOUSES, PLACES, SPOTS, VILLAGE } from './layout'
import { burlapTex, noticeTex, photoMaterial, signTex, weaveTex, type NoticeKind } from './textures'

/* Set dressing for the New Village: the checkpoint, the ration centre, porches and door frames,
   and the crates, sacks, baskets, barrels, benches, notice boards and lamp posts of daily life.

   There are hundreds of these pieces, so they are not drawn one by one. Each kind of shape
   (plank, pole, sack, barrel…) is one instanced mesh, and the lists below say where every copy goes. */

type V3 = [number, number, number]
interface Item {
  p: V3
  /** Rotation, applied as yaw (y) first on the outside, then tilt (x), then roll (z). */
  r?: V3
  s?: V3 | number
  /** Tint; untinted pieces show the material's own colour. */
  c?: string
}

function Batch({ geometry, material, items, shadow = true }: { geometry: BufferGeometry; material: Material; items: Item[]; shadow?: boolean }) {
  const ref = useRef<InstancedMesh>(null!)
  useLayoutEffect(() => {
    const o = new Object3D()
    o.rotation.order = 'YXZ'
    const tint = new Color()
    const tinted = items.some((it) => it.c)
    items.forEach((it, i) => {
      o.position.set(...it.p)
      o.rotation.set(...(it.r ?? [0, 0, 0]))
      if (typeof it.s === 'number') o.scale.setScalar(it.s)
      else o.scale.set(...(it.s ?? [1, 1, 1]))
      o.updateMatrix()
      ref.current.setMatrixAt(i, o.matrix)
      if (tinted) ref.current.setColorAt(i, tint.set(it.c ?? '#ffffff'))
    })
    ref.current.instanceMatrix.needsUpdate = true
    if (ref.current.instanceColor) ref.current.instanceColor.needsUpdate = true
  }, [items])
  if (items.length === 0) return null
  return <instancedMesh ref={ref} args={[geometry, material, items.length]} castShadow={shadow} receiveShadow frustumCulled={false} />
}

function seeded(seed: number) {
  let a = seed
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** A local frame on the ground: `at` turns a position relative to it into world coordinates. */
interface Frame {
  yaw: number
  at: (lx: number, y: number, lz: number) => V3
}
function frame(x: number, z: number, yaw: number): Frame {
  const c = Math.cos(yaw)
  const s = Math.sin(yaw)
  return { yaw, at: (lx, y, lz) => [x + lx * c + lz * s, y, z - lx * s + lz * c] }
}

const DARK = '#8a7460'
const PALE = '#d8ceb6'
const WALL = 2.35

interface Board {
  p: V3
  yaw: number
  kind: NoticeKind
}
interface SignDef {
  p: V3
  yaw: number
  text: string
  sub: string
  bg: string
  fg: string
  w: number
}

function build() {
  const rnd = seeded(77)
  const L = {
    box: [] as Item[],
    zinc: [] as Item[],
    pole: [] as Item[],
    sack: [] as Item[],
    bag: [] as Item[],
    barrel: [] as Item[],
    hoop: [] as Item[],
    basket: [] as Item[],
    greens: [] as Item[],
    jar: [] as Item[],
    coil: [] as Item[],
    drum: [] as Item[],
  }
  const boards: Board[] = []
  const signs: SignDef[] = []
  const lamps: V3[] = []

  const box = (f: Frame, l: V3, s: V3, c?: string, tilt: V3 = [0, 0, 0]) =>
    L.box.push({ p: f.at(...l), r: [tilt[0], f.yaw + tilt[1], tilt[2]], s, c })
  const zinc = (f: Frame, l: V3, s: V3, tilt: V3 = [0, 0, 0], c?: string) =>
    L.zinc.push({ p: f.at(...l), r: [tilt[0], f.yaw + tilt[1], tilt[2]], s, c })
  const pole = (f: Frame, lx: number, lz: number, h: number, d = 0.1, c?: string, y0 = 0) =>
    L.pole.push({ p: f.at(lx, y0 + h / 2, lz), s: [d, h, d], c })

  /* ----- pieces that repeat around the village ----- */

  const bench = (x: number, z: number, yaw: number) => {
    const f = frame(x, z, yaw)
    box(f, [0, 0.45, 0], [1.6, 0.05, 0.34])
    box(f, [-0.65, 0.22, 0], [0.06, 0.44, 0.3], DARK)
    box(f, [0.65, 0.22, 0], [0.06, 0.44, 0.3], DARK)
  }

  const crate = (f: Frame, lx: number, y: number, lz: number, size: number, turn: number) => {
    const shade = ['#ffffff', '#e2d6c2', '#c9b89e'][Math.floor(rnd() * 3)]
    box(f, [lx, y + size / 2, lz], [size, size, size], shade, [0, turn, 0])
    // the battens that hold a crate together
    for (const band of [0.14, 0.86]) box(f, [lx, y + size * band, lz], [size + 0.03, size * 0.1, size + 0.03], DARK, [0, turn, 0])
  }
  const crates = (at: readonly number[]) => {
    const f = frame(at[0], at[1], rnd() * 0.6)
    crate(f, -0.34, 0, 0, 0.62, 0)
    crate(f, 0.36, 0, 0.06, 0.56, 0.3)
    crate(f, 0.02, 0.6, 0.02, 0.5, 0.55)
  }

  const barrel = (x: number, z: number) => {
    L.barrel.push({ p: [x, 0, z], r: [0, rnd() * 6, 0] })
    for (const [y, d] of [
      [0.2, 0.585],
      [0.7, 0.585],
    ])
      L.hoop.push({ p: [x, y, z], r: [Math.PI / 2, 0, 0], s: [d, d, 1] })
  }
  const barrels = (at: readonly number[]) => {
    barrel(at[0] - 0.33, at[1])
    barrel(at[0] + 0.33, at[1] + 0.12)
  }

  const basket = (x: number, z: number, filled?: 'greens' | 'roots') => {
    const s = 0.9 + rnd() * 0.3
    L.basket.push({ p: [x, 0, z], r: [0, rnd() * 3, 0], s })
    if (filled) L.greens.push({ p: [x, 0.27 * s, z], s: [0.5 * s, 0.2 * s, 0.5 * s], c: filled === 'greens' ? '#4f8a3c' : '#a57a4e' })
  }

  const sackPile = (f: Frame, lx: number, lz: number, n: number) => {
    for (let i = 0; i < n; i++) {
      L.sack.push({
        p: f.at(lx + (i % 3) * 0.5 - 0.5, 0.15 + Math.floor(i / 3) * 0.27, lz + (i % 2) * 0.1),
        r: [0, f.yaw + (rnd() - 0.5) * 0.5, Math.PI / 2],
        s: [0.72, 1, 1],
      })
    }
  }

  /** A wall of sandbags round part of a circle, each row laid over the joints of the one below. */
  const sandbags = (cx: number, cz: number, radius: number, from: number, to: number, rows: number) => {
    const n = Math.floor(((to - from) * radius) / 0.56)
    for (let row = 0; row < rows; row++) {
      for (let k = 0; k < n - (row % 2); k++) {
        const a = from + ((k + 0.5 + (row % 2) * 0.5) / n) * (to - from)
        L.bag.push({
          p: [cx + Math.cos(a) * radius, 0.13 + row * 0.23, cz + Math.sin(a) * radius],
          r: [0, -a - Math.PI / 2, Math.PI / 2],
          s: [0.72, 1, 1],
        })
      }
    }
  }

  /** Coils of barbed wire laid along the ground between two points. */
  const coils = (x0: number, z0: number, x1: number, z1: number) => {
    const len = Math.hypot(x1 - x0, z1 - z0)
    const n = Math.floor(len / 0.3)
    const yaw = Math.atan2(x1 - x0, z1 - z0)
    for (let i = 0; i <= n; i++) {
      const t = i / n
      L.coil.push({ p: [x0 + (x1 - x0) * t, 0.44, z0 + (z1 - z0) * t], r: [(rnd() - 0.5) * 0.4, yaw + (rnd() - 0.5) * 0.3, 0] })
    }
  }

  const noticeBoard = (at: readonly number[], yaw: number, kind: NoticeKind) => {
    const f = frame(at[0], at[1], yaw)
    pole(f, -0.8, 0, 2.05, 0.09)
    pole(f, 0.8, 0, 2.05, 0.09)
    box(f, [0, 1.5, 0], [1.75, 1.1, 0.05], DARK)
    zinc(f, [0, 2.14, 0.08], [2, 0.03, 0.55], [0.26, 0, 0])
    boards.push({ p: f.at(0, 1.5, 0.032), yaw, kind })
  }

  const signPost = (x: number, z: number, yaw: number, text: string, sub: string, w: number, bg = '#e9e1cc', fg = '#231f1a') => {
    const f = frame(x, z, yaw)
    pole(f, 0, 0, 2.15, 0.08)
    signs.push({ p: f.at(0, 1.85, 0.06), yaw, text, sub, bg, fg, w })
  }

  const lampPost = (x: number, z: number) => {
    // the arm reaches out over the road
    const f = frame(x, z, z < VILLAGE.roadZ ? 0 : Math.PI)
    pole(f, 0, 0, 3.15, 0.09, DARK)
    box(f, [0, 3.05, 0.26], [0.05, 0.05, 0.56], DARK)
    lamps.push(f.at(0, 2.88, 0.5))
  }

  /** Corner posts, door and window frames and a porch for a plank hut. */
  const trim = (x: number, z: number, w: number, d: number, face: 1 | -1, porch: boolean, extras: number) => {
    const f = frame(x, z, face === 1 ? 0 : Math.PI)
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(f, [(sx * w) / 2, WALL / 2 + 0.1, (sz * d) / 2], [0.13, WALL, 0.13], DARK)
    if (!porch) return
    const fz = d / 2
    // door frame
    box(f, [0.1, 1.1, fz + 0.06], [0.08, 2.04, 0.1], DARK)
    box(f, [1.1, 1.1, fz + 0.06], [0.08, 2.04, 0.1], DARK)
    box(f, [0.6, 2.08, fz + 0.06], [1.1, 0.09, 0.1], DARK)
    // window sill, and the shutter propped open above it
    box(f, [-1.25, 1.05, fz + 0.08], [1.02, 0.06, 0.13], DARK)
    box(f, [-1.25, 1.98, fz + 0.3], [0.98, 0.04, 0.56], undefined, [0.6, 0, 0])
    box(f, [-1.25, 1.62, fz + 0.4], [0.03, 0.62, 0.03], DARK, [-0.5, 0, 0])
    // porch: a lean-to of zinc on two posts over a plank step
    zinc(f, [0.6, 2.22, fz + 0.78], [2.7, 0.04, 1.7], [0.2, 0, 0], extras % 2 ? '#c79a7c' : undefined)
    pole(f, -0.6, fz + 1.45, 2.06, 0.1)
    pole(f, 1.8, fz + 1.45, 2.06, 0.1)
    box(f, [0.6, 0.06, fz + 0.72], [2.5, 0.1, 1.36], '#cfc0a8')
    // the things a family keeps outside
    if (extras % 3 !== 1) {
      const j = f.at(-w / 2 + 0.45, 0, fz + 0.5)
      L.jar.push({ p: j, r: [0, rnd() * 6, 0], s: 0.9 + rnd() * 0.25 })
    }
    if (extras % 3 === 0) {
      const b = f.at(1.95, 0, fz + 0.55)
      basket(b[0], b[2], extras % 2 ? 'roots' : 'greens')
    }
    if (extras % 2 === 0) {
      const b = f.at(w / 2 + 0.42, 0, -d / 2 + 0.5)
      barrel(b[0], b[2])
    }
    if (extras % 4 === 2) {
      // a cooking lean-to against the side wall
      zinc(f, [-w / 2 - 0.8, 1.86, -0.3], [1.7, 0.04, 2.5], [0, 0, 0.24], '#b58e74')
      pole(f, -w / 2 - 1.55, -1.4, 1.62, 0.09)
      pole(f, -w / 2 - 1.55, 0.8, 1.62, 0.09)
      box(f, [-w / 2 - 0.75, 0.38, -0.5], [0.9, 0.06, 0.55], DARK)
      box(f, [-w / 2 - 0.75, 0.18, -0.5], [0.8, 0.36, 0.45], '#7d7468')
    }
  }

  /* ----- the checkpoint at the gate ----- */

  {
    // sentry booth: three plank walls, a half wall with the guard's window, a zinc roof
    const f = frame(SPOTS.booth[0], SPOTS.booth[1], Math.PI)
    box(f, [0, 0.05, 0], [1.75, 0.1, 1.75], DARK)
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(f, [sx * 0.8, 1.12, sz * 0.8], [0.1, 2.1, 0.1], DARK)
    box(f, [0, 1.12, -0.8], [1.6, 2.02, 0.05], PALE)
    box(f, [-0.8, 1.12, 0], [0.05, 2.02, 1.6], PALE)
    box(f, [0.8, 0.62, 0], [0.05, 1.02, 1.6], PALE)
    box(f, [0.35, 0.62, 0.8], [0.9, 1.02, 0.05], PALE)
    box(f, [0.8, 1.16, 0], [0.12, 0.05, 1.66], DARK)
    box(f, [0, 2.17, 0], [1.75, 0.08, 1.75], DARK)
    zinc(f, [0, 2.4, 0.1], [2.35, 0.04, 2.35], [0.14, 0, 0])
    crate(frame(SPOTS.booth[0] + 1.25, SPOTS.booth[1] + 1.3, 0.4), 0, 0, 0, 0.55, 0)
  }
  // sandbag post beside the road, open towards the village
  sandbags(SPOTS.sandbags[0], SPOTS.sandbags[1], 1.45, Math.PI * 0.62, Math.PI * 2.02, 4)
  // barbed wire coiled along the foot of the fence on both sides of the gate
  coils(VILLAGE.minX - 0.65, VILLAGE.gateZ + VILLAGE.gateHalf + 0.4, VILLAGE.minX - 0.65, VILLAGE.gateZ + 21)
  coils(VILLAGE.minX - 0.65, VILLAGE.gateZ - VILLAGE.gateHalf - 0.4, VILLAGE.minX - 0.65, VILLAGE.gateZ - 21)
  // what people arriving see first
  signPost(VILLAGE.minX - 2.7, VILLAGE.gateZ + 3.7, -Math.PI / 2, 'BERHENTI', 'STOP · 停', 1.5, '#a3261e', '#f4efe4')
  signPost(VILLAGE.minX - 2.7, VILLAGE.gateZ - 3.7, -Math.PI / 2, 'SEMUA ORANG DIPERIKSA', 'ALL PERSONS WILL BE SEARCHED', 2.3)
  noticeBoard(SPOTS.gateNotice, 0, 'curfew')
  // the post the boom rests on, and oil drums marking the lane
  L.pole.push({ p: [VILLAGE.minX + 0.5, 0.5, VILLAGE.gateZ - VILLAGE.gateHalf + 0.45], s: [0.12, 1, 0.12], c: DARK })
  L.drum.push({ p: [VILLAGE.minX + 0.9, 0.44, VILLAGE.gateZ + 3.4], c: '#a3352a' }, { p: [VILLAGE.minX + 0.9, 0.44, VILLAGE.gateZ - 3.5], c: '#d8d2c2' })

  /* ----- the ration centre ----- */

  {
    const { x, z, d } = PLACES.stall
    const f = frame(x, z, 0)
    const fz = d / 2
    zinc(f, [0, 2.3, fz + 0.85], [5.9, 0.04, 1.9], [0.2, 0, 0])
    pole(f, -2.6, fz + 1.6, 2.12, 0.1)
    pole(f, 2.6, fz + 1.6, 2.12, 0.1)
    box(f, [0, 1.03, fz + 0.05], [5.4, 0.06, 0.52])
    // beam scale on the counter
    pole(f, 1.2, fz + 0.05, 0.52, 0.05, '#4a4138', 1.06)
    box(f, [1.2, 1.58, fz + 0.05], [0.74, 0.03, 0.03], '#4a4138')
    box(f, [0.85, 1.3, fz + 0.05], [0.26, 0.02, 0.26], '#6d665c')
    box(f, [1.55, 1.3, fz + 0.05], [0.26, 0.02, 0.26], '#6d665c')
    box(f, [0.85, 1.44, fz + 0.05], [0.01, 0.28, 0.01], '#2e2a25')
    box(f, [1.55, 1.44, fz + 0.05], [0.01, 0.28, 0.01], '#2e2a25')
    lamps.push(f.at(0.5, 2.02, fz + 0.3))
    // the ration card being stamped, and the ink pad
    box(f, [0.12, 1.065, fz - 0.08], [0.2, 0.012, 0.28], '#e9e2cf', [0, 0.15, 0])
    box(f, [-0.22, 1.075, fz - 0.06], [0.14, 0.03, 0.1], '#6a1f1a')
    // rice in sacks behind the counter, one open on top of it
    sackPile(f, -1.4, -0.5, 8)
    sackPile(f, 1.5, -0.6, 6)
    L.sack.push({ p: f.at(-1.7, 1.24, fz), r: [0, 0.3, Math.PI / 2], s: [0.72, 1, 1] })
    basket(x - 3, z + fz + 0.75, 'roots')
    basket(x - 2.3, z + fz + 1.35, 'greens')
    basket(x - 3.5, z + fz + 1.5)
  }
  crates(SPOTS.rationCrates)
  barrels(SPOTS.rationBarrels)
  noticeBoard(SPOTS.rationNotice, 0, 'ration')

  /* ----- the rest of the village ----- */

  crates(SPOTS.shopCrates)
  barrels(SPOTS.shopBarrels)
  basket(PLACES.shop.x + 2.9, PLACES.shop.z - 2.7, 'greens')
  noticeBoard(SPOTS.villageNotice, Math.PI, 'village')
  SPOTS.benches.forEach(([x, z, yaw]) => bench(x, z, yaw))
  SPOTS.lamps.forEach(([x, z]) => lampPost(x, z))
  for (const [x, z, c] of [
    [122.4, 21.4, '#5a3a2a'],
    [150, 14.6, '#3f4a52'],
    [140.2, 0.4, '#5a3a2a'],
  ] as [number, number, string][])
    L.drum.push({ p: [x, 0.44, z], c })

  HOUSES.forEach((h, i) => trim(h.x, h.z, HOUSE_SIZE.w, HOUSE_SIZE.d, h.face, true, i))
  trim(PLACES.post.x, PLACES.post.z, PLACES.post.w, PLACES.post.d, 1, true, 5)
  trim(PLACES.school.x, PLACES.school.z, PLACES.school.w, PLACES.school.d, -1, true, 7)
  trim(PLACES.stall.x, PLACES.stall.z, PLACES.stall.w, PLACES.stall.d, 1, false, 0)
  trim(PLACES.shop.x, PLACES.shop.z, PLACES.shop.w, PLACES.shop.d, -1, false, 0)

  return { L, boards, signs, lamps }
}

const lathe = (profile: [number, number][], segments = 14) => new LatheGeometry(profile.map(([r, y]) => new Vector2(r, y)), segments)

/** `lit` turns the lamps on (from dusk); `night` adds the pools of light they throw on the road. */
export function VillageDressing({ night, lit }: { night: boolean; lit: boolean }) {
  const { L, boards, signs, lamps } = useMemo(build, [])

  const geo = useMemo(
    () => ({
      box: new BoxGeometry(1, 1, 1),
      pole: new CylinderGeometry(0.5, 0.5, 1, 8),
      sack: new CapsuleGeometry(0.2, 0.42, 4, 10),
      bag: new CapsuleGeometry(0.17, 0.3, 4, 8),
      barrel: lathe([
        [0, 0],
        [0.24, 0],
        [0.3, 0.24],
        [0.315, 0.45],
        [0.3, 0.66],
        [0.24, 0.9],
        [0, 0.9],
      ]),
      hoop: new TorusGeometry(0.5, 0.02, 5, 18),
      basket: lathe([
        [0, 0.02],
        [0.2, 0.02],
        [0.27, 0.16],
        [0.31, 0.3],
        [0.33, 0.31],
      ]),
      greens: new IcosahedronGeometry(0.5, 1),
      jar: lathe([
        [0, 0],
        [0.16, 0],
        [0.29, 0.22],
        [0.31, 0.42],
        [0.22, 0.6],
        [0.15, 0.68],
        [0.18, 0.73],
      ]),
      coil: new TorusGeometry(0.44, 0.011, 5, 16),
      drum: new CylinderGeometry(0.29, 0.29, 0.88, 14),
    }),
    [],
  )

  const mat = useMemo(
    () => ({
      planks: photoMaterial('weathered_brown_planks', 1, 1),
      zinc: photoMaterial('corrugated_iron', 1.5, 1, { rough: 0.6, metal: 0.35, twoSided: true }),
      timber: photoMaterial('bark_brown_02', 1, 2, { color: '#a89a88' }),
      sack: new MeshStandardMaterial({ map: burlapTex(), color: '#e2d6b6', roughness: 1 }),
      bag: new MeshStandardMaterial({ map: burlapTex(), color: '#9f9474', roughness: 1 }),
      barrel: photoMaterial('weathered_brown_planks', 3, 1, { color: '#a58768' }),
      iron: new MeshStandardMaterial({ color: '#2b2622', roughness: 0.6, metalness: 0.6 }),
      basket: new MeshStandardMaterial({ map: weaveTex(), roughness: 1, side: DoubleSide }),
      greens: new MeshStandardMaterial({ roughness: 1, flatShading: true }),
      jar: new MeshStandardMaterial({ color: '#5a3d2a', roughness: 0.45, side: DoubleSide }),
      wire: new MeshStandardMaterial({ color: '#3a3632', roughness: 0.7, metalness: 0.5 }),
      drum: new MeshStandardMaterial({ roughness: 0.7, metalness: 0.4 }),
    }),
    [],
  )

  return (
    <>
      <Batch geometry={geo.box} material={mat.planks} items={L.box} />
      <Batch geometry={geo.box} material={mat.zinc} items={L.zinc} />
      <Batch geometry={geo.pole} material={mat.timber} items={L.pole} />
      <Batch geometry={geo.sack} material={mat.sack} items={L.sack} />
      <Batch geometry={geo.bag} material={mat.bag} items={L.bag} />
      <Batch geometry={geo.barrel} material={mat.barrel} items={L.barrel} />
      <Batch geometry={geo.hoop} material={mat.iron} items={L.hoop} shadow={false} />
      <Batch geometry={geo.basket} material={mat.basket} items={L.basket} />
      <Batch geometry={geo.greens} material={mat.greens} items={L.greens} shadow={false} />
      <Batch geometry={geo.jar} material={mat.jar} items={L.jar} />
      <Batch geometry={geo.coil} material={mat.wire} items={L.coil} shadow={false} />
      <Batch geometry={geo.drum} material={mat.drum} items={L.drum} />

      {boards.map((b, i) => (
        <mesh key={`board${i}`} position={b.p} rotation-y={b.yaw}>
          <planeGeometry args={[1.66, 1.02]} />
          <meshStandardMaterial map={noticeTex(b.kind)} roughness={0.95} />
        </mesh>
      ))}
      {signs.map((s, i) => (
        <mesh key={`sign${i}`} position={s.p} rotation-y={s.yaw} castShadow>
          <boxGeometry args={[s.w, s.w / 4, 0.04]} />
          <meshStandardMaterial map={signTex(s.text, s.sub, s.bg, s.fg)} roughness={0.9} />
        </mesh>
      ))}
      {lamps.map((p, i) => (
        <group key={`lamp${i}`} position={p}>
          <mesh position-y={0.14}>
            <coneGeometry args={[0.2, 0.1, 10]} />
            <meshStandardMaterial color="#2e2a26" roughness={0.6} metalness={0.5} />
          </mesh>
          <mesh>
            <cylinderGeometry args={[0.07, 0.09, 0.2, 8]} />
            <meshStandardMaterial color="#d9cfb0" emissive="#ffcf7a" emissiveIntensity={lit ? 6 : 0} roughness={0.4} fog={!lit} />
          </mesh>
        </group>
      ))}
      {night && (
        <>
          <pointLight position={[lamps[3][0], 2.7, lamps[3][2]]} color="#ffc878" intensity={18} distance={15} decay={1.7} />
          <pointLight position={[lamps[6][0], 2.7, lamps[6][2]]} color="#ffc878" intensity={18} distance={15} decay={1.7} />
        </>
      )}
    </>
  )
}
