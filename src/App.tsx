import { useState } from 'react'
import { availableLanguages, getInitialLanguage, saveLanguage, translate } from './i18n'
import type { Language } from './core/models'

/** Placeholder shell. Replaced by the UI shell in step 2. */
export default function App() {
  const [lang, setLang] = useState<Language>(getInitialLanguage())
  const t = (k: string) => translate(lang, k)
  return (
    <main className="mx-auto max-w-3xl p-6">
      <h1 className="text-2xl font-semibold">{t('app.title')}</h1>
      <label className="mt-4 block text-sm">
        {t('app.languageLabel')}{' '}
        <select
          value={lang}
          onChange={(e) => {
            const l = e.target.value as Language
            setLang(l)
            saveLanguage(l)
            document.documentElement.lang = l === 'nb-NO' ? 'nb' : 'en'
          }}
        >
          {availableLanguages().map((l) => (
            <option key={l} value={l}>
              {t('language.' + l)}
            </option>
          ))}
        </select>
      </label>
    </main>
  )
}
