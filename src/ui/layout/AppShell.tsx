import { useEffect, useRef, type ReactNode } from 'react'
import type { Language } from '../../core/models'
import { ENVIRONMENT, type Environment } from '../../core/environment'
import { DemoBanner } from '../demo/DemoMode'
import { LinkedFileBanner } from '../storage/LinkedFilePanel'
import { PreviewInfoButton, usePreviewInfo } from './PreviewInfo'
import { availableLanguages, type MessageKey } from '../../i18n'
import type { StorageStatus } from '../../storage/repository'
import { cx, PAGE_TITLE_ID, Select } from '../components'
import { useI18n } from '../i18n/I18nContext'
import { NAV_VIEWS, routeHref, type Route, type ViewName } from '../routing'
import { StorageStatusBar, UnexportedChangesWarning } from './StorageStatusBar'

const NAV_LABEL: Record<ViewName, MessageKey> = {
  library: 'nav.library',
  review: 'review.nav',
  requirement: 'nav.requirement',
  packages: 'nav.packages',
  projects: 'project.nav',
  'import-export': 'nav.importExport',
  settings: 'nav.settings',
}

const MAIN_ID = 'main-content'

/** Requirements are opened from the library; the route stays but is not a nav entry. */
const HIDDEN_FROM_NAV = new Set<ViewName>(['requirement'])

export function AppShell({ route, status, libraryName, children }: { route: Route; status: StorageStatus | undefined; libraryName?: string; children: ReactNode }) {
  const { t, language, setLanguage } = useI18n()

  // Move focus to the view heading after in-app navigation (not on first load).
  const firstRender = useRef(true)
  const routeKey = JSON.stringify(route)
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false
      return
    }
    document.getElementById(PAGE_TITLE_ID)?.focus()
  }, [routeKey])

  return (
    <div className="flex min-h-dvh flex-col bg-neutral-100 text-neutral-900">
      <a
        href={`#${MAIN_ID}`}
        onClick={(e) => {
          e.preventDefault()
          document.getElementById(MAIN_ID)?.focus()
        }}
        className="sr-only z-50 rounded border border-accent-700 bg-white px-3 py-2 shadow-md text-sm font-medium text-accent-800 focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        {t('action.skipToContent')}
      </a>

      <PreviewBanner />
      <DemoBanner />
      <LinkedFileBanner />
      <header className="border-b border-neutral-300 bg-white print:hidden">
        <div className="mx-auto flex max-w-[120rem] flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2.5 sm:gap-x-6">
          <a href={routeHref({ view: 'library' })} className="flex items-center gap-2 rounded text-neutral-900">
            <span aria-hidden="true" className="inline-block size-3 rounded-sm bg-accent-700" />
            <span className="flex flex-col leading-tight">
              <span className="text-base font-semibold">{t('app.title')}</span>
              {libraryName && (
                <span className="text-xs text-neutral-700" data-testid="header-library-name">
                  {libraryName}
                </span>
              )}
            </span>
          </a>
          <div className="order-3 w-full min-w-0 lg:order-none lg:w-auto lg:flex-1">
            <StorageStatusBar status={status} />
          </div>
          <Select
            className="ml-auto"
            inline
            labelClassName="max-sm:sr-only"
            label={t('label.language')}
            value={language}
            onChange={(e) => setLanguage(e.target.value as Language)}
            options={availableLanguages().map((l) => ({ value: l, label: t(`language.${l}`) }))}
          />
        </div>
      </header>

      {status?.changedSinceExport && (
        <div className="print:hidden">
          <UnexportedChangesWarning exportHref={routeHref({ view: 'import-export' })} />
        </div>
      )}

      <div className="mx-auto flex w-full max-w-[120rem] flex-1 flex-col md:flex-row">
        <nav aria-label={t('nav.main')} className="print:hidden border-b border-neutral-300 bg-white md:w-52 md:shrink-0 md:border-r md:border-b-0 md:bg-transparent">
          <ul className="flex flex-wrap gap-1 px-2 py-1.5 md:flex-col md:flex-nowrap md:px-2 md:py-3">
            {NAV_VIEWS.filter((view) => !HIDDEN_FROM_NAV.has(view)).map((view) => {
              const active = route.view === view || (view === 'library' && route.view === 'requirement')
              return (
                <li key={view} className="shrink-0">
                  <a
                    href={routeHref({ view } as Exclude<Route, { view: 'not-found' }>)}
                    aria-current={active ? 'page' : undefined}
                    className={cx(
                      'block rounded px-3 py-1.5 text-sm whitespace-nowrap',
                      active ? 'bg-accent-50 font-semibold text-accent-800 md:shadow-[inset_3px_0_0_var(--color-accent-700)]' : 'text-neutral-800 hover:bg-neutral-200',
                    )}
                  >
                    {t(NAV_LABEL[view])}
                  </a>
                </li>
              )
            })}
          </ul>
        </nav>

        <main id={MAIN_ID} tabIndex={-1} className="min-w-0 flex-1 p-4 md:p-6 print:p-0">
          {children}
        </main>
      </div>
    </div>
  )
}

/** Shown on every screen of a PR preview build, never in production (docs/ui.md "Preview banner"). */
export function PreviewBanner({ environment = ENVIRONMENT }: { environment?: Environment }) {
  const { t } = useI18n()
  const info = usePreviewInfo(environment.kind === 'preview')
  if (environment.kind !== 'preview') return null
  return (
    <div
      role="note"
      data-testid="preview-banner"
      className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 border-b-2 border-amber-600 bg-amber-100 px-4 py-1.5 text-center text-sm font-semibold text-amber-950"
    >
      <span>{t('preview.banner', { number: environment.preview.pr, commit: environment.preview.commit })}</span>
      {info && <span className="font-normal">{info.title}</span>}
      {info && <PreviewInfoButton info={info} />}
    </div>
  )
}
