import { useFrame, type ThreeEvent } from '@react-three/fiber'
import { useMemo, useRef, type MutableRefObject } from 'react'
import { DoubleSide, Shape, type Group, type MeshStandardMaterial } from 'three'
import { MAX_CADENCE, MOVE_SPEED_MULTIPLIER, STRIDE } from './config'
import { RiggedFigure, type ModelId } from './rigged'
import { rt, tap } from './runtime'
import { goInteract } from './story'
import { cineTime } from './cinematics'
import { STAMP_LANDS } from './layout'
import { mapTex, photoMaterial, rationCardTex, stampMarkTex } from './textures'

/* People and props. Built in code from simple shapes with real-world proportions
   (1 unit = 1 metre); buildings use photographed textures. */

/** Pointer handler for anything the player can tap to walk to and use. */
export function tapTo(id: string, x: number, z: number) {
  return (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation()
    tap.action = () => goInteract(id, x, z)
  }
}

/* ---------- people ---------- */

export type Hat = 'straw' | 'cap' | 'songkok' | 'bush' | 'peaked'
export interface Look {
  /**
   * A rigged 3D model to draw this person with (see rigged.tsx). The rest of the look describes
   * the built figure shown while the model loads, or if its file is missing.
   */
  model?: ModelId
  shirt: string
  pants?: string
  skin?: string
  hair?: string
  shoes?: string
  hat?: Hat
  hatColor?: string
  bun?: boolean
  /** Long sleeves cover the forearms; otherwise they are bare. */
  longSleeves?: boolean
  /** Short trousers leave the shins bare. */
  shorts?: boolean
  braces?: boolean
  /** A rifle slung across the back. */
  rifle?: boolean
  /** A sarong or long skirt instead of trousers. */
  sarong?: boolean
  /** A headscarf of this colour, worn over the hair and shoulders. */
  scarf?: string
  /** A leather belt of this colour over the shirt. */
  belt?: string
  /** A uniform shirt: collar, buttons, chest pockets and shoulder straps. */
  uniform?: boolean
  /** Eyebrows of this colour and a mouth, for someone the camera comes close to. */
  brows?: string
}

export interface Gait {
  /** Advances with distance walked. */
  phase: number
  /** 0 standing, 1 walking. */
  amp: number
}

const CAP = 5
const RADIAL = 12

/** A person about 1.7 m tall, facing +z: a rigged model where the look names one, otherwise built from shapes. */
export function Figure({ look, gait, pose }: { look: Look; gait?: MutableRefObject<Gait>; pose?: () => string | null }) {
  if (!look.model) return <BuiltFigure look={look} gait={gait} />
  return (
    <RiggedFigure model={look.model} gait={gait} pose={pose}>
      <BuiltFigure look={look} gait={gait} />
    </RiggedFigure>
  )
}

