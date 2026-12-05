import { ALL_CARDS, ALL_FIGURES, OUTFIT_PRICE, OUTFITS, stepDef, useGame, type Step } from '../state/store'
import { FIGURES, type FigureDef } from '../game/figures'
import { useT } from '../i18n'
import { QUIZ_LENGTH } from '../game/story'
import { CAST } from '../game/cast'

/* ---------- dialogue ---------- */

export function DialogueBox() {
  const t = useT()
  const dialogue = useGame((s) => s.dialogue)
  const advance = useGame((s) => s.advance)
  const choose = useGame((s) => s.choose)
  if (!dialogue) return null
  const { def, index } = dialogue
  const line = def.lines[index]
  const atChoice = index === def.lines.length - 1 && !!def.choices
  return (
    <div className="dialogue" onClick={atChoice ? undefined : advance}>
      {line.who ? <div className="who">{t(line.who)}</div> : null}
      <p className={line.who ? '' : 'narration'}>{t(line.text)}</p>
      {atChoice ? (
        <div className={'choices' + (def.choices!.length > 2 ? ' stacked' : '')}>
          {def.choices!.map((c, i) => (
            <button key={c.label} className="btn" onClick={() => choose(i)}>
              <kbd>{i + 1}</kbd> {t(c.label)}
            </button>
          ))}
        </div>
      ) : (
        <button className="btn small next" aria-label={t('ui.next')}>
          ▶
        </button>
      )}
    </div>
  )
}

/* ---------- title cards between scenes ---------- */

/**
 * `card` names a history card whose text this title card shows: the card joins the journal when
 * the title card is closed, and is not shown a second time as a pop-up.
 */
const TITLES: Partial<Record<Step, { title: string; body: string; hint?: string; btn: string; next: Step; fade?: boolean; year?: boolean; card?: string }>> = {
  p_intro: { title: 't.p_intro.title', body: 't.p_intro.body', hint: 'hint.move', btn: 'ui.start', next: 'p_talk_papa', year: true },
  v_arrive: { title: 't.v_arrive.title', body: 'card.kampungbaru.text', hint: 'hint.free', btn: 'ui.start', next: 'v_post', year: true, card: 'kampungbaru' },
  y_1960: { title: 't.y_1960.title', body: 'card.tamat.text', btn: 'ui.start', next: 'y_gate', year: true, card: 'tamat' },
}

export function TitleCard({ step }: { step: Step }) {
  const t = useT()
  const c = TITLES[step]
  if (!c) return null
  const go = () => {
    const g = useGame.getState()
    if (c.card && !g.cards.includes(c.card)) {
      g.unlockCard(c.card, true)
      g.addXp(20)
    }
    if (c.fade) g.fadeTo(() => g.setStep(c.next))
    else g.setStep(c.next)
  }
  return (
    <div className="backdrop soft">
      <div className="card title-card">
        {c.year && <div className="big-year">{stepDef(step).year}</div>}
        <h2>{t(c.title)}</h2>
        <p>{t(c.body)}</p>
        {c.hint && <p className="hint">💡 {t(c.hint)}</p>}
        <button className="btn" onClick={go}>
          {t(c.btn)}
        </button>
      </div>
    </div>
  )
}

/* ---------- history cards ---------- */

export function CardPopup({ id }: { id: string }) {
  const t = useT()
  return (
    <div className="backdrop top">
      <div className="card history-card pop">
        <div className="tag">✨ {t('ui.newcard')}</div>
        <h2>{t(`card.${id}.title`)}</h2>
        <p>{t(`card.${id}.text`)}</p>
        <button className="btn" onClick={() => useGame.getState().dismissCard()}>
          {t('ui.ok')}
        </button>
      </div>
    </div>
  )
}

/** A plain head-and-shoulders outline: the stand-in wherever there is no portrait to show. */
function Silhouette() {
  return (
    <svg viewBox="0 0 100 120" aria-hidden>
      <circle cx="50" cy="42" r="23" />
      <path d="M8 120c0-30 18-46 42-46s42 16 42 46z" />
    </svg>
  )
}

/** A figure's historical portrait with its credit, or the labelled stand-in while none has been supplied. */
export function FigurePortrait({ fig }: { fig: FigureDef }) {
  const t = useT()
  return (
    <div className="figure-portrait">
      {fig.portrait ? (
        <>
          <img src={import.meta.env.BASE_URL + fig.portrait} alt={t(`name.${fig.id}`)} />
          {fig.credit && <small>{fig.credit}</small>}
        </>
      ) : (
        <>
          <Silhouette />
          <small>{t('fig.noportrait')}</small>
        </>
      )}
    </div>
  )
}

/** One figure's profile; a locked outline until the player has met them. */
function FigureProfile({ fig, found }: { fig: FigureDef; found: boolean }) {
  const t = useT()
  if (!found) {
    return (
      <div className="figure locked">
        <div className="figure-portrait">
          <Silhouette />
          <span>🔒</span>
        </div>
        <div className="figure-text">
          <h3>???</h3>
          <p>{t('fig.locked')}</p>
          <dl>
            <dt>{t('fig.status')}</dt>
            <dd>{t('fig.status.locked')}</dd>
          </dl>
        </div>
      </div>
    )
  }
  return (
    <div className="figure">
      <FigurePortrait fig={fig} />
      <div className="figure-text">
        <h3>{t(`name.${fig.id}`)}</h3>
        <dl>
          <dt>{t('fig.role')}</dt>
          <dd>{t(`fig.${fig.id}.role`)}</dd>
          <dt>{t('fig.event')}</dt>
          <dd>{t(`fig.${fig.id}.event`)}</dd>
          <dt>{t('fig.year')}</dt>
          <dd>{fig.year}</dd>
          <dt>{t('fig.status')}</dt>
          <dd className="ok">✓ {t('fig.status.found')}</dd>
        </dl>
        <p>{t(`fig.${fig.id}.text`)}</p>
        <p className="figure-note">{t('fig.note')}</p>
      </div>
    </div>
  )
}

