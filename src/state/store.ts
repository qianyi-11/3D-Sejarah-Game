import { create } from 'zustand'
import { placePlayer } from '../game/runtime'
import { POS, VPOS, type Zone } from '../game/layout'
import type { Vars } from '../i18n'

export const LANGS = ['ms', 'en', 'zh'] as const
export type Lang = (typeof LANGS)[number]
export type Screen = 'hub' | 'island'
export type Mood = 'day' | 'morning' | 'dusk' | 'night' | 'dawn'
/** The three children whose eyes the Emergency can be seen through. */
export const CHARACTERS = ['seng', 'amin', 'ravi'] as const
export type Character = (typeof CHARACTERS)[number]

/* ---------- the story, one step at a time ---------- */

export interface StepDef {
  zone: Zone
  mood: Mood
  year: string
  /** i18n key of what the player is asked to do; steps without one are cut-scenes. */
  objective?: string
  /** Where the player is put when the step begins: x, z, facing. */
  start?: readonly [number, number, number]
  /** A full-screen card shown instead of play. */
  overlay?: 'title' | 'ride' | 'end'
  /** Countdown in seconds. */
  timer?: number
  /** Progress is saved here; "Continue" resumes from the latest one reached. */
  checkpoint?: boolean
  /** How far beyond the village gate the player may walk. */
  outside?: number
  /** The free-roam extras (side mission, chatting, shop) are open. */
  free?: boolean
}

const home = VPOS.home
// out on the lane in front of the family's house, so the camera behind the player is not inside it
const atHome: readonly [number, number, number] = [home[0], 10.8, Math.PI]

export const STEPS = {
  // 1948: life at the jungle's edge
  p_intro: { zone: 'home', mood: 'day', year: '1948', overlay: 'title', start: [POS.start[0], POS.start[1], 1.82], checkpoint: true },
  p_talk_papa: { zone: 'home', mood: 'day', year: '1948', objective: 'obj.p_talk_papa' },
  p_collect: { zone: 'home', mood: 'day', year: '1948', objective: 'obj.p_collect' },
  p_bring_mama: { zone: 'home', mood: 'dusk', year: '1948', objective: 'obj.p_bring_mama' },
  p_night: { zone: 'home', mood: 'night', year: '1948', objective: 'obj.p_night', start: [0.5, 2.6, -1.74] },
  p_morning: { zone: 'home', mood: 'day', year: '1948', objective: 'obj.p_morning', start: [0.5, 2.6, -0.38] },
  p_end: { zone: 'home', mood: 'day', year: '1948', overlay: 'title' },
  // 1950: the morning the soldiers come
  r_intro: { zone: 'home', mood: 'dawn', year: '1950', overlay: 'title', start: [0.8, 2.2, 0.2], checkpoint: true },
  r_wake: { zone: 'home', mood: 'dawn', year: '1950', objective: 'obj.r_wake' },
  r_pack: { zone: 'home', mood: 'dawn', year: '1950', objective: 'obj.r_pack', timer: 60 },
  r_march: { zone: 'home', mood: 'dawn', year: '1950', objective: 'obj.r_march' },
  r_ride: { zone: 'home', mood: 'dawn', year: '1950', overlay: 'ride' },
  // 1950: the New Village
  v_arrive: { zone: 'village', mood: 'morning', year: '1950', overlay: 'title', start: VPOS.arrive, checkpoint: true },
  v_home: { zone: 'village', mood: 'morning', year: '1950', objective: 'obj.v_home', free: true },
  v_register: { zone: 'village', mood: 'morning', year: '1950', objective: 'obj.v_register', free: true },
  v_ration: { zone: 'village', mood: 'day', year: '1950', objective: 'obj.v_ration', free: true },
  v_evening: { zone: 'village', mood: 'dusk', year: '1950', objective: 'obj.v_evening', free: true },
  v_whisper: { zone: 'village', mood: 'dawn', year: '1950', objective: 'obj.v_whisper', start: atHome, checkpoint: true, free: true },
  v_gate: { zone: 'village', mood: 'morning', year: '1950', objective: 'obj.v_gate', free: true },
  v_friends: { zone: 'village', mood: 'morning', year: '1950', objective: 'obj.v_friends', outside: 9 },
  v_curfew: { zone: 'village', mood: 'dusk', year: '1950', objective: 'obj.v_curfew', start: VPOS.curfewStart, outside: 54, timer: 26 },
  v_night: { zone: 'village', mood: 'night', year: '1950', objective: 'obj.v_night', start: atHome },
  // later years
  y_1955: { zone: 'village', mood: 'day', year: '1955', overlay: 'title', start: atHome, checkpoint: true },
  y_radio: { zone: 'village', mood: 'day', year: '1955', objective: 'obj.y_radio', free: true },
  y_1960: { zone: 'village', mood: 'morning', year: '1960', overlay: 'title', start: atHome, checkpoint: true },
  y_gate: { zone: 'village', mood: 'morning', year: '1960', objective: 'obj.y_gate', outside: 4, free: true },
  y_walk: { zone: 'village', mood: 'morning', year: '1960', objective: 'obj.y_walk', outside: 16, free: true },
  e_child: { zone: 'village', mood: 'morning', year: '1960', objective: 'obj.e_child', outside: 16 },
  e_end: { zone: 'village', mood: 'morning', year: '1960', overlay: 'end' },
} satisfies Record<string, StepDef>