/** A jointed human figure built from simple shapes. */
function BuiltFigure({ look, gait }: { look: Look; gait?: MutableRefObject<Gait> }) {
  const { shirt, pants = '#3a3f4a', skin = '#d9a77e', hair = '#1f1812', shoes = '#2a221c', hat, hatColor = '#cdb874' } = look
  const body = useRef<Group>(null!)
  const legL = useRef<Group>(null!)
  const legR = useRef<Group>(null!)
  const kneeL = useRef<Group>(null!)
  const kneeR = useRef<Group>(null!)
  const armL = useRef<Group>(null!)
  const armR = useRef<Group>(null!)
  const elbowL = useRef<Group>(null!)
  const elbowR = useRef<Group>(null!)
  const idle = useMemo(() => Math.random() * 6, [])

  useFrame(({ clock }) => {
    const amp = gait ? gait.current.amp : 0
    const ph = gait ? gait.current.phase : 0
    const s = Math.sin(ph)
    // a limb hanging down swings forward (towards +z) with a negative x rotation
    legL.current.rotation.x = -s * 0.62 * amp
    legR.current.rotation.x = s * 0.62 * amp
    kneeL.current.rotation.x = amp * (0.12 + 0.95 * Math.max(0, Math.sin(ph - 2.2)))
    kneeR.current.rotation.x = amp * (0.12 + 0.95 * Math.max(0, Math.sin(ph - 2.2 + Math.PI)))
    const breathe = Math.sin(clock.elapsedTime * 1.4 + idle)
    armL.current.rotation.x = s * 0.5 * amp + breathe * 0.02
    armR.current.rotation.x = -s * 0.5 * amp - breathe * 0.02
    elbowL.current.rotation.x = -(0.12 + 0.55 * amp)
    elbowR.current.rotation.x = -(0.12 + 0.55 * amp)
    body.current.position.y = Math.abs(Math.cos(ph)) * 0.035 * amp
    body.current.rotation.x = 0.07 * amp
  })

  const cloth = (color: string) => <meshStandardMaterial color={color} roughness={0.92} />
  const flesh = <meshStandardMaterial color={skin} roughness={0.75} />

  const leg = (side: -1 | 1, hip: MutableRefObject<Group>, knee: MutableRefObject<Group>) => (
    <group ref={hip} position={[0.095 * side, 0.9, 0]}>
      <mesh position-y={-0.22} castShadow>
        <capsuleGeometry args={[0.08, 0.3, CAP, RADIAL]} />
        {cloth(pants)}
      </mesh>
      <group ref={knee} position-y={-0.44}>
        <mesh position-y={-0.2} castShadow>
          <capsuleGeometry args={[look.shorts ? 0.052 : 0.064, 0.3, CAP, RADIAL]} />
          {look.shorts ? flesh : cloth(pants)}
        </mesh>
        <mesh position={[0, -0.42, 0.055]} castShadow>
          <boxGeometry args={[0.1, 0.075, 0.25]} />
          <meshStandardMaterial color={shoes} roughness={0.8} />
        </mesh>
      </group>
    </group>
  )

  const arm = (side: -1 | 1, shoulder: MutableRefObject<Group>, elbow: MutableRefObject<Group>) => (
    <group ref={shoulder} position={[0.215 * side, 1.4, 0]} rotation-z={0.07 * side}>
      <mesh position-y={-0.13} castShadow>
        <capsuleGeometry args={[0.052, 0.2, CAP, RADIAL]} />
        {cloth(shirt)}
      </mesh>
      <group ref={elbow} position-y={-0.28}>
        <mesh position-y={-0.12} castShadow>
          <capsuleGeometry args={[0.04, 0.19, CAP, RADIAL]} />
          {look.longSleeves ? cloth(shirt) : flesh}
        </mesh>
        <mesh position-y={-0.28} scale={[0.85, 1.15, 0.6]} castShadow>
          <sphereGeometry args={[0.047, 10, 8]} />
          {flesh}
        </mesh>
      </group>
    </group>
  )

  return (
    <group ref={body}>
      {leg(-1, legL, kneeL)}
      {leg(1, legR, kneeR)}
      {/* hips and chest */}
      <mesh position-y={0.93} scale={[1.12, 1, 0.78]} castShadow>
        <capsuleGeometry args={[0.15, 0.06, CAP, 14]} />
        {cloth(pants)}
      </mesh>
      {look.sarong && (
        <mesh position-y={0.52} scale={[1, 1, 0.8]} castShadow>
          <cylinderGeometry args={[0.17, 0.2, 0.84, 14]} />
          {cloth(pants)}
        </mesh>
      )}
      <mesh position-y={1.2} scale={[1.12, 1, 0.72]} castShadow>
        <capsuleGeometry args={[0.165, 0.26, CAP, 14]} />
        {cloth(shirt)}
      </mesh>
      {/* the shirt's hem, hanging loose over the waistband */}
      <mesh position-y={0.99} scale={[1.14, 1, 0.76]} castShadow>
        <cylinderGeometry args={[0.158, 0.168, 0.16, 14]} />
        {cloth(shirt)}
      </mesh>
      {look.braces &&
        [-0.085, 0.085].map((x) => (
          <mesh key={x} position={[x, 1.2, 0]} rotation-y={Math.PI / 2} scale={[0.76, 1.55, 1]}>
            <torusGeometry args={[0.168, 0.012, 6, 22]} />
            <meshStandardMaterial color="#3b3a3c" roughness={0.9} />
          </mesh>
        ))}
      {look.uniform && (
        <>
          {[-1, 1].map((sx) => (
            <group key={sx}>
              {/* collar point, chest pocket with its flap, shoulder strap */}
              <mesh position={[sx * 0.048, 1.452, 0.088]} rotation={[0.5, 0, sx * -0.55]}>
                <boxGeometry args={[0.075, 0.016, 0.06]} />
                <meshStandardMaterial color={shirt} roughness={0.9} />
              </mesh>
              <mesh position={[sx * 0.09, 1.285, 0.104]} rotation-y={sx * 0.42}>
                <boxGeometry args={[0.082, 0.085, 0.012]} />
                <meshStandardMaterial color={shirt} roughness={0.98} />
              </mesh>
              <mesh position={[sx * 0.09, 1.322, 0.109]} rotation-y={sx * 0.42}>
                <boxGeometry args={[0.088, 0.026, 0.012]} />
                <meshStandardMaterial color="#6f6848" roughness={0.9} />
              </mesh>
              <mesh position={[sx * 0.165, 1.452, 0]} rotation-z={sx * -0.2}>
                <boxGeometry args={[0.1, 0.014, 0.052]} />
                <meshStandardMaterial color="#6f6848" roughness={0.9} />
              </mesh>
            </group>
          ))}
          {[1.385, 1.3, 1.215, 1.13].map((y) => (
            <mesh key={y} position={[0, y, 0.122 - Math.abs(y - 1.25) * 0.06]}>
              <sphereGeometry args={[0.0095, 8, 6]} />
              <meshStandardMaterial color="#b9974a" roughness={0.35} metalness={0.7} />
            </mesh>
          ))}
        </>
      )}
      {look.belt && (
        <mesh position-y={1.03} scale={[1.14, 1, 0.77]}>
          <cylinderGeometry args={[0.172, 0.174, 0.05, 14]} />
          <meshStandardMaterial color={look.belt} roughness={0.55} />
        </mesh>
      )}
      {look.rifle && (
        <group position={[0.06, 1.2, -0.17]} rotation-z={0.5}>
          <mesh castShadow>
            <boxGeometry args={[0.05, 1.05, 0.045]} />
            <meshStandardMaterial color="#4a3320" roughness={0.7} />
          </mesh>
          <mesh position-y={0.42}>
            <cylinderGeometry args={[0.013, 0.013, 0.5, 6]} />
            <meshStandardMaterial color="#1e1e20" roughness={0.4} metalness={0.8} />
          </mesh>
        </group>
      )}
      {arm(-1, armL, elbowL)}
      {arm(1, armR, elbowR)}
      {/* neck and head */}
      <mesh position-y={1.5} castShadow>
        <cylinderGeometry args={[0.048, 0.055, 0.1, 10]} />
        {flesh}
      </mesh>
      <mesh position-y={1.63} scale={[0.92, 1.12, 1]} castShadow>
        <sphereGeometry args={[0.108, 18, 14]} />
        {flesh}
      </mesh>
      {/* hair covers the top and back of the head */}
      <mesh position={[0, 1.645, -0.012]} rotation-x={-0.5} scale={[0.95, 1.12, 1.03]}>
        <sphereGeometry args={[0.113, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.56]} />
        <meshStandardMaterial color={look.scarf ?? hair} roughness={0.95} />
      </mesh>
      {look.scarf && (
        <mesh position-y={1.47} castShadow>
          <coneGeometry args={[0.21, 0.3, 14, 1, true]} />
          <meshStandardMaterial color={look.scarf} roughness={0.95} side={DoubleSide} />
        </mesh>
      )}
      {[-0.038, 0.038].map((x) => (
        <mesh key={x} position={[x, 1.645, 0.098]}>
          <sphereGeometry args={[0.011, 8, 6]} />
          <meshStandardMaterial color="#1a1310" roughness={0.4} />
        </mesh>
      ))}
      <mesh position={[0, 1.615, 0.106]} scale={[0.7, 1, 0.8]}>
        <sphereGeometry args={[0.02, 8, 6]} />
        {flesh}
      </mesh>
      {look.brows && (
        <>
          {[-1, 1].map((sx) => (
            <mesh key={sx} position={[sx * 0.039, 1.672, 0.096]} rotation={[0.25, 0, sx * -0.14]}>
              <boxGeometry args={[0.034, 0.008, 0.012]} />
              <meshStandardMaterial color={look.brows} roughness={0.9} />
            </mesh>
          ))}
          <mesh position={[0, 1.578, 0.096]}>
            <boxGeometry args={[0.04, 0.006, 0.012]} />
            <meshStandardMaterial color="#8a5648" roughness={0.8} />
          </mesh>
        </>
      )}
      {look.bun && (
        <mesh position={[0, 1.7, -0.11]}>
          <sphereGeometry args={[0.05, 10, 8]} />
          <meshStandardMaterial color={hair} roughness={0.95} />
        </mesh>
      )}
      {hat === 'straw' && (
        <mesh position-y={1.79} castShadow>
          <coneGeometry args={[0.3, 0.13, 22]} />
          <meshStandardMaterial color={hatColor} roughness={1} />
        </mesh>
      )}
      {hat === 'cap' && (
        <>
          <mesh position-y={1.735} scale={[1, 0.55, 1.05]}>
            <sphereGeometry args={[0.118, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2]} />
            <meshStandardMaterial color={hatColor} roughness={0.95} />
          </mesh>
          <mesh position={[0, 1.735, 0.12]} rotation-x={0.12}>
            <cylinderGeometry args={[0.085, 0.085, 0.012, 14, 1, false, -Math.PI / 2, Math.PI]} />
            <meshStandardMaterial color={hatColor} roughness={0.95} />
          </mesh>
        </>
      )}
      {hat === 'bush' && (
        <>
          <mesh position-y={1.765} castShadow>
            <cylinderGeometry args={[0.1, 0.115, 0.1, 16]} />
            <meshStandardMaterial color={hatColor} roughness={1} />
          </mesh>
          <mesh position-y={1.725} castShadow>
            <cylinderGeometry args={[0.2, 0.21, 0.014, 20]} />
            <meshStandardMaterial color={hatColor} roughness={1} />
          </mesh>
        </>
      )}
      {hat === 'peaked' && (
        <>
          {/* an officer's cap: a band, a wide flat crown and a dark peak */}
          <mesh position-y={1.748}>
            <cylinderGeometry args={[0.114, 0.108, 0.05, 18]} />
            <meshStandardMaterial color="#3d3626" roughness={0.9} />
          </mesh>
          <mesh position={[0, 1.798, -0.004]} rotation-x={-0.1} castShadow>
            <cylinderGeometry args={[0.152, 0.118, 0.055, 20]} />
            <meshStandardMaterial color={hatColor} roughness={0.95} />
          </mesh>
          <mesh position={[0, 1.73, 0.116]} rotation-x={0.3}>
            <cylinderGeometry args={[0.094, 0.094, 0.012, 14, 1, false, -Math.PI / 2, Math.PI]} />
            <meshStandardMaterial color="#1b1712" roughness={0.45} />
          </mesh>
        </>
      )}
      {hat === 'songkok' && (
        <mesh position-y={1.76}>
          <cylinderGeometry args={[0.1, 0.108, 0.09, 16]} />
          <meshStandardMaterial color={hatColor} roughness={0.85} />
        </mesh>
      )}
    </group>
  )
}

