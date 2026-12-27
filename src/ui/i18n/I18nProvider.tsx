import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Language } from '../../core/models'
import { getInitialLanguage, saveLanguage, translate } from '../../i18n'
import { I18nContext, htmlLang, type I18nValue } from './I18nContext'

export function I18nProvider({ children, initialLanguage }: { children: ReactNode; initialLanguage?: Language }) {
  const [language, setLang] = useState<Language>(() => initialLanguage ?? getInitialLanguage())

  const setLanguage = useCallback((lang: Language) => {
    saveLanguage(lang)
    setLang(lang)
  }, [])

  useEffect(() => {
    document.documentElement.lang = htmlLang(language)
    document.title = translate(language, 'app.title')
  }, [language])

  const value = useMemo<I18nValue>(() => {
    const nf = new Intl.NumberFormat(language)
    return {
      language,
      setLanguage,
      t: (key, params) => translate(language, key, params),
      formatNumber: (n) => nf.format(n),
    }
  }, [language, setLanguage])

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}
