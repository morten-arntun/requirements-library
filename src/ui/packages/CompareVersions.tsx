import { useState } from 'react'
import type { LibraryData, PackageVersion } from '../../core/models'
import { comparePackageVersions, resolveReference, type PackageVersionChange } from '../../modules/packages'
import { Button, Select } from '../components'
import { useI18n } from '../i18n/I18nContext'

/**
 * Compare two versions of one package: added, removed and updated requirement
 * references with both revision comments (docs/projects.md "Changes to Requirement Packages").
 */
export function CompareVersions({
  data,
  versions,
  initialTo,
  onClose,
}: {
  data: LibraryData
  /** Versions of the package, ascending. At least two. */
  versions: PackageVersion[]
  initialTo: PackageVersion
  onClose: () => void
}) {
  const { t } = useI18n()
  const toIndex = Math.max(1, versions.findIndex((v) => v.id === initialTo.id))
  const [toId, setToId] = useState(versions[toIndex].id)
  const [fromId, setFromId] = useState(versions[toIndex - 1].id)
  const from = versions.find((v) => v.id === fromId) ?? versions[0]
  const to = versions.find((v) => v.id === toId) ?? versions[versions.length - 1]
  const diff = from.id === to.id ? undefined : comparePackageVersions(data, from, to)
  const options = [...versions].reverse().map((v) => ({ value: v.id, label: `${t('pkg.versionLabel', { n: v.versionNumber })} – ${t(`status.${v.status}`)}` }))
  const total = diff ? diff.added.length + diff.removed.length + diff.updated.length : 0

  const label = (c: PackageVersionChange) => {
    const r = resolveReference(data, (c.toVersionId ?? c.fromVersionId)!)
    return { code: r.code ?? t('pkg.ref.noCode'), title: r.title ?? '' }
  }
  const versionNo = (id: string | undefined) => (id ? resolveReference(data, id).versionNumber : undefined)

  const group = (key: 'added' | 'removed' | 'updated', items: PackageVersionChange[]) => (
    <section aria-label={t(`pkg.compare.${key}`, { count: items.length })} className="flex flex-col gap-1">
      <h3 className="text-sm font-semibold text-neutral-900">{t(`pkg.compare.${key}`, { count: items.length })}</h3>
      {items.length > 0 && (
        <ul className="flex flex-col gap-1">
          {items.map((c) => {
            const l = label(c)
            return (
              <li key={c.requirementId} className="flex flex-wrap items-baseline gap-x-2 text-sm">
                <span className="font-mono text-xs font-medium text-neutral-800">{l.code}</span>
                <span className="min-w-0 break-words text-neutral-900">{l.title}</span>
                {key === 'updated' && (
                  <span className="text-xs text-neutral-700">
                    {t('pkg.compare.versionChange', { from: versionNo(c.fromVersionId) ?? '?', to: versionNo(c.toVersionId) ?? '?' })}
                  </span>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )

  const comment = (v: PackageVersion) => (
    <div className="min-w-0">
      <dt className="text-xs font-medium text-neutral-700">{t('pkg.compare.comment', { n: v.versionNumber })}</dt>
      <dd className="text-sm break-words whitespace-pre-line text-neutral-900">{v.revisionComment ?? t('pkg.compare.noComment')}</dd>
    </div>
  )

  return (
    <section aria-labelledby="pkg-compare-heading" className="rounded border border-neutral-200 bg-white">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-neutral-200 px-3 py-2.5">
        <h2 id="pkg-compare-heading" className="text-base font-semibold text-neutral-900">
          {t('pkg.compare.title')}
        </h2>
        <Button size="sm" onClick={onClose}>
          {t('pkg.compare.close')}
        </Button>
      </div>
      <div className="flex flex-col gap-3 px-3 py-3">
        <div className="flex flex-wrap gap-3">
          <Select label={t('pkg.compare.from')} value={from.id} onChange={(e) => setFromId(e.target.value)} options={options} />
          <Select label={t('pkg.compare.to')} value={to.id} onChange={(e) => setToId(e.target.value)} options={options} />
        </div>
        <dl className="grid gap-2 sm:grid-cols-2">
          {comment(from)}
          {comment(to)}
        </dl>
        {!diff ? (
          <p className="text-sm text-neutral-700">{t('pkg.compare.same')}</p>
        ) : total === 0 ? (
          <p className="text-sm text-neutral-700">{t('pkg.compare.none')}</p>
        ) : (
          <div className="flex flex-col gap-3">
            {group('added', diff.added)}
            {group('removed', diff.removed)}
            {group('updated', diff.updated)}
          </div>
        )}
      </div>
    </section>
  )
}
