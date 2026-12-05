import { useFrame } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef } from 'react'
import { DoubleSide, MeshBasicMaterial, MeshStandardMaterial, Object3D, Shape, type Group, type InstancedMesh, type SpotLight } from 'three'
import { FAMILY_HOUSE, HOUSE_SIZE, HOUSES, PLACES, VILLAGE, type HouseDef } from './layout'
import { VegetablePatch } from './models'
import { photoMaterial, signTex, wireTex } from './textures'

/* The New Village: plank houses under zinc and attap roofs, ringed with barbed wire. */

function useMaterials() {
  return useMemo(
    () => ({
      wallWide: photoMaterial('weathered_brown_planks', 2.4, 1.15),
      wallSide: photoMaterial('weathered_brown_planks', 2, 1.15, { twoSided: true }),
      wallPale: photoMaterial('weathered_brown_planks', 2.4, 1.15, { color: '#d9cdb8' }),
      door: photoMaterial('weathered_brown_planks', 0.5, 1, { color: '#6f5d4c' }),
      zinc: photoMaterial('corrugated_iron', 3, 1.6, { rough: 0.6, metal: 0.35, twoSided: true }),
      zincRust: photoMaterial('corrugated_iron', 3, 1.6, { rough: 0.75, metal: 0.2, twoSided: true, color: '#c79a7c' }),
      thatch: photoMaterial('thatch_roof_angled', 3, 1.6, { twoSided: true, color: '#b9ab8e' }),
      timber: photoMaterial('bark_brown_02', 1, 2, { color: '#9a8c7c' }),
      plank: photoMaterial('weathered_brown_planks', 1, 0.4),
      sack: new MeshStandardMaterial({ color: '#cdbf9a', roughness: 1 }),
      sandbag: new MeshStandardMaterial({ color: '#9a8f6f', roughness: 1 }),
      dark: new MeshStandardMaterial({ color: '#1b1612', roughness: 0.9 }),
      metal: new MeshStandardMaterial({ color: '#4a4f52', roughness: 0.5, metalness: 0.7 }),
      stone: new MeshStandardMaterial({ color: '#8c877c', roughness: 1 }),
    }),
    [],
  )
}
type Mats = ReturnType<typeof useMaterials>

const WALL = 2.35
const RISE = 1.15

function gableShape(d: number, rise: number) {
  const s = new Shape()
  s.moveTo(-d / 2, 0)
  s.lineTo(d / 2, 0)
  s.lineTo(0, rise)
  s.closePath()
  return s
}

