import { useEffect, useMemo, useState } from 'react'
import { deleteUnpublishedRequirement, publish, reviewQueue, subjectAreas, type ReviewKind } from '../../modules/requirements'
import { Button, ConfirmDialog, EmptyState, PageHeader, Panel, Select, TextField } from '../components'
import { useI18n } from '../i18n/I18nContext'
import { CommentDialog, IssueList } from '../requirements/parts'
import { VersionView } from '../requirements/RequirementDetail'
import { DisplayToggles } from '../requirements/Display'
import { useOps } from '../requirements/useOps'
import { routeHref } from '../routing'
import { useLibrary } from '../storage/LibraryContext'
import { storageKey } from '../../core/environment'

/** Draft IDs put on hold. Local to this browser; a new draft of the same requirement is not on hold. */
const HELD_KEY = storageKey('review.held')
function loadHeld(): Set<string> {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(HELD_KEY) ?? '[]')
    return new Set(Array.isArray(v) ? v.filter((s): s is string => typeof s === 'string') : [])
  } catch {
    return new Set()
  }
}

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
  const [held, setHeldState] = useState<Set<string>>(loadHeld)
  const [showHeld, setShowHeld] = useState(false)
  const [index, setIndex] = useState(0)
  const [dialog, setDialog] = useState<'publish' | 'delete'>()
  const [lastComment, setLastComment] = useState<string>()
  const [done, setDone] = useState(0)

  const all = useMemo(() => (data ? reviewQueue(data, { areaId: areaId || undefined, kind, query }) : []), [data, areaId, kind, query])
  const heldCount = all.filter(i => held.has(i.draft.id)).length
  const queue = useMemo(() => all.filter(i => held.has(i.draft.id) === showHeld), [all, held, showHeld])
  const pos = Math.min(index, Math.max(queue.length - 1, 0))
  const item = queue[pos]

  const setHeld = (next: Set<string>) => {
    // Drop IDs whose draft no longer exists (published or deleted).
    const live = new Set(data ? reviewQueue(data).map(i => i.draft.id) : [])
    const kept = new Set([...next].filter(id => live.has(id)))
    localStorage.setItem(HELD_KEY, JSON.stringify([...kept]))
    setHeldState(kept)
  }
  const toggleHold = () => {
    if (!item) return
    const next = new Set(held)
    if (next.has(item.draft.id)) next.delete(item.draft.id)
    else next.add(item.draft.id)
    setHeld(next)
    // The next item takes this position.
  }
  const next = () => setIndex(Math.min(pos + 1, queue.length - 1))
  const previous = () => setIndex(Math.max(pos - 1, 0))
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement
      if (dialog || e.ctrlKey || e.metaKey || e.altKey || el.closest('input, textarea, select, [contenteditable="true"]')) return
      if (!item) return
      const k = e.key.toLowerCase()
      if (k === 'p') { e.preventDefault(); setDialog('publish') }
      else if (k === 'n' || e.key === 'ArrowRight') { e.preventDefault(); next() }
      else if (k === 'b' || e.key === 'ArrowLeft') { e.preventDefault(); previous() }
      else if (k === 'h') { e.preventDefault(); toggleHold() }
      else if (k === 'e') { e.preventDefault(); window.location.hash = routeHref({ view: 'requirement', id: item.requirement.id }) }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const resetFilters = () => setIndex(0)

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

      <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label={t('review.list')} data-testid="review-lists">
        <Button aria-pressed={!showHeld} variant={showHeld ? undefined : 'primary'} onClick={() => { setShowHeld(false); setIndex(0) }}>{t('review.list.open', { n: all.length - heldCount })}</Button>
        <Button aria-pressed={showHeld} variant={showHeld ? 'primary' : undefined} onClick={() => { setShowHeld(true); setIndex(0) }}>{t('review.list.held', { n: heldCount })}</Button>
      </div>

      {!item ? (
        showHeld ? <EmptyState title={t('review.heldEmpty')} description={t('review.heldEmptyHint')} />
        : <EmptyState title={t('review.empty')} description={done ? t('review.doneCount', { n: done }) : heldCount ? t('review.heldRemaining', { n: heldCount }) : t('review.emptyHint')} />
      ) : (
        <Panel title={
          <span className="flex flex-wrap items-center gap-2" data-testid="review-progress">
            {t('review.progress', { n: pos + 1, total: queue.length })}
            <span className="text-xs font-normal text-neutral-700">{item.isNew ? t('review.kind.newOne') : t('review.kind.revisionOne', { code: item.requirement.code ?? '' })}</span>
            {held.has(item.draft.id) && <span className="text-xs font-normal text-amber-800">{t('review.onHold')}</span>}
          </span>
        }>
          <div className="flex flex-col gap-4" data-testid="review-item">
            <DisplayToggles />
            <VersionView version={item.draft} display origin={item.requirement.origin} />
            <IssueList issues={issues} />
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="primary" onClick={() => setDialog('publish')} disabled={busy}>{t('review.publish')} <kbd className="ml-1 text-xs opacity-75">P</kbd></Button>
              <a className="inline-flex h-9 items-center rounded border border-neutral-300 bg-white px-3.5 text-sm font-medium hover:bg-neutral-50" href={routeHref({ view: 'requirement', id: item.requirement.id })}>
                {t('review.edit')} <kbd className="ml-1 text-xs opacity-75">E</kbd>
              </a>
              <Button onClick={toggleHold} disabled={busy}>{showHeld ? t('review.release') : t('review.hold')} <kbd className="ml-1 text-xs opacity-75">H</kbd></Button>
              <Button onClick={previous} disabled={busy || pos === 0}>{t('review.previous')} <kbd className="ml-1 text-xs opacity-75">←</kbd></Button>
              <Button onClick={next} disabled={busy || pos >= queue.length - 1}>{t('review.next')} <kbd className="ml-1 text-xs opacity-75">→</kbd></Button>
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
