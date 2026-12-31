import { useEffect, useState } from 'react'
import { EmptyState, PageHeader, cx } from '../components'
import { useI18n } from '../i18n/I18nContext'
import { routeHref, useHashRoute } from '../routing'
import { HelpSettings } from '../settings/HelpSettings'
import { PrivacySettings } from '../settings/PrivacySettings'
import { ThemeSettings } from '../settings/ThemeSettings'
import { LinkedFilePanel } from '../storage/LinkedFilePanel'
import { PurgeLibrary } from '../settings/PurgeLibrary'
import { AuthorSettings, FormatSettings, LibrarySettings } from '../requirements/Settings'
import { SubjectAreasManager } from '../requirements/SubjectAreasManager'
import { useLibrary } from '../storage/LibraryContext'

type Tab = 'areas' | 'library' | 'author' | 'appearance' | 'formats' | 'privacy' | 'help'
const TABS: readonly Tab[] = ['areas', 'library', 'author', 'appearance', 'formats', 'privacy', 'help']

export function SettingsView() {
  const { t } = useI18n()
  const { loading, data } = useLibrary()
  const route = useHashRoute()
  const fromRoute = route.view === 'settings' && TABS.includes(route.tab as Tab) ? (route.tab as Tab) : 'areas'
  const [tab, setTabState] = useState<Tab>(fromRoute)
  useEffect(() => setTabState(fromRoute), [fromRoute])
  // Keep the tab in the address without a new history entry, so links like #/settings?tab=help work.
  const setTab = (next: Tab) => {
    setTabState(next)
    history.replaceState(null, '', routeHref({ view: 'settings', ...(next === 'areas' ? {} : { tab: next }) }))
  }
  const tabs: { id: Tab; label: string }[] = [
    { id: 'areas', label: t('settings.tab.areas') },
    { id: 'library', label: t('settings.tab.library') },
    { id: 'author', label: t('settings.tab.author') },
    { id: 'appearance', label: t('theme.title') },
    { id: 'formats', label: t('format.settings.title') },
    { id: 'privacy', label: t('privacy.title') },
    { id: 'help', label: t('help.title') },
  ]

  return (
    <>
      <PageHeader title={t('ui.settings.title')} intro={t('ui.settings.intro')} />
      {loading ? (
        <p className="text-sm text-neutral-700">{t('ui.loading')}</p>
      ) : (
        <>
          <div role="tablist" aria-label={t('ui.settings.title')} className="mb-4 flex flex-wrap gap-1 border-b border-neutral-200">
            {tabs.map((x) => (
              <button
                key={x.id}
                id={`settings-tab-${x.id}`}
                type="button"
                role="tab"
                aria-selected={tab === x.id}
                aria-controls={`settings-panel-${x.id}`}
                onClick={() => setTab(x.id)}
                onKeyDown={(e) => {
                  if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return
                  const i = tabs.findIndex((y) => y.id === tab)
                  const next = tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length]
                  setTab(next.id)
                  document.getElementById(`settings-tab-${next.id}`)?.focus()
                }}
                tabIndex={tab === x.id ? 0 : -1}
                className={cx(
                  '-mb-px border-b-2 px-3 py-2 text-sm font-medium focus-visible:outline-2 focus-visible:outline-accent-700',
                  tab === x.id ? 'border-accent-700 text-accent-800' : 'border-transparent text-neutral-700 hover:text-neutral-900',
                )}
              >
                {x.label}
              </button>
            ))}
          </div>
          <div role="tabpanel" id={`settings-panel-${tab}`} aria-labelledby={`settings-tab-${tab}`} className="min-w-0">
            {tab === 'author' ? (
              <div className="max-w-5xl">
                <AuthorSettings />
              </div>
            ) : tab === 'appearance' ? (
              <div className="max-w-3xl">
                <ThemeSettings />
              </div>
            ) : tab === 'privacy' ? (
              <div className="max-w-5xl">
                <PrivacySettings />
              </div>
            ) : tab === 'help' ? (
              <div className="max-w-3xl">
                <HelpSettings />
              </div>
            ) : tab === 'formats' ? (
              <div className="max-w-5xl">
                <FormatSettings />
              </div>
            ) : !data ? (
              <div className="flex max-w-5xl flex-col gap-4">
                <EmptyState
                  title={t('ui.settings.emptyTitle')}
                  description={t('settings.noLibrary')}
                  action={
                    <a className="text-sm font-medium text-accent-700 underline underline-offset-2" href={routeHref({ view: 'library' })}>
                      {t('action.backToLibrary')}
                    </a>
                  }
                />
                {tab === 'library' && <LinkedFilePanel />}
              </div>
            ) : tab === 'library' ? (
              <div className="max-w-5xl">
                <div className="flex flex-col gap-4">
                  <LibrarySettings key={data.library.lastChange} data={data} />
                  <LinkedFilePanel />
                  <PurgeLibrary data={data} />
                </div>
              </div>
            ) : (
              <SubjectAreasManager data={data} />
            )}
          </div>
        </>
      )}
    </>
  )
}
