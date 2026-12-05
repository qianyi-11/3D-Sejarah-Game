import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import {
  BackSide,
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  Fog,
  MeshBasicMaterial,
  MeshLambertMaterial,
  MeshStandardMaterial,
  Object3D,
  PlaneGeometry,
  ShaderMaterial,
  Vector3,
  type DirectionalLight,
  type Group,
  type HemisphereLight,
  type InstancedMesh,
  type Points,
  type PointsMaterial,
  type Texture,
} from 'three'
import { isBlocked, stepDef, useGame, type Mood } from '../state/store'
import { ESTATE, HOUSE_SIZE, HOUSES, PLACES, VILLAGE } from './layout'
import { LOW_QUALITY, rt, tap } from './runtime'
import { fbm, forestAt, grassAllowed, heightAt, SEA_LEVEL, villageDist } from './terrain'
import { bananaLeafTex, cloudTex, groundMaskTex, leafCardTex, litFromAbove, MASK, palmFrondTex, photo, photoMaterial } from './textures'

function mulberry32(seed: number) {
  let a = seed
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/* ---------- sky, sun and haze for each time of day ---------- */

interface Look {
  zenith: Color
  horizon: Color
  sunDir: Vector3
  sunColor: Color
  sun: number
  hemi: number
  hemiSky: Color
  hemiGround: Color
  fogNear: number
  fogFar: number
  stars: number
  cloud: Color
  cloudAlpha: number
  disc: number
}

const dir = (x: number, y: number, z: number) => new Vector3(x, y, z).normalize()

/** East is +x. The player usually walks into the New Village heading east, towards the morning sun. */
const LOOKS: Record<Mood, Look> = {
  day: {
    zenith: new Color('#2a66bd'),
    horizon: new Color('#c3d8e8'),
    sunDir: dir(0.5, 0.82, 0.42),
    sunColor: new Color('#fff3dc'),
    sun: 3.5,
    hemi: 0.85,
    hemiSky: new Color('#cfe2ff'),
    hemiGround: new Color('#6f6a4a'),
    fogNear: 55,
    fogFar: 600,
    stars: 0,
    cloud: new Color('#ffffff'),
    cloudAlpha: 0.95,
    disc: 1,
  },
  // low sun ahead, long shadows and warm haze between the trees
  morning: {
    zenith: new Color('#3668b0'),
    horizon: new Color('#ecdcc0'),
    sunDir: dir(0.8, 0.52, 0.3),
    sunColor: new Color('#ffdfae'),
    sun: 4.2,
    hemi: 1.0,
    hemiSky: new Color('#c6d6ee'),
    hemiGround: new Color('#6a5a40'),
    fogNear: 18,
    fogFar: 300,
    stars: 0,
    cloud: new Color('#fff1dc'),
    cloudAlpha: 0.9,
    disc: 1.6,
  },
  // thick grey mist before sunrise
  dawn: {
    zenith: new Color('#5d6f88'),
    horizon: new Color('#a9b1b6'),
    sunDir: dir(0.92, 0.14, -0.2),
    sunColor: new Color('#ffd4a6'),
    sun: 1.25,
    hemi: 0.78,
    hemiSky: new Color('#b7c2d2'),
    hemiGround: new Color('#4f5348'),
    fogNear: 3,
    fogFar: 62,
    stars: 0,
    cloud: new Color('#b9bfc6'),
    cloudAlpha: 0.6,
    disc: 0.5,
  },
  dusk: {
    zenith: new Color('#40598f'),
    horizon: new Color('#f2ab72'),
    sunDir: dir(-0.86, 0.16, 0.3),
    sunColor: new Color('#ff9d52'),
    sun: 2.6,
    hemi: 0.6,
    hemiSky: new Color('#b9a6c9'),
    hemiGround: new Color('#6a5a3e'),
    fogNear: 30,
    fogFar: 420,
    stars: 0.1,
    cloud: new Color('#ffc59a'),
    cloudAlpha: 0.9,
    disc: 1,
  },
  night: {
    zenith: new Color('#03060f'),
    horizon: new Color('#101b33'),
    sunDir: dir(0.35, 0.72, 0.5),
    sunColor: new Color('#9db4ff'),
    sun: 0.5,
    hemi: 0.22,
    hemiSky: new Color('#5a70b0'),
    hemiGround: new Color('#1b2230'),
    fogNear: 14,
    fogFar: 190,
    stars: 1,
    cloud: new Color('#1c2740'),
    cloudAlpha: 0.5,
    disc: 0.35,
  },
}

const SKY_VERTEX = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`

const SKY_FRAGMENT = /* glsl */ `
uniform vec3 uZenith;
uniform vec3 uHorizon;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform float uDisc;
varying vec3 vDir;
void main() {
  vec3 d = normalize(vDir);
  float h = clamp(d.y, 0.0, 1.0);
  vec3 col = mix(uHorizon, uZenith, pow(h, 0.5));
  float s = max(dot(d, uSunDir), 0.0);
  col += uSunColor * uDisc * (pow(s, 900.0) * 6.0 + pow(s, 40.0) * 0.22 + pow(s, 5.0) * 0.1);
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`

export function Atmosphere() {
  const mood = useGame((s) => stepDef(s.step).mood)
  const look = LOOKS[mood]

  const scene = useThree((s) => s.scene)
  const hemi = useRef<HemisphereLight>(null!)
  const sun = useRef<DirectionalLight>(null!)
  const dome = useRef<Group>(null!)
  const stars = useRef<Points>(null!)
  const sunDir = useRef(look.sunDir.clone())

  const sky = useMemo(
    () =>
      new ShaderMaterial({
        vertexShader: SKY_VERTEX,
        fragmentShader: SKY_FRAGMENT,
        side: BackSide,
        depthWrite: false,
        fog: false,
        uniforms: {
          uZenith: { value: LOOKS.day.zenith.clone() },
          uHorizon: { value: LOOKS.day.horizon.clone() },
          uSunDir: { value: LOOKS.day.sunDir.clone() },
          uSunColor: { value: LOOKS.day.sunColor.clone() },
          uDisc: { value: 1 },
        },
      }),
    [],
  )
  const cloudMat = useMemo(
    () => new MeshBasicMaterial({ map: cloudTex(), transparent: true, depthWrite: false, fog: false, side: DoubleSide }),
    [],
  )
  const clouds = useMemo(() => {
    const rnd = mulberry32(5)
    return Array.from({ length: 18 }, () => {
      const a = rnd() * Math.PI * 2
      const d = 520 + rnd() * 330
      const w = 240 + rnd() * 260
      return { x: Math.cos(a) * d, y: 120 + rnd() * 170, z: Math.sin(a) * d, w, h: w * (0.3 + rnd() * 0.16), rot: Math.PI / 2 - a }
    })
  }, [])
  const starGeo = useMemo(() => {
    const rnd = mulberry32(9)
    const pts = new Float32Array(900 * 3)
    for (let i = 0; i < 900; i++) {
      const a = rnd() * Math.PI * 2
      const y = 0.06 + rnd() * 0.94
      const r = Math.sqrt(1 - y * y)
      pts.set([Math.cos(a) * r * 900, y * 900, Math.sin(a) * r * 900], i * 3)
    }
    const g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(pts, 3))
    return g
  }, [])

  useEffect(() => {
    scene.fog = new Fog(LOOKS.day.horizon.clone(), LOOKS.day.fogNear, LOOKS.day.fogFar)
    scene.background = null
    return () => {
      scene.fog = null
    }
  }, [scene])

  useFrame(({ camera }, dt) => {
    const k = 1 - Math.exp(-dt * 3)
    const u = sky.uniforms
    u.uZenith.value.lerp(look.zenith, k)
    u.uHorizon.value.lerp(look.horizon, k)
    u.uSunColor.value.lerp(look.sunColor, k)
    u.uDisc.value += (look.disc - u.uDisc.value) * k
    sunDir.current.lerp(look.sunDir, k).normalize()
    u.uSunDir.value.copy(sunDir.current)

    const fog = scene.fog as Fog | null
    if (fog) {
      fog.color.copy(u.uHorizon.value)
      fog.near += (look.fogNear - fog.near) * k
      fog.far += (look.fogFar - fog.far) * k
    }

    hemi.current.intensity += (look.hemi - hemi.current.intensity) * k
    hemi.current.color.lerp(look.hemiSky, k)
    hemi.current.groundColor.lerp(look.hemiGround, k)
    sun.current.intensity += (look.sun - sun.current.intensity) * k
    sun.current.color.lerp(look.sunColor, k)
    // the shadow box travels with the player so shadows stay sharp wherever they walk
    sun.current.position.copy(rt.pos).addScaledVector(sunDir.current, 90)
    sun.current.target.position.copy(rt.pos)
    sun.current.target.updateMatrixWorld()

    cloudMat.color.lerp(look.cloud, k)
    cloudMat.opacity += (look.cloudAlpha - cloudMat.opacity) * k
    const starMat = stars.current.material as PointsMaterial
    starMat.opacity += (look.stars - starMat.opacity) * k

    dome.current.position.copy(camera.position)
  })

  const shadowSize = LOW_QUALITY ? 1024 : 2048
  return (
    <>
      <hemisphereLight ref={hemi} args={['#cfe2ff', '#6f6a4a', LOOKS.day.hemi]} />
      <directionalLight
        ref={sun}
        intensity={LOOKS.day.sun}
        castShadow
        shadow-mapSize={[shadowSize, shadowSize]}
        shadow-camera-left={-38}
        shadow-camera-right={38}
        shadow-camera-top={38}
        shadow-camera-bottom={-38}
        shadow-camera-near={1}
        shadow-camera-far={220}
        shadow-bias={-0.0005}
        shadow-normalBias={0.05}
      />
      <group ref={dome}>
        <mesh material={sky} renderOrder={-10} frustumCulled={false}>
          <sphereGeometry args={[1500, 32, 16]} />
        </mesh>
        <points ref={stars} geometry={starGeo} renderOrder={-9} frustumCulled={false}>
          <pointsMaterial color="#ffffff" size={1.8} sizeAttenuation={false} transparent opacity={0} depthWrite={false} fog={false} />
        </points>
        {clouds.map((c, i) => (
          <mesh key={i} position={[c.x, c.y, c.z]} rotation-y={c.rot} scale={[c.w, c.h, 1]} material={cloudMat} renderOrder={-8}>
            <planeGeometry args={[1, 1]} />
          </mesh>
        ))}
      </group>
    </>
  )
}

/* ---------- land and sea ---------- */

export function Terrain() {
  const geometry = useMemo(() => {
    const g = new PlaneGeometry(1100, 1100, 260, 260)
    g.rotateX(-Math.PI / 2)
    g.translate(60, 0, 0)
    const pos = g.attributes.position
    for (let i = 0; i < pos.count; i++) pos.setY(i, heightAt(pos.getX(i), pos.getZ(i)))
    g.computeVertexNormals()
    return g
  }, [])

  const material = useMemo(() => {
    const mat = new MeshStandardMaterial({ color: '#ffffff', roughness: 1, metalness: 0 })
    const tex = (v: Texture) => ({ value: v })
    mat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, {
        uMask: tex(groundMaskTex()),
        uGrass: tex(photo('leafy_grass')),
        uGrassN: tex(photo('leafy_grass', 'nor_gl')),
        uDirt: tex(photo('red_laterite_soil_stones')),
        uDirtN: tex(photo('red_laterite_soil_stones', 'nor_gl')),
        uForest: tex(photo('brown_mud_leaves_01')),
        uForestN: tex(photo('brown_mud_leaves_01', 'nor_gl')),
      })
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;')
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          /* glsl */ `#include <common>
          varying vec3 vWPos;
          uniform sampler2D uMask;
          uniform sampler2D uGrass;
          uniform sampler2D uGrassN;
          uniform sampler2D uDirt;
          uniform sampler2D uDirtN;
          uniform sampler2D uForest;
          uniform sampler2D uForestN;
          float gBare;
          float gWood;`,
        )
        .replace(
          '#include <map_fragment>',
          /* glsl */ `
          vec2 wuv = vWPos.xz;
          vec2 muv = (wuv - vec2(${MASK.cx.toFixed(1)}, ${MASK.cz.toFixed(1)})) / ${MASK.world.toFixed(1)} + 0.5;
          vec4 cover = texture2D(uMask, muv);
          // break up the map's soft edges with the textures' own detail so borders look ragged, not airbrushed
          float grit = texture2D(uDirt, wuv * 0.11).r - 0.4;
          gBare = smoothstep(0.3, 0.6, cover.r + grit * 0.35);
          gWood = smoothstep(0.3, 0.7, cover.g + grit * 0.5) * (1.0 - gBare);
          // each surface is sampled at two scales so the tiling does not show from a distance
          vec3 grassCol = texture2D(uGrass, wuv * 0.31).rgb * (0.55 + 0.9 * texture2D(uGrass, wuv * 0.023).g);
          vec3 dirtCol = texture2D(uDirt, wuv * 0.27).rgb * (0.7 + 0.6 * texture2D(uDirt, wuv * 0.019).r);
          vec3 woodCol = texture2D(uForest, wuv * 0.29).rgb * (0.65 + 0.7 * texture2D(uForest, wuv * 0.021).r);
          vec3 groundCol = mix(grassCol * vec3(0.92, 0.95, 0.78), woodCol * 1.25, gWood);
          groundCol = mix(groundCol, dirtCol * vec3(1.5, 1.38, 1.25), gBare);
          diffuseColor.rgb *= groundCol;`,
        )
        .replace(
          '#include <normal_fragment_maps>',
          /* glsl */ `#include <normal_fragment_maps>
          vec3 nG = texture2D(uGrassN, vWPos.xz * 0.31).xyz * 2.0 - 1.0;
          vec3 nD = texture2D(uDirtN, vWPos.xz * 0.27).xyz * 2.0 - 1.0;
          vec3 nF = texture2D(uForestN, vWPos.xz * 0.29).xyz * 2.0 - 1.0;
          vec3 nT = mix(mix(nG, nF, gWood), nD, gBare);
          // the ground is close to level, so the map's x and y lean the normal along world x and z
          normal = normalize(normal + (viewMatrix * vec4(nT.x, 0.0, nT.y, 0.0)).xyz * 0.9);`,
        )
    }
    return mat
  }, [])

  const onGround = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation()
    const p = e.point.clone()
    tap.action = () => {
      if (isBlocked(useGame.getState())) return
      rt.target = new Vector3(p.x, 0, p.z)
      rt.pending = null
    }
  }

  return (
    <>
      <mesh geometry={geometry} material={material} receiveShadow onPointerDown={onGround} />
      <mesh rotation-x={-Math.PI / 2} position-y={SEA_LEVEL}>
        <planeGeometry args={[5000, 5000]} />
        <meshStandardMaterial color="#2d6f8e" roughness={0.3} metalness={0.15} />
      </mesh>
    </>
  )
}

/* ---------- grass ---------- */

function tuftGeometry() {
  const BLADES = 3
  const positions: number[] = []
  const colors: number[] = []
  const normals: number[] = []
  const index: number[] = []
  for (let b = 0; b < BLADES; b++) {
    const ang = (b / BLADES) * Math.PI * 2 + 0.4
    const cx = Math.cos(ang) * 0.05
    const cz = Math.sin(ang) * 0.05
    const dx = Math.cos(ang + 1.3)
    const dz = Math.sin(ang + 1.3)
    const lean = 0.16
    const w = 0.026
    const rows: [number, number, number][] = [
      [0, w, 0.42],
      [0.5, w * 0.66, 0.8],
      [1, 0, 1.05],
    ]
    const base = positions.length / 3
    for (const [y, half, shade] of rows) {
      const lx = cx + Math.cos(ang) * lean * y * y
      const lz = cz + Math.sin(ang) * lean * y * y
      for (const side of half === 0 ? [0] : [-1, 1]) {
        positions.push(lx + dx * half * side, y, lz + dz * half * side)
        colors.push(shade, shade, shade)
        normals.push(0, 1, 0)
      }
    }
    index.push(base, base + 1, base + 2, base + 1, base + 3, base + 2, base + 2, base + 3, base + 4)
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3))
  g.setAttribute('color', new BufferAttribute(new Float32Array(colors), 3))
  g.setAttribute('normal', new BufferAttribute(new Float32Array(normals), 3))
  g.setIndex(index)
  return g
}

/** Sways a thin plant in the wind; `position.y` runs from 0 at the root to about 1 at the tip. */
const swayPatch = (strength: string) => (src: string) =>
  src.replace('#include <common>', '#include <common>\nuniform float uTime;').replace(
    '#include <begin_vertex>',
    /* glsl */ `#include <begin_vertex>
    #ifdef USE_INSTANCING
      float gPhase = instanceMatrix[3].x * 0.35 + instanceMatrix[3].z * 0.27;
      float gSway = (sin(uTime * 1.5 + gPhase) * 0.14 + sin(uTime * 3.3 + gPhase * 2.1) * 0.05) * ${strength};
      float gBend = position.y * position.y;
      transformed.x += gSway * gBend;
      transformed.z += gSway * 0.55 * gBend;
    #endif`,
  )

/** Patches of grass: [minX, maxX, minZ, maxZ, share of all tufts]. */
const GRASS_AREAS: [number, number, number, number, number][] = [
  [-52, 56, -50, 46, 0.62],
  [84, 186, -38, 58, 0.3],
  [30, 100, -4, 24, 0.08],
]

export function Grass() {
  const count = LOW_QUALITY ? 36000 : 130000
  const ref = useRef<InstancedMesh>(null!)
  const time = useMemo(() => ({ value: 0 }), [])
  const geometry = useMemo(tuftGeometry, [])
  const material = useMemo(
    () => litFromAbove(new MeshLambertMaterial({ vertexColors: true, side: DoubleSide }), 'grass', swayPatch('1.0'), { uTime: time }),
    [time],
  )

  useLayoutEffect(() => {
    const rnd = mulberry32(21)
    const o = new Object3D()
    const green = new Color('#3f5823')
    const straw = new Color('#978a52')
    const tint = new Color()
    let n = 0
    for (const [x0, x1, z0, z1, share] of GRASS_AREAS) {
      const want = n + Math.floor(count * share)
      let guard = 0
      while (n < want && guard++ < count * 6) {
        const x = x0 + rnd() * (x1 - x0)
        const z = z0 + rnd() * (z1 - z0)
        if (!grassAllowed(x, z, rnd())) continue
        const dry = Math.min(1, Math.max(0, fbm(x * 0.09 + 4, z * 0.09 + 8, 3) * 1.7 - 0.45 + (rnd() - 0.5) * 0.35))
        o.position.set(x, heightAt(x, z), z)
        o.rotation.set(0, rnd() * Math.PI * 2, 0)
        const wide = 0.7 + rnd() * 0.6
        // kept short where people work and walk, longer out in the open
        const kept = (x > 10 && x < 30 && z > -15 && z < 9) || villageDist(x, z) === 0 ? 0.5 : 1
        o.scale.set(wide, (0.22 + rnd() * 0.4 + dry * 0.18) * kept, wide)
        o.updateMatrix()
        ref.current.setMatrixAt(n, o.matrix)
        ref.current.setColorAt(n, tint.copy(green).lerp(straw, dry).multiplyScalar(0.8 + rnd() * 0.4))
        n++
      }
    }
    ref.current.count = n
    ref.current.instanceMatrix.needsUpdate = true
    if (ref.current.instanceColor) ref.current.instanceColor.needsUpdate = true
  }, [count])

  useFrame((_, dt) => {
    time.value += dt
  })

  return <instancedMesh ref={ref} args={[geometry, material, count]} frustumCulled={false} receiveShadow />
}

/* ---------- broadleaf trees and undergrowth ---------- */

interface Cluster {
  x: number
  y: number
  z: number
  rx: number
  ry: number
  count: number
  size: number
  tint: [number, number, number]
}
interface Trunk {
  x: number
  y: number
  z: number
  h: number
  r: number
}

function buildForest() {
  const rnd = mulberry32(11)
  const leafScale = LOW_QUALITY ? 0.6 : 1
  const clusters: Cluster[] = []
  const trunks: Trunk[] = []
  const green = (): [number, number, number] => [0.15 + rnd() * 0.1, 0.3 + rnd() * 0.14, 0.1 + rnd() * 0.07]

  /** Scatters trees over a box wherever jungle stands and `keep` agrees. */
  const scatter = (
    box: [number, number, number, number],
    want: number,
    cards: number,
    cardSize: number,
    keep: (x: number, z: number) => boolean,
    big = 1,
  ) => {
    let made = 0
    let guard = 0
    while (made < want && guard++ < want * 60) {
      const x = box[0] + rnd() * (box[1] - box[0])
      const z = box[2] + rnd() * (box[3] - box[2])
      if (forestAt(x, z) === 0 || !keep(x, z)) continue
      const y = heightAt(x, z)
      if (y < -0.6) continue
      const s = (0.8 + rnd() * 0.9) * big
      const h = (5.5 + rnd() * 4) * s
      trunks.push({ x, y, z, h, r: 0.22 * s })
      clusters.push({
        x,
        y: y + h + 0.5 * s,
        z,
        rx: (2.3 + rnd() * 1.4) * s,
        ry: (1.5 + rnd() * 0.9) * s,
        count: Math.round(cards * leafScale),
        size: cardSize * s,
        tint: green(),
      })
      made++
    }
  }

  // close to where the player walks: detailed trees
  scatter([-36, 38, -38, 38], 120, 42, 1.7, (x, z) => Math.hypot(x, z) < 38)
  scatter([40, 232, -84, 104], LOW_QUALITY ? 190 : 330, 36, 1.8, (x, z) => villageDist(x, z) < 50 || (x < 100 && Math.abs(z - 10) < 22))
  // the hills and the far jungle: fewer, larger leaf cards
  scatter([-240, 300, -240, 170], LOW_QUALITY ? 300 : 640, 15, 3.1, (x, z) => Math.hypot(x, z) >= 38 && villageDist(x, z) >= 50, 1.25)

  // undergrowth along the jungle's edges
  const bushes = (box: [number, number, number, number], want: number, edge: (x: number, z: number) => boolean) => {
    let made = 0
    let guard = 0
    while (made < want && guard++ < want * 80) {
      const x = box[0] + rnd() * (box[1] - box[0])
      const z = box[2] + rnd() * (box[3] - box[2])
      if (forestAt(x, z) === 0 || !edge(x, z)) continue
      const s = 0.7 + rnd() * 0.9
      clusters.push({ x, y: heightAt(x, z) + 0.55 * s, z, rx: 1.1 * s, ry: 0.7 * s, count: Math.round(11 * leafScale), size: 1.05 * s, tint: green() })
      made++
    }
  }
  bushes([-38, 40, -40, 40], 190, (x, z) => Math.hypot(x, z) < 40)
  bushes([20, 200, -52, 72], LOW_QUALITY ? 220 : 420, (x, z) => villageDist(x, z) < 26 || (x < 100 && Math.abs(z - 10) < 12))

  // the rubber trees in the estate: tall bare trunks with a high crown
  for (const t of ESTATE) {
    clusters.push({ x: t.x, y: 7.2, z: t.z, rx: 2.5, ry: 1.5, count: Math.round(64 * leafScale), size: 1.55, tint: [0.25, 0.44, 0.15] })
  }

  return { clusters, trunks }
}

export function Forest() {
  const { clusters, trunks } = useMemo(buildForest, [])
  const total = useMemo(() => clusters.reduce((n, c) => n + c.count, 0), [clusters])
  const leaves = useRef<InstancedMesh>(null!)
  const stems = useRef<InstancedMesh>(null!)
  const time = useMemo(() => ({ value: 0 }), [])

  const leafMat = useMemo(
    () => litFromAbove(new MeshLambertMaterial({ map: leafCardTex(), alphaTest: 0.35, side: DoubleSide }), 'leaves'),
    [],
  )
  const barkMat = useMemo(() => photoMaterial('bark_brown_02', 2, 3, { color: '#8a7f72' }), [])
  const paleBark = useMemo(() => photoMaterial('bark_brown_02', 1, 5, { color: '#e6dfd2' }), [])

  useLayoutEffect(() => {
    const rnd = mulberry32(33)
    const o = new Object3D()
    const tint = new Color()
    let i = 0
    for (const c of clusters) {
      for (let k = 0; k < c.count; k++) {
        // a point inside the crown, biased outwards so the middle is not a solid lump
        const a = rnd() * Math.PI * 2
        const v = rnd() * 2 - 1
        const rad = 0.45 + 0.55 * Math.cbrt(rnd())
        const ring = Math.sqrt(1 - v * v) * rad
        o.position.set(c.x + Math.cos(a) * ring * c.rx, c.y + v * rad * c.ry, c.z + Math.sin(a) * ring * c.rx)
        o.rotation.set(rnd() * Math.PI, rnd() * Math.PI, rnd() * Math.PI)
        const s = c.size * (0.8 + rnd() * 0.6)
        o.scale.set(s, s, s)
        o.updateMatrix()
        leaves.current.setMatrixAt(i, o.matrix)
        // darker underneath and inside: a cheap stand-in for the crown shading itself
        const light = 0.5 + 0.65 * (v * 0.5 + 0.5) * rad
        tint.setRGB(c.tint[0], c.tint[1], c.tint[2]).multiplyScalar(light * (0.85 + rnd() * 0.3))
        leaves.current.setColorAt(i, tint)
        i++
      }
    }
    leaves.current.instanceMatrix.needsUpdate = true
    if (leaves.current.instanceColor) leaves.current.instanceColor.needsUpdate = true

    trunks.forEach((t, n) => {
      o.rotation.set(0, rnd() * Math.PI, (rnd() - 0.5) * 0.08)
      o.scale.set(t.r / 0.25, t.h, t.r / 0.25)
      o.position.set(t.x, t.y + t.h / 2 - 0.2, t.z)
      o.updateMatrix()
      stems.current.setMatrixAt(n, o.matrix)
    })
    stems.current.instanceMatrix.needsUpdate = true
  }, [clusters, trunks])

  useFrame((_, dt) => {
    time.value += dt
  })

  return (
    <>
      <instancedMesh ref={leaves} args={[undefined, undefined, total]} material={leafMat} frustumCulled={false} castShadow>
        <planeGeometry args={[1, 1]} />
      </instancedMesh>
      <instancedMesh ref={stems} args={[undefined, undefined, trunks.length]} material={barkMat} frustumCulled={false} castShadow>
        <cylinderGeometry args={[0.17, 0.3, 1, 8]} />
      </instancedMesh>
      {ESTATE.map((t) => (
        <mesh key={t.id} position={[t.x, 3.5, t.z]} material={paleBark} castShadow receiveShadow>
          <cylinderGeometry args={[0.1, 0.19, 7, 10]} />
        </mesh>
      ))}
    </>
  )
}

/* ---------- coconut palms and banana plants ---------- */

/** A long leaf that starts at the origin, runs up +y and droops towards +z as it goes. */
function leafBlade(width: number, length: number, droop: number, fold: number) {
  const g = new PlaneGeometry(width, length, 2, 8)
  g.translate(0, length / 2, 0)
  const pos = g.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const t = pos.getY(i) / length
    pos.setZ(i, droop * t * t + Math.abs(pos.getX(i)) * fold)
  }
  g.computeVertexNormals()
  return g
}