export type Step = keyof typeof STEPS
export const stepDef = (s: Step): StepDef => STEPS[s]
const STEP_ORDER = Object.keys(STEPS) as Step[]
export const stepIndex = (s: Step) => STEP_ORDER.indexOf(s)

export interface Line {
  /** i18n key of the speaker's name; empty for narration. */
  who: string
  text: string
}
export interface DialogueDef {
  lines: Line[]
  choices?: { label: string; then: DialogueDef | (() => void) }[]
  onEnd?: () => void
}

/** In the order the player finds them. The Home Guard and Special Constable cards belong to Amin's and Ravi's stories. */
export const ALL_CARDS = [
  'minyuen',
  'darurat',
  'briggs',
  'kampungbaru',
  'homeguard',
  'poliskhas',
  'pendaftaran',
  'catuan',
  'berkurung',
  'perangsaraf',
  'baling',
  'tamat',
]
export const BAG_SIZE = 5
export const OUTFIT_PRICE = 50
export const OUTFITS = ['work', 'school', 'festive'] as const
export type Outfit = (typeof OUTFITS)[number]
/** idle: not started. active: collecting Nenek's bundles. carry: all found, take them to her house. */
export type SideState = 'idle' | 'active' | 'carry' | 'done'

const SAVE_KEY = 'pulau-sejarah-v2'
interface Save {
  lang: Lang
  character: Character
  /** Characters whose story has been played to the end. */
  completed: Character[]
  cards: string[]
  checkpoint: Step
  finished: boolean
  xp: number
  outfit: Outfit
  owned: Outfit[]
  side: SideState
  bundles: string[]
  smuggle: boolean | null
  inventory: string[]
}
function load(): Partial<Save> {
  try {
    return JSON.parse(localStorage.getItem(SAVE_KEY) || '{}')
  } catch {
    return {}
  }
}
const saved = load()

export interface GameState extends Save {
  screen: Screen
  step: Step
  cardQueue: string[]
  latex: string[]
  timeLeft: number
  dialogue: { def: DialogueDef; index: number } | null
  nearby: string | null
  toast: { key: string; vars?: Vars; n: number } | null
  fade: boolean
  journalOpen: boolean
  shopOpen: boolean
  quizRight: number