/**
 * A character standing in the world. They turn to face the player when the player comes close,
 * unless `aim` gives them somewhere else to look for the moment (as in a cut-scene).
 */
export function Person({
  at,
  rot = 0,
  scale = 1,
  id,
  aim,
  pose,
  ...look
}: Look & {
  at: readonly number[]
  rot?: number
  scale?: number
  id?: string
  aim?: () => number | null
  /** For a rigged model with its own animations: the name of one to play for the moment, or null. */
  pose?: () => string | null
}) {
  const ref = useRef<Group>(null!)
  useFrame((_, dt) => {
    const dx = rt.pos.x - at[0]
    const dz = rt.pos.z - at[1]
    const held = aim ? aim() : null
    const goal = held !== null ? held : Math.hypot(dx, dz) < 5 ? Math.atan2(dx, dz) : rot
    let turn = goal - ref.current.rotation.y
    turn = Math.atan2(Math.sin(turn), Math.cos(turn))
    ref.current.rotation.y += turn * Math.min(1, dt * 4)
  })
  return (
    <group ref={ref} position={[at[0], 0, at[1]]} rotation-y={rot} scale={scale} onPointerDown={id ? tapTo(id, at[0], at[1]) : undefined}>
      <Figure look={look} pose={pose} />
    </group>
  )
}