/** A gabled hut. `open` leaves the front wall off above a low counter (shops, the ration stall). */
function Hut({
  x,
  z,
  w,
  d,
  face,
  roof,
  mats,
  lit,
  open,
  wall,
}: {
  x: number
  z: number
  w: number
  d: number
  face: 1 | -1
  roof: 'zinc' | 'rust' | 'thatch'
  mats: Mats
  lit?: boolean
  open?: boolean
  wall?: MeshStandardMaterial
}) {
  const pitch = Math.atan2(RISE, d / 2)
  const slope = (d / 2 + 0.55) / Math.cos(pitch)
  const gable = useMemo(() => gableShape(d, RISE), [d])
  const roofMat = roof === 'zinc' ? mats.zinc : roof === 'rust' ? mats.zincRust : mats.thatch
  const front = wall ?? mats.wallWide
  return (
    <group position={[x, 0, z]} rotation-y={face === 1 ? 0 : Math.PI}>
      {/* in this group the front of the hut faces +z */}
      <mesh position={[0, 0.06, 0]} material={mats.stone} receiveShadow>
        <boxGeometry args={[w + 0.3, 0.12, d + 0.3]} />
      </mesh>
      <mesh position={[0, WALL / 2 + 0.1, -d / 2]} material={front} castShadow receiveShadow>
        <boxGeometry args={[w, WALL, 0.08]} />
      </mesh>
      {open ? (
        <mesh position={[0, 0.55, d / 2]} material={front} castShadow receiveShadow>
          <boxGeometry args={[w, 0.9, 0.1]} />
        </mesh>
      ) : (
        <mesh position={[0, WALL / 2 + 0.1, d / 2]} material={front} castShadow receiveShadow>
          <boxGeometry args={[w, WALL, 0.08]} />
        </mesh>
      )}
      {[w / 2, -w / 2].map((wx) => (
        <group key={wx}>
          <mesh position={[wx, WALL / 2 + 0.1, 0]} rotation-y={Math.PI / 2} material={mats.wallSide} castShadow receiveShadow>
            <boxGeometry args={[d, WALL, 0.08]} />
          </mesh>
          <mesh position={[wx, WALL + 0.1, 0]} rotation-y={Math.PI / 2} material={mats.wallSide} castShadow>
            <shapeGeometry args={[gable]} />
          </mesh>
        </group>
      ))}
      {[1, -1].map((s) => (
        <mesh
          key={s}
          position={[0, WALL + 0.1 + RISE - (Math.sin(pitch) * slope) / 2 + 0.05, (s * Math.cos(pitch) * slope) / 2]}
          rotation-x={s * pitch}
          material={roofMat}
          castShadow
          receiveShadow
        >
          <boxGeometry args={[w + 0.8, roof === 'thatch' ? 0.12 : 0.04, slope]} />
        </mesh>
      ))}
      {!open && (
        <>
          <mesh position={[0.6, 1.05, d / 2 + 0.05]} material={mats.door}>
            <boxGeometry args={[0.9, 1.9, 0.05]} />
          </mesh>
          <mesh position={[-1.25, 1.45, d / 2 + 0.05]}>
            <boxGeometry args={[0.85, 0.75, 0.04]} />
            <meshStandardMaterial color="#1d1610" emissive="#ffb24d" emissiveIntensity={lit ? 2.2 : 0} roughness={0.9} />
          </mesh>
          <mesh position={[-1.84, 1.45, d / 2 + 0.07]} material={mats.door}>
            <boxGeometry args={[0.3, 0.8, 0.04]} />
          </mesh>
        </>
      )}
    </group>
  )
}

function Sign({ text, sub, x, y, z, w = 2.4, rot = 0 }: { text: string; sub?: string; x: number; y: number; z: number; w?: number; rot?: number }) {
  const map = useMemo(() => signTex(text, sub), [text, sub])
  return (
    <mesh position={[x, y, z]} rotation-y={rot}>
      <boxGeometry args={[w, w / 4, 0.05]} />
      <meshStandardMaterial map={map} roughness={0.9} />
    </mesh>
  )
}

/* ---------- the fence, the gate and the watchtowers ---------- */

