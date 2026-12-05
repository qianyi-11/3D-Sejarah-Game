import { Canvas, useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef, type PointerEvent as ReactPointerEvent } from 'react'
import { DoubleSide, Object3D, Vector3, type Group, type InstancedMesh, type PerspectiveCamera } from 'three'
import { CHARACTERS, isBlocked, stepDef, stepIndex, useGame, type Step } from '../state/store'
import { CAST } from './cast'
import { cineAim, cinematicPose, cineTime, skipCinematic, stopCinematic } from './cinematics'
import { MAX_CADENCE, MOVE_SPEED_MULTIPLIER, MOVE_STEP, PLAYER_SPEED, SPRINT_FACTOR, STRIDE } from './config'
import Hud from '../ui/Hud'
import { Atmosphere, Forest, Grass, Terrain, TropicalPlants } from './Environment'
import {
  BUNDLES,
  collidersFor,
  confine,
  ESTATE,
  HOUSE,
  PLACES,
  POS,
  RAID_SOLDIERS,
  RATION_CARD,
  ROAD_Z,
  TRUCK,
  VPOS,
} from './layout'
import { Bicycle, Figure, House, ItemModel, LogFence, MapTable, Marker, Person, RationStamp, TappingCup, Truck, VegetablePatch, Walker, type Gait, type Look } from './models'
import { LOW_QUALITY, rt, tap, ui } from './runtime'
import { buildInteractables, marchPush, triggerNearby, type Interactable } from './story'
import { Village } from './village'

const JUMP = 4.4
/** How wide the player's arms and legs swing at a run (1 is a walk). */
const RUN_SWING = 1.18
const GRAVITY = 13

/** The player grows up as the years pass. */
const sizeIn = (year: string) => (year === '1960' ? 1 : year === '1955' ? 0.92 : 0.82)

/** Briggs and the map table are in the village only on the evening the families arrive. */
const BRIGGS_STEPS = ['v_arrive', 'v_post', 'v_briggs', 'v_register', 'v_ration', 'v_evening']
/**
 * Briggs is drawn with the model the project owner supplied (public/models/briggs.glb). The rest of
 * this look is the plain khaki-uniformed stand-in shown while that file loads, or if it is missing.
 */
const BRIGGS: Look = {
  model: 'briggs',
  shirt: '#8e8758',
  pants: '#7d774c',
  skin: '#e0b996',
  hair: '#8f8c86',
  brows: '#7d7a74',
  hat: 'peaked',
  hatColor: '#8a8356',
  longSleeves: true,
  uniform: true,
  belt: '#5a3a22',
  shoes: '#3a2416',
}
/** The officer who reports to Briggs at the map table. */
const AIDE: Look = {
  shirt: '#959061',
  pants: '#837d52',
  skin: '#e6c2a2',
  hair: '#6a4f2e',
  brows: '#5a4226',
  hat: 'cap',
  hatColor: '#6f6a45',
  uniform: true,
  belt: '#4a3524',
}

const SOLDIER: Look = { shirt: '#5f6b45', pants: '#566240', skin: '#c9966a', hat: 'bush', hatColor: '#4f5a3a', longSleeves: true, rifle: true, shoes: '#1e1b17' }

/** A lorry stands at the old home on the morning of the move, and in the village for the rest of 1950. */
const lorryParked = (step: Step) => (stepDef(step).zone === 'home' ? step.startsWith('r_') : stepDef(step).year === '1950')

/* ---------- the player ---------- */

