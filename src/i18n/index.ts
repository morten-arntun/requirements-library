import { config } from '../config.generated'
import type { Language } from '../core/models'
import { storageKey } from '../core/environment'
import { en, type LanguagePack, type MessageKey } from './en'
import { nbNO } from './nb-NO'

export type { MessageKey }

/** Adding a language: create a pack file, add it here and to config.schema.json. */
export const packs: Record<Language, LanguagePack> = { en, 'nb-NO': nbNO }

const STORAGE_KEY = storageKey('language')

export function availableLanguages(): Language[] {
  return config.availableLanguages
}

/** Language choice is stored locally in the browser, never in library data. */
export function getInitialLanguage(storage: Pick<Storage, 'getItem'> | undefined = globalThis.localStorage): Language {
  const stored = storage?.getItem(STORAGE_KEY) as Language | null
  return stored && config.availableLanguages.includes(stored) ? stored : config.defaultLanguage
}

export function saveLanguage(lang: Language, storage: Pick<Storage, 'setItem'> | undefined = globalThis.localStorage) {
  storage?.setItem(STORAGE_KEY, lang)
}

/** Look up a message. Falls back to English, then to the key itself. Replaces {name} params. */
export function translate(lang: Language, key: MessageKey | string, params: Record<string, unknown> = {}): string {
  const pack = packs[lang] as Record<string, string>
  const template = pack[key] ?? (en as Record<string, string>)[key] ?? key
  return template.replace(/\{(\w+)\}/g, (_, name) => (name in params ? String(params[name]) : `{${name}}`))
}
