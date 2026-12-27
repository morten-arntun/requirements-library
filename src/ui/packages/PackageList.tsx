import { useState } from 'react'
import { formatDate } from '../../core/time'
import { latestPackageVersion, sortedPackages } from '../../modules/packages'
import { Button, EmptyState, PageHeader, StatusBadge } from '../components'
import { useI18n } from '../i18n/I18nContext'
import { routeHref } from '../routing'
import { useAuthor } from '../settings/author'
import { useLibrary } from '../storage/LibraryContext'
import { CreatePackageDialog } from './CreatePackageDialog'
import { AuthorNotice } from './shared'

export function PackageList() {
  const { t } = useI18n()
  const { data, loading } = useLibrary()
  const [author] = useAuthor()
  const [creating, setCreating] = useState(false)

  const packages = data ? sortedPackages(data) : []
  const canCreate = Boolean(data && author)

  return (
    <>
      <PageHeader
        title={t('pkg.title')}
        intro={t('pkg.intro')}
        actions={
          data && (
            <Button variant="primary" disabled={!canCreate} onClick={() => setCreating(true)}>
              {t('pkg.action.create')}
            </Button>
          )
        }
      />
      {loading ? (
        <p className="text-sm text-neutral-700">{t('ui.loading')}</p>
      ) : !data ? (
        <EmptyState description={t('pkg.noLibrary')} />
      ) : (
        <div className="flex flex-col gap-4">
          {!author && <AuthorNotice />}
          {packages.length === 0 ? (
            <EmptyState title={t('pkg.emptyTitle')} description={t('pkg.empty')} />
          ) : (
            <div className="overflow-x-auto rounded border border-neutral-200 bg-white">
              <table className="w-full text-left text-sm">
                <caption className="sr-only">{t('pkg.list.caption')}</caption>
                <thead className="border-b border-neutral-200 bg-neutral-50 text-xs text-neutral-700">
                  <tr>
                    <th scope="col" className="px-3 py-2 font-semibold">{t('pkg.list.code')}</th>
                    <th scope="col" className="px-3 py-2 font-semibold">{t('pkg.list.name')}</th>
                    <th scope="col" className="px-3 py-2 font-semibold whitespace-nowrap">{t('pkg.list.latest')}</th>
                    <th scope="col" className="px-3 py-2 font-semibold max-sm:hidden">{t('pkg.list.changed')}</th>
                  </tr>
                </thead>
                <tbody>
                  {packages.map((p) => {
                    const latest = latestPackageVersion(data, p.id)
                    return (
                      <tr key={p.id} className="border-b border-neutral-100 last:border-0 align-top">
                        <td className="px-3 py-2">
                          <a
                            href={routeHref({ view: 'packages', id: p.id })}
                            className="font-mono text-sm font-medium break-all text-accent-700 underline underline-offset-2"
                          >
                            {p.code}
                          </a>
                        </td>
                        <td className="min-w-32 px-3 py-2 text-neutral-900">
                          {p.name}
                          {p.description && <p className="mt-0.5 line-clamp-2 text-xs text-neutral-600">{p.description}</p>}
                        </td>
                        <td className="px-3 py-2">
                          {latest && (
                            <span className="flex flex-wrap items-center gap-1.5 whitespace-nowrap">
                              <span>{t('pkg.versionLabel', { n: latest.versionNumber })}</span>
                              <StatusBadge status={latest.status} />
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap text-neutral-700 max-sm:hidden">{formatDate(p.lastChange)}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
      <CreatePackageDialog open={creating} onClose={() => setCreating(false)} />
    </>
  )
}