function Player() {
  const outer = useRef<Group>(null!)
  const gait = useRef<Gait>({ phase: 0, amp: 0 })
  const step = useGame((s) => s.step)
  const outfit = useGame((s) => s.outfit)
  const who = useGame((s) => s.character)
  const def = stepDef(step)
  const lorry = lorryParked(step)
  const command = BRIGGS_STEPS.includes(step)
  const colliders = useMemo(() => collidersFor(def.zone, lorry, command), [def.zone, lorry, command])
  const outside = def.outside ?? 0
  const stuck = useRef(0)

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05)
    const blocked = isBlocked(useGame.getState())
    let vx = 0
    let vz = 0
    if (!blocked) {
      const k = rt.keys
      const fwd = (k.has('w') || k.has('arrowup') ? 1 : 0) - (k.has('s') || k.has('arrowdown') ? 1 : 0)
      const side = (k.has('d') || k.has('arrowright') ? 1 : 0) - (k.has('a') || k.has('arrowleft') ? 1 : 0)
      if (fwd || side) {
        // keys move relative to where the camera is looking
        const fx = Math.sin(rt.camYaw)
        const fz = Math.cos(rt.camYaw)
        vx = fx * fwd - fz * side
        vz = fz * fwd + fx * side
        const n = Math.hypot(vx, vz)
        vx /= n
        vz /= n
        rt.target = null
        rt.pending = null
      } else if (rt.target) {
        const dx = rt.target.x - rt.pos.x
        const dz = rt.target.z - rt.pos.z
        const d = Math.hypot(dx, dz)
        if (d < 0.08) rt.target = null
        else {
          vx = dx / d
          vz = dz / d
        }
      }
    }

    const moving = vx !== 0 || vz !== 0
    const shoved = rt.push.lengthSq() > 0.01
    const pace = PLAYER_SPEED * (step === 'v_curfew' && rt.keys.has('shift') ? SPRINT_FACTOR : 1)
    if (moving || shoved) {
      const ox = rt.pos.x
      const oz = rt.pos.z
      let mx = (vx * pace + rt.push.x) * dt
      let mz = (vz * pace + rt.push.z) * dt
      if (rt.target && moving) {
        // never run past the spot that was tapped
        const left = Math.hypot(rt.target.x - ox, rt.target.z - oz)
        const want = Math.hypot(mx, mz)
        if (want > left) {
          mx *= left / want
          mz *= left / want
        }
      }
      // Move in short steps, checking walls after each: at this pace one frame can cover most of a metre.
      const steps = Math.max(1, Math.ceil(Math.hypot(mx, mz) / MOVE_STEP))
      for (let i = 0; i < steps; i++) {
        const px = rt.pos.x
        rt.pos.x += mx / steps
        rt.pos.z += mz / steps
        for (const c of colliders.circles) {
          const dx = rt.pos.x - c.x
          const dz = rt.pos.z - c.z
          const d = Math.hypot(dx, dz)
          const min = c.r + 0.3
          if (d < min && d > 1e-4) {
            rt.pos.x = c.x + (dx / d) * min
            rt.pos.z = c.z + (dz / d) * min
          }
        }
        for (const r of colliders.rects) {
          const pad = 0.3
          if (rt.pos.x > r.x0 - pad && rt.pos.x < r.x1 + pad && rt.pos.z > r.z0 - pad && rt.pos.z < r.z1 + pad) {
            // push out through whichever side is nearest
            const left = rt.pos.x - (r.x0 - pad)
            const right = r.x1 + pad - rt.pos.x
            const top = rt.pos.z - (r.z0 - pad)
            const bottom = r.z1 + pad - rt.pos.z
            const m = Math.min(left, right, top, bottom)
            if (m === left) rt.pos.x = r.x0 - pad
            else if (m === right) rt.pos.x = r.x1 + pad
            else if (m === top) rt.pos.z = r.z0 - pad
            else rt.pos.z = r.z1 + pad
          }
        }
        confine(def.zone, rt.pos, outside, px)
      }
      // Walking into a wall towards a tapped spot: give up instead of jogging on the spot.
      if (rt.target && Math.hypot(rt.pos.x - ox, rt.pos.z - oz) < pace * dt * 0.3) {
        stuck.current += dt
        if (stuck.current > 0.4) {
          rt.target = null
          stuck.current = 0
        }
      } else stuck.current = 0
      if (moving) {
        rt.facing = Math.atan2(vx, vz)
        gait.current.phase += dt * Math.min(MAX_CADENCE, pace * STRIDE)
      }
    }
    rt.push.multiplyScalar(Math.exp(-dt * 7))
    rt.moving = moving
    gait.current.amp += ((moving && rt.y === 0 ? RUN_SWING : 0) - gait.current.amp) * Math.min(1, dt * 9)

    // jumping
    if (rt.y > 0 || rt.vy > 0) {
      rt.y += rt.vy * dt
      rt.vy -= GRAVITY * dt
      if (rt.y <= 0) {
        rt.y = 0
        rt.vy = 0
      }
    }

    outer.current.position.set(rt.pos.x, rt.y, rt.pos.z)
    let turn = rt.facing - outer.current.rotation.y
    turn = Math.atan2(Math.sin(turn), Math.cos(turn))
    outer.current.rotation.y += turn * Math.min(1, dt * 11)
  })

  return (
    <group ref={outer} scale={sizeIn(def.year)}>
      <Figure look={CAST[who].player[outfit]} gait={gait} />
    </group>
  )
}