/**
 * Someone who walks: every frame they head for wherever `goal` says, and their legs keep time.
 * `speed` is given at the original pace; like the player's, it is scaled by the game's speed multiplier.
 */
export function Walker({
  from,
  goal,
  speed = 3.6,
  scale = 1,
  ...look
}: Look & { from: readonly number[]; goal: () => readonly [number, number]; speed?: number; scale?: number }) {
  const ref = useRef<Group>(null!)
  const gait = useRef<Gait>({ phase: 0, amp: 0 })
  const pos = useRef({ x: from[0], z: from[1] })
  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05)
    const [gx, gz] = goal()
    const dx = gx - pos.current.x
    const dz = gz - pos.current.z
    const d = Math.hypot(dx, dz)
    const moving = d > 0.25
    if (moving) {
      const step = Math.min(d, speed * MOVE_SPEED_MULTIPLIER * dt)
      pos.current.x += (dx / d) * step
      pos.current.z += (dz / d) * step
      gait.current.phase += Math.min(MAX_CADENCE * dt, step * STRIDE)
      let turn = Math.atan2(dx, dz) - ref.current.rotation.y
      turn = Math.atan2(Math.sin(turn), Math.cos(turn))
      ref.current.rotation.y += turn * Math.min(1, dt * 9)
    }
    gait.current.amp += ((moving ? 1 : 0) - gait.current.amp) * Math.min(1, dt * 9)
    ref.current.position.set(pos.current.x, 0, pos.current.z)
  })
  return (
    <group ref={ref} position={[from[0], 0, from[1]]} scale={scale}>
      <Figure look={look} gait={gait} />
    </group>
  )
}

const ease = (k: number) => {
  const c = Math.min(1, Math.max(0, k))
  return c * c * (3 - 2 * c)
}

/**
 * The ration card on the counter and the rubber stamp beside it. During the stamp shot the stamp
 * lifts off its ink pad, comes down on the card once and goes back, leaving its red mark; nobody's
 * hand is shown. `due` is true while the card is waiting to be stamped (or has just been), and
 * `stamped` keeps the mark on the card afterwards.
 */
