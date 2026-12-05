import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState, type MutableRefObject, type ReactNode } from 'react'
import { AnimationMixer, Quaternion, Vector3, type AnimationAction, type AnimationClip, type Bone, type Group, type Mesh, type Object3D } from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js'

/* Characters made as rigged 3D models (.glb files in public/models), as opposed to the figures
   built from simple shapes in models.tsx.

   A model stands on y = 0 and faces +z. There are two ways it can move:

   - If its file brings animations named "Idle" and "Walk_InPlace", those are played (and any other
     clip, such as "Listen", can be asked for by name through the `pose` prop).
   - Otherwise the poses are made here: the arms are brought down from the modelling pose, and the
     legs and arms swing in time with the same walk cycle the built figures use. For this the
     skeleton needs bones named LeftUpperArm, LeftForearm, LeftThigh, LeftShin (and the same on
     the right). */

/** The models available. To add one: put the file in public/models and name it here. */
export const MODELS = {
  constable: 'models/constable.glb',
  briggs: 'models/briggs.glb',
} as const
export type ModelId = keyof typeof MODELS

interface Gait {
  phase: number
  amp: number
}

/** A loaded file: the model itself and the animations that came with it. */
interface Loaded {
  scene: Group
  clips: AnimationClip[]
}

const loader = new GLTFLoader()
const loading = new Map<ModelId, Promise<Loaded | null>>()

/** Fetches a model once; resolves to null if the file is missing or broken, so the caller can fall back. */
function load(id: ModelId): Promise<Loaded | null> {
  if (!loading.has(id)) {
    loading.set(
      id,
      loader.loadAsync(import.meta.env.BASE_URL + MODELS[id]).then(
        (gltf) => ({ scene: gltf.scene, clips: gltf.animations }),
        (err) => {
          console.warn(`Model "${id}" could not be loaded; using the built figure instead.`, err)
          return null
        },
      ),
    )
  }
  return loading.get(id)!
}

const X = new Vector3(1, 0, 0)
const Z = new Vector3(0, 0, 1)
const qa = new Quaternion()
const qc = new Quaternion()
const NONE = new Quaternion()

/** A bone that is posed in code, with what is needed to turn a rotation of the whole limb into the bone's own terms. */
interface Driven {
  bone: Bone
  /** The bone's orientation in the model at rest, and its parent's (inverted). */
  rest: Quaternion
  parentInv: Quaternion
}

interface Rig {
  root: Object3D
  limbs: Partial<Record<string, Driven>>
  /** How far each upper arm is held out from the body in the modelling pose (radians). */
  armOut: { L: number; R: number }
  /** Set when the file brought its own animations: they are played instead of the poses made in code. */
  mixer: AnimationMixer | null
  actions: Record<string, AnimationAction>
}

const DRIVEN = ['LeftUpperArm', 'LeftForearm', 'RightUpperArm', 'RightForearm', 'LeftThigh', 'LeftShin', 'RightThigh', 'RightShin']

/** Seconds taken to blend from one animation to the next. */
const BLEND = 0.35

function build({ scene, clips }: Loaded): Rig {
  const root = cloneSkinned(scene)
  root.updateMatrixWorld(true)
  const limbs: Rig['limbs'] = {}
  const at: Record<string, Vector3> = {}
  root.traverse((o) => {
    const mesh = o as Mesh
    if (mesh.isMesh) {
      mesh.castShadow = true
      mesh.receiveShadow = true
      // the arms and legs are moved in code, which the mesh's stored bounds know nothing about
      mesh.frustumCulled = false
    }
    if ((o as Bone).isBone) {
      at[o.name] = o.getWorldPosition(new Vector3())
      if (DRIVEN.includes(o.name) && o.parent) {
        limbs[o.name] = {
          bone: o as Bone,
          rest: o.getWorldQuaternion(new Quaternion()),
          parentInv: o.parent.getWorldQuaternion(new Quaternion()).invert(),
        }
      }
    }
  })
  // the angle between each arm and straight down, measured from shoulder to hand
  const out = (side: 'Left' | 'Right') => {
    const a = at[`${side}UpperArm`]
    const b = at[`${side}Hand`] ?? at[`${side}Forearm`]
    return a && b ? Math.atan2(Math.abs(b.x - a.x), a.y - b.y) : 0
  }
  const actions: Rig['actions'] = {}
  let mixer: AnimationMixer | null = null
  if (clips.some((c) => c.name === 'Idle')) {
    mixer = new AnimationMixer(root)
    for (const clip of clips) actions[clip.name] = mixer.clipAction(clip)
  }
  return { root, limbs, armOut: { L: out('Left'), R: out('Right') }, mixer, actions }
}

