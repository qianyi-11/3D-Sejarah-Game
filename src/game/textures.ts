import {
  Cache,
  CanvasTexture,
  ClampToEdgeWrapping,
  DoubleSide,
  FrontSide,
  LinearFilter,
  MeshStandardMaterial,
  NoColorSpace,
  RepeatWrapping,
  SRGBColorSpace,
  TextureLoader,
  type Material,
  type Texture,
} from 'three'
import { dirtAt, forestAt } from './terrain'

/* Surfaces use photographed textures from Poly Haven (CC0), kept in public/textures.
   Leaves, fronds, wire and signs are painted in code on a canvas. */

export type Photo =
  | 'brown_mud_leaves_01'
  | 'red_laterite_soil_stones'
  | 'leafy_grass'
  | 'weathered_brown_planks'
  | 'corrugated_iron'
  | 'thatch_roof_angled'
  | 'bark_brown_02'

// the same image file is used at several tilings; fetch and decode each file only once
Cache.enabled = true
const loader = new TextureLoader()
const cache = new Map<string, Texture>()
function once<T extends Texture>(key: string, make: () => T): T {
  if (!cache.has(key)) cache.set(key, make())
  return cache.get(key) as T
}

/** A photographed texture (colour map or normal map), tiled `rx` by `ry` times across a surface. */
export function photo(name: Photo, kind: 'diff' | 'nor_gl' = 'diff', rx = 1, ry = 1): Texture {
  return once(`${name}:${kind}:${rx}:${ry}`, () => {
    const tex = loader.load(`${import.meta.env.BASE_URL}textures/${name}_${kind}.jpg`)
    tex.colorSpace = kind === 'diff' ? SRGBColorSpace : NoColorSpace
    tex.wrapS = tex.wrapT = RepeatWrapping
    tex.repeat.set(rx, ry)
    tex.anisotropy = 8
    return tex
  })
}

/** A standard material using a photographed texture, tiled `rx` by `ry` times across each face. */
export function photoMaterial(
  name: Photo,
  rx: number,
  ry: number,
  opts: { color?: string; rough?: number; metal?: number; twoSided?: boolean } = {},
) {
  const mat = new MeshStandardMaterial({
    map: photo(name, 'diff', rx, ry),
    normalMap: photo(name, 'nor_gl', rx, ry),
    roughness: opts.rough ?? 0.95,
    metalness: opts.metal ?? 0,
    side: opts.twoSided ? DoubleSide : FrontSide,
  })
  if (opts.color) mat.color.set(opts.color)
  return mat
}

function rng(seed: number) {
  let a = seed
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

type Draw = (ctx: CanvasRenderingContext2D, w: number, h: number, rnd: () => number) => void

function paint(w: number, h: number, seed: number, draw: Draw, repeat = false): CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')!
  draw(ctx, w, h, rng(seed))
  const tex = new CanvasTexture(canvas)
  tex.colorSpace = SRGBColorSpace
  tex.wrapS = tex.wrapT = repeat ? RepeatWrapping : ClampToEdgeWrapping
  tex.anisotropy = 8
  return tex
}

const pick = <T,>(list: T[], rnd: () => number) => list[Math.floor(rnd() * list.length)]

/** A spray of leaves on a transparent card; trees and bushes are built from thousands of these. */
export const leafCardTex = () =>
  once('leaves', () =>
    paint(256, 256, 7, (ctx, size, _h, rnd) => {
      const tones = ['#ffffff', '#e4efd2', '#c9dcae', '#f3f6dc', '#b4cd98', '#dbe8c0']
      for (let i = 0; i < 46; i++) {
        const ang = rnd() * Math.PI * 2
        const dist = Math.sqrt(rnd()) * size * 0.4
        const len = 20 + rnd() * 24
        ctx.save()
        ctx.translate(size / 2 + Math.cos(ang) * dist, size / 2 + Math.sin(ang) * dist)
        ctx.rotate(rnd() * Math.PI * 2)
        ctx.fillStyle = pick(tones, rnd)
        ctx.beginPath()
        ctx.ellipse(0, 0, len, len * 0.36, 0, 0, Math.PI * 2)
        ctx.fill()
        ctx.strokeStyle = 'rgba(70,95,45,0.55)'
        ctx.lineWidth = 1.2
        ctx.beginPath()
        ctx.moveTo(-len, 0)
        ctx.lineTo(len, 0)
        ctx.stroke()
        ctx.restore()
      }
    }),
  )