function Fence({ mats }: { mats: Mats }) {
  const v = VILLAGE
  const H = 2.3
  const posts = useMemo(() => {
    const list: [number, number][] = []
    const add = (x0: number, z0: number, x1: number, z1: number) => {
      const len = Math.hypot(x1 - x0, z1 - z0)
      const n = Math.max(1, Math.round(len / 3.5))
      for (let i = 0; i <= n; i++) list.push([x0 + ((x1 - x0) * i) / n, z0 + ((z1 - z0) * i) / n])
    }
    add(v.minX, v.minZ, v.maxX, v.minZ)
    add(v.maxX, v.minZ, v.maxX, v.maxZ)
    add(v.maxX, v.maxZ, v.minX, v.maxZ)
    add(v.minX, v.maxZ, v.minX, v.gateZ + v.gateHalf)
    add(v.minX, v.gateZ - v.gateHalf, v.minX, v.minZ)
    return list
  }, [v])
  const ref = useRef<InstancedMesh>(null!)
  useLayoutEffect(() => {
    const o = new Object3D()
    posts.forEach(([x, z], i) => {
      o.position.set(x, H / 2, z)
      o.rotation.set(0, i * 1.7, 0)
      o.updateMatrix()
      ref.current.setMatrixAt(i, o.matrix)
    })
    ref.current.instanceMatrix.needsUpdate = true
  }, [posts])

  // Each straight run of wire, plus a band along its top that leans outwards. The runs are drawn
  // clockwise round the village, which puts the outside on each run's local -z.
  const runs = useMemo(() => {
    const wire = (len: number, v0: number) => {
      const map = wireTex().clone()
      map.repeat.set(len / 2.3, v0)
      map.needsUpdate = true
      return new MeshBasicMaterial({ map, alphaTest: 0.4, side: DoubleSide, color: '#8a8580' })
    }
    const spans: [number, number, number, number][] = [
      [v.minX, v.minZ, v.maxX, v.minZ],
      [v.maxX, v.minZ, v.maxX, v.maxZ],
      [v.maxX, v.maxZ, v.minX, v.maxZ],
      [v.minX, v.maxZ, v.minX, v.gateZ + v.gateHalf],
      [v.minX, v.gateZ - v.gateHalf, v.minX, v.minZ],
    ]
    return spans.map(([x0, z0, x1, z1]) => {
      const len = Math.hypot(x1 - x0, z1 - z0)
      return { x: (x0 + x1) / 2, z: (z0 + z1) / 2, yaw: -Math.atan2(z1 - z0, x1 - x0), len, main: wire(len, 1), top: wire(len, 0.3) }
    })
  }, [v])

  return (
    <>
      <instancedMesh ref={ref} args={[undefined, undefined, posts.length]} material={mats.timber} castShadow frustumCulled={false}>
        <cylinderGeometry args={[0.07, 0.09, H, 7]} />
      </instancedMesh>
      {runs.map((r, i) => (
        <group key={i} position={[r.x, 0, r.z]} rotation-y={r.yaw}>
          <mesh position-y={H / 2} material={r.main}>
            <planeGeometry args={[r.len, H]} />
          </mesh>
          <mesh position={[0, H + 0.24, -0.24]} rotation-x={-0.8} material={r.top}>
            <planeGeometry args={[r.len, 0.7]} />
          </mesh>
        </group>
      ))}
    </>
  )
}

function Gate({ mats, open, sign }: { mats: Mats; open: boolean; sign: string }) {
  const v = VILLAGE
  const boom = useRef<Group>(null!)
  useFrame((_, dt) => {
    const goal = open ? 1.25 : 0
    boom.current.rotation.x += (goal - boom.current.rotation.x) * Math.min(1, dt * 2.5)
  })
  return (
    <group position={[v.minX, 0, v.gateZ]}>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[0, 1.9, s * v.gateHalf]} material={mats.timber} castShadow>
          <cylinderGeometry args={[0.13, 0.16, 3.8, 9]} />
        </mesh>
      ))}
      <mesh position={[0, 3.6, 0]} rotation-x={Math.PI / 2} material={mats.timber} castShadow>
        <cylinderGeometry args={[0.1, 0.1, v.gateHalf * 2 + 0.6, 8]} />
      </mesh>
      <Sign text={sign} x={-0.12} y={3.15} z={0} w={3.4} rot={-Math.PI / 2} />
      <Sign text={sign} x={0.12} y={3.15} z={0} w={3.4} rot={Math.PI / 2} />
      {/* the boom swings up from the south post */}
      <group ref={boom} position={[0.5, 1.05, v.gateHalf - 0.3]}>
        <mesh position={[0, 0, -(v.gateHalf - 0.3)]} rotation-x={Math.PI / 2} castShadow>
          <cylinderGeometry args={[0.055, 0.055, v.gateHalf * 2 - 0.4, 8]} />
          <meshStandardMaterial color="#b9342a" roughness={0.6} />
        </mesh>
        {[-1.2, -2.6, -4].map((bz) => (
          <mesh key={bz} position={[0, 0, bz]} rotation-x={Math.PI / 2}>
            <cylinderGeometry args={[0.058, 0.058, 0.5, 8]} />
            <meshStandardMaterial color="#ece6d6" roughness={0.6} />
          </mesh>
        ))}
      </group>
      {/* sentry hut and sandbags just inside */}
      <group position={[2.2, 0, 4.6]}>
        <mesh position-y={1.1} material={mats.wallPale} castShadow>
          <boxGeometry args={[1.3, 2.2, 1.3]} />
        </mesh>
        <mesh position-y={2.32} rotation-z={0.12} material={mats.zinc} castShadow>
          <boxGeometry args={[1.7, 0.04, 1.7]} />
        </mesh>
      </group>
      {[0, 1, 2].map((row) =>
        Array.from({ length: 5 - row }, (_, i) => (
          <mesh
            key={`${row}-${i}`}
            position={[1.1, 0.14 + row * 0.24, -5.6 + i * 0.62 + row * 0.31]}
            rotation-x={Math.PI / 2}
            scale={[1, 1, 0.6]}
            material={mats.sandbag}
            castShadow
          >
            <capsuleGeometry args={[0.17, 0.3, 4, 8]} />
          </mesh>
        )),
      )}
    </group>
  )
}

