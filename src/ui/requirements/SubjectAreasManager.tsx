import { useMemo, useRef, useState, type FormEvent } from 'react'
import type { Category, LibraryData } from '../../core/models'
import {
  categoryUsage,
  childCategories,
  createCategory,
  createSubjectArea,
  deleteCategory,
  renameCategory,
  subjectAreas,
  updateSubjectArea,
} from '../../modules/requirements'
import { Button, ConfirmDialog, Dialog, EmptyState, TextField, cx } from '../components'
import { useI18n } from '../i18n/I18nContext'
import { IssueList } from './parts'
import { useOps } from './useOps'

/** All descendants of a category (any depth). */
function descendants(data: LibraryData, id: string): Category[] {
  const out: Category[] = []
  const walk = (pid: string) => {
    for (const c of childCategories(data, pid)) {
      out.push(c)
      walk(c.id)
    }
  }
  walk(id)
  return out
}

const byPrefix = (a: Category, b: Category) => (a.subjectPrefix ?? '').localeCompare(b.subjectPrefix ?? '', undefined, { numeric: true })

/**
 * Master–detail editor for subject areas and their category trees. Scales to many
 * subject areas: a searchable, scrollable list on the left and one area at a time on the right.
 */
export function SubjectAreasManager({ data }: { data: LibraryData }) {
  const { t, formatNumber } = useI18n()
  const areas = useMemo(() => [...subjectAreas(data)].sort(byPrefix), [data])
  const [query, setQuery] = useState('')
  const [selectedId, setSelectedId] = useState<string | undefined>(undefined)
  const [newOpen, setNewOpen] = useState(false)
  const detailRef = useRef<HTMLDivElement>(null)
  const selected = areas.find((a) => a.id === selectedId) ?? areas[0]

  const q = query.trim().toLocaleLowerCase()
  const visible = q
    ? areas.filter(
        (a) =>
          a.name.toLocaleLowerCase().includes(q) ||
          (a.subjectPrefix ?? '').toLocaleLowerCase().includes(q) ||
          descendants(data, a.id).some((c) => c.name.toLocaleLowerCase().includes(q)),
      )
    : areas

  const select = (id: string) => {
    setSelectedId(id)
    // On narrow screens the detail panel is below the list; bring it into view.
    if (typeof window !== 'undefined' && window.matchMedia?.('(max-width: 1023px)').matches)
      detailRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(16rem,22rem)_1fr]">
      <section className="min-w-0 rounded border border-neutral-200 bg-white" aria-labelledby="areas-list-title">
        <div className="flex items-center justify-between gap-2 border-b border-neutral-200 px-3 py-2">
          <h2 id="areas-list-title" className="text-sm font-semibold text-neutral-800">
            {t('settings.subject.listTitle', { count: formatNumber(areas.length) })}
          </h2>
          <Button size="sm" variant="primary" onClick={() => setNewOpen(true)}>
            {t('settings.subject.new')}
          </Button>
        </div>
        <div className="p-3">
          <TextField label={t('settings.subject.search')} type="search" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
        {areas.length === 0 ? (
          <EmptyState description={t('settings.subject.empty')} className="m-3 mt-0" />
        ) : visible.length === 0 ? (
          <p className="px-3 pb-3 text-sm text-neutral-700">{t('settings.subject.noMatch')}</p>
        ) : (
          <ul className="max-h-[60vh] overflow-y-auto border-t border-neutral-200" aria-label={t('settings.subject.title')}>
            {visible.map((a) => {
              const active = a.id === selected?.id
              return (
                <li key={a.id} className="border-b border-neutral-100 last:border-b-0">
                  <button
                    type="button"
                    aria-current={active ? 'true' : undefined}
                    aria-label={`${a.subjectPrefix} – ${a.name}`}
                    onClick={() => select(a.id)}
                    className={cx(
                      'grid w-full grid-cols-[4.5rem_1fr] gap-x-2 px-3 py-2 text-left hover:bg-neutral-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent-700',
                      active && 'bg-accent-50 hover:bg-accent-50',
                    )}
                  >
                    <span className="font-mono text-sm break-all text-neutral-900">{a.subjectPrefix}</span>
                    <span className="min-w-0">
                      <span className={cx('block text-sm break-words', active ? 'font-semibold text-accent-800' : 'text-neutral-900')}>{a.name}</span>
                      <span className="block text-xs text-neutral-700">
                        {t('settings.subject.summary', {
                          categories: formatNumber(descendants(data, a.id).length),
                          requirements: formatNumber(categoryUsage(data, a.id)),
                        })}
                      </span>
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </section>

      <div ref={detailRef} className="min-w-0 scroll-mt-4">
        {selected ? (
          <SubjectAreaDetail key={selected.id + selected.lastChange} area={selected} data={data} onDeleted={() => setSelectedId(undefined)} />
        ) : (
          <EmptyState description={t('settings.subject.select')} />
        )}
      </div>

      <NewSubjectAreaDialog open={newOpen} onClose={() => setNewOpen(false)} onCreated={(id) => setSelectedId(id)} />
    </div>
  )
}

function NewSubjectAreaDialog({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: (id: string) => void }) {
  const { t } = useI18n()
  const { run, issues, clearIssues, busy } = useOps()
  const [name, setName] = useState('')
  const [prefix, setPrefix] = useState('')
  const close = () => {
    setName('')
    setPrefix('')
    clearIssues()
    onClose()
  }
  const submit = async (e?: FormEvent) => {
    e?.preventDefault()
    if (busy) return
    const r = await run((d, ctx) => createSubjectArea(d, { name, subjectPrefix: prefix.trim() }, ctx))
    if (r) {
      onCreated(r.category.id)
      close()
    }
  }
  return (
    <Dialog
      open={open}
      onClose={close}
      title={t('settings.subject.new')}
      footer={
        <>
          <Button onClick={close}>{t('action.cancel')}</Button>
          <Button variant="primary" onClick={() => void submit()} disabled={busy}>
            {t('settings.subject.add')}
          </Button>
        </>
      }
    >
      <form className="flex flex-col gap-3" noValidate onSubmit={submit}>
        <TextField label={t('settings.subject.name')} hint={t('settings.subject.nameRules')} value={name} onChange={(e) => setName(e.target.value)} />
        <TextField
          label={t('settings.subject.prefix')}
          hint={t('settings.subject.prefixRules')}
          value={prefix}
          maxLength={10}
          onChange={(e) => setPrefix(e.target.value.toUpperCase())}
        />
        <IssueList issues={issues} />
        {/* Enter submits */}
        <button type="submit" hidden />
      </form>
    </Dialog>
  )
}

function SubjectAreaDetail({ area, data, onDeleted }: { area: Category; data: LibraryData; onDeleted: () => void }) {
  const { t, formatNumber } = useI18n()
  const { run, issues, busy } = useOps()
  const [name, setName] = useState(area.name)
  const [prefix, setPrefix] = useState(area.subjectPrefix ?? '')
  const [confirm, setConfirm] = useState(false)
  const children = childCategories(data, area.id)
  const used = categoryUsage(data, area.id)
  const prefixChanged = prefix.trim() !== area.subjectPrefix
  const dirty = name !== area.name || prefixChanged
  const canDelete = used === 0 && children.length === 0 && (area.nextSequenceNumber ?? 1) === 1

  const save = () => {
    setConfirm(false)
    void run((d, ctx) => updateSubjectArea(d, area.id, { name, subjectPrefix: prefix.trim(), description: area.description }, ctx))
  }

  return (
    <section className="rounded border border-neutral-200 bg-white" aria-labelledby="area-detail-title">
      <h2 id="area-detail-title" className="border-b border-neutral-200 px-3 py-2 text-sm font-semibold text-neutral-800">
        <span className="font-mono">{area.subjectPrefix}</span> – {area.name}
      </h2>
      <div className="flex flex-col gap-4 p-3">
        <form
          className="flex flex-col gap-2"
          noValidate
          onSubmit={(e) => {
            e.preventDefault()
            if (prefixChanged && (area.nextSequenceNumber ?? 1) > 1) setConfirm(true)
            else save()
          }}
        >
          <div className="grid gap-2 sm:grid-cols-[1fr_9rem]">
            <TextField label={t('settings.subject.name')} value={name} onChange={(e) => setName(e.target.value)} />
            <TextField label={t('settings.subject.prefix')} value={prefix} maxLength={10} onChange={(e) => setPrefix(e.target.value.toUpperCase())} />
          </div>
          <p className="text-xs text-neutral-700">
            {t('settings.subject.stats', { next: formatNumber(area.nextSequenceNumber ?? 1), count: formatNumber(used) })}
          </p>
          <IssueList issues={issues} />
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={!dirty || busy}>
              {t('settings.save')}
            </Button>
            <Button
              variant="ghost"
              disabled={!canDelete || busy}
              title={!canDelete ? t('settings.subject.cannotDelete') : undefined}
              onClick={async () => {
                if (await run((d) => deleteCategory(d, area.id))) onDeleted()
              }}
            >
              {t('settings.delete')}
            </Button>
          </div>
        </form>

        <div className="border-t border-neutral-200 pt-3">
          <h3 className="mb-2 text-sm font-semibold text-neutral-800">{t('settings.category.title')}</h3>
          <CategoryTree data={data} parentId={area.id} />
          <AddCategoryForm parentId={area.id} label={t('settings.category.new')} />
        </div>
      </div>
      <ConfirmDialog
        open={confirm}
        title={t('settings.subject.prefixConfirmTitle')}
        confirmLabel={t('settings.library.prefixConfirm')}
        onCancel={() => setConfirm(false)}
        onConfirm={save}
      >
        <p>{t('settings.subject.prefixConfirmText', { from: area.subjectPrefix, to: prefix.trim() })}</p>
      </ConfirmDialog>
    </section>
  )
}

function AddCategoryForm({ parentId, label, onDone, autoFocus }: { parentId: string; label: string; onDone?: () => void; autoFocus?: boolean }) {
  const { t } = useI18n()
  const { run, issues, busy } = useOps()
  const [name, setName] = useState('')
  return (
    <form
      className="mt-2"
      noValidate
      onSubmit={async (e) => {
        e.preventDefault()
        if (busy) return
        if (await run((d, ctx) => createCategory(d, { name, parentId }, ctx))) {
          setName('')
          onDone?.()
        }
      }}
    >
      <div className="flex flex-wrap items-end gap-2">
        <TextField className="min-w-0 flex-1" label={label} value={name} onChange={(e) => setName(e.target.value)} autoFocus={autoFocus} />
        <Button type="submit" disabled={busy}>
          {t('settings.category.add')}
        </Button>
        {onDone && (
          <Button variant="ghost" onClick={onDone}>
            {t('action.cancel')}
          </Button>
        )}
      </div>
      <IssueList issues={issues} className="mt-1" />
    </form>
  )
}

function CategoryTree({ data, parentId, depth = 0 }: { data: LibraryData; parentId: string; depth?: number }) {
  const { t } = useI18n()
  const items = childCategories(data, parentId)
  if (items.length === 0) return depth === 0 ? <p className="text-sm text-neutral-700">{t('settings.category.none')}</p> : null
  return (
    <ul className={cx('flex flex-col', depth > 0 && 'ml-4 border-l border-neutral-200 pl-2')} role={depth === 0 ? 'tree' : 'group'} aria-label={depth === 0 ? t('settings.category.title') : undefined}>
      {items.map((c) => (
        <CategoryNode key={c.id + c.lastChange} category={c} data={data} depth={depth} />
      ))}
    </ul>
  )
}

function CategoryNode({ category, data, depth }: { category: Category; data: LibraryData; depth: number }) {
  const { t, formatNumber } = useI18n()
  const { run, issues, busy } = useOps()
  const kids = childCategories(data, category.id)
  const [open, setOpen] = useState(depth === 0 && kids.length <= 8)
  const [mode, setMode] = useState<'view' | 'rename' | 'add'>('view')
  const [actions, setActions] = useState(false)
  const [name, setName] = useState(category.name)
  const used = categoryUsage(data, category.id)
  const canDelete = used === 0 && kids.length === 0

  return (
    <li role="treeitem" aria-expanded={kids.length ? open : undefined} aria-label={category.name} className="py-0.5">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded px-1 py-1 hover:bg-neutral-50">
        {kids.length > 0 ? (
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            aria-label={open ? t('settings.category.collapse', { name: category.name }) : t('settings.category.expand', { name: category.name })}
            className="inline-flex size-6 items-center justify-center rounded text-neutral-700 hover:bg-neutral-200 focus-visible:outline-2 focus-visible:outline-accent-700"
          >
            <span aria-hidden="true">{open ? '▾' : '▸'}</span>
          </button>
        ) : (
          <span className="inline-block size-6" aria-hidden="true" />
        )}
        {mode === 'rename' ? (
          <form
            className="flex min-w-0 flex-1 flex-wrap items-end gap-2"
            noValidate
            onSubmit={async (e) => {
              e.preventDefault()
              if (await run((d, ctx) => renameCategory(d, category.id, name, ctx))) setMode('view')
            }}
          >
            <TextField className="min-w-[10rem] flex-1" label={t('settings.category.name')} value={name} onChange={(e) => setName(e.target.value)} autoFocus />
            <Button type="submit" size="sm" disabled={busy || name === category.name}>
              {t('settings.save')}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => (setName(category.name), setMode('view'))}>
              {t('action.cancel')}
            </Button>
          </form>
        ) : (
          <>
            <span className="min-w-0 flex-1 text-sm break-words text-neutral-900">
              {category.name}
              <span className="ml-2 text-xs text-neutral-700">
                {kids.length > 0 && t('settings.category.childCount', { count: formatNumber(kids.length) }) + ' · '}
                {t('settings.category.usage', { count: formatNumber(used) })}
              </span>
            </span>
            <Button
              size="sm"
              variant="ghost"
              aria-expanded={actions}
              aria-label={t('settings.category.actions', { name: category.name })}
              onClick={() => setActions((a) => !a)}
            >
              <span aria-hidden="true">⋯</span>
            </Button>
            {actions && (
              <span className="flex w-full flex-wrap gap-1 pl-8">
                <Button size="sm" onClick={() => (setMode('add'), setOpen(true), setActions(false))}>
                  {t('settings.category.addChild')}
                </Button>
                <Button size="sm" onClick={() => (setMode('rename'), setActions(false))}>
                  {t('settings.category.rename')}
                </Button>
                {canDelete && (
                  <Button size="sm" variant="danger" disabled={busy} onClick={() => run((d) => deleteCategory(d, category.id))}>
                    {t('settings.delete')}
                  </Button>
                )}
                {!canDelete && <span className="self-center text-xs text-neutral-700">{t('settings.category.cannotDelete')}</span>}
              </span>
            )}
          </>
        )}
      </div>
      <IssueList issues={issues} className="ml-8" />
      {mode === 'add' && (
        <div className="ml-8">
          <AddCategoryForm parentId={category.id} label={t('settings.category.newChild', { name: category.name })} onDone={() => setMode('view')} autoFocus />
        </div>
      )}
      {open && <CategoryTree data={data} parentId={category.id} depth={depth + 1} />}
    </li>
  )
}
