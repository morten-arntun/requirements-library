import { useEffect, useMemo, useState } from 'react'
import type { Author, LibraryData, ProjectBaseline, ReviewItem } from '../../core/models'
import type { MessageKey } from '../../i18n'
import type { ValidationIssue } from '../../core/validation/schemaValidator'
import { CHANGE_TYPES, packageSummaries, reviewProgress, type ProjectResult } from '../../modules/projects'
import { Button, cx, Select, TextField } from '../components'
import { useI18n } from '../i18n/I18nContext'
import { DecisionForm, DecisionSummary, ItemComparison, ItemHeader } from './ReviewItemDetail'
import { ChangeTypeBadge } from './shared'

type List = 'open' | 'decided'

const typeOrder = [...CHANGE_TYPES, 'deviationOnly']

/**
 * «Endringer»: the change review of a draft baseline, one item at a time (same layout as «Gjennomgang»).
 * Filters for package, change type and code/text; ← → (or B N) move; a decision moves to the next open item.
 */
export function ReviewPanel({
  data,
  draft,
  previous,
  author,
  run,
  selectedId,
  onSelect,
}: {
  data: LibraryData
  draft: ProjectBaseline
  previous?: ProjectBaseline
  author: Author | undefined
  run: (r: ProjectResult) => Promise<ValidationIssue[]>
  selectedId?: string
  onSelect: (id: string | undefined) => void
}) {
  const { t } = useI18n()
  const [list, setList] = useState<List>('open')
  const [pkg, setPkg] = useState('')
  const [type, setType] = useState('')
  const [query, setQuery] = useState('')
  const reqs = useMemo(() => new Map(data.requirements.map((r) => [r.id, r])), [data.requirements])
  const versions = useMemo(() => new Map(data.requirementVersions.map((v) => [v.id, v])), [data.requirementVersions])
  const summaries = useMemo(() => packageSummaries(data, draft, []), [data, draft])
  const items = useMemo(
    () =>
      [...draft.items].sort(
        (a, b) =>
          typeOrder.indexOf(a.type) - typeOrder.indexOf(b.type) ||
          (reqs.get(a.requirementId)?.code ?? '').localeCompare(reqs.get(b.requirementId)?.code ?? '') ||
          a.id.localeCompare(b.id),
      ),
    [draft.items, reqs],
  )
  const text = (it: ReviewItem) =>
    [reqs.get(it.requirementId)?.code, ...[it.fromVersionId, it.toVersionId].map((id) => (id ? versions.get(id) : undefined)).flatMap((v) => (v ? [v.title, v.text] : []))]
      .join(' ')
      .toLowerCase()
  const members = pkg ? new Set(summaries.find((s) => s.source.packageVersionId === pkg)?.memberIds) : undefined
  const q = query.trim().toLowerCase()
  const filtered = items.filter((i) => (!members || members.has(i.requirementId)) && (!type || i.type === type) && (!q || text(i).includes(q)))
  const open = filtered.filter((i) => !i.decision)
  const decidedList = filtered.filter((i) => i.decision)
  const shown = list === 'open' ? open : decidedList
  const { decided, total } = reviewProgress(draft)
  const index = Math.max(
    0,
    shown.findIndex((i) => i.id === selectedId),
  )
  const selected: ReviewItem | undefined = shown[index]
  const prevVersion = selected && previous?.entries.find((e) => e.requirementId === selected.requirementId)?.requirementVersionId
  const go = (d: number) => {
    const next = shown[index + d]
    if (next) onSelect(next.id)
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null
      if (e.altKey || e.ctrlKey || e.metaKey || (el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)))) return
      if (document.querySelector('dialog[open]')) return
      const k = e.key.toLowerCase()
      if (k === 'arrowright' || k === 'n') {
        e.preventDefault()
        go(1)
      } else if (k === 'arrowleft' || k === 'b') {
        e.preventDefault()
        go(-1)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const listButton = (value: List, label: string) => (
    <button
      type="button"
      aria-pressed={list === value}
      onClick={() => {
        setList(value)
        onSelect(undefined)
      }}
      className={cx(
        'rounded px-2.5 py-1 text-sm font-medium',
        list === value ? 'bg-accent-700 text-white' : 'border border-neutral-300 bg-white text-neutral-800 hover:bg-neutral-50',
      )}
    >
      {label}
    </button>
  )

  return (
    <section aria-labelledby="project-review-heading" className="rounded border border-neutral-200 bg-white">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-200 px-3 py-2">
        <h2 id="project-review-heading" className="text-sm font-semibold text-neutral-800">
          {t('project.review.title')}
        </h2>
        <div className="flex min-w-40 flex-1 items-center justify-end gap-2">
          <span className="text-sm whitespace-nowrap text-neutral-800" data-testid="project-review-progress">
            {t('project.review.progress', { decided, total })}
          </span>
          <progress className="h-2 w-28 max-w-full accent-accent-700" max={Math.max(total, 1)} value={decided} aria-label={t('project.review.progress', { decided, total })} />
        </div>
      </div>
      {total === 0 ? (
        <p className="px-3 py-3 text-sm text-neutral-700">{t('project.review.noItems')}</p>
      ) : (
        <>
          <div className="flex flex-wrap items-end gap-3 border-b border-neutral-100 px-3 py-2">
            <Select
              label={t('project.queue.package')}
              value={pkg}
              onChange={(e) => {
                setPkg(e.target.value)
                onSelect(undefined)
              }}
              options={[
                { value: '', label: t('project.queue.allPackages') },
                ...summaries.map((s) => ({
                  value: s.source.packageVersionId,
                  label: `${s.source.code} ${s.source.name}`,
                })),
              ]}
            />
            <Select
              label={t('project.queue.type')}
              value={type}
              onChange={(e) => {
                setType(e.target.value)
                onSelect(undefined)
              }}
              options={[
                { value: '', label: t('project.queue.allTypes') },
                ...typeOrder
                  .filter((ty) => items.some((i) => i.type === ty))
                  .map((ty) => ({
                    value: ty,
                    label: t(`project.type.${ty}` as MessageKey),
                  })),
              ]}
            />
            <TextField
              type="search"
              label={t('project.queue.query')}
              value={query}
              onChange={(e) => {
                setQuery(e.target.value)
                onSelect(undefined)
              }}
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-100 px-3 py-2">
            <div className="flex flex-wrap gap-2">
              {listButton('open', t('project.queue.open', { count: open.length }))}
              {listButton('decided', t('project.queue.decided', { count: decidedList.length }))}
            </div>
            {selected && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm text-neutral-800" data-testid="project-queue-position">
                  {t('project.queue.position', {
                    n: index + 1,
                    total: shown.length,
                  })}
                </span>
                <ChangeTypeBadge type={selected.type} />
                <Button size="sm" disabled={index === 0} onClick={() => go(-1)}>
                  ← {t('project.queue.previous')}
                </Button>
                <Button size="sm" disabled={index >= shown.length - 1} onClick={() => go(1)}>
                  {t('project.queue.next')} →
                </Button>
              </div>
            )}
          </div>
          <div className="min-w-0 px-3 py-3" aria-live="polite">
            {selected ? (
              <div className="flex flex-col gap-3">
                <ItemHeader data={data} item={selected} baseline={draft} />
                <ItemComparison data={data} item={selected} baseline={draft} />
                <DecisionSummary data={data} item={selected} />
                <DecisionForm
                  key={`${selected.id}:${selected.decidedAt ?? ''}`}
                  data={data}
                  baseline={draft}
                  previousVersionId={prevVersion}
                  item={selected}
                  author={author}
                  run={run}
                  onDecided={() => {
                    // In «Til avgjørelse» the decided item leaves the list: stay on the same position.
                    const next = list === 'open' ? (shown[index + 1] ?? shown[index - 1]) : selected
                    onSelect(next && next.id !== selected.id ? next.id : list === 'open' ? undefined : selected.id)
                  }}
                />
                <p className="text-xs text-neutral-700">{t('project.queue.keys')}</p>
              </div>
            ) : (
              <p className="text-sm text-neutral-700">{list === 'open' && !open.length && !pkg && !type && !q ? t('project.queue.done') : t('project.queue.none')}</p>
            )}
          </div>
        </>
      )}
    </section>
  )
}
