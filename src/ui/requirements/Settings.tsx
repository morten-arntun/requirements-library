import { useState, type FormEvent } from 'react'
import type { LibraryData } from '../../core/models'
import { updateLibrary } from '../../modules/requirements'
import { Button, ConfirmDialog, EmptyState, Panel, TextField } from '../components'
import { useI18n } from '../i18n/I18nContext'
import { routeHref } from '../routing'
import { useAuthor } from '../settings/author'
import { IssueList } from './parts'
import { SubjectAreasManager } from './SubjectAreasManager'
import { useOps } from './useOps'
import { DEMO_ENABLED, storageNamespace } from '../../core/environment'
import { useRepository } from '../storage/RepositoryContext'
import { useLibrary } from '../storage/LibraryContext'

/** Preview and dev only: load the demo library or delete this namespace's data (IndexedDB and local storage), never production's. */
export function PreviewReset() {
  const { t } = useI18n()
  const { repository } = useRepository()
  const { replaceAll } = useLibrary()
  const [author, setAuthor] = useAuthor()
  const [open, setOpen] = useState<'reset' | 'demo' | null>(null)
  const [busy, setBusy] = useState(false)
  if (!DEMO_ENABLED) return null
  const reset = async () => {
    await repository.clear()
    const prefix = storageNamespace() + '.'
    for (const k of Object.keys(localStorage)) if (k.startsWith(prefix)) localStorage.removeItem(k)
    location.reload()
  }
  const loadDemo = async () => {
    setBusy(true)
    try {
      const { buildDemoLibrary, DEMO_AUTHOR } = await import('../../demo/demoLibrary')
      await replaceAll(buildDemoLibrary())
      if (!author) setAuthor(DEMO_AUTHOR)
    } finally {
      setBusy(false)
      setOpen(null)
    }
  }
  return (
    <>
      <div className="flex flex-wrap gap-2 rounded border border-amber-400 bg-amber-50 p-3" data-testid="preview-reset">
        <Button onClick={() => setOpen('demo')} disabled={busy}>{t('demo.load')}</Button>
        <Button variant="danger" onClick={() => setOpen('reset')}>{t('demo.reset')}</Button>
      </div>
      <ConfirmDialog open={open === 'demo'} title={t('demo.replaceTitle')} confirmVariant="danger" confirmLabel={t('demo.replaceConfirm')} onCancel={() => setOpen(null)} onConfirm={() => void loadDemo()}>
        {t('demo.replaceBody')}
      </ConfirmDialog>
      <ConfirmDialog open={open === 'reset'} title={t('demo.resetTitle')} confirmVariant="danger" confirmLabel={t('demo.resetConfirm')} onCancel={() => setOpen(null)} onConfirm={() => void reset()}>
        {t('demo.resetBody')}
      </ConfirmDialog>
    </>
  )
}
import { GENERATOR, SCHEMA_VERSION } from '../../core/models'
import { formatHistory } from '../../import-export/formatCatalogue'
import { SUPPORTED_FORMATS } from '../../import-export/migrate'
import { FormatNotes } from '../import-export/FormatNotes'

/** Application version, file formats and full schema history from the offline catalogue. */
export function FormatSettings() {
  const { t } = useI18n()
  return (
    <Panel title={t('format.settings.title')}>
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 text-sm" data-testid="format-settings">
        <dt className="text-neutral-700">{t('format.settings.appVersion')}</dt>
        <dd className="font-medium">{GENERATOR.version}</dd>
        <dt className="text-neutral-700">{t('format.settings.current')}</dt>
        <dd className="font-medium">{SCHEMA_VERSION}</dd>
        <dt className="text-neutral-700">{t('format.settings.supported')}</dt>
        <dd className="font-medium">{SUPPORTED_FORMATS.join(', ')}</dd>
      </dl>
      <h3 className="mt-3 text-sm font-semibold">{t('format.settings.history')}</h3>
      <div className="text-sm">
        <FormatNotes entries={formatHistory()} testId="format-history" />
      </div>
    </Panel>
  )
}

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

export function LibrarySettings({ data }: { data: LibraryData }) {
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
      <SubjectAreasManager data={data} />
    </>
  )
}