export function RationStamp({ x, y, z, stamped, due }: { x: number; y: number; z: number; stamped: boolean; due: boolean }) {
  const card = useMemo(() => rationCardTex(), [])
  const mark = useMemo(() => stampMarkTex(), [])
  const tool = useRef<Group>(null!)
  const ink = useRef<MeshStandardMaterial>(null!)
  const pressed = useRef(false)
  // positions on the card, in metres from its centre: where the stamp rests, hovers and lands
  const REST = [-0.339, 0.02, -0.031] as const
  const SPOT = [0.035, 0, 0.045] as const
  const HOVER = 0.13

  useFrame(() => {
    const t = cineTime('chop')
    let px: number = REST[0]
    let py: number = REST[1]
    let pz: number = REST[2]
    if (t >= 0) {
      // out over the card, down, a moment's pressure, up, and back to the pad
      const over = ease((t - 0.85) / 0.3) - ease((t - 1.85) / 0.35)
      const down = ease((t - 1.15) / (STAMP_LANDS - 1.15)) - ease((t - 1.6) / 0.25)
      px = REST[0] + (SPOT[0] - REST[0]) * over
      pz = REST[2] + (SPOT[2] - REST[2]) * over
      py = REST[1] + (HOVER - REST[1]) * over * (1 - down) + (0.0015 - REST[1]) * over * down
      if (t >= STAMP_LANDS) pressed.current = true
    }
    if (!due) pressed.current = false
    tool.current.position.set(px, py, pz)
    ink.current.opacity = stamped || pressed.current ? 0.92 : 0
  })

  return (
    <group position={[x, y, z]} rotation-y={0.15}>
      <mesh position-y={0.0015} rotation-x={-Math.PI / 2} receiveShadow>
        <planeGeometry args={[0.2, 0.28]} />
        <meshStandardMaterial map={card} roughness={0.95} />
      </mesh>
      <mesh position={[SPOT[0], 0.0024, SPOT[2]]} rotation={[-Math.PI / 2, 0, 0.09]}>
        <planeGeometry args={[0.1, 0.047]} />
        <meshStandardMaterial ref={ink} map={mark} transparent opacity={0} depthWrite={false} roughness={0.9} />
      </mesh>
      {/* the stamp: a rubber face under a wooden block, with a turned handle */}
      <group ref={tool} position={[REST[0], REST[1], REST[2]]} rotation-y={0.09}>
        <mesh position-y={0.004}>
          <boxGeometry args={[0.1, 0.008, 0.047]} />
          <meshStandardMaterial color="#7a1c16" roughness={0.8} />
        </mesh>
        <mesh position-y={0.02} castShadow>
          <boxGeometry args={[0.108, 0.026, 0.054]} />
          <meshStandardMaterial color="#5a3d26" roughness={0.6} />
        </mesh>
        <mesh position-y={0.052} castShadow>
          <cylinderGeometry args={[0.012, 0.016, 0.042, 12]} />
          <meshStandardMaterial color="#6b4a2e" roughness={0.5} />
        </mesh>
        <mesh position-y={0.086} scale={[1, 0.8, 1]} castShadow>
          <sphereGeometry args={[0.023, 14, 10]} />
          <meshStandardMaterial color="#6b4a2e" roughness={0.45} />
        </mesh>
      </group>
    </group>
  )
}

/** A trestle table with a map of Malaya spread on it, a rolled chart and a pencil. */
export function MapTable({ x, z, w, d }: { x: number; z: number; w: number; d: number }) {
  const map = useMemo(() => mapTex(), [])
  const wood = useMemo(() => photoMaterial('weathered_brown_planks', 1, 0.5, { color: '#a08a70' }), [])
  return (
    <group position={[x, 0, z]}>
      <mesh position-y={0.795} material={wood} castShadow receiveShadow>
        <boxGeometry args={[w, 0.05, d]} />
      </mesh>
      {[-1, 1].map((sx) =>
        [-1, 1].map((sz) => (
          <mesh key={`${sx}${sz}`} position={[sx * (w / 2 - 0.1), 0.39, sz * (d / 2 - 0.1)]} rotation-z={sx * 0.06} castShadow>
            <boxGeometry args={[0.07, 0.78, 0.07]} />
            <meshStandardMaterial color="#5a4632" roughness={0.9} />
          </mesh>
        )),
      )}
      <mesh position={[-0.12, 0.824, 0]} rotation={[-Math.PI / 2, 0, 0.05]} receiveShadow>
        <planeGeometry args={[1.18, 0.83]} />
        <meshStandardMaterial map={map} roughness={0.95} />
      </mesh>
      <mesh position={[0.66, 0.85, -0.12]} rotation={[Math.PI / 2, 0, 0.25]} castShadow>
        <cylinderGeometry args={[0.03, 0.03, 0.62, 10]} />
        <meshStandardMaterial color="#d8cfae" roughness={0.9} />
      </mesh>
      <mesh position={[0.3, 0.832, 0.3]} rotation={[Math.PI / 2, 0, 1.1]}>
        <cylinderGeometry args={[0.006, 0.006, 0.17, 6]} />
        <meshStandardMaterial color="#b3261c" roughness={0.6} />
      </mesh>
    </group>
  )
}

/* ---------- the family's old house at the jungle's edge ---------- */

