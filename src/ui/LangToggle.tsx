import { LANGS, useGame, type Lang } from '../state/store'

const LABELS: Record<Lang, string> = { ms: 'BM', en: 'EN', zh: '中文' }

/** One button per language on wide screens; on phones, a single button that steps through them. */
export default function LangToggle() {
  const lang = useGame((s) => s.lang)
  const setLang = useGame((s) => s.setLang)
  const next = LANGS[(LANGS.indexOf(lang) + 1) % LANGS.length]
  return (
    <>
      <div className="lang" role="group" aria-label="Bahasa / Language / 语言">
        {LANGS.map((l) => (
          <button key={l} className={lang === l ? 'on' : ''} aria-pressed={lang === l} onClick={() => setLang(l)}>
            {LABELS[l]}
          </button>
        ))}
      </div>
      <button className="lang-cycle" aria-label={`Bahasa / Language / 语言: ${LABELS[lang]}`} onClick={() => setLang(next)}>
        🌐 {LABELS[lang]}
      </button>
    </>
  )
}