  setLang: (lang: Lang) => void
  /** Starts over as `character`, or carries on from the last checkpoint when none is given. */
  enterIsland: (character?: Character) => void
  exitToHub: () => void
  setStep: (step: Step) => void
  startDialogue: (def: DialogueDef) => void
  advance: () => void
  choose: (i: number) => void
  unlockCard: (id: string) => void
  dismissCard: () => void
  collectLatex: (id: string) => void
  pickItem: (id: string) => void
  dropItem: (id: string) => void
  addXp: (n: number) => void
  buyOutfit: (o: Outfit) => void
  wear: (o: Outfit) => void
  setSide: (side: SideState) => void
  pickBundle: (id: string) => void
  showToast: (key: string, vars?: Vars) => void
  fadeTo: (fn: () => void) => void
  setJournal: (open: boolean) => void
  setShop: (open: boolean) => void
  finish: () => void
  save: () => void
}

/** The story script registers itself here so the store can tell it when a step begins. */
export const storyHooks: { onEnter: (step: Step) => void } = { onEnter: () => {} }

let toastTimer: ReturnType<typeof setTimeout> | undefined
let toastCount = 0

const isStep = (s: unknown): s is Step => typeof s === 'string' && s in STEPS

export const useGame = create<GameState>((set, get) => {
  const persist = () => {
    const { lang, character, completed, cards, checkpoint, finished, xp, outfit, owned, side, bundles, smuggle, inventory } = get()
    try {
      localStorage.setItem(
        SAVE_KEY,
        JSON.stringify({ lang, character, completed, cards, checkpoint, finished, xp, outfit, owned, side, bundles, smuggle, inventory } satisfies Save),
      )
    } catch {
      /* storage unavailable: the game still works, it just won't remember */
    }
  }

  return {
    lang: LANGS.includes(saved.lang as Lang) ? (saved.lang as Lang) : 'ms',
    character: CHARACTERS.includes(saved.character as Character) ? (saved.character as Character) : 'seng',
    completed: Array.isArray(saved.completed) ? saved.completed.filter((c) => CHARACTERS.includes(c)) : [],
    screen: 'hub',
    step: 'p_intro',
    checkpoint: isStep(saved.checkpoint) ? saved.checkpoint : 'p_intro',
    finished: !!saved.finished,
    cards: Array.isArray(saved.cards) ? saved.cards.filter((c) => ALL_CARDS.includes(c)) : [],
    xp: typeof saved.xp === 'number' ? saved.xp : 0,
    outfit: OUTFITS.includes(saved.outfit as Outfit) ? (saved.outfit as Outfit) : 'work',
    owned: Array.isArray(saved.owned) ? saved.owned.filter((o) => OUTFITS.includes(o)) : ['work'],
    side: saved.side ?? 'idle',
    bundles: Array.isArray(saved.bundles) ? saved.bundles : [],
    smuggle: saved.smuggle ?? null,
    inventory: Array.isArray(saved.inventory) ? saved.inventory : [],
    cardQueue: [],
    latex: [],
    timeLeft: 0,
    dialogue: null,
    nearby: null,
    toast: null,
    fade: false,
    journalOpen: false,
    shopOpen: false,
    quizRight: 0,

    setLang: (lang) => {
      set({ lang })
      persist()
    },

    enterIsland: (character) => {
      set({ screen: 'island', dialogue: null, cardQueue: [], journalOpen: false, shopOpen: false, toast: null })
      if (character) {
        set({ character, finished: false, xp: 0, side: 'idle', bundles: [], smuggle: null, inventory: [], outfit: 'work', owned: ['work'], quizRight: 0 })
      }
      get().setStep(character ? 'p_intro' : get().checkpoint)
    },

    exitToHub: () =>
      set({ screen: 'hub', dialogue: null, cardQueue: [], journalOpen: false, shopOpen: false, toast: null, nearby: null }),

    setStep: (step) => {
      const def = stepDef(step)
      if (def.start) placePlayer(def.start[0], def.start[1], def.start[2])
      const patch: Partial<GameState> = { step, nearby: null, timeLeft: def.timer ?? 0 }
      if (step === 'p_intro') patch.latex = []
      if (step === 'r_pack') patch.inventory = []
      if (def.checkpoint) patch.checkpoint = step
      set(patch)
      if (def.checkpoint) persist()
      storyHooks.onEnter(step)
    },

    startDialogue: (def) => set({ dialogue: { def, index: 0 }, nearby: null }),

    advance: () => {
      const d = get().dialogue
      if (!d) return
      if (d.index < d.def.lines.length - 1) {
        set({ dialogue: { ...d, index: d.index + 1 } })
      } else if (!d.def.choices) {
        set({ dialogue: null })
        d.def.onEnd?.()
      }
    },

    choose: (i) => {
      const c = get().dialogue?.def.choices?.[i]
      if (!c) return
      if (typeof c.then === 'function') {
        set({ dialogue: null })
        c.then()
      } else {
        set({ dialogue: { def: c.then, index: 0 } })
      }
    },

    unlockCard: (id) => {
      if (get().cards.includes(id)) return
      set((s) => ({ cards: [...s.cards, id], cardQueue: [...s.cardQueue, id] }))
      persist()
    },

    dismissCard: () => set((s) => ({ cardQueue: s.cardQueue.slice(1) })),

    collectLatex: (id) => {
      if (get().latex.includes(id)) return
      const latex = [...get().latex, id]
      set({ latex })
      get().showToast('toast.latex', { n: latex.length })
      if (latex.length >= 3) get().setStep('p_bring_mama')
    },

    pickItem: (id) => {
      const { inventory } = get()
      if (inventory.includes(id)) return
      if (inventory.length >= BAG_SIZE) {
        get().showToast('ui.bagfull')
        return
      }
      set({ inventory: [...inventory, id], nearby: null })
      get().showToast('toast.took', { item: `@item.${id}` })
    },

    dropItem: (id) => {
      set((s) => ({ inventory: s.inventory.filter((i) => i !== id) }))
      get().showToast('toast.dropped', { item: `@item.${id}` })
    },

    addXp: (n) => {
      set((s) => ({ xp: s.xp + n }))
      get().showToast('toast.xp', { n })
      persist()
    },

    buyOutfit: (o) => {
      const { xp, owned } = get()
      if (owned.includes(o) || xp < OUTFIT_PRICE) return
      set({ xp: xp - OUTFIT_PRICE, owned: [...owned, o], outfit: o })
      persist()
    },

    wear: (o) => {
      if (!get().owned.includes(o)) return
      set({ outfit: o })
      persist()
    },

    setSide: (side) => {
      set(side === 'idle' ? { side, bundles: [] } : { side })
      persist()
    },

    pickBundle: (id) => {
      if (get().bundles.includes(id)) return
      const bundles = [...get().bundles, id]
      set({ bundles, nearby: null })
      get().showToast('toast.bundle', { n: bundles.length })
      if (bundles.length >= 4) set({ side: 'carry' })
      persist()
    },

    showToast: (key, vars) => {
      clearTimeout(toastTimer)
      set({ toast: { key, vars, n: ++toastCount } })
      toastTimer = setTimeout(() => set({ toast: null }), 2800)
    },

    fadeTo: (fn) => {
      if (get().fade) return
      set({ fade: true })
      setTimeout(() => {
        fn()
        setTimeout(() => set({ fade: false }), 400)
      }, 450)
    },

    setJournal: (open) => set({ journalOpen: open }),
    setShop: (open) => set({ shopOpen: open, nearby: null }),

    finish: () => {
      set((s) => ({ finished: true, completed: s.completed.includes(s.character) ? s.completed : [...s.completed, s.character] }))
      persist()
    },

    save: persist,
  }
})

/** True while the player should not be able to walk or interact. */
export function isBlocked(s: GameState): boolean {
  return !!s.dialogue || s.cardQueue.length > 0 || s.journalOpen || s.shopOpen || s.fade || !!stepDef(s.step).overlay
}