export function House({ x, z, night }: { x: number; z: number; night: boolean }) {
  const win = useRef<MeshStandardMaterial>(null!)
  useFrame((_, dt) => {
    const goal = night ? 2.4 : 0
    win.current.emissiveIntensity += (goal - win.current.emissiveIntensity) * Math.min(1, dt * 3)
  })

  const W = 5.2
  const D = 4.2
  const FLOOR = 0.55
  const WALL = 2.5
  const RISE = 1.45
  const eave = FLOOR + WALL
  const overhang = 0.6
  const pitch = Math.atan2(RISE, D / 2)
  const slope = (D / 2 + overhang) / Math.cos(pitch)

  const mats = useMemo(
    () => ({
      wide: photoMaterial('weathered_brown_planks', 2.4, 1.2),
      side: photoMaterial('weathered_brown_planks', 2, 1.2, { twoSided: true }),
      roof: photoMaterial('thatch_roof_angled', 3, 1.6, { twoSided: true, color: '#b9ab8e' }),
      dark: photoMaterial('weathered_brown_planks', 0.6, 1, { color: '#7a6652' }),
      post: photoMaterial('bark_brown_02', 1, 1, { color: '#8a7d70' }),
    }),
    [],
  )

  const gable = useMemo(() => {
    const s = new Shape()
    s.moveTo(-D / 2, 0)
    s.lineTo(D / 2, 0)
    s.lineTo(0, RISE)
    s.closePath()
    return s
  }, [D, RISE])

  const stilts: [number, number][] = [
    [-2.3, -1.8],
    [0, -1.8],
    [2.3, -1.8],
    [-2.3, 1.8],
    [0, 1.8],
    [2.3, 1.8],
  ]

  return (
    <group position={[x, 0, z]}>
      {stilts.map(([px, pz]) => (
        <mesh key={`${px},${pz}`} position={[px, FLOOR / 2, pz]} material={mats.post} castShadow>
          <cylinderGeometry args={[0.1, 0.12, FLOOR, 8]} />
        </mesh>
      ))}
      <mesh position-y={FLOOR - 0.04} material={mats.dark} castShadow>
        <boxGeometry args={[W + 0.16, 0.14, D + 0.16]} />
      </mesh>
      {[D / 2, -D / 2].map((wz) => (
        <mesh key={wz} position={[0, FLOOR + WALL / 2, wz]} material={mats.wide} castShadow receiveShadow>
          <boxGeometry args={[W, WALL, 0.08]} />
        </mesh>
      ))}
      {[W / 2, -W / 2].map((wx) => (
        <group key={wx}>
          <mesh position={[wx, FLOOR + WALL / 2, 0]} rotation-y={Math.PI / 2} material={mats.side} castShadow receiveShadow>
            <boxGeometry args={[D, WALL, 0.08]} />
          </mesh>
          <mesh position={[wx, eave, 0]} rotation-y={Math.PI / 2} material={mats.side} castShadow>
            <shapeGeometry args={[gable]} />
          </mesh>
        </group>
      ))}
      {[1, -1].map((s) => (
        <mesh
          key={s}
          position={[0, eave + RISE - (Math.sin(pitch) * slope) / 2 + 0.06, (s * Math.cos(pitch) * slope) / 2]}
          rotation-x={s * pitch}
          material={mats.roof}
          castShadow
          receiveShadow
        >
          <boxGeometry args={[W + 1, 0.12, slope]} />
        </mesh>
      ))}
      <mesh position-y={eave + RISE + 0.1} rotation-z={Math.PI / 2} material={mats.post}>
        <cylinderGeometry args={[0.07, 0.07, W + 1.05, 8]} />
      </mesh>
      <mesh position={[0.6, FLOOR + 0.98, D / 2 + 0.05]} material={mats.dark}>
        <boxGeometry args={[0.92, 1.96, 0.05]} />
      </mesh>
      {[0, 1].map((i) => (
        <mesh key={i} position={[0.6, FLOOR - 0.14 - i * 0.2, D / 2 + 0.28 + i * 0.3]} material={mats.dark} castShadow receiveShadow>
          <boxGeometry args={[1.3, 0.07, 0.3]} />
        </mesh>
      ))}
      <mesh position={[-1.35, FLOOR + 1.45, D / 2 + 0.05]}>
        <boxGeometry args={[0.9, 0.8, 0.04]} />
        <meshStandardMaterial ref={win} color="#1d1610" emissive="#ffb24d" emissiveIntensity={0} roughness={0.9} />
      </mesh>
      {[-1.98, -0.72].map((sx) => (
        <mesh key={sx} position={[sx, FLOOR + 1.45, D / 2 + 0.07]} material={mats.dark}>
          <boxGeometry args={[0.34, 0.84, 0.04]} />
        </mesh>
      ))}
    </group>
  )
}

/** The tapping cut and collecting cup on a rubber tree. */
export function TappingCup({ x, z, glow }: { x: number; z: number; glow: boolean }) {
  return (
    <group position={[x, 0, z]}>
      <mesh position={[0.01, 1.32, 0.165]} rotation-z={0.5}>
        <boxGeometry args={[0.28, 0.035, 0.03]} />
        <meshStandardMaterial color="#f1ede0" roughness={0.6} />
      </mesh>
      <mesh position={[0.05, 1.02, 0.23]}>
        <cylinderGeometry args={[0.085, 0.06, 0.1, 12]} />
        <meshStandardMaterial
          color={glow ? '#ffffff' : '#5b4634'}
          emissive={glow ? '#fff0b4' : '#000000'}
          emissiveIntensity={glow ? 0.8 : 0}
          roughness={0.7}
        />
      </mesh>
    </group>
  )
}

