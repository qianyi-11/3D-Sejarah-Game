import { useEffect, useState } from 'react'
import { cinematicHud, skipCinematic } from '../game/cinematics'
import { FIGURES } from '../game/figures'
import { FigurePortrait } from './Overlays'
import { useGame } from '../state/store'
import { useT } from '../i18n'

/** Black bars, subtitles, the name caption and the skip button for whichever cut-scene is playing. */
export function CinematicOverlay() {
  const t = useT()
  const cine = useGame((s) => s.cine)
  const [, tick] = useState(0)
  // the scene runs on its own clock; look at it a few times a second
  useEffect(() => {
    if (!cine) return
    const id = setInterval(() => tick((n) => n + 1), 80)
    return () => clearInterval(id)
  }, [cine])

  const hud = cine ? cinematicHud() : null
  const bars = !!hud?.bars
  return (
    <div className={'cine' + (bars ? ' on' : '')} aria-live="polite">
      <div className="cine-bar top">{hud?.dramatised && <span className="cine-tag">{t('cine.drama')}</span>}</div>
      <div className="cine-bar bottom" />
      {hud?.title && (
        <div className="lower-third" key={hud.title.name}>
          <strong>{t(hud.title.name)}</strong>
          <span>{t(hud.title.role)}</span>
        </div>
      )}
      {hud?.cue && (
        <p className="subtitle" key={hud.cue.text}>
          {hud.cue.who && <b>{t(hud.cue.who)}: </b>}
          {t(hud.cue.text)}
        </p>
      )}
      {bars && (
        <button className="cine-skip" onClick={skipCinematic}>
          {t('cine.skip')} ▸▸ <kbd>Space</kbd>
        </button>
      )}
    </div>
  )
}

/**
 * The notice that a historical figure has been met: their portrait, name and role, shown straight
 * away with nothing to click. It goes by itself after a few seconds; the profile stays in the archive.
 */
export function FoundNotice() {
  const t = useT()
  const found = useGame((s) => s.found)
  const fig = found && FIGURES.find((f) => f.id === found.id)
  if (!found || !fig) return null
  return (
    <div className="found" key={found.n} role="status">
      <FigurePortrait fig={fig} />
      <div className="found-text">
        <span className="found-label">★ {t('fig.found')}</span>
        <strong>{t(`name.${fig.id}`)}</strong>
        <span className="found-role">
          {t(`fig.${fig.id}.role`)} · {fig.year}
        </span>
      </div>
      <button className="found-close" onClick={() => useGame.getState().dismissFound()} aria-label={t('ui.close')}>
        ✕
      </button>
    </div>
  )
}