/** One coconut-palm frond: a rib with rows of narrow leaflets. The base of the frond is at the bottom. */
export const palmFrondTex = () =>
  once('frond', () =>
    paint(128, 512, 12, (ctx, w, h, rnd) => {
      const tones = ['#ffffff', '#dfeccb', '#c5d9a8', '#eef3d6']
      for (let i = 0; i < 64; i++) {
        const t = i / 63
        const y = h * (0.97 - t * 0.94)
        const reach = (w / 2 - 4) * Math.sin(Math.PI * (0.12 + t * 0.86)) ** 0.7
        for (const side of [-1, 1]) {
          ctx.strokeStyle = pick(tones, rnd)
          ctx.lineWidth = 3.4 + rnd() * 1.6
          ctx.lineCap = 'round'
          ctx.beginPath()
          ctx.moveTo(w / 2, y)
          ctx.quadraticCurveTo(w / 2 + side * reach * 0.6, y - 14, w / 2 + side * reach, y - 30 - rnd() * 14)
          ctx.stroke()
        }
      }
      ctx.strokeStyle = '#b9c79a'
      ctx.lineWidth = 5
      ctx.beginPath()
      ctx.moveTo(w / 2, h)
      ctx.lineTo(w / 2, 8)
      ctx.stroke()
    }),
  )

/** One banana leaf: a broad paddle with a pale midrib and a few wind-torn slits. */
export const bananaLeafTex = () =>
  once('banana', () =>
    paint(128, 384, 13, (ctx, w, h, rnd) => {
      ctx.fillStyle = '#eef4dc'
      ctx.beginPath()
      ctx.moveTo(w / 2, h)
      ctx.bezierCurveTo(w * 1.02, h * 0.82, w * 1.0, h * 0.2, w / 2, 4)
      ctx.bezierCurveTo(0, h * 0.2, -w * 0.02, h * 0.82, w / 2, h)
      ctx.fill()
      ctx.strokeStyle = 'rgba(120,150,80,0.5)'
      ctx.lineWidth = 1
      for (let i = 0; i < 46; i++) {
        const y = h * (0.06 + (i / 46) * 0.9)
        ctx.beginPath()
        ctx.moveTo(w / 2, y)
        ctx.lineTo(w * 0.02, y - 14)
        ctx.moveTo(w / 2, y)
        ctx.lineTo(w * 0.98, y - 14)
        ctx.stroke()
      }
      // torn slits
      ctx.globalCompositeOperation = 'destination-out'
      for (let i = 0; i < 9; i++) {
        const y = h * (0.15 + rnd() * 0.7)
        const side = rnd() > 0.5 ? 1 : -1
        ctx.beginPath()
        ctx.moveTo(w / 2 + side * w * 0.5, y - 16)
        ctx.lineTo(w / 2 + side * w * (0.12 + rnd() * 0.2), y)
        ctx.lineTo(w / 2 + side * w * 0.5, y - 10)
        ctx.fill()
      }
      ctx.globalCompositeOperation = 'source-over'
      ctx.strokeStyle = '#c9d6a2'
      ctx.lineWidth = 5
      ctx.beginPath()
      ctx.moveTo(w / 2, h)
      ctx.lineTo(w / 2, 6)
      ctx.stroke()
    }),
  )

/** A stretch of barbed-wire fence, tiled along the perimeter. */
export const wireTex = () =>
  once('wire', () =>
    paint(
      256,
      256,
      14,
      (ctx, w, h) => {
        ctx.lineCap = 'round'
        const strand = (y0: number, y1: number, width: number) => {
          ctx.strokeStyle = 'rgba(52,48,44,1)'
          ctx.lineWidth = width
          ctx.beginPath()
          ctx.moveTo(-4, y0)
          ctx.lineTo(w + 4, y1)
          ctx.stroke()
        }
        for (const y of [22, 68, 114, 160, 206, 244]) {
          strand(y, y, 3)
          for (let x = 14; x < w; x += 30) {
            ctx.strokeStyle = 'rgba(40,36,32,1)'
            ctx.lineWidth = 2.4
            ctx.beginPath()
            ctx.moveTo(x - 5, y - 6)
            ctx.lineTo(x + 5, y + 6)
            ctx.moveTo(x + 5, y - 6)
            ctx.lineTo(x - 5, y + 6)
            ctx.stroke()
          }
        }
        // diagonal bracing wires
        strand(22, 244, 2.2)
        strand(244, 22, 2.2)
      },
      true,
    ),
  )