/** A rough fence of posts and two rails between two points on the ground. */
export function LogFence({ from, to }: { from: [number, number]; to: [number, number] }) {
  const mat = useMemo(() => photoMaterial('bark_brown_02', 1, 2, { color: '#b8ab98' }), [])
  const dx = to[0] - from[0]
  const dz = to[1] - from[1]
  const length = Math.hypot(dx, dz)
  const spans = Math.max(1, Math.round(length / 2.4))
  const span = length / spans
  const tilt = useMemo(() => Array.from({ length: spans * 2 }, () => (Math.random() - 0.5) * 0.06), [spans])
  return (
    <group position={[from[0], 0, from[1]]} rotation-y={-Math.atan2(dz, dx)}>
      {Array.from({ length: spans + 1 }, (_, i) => (
        <mesh key={`p${i}`} position={[i * span, 0.55, 0]} material={mat} castShadow>
          <cylinderGeometry args={[0.06, 0.075, 1.1, 7]} />
        </mesh>
      ))}
      {Array.from({ length: spans }, (_, i) =>
        [0.45, 0.88].map((y, r) => (
          <mesh
            key={`r${i}-${r}`}
            position={[i * span + span / 2, y, r ? 0.05 : -0.05]}
            rotation={[0, 0, Math.PI / 2 + tilt[i * 2 + r]]}
            material={mat}
            castShadow
          >
            <cylinderGeometry args={[0.04, 0.05, span + 0.25, 6]} />
          </mesh>
        )),
      )}
    </group>
  )
}

export function VegetablePatch({ x, z, fenced = true }: { x: number; z: number; fenced?: boolean }) {
  return (
    <group position={[x, 0, z]}>
      {[-0.9, 0, 0.9].map((row) => (
        <mesh key={row} position={[0, 0.05, row]} rotation-z={Math.PI / 2} scale={[0.4, 1, 1]} receiveShadow>
          <capsuleGeometry args={[0.28, 2.8, 4, 8]} />
          <meshStandardMaterial color="#4f3a2a" roughness={1} />
        </mesh>
      ))}
      {[-1.2, -0.6, 0, 0.6, 1.2].map((vx) =>
        [-0.9, 0, 0.9].map((vz) => (
          <mesh key={`${vx},${vz}`} position={[vx, 0.25, vz]} scale={[1, 0.8, 1]} castShadow>
            <icosahedronGeometry args={[0.17, 1]} />
            <meshStandardMaterial color="#3a7a34" roughness={0.9} />
          </mesh>
        )),
      )}
      {fenced && (
        <>
          <LogFence from={[-2, -1.6]} to={[2, -1.6]} />
          <LogFence from={[2, -1.6]} to={[2, 1.6]} />
          <LogFence from={[-2, 1.6]} to={[-2, -1.6]} />
        </>
      )}
    </group>
  )
}

/* ---------- the army lorry ---------- */

export function Truck({ x, z, tapId, tapAt, lights }: { x: number; z: number; tapId?: string; tapAt?: readonly number[]; lights?: boolean }) {
  const paint = <meshStandardMaterial color="#5b6842" roughness={0.7} metalness={0.1} />
  const glass = <meshStandardMaterial color="#8fa6ad" roughness={0.15} metalness={0.5} />
  const wheel = (wx: number, wz: number) => (
    <mesh key={`${wx},${wz}`} position={[wx, 0.48, wz]} rotation-x={Math.PI / 2} castShadow>
      <cylinderGeometry args={[0.48, 0.48, 0.3, 18]} />
      <meshStandardMaterial color="#1c1b19" roughness={0.9} />
    </mesh>
  )
  return (
    <group position={[x, 0, z]} onPointerDown={tapId && tapAt ? tapTo(tapId, tapAt[0], tapAt[1]) : undefined}>
      <mesh position={[0.2, 0.72, 0]} castShadow>
        <boxGeometry args={[6.2, 0.22, 1.1]} />
        <meshStandardMaterial color="#2a2a26" roughness={0.8} />
      </mesh>
      <mesh position={[-0.7, 1.05, 0]} castShadow receiveShadow>
        <boxGeometry args={[4.3, 0.16, 2.2]} />
        {paint}
      </mesh>
      {[1.08, -1.08].map((sz) => (
        <mesh key={sz} position={[-0.7, 1.4, sz]} castShadow>
          <boxGeometry args={[4.3, 0.6, 0.06]} />
          {paint}
        </mesh>
      ))}
      {/* canvas cover: an arch over the load bed, open at the back */}
      <mesh position={[-0.7, 1.7, 0]} rotation-z={Math.PI / 2} castShadow>
        <cylinderGeometry args={[1.1, 1.1, 4.2, 18, 1, true, 0, Math.PI]} />
        <meshStandardMaterial color="#8f8c62" roughness={1} side={DoubleSide} />
      </mesh>
      <mesh position={[1.4, 1.7, 0]} rotation-y={Math.PI / 2}>
        <circleGeometry args={[1.1, 18, 0, Math.PI]} />
        <meshStandardMaterial color="#6d6b48" roughness={1} side={DoubleSide} />
      </mesh>
      <mesh position={[2.15, 1.72, 0]} castShadow>
        <boxGeometry args={[1.35, 1.5, 2.1]} />
        {paint}
      </mesh>
      {[1.06, -1.06].map((sz) => (
        <mesh key={sz} position={[2.2, 1.98, sz]}>
          <boxGeometry args={[0.85, 0.6, 0.03]} />
          {glass}
        </mesh>
      ))}
      <mesh position={[2.84, 1.98, 0]}>
        <boxGeometry args={[0.03, 0.6, 1.8]} />
        {glass}
      </mesh>
      <mesh position={[3.35, 1.32, 0]} castShadow>
        <boxGeometry args={[1.1, 0.72, 1.8]} />
        {paint}
      </mesh>
      {[0.6, -0.6].map((sz) => (
        <mesh key={sz} position={[3.92, 1.36, sz]} rotation-z={Math.PI / 2}>
          <cylinderGeometry args={[0.13, 0.13, 0.08, 12]} />
          <meshStandardMaterial color="#f3ecc8" emissive="#ffe9a8" emissiveIntensity={lights ? 3.5 : 0.25} roughness={0.3} fog={!lights} />
        </mesh>
      ))}
      {lights && <pointLight position={[5.2, 1.3, 0]} color="#ffe6b0" intensity={26} distance={16} decay={1.7} />}
      {[wheel(3.1, 1), wheel(3.1, -1), wheel(-1.7, 1), wheel(-1.7, -1), wheel(-0.6, 1), wheel(-0.6, -1)]}
    </group>
  )
}

