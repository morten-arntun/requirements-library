import { useMemo, useState } from 'react'
import type { Category, LibraryData } from '../../core/models'
import {
  activeDraft,
  childCategories,
  displayVersion,
  listStatus,
  findDuplicates,
  subjectAreas,
  versionsOf,
  verificationMethods,
  type ListStatus,
} from '../../modules/requirements'
import { Badge, Button, cx, EmptyState, ObligationBadge, PageHeader, Panel, Select, StatusBadge, TextField } from '../components'
import { useI18n } from '../i18n/I18nContext'
import { routeHref } from '../routing'
import { slugFor } from '../slugs'
import { useDisplay } from '../settings/display'
import { DisplayToggles, RequirementContent } from './Display'
import { NewRequirementDialog } from './NewRequirementDialog'
import { AuthorNotice } from './parts'
import { useAuthorGate } from './useAuthorGate'
import { useOps } from './useOps'

type StatusFilter = '' | ListStatus | 'hasDraft'

interface Row {
  id: string
  version?: ReturnType<typeof displayVersion>
  code?: string
  title: string
  obligation: 'shall' | 'should'
  status: ListStatus
  hasDraft: boolean
  areaId: string
  categoryIds: string[]
  method?: string
  haystack: string
}

function buildRows(data: LibraryData): Row[] {
  return data.requirements
    .map((r) => {
      const shown = displayVersion(data, r.id)
      const texts = versionsOf(data, r.id)
        .slice(-2)
        .map((v) => [v.title, v.text, v.sourceReference ?? '', ...(v.contentBlocks ?? []).flatMap((b) => (b.type === 'table' ? [b.title ?? '', ...(b.headings ?? []), ...b.rows.flat()] : [b.title ?? '', b.altText ?? '']))].join('\n'))
      return {
        id: r.id,
        version: shown,
        code: r.code,
        title: shown?.title ?? '',
        obligation: shown?.obligation ?? 'shall',
        status: listStatus(data, r),
        hasDraft: Boolean(activeDraft(data, r.id)),
        areaId: r.primarySubjectAreaId,
        categoryIds: r.categoryIds ?? [],
        method: shown?.verificationMethod,
        haystack: [r.code ?? '', ...texts].join('\n').toLocaleLowerCase(),
      }
    })
    .sort((a, b) => {
      // Codes first in code order, then unpublished drafts by title.
      if (a.code && b.code) return a.code.localeCompare(b.code, undefined, { numeric: true })
      if (a.code) return -1
      if (b.code) return 1
      return a.title.localeCompare(b.title)
    })
}

