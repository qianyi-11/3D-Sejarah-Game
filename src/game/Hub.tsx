import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react'
import { Color, Vector3, type Group } from 'three'
import { CHARACTERS, useGame, type Character } from '../state/store'
import { CAST } from './cast'
import { useT } from '../i18n'
import LangToggle from '../ui/LangToggle'

type IslandId = 'briggs' | 'jepun' | 'merdeka'
const ISLANDS: { id: IslandId; locked: boolean }[] = [
  { id: 'jepun', locked: true },
  { id: 'briggs', locked: false },
  { id: 'merdeka', locked: true },
]

type Layout = Record<IslandId, { pos: [number, number, number]; scale: number }>
function layoutFor(aspect: number): Layout {
  if (aspect < 0.9) {
    return {
      briggs: { pos: [0, 0, 5.5], scale: 0.9 },
      jepun: { pos: [-5, 0, -13], scale: 0.7 },
      merdeka: { pos: [5, 0, -13], scale: 0.7 },
    }
  }
  return {
    briggs: { pos: [0, 0, 0.5], scale: 1.1 },
    jepun: { pos: [-12, 0, -7], scale: 0.85 },
    merdeka: { pos: [12, 0, -7], scale: 0.85 },
  }
}

const hsl = { h: 0, s: 0, l: 0 }
/** Locked islands are drawn in a washed-out grey-blue. */
function tone(hex: string, locked: boolean): Color {
  const c = new Color(hex)
  if (locked) {
    c.getHSL(hsl)
    c.setHSL(0.56, 0.08, hsl.l * 0.75 + 0.2)
  }
  return c
}

function MiniHouse({ x, z, rot = 0, locked }: { x: number; z: number; rot?: number; locked: boolean }) {
  return (
    <group position={[x, 0, z]} rotation-y={rot}>
      <mesh position-y={0.3} castShadow>
        <boxGeometry args={[0.8, 0.6, 0.65]} />
        <meshStandardMaterial color={tone('#b98552', locked)} flatShading />
      </mesh>
      <mesh position-y={0.82} rotation-y={Math.PI / 4} scale={[1, 1, 0.82]} castShadow>
        <coneGeometry args={[0.72, 0.45, 4]} />
        <meshStandardMaterial color={tone('#7a4f2e', locked)} flatShading />
      </mesh>
    </group>
  )
}

function MiniTree({ x, z, palm, locked }: { x: number; z: number; palm?: boolean; locked: boolean }) {
  return (
    <group position={[x, 0, z]}>
      <mesh position-y={palm ? 0.7 : 0.45} castShadow>
        <cylinderGeometry args={[0.06, 0.1, palm ? 1.4 : 0.9, 5]} />
        <meshStandardMaterial color={tone('#7a5a3a', locked)} flatShading />
      </mesh>
      <mesh position-y={palm ? 1.45 : 1.1} scale={palm ? [1.5, 0.35, 1.5] : [1, 1, 1]} castShadow>
        <icosahedronGeometry args={[0.5, 0]} />
        <meshStandardMaterial color={tone(palm ? '#5aa55a' : '#3f8a45', locked)} flatShading />
      </mesh>
    </group>
  )
}

