import { create } from 'zustand'
import { placePlayer } from '../game/runtime'
import { POS, VPOS, type Zone } from '../game/layout'
import type { Vars } from '../i18n'

export const LANGS = ['ms', 'en', 'zh'] as const
export type Lang = (typeof LANGS)[number]
export type Screen = 'hub' | 'island'
export type Mood = 'day' | 'morning' | 'dusk' | 'night' | 'dawn'
/** The three children in the story. The player is one of them; the other two are the friends met at the gate. */
export const CHARACTERS = ['seng', 'amin', 'ravi'] as const
export type Character = (typeof CHARACTERS)[number]
/**
 * Who the player is. There is no choosing: every game is played as this child. (The families'
 * looks are in game/cast.ts, and text written for the others is under "key@amin" / "key@ravi".)
 */
export const HERO: Character = 'seng'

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
  overlay?: 'title' | 'end'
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
  // 1950: the morning the soldiers come
  r_wake: { zone: 'home', mood: 'dawn', year: '1950', objective: 'obj.r_wake', start: [0.8, 2.2, 0.2], checkpoint: true },
  r_pack: { zone: 'home', mood: 'dawn', year: '1950', objective: 'obj.r_pack' },
  r_march: { zone: 'home', mood: 'dawn', year: '1950', objective: 'obj.r_march' },
  // 1950: the New Village. The lorry gets there late in the day; a title card introduces the place.
  v_arrive: { zone: 'village', mood: 'dusk', year: '1950', overlay: 'title', start: VPOS.arrive, checkpoint: true },
  // the man the plan is named after is here to see the move for himself
  v_post: { zone: 'village', mood: 'dusk', year: '1950', objective: 'obj.v_post' },
  v_briggs: { zone: 'village', mood: 'dusk', year: '1950', objective: 'obj.v_briggs' },
  v_register: { zone: 'village', mood: 'dusk', year: '1950', objective: 'obj.v_register', free: true },
  v_ration: { zone: 'village', mood: 'dusk', year: '1950', objective: 'obj.v_ration', free: true },
  v_evening: { zone: 'village', mood: 'dusk', year: '1950', objective: 'obj.v_evening', free: true },
  v_whisper: { zone: 'village', mood: 'dawn', year: '1950', objective: 'obj.v_whisper', start: atHome, checkpoint: true, free: true },
  v_gate: { zone: 'village', mood: 'morning', year: '1950', objective: 'obj.v_gate', free: true },
  v_friends: { zone: 'village', mood: 'morning', year: '1950', objective: 'obj.v_friends', outside: 9 },
  v_curfew: { zone: 'village', mood: 'dusk', year: '1950', objective: 'obj.v_curfew', start: VPOS.curfewStart, outside: 54, timer: 10 },
  v_night: { zone: 'village', mood: 'night', year: '1950', objective: 'obj.v_night', start: atHome },
  // later years
  // 1955 opens with a caption at the top of the screen, not a card
  y_radio: { zone: 'village', mood: 'day', year: '1955', objective: 'obj.y_radio', start: atHome, checkpoint: true, free: true },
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

/**
 * THE HISTORY KNOWLEDGE SHOWN IN THE GAME. This list is fixed by the project owner: do not add,
 * drop, merge or re-time a card without being asked. Each one is shown once, as a card, after the
 * action given here (and can be read again in the journal):
 *
 *   minyuen      after the strangers come for rice at night (1948)
 *   darurat      after Pak Ali brings the news of the Emergency (1948)
 *   kampungbaru  the "1950 · Kampung Baru" card on arriving at the New Village
 *   pendaftaran  once, after the identity card AND the rice ration have both been collected
 *   perangsaraf  after picking up a leaflet on the night they fall
 *   baling       after listening to the radio (1955)
 *   tamat        the "1960" card
 */
export const ALL_CARDS = ['minyuen', 'darurat', 'kampungbaru', 'pendaftaran', 'perangsaraf', 'baling', 'tamat']
/** Historical figures the player can meet. Each has a profile in the Characters archive. */
export const ALL_FIGURES = ['briggs']
/** Scripted camera shots. The script for each is in game/cinematics.ts. */
export type CineId = 'chop' | 'briggs'
export type JournalTab = 'cards' | 'figures'
export const OUTFIT_PRICE = 50
export const OUTFITS = ['work', 'school', 'festive'] as const
export type Outfit = (typeof OUTFITS)[number]
/** idle: not started. active: collecting Nenek's bundles. carry: all found, take them to her house. */
export type SideState = 'idle' | 'active' | 'carry' | 'done'

