import { useState, type FormEvent } from 'react'
import type { Category, LibraryData } from '../../core/models'
import {
  categoryUsage,
  childCategories,
  createCategory,
  createSubjectArea,
  deleteCategory,
  renameCategory,
  subjectAreas,
  updateLibrary,
  updateSubjectArea,
} from '../../modules/requirements'
import { Button, ConfirmDialog, EmptyState, Panel, TextField } from '../components'
import { useI18n } from '../i18n/I18nContext'
import { routeHref } from '../routing'
import { useAuthor } from '../settings/author'
import { IssueList } from './parts'
import { useOps } from './useOps'

export function AuthorSettings() {
  const { t } = useI18n()
  const [author, setAuthor] = useAuthor()
  const [name, setName] = useState(author?.name ?? '')
  const [title, setTitle] = useState(author?.title ?? '')
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState(false)
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim() && !title.trim()) {
      setError(true)
      return
    }
    setError(false)
    setAuthor({ name: name.trim(), title: title.trim() })
    setSaved(true)
  }
  return (
    <Panel title={t('settings.author.title')}>
      <form onSubmit={submit} className="flex flex-col gap-3" noValidate>
        <p className="text-sm text-neutral-700">{t('settings.author.intro')}</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <TextField label={t('settings.author.name')} value={name} onChange={(e) => (setName(e.target.value), setSaved(false))} autoComplete="name" />
          <TextField
            label={t('settings.author.role')}
            value={title}
            onChange={(e) => (setTitle(e.target.value), setSaved(false))}
            autoComplete="organization-title"
          />
        </div>
        {error && (
          <p role="alert" className="text-xs font-medium text-red-700">
            {t('settings.author.required')}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" variant="primary">
            {t('settings.author.save')}
          </Button>
          <span className="text-xs text-neutral-700" aria-live="polite">
            {saved ? t('settings.saved') : !author ? t('settings.author.notSet') : ''}
          </span>
        </div>
      </form>
    </Panel>
  )
}

function LibrarySettings({ data }: { data: LibraryData }) {
  const { t } = useI18n()
  const { run, issues, busy } = useOps()
  const [name, setName] = useState(data.library.name)
  const [prefix, setPrefix] = useState(data.library.prefix)
  const [confirm, setConfirm] = useState(false)
  const [saved, setSaved] = useState(false)
  const prefixChanged = prefix.trim() !== data.library.prefix
  const dirty = name !== data.library.name || prefixChanged

  const save = async () => {
    setConfirm(false)
    const r = await run((d, ctx) => updateLibrary(d, { name, prefix: prefix.trim(), description: d.library.description }, ctx))
    setSaved(Boolean(r))
  }

  return (
    <Panel title={t('settings.library.title')}>
      <form
        className="flex flex-col gap-3"
        noValidate
        onSubmit={(e) => {
          e.preventDefault()
          if (prefixChanged) setConfirm(true)
          else void save()
        }}
      >
        <div className="grid gap-3 sm:grid-cols-[1fr_12rem]">
          <TextField label={t('settings.library.name')} value={name} onChange={(e) => (setName(e.target.value), setSaved(false))} />
          <TextField
            label={t('settings.library.prefix')}
            hint={t('settings.library.prefixHint')}
            value={prefix}
            maxLength={10}
            onChange={(e) => (setPrefix(e.target.value.toUpperCase()), setSaved(false))}
          />
        </div>
        <IssueList issues={issues} />
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" variant="primary" disabled={!dirty || busy}>
            {t('settings.save')}
          </Button>
          <span className="text-xs text-neutral-700" aria-live="polite">
            {saved && !dirty ? t('settings.saved') : ''}
          </span>
        </div>
      </form>
      <ConfirmDialog
        open={confirm}
        title={t('settings.library.prefixConfirmTitle')}
        confirmLabel={t('settings.library.prefixConfirm')}
        onCancel={() => setConfirm(false)}
        onConfirm={() => void save()}
      >
        <p>{t('settings.library.prefixConfirmText', { from: data.library.prefix, to: prefix.trim() })}</p>
      </ConfirmDialog>
    </Panel>
  )
}

function SubcategoryRow({ category, data }: { category: Category; data: LibraryData }) {
  const { t } = useI18n()
  const { run, issues } = useOps()
  const [name, setName] = useState(category.name)
  const used = categoryUsage(data, category.id)
  return (
    <li className="flex flex-col gap-1">
      <div className="flex flex-wrap items-end gap-2">
        <TextField className="min-w-[12rem] flex-1" label={t('settings.category.name')} value={name} onChange={(e) => setName(e.target.value)} />
        <Button size="md" disabled={name === category.name} onClick={() => run((d, ctx) => renameCategory(d, category.id, name, ctx))}>
          {t('settings.save')}
        </Button>
        <Button
          variant="ghost"
          disabled={used > 0}
          title={used > 0 ? t('settings.category.inUse', { count: used }) : undefined}
          onClick={() => run((d) => deleteCategory(d, category.id))}
        >
          {t('settings.delete')}
        </Button>
      </div>
      <IssueList issues={issues} />
    </li>
  )
}

function SubjectAreaCard({ area, data }: { area: Category; data: LibraryData }) {
  const { t, formatNumber } = useI18n()
  const { run, issues } = useOps()
  const sub = useOps()
  const [name, setName] = useState(area.name)
  const [prefix, setPrefix] = useState(area.subjectPrefix ?? '')
  const [newCat, setNewCat] = useState('')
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
    <li className="rounded border border-neutral-200 p-3">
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
          <Button type="submit" disabled={!dirty}>
            {t('settings.save')}
          </Button>
          <Button
            variant="ghost"
            disabled={!canDelete}
            title={!canDelete ? t('settings.subject.cannotDelete') : undefined}
            onClick={() => run((d) => deleteCategory(d, area.id))}
          >
            {t('settings.delete')}
          </Button>
        </div>
      </form>

      <div className="mt-3 border-t border-neutral-200 pt-3">
        <h3 className="mb-2 text-sm font-semibold text-neutral-800">{t('settings.category.title')}</h3>
        {children.length > 0 && (
          <ul className="mb-3 flex flex-col gap-2">
            {children.map((c) => (
              <SubcategoryRow key={c.id + c.lastChange} category={c} data={data} />
            ))}
          </ul>
        )}
        <form
          className="flex flex-wrap items-end gap-2"
          noValidate
          onSubmit={async (e) => {
            e.preventDefault()
            if (await sub.run((d, ctx) => createCategory(d, { name: newCat, parentId: area.id }, ctx))) setNewCat('')
          }}
        >
          <TextField className="min-w-0 flex-1" label={t('settings.category.new')} value={newCat} onChange={(e) => setNewCat(e.target.value)} />
          <Button type="submit">{t('settings.category.add')}</Button>
        </form>
        <IssueList issues={sub.issues} className="mt-2" />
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
    </li>
  )
}

