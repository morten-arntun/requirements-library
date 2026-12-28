import { useMemo, useState } from 'react'
import type { Author, LibraryData, ProjectBaseline, ReviewItem } from '../../core/models'
import type { ValidationIssue } from '../../core/validation/schemaValidator'
import { CHANGE_TYPES, reviewProgress, type ProjectResult } from '../../modules/projects'
import { Button, cx, Select } from '../components'
import { useI18n } from '../i18n/I18nContext'
import { DecisionForm, DecisionSummary, ItemComparison, ItemHeader } from './ReviewItemDetail'
import { ChangeTypeBadge, DecisionBadge } from './shared'

type Filter = 'all' | 'open' | 'decided'

/** Items shown in the list at first; the rest via «Vis flere». */
const ITEM_PAGE_SIZE = 150

const typeOrder = [...CHANGE_TYPES, 'deviationOnly']

/** Change review of a draft baseline: item list, comparison and decision. */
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
  const [filter, setFilter] = useState<Filter>('all')
  const [limit, setLimit] = useState(ITEM_PAGE_SIZE)
  const reqs = useMemo(() => new Map(data.requirements.map((r) => [r.id, r])), [data.requirements])
  const versions = useMemo(() => new Map(data.requirementVersions.map((v) => [v.id, v])), [data.requirementVersions])
  const items = useMemo(
    () =>
      [...draft.items].sort(
        (a, b) =>
          typeOrder.indexOf(a.type) - typeOrder.indexOf(b.type) || (reqs.get(a.requirementId)?.code ?? '').localeCompare(reqs.get(b.requirementId)?.code ?? ''),
      ),
    [draft.items, reqs],
  )
  const visible = items.filter((i) => (filter === 'all' ? true : filter === 'open' ? !i.decision : Boolean(i.decision)))
  const { decided, total } = reviewProgress(draft)
  const selected: ReviewItem | undefined = draft.items.find((i) => i.id === selectedId) ?? visible[0]
  const prevVersion = selected && previous?.entries.find((e) => e.requirementId === selected.requirementId)?.requirementVersionId

  const nextOpen = (afterId: string) => {
    const i = items.findIndex((x) => x.id === afterId)
    const rest = [...items.slice(i + 1), ...items.slice(0, i)]
    return rest.find((x) => !x.decision && x.id !== afterId)
  }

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
        <div className="grid min-w-0 lg:grid-cols-[minmax(16rem,22rem)_minmax(0,1fr)]">
          <div className="min-w-0 border-b border-neutral-200 lg:border-r lg:border-b-0">
            <div className="border-b border-neutral-100 px-3 py-2">
              <Select
                inline
                label={t('project.review.filter')}
                value={filter}
                onChange={(e) => setFilter(e.target.value as Filter)}
                options={[
                  { value: 'all', label: t('project.review.filterAll', { count: total }) },
                  { value: 'open', label: t('project.review.filterOpen', { count: total - decided }) },
                  { value: 'decided', label: t('project.review.filterDecided', { count: decided }) },
                ]}
              />
            </div>
            <ul aria-label={t('project.review.items')} className="max-h-72 overflow-y-auto lg:max-h-[36rem]">
              {visible.slice(0, limit).map((it) => {
                const v = versions.get(it.toVersionId ?? it.fromVersionId ?? draft.entries.find((e) => e.requirementId === it.requirementId)?.requirementVersionId ?? '')
                const active = selected?.id === it.id
                return (
                  <li key={it.id} className="border-b border-neutral-100 last:border-0">
                    <button
                      type="button"
                      aria-current={active ? 'true' : undefined}
                      onClick={() => onSelect(it.id)}
                      className={cx(
                        'flex w-full flex-col gap-0.5 px-3 py-1.5 text-left text-sm',
                        active ? 'bg-accent-50 shadow-[inset_3px_0_0_var(--color-accent-700)]' : 'hover:bg-neutral-50',
                      )}
                    >
                      <span className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono text-xs font-medium text-neutral-800">{reqs.get(it.requirementId)?.code}</span>
                        <ChangeTypeBadge type={it.type} />
                        <DecisionBadge item={it} />
                      </span>
                      <span className="line-clamp-1 break-all text-neutral-900 [word-break:break-word]">{v?.title}</span>
                    </button>
                  </li>
                )
              })}
              {visible.length === 0 && <li className="px-3 py-2 text-sm text-neutral-700">{t('project.review.noneInFilter')}</li>}
            </ul>
            {visible.length > limit && (
              <div className="border-t border-neutral-100 px-3 py-2">
                <Button size="sm" onClick={() => setLimit((l) => l + ITEM_PAGE_SIZE)}>
                  {t('project.entries.showMore')}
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
                    const next = nextOpen(selected.id)
                    if (next) onSelect(next.id)
                  }}
                />
              </div>
            ) : (
              <p className="text-sm text-neutral-700">{t('project.review.select')}</p>
            )}
          </div>
        </div>
      )}
    </section>
  )
}