interface Plant {
  x: number
  z: number
  s: number
}

function plantSpots() {
  const rnd = mulberry32(57)
  const palms: Plant[] = [
    { x: -6.5, z: -8.4, s: 1 },
    { x: 7.2, z: -9, s: 1.15 },
    { x: -10.5, z: 7.5, s: 0.9 },
  ]
  const bananas: Plant[] = [
    { x: -4.6, z: -5.8, s: 1 },
    { x: 4.2, z: -6.4, s: 0.9 },
    { x: -9.2, z: 0.4, s: 1.1 },
  ]
  const clearOfBuildings = (x: number, z: number, pad: number) => {
    for (const h of HOUSES) if (Math.abs(x - h.x) < HOUSE_SIZE.w / 2 + pad && Math.abs(z - h.z) < HOUSE_SIZE.d / 2 + pad) return false
    for (const p of [PLACES.post, PLACES.stall, PLACES.shop, PLACES.school]) {
      if (Math.abs(x - p.x) < p.w / 2 + pad && Math.abs(z - p.z) < p.d / 2 + pad) return false
    }
    if (Math.abs(z - VILLAGE.roadZ) < 4 || Math.abs(x - VILLAGE.laneX) < 3) return false
    return true
  }
  const fill = (list: Plant[], want: number, ok: (x: number, z: number) => boolean) => {
    let guard = 0
    const stop = list.length + want
    while (list.length < stop && guard++ < 4000) {
      const x = 76 + rnd() * 118
      const z = -46 + rnd() * 112
      if (ok(x, z)) list.push({ x, z, s: 0.8 + rnd() * 0.5 })
    }
  }
  // inside the village, beside the houses; and thick along the outside of the fence
  fill(palms, 9, (x, z) => villageDist(x, z) === 0 && clearOfBuildings(x, z, 1.4))
  fill(palms, LOW_QUALITY ? 16 : 30, (x, z) => villageDist(x, z) > 9 && villageDist(x, z) < 24 && forestAt(x, z) > 0)
  fill(bananas, 16, (x, z) => villageDist(x, z) === 0 && clearOfBuildings(x, z, 0.5) && !clearOfBuildings(x, z, 2.6))
  fill(bananas, LOW_QUALITY ? 20 : 44, (x, z) => villageDist(x, z) > 8.5 && villageDist(x, z) < 16 && forestAt(x, z) > 0)
  return { palms, bananas }
}

