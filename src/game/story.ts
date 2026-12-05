import { Vector3 } from 'three'
import { CHARACTERS, isBlocked, stepDef, storyHooks, useGame, type DialogueDef, type GameState, type Line, type Step } from '../state/store'
import type { Vars } from '../i18n'
import { playCinematic } from './cinematics'
import { BUNDLES, LATEX_TREES, PLACES, POS, VPOS } from './layout'
import { rt } from './runtime'
import { siren } from './sound'

/** Something in the world the player can walk up to and use during the current step. */
export interface Interactable {
  id: string
  x: number
  z: number
  r: number
  label: string
  vars?: Vars
  /** Runs as soon as the player is in range, with no button press. */
  auto?: boolean
  /** main: the story objective (gold marker). side: the optional mission (blue). talk: just someone to chat with. */
  kind: 'main' | 'side' | 'talk'
  /** Height of the floating marker above the ground. */
  marker: number
  small?: boolean
  run: () => void
}

const g = () => useGame.getState()
const say = (who: string, text: string): Line => ({ who: who ? `name.${who}` : '', text })
const talk = (def: DialogueDef) => g().startDialogue(def)
type At = readonly number[]

function person(id: string, at: At, run: () => void, kind: Interactable['kind'] = 'main', label = 'act.talk'): Interactable {
  return { id, x: at[0], z: at[1], r: 2.2, label, kind, marker: 2.15, run }
}
/** A place that triggers by itself when the player walks into it. */
function spot(id: string, at: At, r: number, run: () => void, marker = 1.6): Interactable {
  return { id, x: at[0], z: at[1], r, label: 'act.talk', auto: true, kind: 'main', marker, run }
}
/** Someone who just has a line or two to say. */
function chat(id: string, at: At, who: string, keys: string[]): Interactable {
  return person(id, at, () => talk({ lines: keys.map((k) => say(who, k)) }), 'talk')
}
const reward = (xp: number, ...cards: string[]) => {
  cards.forEach((c) => g().unlockCard(c))
  if (xp) g().addXp(xp)
}
const go = (step: Step) => g().setStep(step)
/** Fades to another step. A history card that has just popped up is read first: the fade waits until it is closed. */
const cut = (step: Step) => {
  const fade = () => g().fadeTo(() => g().setStep(step))
  if (!g().cardQueue.length) return fade()
  const stop = useGame.subscribe((s) => {
    if (s.screen !== 'island') stop()
    else if (!s.cardQueue.length) {
      stop()
      fade()
    }
  })
}

/* ---------- the optional mission: A New Beginning ---------- */

function sideMission(s: GameState): Interactable[] {
  if (s.side === 'done') return []
  if (s.side === 'carry') {
    return [
      person(
        'nenek',
        VPOS.nenekDoor,
        () =>
          talk({
            lines: [say('nenek', 'd.nenek3'), say('nenek', 'd.nenek4')],
            onEnd: () => {
              g().setSide('done')
              g().addXp(100)
            },
          }),
        'side',
      ),
    ]
  }
  const nenek = person(
    'nenek',
    VPOS.nenekLorry,
    () =>
      s.side === 'idle'
        ? talk({
            lines: [say('nenek', 'd.nenek1'), say('nenek', 'd.nenek2')],
            choices: [
              {
                label: 'c.nenek.yes',
                then: () => {
                  g().setSide('active')
                  g().showToast('toast.sidestart')
                },
              },
              { label: 'c.nenek.no', then: () => {} },
            ],
          })
        : talk({ lines: [say('nenek', 'd.nenek.wait')] }),
    s.side === 'idle' ? 'side' : 'talk',
  )
  if (s.side === 'idle') return [nenek]
  const bundles: Interactable[] = BUNDLES.filter((b) => !s.bundles.includes(b.id)).map((b) => ({
    id: `bundle:${b.id}`,
    x: b.x,
    z: b.z,
    r: 1.3,
    label: 'act.pick',
    kind: 'side',
    marker: 0.9,
    small: true,
    run: () => g().pickBundle(b.id),
  }))
  return [nenek, ...bundles]
}