/** Third-person camera: behind and slightly to the right of the player. Drag to look around. */
function CameraRig() {
  const eye = useRef(new Vector3())
  const want = useMemo(() => new Vector3(), [])
  const aim = useMemo(() => new Vector3(), [])
  const started = useRef(false)
  const zone = useGame((s) => stepDef(s.step).zone)
  // the parked lorry is tall enough to swallow the camera, so it counts as a building while it is there
  const lorry = useGame((s) => lorryParked(s.step))
  const blockers = useMemo(() => collidersFor(zone, lorry).rects, [zone, lorry])

  useFrame(({ camera, size, clock }, rawDt) => {
    const dt = Math.min(rawDt, 0.05)
    const portrait = size.width < size.height
    const cam = camera as PerspectiveCamera
    let fov = portrait ? 64 : 50

    // swing back behind the player while they walk, unless they just looked around themselves
    if (rt.moving && performance.now() - rt.lastLook > 1400) {
      let d = rt.facing - rt.camYaw
      d = Math.atan2(Math.sin(d), Math.cos(d))
      if (Math.abs(d) < 2.4) rt.camYaw += d * Math.min(1, dt * 1.8)
    }

    const fx = Math.sin(rt.camYaw)
    const fz = Math.cos(rt.camYaw)
    const cp = Math.cos(rt.camPitch)
    const sp = Math.sin(rt.camPitch)
    const tx = rt.pos.x - fz * 0.42
    const ty = 1.3 + rt.y * 0.6
    const tz = rt.pos.z + fx * 0.42

    // pull the camera in rather than let it end up inside a building
    let dist = portrait ? 5.2 : 4.2
    for (let i = 0; i < 9; i++) {
      const cx = tx - fx * cp * dist
      const cz = tz - fz * cp * dist
      const cy = ty + sp * dist
      let inside = false
      if (cy < 4.4) {
        for (const r of blockers) {
          if (cx > r.x0 - 0.2 && cx < r.x1 + 0.2 && cz > r.z0 - 0.2 && cz < r.z1 + 0.2) {
            inside = true
            break
          }
        }
      }
      if (!inside) break
      dist *= 0.8
    }
    want.set(tx - fx * cp * dist, Math.max(0.3, ty + sp * dist), tz - fz * cp * dist)
    if (!started.current || eye.current.distanceTo(want) > 12) {
      eye.current.copy(want)
      started.current = true
    } else {
      eye.current.lerp(want, 1 - Math.exp(-dt * 12))
    }
    camera.position.copy(eye.current)
    if (rt.shake > 0.01) {
      const t = clock.elapsedTime * 40
      camera.position.x += Math.sin(t) * rt.shake * 0.12
      camera.position.y += Math.cos(t * 1.3) * rt.shake * 0.1
      rt.shake *= Math.exp(-dt * 5)
    }
    aim.set(tx + fx * 2, ty + 0.15, tz + fz * 2)

    // a cut-scene takes the camera over, gliding in from this view and back out to it
    const shot = cinematicPose()
    if (shot) {
      camera.position.lerp(shot.pos, shot.weight)
      aim.lerp(shot.look, shot.weight)
      // an upright phone sees a narrow slice, so its shots are opened out
      fov += (Math.min(72, shot.fov * (portrait ? 1.5 : 1)) - fov) * shot.weight
    }
    if (Math.abs(cam.fov - fov) > 0.01) {
      cam.fov = fov
      cam.updateProjectionMatrix()
    }
    camera.lookAt(aim)
  })
  return null
}

/* ---------- the old home at the jungle's edge ---------- */

/** A point a little behind the player on the way to the lorry: where an escorting soldier walks. */
function escortSpot(sideways: number): readonly [number, number] {
  const dx = POS.board[0] - rt.pos.x
  const dz = POS.board[1] - rt.pos.z
  const d = Math.hypot(dx, dz) || 1
  return [rt.pos.x - (dx / d) * 1.5 - (dz / d) * sideways, rt.pos.z - (dz / d) * 1.5 + (dx / d) * sideways]
}

