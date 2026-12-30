import { useEffect, useRef, useState } from 'react'
import { ENVIRONMENT, endDemoMode, startDemoMode, type Environment } from '../../core/environment'
import { Button, ConfirmDialog, Panel } from '../components'
import { useI18n } from '../i18n/I18nContext'
import { useAuthor } from '../settings/author'
import { useLibrary } from '../storage/LibraryContext'
import { useRepository } from '../storage/RepositoryContext'

/** Clears the demo database and leaves «Demomodus» (or reloads with fresh demo data). */
function useDemoActions() {
  const { repository } = useRepository()
  return {
    exit: async () => {
      await repository.clear()
      endDemoMode()
    },
    reset: async () => {
      await repository.clear()
      location.reload()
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

/**
 * Settings › Bibliotek: start, reset or leave «Demomodus». Production builds only (previews have
 * their own demo tools). Starting is disabled while a library is connected, so demo data and a
 * real library are never confused.
 */
export function DemoModePanel({ environment = ENVIRONMENT }: { environment?: Environment }) {
  const { t } = useI18n()
  const { data } = useLibrary()
  const { exit, reset } = useDemoActions()
  const [confirm, setConfirm] = useState<'exit' | 'reset' | null>(null)
  if (environment.kind !== 'production' && environment.kind !== 'demo') return null
  const connected = environment.kind === 'production' && Boolean(data?.library)
  return (
    <Panel title={t('demo.mode.title')}>
      <div className="flex flex-col gap-3 text-sm" data-testid="demo-mode-panel">
        {environment.kind === 'production' ? (
          <>
            <p>{t('demo.mode.intro')}</p>
            <div>
              <Button onClick={startDemoMode} disabled={connected} aria-describedby={connected ? 'demo-mode-unavailable' : undefined}>
                {t('demo.mode.start')}
              </Button>
            </div>
            {connected && (
              <p id="demo-mode-unavailable" className="text-neutral-700">
                {t('demo.mode.unavailable')}
              </p>
            )}
          </>
        ) : (
          <>
            <p>{t('demo.mode.active')}</p>
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => setConfirm('reset')}>{t('demo.mode.reset')}</Button>
              <Button variant="primary" onClick={() => setConfirm('exit')}>
                {t('demo.mode.exit')}
              </Button>
            </div>
          </>
        )}
      </div>
      <ConfirmDialog
        open={confirm === 'reset'}
        title={t('demo.mode.resetTitle')}
        confirmLabel={t('demo.mode.reset')}
        onCancel={() => setConfirm(null)}
        onConfirm={() => void reset()}
      >
        {t('demo.mode.resetBody')}
      </ConfirmDialog>
      <ConfirmDialog open={confirm === 'exit'} title={t('demo.mode.exitTitle')} confirmLabel={t('demo.mode.exit')} onCancel={() => setConfirm(null)} onConfirm={() => void exit()}>
        {t('demo.mode.exitBody')}
      </ConfirmDialog>
    </Panel>
  )
}