/**
 * Sets a bone so that it is turned by `turn` from its rest pose, where `turn` is a rotation of the
 * limb in the model's own axes. `parentTurn` is the turn already given to the bone above it.
 */
function pose(d: Driven | undefined, turn: Quaternion, parentTurn: Quaternion) {
  if (!d) return
  // local = parentRest⁻¹ · parentTurn⁻¹ · turn · rest
  d.bone.quaternion.copy(d.parentInv).multiply(qc.copy(parentTurn).invert()).multiply(turn).multiply(d.rest)
}

const upper = new Quaternion()
const lower = new Quaternion()

/** How far from the body the arms hang when lowered (radians), so that sleeves do not sink into the chest. */
const ARM_REST = 0.1

/**
 * A character drawn from a rigged model. Until the file has loaded (or if it cannot be), `children`
 * is shown instead: pass the built figure that stands in for this character. `pose` can name one of
 * the model's own animations to play for the moment (null for the usual standing or walking).
 */
export function RiggedFigure({
  model,
  gait,
  pose: wanted,
  children,
}: {
  model: ModelId
  gait?: MutableRefObject<Gait>
  pose?: () => string | null
  children?: ReactNode
}) {
  const [scene, setScene] = useState<Loaded | null>(null)
  useEffect(() => {
    let alive = true
    load(model).then((s) => {
      if (alive) setScene(s)
    })
    return () => {
      alive = false
    }
  }, [model])

  const rig = useMemo(() => (scene ? build(scene) : null), [scene])
  const body = useRef<Group>(null!)
  const idle = useMemo(() => Math.random() * 6, [])
  const playing = useRef<AnimationAction | null>(null)

  useFrame(({ clock }, rawDt) => {
    if (!rig) return
    if (rig.mixer) {
      // the model's own animations: walking when on the move, otherwise the pose asked for, or standing
      const walking = gait && gait.current.amp > 0.4 && rig.actions.Walk_InPlace
      const next = walking ? rig.actions.Walk_InPlace : ((wanted && rig.actions[wanted() ?? '']) ?? rig.actions.Idle)
      if (next !== playing.current) {
        next.reset().fadeIn(playing.current ? BLEND : 0).play()
        playing.current?.fadeOut(BLEND)
        playing.current = next
      }
      rig.mixer.update(Math.min(rawDt, 0.05))
      return
    }
    const amp = gait ? gait.current.amp : 0
    const ph = gait ? gait.current.phase : 0
    const s = Math.sin(ph)
    const breathe = Math.sin(clock.elapsedTime * 1.4 + idle) * 0.015
    const { limbs, armOut } = rig

    // arms: brought down to the sides, swinging against the legs, elbows bending more at a run
    for (const [side, sign, outAngle] of [
      ['Left', 1, armOut.L],
      ['Right', -1, armOut.R],
    ] as const) {
      const drop = qa.setFromAxisAngle(Z, -sign * Math.max(0, outAngle - ARM_REST))
      const swing = sign * s * 0.5 * amp + sign * breathe
      upper.setFromAxisAngle(X, swing).multiply(drop)
      lower.setFromAxisAngle(X, swing - (0.1 + 0.5 * amp)).multiply(drop)
      pose(limbs[`${side}UpperArm`], upper, NONE)
      pose(limbs[`${side}Forearm`], lower, upper)
    }

    // legs: the thigh swings, the knee bends as the foot comes through
    for (const [side, sign, shift] of [
      ['Left', -1, 0],
      ['Right', 1, Math.PI],
    ] as const) {
      const hip = sign * s * 0.62 * amp
      const knee = amp * (0.1 + 0.95 * Math.max(0, Math.sin(ph - 2.2 + shift)))
      upper.setFromAxisAngle(X, hip)
      lower.setFromAxisAngle(X, hip + knee)
      pose(limbs[`${side}Thigh`], upper, NONE)
      pose(limbs[`${side}Shin`], lower, upper)
    }

    body.current.position.y = Math.abs(Math.cos(ph)) * 0.03 * amp
    body.current.rotation.x = 0.06 * amp
  })

  if (!rig) return <>{children}</>
  return (
    <group ref={body}>
      <primitive object={rig.root} />
    </group>
  )
}
