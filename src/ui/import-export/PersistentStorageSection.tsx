import { useEffect, useState } from 'react'
import { isStoragePersisted, requestPersistentStorage, type PersistResult } from '../../storage/indexeddb'
import { Button } from '../components'
import { useI18n } from '../i18n/I18nContext'

/** "Ask the browser to keep data" (navigator.storage.persist). Lowers eviction risk only; not a backup. */
export function PersistentStorageSection() {
  const { t } = useI18n()
  const [persisted, setPersisted] = useState<boolean | undefined>(undefined)
  const [result, setResult] = useState<PersistResult>()
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let active = true
    void isStoragePersisted().then((v) => {
      if (active) setPersisted(v)
    })
    return () => {
      active = false
    }
  }, [])

  const ask = async () => {
    setBusy(true)
    try {
      const r = await requestPersistentStorage()
      setResult(r)
      if (r === 'granted') setPersisted(true)
    } finally {
      setBusy(false)
    }
  }

  const current = persisted === undefined ? t('io.persist.stateUnknown') : persisted ? t('io.persist.stateOn') : t('io.persist.stateOff')

  return (
    <section aria-labelledby="io-persist-title" className="flex flex-col gap-2">
      <h3 id="io-persist-title" className="text-sm font-semibold text-neutral-900">
        {t('io.persist.title')}
      </h3>
      <p className="text-sm text-neutral-700">{t('io.persist.help')}</p>
      <p className="text-sm text-neutral-900">
        {t('io.persist.state')}: <span className="font-medium">{current}</span>
      </p>
      <div>
        <Button onClick={ask} disabled={busy}>
          {t('io.persist.button')}
        </Button>
      </div>
      {result && (
        <p role="status" className={result === 'granted' ? 'text-sm text-green-800' : 'text-sm text-neutral-800'}>
          {t(`io.persist.result.${result}`)}
        </p>
      )}
    </section>
  )
}