function HomeScene() {
  const step = useGame((s) => s.step)
  const latex = useGame((s) => s.latex)
  const night = step === 'p_night'
  const raid = step.startsWith('r_')
  const march = step === 'r_march'
  const morning = step === 'p_morning'
  const papaAt = raid ? POS.papaRaid : morning ? POS.papaHome : POS.papaEstate
  const who = useGame((s) => s.character)
  const family = CAST[who]
  const papa = raid ? family.papa50 : family.papa48
  const { mama, mei } = family
  // only Ah Seng's family is taken by force, with soldiers walking behind them
  const escorted = march && who === 'seng'

  return (
    <>
      <House x={HOUSE.x} z={HOUSE.z} night={night || raid} />
      {(night || raid) && <pointLight position={[0.6, 2.4, 0.2]} color="#ffb866" intensity={raid ? 10 : 26} distance={22} decay={1.6} />}
      {ESTATE.map((t) => (
        <TappingCup key={t.id} x={t.x} z={t.z} glow={t.latex && step === 'p_collect' && !latex.includes(t.id)} />
      ))}
      <VegetablePatch x={-7.5} z={4.5} />
      <LogFence from={[-24, ROAD_Z + 2.6]} to={[26, ROAD_Z + 2.6]} />

      {march ? (
        <>
          <Walker from={POS.papaRaid} goal={() => [POS.board[0] + 1.4, POS.board[1] - 1.6]} speed={2.6} {...papa} />
          <Walker from={POS.mama} goal={() => [POS.board[0] - 0.2, POS.board[1] - 2]} speed={2.4} {...mama} />
          <Walker from={POS.mei} goal={() => [POS.board[0] - 1.2, POS.board[1] - 1.4]} speed={2.4} scale={0.6} {...mei} />
        </>
      ) : (
        <>
          {!night && <Person id="papa" at={papaAt} rot={raid ? 0.3 : -0.6} {...papa} />}
          <Person id="mama" at={POS.mama} rot={0.2} {...mama} />
          {!night && <Person at={POS.mei} rot={0.5} scale={0.6} {...mei} />}
        </>
      )}

      {night && (
        <>
          <Person id="strangers" at={POS.stranger1} rot={1.3} shirt="#4d5a3c" pants="#3b4532" hat="cap" hatColor="#3b4532" longSleeves rifle />
          <Person id="strangers" at={POS.stranger2} rot={1.2} shirt="#56603e" pants="#3b4532" hat="cap" hatColor="#3b4532" longSleeves />
        </>
      )}

      {morning && (
        <>
          <Person id="ali" at={POS.ali} rot={0.4} shirt="#7fa37a" pants="#6b4a30" skin="#b9855a" hat="songkok" hatColor="#17171c" longSleeves sarong />
          <Bicycle x={POS.ali[0] - 1.3} z={POS.ali[1] + 0.5} />
        </>
      )}

      {raid && (
        <>
          <Truck x={TRUCK.x} z={TRUCK.z} tapId="truck" tapAt={POS.board} lights />
          <Truck x={-7.5} z={TRUCK.z + 0.2} lights />
          <Person at={POS.officer} rot={3.1} shirt="#bfae82" pants="#a8966c" skin="#e9c7a8" hair="#7a5c34" hat="cap" hatColor="#6b5b3a" />
          {RAID_SOLDIERS.map(([x, z, rot], i) =>
            escorted && i >= 4 && i <= 5 ? (
              <Walker key={i} from={[x, z]} goal={() => escortSpot(i === 4 ? 0.9 : -0.9)} speed={5.2} {...SOLDIER} />
            ) : (
              <Person key={i} at={[x, z]} rot={rot} {...SOLDIER} skin={i % 2 ? '#b9855a' : '#d9b08a'} />
            ),
          )}
        </>
      )}

      {step === 'r_pack' && <ItemModel id="luggage" shape="bundle" x={POS.luggage[0]} z={POS.luggage[1]} />}
    </>
  )
}

/** While the family is marched to the lorry, soldiers shove anyone who stops or turns back. */
function MarchSystem() {
  const best = useRef(Infinity)
  const idle = useRef(0)
  useFrame((_, dt) => {
    const s = useGame.getState()
    if (s.step !== 'r_march') {
      best.current = Infinity
      idle.current = 0
      return
    }
    if (isBlocked(s)) return
    const d = Math.hypot(POS.board[0] - rt.pos.x, POS.board[1] - rt.pos.z)
    if (d < best.current - 0.15) {
      best.current = d
      idle.current = 0
    } else {
      idle.current += dt
      if (idle.current > 2.2) {
        marchPush()
        idle.current = 0.7
      }
    }
  })
  return null
}

