import { createContext, useContext } from 'react'
import type { Language } from '../../core/models'
import type { MessageKey } from '../../i18n'

export type TranslateFn = (key: MessageKey, params?: Record<string, unknown>) => string

export interface I18nValue {
  language: Language
  setLanguage: (lang: Language) => void
  t: TranslateFn
  /** Locale-aware number formatting. Dates always use YYYY-MM-DD (see core/time formatDate). */
  formatNumber: (n: number) => string
}

export const I18nContext = createContext<I18nValue | null>(null)

export function useI18n(): I18nValue {
  const value = useContext(I18nContext)
  if (!value) throw new Error('useI18n must be used inside <I18nProvider>')
  return value
}

/** BCP 47 tag for <html lang>, e.g. nb-NO -> nb. */
export function htmlLang(lang: Language): string {
  return lang.split('-')[0]
}