const SAVE_KEY = 'pulau-sejarah-v2'
interface Save {
  lang: Lang
  cards: string[]
  /** Historical figures met in this run. Like the history cards, they start empty when the story is restarted. */
  figures: string[]
  /** Cut-scenes already watched in this playthrough, so none plays twice. */
  seen: string[]
  checkpoint: Step
  finished: boolean
  xp: number
  outfit: Outfit
  owned: Outfit[]
  side: SideState
  bundles: string[]
  smuggle: boolean | null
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
  /** Always HERO; kept in the state so the scenes and texts can ask who the player is. */
  character: Character
  screen: Screen
  step: Step
  cardQueue: string[]
  latex: string[]
  timeLeft: number
  dialogue: { def: DialogueDef; index: number } | null
  nearby: string | null
  toast: { key: string; vars?: Vars; n: number } | null
  /** A caption shown briefly at the top when the story jumps in time or place. */
  banner: { key: string; n: number } | null
  /** A scripted camera shot or cut-scene; the player cannot move while it plays. */
  cine: CineId | null
  /** The "historical figure discovered" notice, shown for a few seconds. */
  found: { id: string; n: number } | null
  fade: boolean
  journalOpen: boolean
  journalTab: JournalTab
  shopOpen: boolean
  quizRight: number

  setLang: (lang: Lang) => void
  /** Carries on from the last checkpoint, or with `restart` begins the story again with nothing collected. */
  enterIsland: (restart?: boolean) => void
  exitToHub: () => void
  setStep: (step: Step) => void
  startDialogue: (def: DialogueDef) => void
  advance: () => void
  choose: (i: number) => void
  /** `quiet` adds the card to the journal without stopping play to show it. */
  unlockCard: (id: string, quiet?: boolean) => void
  /** Adds a figure to the archive. Returns false if they were already in it. */
  discoverFigure: (id: string) => boolean
  dismissFound: () => void
  markSeen: (cine: CineId) => void
  dismissCard: () => void
  collectLatex: (id: string) => void
  addXp: (n: number) => void
  buyOutfit: (o: Outfit) => void
  wear: (o: Outfit) => void
  setSide: (side: SideState) => void
  pickBundle: (id: string) => void
  showToast: (key: string, vars?: Vars) => void
  showBanner: (key: string) => void
  fadeTo: (fn: () => void) => void
  setJournal: (open: boolean, tab?: JournalTab) => void
  setShop: (open: boolean) => void
  finish: () => void
  save: () => void
}

/** The story script registers itself here so the store can tell it when a step begins. */
export const storyHooks: { onEnter: (step: Step) => void } = { onEnter: () => {} }

let toastTimer: ReturnType<typeof setTimeout> | undefined
let bannerTimer: ReturnType<typeof setTimeout> | undefined
let foundTimer: ReturnType<typeof setTimeout> | undefined
let toastCount = 0

const isStep = (s: unknown): s is Step => typeof s === 'string' && s in STEPS
/** Checkpoints saved by earlier versions under step names that no longer exist. */
const RENAMED: Record<string, Step> = { y_1955: 'y_radio' }
const savedCheckpoint = typeof saved.checkpoint === 'string' ? (RENAMED[saved.checkpoint] ?? saved.checkpoint) : undefined

