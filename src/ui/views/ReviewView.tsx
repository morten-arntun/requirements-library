import { useEffect, useMemo, useState } from 'react'
import { deleteUnpublishedRequirement, publish, reviewQueue, subjectAreas, type ReviewKind } from '../../modules/requirements'
import { Button, ConfirmDialog, EmptyState, PageHeader, Panel, Select, TextField } from '../components'
import { useI18n } from '../i18n/I18nContext'
import { CommentDialog, IssueList } from '../requirements/parts'
import { VersionView } from '../requirements/RequirementDetail'
import { useOps } from '../requirements/useOps'
import { routeHref } from '../routing'
import { useLibrary } from '../storage/LibraryContext'

/**
 * «Gjennomgang»: step through drafts one at a time. Publishing still needs a comment
 * per requirement; the last comment is offered again to speed up batches.
 */
export function ReviewView() {
  const { t } = useI18n()
  const { data, loading } = useLibrary()
  const { run, issues, busy } = useOps()
  const [areaId, setAreaId] = useState('')
  const [kind, setKind] = useState<ReviewKind>('all')
  const [query, setQuery] = useState('')
  const [skipped, setSkipped] = useState<Set<string>>(new Set())
  const [index, setIndex] = useState(0)
  const [dialog, setDialog] = useState<'publish' | 'delete'>()
  const [lastComment, setLastComment] = useState<string>()
  const [done, setDone] = useState(0)

  const all = useMemo(() => (data ? reviewQueue(data, { areaId: areaId || undefined, kind, query }) : []), [data, areaId, kind, query])
  const queue = useMemo(() => [...all.filter(i => !skipped.has(i.requirement.id)), ...all.filter(i => skipped.has(i.requirement.id))], [all, skipped])
  const pos = Math.min(index, Math.max(queue.length - 1, 0))
  const item = queue[pos]

  const skip = () => {
    if (!item) return
    setSkipped(s => new Set(s).add(item.requirement.id))
    // Skipped items move to the end; the next item takes this position.
  }
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement
      if (dialog || e.ctrlKey || e.metaKey || e.altKey || el.closest('input, textarea, select, [contenteditable="true"]')) return
      if (!item) return
      const k = e.key.toLowerCase()
      if (k === 'p') { e.preventDefault(); setDialog('publish') }
      else if (k === 'n' || e.key === 'ArrowRight') { e.preventDefault(); skip() }
      else if (k === 'b' || e.key === 'ArrowLeft') { e.preventDefault(); setIndex(Math.max(pos - 1, 0)) }
      else if (k === 'e') { e.preventDefault(); window.location.hash = routeHref({ view: 'requirement', id: item.requirement.id }) }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const resetFilters = () => { setSkipped(new Set()); setIndex(0) }

  if (loading) return <p className="text-sm text-neutral-700">{t('ui.loading')}</p>
  if (!data) return <EmptyState title={t('review.title')} description={t('settings.noLibrary')} />
  const areas = subjectAreas(data)

  return (
    <>
      <PageHeader title={t('review.title')} intro={t('review.intro')} />
      <div className="mb-4 grid gap-3 sm:grid-cols-[1fr_1fr_2fr]" data-testid="review-filters">
        <Select label={t('review.filter.area')} value={areaId} onChange={e => { setAreaId(e.target.value); resetFilters() }}
          options={[{ value: '', label: t('review.filter.allAreas') }, ...areas.map(a => ({ value: a.id, label: `${a.subjectPrefix} – ${a.name}` }))]} />
        <Select label={t('review.filter.kind')} value={kind} onChange={e => { setKind(e.target.value as ReviewKind); resetFilters() }}
          options={[{ value: 'all', label: t('review.kind.all') }, { value: 'new', label: t('review.kind.new') }, { value: 'revision', label: t('review.kind.revision') }]} />
        <TextField label={t('review.filter.query')} hint={t('review.filter.queryHint')} value={query} onChange={e => { setQuery(e.target.value); resetFilters() }} />
      </div>

      {!item ? (
        <EmptyState title={t('review.empty')} description={done ? t('review.doneCount', { n: done }) : t('review.emptyHint')} />
      ) : (
        <Panel title={
          <span className="flex flex-wrap items-center gap-2" data-testid="review-progress">
            {t('review.progress', { n: pos + 1, total: queue.length })}
            <span className="text-xs font-normal text-neutral-700">{item.isNew ? t('review.kind.newOne') : t('review.kind.revisionOne', { code: item.requirement.code ?? '' })}</span>
            {skipped.has(item.requirement.id) && <span className="text-xs font-normal text-amber-800">{t('review.skipped')}</span>}
          </span>
        }>
          <div className="flex flex-col gap-4" data-testid="review-item">
            <VersionView version={item.draft} />
            <IssueList issues={issues} />
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="primary" onClick={() => setDialog('publish')} disabled={busy}>{t('review.publish')} <kbd className="ml-1 text-xs opacity-75">P</kbd></Button>
              <a className="inline-flex h-9 items-center rounded border border-neutral-300 bg-white px-3.5 text-sm font-medium hover:bg-neutral-50" href={routeHref({ view: 'requirement', id: item.requirement.id })}>
                {t('review.edit')} <kbd className="ml-1 text-xs opacity-75">E</kbd>
              </a>
              <Button onClick={skip} disabled={busy || queue.length < 2}>{t('review.skip')} <kbd className="ml-1 text-xs opacity-75">N</kbd></Button>
              <Button onClick={() => setIndex(Math.max(pos - 1, 0))} disabled={busy || pos === 0}>{t('review.previous')} <kbd className="ml-1 text-xs opacity-75">B</kbd></Button>
              {item.isNew && <Button variant="danger" onClick={() => setDialog('delete')} disabled={busy}>{t('review.delete')}</Button>}
            </div>
            <p className="text-xs text-neutral-700">{t('review.keys')}</p>
          </div>
        </Panel>
      )}

      {item && (
        <CommentDialog
          key={item.draft.id}
          open={dialog === 'publish'}
          title={t('req.publish.title')}
          description={item.isNew ? t('req.publish.descriptionFirst') : t('req.publish.descriptionRevision')}
          label={t('req.field.revisionComment')}
          initialComment={lastComment ?? (item.isNew ? t('req.publish.firstComment') : '')}
          confirmLabel={t('req.action.publish')}
          issues={issues}
          busy={busy}
          onCancel={() => setDialog(undefined)}
          onConfirm={async (c) => {
            const r = await run((d, ctx) => publish(d, item.requirement.id, c, ctx))
            if (r) { setLastComment(c); setDone(n => n + 1); setDialog(undefined) }
          }}
        />
      )}
      <ConfirmDialog open={dialog === 'delete' && !!item} title={t('review.deleteTitle')} confirmVariant="danger" confirmLabel={t('review.delete')}
        onCancel={() => setDialog(undefined)}
        onConfirm={async () => {
          if (item) await run((d) => deleteUnpublishedRequirement(d, item.requirement.id))
          setDialog(undefined)
        }}>
        {t('review.deleteBody', { title: item?.draft.title ?? '' })}
      </ConfirmDialog>
    </>
  )
}
