import { useCallback } from 'react'
import ms from './ms.json'
import en from './en.json'
import zh from './zh.json'
import { useGame, type Character, type Lang } from '../state/store'

const dict: Record<Lang, Record<string, string>> = { ms, en, zh }

export type Vars = Record<string, string | number>

/** Family members are written as {papa}, {mama}… in the text and named per character. */
const FAMILY = /\{(papa|mama|mei|ali|nenek)\}/g

/**
 * Looks up a key. A character can have their own version of any text under "key@character";
 * otherwise everyone shares the plain key. A variable value starting with "@" is itself a key.
 */
export function translate(lang: Lang, key: string, vars?: Vars, who: Character = 'seng'): string {
  let s = dict[lang][`${key}@${who}`] ?? dict[lang][key] ?? dict.en[key] ?? key
  s = s.replace(FAMILY, (_, member: string) => translate(lang, `name.${member}`, undefined, who))
  if (vars) {
    for (const k in vars) {
      const raw = vars[k]
      const v = typeof raw === 'string' && raw.startsWith('@') ? translate(lang, raw.slice(1), undefined, who) : String(raw)
      s = s.replace(`{${k}}`, v)
    }
  }
  return s
}

export function useT() {
  const lang = useGame((s) => s.lang)
  const who = useGame((s) => s.character)
  return useCallback((key: string, vars?: Vars) => translate(lang, key, vars, who), [lang, who])
}