function Watchtower({ x, z, mats, night, sweep }: { x: number; z: number; mats: Mats; night: boolean; sweep: number }) {
  const lamp = useRef<SpotLight | null>(null)
  const aim = useRef<Group>(null)
  useFrame(({ clock }) => {
    if (!night || !lamp.current || !aim.current) return
    const a = clock.elapsedTime * 0.5 + sweep
    aim.current.position.set(Math.cos(a) * 16, -6.4, Math.sin(a * 0.8) * 14 + 4)
    lamp.current.target.updateMatrixWorld()
  })
  const TOP = 6
  const corners: [number, number][] = [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ]
  return (
    <group position={[x, 0, z]}>
      {corners.map(([sx, sz]) => (
        <mesh key={`${sx},${sz}`} position={[sx * 1.05, TOP / 2, sz * 1.05]} rotation={[sz * -0.05, 0, sx * 0.05]} material={mats.timber} castShadow>
          <cylinderGeometry args={[0.09, 0.12, TOP + 0.2, 7]} />
        </mesh>
      ))}
      {[1.6, 3.6].map((y) =>
        [0, 1, 2, 3].map((side) => (
          <mesh
            key={`${y}-${side}`}
            position={[Math.sin((side * Math.PI) / 2) * 1.02, y, Math.cos((side * Math.PI) / 2) * 1.02]}
            rotation={[0, (side * Math.PI) / 2, 0.75]}
            material={mats.timber}
          >
            <cylinderGeometry args={[0.04, 0.04, 2.9, 6]} />
          </mesh>
        )),
      )}
      <mesh position-y={TOP} material={mats.plank} castShadow receiveShadow>
        <boxGeometry args={[2.7, 0.1, 2.7]} />
      </mesh>
      {[0, 1, 2, 3].map((side) => (
        <mesh
          key={side}
          position={[Math.sin((side * Math.PI) / 2) * 1.32, TOP + 0.55, Math.cos((side * Math.PI) / 2) * 1.32]}
          rotation-y={(side * Math.PI) / 2}
          material={mats.wallPale}
          castShadow
        >
          <boxGeometry args={[2.7, 1, 0.06]} />
        </mesh>
      ))}
      {corners.map(([sx, sz]) => (
        <mesh key={`r${sx},${sz}`} position={[sx * 1.28, TOP + 1.1, sz * 1.28]} material={mats.timber}>
          <cylinderGeometry args={[0.05, 0.05, 2.2, 6]} />
        </mesh>
      ))}
      <mesh position-y={TOP + 2.45} rotation-y={Math.PI / 4} material={mats.zincRust} castShadow>
        <coneGeometry args={[2.4, 0.9, 4]} />
      </mesh>
      {/* ladder */}
      <mesh position={[0, TOP / 2, 1.5]} rotation-x={0.12} material={mats.timber}>
        <boxGeometry args={[0.5, TOP + 0.4, 0.06]} />
      </mesh>
      {/* searchlight */}
      <mesh position={[0.9, TOP + 1.2, 0.9]}>
        <cylinderGeometry args={[0.22, 0.16, 0.3, 12]} />
        <meshStandardMaterial color="#2a2a2a" emissive="#fff3c8" emissiveIntensity={night ? 4 : 0} roughness={0.4} />
      </mesh>
      {night && (
        <group position={[0.9, TOP + 1.2, 0.9]}>
          <group ref={aim} />
          <spotLight
            ref={(l) => {
              lamp.current = l
              if (l && aim.current) l.target = aim.current
            }}
            color="#fff1c4"
            intensity={900}
            distance={60}
            angle={0.2}
            penumbra={0.5}
            decay={1.6}
          />
        </group>
      )}
    </group>
  )
}

