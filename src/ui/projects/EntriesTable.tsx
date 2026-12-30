import { DisplayToggles, RequirementContent } from '../requirements/Display'
import { useMemo, useState, type ReactNode } from 'react'
import { filterEntries, type ResolvedEntry, type SourcePackage } from '../../modules/projects'
import { Button, ObligationBadge, Select, StatusBadge, TextField } from '../components'
import { useI18n } from '../i18n/I18nContext'
import { DeviationBadge, NewerVersionBadge } from './shared'
import { pinnedHref } from './labels'

/** Rows shown at first and added per «Vis flere». Keeps hundreds of entries responsive. */
export const ENTRY_PAGE_SIZE = 100

type Grouping = 'flat' | 'package'

interface Props {
  rows: ResolvedEntry[]
  /** Package versions of the baseline, in order (for grouping). */
  packages: SourcePackage[]
  /** Link requirement codes to the library (not in the read-only file viewer). */
  linkRequirements?: boolean
  /** Extra content per row (badges, actions). */
  extra?: (row: ResolvedEntry) => ReactNode
  caption: string
  /** Project code for the way back from the requirement page. */
  project?: string
}

export function EntriesTable({ rows, packages, linkRequirements, extra, caption, project }: Props) {
  const { t } = useI18n()
  const [query, setQuery] = useState('')
  const [grouping, setGrouping] = useState<Grouping>('flat')
  const [limit, setLimit] = useState(ENTRY_PAGE_SIZE)
  const filtered = useMemo(() => filterEntries(rows, query), [rows, query])

  // Groups in package order; an entry from several packages appears in each of them.
  const groups = useMemo(() => {
    if (grouping === 'flat') return [{ key: 'all', title: undefined as string | undefined, rows: filtered }]
    const out = packages.map((p) => ({
      key: p.packageVersionId,
      title: `${p.code} ${t('pkg.versionShort', { n: p.versionNumber ?? '?' })} – ${p.name}`,
      rows: filtered.filter((r) => r.entry.sourcePackageVersionIds.includes(p.packageVersionId)),
    }))
    const known = new Set(packages.map((p) => p.packageVersionId))
    const other = filtered.filter((r) => !r.entry.sourcePackageVersionIds.some((id) => known.has(id)))
    if (other.length) out.push({ key: 'other', title: t('project.entries.otherSources'), rows: other })
    return out.filter((g) => g.rows.length)
  }, [grouping, filtered, packages, t])

  // Page across groups: each group shows what is left of the row budget after the groups before it.
  const offsets = groups.map((_, i) => groups.slice(0, i).reduce((n, g) => n + g.rows.length, 0))
  const shownGroups = groups.map((g, i) => ({
    ...g,
    rows: g.rows.slice(0, Math.max(0, Math.min(limit - offsets[i], g.rows.length))),
    total: g.rows.length,
  }))
  const totalRows = groups.reduce((n, g) => n + g.rows.length, 0)
  const shownRows = Math.min(limit, totalRows)

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-end gap-2">
        <TextField
          className="min-w-48 flex-1"
          label={t('project.entries.search')}
          type="search"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            setLimit(ENTRY_PAGE_SIZE)
          }}
        />
        <Select
          label={t('project.entries.grouping')}
          value={grouping}
          onChange={(e) => setGrouping(e.target.value as Grouping)}
          options={[
            { value: 'flat', label: t('project.entries.flat') },
            { value: 'package', label: t('project.entries.byPackage') },
          ]}
        />
      </div>
      <DisplayToggles />
      <p className="text-xs text-neutral-700" aria-live="polite">
        {query ? t('project.entries.countFiltered', { shown: filtered.length, total: rows.length }) : t('project.entries.count', { count: rows.length })}
      </p>
      {shownGroups.map((g) =>
        g.rows.length === 0 ? null : (
          <div key={g.key} className="overflow-x-auto rounded border border-neutral-200 bg-white">
            <table className="w-full text-left text-sm">
              <caption className={g.title ? 'border-b border-neutral-200 bg-neutral-50 px-3 py-1.5 text-left text-sm font-semibold break-words text-neutral-800' : 'sr-only'}>
                {g.title ?? caption}
              </caption>
              <thead className="border-b border-neutral-200 bg-neutral-50 text-xs text-neutral-700">
                <tr>
                  <th scope="col" className="px-3 py-2 font-semibold">
                    {t('project.entries.requirement')}
                  </th>
                  <th scope="col" className="px-3 py-2 font-semibold whitespace-nowrap">
                    {t('project.entries.version')}
                  </th>
                  <th scope="col" className="px-3 py-2 font-semibold max-sm:hidden">
                    {t('project.entries.obligation')}
                  </th>
                  <th scope="col" className="px-3 py-2 font-semibold max-lg:hidden">
                    {t('project.entries.packages')}
                  </th>
                </tr>
              </thead>
              <tbody>
                {g.rows.map((r) => (
                  <tr key={r.entry.requirementId} className="border-b border-neutral-100 align-top last:border-0">
                    <td className="min-w-40 px-3 py-1.5">
                      <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        {linkRequirements && r.code ? (
                          <a href={pinnedHref(r, project, { tab: 'history' })} className="font-mono text-xs font-medium text-accent-700 underline underline-offset-2">
                            {r.code}
                          </a>
                        ) : (
                          <span className="font-mono text-xs font-medium text-neutral-800">{r.code || '–'}</span>
                        )}
                        {r.obligation && (
                          <span className="sm:hidden">
                            <ObligationBadge obligation={r.obligation} />
                          </span>
                        )}
                        {r.withdrawn && <StatusBadge status="withdrawn" />}
                        {r.deviation && <DeviationBadge />}
                        {r.newerVersion && <NewerVersionBadge n={r.newerVersion} />}
                      </span>
                      <span className="block break-words text-neutral-900">{r.title}</span>
                      {r.verificationMethod && (
                        <span className="block text-xs text-neutral-700">
                          {t('req.field.verificationMethod')}: {t(`verification.${r.verificationMethod}`)}
                        </span>
                      )}
                      {r.version && (
                        <span className="mt-1 block">
                          <RequirementContent version={r.version} />
                        </span>
                      )}
                      {r.deviation && (
                        <span className="mt-0.5 block border-l-2 border-amber-400 pl-2 text-xs break-words whitespace-pre-line text-neutral-800">{r.deviation.text}</span>
                      )}
                      {extra && <span className="mt-1 flex flex-wrap gap-1.5">{extra(r)}</span>}
                    </td>
                    <td className="px-3 py-1.5 whitespace-nowrap text-neutral-800">
                      {r.versionNumber !== undefined ? t('project.entries.versionValue', { n: r.versionNumber }) : '–'}
                    </td>
                    <td className="px-3 py-1.5 max-sm:hidden">{r.obligation && <ObligationBadge obligation={r.obligation} />}</td>
                    <td className="px-3 py-1.5 text-xs text-neutral-700 max-lg:hidden">
                      {r.sources.map((s) => (
                        <span key={s.packageVersionId} className="block font-mono whitespace-nowrap">
                          {s.code} {t('pkg.versionShort', { n: s.versionNumber ?? '?' })}
                        </span>
                      ))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ),
      )}
      {totalRows === 0 && <p className="text-sm text-neutral-700">{query ? t('project.entries.noMatch') : t('project.entries.none')}</p>}
      {shownRows < totalRows && (
        <div className="flex flex-wrap items-center gap-2 text-sm text-neutral-700">
          <span>{t('project.entries.shown', { shown: shownRows, total: totalRows })}</span>
          <Button size="sm" onClick={() => setLimit((l) => l + ENTRY_PAGE_SIZE)}>
            {t('project.entries.showMore')}
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setLimit(totalRows)}>
            {t('project.entries.showAll')}
          </Button>
        </div>
      )}
    </div>
  )
}
