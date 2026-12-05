import { useEffect, useMemo, useRef } from 'react'
import { ALL_CARDS, ALL_FIGURES, isBlocked, stepDef, useGame } from '../state/store'
import { useT } from '../i18n'
import { ESTATE, FAMILY_HOUSE, HOUSE, HOUSE_SIZE, HOUSES, PLACES, ROAD_Z, VILLAGE } from '../game/layout'
import { rt, ui } from '../game/runtime'
import { buildInteractables, onTick, onTimeUp } from '../game/story'
import { AiButton } from './AiHelper'
import { CinematicOverlay, FoundNotice } from './Cinematic'
import LangToggle from './LangToggle'
import { CardPopup, DialogueBox, EndScreen, Journal, Shop, TitleCard } from './Overlays'

/** A round map centred on the player, north at the top. Gold is the story, blue the optional mission. */
function Minimap() {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const SIZE = 150
    const SPAN = 84 // metres across
    const draw = () => {
      const canvas = ref.current
      const ctx = canvas?.getContext('2d')
      if (!canvas || !ctx) return
      const s = useGame.getState()
      const zone = stepDef(s.step).zone
      const k = SIZE / SPAN
      const mx = (x: number) => (x - rt.pos.x) * k + SIZE / 2
      const mz = (z: number) => (z - rt.pos.z) * k + SIZE / 2
      const rect = (x: number, z: number, w: number, d: number) => ctx.fillRect(mx(x - w / 2), mz(z - d / 2), w * k, d * k)

      ctx.save()
      ctx.clearRect(0, 0, SIZE, SIZE)
      ctx.beginPath()
      ctx.arc(SIZE / 2, SIZE / 2, SIZE / 2 - 1, 0, Math.PI * 2)
      ctx.clip()
      ctx.fillStyle = '#4c5d38'
      ctx.fillRect(0, 0, SIZE, SIZE)

      const earth = '#b08f68'
      if (zone === 'village') {
        const v = VILLAGE
        ctx.fillStyle = '#8f7a58'
        ctx.fillRect(mx(v.minX), mz(v.minZ), (v.maxX - v.minX) * k, (v.maxZ - v.minZ) * k)
        ctx.fillStyle = earth
        ctx.fillRect(mx(20), mz(v.roadZ - 1.8), (v.maxX - 22) * k, 3.6 * k)
        ctx.fillRect(mx(v.laneX - 1.3), mz(v.minZ + 3), 2.6 * k, (v.maxZ - v.minZ - 6) * k)
        for (const h of HOUSES) {
          ctx.fillStyle = h === FAMILY_HOUSE ? '#ffd23f' : '#5a4634'
          rect(h.x, h.z, HOUSE_SIZE.w, HOUSE_SIZE.d)
        }
        ctx.fillStyle = '#d9d2c0'
        for (const p of [PLACES.post, PLACES.stall, PLACES.shop, PLACES.school]) rect(p.x, p.z, p.w, p.d)
        ctx.fillStyle = '#3c3a36'
        for (const [x, z] of PLACES.towers) rect(x, z, 2.6, 2.6)
        // the fence, with its gap at the gate
        ctx.strokeStyle = '#1e1c1a'
        ctx.lineWidth = 2
        ctx.setLineDash([4, 2])
        ctx.beginPath()
        ctx.moveTo(mx(v.minX), mz(v.gateZ - v.gateHalf))
        ctx.lineTo(mx(v.minX), mz(v.minZ))
        ctx.lineTo(mx(v.maxX), mz(v.minZ))
        ctx.lineTo(mx(v.maxX), mz(v.maxZ))
        ctx.lineTo(mx(v.minX), mz(v.maxZ))
        ctx.lineTo(mx(v.minX), mz(v.gateZ + v.gateHalf))
        ctx.stroke()
        ctx.setLineDash([])
      } else {
        ctx.fillStyle = '#35492b'
        ctx.fillRect(mx(-80), mz(-80), 64.5 * k, 160 * k)
        ctx.fillRect(mx(-80), mz(-80), 160 * k, 64 * k)
        ctx.fillStyle = earth
        ctx.fillRect(mx(-40), mz(ROAD_Z - 1.6), 80 * k, 3.2 * k)
        ctx.fillRect(mx(-0.3), mz(2), 1.8 * k, (ROAD_Z - 2) * k)
        ctx.beginPath()
        ctx.arc(mx(HOUSE.x), mz(HOUSE.z + 2), 6 * k, 0, Math.PI * 2)
        ctx.fill()
        ctx.fillStyle = '#ffd23f'
        rect(HOUSE.x, HOUSE.z, HOUSE.w, HOUSE.d)
        ctx.fillStyle = '#7fae5f'
        for (const t of ESTATE) {
          ctx.beginPath()
          ctx.arc(mx(t.x), mz(t.z), 1.6, 0, Math.PI * 2)
          ctx.fill()
        }
      }

      // goals: pinned to the rim when they are off the map
      const dot = (x: number, z: number, colour: string, r: number) => {
        let dx = mx(x) - SIZE / 2
        let dz = mz(z) - SIZE / 2
        const d = Math.hypot(dx, dz)
        const max = SIZE / 2 - 7
        if (d > max) {
          dx *= max / d
          dz *= max / d
        }
        ctx.beginPath()
        ctx.arc(SIZE / 2 + dx, SIZE / 2 + dz, r, 0, Math.PI * 2)
        ctx.fillStyle = colour
        ctx.fill()
        ctx.lineWidth = 1.5
        ctx.strokeStyle = '#fff'
        ctx.stroke()
      }
      for (const it of buildInteractables(s)) {
        if (it.kind === 'talk') dot(it.x, it.z, '#e8e2d2', 2.2)
      }
      for (const it of buildInteractables(s)) {
        if (it.kind === 'side') dot(it.x, it.z, '#3fa0ff', it.small ? 3 : 4.5)
        if (it.kind === 'main') dot(it.x, it.z, '#ffc21a', it.small ? 3 : 5)
      }

      // the player: an arrow pointing the way they face
      ctx.translate(SIZE / 2, SIZE / 2)
      ctx.rotate(Math.PI - rt.facing)
      ctx.beginPath()
      ctx.moveTo(0, -7)
      ctx.lineTo(5, 6)
      ctx.lineTo(0, 3)
      ctx.lineTo(-5, 6)
      ctx.closePath()
      ctx.fillStyle = '#fff'
      ctx.fill()
      ctx.lineWidth = 1.5
      ctx.strokeStyle = '#222'
      ctx.stroke()
      ctx.restore()
    }
    draw()
    const id = setInterval(draw, 90)
    return () => clearInterval(id)
  }, [])
  return <canvas ref={ref} className="minimap" width={150} height={150} aria-hidden />
}