/** The player's collection: history cards on one tab, the historical figures they have met on the other. */
export function Journal() {
  const t = useT()
  const cards = useGame((s) => s.cards)
  const figures = useGame((s) => s.figures)
  const tab = useGame((s) => s.journalTab)
  const close = () => useGame.getState().setJournal(false)
  const show = (which: 'cards' | 'figures') => useGame.getState().setJournal(true, which)
  return (
    <div className="backdrop" onClick={close}>
      <div className="card journal" onClick={(e) => e.stopPropagation()}>
        <div className="tabs" role="tablist">
          <button role="tab" aria-selected={tab === 'cards'} className={'tab' + (tab === 'cards' ? ' on' : '')} onClick={() => show('cards')}>
            📖 {t('ui.journal')} · {cards.length}/{ALL_CARDS.length}
          </button>
          <button role="tab" aria-selected={tab === 'figures'} className={'tab' + (tab === 'figures' ? ' on' : '')} onClick={() => show('figures')}>
            👤 {t('ui.figures')} · {figures.length}/{ALL_FIGURES.length}
          </button>
        </div>
        {tab === 'cards' ? (
          <div className="journal-list">
            {ALL_CARDS.map((id) =>
              cards.includes(id) ? (
                <div className="history-card mini" key={id}>
                  <h3>{t(`card.${id}.title`)}</h3>
                  <p>{t(`card.${id}.text`)}</p>
                </div>
              ) : (
                <div className="history-card mini locked" key={id}>
                  <h3>???</h3>
                  <p>🔒 {t('ui.journal.locked')}</p>
                </div>
              ),
            )}
          </div>
        ) : (
          <div className="journal-list">
            {FIGURES.map((fig) => (
              <FigureProfile key={fig.id} fig={fig} found={figures.includes(fig.id)} />
            ))}
          </div>
        )}
        <button className="btn" onClick={close}>
          {t('ui.close')}
        </button>
      </div>
    </div>
  )
}

/* ---------- Mr Wong's tailor shop ---------- */

export function Shop() {
  const t = useT()
  const xp = useGame((s) => s.xp)
  const owned = useGame((s) => s.owned)
  const outfit = useGame((s) => s.outfit)
  const who = useGame((s) => s.character)
  const close = () => useGame.getState().setShop(false)
  return (
    <div className="backdrop" onClick={close}>
      <div className="card shop" onClick={(e) => e.stopPropagation()}>
        <h2>🧵 {t('shop.title')}</h2>
        <p className="hint">{t('shop.sub', { n: xp, price: OUTFIT_PRICE })}</p>
        <div className="outfits">
          {OUTFITS.map((o) => {
            const have = owned.includes(o)
            const look = CAST[who].player[o]
            return (
              <div className={'outfit' + (outfit === o ? ' on' : '')} key={o}>
                <div className="swatch" aria-hidden>
                  <i style={{ background: look.shirt }} />
                  <i style={{ background: look.pants }} />
                </div>
                <div className="outfit-text">
                  <strong>{t(`outfit.${o}`)}</strong>
                  <span>{t(`outfit.${o}.d`)}</span>
                </div>
                {outfit === o ? (
                  <button className="btn ghost small" disabled>
                    ✓ {t('shop.wearing')}
                  </button>
                ) : have ? (
                  <button className="btn small" onClick={() => useGame.getState().wear(o)}>
                    {t('shop.wear')}
                  </button>
                ) : xp >= OUTFIT_PRICE ? (
                  <button className="btn small" onClick={() => useGame.getState().buyOutfit(o)}>
                    {t('shop.buy', { price: OUTFIT_PRICE })}
                  </button>
                ) : (
                  <button className="btn ghost small" disabled>
                    {t('shop.poor')}
                  </button>
                )}
              </div>
            )
          })}
        </div>
        <button className="btn ghost" onClick={close}>
          {t('ui.close')}
        </button>
      </div>
    </div>
  )
}

/* ---------- the end ---------- */

export function EndScreen() {
  const t = useT()
  const xp = useGame((s) => s.xp)
  const cards = useGame((s) => s.cards)
  const quizRight = useGame((s) => s.quizRight)
  return (
    <div className="backdrop dark">
      <div className="card ending">
        <div className="scene-emoji">🏅</div>
        <h2>{t('end.title')}</h2>
        <p>{t('end.body')}</p>
        <p className="hint">{t('end.more')}</p>
        <div className="tally">
          <span>⭐ {t('end.xp', { n: xp })}</span>
          <span>📖 {t('end.cards', { n: cards.length, total: ALL_CARDS.length })}</span>
          <span>❓ {t('end.quiz', { n: quizRight, total: QUIZ_LENGTH })}</span>
        </div>
        <button className="btn" onClick={() => useGame.getState().fadeTo(useGame.getState().exitToHub)}>
          {t('end.back')}
        </button>
      </div>
    </div>
  )
}