/* ---------- the places people gather ---------- */

function Sacks({ x, z, mats, n = 5 }: { x: number; z: number; mats: Mats; n?: number }) {
  return (
    <group position={[x, 0, z]}>
      {Array.from({ length: n }, (_, i) => (
        <mesh key={i} position={[(i % 3) * 0.52 - 0.5, 0.16 + Math.floor(i / 3) * 0.3, (i % 2) * 0.12]} rotation-z={Math.PI / 2} rotation-y={i * 0.3} scale={[0.75, 1, 1]} material={mats.sack} castShadow>
          <capsuleGeometry args={[0.2, 0.42, 4, 10]} />
        </mesh>
      ))}
    </group>
  )
}

function Table({ x, z, w = 1.4, mats }: { x: number; z: number; w?: number; mats: Mats }) {
  return (
    <group position={[x, 0, z]}>
      <mesh position-y={0.76} material={mats.plank} castShadow receiveShadow>
        <boxGeometry args={[w, 0.05, 0.7]} />
      </mesh>
      {[-1, 1].map((sx) =>
        [-1, 1].map((sz) => (
          <mesh key={`${sx}${sz}`} position={[(sx * (w - 0.14)) / 2, 0.38, sz * 0.28]} material={mats.timber}>
            <boxGeometry args={[0.06, 0.76, 0.06]} />
          </mesh>
        )),
      )}
    </group>
  )
}

