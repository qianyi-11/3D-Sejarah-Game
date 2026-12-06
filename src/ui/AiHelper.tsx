import { useEffect, useRef, useState, type FormEvent } from 'react'
import { create } from 'zustand'
import { FIGURES } from '../game/figures'
import { translate, useT } from '../i18n'
import { ALL_CARDS, stepDef, useGame } from '../state/store'

/* The AI helper ("Cikgu AI"): a round button that opens a chat panel sliding in from the right, a
   quarter of the screen wide. It is drawn in the game's own colours; which model answers is a
   server detail (see api/ask.ts) and is not shown to the player.

   The browser never holds the API key. Questions go to /api/ask on this project's own server
   (see server/ask.ts), which adds the key from the .env file and asks Gemini. */

interface Message {
  role: 'user' | 'model'
  text: string
  /** A reply that is really an error notice: shown in the chat, but not sent back as conversation. */
  error?: boolean
}

interface AiState {
  open: boolean
  busy: boolean
  messages: Message[]
  setOpen: (open: boolean) => void
  ask: (question: string) => Promise<void>
}

/** What can go wrong, as reported by the server, and the text shown for each. */
const ERRORS: Record<string, string> = {
  nokey: 'ai.err.nokey',
  badkey: 'ai.err.badkey',
  busy: 'ai.err.busy',
  blocked: 'ai.err.blocked',
}

/** The history the game teaches, in the player's language: sent along as the helper's reference notes. */
function knowledge(): string {
  const { lang, character } = useGame.getState()
  const t = (key: string) => translate(lang, key, undefined, character)
  const cards = ALL_CARDS.map((id) => `${t(`card.${id}.title`)}: ${t(`card.${id}.text`)}`)
  const figures = FIGURES.map((f) => `${t(`name.${f.id}`)} (${t(`fig.${f.id}.role`)}, ${f.year}): ${t(`fig.${f.id}.text`)}`)
  return [...cards, ...figures].join('\n')
}

/** What the player has been asked to do at this point of the story, if they are in the game. */
function where(): string {
  const s = useGame.getState()
  if (s.screen !== 'island') return ''
  const def = stepDef(s.step)
  return def.objective ? `${def.year}. ${translate(s.lang, def.objective, { n: s.latex.length }, s.character)}` : def.year
}

export const useAi = create<AiState>((set, get) => ({
  open: false,
  busy: false,
  messages: [],
  setOpen: (open) => set({ open }),

  ask: async (question) => {
    const text = question.trim()
    if (!text || get().busy) return
    const messages: Message[] = [...get().messages, { role: 'user', text }]
    set({ messages, busy: true })
    let reply: Message
    try {
      const res = await fetch('/api/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          lang: useGame.getState().lang,
          knowledge: knowledge(),
          where: where(),
          messages: messages.filter((m) => !m.error).map(({ role, text: said }) => ({ role, text: said })),
        }),
      })
      const data = (await res.json().catch(() => ({}))) as { text?: string; error?: string }
      reply = data.text ? { role: 'model', text: data.text } : { role: 'model', text: ERRORS[data.error ?? ''] ?? 'ai.err.failed', error: true }
    } catch {
      reply = { role: 'model', text: 'ai.err.failed', error: true }
    }
    set((s) => ({ messages: [...s.messages, reply], busy: false }))
  },
}))

/** The helper's own mark: a teacher's cap ("cikgu" means teacher), drawn for this game. */
function Cap() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden>
      <path d="M12 4 1.5 9.2 12 14.4l10.5-5.2L12 4z" />
      <path d="M6 12.9v3.6c0 1.5 2.7 2.7 6 2.7s6-1.2 6-2.7v-3.6l-6 3-6-3z" />
      <path d="M20.6 10.4h1.4v5.4h-1.4z" />
    </svg>
  )
}

/** The button that opens and closes the helper: the cap and the name, or just the cap on a phone. */
export function AiButton() {
  const t = useT()
  const open = useAi((s) => s.open)
  return (
    <button className={'ai-btn' + (open ? ' on' : '')} onClick={() => useAi.getState().setOpen(!open)} aria-label={t('ai.title')} aria-expanded={open} title={t('ai.title')}>
      <Cap />
      <span className="wide-only">{t('ai.title')}</span>
    </button>
  )
}

const STARTERS = ['ai.q1', 'ai.q2', 'ai.q3']

/** The chat panel. It is always in the page so that it can slide in and out; while closed it cannot be reached. */
export function AiPanel() {
  const t = useT()
  const open = useAi((s) => s.open)
  const busy = useAi((s) => s.busy)
  const messages = useAi((s) => s.messages)
  const [draft, setDraft] = useState('')
  const list = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (open) input.current?.focus()
  }, [open])
  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight })
  }, [messages, busy])

  const send = (e: FormEvent) => {
    e.preventDefault()
    void useAi.getState().ask(draft)
    setDraft('')
  }

  return (
    <aside className={'ai-panel' + (open ? ' open' : '')} aria-hidden={!open} inert={!open}>
      <header>
        <span className="ai-mark">
          <Cap />
        </span>
        <div>
          <strong>{t('ai.title')}</strong>
          <small>{t('ai.sub')}</small>
        </div>
        <button className="ai-close" onClick={() => useAi.getState().setOpen(false)} aria-label={t('ui.close')}>
          ✕
        </button>
      </header>

      <div className="ai-list" ref={list}>
        <p className="ai-msg model">{t('ai.hello')}</p>
        {messages.map((m, i) => (
          <p key={i} className={'ai-msg ' + m.role + (m.error ? ' error' : '')}>
            {m.error ? t(m.text) : m.text}
          </p>
        ))}
        {busy && <p className="ai-msg model thinking">{t('ai.thinking')}</p>}
        {!messages.length && (
          <div className="ai-starters">
            {STARTERS.map((key) => (
              <button key={key} onClick={() => void useAi.getState().ask(t(key))}>
                {t(key)}
              </button>
            ))}
          </div>
        )}
      </div>

      <form onSubmit={send}>
        <input ref={input} value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={t('ai.placeholder')} maxLength={400} aria-label={t('ai.placeholder')} />
        <button className="btn small" disabled={busy || !draft.trim()}>
          {t('ai.send')}
        </button>
      </form>
      <p className="ai-note">{t('ai.note')}</p>
    </aside>
  )
}