export function Bicycle({ x, z }: { x: number; z: number }) {
  const frame = <meshStandardMaterial color="#2b2b2e" roughness={0.5} metalness={0.6} />
  return (
    <group position={[x, 0, z]} rotation-x={0.12}>
      {[-0.52, 0.52].map((wx) => (
        <mesh key={wx} position={[wx, 0.34, 0]}>
          <torusGeometry args={[0.33, 0.022, 8, 28]} />
          <meshStandardMaterial color="#1a1a1a" roughness={0.9} />
        </mesh>
      ))}
      <mesh position={[0, 0.58, 0]} rotation-z={0.2}>
        <cylinderGeometry args={[0.018, 0.018, 1.0, 6]} />
        {frame}
      </mesh>
      <mesh position={[0, 0.58, 0]} rotation-z={Math.PI / 2 + 0.25}>
        <cylinderGeometry args={[0.018, 0.018, 0.95, 6]} />
        {frame}
      </mesh>
      <mesh position={[0.46, 0.72, 0]} rotation-z={-0.3}>
        <cylinderGeometry args={[0.016, 0.016, 0.8, 6]} />
        {frame}
      </mesh>
      <mesh position={[0.36, 1.08, 0]} rotation-x={Math.PI / 2}>
        <cylinderGeometry args={[0.015, 0.015, 0.5, 6]} />
        {frame}
      </mesh>
      <mesh position={[-0.28, 0.93, 0]}>
        <boxGeometry args={[0.26, 0.05, 0.14]} />
        <meshStandardMaterial color="#3a2a1a" roughness={0.9} />
      </mesh>
    </group>
  )
}

/* ---------- markers and things to pick up ---------- */

/** Floating diamond that shows where to go: gold for the story, blue for the optional mission. */
export function Marker({ x, z, h, small, blue }: { x: number; z: number; h: number; small?: boolean; blue?: boolean }) {
  const ref = useRef<Group>(null!)
  useFrame(({ clock }) => {
    ref.current.position.y = h + Math.sin(clock.elapsedTime * 3 + x) * 0.06
    ref.current.rotation.y = clock.elapsedTime * 2
  })
  return (
    <group ref={ref} position={[x, h, z]}>
      <mesh scale={[1, 1.5, 1]}>
        <octahedronGeometry args={[small ? 0.07 : 0.11, 0]} />
        <meshStandardMaterial
          color={blue ? '#6fc3ff' : '#ffd23f'}
          emissive={blue ? '#1e90ff' : '#ffb000'}
          emissiveIntensity={1.8}
          roughness={0.3}
          fog={false}
        />
      </mesh>
    </group>
  )
}

function Mat({ c, rough = 0.85 }: { c: string; rough?: number }) {
  return <meshStandardMaterial color={c} roughness={rough} />
}

function ItemShape({ id }: { id: string }) {
  switch (id) {
    case 'bundle':
      return (
        <>
          <mesh position-y={0.2} scale={[1, 0.85, 1]} castShadow>
            <sphereGeometry args={[0.24, 12, 10]} />
            <Mat c="#8c6f9a" rough={1} />
          </mesh>
          <mesh position-y={0.42} castShadow>
            <sphereGeometry args={[0.07, 8, 6]} />
            <Mat c="#7a5f88" rough={1} />
          </mesh>
        </>
      )
    default:
      return null
  }
}

/** Something lying on the ground that can be picked up. */
export function ItemModel({ id, shape = id, x, z, blue }: { id: string; shape?: string; x: number; z: number; blue?: boolean }) {
  return (
    <group position={[x, 0, z]} onPointerDown={tapTo(id, x, z)}>
      {/* a faint ring on the ground, and an unseen larger disc so small things are easy to tap */}
      <mesh rotation-x={-Math.PI / 2} position-y={0.02}>
        <ringGeometry args={[0.5, 0.56, 28]} />
        <meshBasicMaterial color={blue ? '#bfe2ff' : '#fff2b8'} transparent opacity={0.7} />
      </mesh>
      <mesh position-y={0.4} visible={false}>
        <cylinderGeometry args={[0.6, 0.6, 0.8, 8]} />
        <meshBasicMaterial />
      </mesh>
      <ItemShape id={shape} />
    </group>
  )
}