export function TropicalPlants() {
  const { palms, bananas } = useMemo(plantSpots, [])
  const FRONDS = 15
  const LEAVES = 7
  const fronds = useRef<InstancedMesh>(null!)
  const palmStems = useRef<InstancedMesh>(null!)
  const bananaLeaves = useRef<InstancedMesh>(null!)
  const bananaStems = useRef<InstancedMesh>(null!)
  const time = useMemo(() => ({ value: 0 }), [])

  const frondGeo = useMemo(() => leafBlade(1.5, 4.4, 1.5, 0.28), [])
  const bananaGeo = useMemo(() => leafBlade(0.75, 2.3, 0.9, 0.12), [])
  // these blades are several metres long, so the sway is scaled down per metre
  const frondMat = useMemo(
    () => litFromAbove(new MeshLambertMaterial({ map: palmFrondTex(), alphaTest: 0.4, side: DoubleSide }), 'frond', swayPatch('0.045'), { uTime: time }),
    [time],
  )
  const bananaMat = useMemo(
    () => litFromAbove(new MeshLambertMaterial({ map: bananaLeafTex(), alphaTest: 0.4, side: DoubleSide }), 'banana', swayPatch('0.08'), { uTime: time }),
    [time],
  )
  const palmBark = useMemo(() => photoMaterial('bark_brown_02', 1, 6, { color: '#9a8f80' }), [])

  useLayoutEffect(() => {
    const rnd = mulberry32(71)
    const o = new Object3D()
    const tint = new Color()

    palms.forEach((p, n) => {
      const h = (7 + rnd() * 3.5) * p.s
      const lean = (rnd() - 0.5) * 0.16
      const y0 = heightAt(p.x, p.z)
      o.rotation.set(lean, rnd() * Math.PI, lean * 0.6)
      o.scale.set(p.s, h, p.s)
      o.position.set(p.x, y0 + h / 2 - 0.2, p.z)
      o.updateMatrix()
      palmStems.current.setMatrixAt(n, o.matrix)
      const topX = p.x + Math.sin(lean * 0.6) * -h * 0.5
      for (let k = 0; k < FRONDS; k++) {
        const t = k / (FRONDS - 1)
        // upper fronds stand up, lower ones hang; the golden angle spreads them evenly round the crown
        o.rotation.set(0.5 + t * 1.25 + (rnd() - 0.5) * 0.2, k * 2.39996 + rnd() * 0.3, 0, 'YXZ')
        const s = p.s * (0.85 + rnd() * 0.3) * (1 - t * 0.12)
        o.scale.set(s, s, s)
        o.position.set(topX, y0 + h - 0.35, p.z)
        o.updateMatrix()
        fronds.current.setMatrixAt(n * FRONDS + k, o.matrix)
        const shade = 0.95 - t * 0.38
        fronds.current.setColorAt(n * FRONDS + k, tint.setRGB(0.3, 0.46, 0.18).multiplyScalar(shade * (0.85 + rnd() * 0.3)))
      }
    })
    palmStems.current.instanceMatrix.needsUpdate = true
    fronds.current.instanceMatrix.needsUpdate = true
    if (fronds.current.instanceColor) fronds.current.instanceColor.needsUpdate = true

    bananas.forEach((b, n) => {
      const h = (1.5 + rnd() * 0.9) * b.s
      const y0 = heightAt(b.x, b.z)
      o.rotation.set((rnd() - 0.5) * 0.12, rnd() * Math.PI, (rnd() - 0.5) * 0.12)
      o.scale.set(b.s, h, b.s)
      o.position.set(b.x, y0 + h / 2, b.z)
      o.updateMatrix()
      bananaStems.current.setMatrixAt(n, o.matrix)
      for (let k = 0; k < LEAVES; k++) {
        const t = k / (LEAVES - 1)
        o.rotation.set(0.25 + t * 0.95 + (rnd() - 0.5) * 0.25, k * 2.39996 + rnd() * 0.4, 0, 'YXZ')
        const s = b.s * (0.8 + rnd() * 0.45)
        o.scale.set(s, s, s)
        o.position.set(b.x, y0 + h * 0.92, b.z)
        o.updateMatrix()
        bananaLeaves.current.setMatrixAt(n * LEAVES + k, o.matrix)
        bananaLeaves.current.setColorAt(n * LEAVES + k, tint.setRGB(0.36, 0.56, 0.2).multiplyScalar((0.95 - t * 0.3) * (0.85 + rnd() * 0.3)))
      }
    })
    bananaStems.current.instanceMatrix.needsUpdate = true
    bananaLeaves.current.instanceMatrix.needsUpdate = true
    if (bananaLeaves.current.instanceColor) bananaLeaves.current.instanceColor.needsUpdate = true
  }, [palms, bananas])

  useFrame((_, dt) => {
    time.value += dt
  })

  return (
    <>
      <instancedMesh ref={palmStems} args={[undefined, undefined, palms.length]} material={palmBark} frustumCulled={false} castShadow>
        <cylinderGeometry args={[0.13, 0.22, 1, 9]} />
      </instancedMesh>
      <instancedMesh ref={fronds} args={[frondGeo, frondMat, palms.length * FRONDS]} frustumCulled={false} castShadow />
      <instancedMesh ref={bananaStems} args={[undefined, undefined, bananas.length]} frustumCulled={false} castShadow>
        <cylinderGeometry args={[0.07, 0.13, 1, 8]} />
        <meshStandardMaterial color="#6f7a3c" roughness={0.9} />
      </instancedMesh>
      <instancedMesh ref={bananaLeaves} args={[bananaGeo, bananaMat, bananas.length * LEAVES]} frustumCulled={false} castShadow />
    </>
  )
}