export function LibraryOverview({ data }: { data: LibraryData }) {
  const [display] = useDisplay()
  const anyShown = display.text || display.tables || display.figures
  const { t, formatNumber } = useI18n()
  const { author } = useOps()
  const { gate, dialog } = useAuthorGate(Boolean(author))
  const [query, setQuery] = useState('')
  const [areaId, setAreaId] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [status, setStatus] = useState<StatusFilter>('')
  const [obligation, setObligation] = useState('')
  const [method, setMethod] = useState('')
  const [showDuplicates, setShowDuplicates] = useState(false)
  const [newOpen, setNewOpen] = useState(false)

  const rows = useMemo(() => buildRows(data), [data])
  const areas = subjectAreas(data)
  const categoriesById = new Map(data.categories.map((c) => [c.id, c]))
  const countFor = (id: string) => rows.filter((r) => r.areaId === id || r.categoryIds.includes(id)).length

  const categoryOptions = (areaId ? childCategories(data, areaId) : data.categories.filter((c) => c.parentId)).map((c) => ({
    value: c.id,
    label: areaId ? c.name : `${categoriesById.get(c.parentId!)?.name ?? ''} / ${c.name}`,
  }))

  // Every word must match (in any order); quotes are not needed.
  const terms = query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean)
  const q = terms.join(' ')
  const filtered = rows.filter(
    (r) =>
      terms.every((w) => r.haystack.includes(w)) &&
      (!method || (method === 'unspecified' ? !r.method : r.method === method)) &&
      (!areaId || r.areaId === areaId) &&
      (!categoryId || r.categoryIds.includes(categoryId)) &&
      (!status || (status === 'hasDraft' ? r.hasDraft : r.status === status)) &&
      (!obligation || r.obligation === obligation),
  )
  const filtering = Boolean(q || areaId || categoryId || status || obligation || method)
  const duplicates = useMemo(() => (showDuplicates ? findDuplicates(data) : []), [showDuplicates, data])
  const label = (id: string) => {
    const r = rows.find((x) => x.id === id)
    return r ? `${r.code ?? t('status.draft')} – ${r.title}` : id
  }

  const selectArea = (id: string) => {
    setAreaId(id)
    setCategoryId('')
  }
  const selectCategory = (cat: Category) => {
    setAreaId(cat.parentId ?? '')
    setCategoryId(cat.id)
  }

  const treeButton = (active: boolean) =>
    cx(
      'flex w-full items-center justify-between gap-2 rounded px-2 py-1 text-left text-sm',
      active ? 'bg-accent-50 font-semibold text-accent-800' : 'text-neutral-800 hover:bg-neutral-100',
    )

  return (
    <>
      <PageHeader
        title={t('ui.library.title')}
        intro={`${data.library.name} (${data.library.prefix})`}
        actions={
          <Button variant="primary" onClick={gate(() => setNewOpen(true))} disabled={areas.length === 0}>
            {t('req.action.new')}
          </Button>
        }
      />
      {!author && <AuthorNotice className="mb-4" />}
      <div className="grid gap-4 md:grid-cols-[minmax(12rem,16rem)_1fr]">
        <Panel title={t('ui.library.subjectAreas')}>
          {areas.length === 0 ? (
            <EmptyState
              description={t('ui.library.subjectAreasEmpty')}
              action={
                <a className="text-sm font-medium text-accent-700 underline underline-offset-2" href={routeHref({ view: 'settings' })}>
                  {t('nav.settings')}
                </a>
              }
            />
          ) : (
            <ul className="flex flex-col gap-0.5" aria-label={t('ui.library.subjectAreas')}>
              <li>
                <button type="button" className={treeButton(!areaId && !categoryId)} aria-pressed={!areaId && !categoryId} onClick={() => selectArea('')}>
                  <span>{t('req.list.all')}</span>
                  <span className="text-xs text-neutral-700 tabular-nums">{formatNumber(rows.length)}</span>
                </button>
              </li>
              {areas.map((a) => (
                <li key={a.id}>
                  <button type="button" className={treeButton(areaId === a.id && !categoryId)} aria-pressed={areaId === a.id && !categoryId} onClick={() => selectArea(a.id)}>
                    <span className="min-w-0 break-words">
                      <span className="font-mono text-xs text-neutral-700">{a.subjectPrefix}</span> {a.name}
                    </span>
                    <span className="text-xs text-neutral-700 tabular-nums">{formatNumber(countFor(a.id))}</span>
                  </button>
                  {childCategories(data, a.id).length > 0 && (
                    <ul className="ml-3 border-l border-neutral-200 pl-1">
                      {childCategories(data, a.id).map((c) => (
                        <li key={c.id}>
                          <button type="button" className={treeButton(categoryId === c.id)} aria-pressed={categoryId === c.id} onClick={() => selectCategory(c)}>
                            <span className="min-w-0 break-words">{c.name}</span>
                            <span className="text-xs text-neutral-700 tabular-nums">{formatNumber(countFor(c.id))}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel title={t('ui.library.requirements')}>
          <div role="search" className="mb-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-[2fr_1fr_1fr_1fr_1fr_1fr]">
            <TextField label={t('req.list.search')} type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('req.list.searchPlaceholder')} />
            <Select
              label={t('req.field.subjectArea')}
              value={areaId}
              onChange={(e) => selectArea(e.target.value)}
              options={[{ value: '', label: t('req.list.allAreas') }, ...areas.map((a) => ({ value: a.id, label: `${a.subjectPrefix} – ${a.name}` }))]}
            />
            <Select
              label={t('req.field.category')}
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              options={[{ value: '', label: t('req.list.allCategories') }, ...categoryOptions]}
            />
            <Select
              label={t('req.field.status')}
              value={status}
              onChange={(e) => setStatus(e.target.value as StatusFilter)}
              options={[
                { value: '', label: t('req.list.allStatuses') },
                { value: 'draft', label: t('req.list.statusUnpublished') },
                { value: 'hasDraft', label: t('req.list.statusHasDraft') },
                { value: 'published', label: t('status.published') },
                { value: 'withdrawn', label: t('status.withdrawn') },
              ]}
            />
            <Select
              label={t('req.field.obligation')}
              value={obligation}
              onChange={(e) => setObligation(e.target.value)}
              options={[
                { value: '', label: t('req.list.allObligations') },
                { value: 'shall', label: t('obligation.shall') },
                { value: 'should', label: t('obligation.should') },
              ]}
            />
            <Select
              label={t('req.field.verificationMethod')}
              value={method}
              onChange={(e) => setMethod(e.target.value)}
              options={[
                { value: '', label: t('req.list.allMethods') },
                ...verificationMethods.map((m) => ({ value: m, label: t(`verification.${m}`) })),
                { value: 'unspecified', label: t('verification.unspecified') },
              ]}
            />
          </div>
          <details className="mb-3 rounded border border-neutral-200 bg-neutral-50 p-2 text-sm" onToggle={(e) => setShowDuplicates((e.currentTarget as HTMLDetailsElement).open)} data-testid="duplicates">
            <summary className="cursor-pointer font-medium">{t('dup.title')}</summary>
            <p className="mt-1 text-xs text-neutral-700">{t('dup.intro')}</p>
            {showDuplicates && (duplicates.length === 0 ? (
              <p className="mt-2">{t('dup.none')}</p>
            ) : (
              <ul className="mt-2 flex flex-col divide-y divide-neutral-200">
                {duplicates.slice(0, 200).map((d) => (
                  <li key={d.a + d.b} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 py-1.5" data-testid="duplicate-pair">
                    <span className="w-12 shrink-0 font-semibold tabular-nums">{formatNumber(Math.round(d.score * 100))} %</span>
                    <a className="min-w-0 break-words text-accent-700 underline underline-offset-2" href={routeHref(slugFor(data, { view: 'requirement', id: d.a }))}>{label(d.a)}</a>
                    <span aria-hidden="true">↔</span>
                    <a className="min-w-0 break-words text-accent-700 underline underline-offset-2" href={routeHref(slugFor(data, { view: 'requirement', id: d.b }))}>{label(d.b)}</a>
                  </li>
                ))}
              </ul>
            ))}
            {duplicates.length > 200 && <p className="mt-1 text-xs">{t('dup.more', { n: formatNumber(duplicates.length - 200) })}</p>}
          </details>
          <p className="mb-2 text-xs text-neutral-700" aria-live="polite">
            {t('req.list.count', { shown: formatNumber(filtered.length), total: formatNumber(rows.length) })}
          </p>
          {rows.length === 0 ? (
            <EmptyState title={t('ui.library.requirementsEmptyTitle')} description={t('ui.library.requirementsEmpty')} />
          ) : filtered.length === 0 ? (
            <EmptyState description={filtering ? t('req.list.noMatches') : t('ui.library.requirementsEmpty')} />
          ) : (
            <>
              <div className="mb-2">
                <DisplayToggles />
              </div>
              <ul className="divide-y divide-neutral-200 rounded border border-neutral-200" aria-label={t('ui.library.requirements')}>
                {filtered.map((r) => (
                  <li key={r.id}>
                    <a
                      href={routeHref(slugFor(data, { view: 'requirement', id: r.id }))}
                      className="grid gap-x-3 gap-y-1 px-3 py-2 hover:bg-neutral-50 sm:grid-cols-[8.5rem_1fr_auto]"
                    >
                      <span className="flex items-center">
                        {r.code ? <span className="font-mono text-sm text-neutral-900">{r.code}</span> : <Badge tone="warning">{t('req.list.noCode')}</Badge>}
                      </span>
                      <span className="min-w-0">
                        <span className="block text-sm font-medium break-words text-accent-800">{r.title}</span>
                        {r.categoryIds.length > 0 && (
                          <span className="block text-xs break-words text-neutral-700">
                            {r.categoryIds
                              .map((id) => categoriesById.get(id)?.name)
                              .filter(Boolean)
                              .join(' · ')}
                          </span>
                        )}
                      </span>
                      <span className="flex flex-wrap items-center gap-1.5">
                        <ObligationBadge obligation={r.obligation} />
                        <StatusBadge status={r.status} />
                        {r.hasDraft && r.status !== 'draft' && <Badge tone="warning">{t('req.list.revisionDraft')}</Badge>}
                      </span>
                    </a>
                    {anyShown && r.version && (
                      <div className="px-3 pb-2.5 sm:pl-[9.25rem] [content-visibility:auto]">
                        <RequirementContent version={r.version} />
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </>
          )}
        </Panel>
      </div>
      <NewRequirementDialog open={newOpen} onClose={() => setNewOpen(false)} defaultAreaId={areaId || undefined} />
      {dialog}
    </>
  )
}