/** People in the village who are there to be talked to whenever the player wanders by. */
function villagers(s: GameState): Interactable[] {
  const def = stepDef(s.step)
  if (!def.free) return []
  const list: Interactable[] = [
    person('wong', VPOS.wong, () => talk({ lines: [say('wong', 'd.wong1')], onEnd: () => g().setShop(true) }), 'talk', 'act.shop'),
    chat('cikgu', VPOS.cikgu, 'cikgu', ['d.cikgu1', 'd.cikgu2']),
  ]
  if (def.year === '1950') {
    list.push(...sideMission(s))
    list.push(chat('ali', VPOS.aliGate, 'ali', ['d.ali.guard1', 'd.ali.guard2']))
    list.push(chat('sergeant', VPOS.sergeant, 'sergeant', ['d.reg.again']))
    // Briggs is here only on the evening the families arrive
    if (def.mood === 'dusk') list.push({ ...chat('briggs', VPOS.briggs, 'briggs', ['d.briggs.again']), r: 2.6 })
    list.push(chat('clerk', VPOS.clerk, 'clerk', ['d.ration.again']))
    list.push(chat('mama', VPOS.mamaHome, 'mama', ['d.mama.chat']))
    list.push(chat('mei', VPOS.meiHome, 'mei', ['d.mei.chat']))
  }
  return list
}

/* ---------- the child's questions at the very end ---------- */

/** `right` is the index of the correct answer among a, b, c. */
const QUIZ = [
  { q: 'q1', right: 1 },
  { q: 'q2', right: 0 },
  { q: 'q3', right: 2 },
  { q: 'q4', right: 1 },
  { q: 'q5', right: 0 },
]
export const QUIZ_LENGTH = QUIZ.length
const stumbled = new Set<number>()

function ask(i: number) {
  const { q, right } = QUIZ[i]
  talk({
    lines: [say('child', `${q}.q`)],
    choices: ['a', 'b', 'c'].map((opt, k) => ({
      label: `${q}.${opt}`,
      then:
        k === right
          ? {
              lines: [say('child', 'quiz.right')],
              onEnd: () => {
                if (!stumbled.has(i)) {
                  useGame.setState((st) => ({ quizRight: st.quizRight + 1 }))
                  g().addXp(20)
                }
                if (i + 1 < QUIZ.length) ask(i + 1)
                else
                  talk({
                    lines: [say('child', 'quiz.thanks')],
                    onEnd: () => {
                      g().finish()
                      cut('e_end')
                    },
                  })
              },
            }
          : {
              lines: [say('child', 'quiz.wrong'), say('', `${q}.hint`)],
              onEnd: () => {
                stumbled.add(i)
                ask(i)
              },
            },
    })),
  })
}

/* ---------- what can be used at each step of the main story ---------- */