/* ---------- the New Village ---------- */

/** Leaflets drifting down over the village at night. */
function Leaflets() {
  const ref = useRef<InstancedMesh>(null!)
  const N = 46
  const seeds = useMemo(() => Array.from({ length: N }, () => [Math.random(), Math.random(), Math.random(), Math.random()]), [])
  const o = useMemo(() => new Object3D(), [])
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    seeds.forEach(([a, b, c, d], i) => {
      const fall = (t * (0.07 + c * 0.05) + d) % 1
      const landed = i < 9
      o.position.set(
        VPOS.leaflet[0] - 9 + a * 18 + (landed ? 0 : Math.sin(t * 1.3 + i) * 0.7),
        landed ? 0.03 : 16 * (1 - fall),
        VPOS.leaflet[1] - 6 + b * 12 + (landed ? 0 : Math.cos(t * 1.1 + i * 2) * 0.7),
      )
      if (landed) o.rotation.set(-Math.PI / 2, 0, a * 6)
      else o.rotation.set(t * (1 + c) + i, t * 0.7 + i, Math.sin(t * 2 + i))
      o.updateMatrix()
      ref.current.setMatrixAt(i, o.matrix)
    })
    ref.current.instanceMatrix.needsUpdate = true
  })
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, N]} frustumCulled={false}>
      <planeGeometry args={[0.2, 0.28]} />
      <meshBasicMaterial color="#c5cad3" side={DoubleSide} />
    </instancedMesh>
  )
}

/** People who are simply part of village life. */
const BYSTANDERS: { at: [number, number]; rot: number; look: Look }[] = [
  { at: [131, 14.6], rot: 1.2, look: { shirt: '#8f9bb0', pants: '#2c2c34', bun: true, longSleeves: true } },
  { at: [133.4, 15], rot: -1.4, look: { shirt: '#b98f7a', pants: '#3a3340', bun: true } },
  { at: [147.6, 8.2], rot: 2.4, look: { shirt: '#d6cfbd', pants: '#4a4a44', hat: 'straw' } },
  { at: [124.6, -8.4], rot: 0.4, look: { shirt: '#7d8a6a', pants: '#3b3b3b', skin: '#c9966a' } },
  { at: [153.5, 27.6], rot: -2.2, look: { shirt: '#c9b27a', pants: '#5a4638', shorts: true } },
]

const aimBriggs = () => cineAim('briggs')
/** While the officer reports to him in the cut-scene, Briggs plays his model's "Listen" animation. */
const poseBriggs = () => {
  const t = cineTime('briggs')
  return t >= 5 && t < 9.1 ? 'Listen' : null
}
const aimAide = () => cineAim('aide')