function Places({ mats, night, year }: { mats: Mats; night: boolean; year: string }) {
  const { post, stall, shop, school, well } = PLACES
  return (
    <>
      {/* police post: where every family is registered */}
      <Hut x={post.x} z={post.z} w={post.w} d={post.d} face={1} roof="zinc" mats={mats} wall={mats.wallPale} lit={night} />
      <Sign text="POLIS" sub="PENDAFTARAN" x={post.x} y={2.75} z={post.z + post.d / 2 + 0.12} w={2.6} />
      <Table x={post.x + 0.4} z={post.z + 3} mats={mats} />
      <mesh position={[post.x + 0.4, 0.81, post.z + 3]} rotation-y={0.2}>
        <boxGeometry args={[0.42, 0.04, 0.3]} />
        <meshStandardMaterial color="#e8e2d0" roughness={0.9} />
      </mesh>
      <mesh position={[post.x - 2.6, 2.6, post.z + 2.2]} material={mats.metal}>
        <cylinderGeometry args={[0.03, 0.04, 5.2, 6]} />
      </mesh>

      {/* ration centre: an open shed with a counter and sacks of rice */}
      <Hut x={stall.x} z={stall.z} w={stall.w} d={stall.d} face={1} roof="rust" mats={mats} open />
      <Sign text="CATUAN" sub="BERAS · RICE" x={stall.x} y={2.75} z={stall.z + stall.d / 2 + 0.14} w={2.6} />
      <Sacks x={stall.x - 1.2} z={stall.z - 0.4} mats={mats} n={6} />
      <Sacks x={stall.x + 1.4} z={stall.z - 0.6} mats={mats} n={5} />
      <mesh position={[stall.x + 0.9, 1.12, stall.z + stall.d / 2]} material={mats.metal} castShadow>
        <cylinderGeometry args={[0.16, 0.2, 0.22, 12]} />
      </mesh>

      {/* Mr Wong's tailor shop; from 1955 its radio draws a crowd */}
      <Hut x={shop.x} z={shop.z} w={shop.w} d={shop.d} face={-1} roof="zinc" mats={mats} open lit={night} />
      <Sign text="KEDAI JAHIT WONG" x={shop.x} y={2.75} z={shop.z - shop.d / 2 - 0.14} w={3.2} rot={Math.PI} />
      {['#b23a3a', '#2f5d8a', '#d9c36a', '#3f7a4a', '#e6e0d0'].map((c, i) => (
        <mesh key={c} position={[shop.x - 1.9 + i * 0.5, 1.05, shop.z + 1.3]} rotation-x={Math.PI / 2} castShadow>
          <cylinderGeometry args={[0.11, 0.11, 0.9, 10]} />
          <meshStandardMaterial color={c} roughness={1} />
        </mesh>
      ))}
      {['#c9c2ae', '#8a3a34', '#3b5f86'].map((c, i) => (
        <mesh key={c} position={[shop.x + 0.6 + i * 0.7, 1.75, shop.z - 1.4]} castShadow>
          <boxGeometry args={[0.5, 0.62, 0.05]} />
          <meshStandardMaterial color={c} roughness={1} />
        </mesh>
      ))}
      {year !== '1950' && (
        <group position={[shop.x + 1.7, 1.18, shop.z - shop.d / 2]}>
          <mesh castShadow>
            <boxGeometry args={[0.5, 0.34, 0.24]} />
            <meshStandardMaterial color="#5a3d26" roughness={0.6} />
          </mesh>
          <mesh position={[-0.1, 0, -0.125]}>
            <circleGeometry args={[0.11, 14]} />
            <meshStandardMaterial color="#c9b78a" roughness={0.9} side={DoubleSide} />
          </mesh>
        </group>
      )}

      {/* school */}
      <Hut x={school.x} z={school.z} w={school.w} d={school.d} face={-1} roof="zinc" mats={mats} wall={mats.wallPale} />
      <Sign text="SEKOLAH" x={school.x} y={2.75} z={school.z - school.d / 2 - 0.12} w={2.6} rot={Math.PI} />
      {[0, 1].map((i) => (
        <mesh key={i} position={[school.x - 5.4, 0.28, school.z - 1.4 + i * 1.3]} material={mats.plank} castShadow>
          <boxGeometry args={[1.7, 0.06, 0.3]} />
        </mesh>
      ))}

      {/* the shared well */}
      <group position={[well.x, 0, well.z]}>
        <mesh position-y={0.4} castShadow receiveShadow material={mats.stone}>
          <cylinderGeometry args={[0.7, 0.75, 0.8, 14, 1, true]} />
        </mesh>
        <mesh position-y={0.3} rotation-x={-Math.PI / 2}>
          <circleGeometry args={[0.66, 14]} />
          <meshStandardMaterial color="#1b2a30" roughness={0.2} metalness={0.4} />
        </mesh>
        {[-1, 1].map((s) => (
          <mesh key={s} position={[s * 0.82, 1, 0]} material={mats.timber} castShadow>
            <cylinderGeometry args={[0.05, 0.06, 2, 6]} />
          </mesh>
        ))}
        <mesh position-y={1.95} rotation-z={Math.PI / 2} material={mats.timber}>
          <cylinderGeometry args={[0.05, 0.05, 1.9, 6]} />
        </mesh>
        <mesh position={[0.25, 0.92, 0.5]} material={mats.metal} castShadow>
          <cylinderGeometry args={[0.15, 0.12, 0.26, 10]} />
        </mesh>
      </group>
    </>
  )
}