function mainStory(s: GameState): Interactable[] {
  switch (s.step) {
    case 'p_talk_papa':
      return [person('papa', POS.papaEstate, () => talk({ lines: [say('papa', 'd.papa1'), say('papa', 'd.papa2')], onEnd: () => go('p_collect') }))]

    case 'p_collect':
      return LATEX_TREES.filter((t) => !s.latex.includes(t.id)).map((t) => spot(t.id, [t.x, t.z], 1.6, () => g().collectLatex(t.id), 1.75))

    case 'p_bring_mama':
      return [person('mama', POS.mama, () => talk({ lines: [say('mama', 'd.mama1'), say('mama', 'd.mama2')], onEnd: () => cut('p_night') }))]

    case 'p_night': {
      const after = [say('mama', 'd.after1'), say('mama', 'd.after2')]
      const onEnd = () => {
        reward(10, 'minyuen')
        cut('p_morning')
      }
      return [
        person('strangers', POS.stranger1, () =>
          talk({
            lines: [say('stranger', 'd.stranger1'), say('mama', 'd.mama3')],
            choices: [
              { label: 'c.give', then: { lines: [say('stranger', 'd.give1'), ...after], onEnd } },
              { label: 'c.refuse', then: { lines: [say('stranger', 'd.refuse1'), say('', 'd.refuse2'), ...after], onEnd } },
            ],
          }),
        ),
      ]
    }

    case 'p_morning':
      return [
        person('ali', POS.ali, () =>
          talk({
            lines: [say('ali', 'd.ali1'), say('ali', 'd.ali2')],
            onEnd: () => {
              reward(10, 'darurat')
              cut('r_wake')
            },
          }),
        ),
      ]

    case 'r_pack':
      // one bundle is all the family takes
      return [
        {
          id: 'luggage',
          x: POS.luggage[0],
          z: POS.luggage[1],
          r: 1.5,
          label: 'act.pick',
          kind: 'main',
          marker: 1.1,
          run: () => {
            g().showToast('toast.luggage')
            go('r_march')
          },
        },
      ]

    case 'r_march':
      // straight onto the lorry, and on to the New Village
      return [spot('truck', POS.board, 2.3, () => cut('v_arrive'), 2.3)]

    case 'v_post':
      // walking up to the police post starts the scene that introduces Briggs (once per playthrough)
      return [
        spot(
          'post',
          VPOS.postSpot,
          4,
          () => {
            if (s.seen.includes('briggs')) return go('v_briggs')
            g().markSeen('briggs')
            playCinematic('briggs', () => {
              if (g().step === 'v_post') go('v_briggs')
            })
          },
          2.3,
        ),
      ]

    case 'v_briggs':
      return [
        {
          ...person('briggs', VPOS.briggs, () =>
            talk({
              lines: [say('briggs', 'd.briggs1'), say('briggs', 'd.briggs2')],
              onEnd: () => {
                // he joins the Characters archive; the reward is given only the first time he is met
                const first = g().discoverFigure('briggs')
                if (first) g().addXp(30)
                go('v_register')
              },
            }),
          ),
          r: 2.6,
          marker: 2.3,
        },
      ]

    case 'v_register':
      return [
        person('sergeant', VPOS.sergeant, () =>
          talk({
            lines: [say('sergeant', 'd.reg1'), say('sergeant', 'd.reg2'), say('', 'd.reg3')],
            onEnd: () => {
              g().addXp(20)
              go('v_ration')
            },
          }),
        ),
      ]

    case 'v_ration':
      return [
        person('clerk', VPOS.clerk, () =>
          talk({
            lines: [say('clerk', 'd.ration1')],
            onEnd: () =>
              stampShot(() =>
                talk({
                  lines: [say('clerk', 'd.ration2')],
                  onEnd: () => {
                    // identity card and ration both in hand: now, and only now, the registration card is shown
                    reward(20, 'pendaftaran')
                    go('v_evening')
                  },
                }),
              ),
          }),
        ),
      ]

    case 'v_evening':
      return [person('mama', VPOS.mamaHome, () => talk({ lines: [say('mama', 'd.eve1'), say('papa', 'd.eve2')], onEnd: () => cut('v_whisper') }))]

    case 'v_whisper': {
      const decide = (smuggle: boolean) => () => {
        useGame.setState({ smuggle })
        g().save()
        go('v_gate')
      }
      return [
        person('keong', VPOS.keong, () =>
          talk({
            lines: [say('keong', 'd.keong1'), say('keong', 'd.keong2')],
            choices: [
              { label: 'c.keong.no', then: { lines: [say('keong', 'd.keong.no')], onEnd: decide(false) } },
              { label: 'c.keong.yes', then: { lines: [say('keong', 'd.keong.yes'), say('', 'd.keong.yes2')], onEnd: decide(true) } },
            ],
          }),
        ),
      ]
    }

    case 'v_gate':
      return [
        person('guard', VPOS.guard, () =>
          talk({
            lines: s.smuggle
              ? [say('guard', 'd.gate1'), say('guard', 'd.caught1'), say('ali', 'd.caught2'), say('guard', 'd.caught3'), say('', 'd.caught4')]
              : [say('guard', 'd.gate1'), say('guard', 'd.clear1'), say('ali', 'd.clear2')],
            onEnd: () => {
              if (!s.smuggle) g().addXp(30)
              go('v_friends')
            },
          }),
        ),
      ]

    case 'v_friends': {
      // the two children the player did not choose
      const [a, b] = CHARACTERS.filter((c) => c !== s.character)
      return [
        spot(
          'friends',
          PLACES.gateOut,
          2.6,
          () =>
            talk({
              lines: [say(a, `kid.${a}1`), say(a, `kid.${a}2`), say(b, `kid.${b}1`), say(b, `kid.${b}2`), say(b, 'd.friends.all'), say('', 'd.friends3')],
              onEnd: () => {
                g().addXp(20)
                cut('v_curfew')
              },
            }),
          2.1,
        ),
      ]
    }

    case 'v_curfew':
      return [
        spot(
          'home',
          VPOS.home,
          2.4,
          () => {
            siren(false)
            talk({
              lines: [say('mama', 'd.curfew.safe1'), say('papa', 'd.curfew.safe2')],
              onEnd: () => {
                g().addXp(40)
                cut('v_night')
              },
            })
          },
          2.4,
        ),
      ]

    case 'v_night':
      return [
        {
          ...person(
            'leaflet',
            VPOS.leaflet,
            () =>
              talk({
                // the leaflet speaks for itself; the history card that follows names what it is
                lines: [say('', 'd.leaf1')],
                onEnd: () => {
                  reward(20, 'perangsaraf')
                  cut('y_radio')
                },
              }),
            'main',
            'act.pick',
          ),
          marker: 1,
        },
      ]

    case 'y_radio':
      return [
        person(
          'radio',
          VPOS.radio,
          () =>
            talk({
              lines: [say('radio', 'd.radio1'), say('radio', 'd.radio2'), say('wong', 'd.radio3')],
              onEnd: () => {
                reward(20, 'baling')
                cut('y_1960')
              },
            }),
          'main',
          'act.listen',
        ),
      ]

    case 'y_gate':
      return [
        person('ali', VPOS.aliGate, () =>
          talk({
            lines: [say('ali', 'd.end1'), say('ali', 'd.end2')],
            onEnd: () => {
              g().addXp(20)
              go('y_walk')
            },
          }),
        ),
      ]

    case 'y_walk':
      return [spot('out', PLACES.gateOut, 2.6, () => go('e_child'), 2.1)]

    default:
      return []
  }
}