function VillageScene() {
  const step = useGame((s) => s.step)
  const side = useGame((s) => s.side)
  const bundles = useGame((s) => s.bundles)
  const def = stepDef(step)
  const night = def.mood === 'night'
  const y1950 = def.year === '1950'
  const older = def.year === '1960'
  const atGate = step === 'v_gate' || step === 'v_friends'
  // on arrival the father is still by the lorry, where he speaks to the player
  const papaByGate = atGate || step === 'v_arrive' || step === 'v_post' || step === 'v_briggs'
  const cine = useGame((s) => s.cine)

  const who = useGame((s) => s.character)
  const family = CAST[who]
  const papa: Look = { ...family.papa50, hair: older ? '#8a8a88' : '#1f1812' }
  const mama: Look = { ...family.mama, hair: older ? '#77777a' : '#1f1812' }
  const mei = family.mei
  // the two children the player did not choose wait outside the gate
  const [friendA, friendB] = CHARACTERS.filter((c) => c !== who)
  const meiSize = older ? 0.9 : def.year === '1955' ? 0.76 : 0.6

  return (
    <>
      <Village night={night} lit={night || def.mood === 'dusk'} year={def.year} gateOpen={(def.outside ?? 0) > 0} sign={family.gateSign} />
      {y1950 && <Truck x={PLACES.lorry.x} z={PLACES.lorry.z} />}

      {/* the family */}
      {step === 'v_curfew' ? (
        <Walker from={[VPOS.curfewStart[0] - 1.5, VPOS.curfewStart[1] + 1]} goal={() => [rt.pos.x - 1.2, rt.pos.z + 1.1]} speed={(PLAYER_SPEED * SPRINT_FACTOR + 0.4) / MOVE_SPEED_MULTIPLIER} {...papa} />
      ) : (
        <Person
          id={atGate ? undefined : 'papa'}
          at={papaByGate ? VPOS.papaGate : night ? [VPOS.leaflet[0] + 1.6, VPOS.leaflet[1] + 1] : VPOS.papaHome}
          rot={papaByGate ? -1.2 : 2.6}
          {...papa}
        />
      )}
      <Person id="mama" at={VPOS.mamaHome} rot={3} {...mama} />
      {!night && step !== 'v_curfew' && <Person id="mei" at={VPOS.meiHome} rot={2.8} scale={meiSize} {...mei} />}

      {/* the people who run the place */}
      {y1950 && (
        <>
          <Person id="sergeant" at={VPOS.sergeant} rot={0} model="constable" shirt="#b9a87c" pants="#a8966c" skin="#b9855a" hat="cap" hatColor="#2c3a52" />
          <Person id="guard" at={VPOS.guard} rot={-1.4} {...SOLDIER} />
          <Person at={[101.8, 5.2]} rot={1.6} {...SOLDIER} skin="#d9b08a" />
        </>
      )}
      {(y1950 || older) && (
        <Person
          id="ali"
          at={VPOS.aliGate}
          rot={1.2}
          shirt="#6f7a52"
          pants="#5a6142"
          skin="#b9855a"
          hat="songkok"
          hatColor="#17171c"
          longSleeves
          rifle={y1950}
          hair={older ? '#8a8a88' : '#1f1812'}
        />
      )}
      {BRIGGS_STEPS.includes(step) && (
        <>
          <MapTable {...PLACES.command} />
          <Person id="briggs" at={VPOS.briggs} rot={0} aim={aimBriggs} pose={poseBriggs} {...BRIGGS} />
          <Person at={VPOS.aide} rot={-2.05} aim={aimAide} {...AIDE} />
          <pointLight
            position={[VPOS.briggs[0] + 0.9, 2.5, VPOS.briggs[1] + 2.4]}
            color="#ffe2b4"
            intensity={cine === 'briggs' ? 15 : 6}
            distance={9}
            decay={1.6}
          />
        </>
      )}
      {(night || def.mood === 'dusk' || cine === 'chop') && (
        <pointLight position={[VPOS.clerk[0] + 0.5, 1.95, VPOS.clerk[1] + 1.25]} color="#ffd9a0" intensity={cine === 'chop' ? 14 : 8} distance={9} decay={1.6} />
      )}
      <Person id="clerk" at={VPOS.clerk} rot={0} shirt="#e3ddcc" pants="#4a4a52" skin="#c9966a" longSleeves />
      <RationStamp x={RATION_CARD[0]} y={RATION_CARD[1]} z={RATION_CARD[2]} stamped={y1950 && stepIndex(step) > stepIndex('v_ration')} due={step === 'v_ration'} />
      <Person id="wong" at={VPOS.wong} rot={Math.PI} shirt="#d8d2c0" pants="#3a3a44" hair={older ? '#8a8a88' : '#2a221c'} />
      <Person id="cikgu" at={VPOS.cikgu} rot={-2.4} shirt="#f0ece0" pants="#30384a" longSleeves bun />

      {BYSTANDERS.map((b, i) => (
        <Person key={i} at={b.at} rot={b.rot} {...b.look} />
      ))}

      {/* the optional mission */}
      {y1950 && step !== 'v_curfew' && !night && (
        <Person
          id="nenek"
          at={side === 'carry' || side === 'done' ? VPOS.nenekDoor : VPOS.nenekLorry}
          rot={side === 'carry' || side === 'done' ? 0 : 0.8}
          scale={0.9}
          shirt="#6f6a8a"
          pants="#2a2a30"
          hair="#b9b9b6"
          bun
          longSleeves
          sarong
        />
      )}
      {y1950 &&
        side === 'active' &&
        BUNDLES.filter((b) => !bundles.includes(b.id)).map((b) => <ItemModel key={b.id} id={`bundle:${b.id}`} shape="bundle" x={b.x} z={b.z} blue />)}

      {/* moments in the story */}
      {step === 'v_whisper' && <Person id="keong" at={VPOS.keong} rot={2.4} shirt="#4a4a40" pants="#2b2b2b" hat="cap" hatColor="#2f2f2a" longSleeves />}
      {atGate && (
        <>
          <Person at={VPOS.amin} rot={1.4} scale={0.84} {...CAST[friendA].player.work} />
          <Person at={VPOS.ravi} rot={1.7} scale={0.84} {...CAST[friendB].player.work} />
        </>
      )}
      {step === 'v_night' && <Leaflets />}
      {step === 'y_radio' && (
        <>
          <Person at={[145.6, 14]} rot={2.6} shirt="#8f9bb0" pants="#2c2c34" hat="straw" />
          <Person at={[143.6, 13.6]} rot={3} shirt="#b98f7a" pants="#3a3340" bun sarong />
          <Person at={[146.4, 15.2]} rot={-2.2} shirt="#6f7a52" pants="#5a6142" skin="#b9855a" hat="songkok" hatColor="#17171c" />
        </>
      )}
      {step === 'e_child' && (
        <Walker from={[VPOS.child[0] + 9, VPOS.child[1] + 1]} goal={() => [rt.pos.x + 1.3, rt.pos.z + 0.4]} speed={5} scale={0.62} shirt="#ece8dc" pants="#b39a68" shorts />
      )}
    </>
  )
}