function BriggsDecor({ locked }: { locked: boolean }) {
  const posts = useMemo(() => Array.from({ length: 18 }, (_, i) => (i / 18) * Math.PI * 2), [])
  return (
    <>
      <MiniHouse x={-1.3} z={-0.8} locked={locked} />
      <MiniHouse x={0.2} z={-1.5} rot={0.3} locked={locked} />
      <MiniHouse x={-0.6} z={0.9} rot={-0.2} locked={locked} />
      <MiniHouse x={1.3} z={0.5} rot={0.5} locked={locked} />
      {posts.map((a) => (
        <mesh key={a} position={[Math.cos(a) * 3.3, 0.3, Math.sin(a) * 3.3]}>
          <cylinderGeometry args={[0.05, 0.05, 0.6, 5]} />
          <meshStandardMaterial color="#6b5a45" flatShading />
        </mesh>
      ))}
      <mesh position-y={0.45} rotation-x={Math.PI / 2}>
        <torusGeometry args={[3.3, 0.02, 4, 40]} />
        <meshStandardMaterial color="#555" />
      </mesh>
      <mesh position-y={0.25} rotation-x={Math.PI / 2}>
        <torusGeometry args={[3.3, 0.02, 4, 40]} />
        <meshStandardMaterial color="#555" />
      </mesh>
      {/* watchtower */}
      <group position={[2.3, 0, -1.9]}>
        <mesh position-y={0.8} castShadow>
          <boxGeometry args={[0.28, 1.6, 0.28]} />
          <meshStandardMaterial color="#6b5a45" flatShading />
        </mesh>
        <mesh position-y={1.65} castShadow>
          <boxGeometry args={[0.8, 0.12, 0.8]} />
          <meshStandardMaterial color="#8a6f4d" flatShading />
        </mesh>
        <mesh position-y={2.2} rotation-y={Math.PI / 4} castShadow>
          <coneGeometry args={[0.7, 0.4, 4]} />
          <meshStandardMaterial color="#7a4f2e" flatShading />
        </mesh>
      </group>
      <MiniTree x={-3.9} z={0.6} locked={locked} />
      <MiniTree x={3.8} z={1.4} locked={locked} />
      <MiniTree x={0.6} z={3.9} locked={locked} />
      <MiniTree x={-2.6} z={-3.1} locked={locked} />
    </>
  )
}

function JepunDecor({ locked }: { locked: boolean }) {
  return (
    <>
      <MiniHouse x={-0.9} z={-0.4} locked={locked} />
      <MiniHouse x={0.9} z={0.6} rot={0.4} locked={locked} />
      <MiniHouse x={0.3} z={-1.8} rot={-0.3} locked={locked} />
      <MiniTree x={-2.8} z={1.2} palm locked={locked} />
      <MiniTree x={2.9} z={-1} palm locked={locked} />
      <MiniTree x={-1.6} z={2.8} palm locked={locked} />
      <MiniTree x={2.2} z={2.4} palm locked={locked} />
    </>
  )
}

function MerdekaDecor({ locked }: { locked: boolean }) {
  return (
    <>
      <mesh position-y={0.5} castShadow>
        <boxGeometry args={[2.6, 1, 1.6]} />
        <meshStandardMaterial color={tone('#e6d7b8', locked)} flatShading />
      </mesh>
      <mesh position={[0, 1.6, 0]} castShadow>
        <boxGeometry args={[0.6, 1.4, 0.6]} />
        <meshStandardMaterial color={tone('#e6d7b8', locked)} flatShading />
      </mesh>
      <mesh position={[0, 2.5, 0]} rotation-y={Math.PI / 4} castShadow>
        <coneGeometry args={[0.55, 0.5, 4]} />
        <meshStandardMaterial color={tone('#a0522d', locked)} flatShading />
      </mesh>
      <mesh position={[2.3, 1.1, 1.2]}>
        <cylinderGeometry args={[0.04, 0.04, 2.2, 5]} />
        <meshStandardMaterial color="#ddd" />
      </mesh>
      <mesh position={[2.65, 1.95, 1.2]}>
        <boxGeometry args={[0.7, 0.4, 0.03]} />
        <meshStandardMaterial color={tone('#c33', locked)} />
      </mesh>
      <MiniTree x={-2.8} z={1.6} locked={locked} />
      <MiniTree x={-2.2} z={-2.4} locked={locked} />
    </>
  )
}

const tmp = new Vector3()