export const useGame = create<GameState>((set, get) => {
  const persist = () => {
    const { lang, cards, figures, seen, checkpoint, finished, xp, outfit, owned, side, bundles, smuggle } = get()
    try {
      localStorage.setItem(
        SAVE_KEY,
        JSON.stringify({ lang, cards, figures, seen, checkpoint, finished, xp, outfit, owned, side, bundles, smuggle } satisfies Save),
      )
    } catch {
      /* storage unavailable: the game still works, it just won't remember */
    }
  }

  return {
    lang: LANGS.includes(saved.lang as Lang) ? (saved.lang as Lang) : 'ms',
    character: HERO,
    screen: 'hub',
    step: 'p_intro',
    checkpoint: isStep(savedCheckpoint) ? savedCheckpoint : 'p_intro',
    finished: !!saved.finished,
    cards: Array.isArray(saved.cards) ? saved.cards.filter((c) => ALL_CARDS.includes(c)) : [],
    figures: Array.isArray(saved.figures) ? saved.figures.filter((f) => ALL_FIGURES.includes(f)) : [],
    seen: Array.isArray(saved.seen) ? saved.seen : [],
    xp: typeof saved.xp === 'number' ? saved.xp : 0,
    outfit: OUTFITS.includes(saved.outfit as Outfit) ? (saved.outfit as Outfit) : 'work',
    owned: Array.isArray(saved.owned) ? saved.owned.filter((o) => OUTFITS.includes(o)) : ['work'],
    side: saved.side ?? 'idle',
    bundles: Array.isArray(saved.bundles) ? saved.bundles : [],
    smuggle: saved.smuggle ?? null,
    cardQueue: [],
    latex: [],
    timeLeft: 0,
    dialogue: null,
    nearby: null,
    toast: null,
    banner: null,
    cine: null,
    found: null,
    fade: false,
    journalOpen: false,
    journalTab: 'cards',
    shopOpen: false,
    quizRight: 0,

    setLang: (lang) => {
      set({ lang })
      persist()
    },

    enterIsland: (restart) => {
      set({ screen: 'island', dialogue: null, cardQueue: [], journalOpen: false, shopOpen: false, toast: null, banner: null, cine: null, found: null })
      if (restart) {
        // a new run starts with an empty journal and archive, so every history card and figure is shown again
        set({ cards: [], figures: [], finished: false, seen: [], xp: 0, side: 'idle', bundles: [], smuggle: null, outfit: 'work', owned: ['work'], quizRight: 0 })
      }
      get().setStep(restart ? 'p_intro' : get().checkpoint)
    },

    exitToHub: () =>
      set({ screen: 'hub', dialogue: null, cardQueue: [], journalOpen: false, shopOpen: false, toast: null, banner: null, cine: null, found: null, nearby: null }),

    setStep: (step) => {
      const def = stepDef(step)
      if (def.start) placePlayer(def.start[0], def.start[1], def.start[2])
      const patch: Partial<GameState> = { step, nearby: null, timeLeft: def.timer ?? 0 }
      if (step === 'p_intro') patch.latex = []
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

    unlockCard: (id, quiet) => {
      if (get().cards.includes(id)) return
      set((s) => ({ cards: [...s.cards, id], cardQueue: quiet ? s.cardQueue : [...s.cardQueue, id] }))
      persist()
    },

    discoverFigure: (id) => {
      if (get().figures.includes(id)) return false
      clearTimeout(foundTimer)
      set((s) => ({ figures: [...s.figures, id], found: { id, n: ++toastCount } }))
      foundTimer = setTimeout(() => set({ found: null }), 10000)
      persist()
      return true
    },

    dismissFound: () => {
      clearTimeout(foundTimer)
      set({ found: null })
    },

    markSeen: (cine) => {
      if (get().seen.includes(cine)) return
      set((s) => ({ seen: [...s.seen, cine] }))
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

    showBanner: (key) => {
      clearTimeout(bannerTimer)
      set({ banner: { key, n: ++toastCount } })
      bannerTimer = setTimeout(() => set({ banner: null }), 5200)
    },

    fadeTo: (fn) => {
      if (get().fade) return
      set({ fade: true })
      setTimeout(() => {
        fn()
        setTimeout(() => set({ fade: false }), 400)
      }, 450)
    },

    setJournal: (open, tab) => set(tab ? { journalOpen: open, journalTab: tab } : { journalOpen: open }),
    setShop: (open) => set({ shopOpen: open, nearby: null }),

    finish: () => {
      set({ finished: true })
      persist()
    },

    save: persist,
  }
})

/** True while the player should not be able to walk or interact. */
export function isBlocked(s: GameState): boolean {
  return !!s.dialogue || s.cardQueue.length > 0 || s.journalOpen || s.shopOpen || s.fade || !!s.cine || !!stepDef(s.step).overlay
}
