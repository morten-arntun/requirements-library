import { useMemo, useState } from 'react'
import type { LibraryData, ProjectBaseline } from '../../core/models'
import { packageSummaries, resolveEntries } from '../../modules/projects'
import { ObligationBadge, Select, StatusBadge } from '../components'
import { useI18n } from '../i18n/I18nContext'
import { routeHref } from '../routing'
import { ChangeTypeBadge, DeviationBadge } from './shared'

type Show = 'all' | 'changed' | 'deviation' | 'multi' | 'media'

/** «Kravmatrise»: requirements × requirement packages of a baseline, with filters. */
export function ProjectMatrix({ data, baseline, changes }: { data: LibraryData; baseline: ProjectBaseline; changes: readonly { requirementId: string; type: string }[] }) {
  const { t } = useI18n()
  const [pkg, setPkg] = useState('')
  const [show, setShow] = useState<Show>('all')
  const rows = useMemo(() => resolveEntries(data, baseline), [data, baseline])
  const summaries = useMemo(() => packageSummaries(data, baseline, []), [data, baseline])
  const changeOf = new Map(changes.map((c) => [c.requirementId, c.type]))
  const columns = pkg ? summaries.filter((s) => s.source.packageVersionId === pkg) : summaries
  const shown = rows.filter((r) => {
    const ids = new Set(r.sources.map((s) => s.packageVersionId))
    if (pkg && !ids.has(pkg)) return false
    if (show === 'changed') return changeOf.has(r.entry.requirementId)
    if (show === 'deviation') return Boolean(r.deviation)
    if (show === 'multi') return r.sources.length > 1
    if (show === 'media') return (r.version?.contentBlocks?.length ?? 0) > 0
    return true
  })

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end gap-3">
        <Select
          label={t('project.queue.package')}
          value={pkg}
          onChange={(e) => setPkg(e.target.value)}
          options={[
            { value: '', label: t('project.queue.allPackages') },
            ...summaries.map((s) => ({
              value: s.source.packageVersionId,
              label: `${s.source.code} ${s.source.name}`,
            })),
          ]}
        />
        <Select
          label={t('project.matrix.show')}
          value={show}
          onChange={(e) => setShow(e.target.value as Show)}
          options={(['all', 'changed', 'deviation', 'multi', 'media'] as const).map((v) => ({ value: v, label: t(`project.matrix.${v}`) }))}
        />
        <span className="pb-2 text-sm text-neutral-700" aria-live="polite" data-testid="project-matrix-count">
          {t('project.matrix.count', {
            shown: shown.length,
            total: rows.length,
          })}
        </span>
      </div>
      <div className="overflow-x-auto rounded border border-neutral-200 bg-white">
        <table className="w-full text-sm">
          <caption className="sr-only">{t('project.matrix.caption')}</caption>
          <thead className="bg-neutral-50 text-left text-xs text-neutral-700">
            <tr>
              <th scope="col" className="px-3 py-2 font-medium">
                {t('project.matrix.code')}
              </th>
              <th scope="col" className="px-3 py-2 font-medium">
                {t('project.matrix.title')}
              </th>
              <th scope="col" className="px-3 py-2 font-medium">
                {t('project.matrix.version')}
              </th>
              {columns.map((s) => (
                <th key={s.source.packageVersionId} scope="col" className="px-2 py-2 text-center font-mono font-medium" title={s.source.name}>
                  {s.source.code}
                </th>
              ))}
              <th scope="col" className="px-3 py-2 font-medium">
                {t('project.matrix.status')}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-100">
            {shown.map((r) => {
              const ids = new Set(r.sources.map((s) => s.packageVersionId))
              const change = changeOf.get(r.entry.requirementId)
              return (
                <tr key={r.entry.requirementId}>
                  <td className="px-3 py-1.5 whitespace-nowrap">
                    <a
                      href={routeHref({
                        view: 'requirement',
                        id: r.code || r.entry.requirementId,
                      })}
                      className="font-mono text-xs font-medium text-accent-700 underline underline-offset-2"
                    >
                      {r.code || '–'}
                    </a>
                  </td>
                  <td className="min-w-48 px-3 py-1.5 break-words">{r.title}</td>
                  <td className="px-3 py-1.5 tabular-nums">{r.versionNumber ?? '–'}</td>
                  {columns.map((s) => (
                    <td key={s.source.packageVersionId} className="px-2 py-1.5 text-center">
                      {ids.has(s.source.packageVersionId) ? (
                        <span
                          title={t('project.matrix.in', {
                            code: s.source.code,
                          })}
                        >
                          <span aria-hidden="true" className="text-accent-700">
                            ●
                          </span>
                          <span className="sr-only">{t('project.matrix.in', { code: s.source.code })}</span>
                        </span>
                      ) : null}
                    </td>
                  ))}
                  <td className="px-3 py-1.5">
                    <span className="flex flex-wrap gap-1">
                      {r.obligation && <ObligationBadge obligation={r.obligation} />}
                      {r.withdrawn && <StatusBadge status="withdrawn" />}
                      {change && <ChangeTypeBadge type={change as 'updated'} />}
                      {r.deviation && <DeviationBadge />}
                    </span>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}