/* ---------- markers, interaction, the on-screen pointer ---------- */

function Markers() {
  const step = useGame((s) => s.step)
  const latex = useGame((s) => s.latex)
  const side = useGame((s) => s.side)
  const bundles = useGame((s) => s.bundles)
  const list = useMemo(() => buildInteractables(useGame.getState()), [step, latex, side, bundles])
  const cine = useGame((s) => s.cine)
  if (cine) return null
  return (
    <>
      {list
        .filter((i) => i.kind !== 'talk')
        .map((i) => (
          <Marker key={i.id} x={i.x} z={i.z} h={i.marker} small={i.small} blue={i.kind === 'side'} />
        ))}
    </>
  )
}

/** Each frame: is the player next to something usable? Story objectives win ties. */
function InteractionSystem() {
  useFrame(() => {
    const s = useGame.getState()
    if (isBlocked(s)) return
    const list = buildInteractables(s)
    let best: Interactable | null = null
    let bestD = Infinity
    for (const it of list) {
      const d = Math.hypot(rt.pos.x - it.x, rt.pos.z - it.z)
      if (d >= it.r) continue
      if (it.auto || rt.pending === it.id) {
        rt.pending = null
        if (!it.auto) rt.target = null
        it.run()
        return
      }
      const score = d - (it.kind === 'main' ? 0.8 : it.kind === 'side' ? 0.4 : 0)
      if (score < bestD) {
        best = it
        bestD = score
      }
    }
    const id = best ? best.id : null
    if (id !== s.nearby) useGame.setState({ nearby: id })
  })
  return null
}

/**
 * The on-screen pointer to the story's current goal, with its distance. From behind the player you
 * cannot always see where to go, so the pointer slides to the screen edge when the goal is out of view.
 */
function Waypoint() {
  const v = useMemo(() => new Vector3(), [])
  useFrame(({ camera }) => {
    const el = ui.waypoint
    if (!el) return
    const s = useGame.getState()
    let best: Interactable | null = null
    let bestD = Infinity
    if (!isBlocked(s)) {
      for (const it of buildInteractables(s)) {
        if (it.small || it.kind !== 'main') continue
        const d = Math.hypot(rt.pos.x - it.x, rt.pos.z - it.z)
        if (d < bestD) {
          best = it
          bestD = d
        }
      }
    }
    if (!best) {
      el.style.display = 'none'
      return
    }
    v.set(best.x, best.marker, best.z).project(camera)
    const behind = v.z > 1
    let sx = behind ? -v.x : v.x
    let sy = behind ? -v.y : v.y
    const k = Math.max(Math.abs(sx) / 0.86, Math.abs(sy) / 0.74)
    const off = behind || k > 1
    if (!off && bestD < 7) {
      el.style.display = 'none'
      return
    }
    if (off) {
      sx /= Math.max(k, 1e-3)
      sy /= Math.max(k, 1e-3)
    }
    el.style.display = 'flex'
    el.style.left = `${(sx * 0.5 + 0.5) * 100}%`
    el.style.top = `${(-sy * 0.5 + 0.5) * 100}%`
    el.classList.toggle('edge', off)
    const label = `${Math.round(bestD)} m`
    const text = el.lastElementChild as HTMLElement
    if (text.textContent !== label) text.textContent = label
  })
  return null
}

