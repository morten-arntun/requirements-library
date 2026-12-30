import { useMemo, useState, type ReactNode } from 'react'
import type { LibraryData, PackageNode, ProjectBaseline } from '../../core/models'
import { filterEntries, packageSummaries, resolveEntries, type PackageSummary, type ResolvedEntry } from '../../modules/projects'
import { Badge, Button, cx, ObligationBadge, StatusBadge, TextField } from '../components'
import { useI18n } from '../i18n/I18nContext'
import { DisplayToggles, RequirementContent } from '../requirements/Display'
import { ChangeTypeBadge, DeviationBadge, NewerVersionBadge } from './shared'
import { pinnedHref } from './labels'

type Change = {
  requirementId: string
  type: string
  sourcePackageVersionIds?: readonly string[]
}

/**
 * «Oversikt»: key figures, search across the baseline and one card per package.
 * A card opens the package with its own sections and the requirements as pinned in the baseline.
 */
export function ProjectOverview({
  data,
  baseline,
  changes,
  changesBox,
  onOpenChanges,
  extra,
  project,
  openPackage,
  onOpenPackage,
}: {
  /** Code of the package shown, kept in the address by the caller. */
  openPackage?: string
  onOpenPackage: (code: string | undefined) => void
  data: LibraryData
  project?: string
  baseline: ProjectBaseline
  /** Open changes: undecided items of a draft, or detected changes of a published baseline. */
  changes: readonly Change[]
  /** «Endringer i biblioteket» with «Start endringsgjennomgang», when there is no draft. */
  changesBox?: ReactNode
  onOpenChanges: () => void
  /** Row actions for an entry (deviations in a draft). */
  extra?: (r: ResolvedEntry) => ReactNode
}) {
  const { t } = useI18n()
  const [query, setQuery] = useState('')
  const rows = useMemo(() => resolveEntries(data, baseline), [data, baseline])
  const summaries = useMemo(() => packageSummaries(data, baseline, changes), [data, baseline, changes])
  const changeOf = useMemo(() => new Map(changes.map((c) => [c.requirementId, c.type])), [changes])
  const open = openPackage ? summaries.find((s) => s.source.code === openPackage) : undefined

  if (open) return <PackageView project={project} data={data} summary={open} rows={rows} changeOf={changeOf} extra={extra} onBack={() => onOpenPackage(undefined)} />

  const hits = query.trim() ? filterEntries(rows, query) : []
  const deviations = rows.filter((r) => r.deviation).length
  const kpi = (value: number, label: string, onClick?: () => void) => {
    const body = (
      <>
        <span className="block text-lg font-semibold tabular-nums text-neutral-900">{value}</span>
        <span className="text-xs text-neutral-700">{label}</span>
      </>
    )
    return onClick ? (
      <button type="button" onClick={onClick} className="min-w-32 rounded border border-neutral-200 bg-white px-3 py-2 text-left hover:border-accent-300 hover:bg-accent-50">
        {body}
      </button>
    ) : (
      <div className="min-w-32 rounded border border-neutral-200 bg-white px-3 py-2">{body}</div>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-2" data-testid="project-kpis">
        {kpi(summaries.length, t('project.kpi.packages'))}
        {kpi(rows.length, t('project.kpi.requirements'))}
        {kpi(changes.length, t('project.kpi.changes'), onOpenChanges)}
        {kpi(deviations, t('project.kpi.deviations'))}
        {kpi(summaries.filter((s) => s.newerVersion !== undefined).length, t('project.kpi.newer'))}
      </div>
      {changesBox}
      <TextField type="search" label={t('project.overview.search')} value={query} onChange={(e) => setQuery(e.target.value)} />
      {query.trim() && (
        <section aria-label={t('project.overview.hits', { count: hits.length })} className="rounded border border-neutral-200 bg-white">
          <p className="border-b border-neutral-200 px-3 py-2 text-sm font-medium" aria-live="polite">
            {hits.length ? t('project.overview.hits', { count: hits.length }) : t('project.overview.noHits')}
          </p>
          <ul className="divide-y divide-neutral-100">
            {hits.slice(0, 50).map((r) => (
              <li key={r.entry.requirementId} className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 px-3 py-1.5 text-sm">
                <a href={pinnedHref(r, project)} className="font-mono text-xs font-medium text-accent-700 underline underline-offset-2">
                  {r.code || '–'}
                </a>
                <span className="min-w-0 flex-1 break-words">{r.title}</span>
                <span className="text-xs text-neutral-700">{r.sources.map((s) => s.code).join(', ')}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      <ul className="grid gap-3 sm:grid-cols-[repeat(auto-fill,minmax(15rem,1fr))]" aria-label={t('project.kpi.packages')}>
        {summaries.map((s) => (
          <li key={s.source.packageVersionId}>
            <button
              type="button"
              onClick={() => onOpenPackage(s.source.code)}
              aria-label={t('project.overview.openPackage', {
                name: `${s.source.code} ${s.source.name}`,
              })}
              className={cx(
                'flex h-full w-full flex-col gap-1.5 rounded border bg-white px-3 py-2.5 text-left hover:border-accent-300 hover:shadow-sm',
                s.changes || s.newerVersion ? 'border-neutral-200 border-l-4 border-l-amber-400' : 'border-neutral-200',
              )}
              data-testid="project-package-card"
            >
              <span className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs font-medium text-accent-700">{s.source.code}</span>
                <span className="text-xs text-neutral-700">{t('pkg.versionLabel', { n: s.source.versionNumber ?? '?' })}</span>
              </span>
              <span className="text-sm font-semibold break-words text-neutral-900">{s.source.name}</span>
              <span className="text-xs text-neutral-700">
                {t('project.card.requirements', {
                  count: s.requirementIds.length,
                })}
              </span>
              <span className="flex flex-wrap gap-1.5">
                {s.changes > 0 && <Badge tone="warning">{t('project.card.changes', { count: s.changes })}</Badge>}
                {s.deviations > 0 && <Badge tone="accent">{t('project.card.deviations', { count: s.deviations })}</Badge>}
                {s.newerVersion !== undefined && <NewerVersionBadge n={s.newerVersion} />}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}

function PackageView({
  project,
  data,
  summary,
  rows,
  changeOf,
  extra,
  onBack,
}: {
  project?: string
  data: LibraryData
  summary: PackageSummary
  rows: ResolvedEntry[]
  changeOf: Map<string, string>
  extra?: (r: ResolvedEntry) => ReactNode
  onBack: () => void
}) {
  const { t } = useI18n()
  const pv = data.packageVersions.find((v) => v.id === summary.source.packageVersionId)
  const byReq = new Map(rows.map((r) => [r.entry.requirementId, r]))
  const reqOfVersion = new Map(data.requirementVersions.map((v) => [v.id, v.requirementId]))
  const shown = new Set<string>()
  const entry = (versionId: string) => {
    const rid = reqOfVersion.get(versionId)
    const r = rid ? byReq.get(rid) : undefined
    if (!r || shown.has(r.entry.requirementId)) return null
    shown.add(r.entry.requirementId)
    return (
      <EntryCard
        project={project}
        packageCode={summary.source.code}
        key={r.entry.requirementId}
        r={r}
        current={summary.source.packageVersionId}
        change={changeOf.get(r.entry.requirementId)}
        extra={extra}
      />
    )
  }
  const items = pv?.items ?? []
  const loose = items.filter((n) => n.kind === 'requirement')
  const sections = items.filter((n): n is Extract<PackageNode, { kind: 'section' }> => n.kind === 'section')
  const renderChildren = (nodes: PackageNode[], depth: number): ReactNode =>
    nodes.map((n, i) =>
      n.kind === 'requirement' ? (
        entry(n.requirementVersionId)
      ) : (
        <div key={`${depth}-${i}-${n.title}`}>
          <h4 className="border-y border-neutral-200 bg-neutral-50 px-3 py-1.5 text-sm font-semibold text-neutral-800">{n.title}</h4>
          {renderChildren(n.children, depth + 1)}
        </div>
      ),
    )
  const sectionBlocks = sections.map((s, i) => (
    <section key={`${i}-${s.title}`} className="overflow-hidden rounded border border-neutral-200 bg-white">
      <h3 className="border-b border-neutral-200 px-3 py-2 text-sm font-semibold text-neutral-900">{s.title}</h3>
      {renderChildren(s.children, 2)}
    </section>
  ))
  const looseCards = loose.map((n) => (n.kind === 'requirement' ? entry(n.requirementVersionId) : null))
  // Entries from this package that its tree no longer shows (e.g. kept after a rejected removal).
  const rest = summary.requirementIds
    .filter((id) => !shown.has(id))
    .map((id) => byReq.get(id))
    .filter((r): r is ResolvedEntry => !!r)

  return (
    <div className="flex flex-col gap-3" data-testid="project-package-view">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Button onClick={onBack}>← {t('project.tab.overview')}</Button>
          <h2 className="text-base font-semibold text-neutral-900">
            <span className="font-mono text-sm text-accent-700">{summary.source.code}</span> {summary.source.name} –{' '}
            {t('pkg.versionLabel', { n: summary.source.versionNumber ?? '?' })}
          </h2>
          {summary.newerVersion !== undefined && <NewerVersionBadge n={summary.newerVersion} />}
        </div>
        <span className="text-xs text-neutral-700">
          {t('project.card.requirements', {
            count: summary.requirementIds.length,
          })}{' '}
          · {t('project.card.changes', { count: summary.changes })} · {t('project.card.deviations', { count: summary.deviations })}
        </span>
      </div>
      <DisplayToggles />
      {looseCards.some(Boolean) && (
        <section className="overflow-hidden rounded border border-neutral-200 bg-white">
          <h3 className="border-b border-neutral-200 px-3 py-2 text-sm font-semibold text-neutral-900">{t('project.overview.noSection')}</h3>
          {looseCards}
        </section>
      )}
      {sectionBlocks}
      {rest.length > 0 && (
        <section className="overflow-hidden rounded border border-neutral-200 bg-white">
          <h3 className="border-b border-neutral-200 px-3 py-2 text-sm font-semibold text-neutral-900">{t('project.overview.notInPackage')}</h3>
          {rest.map((r) => (
            <EntryCard
              project={project}
              packageCode={summary.source.code}
              key={r.entry.requirementId}
              r={r}
              current={summary.source.packageVersionId}
              change={changeOf.get(r.entry.requirementId)}
              extra={extra}
            />
          ))}
        </section>
      )}
    </div>
  )
}

function EntryCard({
  r,
  current,
  change,
  extra,
  project,
  packageCode,
}: {
  project?: string
  packageCode?: string
  r: ResolvedEntry
  current: string
  change?: string
  extra?: (r: ResolvedEntry) => ReactNode
}) {
  const { t } = useI18n()
  const others = r.sources.filter((s) => s.packageVersionId !== current)
  return (
    <article className="border-t border-neutral-100 px-3 py-2.5 first:border-t-0" data-testid="project-entry">
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <a href={pinnedHref(r, project, packageCode ? { package: packageCode } : {})} className="font-mono text-xs font-medium text-accent-700 underline underline-offset-2">
          {r.code || '–'}
        </a>
        <span className="text-sm font-semibold break-words text-neutral-900">{r.title}</span>
        {r.versionNumber !== undefined && <span className="text-xs text-neutral-700">{t('project.entries.versionValue', { n: r.versionNumber })}</span>}
        {r.obligation && <ObligationBadge obligation={r.obligation} />}
        {r.withdrawn && <StatusBadge status="withdrawn" />}
        {change && change !== 'deviationOnly' && <ChangeTypeBadge type={change as 'updated'} />}
        {r.deviation && <DeviationBadge />}
        {r.newerVersion && <NewerVersionBadge n={r.newerVersion} />}
      </p>
      {r.version && (
        <div className="mt-1">
          <RequirementContent version={r.version} />
        </div>
      )}
      {r.deviation && <p className="mt-1 border-l-2 border-amber-400 pl-2 text-sm break-words whitespace-pre-line text-neutral-800">{r.deviation.text}</p>}
      {others.length > 0 && (
        <p className="mt-1 text-xs text-neutral-700">
          {t('project.overview.alsoIn', {
            codes: others.map((s) => s.code).join(', '),
          })}
        </p>
      )}
      {extra && <div className="mt-1.5 flex flex-wrap gap-1.5">{extra(r)}</div>}
    </article>
  )
}