/** The small things that make a place look lived in: washing lines, drums, vegetable beds. */
function Clutter({ mats }: { mats: Mats }) {
  const lines: [number, number][] = [
    [114.5, 22.6],
    [147.4, -2.6],
    [156.6, 22.4],
    [116.4, -17.4],
  ]
  return (
    <>
      {lines.map(([x, z]) => (
        <group key={`${x},${z}`} position={[x, 0, z]}>
          {[-1.5, 1.5].map((s) => (
            <mesh key={s} position={[s, 0.95, 0]} material={mats.timber} castShadow>
              <cylinderGeometry args={[0.035, 0.045, 1.9, 6]} />
            </mesh>
          ))}
          <mesh position-y={1.82} rotation-z={Math.PI / 2} material={mats.dark}>
            <cylinderGeometry args={[0.006, 0.006, 3, 4]} />
          </mesh>
          {['#d8d2c2', '#7f95a8', '#a8605a', '#cdbd86'].map((c, i) => (
            <mesh key={c} position={[-1.05 + i * 0.7, 1.52, 0]} castShadow>
              <planeGeometry args={[0.5, 0.58]} />
              <meshStandardMaterial color={c} roughness={1} side={DoubleSide} />
            </mesh>
          ))}
        </group>
      ))}
      {[
        [122.4, 21.4],
        [106.6, 5.4],
        [150, 14.6],
        [140.2, 0.4],
      ].map(([x, z], i) => (
        <mesh key={i} position={[x, 0.44, z]} castShadow>
          <cylinderGeometry args={[0.29, 0.29, 0.88, 14]} />
          <meshStandardMaterial color={i % 2 ? '#5a3a2a' : '#3f4a52'} roughness={0.7} metalness={0.4} />
        </mesh>
      ))}
      <VegetablePatch x={164} z={-17} fenced={false} />
      <VegetablePatch x={106} z={36.5} fenced={false} />
      <VegetablePatch x={164.5} z={14} fenced={false} />
    </>
  )
}

export function Village({ night, year, gateOpen, sign }: { night: boolean; year: string; gateOpen: boolean; sign: string }) {
  const mats = useMaterials()
  const roofOf = (h: HouseDef, i: number) => (h.roof === 'thatch' ? 'thatch' : i % 3 === 1 ? 'rust' : 'zinc')
  return (
    <>
      {HOUSES.map((h, i) => (
        <Hut
          key={h.id}
          x={h.x}
          z={h.z}
          w={HOUSE_SIZE.w}
          d={HOUSE_SIZE.d}
          face={h.face}
          roof={roofOf(h, i)}
          mats={mats}
          wall={i % 4 === 2 ? mats.wallPale : undefined}
          lit={night && (h === FAMILY_HOUSE || i % 3 === 0)}
        />
      ))}
      <Fence mats={mats} />
      <Gate mats={mats} open={gateOpen} sign={sign} />
      {PLACES.towers.map(([x, z], i) => (
        <Watchtower key={i} x={x} z={z} mats={mats} night={night && year === '1950'} sweep={i * 2.4} />
      ))}
      <Places mats={mats} night={night} year={year} />
      <Clutter mats={mats} />
      {night && (
        <>
          <pointLight position={[FAMILY_HOUSE.x - 1.2, 1.6, FAMILY_HOUSE.z - 3]} color="#ffb866" intensity={16} distance={14} decay={1.6} />
          <pointLight position={[VILLAGE.minX + 2.5, 2.6, VILLAGE.gateZ + 2]} color="#ffd9a0" intensity={22} distance={18} decay={1.6} />
        </>
      )}
    </>
  )
}