export default function Hud() {
  const t = useT()
  const step = useGame((s) => s.step)
  const nearby = useGame((s) => s.nearby)
  const dialogue = useGame((s) => s.dialogue)
  const cards = useGame((s) => s.cards)
  const figures = useGame((s) => s.figures)
  const cardQueue = useGame((s) => s.cardQueue)
  const journalOpen = useGame((s) => s.journalOpen)
  const shopOpen = useGame((s) => s.shopOpen)
  const latex = useGame((s) => s.latex)
  const timeLeft = useGame((s) => s.timeLeft)
  const toast = useGame((s) => s.toast)
  const banner = useGame((s) => s.banner)
  const cine = useGame((s) => s.cine)
  const xp = useGame((s) => s.xp)
  const side = useGame((s) => s.side)
  const bundles = useGame((s) => s.bundles)

  const def = stepDef(step)
  const overlay = !!def.overlay

  // A step's countdown pauses while a dialogue, card or menu is open.
  useEffect(() => {
    if (!def.timer) return
    const id = setInterval(() => {
      const s = useGame.getState()
      if (s.step !== step || isBlocked(s) || s.timeLeft <= 0) return
      const left = s.timeLeft - 1
      useGame.setState({ timeLeft: left })
      onTick(step, left)
      if (left <= 0) onTimeUp(step)
    }, 1000)
    return () => clearInterval(id)
  }, [step, def.timer])

  const near = useMemo(
    () => (nearby ? buildInteractables(useGame.getState()).find((i) => i.id === nearby && !i.auto) : undefined),
    [nearby, step, latex, side, bundles],
  )
  const showSide = def.free && def.year === '1950' && side !== 'done'

  return (
    <div className="ui">
      {/* a cut-scene clears the whole HUD away */}
      {!cine && (
        <>
          <div className="topleft">
            <button className="btn ghost small" onClick={() => useGame.getState().fadeTo(useGame.getState().exitToHub)} aria-label={t('ui.islands')}>
              🏝️ <span className="wide-only">{t('ui.islands')}</span>
            </button>
            <span className="year">{def.year}</span>
          </div>
          <div className="topright">
            <AiButton />
            <span className="xp" aria-label="XP">
              ⭐ {xp} XP
            </span>
            <button className="btn ghost small" onClick={() => useGame.getState().setJournal(true, 'cards')} aria-label={t('ui.journal')}>
              📖 {cards.length}/{ALL_CARDS.length}
            </button>
            <button className="btn ghost small" onClick={() => useGame.getState().setJournal(true, 'figures')} aria-label={t('ui.figures')} title={t('ui.figures')}>
              👤 <span className="wide-only">{t('ui.figures')} </span>
              {figures.length}/{ALL_FIGURES.length}
            </button>
            <LangToggle />
          </div>
        </>
      )}

      {!overlay && !cine && (
        <div className="tracker">
          {def.objective && (
            <div className={'trk main' + (def.timer ? ' urgent' : '')}>
              <b>{t('ui.story')}</b>
              <span>{t(def.objective, { n: latex.length })}</span>
              {!!def.timer && <span className={'timer' + (timeLeft <= 10 ? ' low' : '')}>⏱ {timeLeft}s</span>}
            </div>
          )}
          {showSide && (
            <div className="trk side">
              <b>
                {t('ui.optional')} · {t('side.title')}
              </b>
              <span>{t(`side.${side}`, { n: bundles.length })}</span>
            </div>
          )}
        </div>
      )}

      {!overlay && !cine && <Minimap />}

      <div
        className="waypoint"
        style={{ display: 'none' }}
        ref={(el) => {
          ui.waypoint = el
        }}
      >
        <i />
        <span />
      </div>

      {toast && !cine && (
        <div className="toast" key={toast.n}>
          {t(toast.key, toast.vars)}
        </div>
      )}

      {!overlay && !dialogue && !cine && (
        <div className="bottom">
          {near && (
            <button className="btn interact" onClick={near.run}>
              {t(near.label, near.vars)} <kbd>E</kbd>
            </button>
          )}
        </div>
      )}

      {banner && !cine && (
        <div className="banner" key={banner.n}>
          {t(banner.key)}
        </div>
      )}

      <CinematicOverlay />
      {!cine && !overlay && <FoundNotice />}

      {dialogue && <DialogueBox />}
      {def.overlay === 'title' && <TitleCard step={step} key={step} />}
      {def.overlay === 'end' && <EndScreen />}
      {shopOpen && <Shop />}
      {journalOpen && <Journal />}
      {cardQueue.length > 0 && <CardPopup id={cardQueue[0]} key={cardQueue[0]} />}
    </div>
  )
}