/** A painted signboard. */
export function signTex(text: string, sub = '', bg = '#e9e1cc', fg = '#231f1a') {
  return once(`sign:${text}:${sub}:${bg}`, () =>
    paint(512, 128, 15, (ctx, w, h) => {
      ctx.fillStyle = bg
      ctx.fillRect(0, 0, w, h)
      ctx.strokeStyle = fg
      ctx.lineWidth = 8
      ctx.strokeRect(4, 4, w - 8, h - 8)
      ctx.fillStyle = fg
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.font = `bold ${sub ? 54 : 66}px Georgia, 'Noto Serif SC', 'Microsoft YaHei', serif`
      ctx.fillText(text, w / 2, sub ? h * 0.4 : h / 2, w - 40)
      if (sub) {
        ctx.font = `28px Georgia, 'Noto Serif SC', 'Microsoft YaHei', serif`
        ctx.fillText(sub, w / 2, h * 0.76, w - 40)
      }
      // weathering
      const g = ctx.createLinearGradient(0, 0, 0, h)
      g.addColorStop(0, 'rgba(90,70,40,0.05)')
      g.addColorStop(1, 'rgba(90,70,40,0.3)')
      ctx.fillStyle = g
      ctx.fillRect(0, 0, w, h)
    }),
  )
}

/** What is pinned to each notice board. Notices of the time were printed in several languages. */
const NOTICES: Record<string, [string, string, string][]> = {
  curfew: [
    ['NOTIS · NOTICE · 通告', 'PERINTAH BERKURUNG', 'CURFEW · 戒嚴'],
    ['KAD PENGENALAN', 'MESTI DIBAWA', 'CARRY YOUR IDENTITY CARD'],
    ['SEMUA ORANG', 'AKAN DIPERIKSA', 'ALL PERSONS WILL BE SEARCHED'],
  ],
  ration: [
    ['CATUAN BERAS', 'RICE RATION', '米糧配給'],
    ['TUNJUKKAN KAD', 'SHOW YOUR CARD', '出示身份證'],
    ['TIADA MAKANAN', 'KELUAR PAGAR', 'NO FOOD BEYOND THE FENCE'],
  ],
  village: [
    ['PENGUMUMAN', 'ANNOUNCEMENT', '佈告'],
    ['SEKOLAH', 'KLINIK', 'BEKALAN AIR'],
    ['HOME GUARD', 'SUKARELAWAN', 'DIPERLUKAN'],
  ],
}
/**
 * A paper map of the Malay Peninsula with pencilled marks, for the planning table.
 * The outline is a rough sketch for set dressing, not a survey.
 */
export function mapTex() {
  return once('map', () =>
    paint(512, 360, 23, (ctx, w, h, rnd) => {
      ctx.fillStyle = '#e4d8b6'
      ctx.fillRect(0, 0, w, h)
      for (let i = 0; i < 900; i++) {
        ctx.fillStyle = rnd() > 0.5 ? 'rgba(120,96,58,0.07)' : 'rgba(255,250,230,0.09)'
        ctx.fillRect(rnd() * w, rnd() * h, 2 + rnd() * 5, 2 + rnd() * 5)
      }
      // the sea, then the land
      ctx.fillStyle = 'rgba(126,160,170,0.32)'
      ctx.fillRect(14, 14, w - 28, h - 28)
      const coast: [number, number][] = [
        [222, 24], [208, 62], [200, 96], [210, 146], [230, 200], [258, 252], [292, 296], [322, 326],
        [340, 298], [333, 232], [320, 172], [308, 112], [284, 52], [256, 36], [238, 20],
      ]
      ctx.beginPath()
      coast.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)))
      ctx.closePath()
      ctx.fillStyle = '#d9c898'
      ctx.fill()
      ctx.lineWidth = 2.5
      ctx.strokeStyle = '#4a3b26'
      ctx.stroke()
      // the forested spine of the peninsula
      ctx.fillStyle = 'rgba(86,112,70,0.45)'
      ctx.beginPath()
      ctx.ellipse(272, 150, 26, 96, -0.22, 0, Math.PI * 2)
      ctx.fill()
      // grid lines and folds
      ctx.strokeStyle = 'rgba(60,48,30,0.22)'
      ctx.lineWidth = 1
      for (let x = 64; x < w; x += 64) {
        ctx.beginPath()
        ctx.moveTo(x, 14)
        ctx.lineTo(x, h - 14)
        ctx.stroke()
      }
      for (let y = 60; y < h; y += 60) {
        ctx.beginPath()
        ctx.moveTo(14, y)
        ctx.lineTo(w - 14, y)
        ctx.stroke()
      }
      ctx.strokeStyle = 'rgba(70,52,30,0.35)'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.moveTo(w / 2, 0)
      ctx.lineTo(w / 2, h)
      ctx.moveTo(0, h / 2)
      ctx.lineTo(w, h / 2)
      ctx.stroke()
      // pencilled marks where settlements are planned
      for (const [x, y] of [[226, 110], [240, 168], [262, 214], [290, 262], [312, 240], [300, 190], [318, 292], [250, 80]]) {
        ctx.strokeStyle = '#a3261c'
        ctx.lineWidth = 2.5
        ctx.beginPath()
        ctx.arc(x, y, 6, 0, Math.PI * 2)
        ctx.stroke()
        ctx.fillStyle = '#a3261c'
        ctx.fillRect(x - 1.5, y - 1.5, 3, 3)
      }
      ctx.fillStyle = '#3a2d1c'
      ctx.font = 'bold 30px Georgia, serif'
      ctx.fillText('MALAYA', 34, 62)
      ctx.font = '18px Georgia, serif'
      ctx.fillText('1950', 36, 88)
      // compass rose
      ctx.strokeStyle = '#3a2d1c'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.moveTo(440, 300)
      ctx.lineTo(440, 250)
      ctx.moveTo(418, 276)
      ctx.lineTo(462, 276)
      ctx.stroke()
      ctx.font = 'bold 16px Georgia, serif'
      ctx.fillText('N', 434, 244)
      ctx.strokeStyle = '#3a2d1c'
      ctx.lineWidth = 3
      ctx.strokeRect(14, 14, w - 28, h - 28)
    }),
  )
}