function SubjectAreaSettings({ data }: { data: LibraryData }) {
  const { t } = useI18n()
  const { run, issues } = useOps()
  const [name, setName] = useState('')
  const [prefix, setPrefix] = useState('')
  const areas = subjectAreas(data)
  return (
    <Panel title={t('settings.subject.title')}>
      <p className="mb-3 text-sm text-neutral-700">{t('settings.subject.intro')}</p>
      {areas.length === 0 ? (
        <EmptyState description={t('settings.subject.empty')} className="mb-3" />
      ) : (
        <ul className="mb-4 flex flex-col gap-3">
          {areas.map((a) => (
            <SubjectAreaCard key={a.id + a.lastChange} area={a} data={data} />
          ))}
        </ul>
      )}
      <form
        className="flex flex-col gap-2 rounded border border-dashed border-neutral-300 p-3"
        noValidate
        onSubmit={async (e) => {
          e.preventDefault()
          if (await run((d, ctx) => createSubjectArea(d, { name, subjectPrefix: prefix.trim() }, ctx))) {
            setName('')
            setPrefix('')
          }
        }}
      >
        <h3 className="text-sm font-semibold text-neutral-800">{t('settings.subject.new')}</h3>
        <div className="grid gap-2 sm:grid-cols-[1fr_9rem]">
          <TextField label={t('settings.subject.name')} value={name} onChange={(e) => setName(e.target.value)} />
          <TextField
            label={t('settings.subject.prefix')}
            hint={t('settings.subject.prefixHint')}
            value={prefix}
            maxLength={10}
            onChange={(e) => setPrefix(e.target.value.toUpperCase())}
          />
        </div>
        <IssueList issues={issues} />
        <div>
          <Button type="submit" variant="primary">
            {t('settings.subject.add')}
          </Button>
        </div>
      </form>
    </Panel>
  )
}

export function LibrarySettingsSections({ data }: { data: LibraryData | undefined }) {
  const { t } = useI18n()
  if (!data)
    return (
      <EmptyState
        title={t('ui.settings.emptyTitle')}
        description={t('settings.noLibrary')}
        action={
          <a className="text-sm font-medium text-accent-700 underline underline-offset-2" href={routeHref({ view: 'library' })}>
            {t('action.backToLibrary')}
          </a>
        }
      />
    )
  return (
    <>
      <LibrarySettings key={data.library.lastChange} data={data} />
      <SubjectAreaSettings data={data} />
    </>
  )
}