function MiniIsland({
  id,
  locked,
  pos,
  scale,
  onPick,
}: {
  id: IslandId
  locked: boolean
  pos: [number, number, number]
  scale: number
  onPick: () => void
}) {
  const ref = useRef<Group>(null!)
  const [hover, setHover] = useState(false)
  const phase = useMemo(() => Math.random() * 6, [])
  useFrame(({ clock }) => {
    ref.current.position.y = Math.sin(clock.elapsedTime * 0.8 + phase) * 0.12
    const s = scale * (hover && !locked ? 1.06 : 1)
    ref.current.scale.lerp(tmp.set(s, s, s), 0.15)
  })
  useEffect(() => () => void (document.body.style.cursor = ''), [])
  return (
    <group position={pos}>
      <group
        ref={ref}
        scale={scale}
        onPointerDown={(e) => {
          e.stopPropagation()
          if (!locked) onPick()
        }}
        onPointerOver={() => {
          if (locked) return
          setHover(true)
          document.body.style.cursor = 'pointer'
        }}
        onPointerOut={() => {
          setHover(false)
          document.body.style.cursor = ''
        }}
      >
        <mesh position-y={-0.5} receiveShadow castShadow>
          <cylinderGeometry args={[4.5, 4.9, 1, 22]} />
          <meshStandardMaterial color={tone('#86b96b', locked)} flatShading />
        </mesh>
        <mesh position-y={-0.95}>
          <cylinderGeometry args={[5.2, 5.6, 0.5, 22]} />
          <meshStandardMaterial color={tone('#ecdca6', locked)} flatShading />
        </mesh>
        {id === 'briggs' && <BriggsDecor locked={locked} />}
        {id === 'jepun' && <JepunDecor locked={locked} />}
        {id === 'merdeka' && <MerdekaDecor locked={locked} />}
      </group>
    </group>
  )
}

function HubRig() {
  const camera = useThree((s) => s.camera)
  const size = useThree((s) => s.size)
  useEffect(() => {
    const a = size.width / size.height
    const k = a < 0.9 ? Math.max(1, 0.72 / a) : Math.max(1, 1.45 / a)
    camera.position.set(0, 15 * k, 27 * k)
    camera.lookAt(0, 0, a < 0.9 ? -3 : -1)
  }, [camera, size])
  return null
}