/** A family's ration card: a printed form with a row of weekly boxes. Seen close up when it is stamped. */
export function rationCardTex() {
  return once('rationcard', () =>
    paint(400, 560, 31, (ctx, w, h, rnd) => {
      ctx.fillStyle = '#eee5cc'
      ctx.fillRect(0, 0, w, h)
      for (let i = 0; i < 700; i++) {
        ctx.fillStyle = rnd() > 0.5 ? 'rgba(120,96,58,0.06)' : 'rgba(255,252,238,0.1)'
        ctx.fillRect(rnd() * w, rnd() * h, 2 + rnd() * 5, 2 + rnd() * 5)
      }
      const ink = '#2f2a24'
      ctx.strokeStyle = ink
      ctx.fillStyle = ink
      ctx.lineWidth = 3
      ctx.strokeRect(14, 14, w - 28, h - 28)
      ctx.textAlign = 'center'
      ctx.font = 'bold 34px Georgia, serif'
      ctx.fillText('KAD CATUAN', w / 2, 62)
      ctx.font = '17px Georgia, serif'
      ctx.fillText('RATION CARD', w / 2, 86)
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.moveTo(34, 100)
      ctx.lineTo(w - 34, 100)
      ctx.stroke()
      // the family's details, filled in by hand
      ctx.textAlign = 'left'
      const rows = ['Nama ketua keluarga', 'No. rumah', 'Bilangan ahli keluarga']
      rows.forEach((label, i) => {
        const y = 134 + i * 44
        ctx.fillStyle = ink
        ctx.font = '14px Georgia, serif'
        ctx.fillText(label, 34, y)
        ctx.lineWidth = 1
        ctx.beginPath()
        ctx.moveTo(34, y + 16)
        ctx.lineTo(w - 34, y + 16)
        ctx.stroke()
        // a scribble standing in for handwriting
        ctx.strokeStyle = '#27356b'
        ctx.lineWidth = 1.6
        ctx.beginPath()
        let x = 200 + rnd() * 10
        ctx.moveTo(x, y + 8)
        const end = x + 60 + rnd() * 80
        while (x < end) {
          x += 5 + rnd() * 6
          ctx.lineTo(x, y + 2 + rnd() * 10)
        }
        ctx.stroke()
        ctx.strokeStyle = ink
      })
      // one box a week for the rice ration
      ctx.fillStyle = ink
      ctx.font = 'bold 15px Georgia, serif'
      ctx.fillText('CATUAN BERAS MINGGUAN', 34, 284)
      ctx.lineWidth = 1.5
      for (let r = 0; r < 2; r++) {
        for (let c = 0; c < 4; c++) {
          const x = 34 + c * 83
          const y = 298 + r * 112
          ctx.strokeRect(x, y, 83, 112)
          ctx.font = '12px Georgia, serif'
          ctx.fillText(`Minggu ${r * 4 + c + 1}`, x + 7, y + 17)
        }
      }
      ctx.font = '11px Georgia, serif'
      ctx.textAlign = 'center'
      ctx.fillText('Kad ini mesti ditunjukkan setiap kali mengambil catuan.', w / 2, h - 28)
    }),
  )
}

