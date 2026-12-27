import { useState } from 'react'
import { Button, Dialog } from '../components'
import { useI18n } from '../i18n/I18nContext'
import { routeHref } from '../routing'

/** Wraps actions that need an author: without one, a dialog points to Settings. */
export function useAuthorGate(hasAuthor: boolean) {
  const { t } = useI18n()
  const [open, setOpen] = useState(false)
  const gate = (fn: () => void) => () => (hasAuthor ? fn() : setOpen(true))
  const dialog = (
    <Dialog
      open={open}
      onClose={() => setOpen(false)}
      title={t('req.author.requiredTitle')}
      footer={
        <>
          <Button onClick={() => setOpen(false)}>{t('action.cancel')}</Button>
          <a
            href={routeHref({ view: 'settings' })}
            onClick={() => setOpen(false)}
            className="inline-flex h-9 items-center rounded border border-accent-700 bg-accent-700 px-3.5 text-sm font-medium text-white hover:bg-accent-800"
          >
            {t('req.author.goToSettings')}
          </a>
        </>
      }
    >
      <p>{t('req.author.missing')}</p>
    </Dialog>
  )
  return { gate, dialog }
}
