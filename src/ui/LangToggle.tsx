import { useGame, type Lang } from '../state/store'

const LANGS: { id: Lang; label: string }[] = [
  { id: 'ms', label: 'BM' },
  { id: 'en', label: 'EN' },
]

export default function LangToggle() {
  const lang = useGame((s) => s.lang)
  const setLang = useGame((s) => s.setLang)
  return (
    <div className="lang" role="group" aria-label="Bahasa / Language">
      {LANGS.map((l) => (
        <button key={l.id} className={lang === l.id ? 'on' : ''} aria-pressed={lang === l.id} onClick={() => setLang(l.id)}>
          {l.label}
        </button>
      ))}
    </div>
  )
}