function World() {
  const zone = useGame((s) => stepDef(s.step).zone)
  return zone === 'home' ? <HomeScene /> : <VillageScene />
}

export default function IslandScreen() {
  useEffect(() => {
    const MOVE = ['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift']
    // keys typed into a text box (the AI helper's question field) belong to the text box
    const typing = (e: KeyboardEvent) => e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement
    const down = (e: KeyboardEvent) => {
      if (typing(e)) return
      const k = e.key.toLowerCase()
      const s = useGame.getState()
      if (s.cine) {
        // Space or Esc skips a cut-scene
        if ((k === ' ' || k === 'escape') && !e.repeat) {
          e.preventDefault()
          skipCinematic()
        }
        if (!MOVE.includes(k)) return
      }
      if (MOVE.includes(k)) {
        rt.keys.add(k)
        if (k.startsWith('arrow')) e.preventDefault()
        return
      }
      if (e.repeat) return
      if (s.dialogue && ['1', '2', '3'].includes(k)) {
        const d = s.dialogue
        if (d.index === d.def.lines.length - 1 && d.def.choices) s.choose(Number(k) - 1)
        return
      }
      if (k === 'escape') {
        if (s.journalOpen) s.setJournal(false)
        else if (s.shopOpen) s.setShop(false)
        return
      }
      if (k === 'c' && !s.dialogue && !s.cardQueue.length && !s.shopOpen && !s.fade && !stepDef(s.step).overlay) {
        // C opens and closes the Characters archive
        s.setJournal(!(s.journalOpen && s.journalTab === 'figures'), 'figures')
        return
      }
      if (k !== 'e' && k !== ' ' && k !== 'enter') return
      if (e.target instanceof HTMLButtonElement && k !== 'e') return // let the focused button handle it
      if (k === ' ') e.preventDefault()
      if (s.cardQueue.length || s.journalOpen || s.shopOpen) return
      if (s.dialogue) s.advance()
      else if (k === ' ') {
        if (!isBlocked(s) && rt.y === 0) rt.vy = JUMP
      } else triggerNearby()
    }
    const up = (e: KeyboardEvent) => rt.keys.delete(e.key.toLowerCase())
    const clear = () => rt.keys.clear()
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', clear)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', clear)
      clear()
      stopCinematic()
    }
  }, [])

  // The mouse or one finger does both jobs: a short tap walks or uses things, a drag turns the camera.
  const drag = useRef({ id: -1, x: 0, y: 0, moved: 0 })
  const onDown = (e: ReactPointerEvent) => {
    if ((e.target as HTMLElement).tagName !== 'CANVAS') return
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: 0 }
  }
  const onMove = (e: ReactPointerEvent) => {
    const d = drag.current
    if (d.id !== e.pointerId) return
    const dx = e.clientX - d.x
    const dy = e.clientY - d.y
    d.x = e.clientX
    d.y = e.clientY
    d.moved += Math.abs(dx) + Math.abs(dy)
    if (d.moved > 10) {
      rt.camYaw += dx * 0.005
      rt.camPitch = Math.min(0.95, Math.max(-0.12, rt.camPitch + dy * 0.004))
      rt.lastLook = performance.now()
    }
  }
  const onUp = (e: ReactPointerEvent) => {
    const d = drag.current
    if (d.id !== e.pointerId) return
    d.id = -1
    if (d.moved <= 10 && tap.action) tap.action()
    tap.action = null
  }
  const onCancel = () => {
    drag.current.id = -1
    tap.action = null
  }

  return (
    <div className="screen" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onCancel}>
      <Canvas shadows dpr={[1, LOW_QUALITY ? 1.25 : 1.75]} camera={{ fov: 50, near: 0.25, far: 3400, position: [0, 3, 10] }}>
        <Atmosphere />
        <Terrain />
        <Grass />
        <Forest />
        <TropicalPlants />
        <World />
        <Markers />
        <Player />
        <CameraRig />
        <InteractionSystem />
        <MarchSystem />
        <Waypoint />
      </Canvas>
      <Hud />
    </div>
  )
}