/** The red mark a rubber stamp leaves on the ration card, with the gaps of a hand-inked impression. */
export function stampMarkTex() {
  return once('stampmark', () =>
    paint(320, 150, 37, (ctx, w, h, rnd) => {
      ctx.clearRect(0, 0, w, h)
      const red = '#b3261c'
      ctx.strokeStyle = red
      ctx.fillStyle = red
      ctx.lineWidth = 7
      ctx.strokeRect(10, 10, w - 20, h - 20)
      ctx.lineWidth = 2
      ctx.strokeRect(22, 22, w - 44, h - 44)
      ctx.textAlign = 'center'
      ctx.font = 'bold 40px Arial, sans-serif'
      ctx.fillText('CATUAN', w / 2, 72)
      ctx.font = 'bold 24px Arial, sans-serif'
      ctx.fillText('DIKELUARKAN', w / 2, 104)
      ctx.font = 'bold 15px Arial, sans-serif'
      ctx.fillText('KAMPUNG BARU · 1950', w / 2, 124)
      // where the ink did not take
      ctx.globalCompositeOperation = 'destination-out'
      for (let i = 0; i < 260; i++) {
        ctx.fillStyle = `rgba(0,0,0,${0.25 + rnd() * 0.6})`
        ctx.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 4, 1 + rnd() * 2.5)
      }
      ctx.globalCompositeOperation = 'source-over'
    }),
  )
}

export type NoticeKind = 'curfew' | 'ration' | 'village'

/** A wooden board with three weathered paper notices pinned to it. */
export function noticeTex(kind: NoticeKind) {
  return once(`notice:${kind}`, () =>
    paint(512, 320, 16, (ctx, w, h, rnd) => {
      ctx.fillStyle = '#6a513a'
      ctx.fillRect(0, 0, w, h)
      for (let i = 0; i < 60; i++) {
        ctx.strokeStyle = rnd() > 0.5 ? 'rgba(40,26,14,0.35)' : 'rgba(170,135,95,0.25)'
        ctx.lineWidth = 1 + rnd() * 2
        const y = rnd() * h
        ctx.beginPath()
        ctx.moveTo(0, y)
        ctx.lineTo(w, y + rnd() * 8 - 4)
        ctx.stroke()
      }
      NOTICES[kind].forEach((lines, i) => {
        const pw = 148
        const ph = 210 - (i % 2) * 34
        ctx.save()
        ctx.translate(20 + i * 162 + pw / 2, 40 + (i % 2) * 22 + ph / 2)
        ctx.rotate((rnd() - 0.5) * 0.09)
        ctx.fillStyle = ['#e7dfc8', '#ddd3b6', '#ece6d4'][i]
        ctx.fillRect(-pw / 2, -ph / 2, pw, ph)
        ctx.fillStyle = '#2a241c'
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        lines.forEach((line, k) => {
          ctx.font = `${k === 0 ? 'bold 17' : '15'}px Georgia, 'Noto Serif SC', 'Microsoft YaHei', serif`
          ctx.fillText(line, 0, -ph / 2 + 34 + k * 30, pw - 14)
        })
        // lines of small print
        ctx.fillStyle = 'rgba(42,36,28,0.45)'
        for (let k = 0; k < 5; k++) ctx.fillRect(-pw / 2 + 14, -ph / 2 + 124 + k * 14, pw - 28 - (k === 4 ? 40 : 0), 3)
        // the pin
        ctx.fillStyle = '#7a2a22'
        ctx.beginPath()
        ctx.arc(0, -ph / 2 + 9, 4, 0, Math.PI * 2)
        ctx.fill()
        ctx.restore()
      })
    }),
  )
}

/** Woven rattan, for baskets. */
export const weaveTex = () =>
  once('weave', () =>
    paint(
      128,
      128,
      17,
      (ctx, w, h, rnd) => {
        ctx.fillStyle = '#a8895a'
        ctx.fillRect(0, 0, w, h)
        const step = 16
        for (let y = 0; y < h; y += step) {
          for (let x = 0; x < w; x += step) {
            const over = ((x + y) / step) % 2 === 0
            ctx.fillStyle = over ? `rgb(${186 + rnd() * 20}, ${152 + rnd() * 18}, ${100 + rnd() * 16})` : `rgb(${128 + rnd() * 16}, ${100 + rnd() * 14}, ${62 + rnd() * 12})`
            ctx.fillRect(x + 1, y + 1, step - 2, step - 2)
          }
        }
      },
      true,
    ),
  )