/** Pins the HTML island labels to their islands on screen. */
function LabelProjector({ layout, refs }: { layout: Layout; refs: MutableRefObject<(HTMLDivElement | null)[]> }) {
  useFrame(({ camera, size }) => {
    ISLANDS.forEach((isl, i) => {
      const el = refs.current[i]
      if (!el) return
      const { pos, scale } = layout[isl.id]
      tmp.set(pos[0], -1, pos[2] + 5.4 * scale).project(camera)
      const half = el.offsetWidth / 2 + 6
      const x = Math.min(size.width - half, Math.max(half, (tmp.x * 0.5 + 0.5) * size.width))
      // on short windows the label would fall off the bottom, taking the Play button with it
      const y = Math.min(size.height - el.offsetHeight - 30, (-tmp.y * 0.5 + 0.5) * size.height)
      el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, 0)`
      el.style.opacity = '1'
    })
  })
  return null
}

function HubScene({ refs, onPlay }: { refs: MutableRefObject<(HTMLDivElement | null)[]>; onPlay: () => void }) {
  const size = useThree((s) => s.size)
  const layout = useMemo(() => layoutFor(size.width / size.height), [size])
  return (
    <>
      <color attach="background" args={['#bfe6f5']} />
      <hemisphereLight args={['#ffffff', '#7fb0c9', 1.5]} />
      <directionalLight
        position={[12, 22, 10]}
        intensity={2.2}
        color="#fff4dc"
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-22}
        shadow-camera-right={22}
        shadow-camera-top={22}
        shadow-camera-bottom={-22}
      />
      <mesh rotation-x={-Math.PI / 2} position-y={-1}>
        <circleGeometry args={[300, 40]} />
        <meshStandardMaterial color="#43add0" />
      </mesh>
      {ISLANDS.map((isl) => (
        <MiniIsland key={isl.id} id={isl.id} locked={isl.locked} {...layout[isl.id]} onPick={onPlay} />
      ))}
      <HubRig />
      <LabelProjector layout={layout} refs={refs} />
    </>
  )
}

/** Three children to play as. Each sees the same Emergency from a different home. */
function CharacterPicker({ onPick, onCancel }: { onPick: (c: Character) => void; onCancel: () => void }) {
  const t = useT()
  const completed = useGame((s) => s.completed)
  return (
    <div className="backdrop" onClick={onCancel}>
      <div className="card picker" onClick={(e) => e.stopPropagation()}>
        <h2>{t('pick.title')}</h2>
        <p className="hint">{t('pick.sub')}</p>
        <div className="kids">
          {CHARACTERS.map((c) => {
            const look = CAST[c].player.work
            return (
              <button key={c} className="kid" onClick={() => onPick(c)}>
                <span className="portrait" aria-hidden>
                  {look.hat === 'songkok' && <i className="hat" />}
                  <i className="head" style={{ background: look.skin }} />
                  <i className="body" style={{ background: look.shirt }} />
                </span>
                <strong>{t(`char.${c}.name`)}</strong>
                <span className="who">{t(`char.${c}.who`)}</span>
                <span className="see">{t(`char.${c}.see`)}</span>
                {completed.includes(c) && <em>✓ {t('pick.done')}</em>}
              </button>
            )
          })}
        </div>
        <button className="btn ghost small" onClick={onCancel}>
          {t('pick.cancel')}
        </button>
      </div>
    </div>
  )
}

export default function Hub() {
  const t = useT()
  const refs = useRef<(HTMLDivElement | null)[]>([])
  const checkpoint = useGame((s) => s.checkpoint)
  const finished = useGame((s) => s.finished)
  const fadeTo = useGame((s) => s.fadeTo)
  const enterIsland = useGame((s) => s.enterIsland)

  const [ready, setReady] = useState(false)
  const [picking, setPicking] = useState(false)

  // a story that is under way can be continued; otherwise the player first chooses who to be
  const midway = checkpoint !== 'p_intro' && !finished
  const play = () => (midway ? fadeTo(() => enterIsland()) : setPicking(true))
  const mainLabel = finished ? 'hub.replay' : midway ? 'hub.continue' : 'hub.play'

  return (
    <div className="screen">
      <Canvas shadows dpr={[1, 1.75]} camera={{ fov: 40, near: 1, far: 600, position: [0, 15, 27] }} onCreated={() => setReady(true)}>
        <HubScene refs={refs} onPlay={play} />
      </Canvas>
      <div className="ui">
        <header className="hub-head">
          <h1>{t('app.title')}</h1>
          <p>{t('app.tagline')}</p>
        </header>
        <div className="topright">
          <LangToggle />
        </div>
        {ISLANDS.map((isl, i) => (
          <div
            key={isl.id}
            ref={(el) => {
              refs.current[i] = el
            }}
            className={'isl-label' + (isl.locked ? ' locked' : '')}
          >
            <strong>{t(`hub.${isl.id}.title`)}</strong>
            <span>{t(`hub.${isl.id}.sub`)}</span>
            {isl.locked ? (
              <em>🔒 {t('hub.soon')}</em>
            ) : (
              <>
                <button className="btn" onClick={play}>
                  ▶ {t(mainLabel)}
                </button>
                {midway && (
                  <button className="link" onClick={() => setPicking(true)}>
                    {t('hub.restart')}
                  </button>
                )}
              </>
            )}
          </div>
        ))}
        {!ready && <div className="loading">{t('ui.loading')}</div>}
        <footer className="hub-foot">{t('hub.source')}</footer>
        {picking && (
          <CharacterPicker
            onCancel={() => setPicking(false)}
            onPick={(c) => {
              setPicking(false)
              fadeTo(() => enterIsland(c))
            }}
          />
        )}
      </div>
    </div>
  )
}
