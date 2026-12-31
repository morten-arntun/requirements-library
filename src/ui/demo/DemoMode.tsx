import { useEffect, useRef, useState } from 'react'
import { ENVIRONMENT, endDemoMode, type Environment } from '../../core/environment'
import { Button, ConfirmDialog } from '../components'
import { useI18n } from '../i18n/I18nContext'
import { useAuthor } from '../settings/author'
import { useLibrary } from '../storage/LibraryContext'
import { useRepository } from '../storage/RepositoryContext'

/** Clears the demo database and leaves «Demomodus». */
function useDemoActions() {
  const { repository } = useRepository()
  return {
    exit: async () => {
      await repository.clear()
      endDemoMode()
    },
  }
}

/**
 * «Demomodus» banner on every screen, and loading of the demo library the first time.
 * Only in demo mode (a production build with the demo flag set); see docs/ui.md "Demo mode".
 */
export function DemoBanner({ environment = ENVIRONMENT }: { environment?: Environment }) {
  return environment.kind === 'demo' ? <ActiveDemoBanner /> : null
}

function ActiveDemoBanner() {
  const { t } = useI18n()
  const { data, loading, replaceAll } = useLibrary()
  const [author, setAuthor] = useAuthor()
  const { exit } = useDemoActions()
  const [confirm, setConfirm] = useState(false)
  const started = useRef(false)
  useEffect(() => {
    if (loading || data || started.current) return
    started.current = true
    void (async () => {
      const { buildDemoLibrary, DEMO_AUTHOR } = await import('../../demo/demoLibrary')
      await replaceAll(buildDemoLibrary())
      if (!author) setAuthor(DEMO_AUTHOR)
    })()
  }, [loading, data, replaceAll, author, setAuthor])
  return (
    <div
      role="note"
      data-testid="demo-banner"
      className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 border-b-2 border-amber-600 bg-amber-100 px-4 py-1.5 text-sm text-amber-950"
    >
      <span className="font-semibold">{t('demo.mode.banner')}</span>
      <span>{t('demo.mode.bannerHint')}</span>
      <Button size="sm" onClick={() => setConfirm(true)}>
        {t('demo.mode.exit')}
      </Button>
      <ConfirmDialog open={confirm} title={t('demo.mode.exitTitle')} confirmLabel={t('demo.mode.exit')} onCancel={() => setConfirm(false)} onConfirm={() => void exit()}>
        {t('demo.mode.exitBody')}
      </ConfirmDialog>
    </div>
  )
}