export function buildInteractables(s: GameState): Interactable[] {
  const main = mainStory(s)
  const taken = new Set(main.map((i) => i.id))
  return [...main, ...villagers(s).filter((i) => !taken.has(i.id))]
}

/* ---------- scripted moments ---------- */

const PUSHES = ['push.1', 'push.2', 'push.3']
let pushCount = 0

/**
 * A soldier shoves the player on towards the lorry. Called when they dawdle or turn back.
 * Only Ah Seng's family is being moved by force; the other two walk to their lorry unescorted.
 */
export function marchPush() {
  if (g().character !== 'seng') return
  const dx = POS.board[0] - rt.pos.x
  const dz = POS.board[1] - rt.pos.z
  const d = Math.hypot(dx, dz) || 1
  rt.push.set((dx / d) * 5.5, 0, (dz / d) * 5.5)
  rt.shake = 0.35
  g().showToast(PUSHES[pushCount++ % PUSHES.length])
}

/** Called once a second while a step's countdown runs. */
export function onTick(step: Step, left: number) {
  if (step === 'v_curfew' && left === 5) g().showToast('toast.gateclosing')
}

export function onTimeUp(step: Step) {
  if (step === 'v_curfew') {
    siren(false)
    talk({
      lines: [say('guard', 'd.curfew.caught1'), say('guard', 'd.curfew.caught2'), say('', 'd.curfew.caught3')],
      onEnd: () => cut('v_night'),
    })
  }
}

/** The ration clerk stamps the family's card: a short close shot, then `then` carries on. */
function stampShot(then: () => void) {
  playCinematic('chop', () => {
    if (g().step === 'v_ration') then()
  })
}

/** Runs `fn` shortly after a step begins, unless the story has already moved on. */
function soon(step: Step, ms: number, fn: () => void) {
  setTimeout(() => {
    const s = g()
    if (s.step === step && s.screen === 'island' && !s.dialogue) fn()
  }, ms)
}

storyHooks.onEnter = (step) => {
  siren(false)
  switch (step) {
    case 'r_wake':
      g().showBanner('banner.later')
      soon(step, 900, () =>
        talk({
          lines: [say('soldier', 'd.raid1'), say('papa', 'd.raid2'), say('officer', 'd.officer1'), say('officer', 'd.officer2')],
          onEnd: () => go('r_pack'),
        }),
      )
      break
    case 'v_post':
      // straight after the title card, before the player has walked anywhere
      talk({ lines: [say('papa', 'd.arrive')] })
      break
    case 'y_radio':
      g().showBanner('banner.1955')
      break
    case 'r_march':
      pushCount = 0
      soon(step, 300, () => talk({ lines: [say('soldier', 'd.march1')] }))
      break
    case 'v_curfew':
      soon(step, 900, () => talk({ lines: [say('', 'd.curfew1'), say('papa', 'd.curfew2')], onEnd: () => siren(true) }))
      break
    case 'v_night':
      soon(step, 1600, () => g().showToast('toast.plane'))
      break
    case 'e_child':
      stumbled.clear()
      useGame.setState({ quizRight: 0 })
      soon(step, 2800, () => talk({ lines: [say('child', 'd.child1'), say('child', 'd.child2')], onEnd: () => ask(0) }))
      break
  }
}

/** Runs the interactable the player is standing next to (the button in the HUD, or the E key). */
export function triggerNearby() {
  const s = g()
  if (isBlocked(s) || !s.nearby) return
  buildInteractables(s)
    .find((i) => i.id === s.nearby)
    ?.run()
}

/** Called when the player taps an object in the world: walk there, then use it. */
export function goInteract(id: string, x: number, z: number) {
  if (isBlocked(g())) return
  rt.target = new Vector3(x, 0, z)
  rt.pending = id
}