/** Coarse jute cloth, for sacks and sandbags. */
export const burlapTex = () =>
  once('burlap', () =>
    paint(
      128,
      128,
      18,
      (ctx, w, h, rnd) => {
        ctx.fillStyle = '#b9a67c'
        ctx.fillRect(0, 0, w, h)
        for (let i = 0; i < w; i += 3) {
          ctx.fillStyle = `rgba(${90 + rnd() * 50}, ${74 + rnd() * 40}, ${44 + rnd() * 30}, 0.35)`
          ctx.fillRect(i, 0, 1, h)
          ctx.fillRect(0, i, w, 1)
        }
        for (let i = 0; i < 500; i++) {
          ctx.fillStyle = rnd() > 0.5 ? 'rgba(235,222,188,0.3)' : 'rgba(70,56,34,0.3)'
          ctx.fillRect(rnd() * w, rnd() * h, 2, 2)
        }
      },
      true,
    ),
  )

export const cloudTex = () =>
  once('cloud', () =>
    paint(256, 256, 8, (ctx, size, _h, rnd) => {
      for (let i = 0; i < 46; i++) {
        const x = size * (0.16 + rnd() * 0.68)
        const y = size * (0.42 + rnd() * 0.24) - Math.sin((x / size) * Math.PI) * size * 0.12
        const r = size * (0.07 + rnd() * 0.13)
        const g = ctx.createRadialGradient(x, y, 0, x, y, r)
        g.addColorStop(0, 'rgba(255,255,255,0.5)')
        g.addColorStop(1, 'rgba(255,255,255,0)')
        ctx.fillStyle = g
        ctx.fillRect(x - r, y - r, r * 2, r * 2)
      }
    }),
  )

/** The ground-cover map: world size it spans (metres) and where its middle sits. */
export const MASK = { world: 400, cx: 75, cz: 5, px: 768 }

/** Red channel: bare earth. Green channel: jungle floor. Everything else is grass. */
export const groundMaskTex = () =>
  once('mask', () => {
    const size = MASK.px
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = size
    const ctx = canvas.getContext('2d')!
    const img = ctx.createImageData(size, size)
    for (let j = 0; j < size; j++) {
      for (let i = 0; i < size; i++) {
        const x = MASK.cx + ((i + 0.5) / size - 0.5) * MASK.world
        const z = MASK.cz + ((j + 0.5) / size - 0.5) * MASK.world
        const k = (j * size + i) * 4
        img.data[k] = Math.round(Math.min(1, dirtAt(x, z)) * 255)
        img.data[k + 1] = forestAt(x, z) > 0 ? 255 : 0
        img.data[k + 3] = 255
      }
    }
    ctx.putImageData(img, 0, 0)
    const tex = new CanvasTexture(canvas)
    tex.colorSpace = NoColorSpace
    tex.flipY = false
    tex.wrapS = tex.wrapT = ClampToEdgeWrapping
    tex.minFilter = tex.magFilter = LinearFilter
    tex.generateMipmaps = false
    return tex
  })

/**
 * Lights a thin, two-sided surface (grass, leaves) as if it faced the sky, so the back of a blade
 * is not black. `key` must be unique per variant because three.js caches compiled shaders.
 */
export function litFromAbove<T extends Material>(
  mat: T,
  key: string,
  patchVertex?: (src: string) => string,
  uniforms?: Record<string, { value: unknown }>,
): T {
  mat.onBeforeCompile = (shader) => {
    if (uniforms) Object.assign(shader.uniforms, uniforms)
    let vs = shader.vertexShader.replace(
      '#include <defaultnormal_vertex>',
      '#include <defaultnormal_vertex>\ntransformedNormal = normalize(normalMatrix * vec3(0.2, 1.0, 0.15));',
    )
    if (patchVertex) vs = patchVertex(vs)
    shader.vertexShader = vs
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_begin>',
      'float faceDirection = 1.0;\nvec3 normal = normalize(vNormal);\nvec3 nonPerturbedNormal = normal;',
    )
  }
  mat.customProgramCacheKey = () => key
  return mat
}
