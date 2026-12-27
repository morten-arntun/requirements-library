import { useEffect, useState, type ReactNode } from 'react'
import type { LibraryData, Requirement, RequirementVersion } from '../../core/models'
import { formatDate } from '../../core/time'
import {
  activeDraft,
  changeClassification,
  childCategories,
  createRevision,
  currentPublishedVersion,
  deleteUnpublishedRequirement,
  discardDraft,
  editDraft,
  lifecycleStatus,
  publish,
  reactivate,
  subjectAreas,
  versionsOf,
  withdraw,
  type Obligation,
} from '../../modules/requirements'
import { Badge, Button, ConfirmDialog, ObligationBadge, PageHeader, Panel, Select, StatusBadge, TextField } from '../components'
import { useI18n } from '../i18n/I18nContext'
import { navigate } from '../routing'
import { ComparePanel } from './Compare'
import { authorLabel } from './format'
import { AuthorNotice, CommentDialog, IssueList, PlainText, SourceReference, TextArea } from './parts'
import { useAuthorGate } from './useAuthorGate'
import { useOps } from './useOps'

type DialogName = 'publish' | 'withdraw' | 'reactivate' | 'discard' | 'delete' | undefined

function Meta({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-medium text-neutral-700">{label}</dt>
      <dd className="text-sm text-neutral-900">{children}</dd>
    </div>
  )
}

function VersionView({ version }: { version: RequirementVersion }) {
  const { t } = useI18n()
  return (
    <div className="flex flex-col gap-3">
      <h3 className="text-base font-semibold break-words text-neutral-900">{version.title}</h3>
      <PlainText text={version.text} className="text-sm leading-relaxed text-neutral-900" />
      <dl className="grid gap-3 border-t border-neutral-200 pt-3 sm:grid-cols-2">
        <Meta label={t('req.field.obligation')}>
          <ObligationBadge obligation={version.obligation} />
        </Meta>
        <Meta label={t('req.field.sourceReference')}>
          <SourceReference value={version.sourceReference} />
        </Meta>
        <Meta label={t('req.field.version')}>{t('req.history.version', { n: version.versionNumber })}</Meta>
        {version.publishedAt && <Meta label={t('req.field.publishedAt')}>{formatDate(version.publishedAt)}</Meta>}
        <Meta label={t('req.field.author')}>{authorLabel(version.author)}</Meta>
        {version.revisionComment && (
          <Meta label={t('req.field.revisionComment')}>
            <PlainText text={version.revisionComment} />
          </Meta>
        )}
      </dl>
    </div>
  )
}

function DraftEditor({
  requirement,
  draft,
  onDirtyChange,
}: {
  requirement: Requirement
  draft: RequirementVersion
  onDirtyChange?: (dirty: boolean) => void
}) {
  const { t } = useI18n()
  const { run, issues, busy } = useOps()
  const [title, setTitle] = useState(draft.title)
  const [text, setText] = useState(draft.text)
  const [obligation, setObligation] = useState<Obligation>(draft.obligation)
  const [source, setSource] = useState(draft.sourceReference ?? '')
  const [saved, setSaved] = useState(false)

  const dirty =
    title !== draft.title || text !== draft.text || obligation !== draft.obligation || source !== (draft.sourceReference ?? '')

  // Unsaved draft edits live only in memory: ask the browser to warn before the tab is closed or reloaded.
  useEffect(() => {
    onDirtyChange?.(dirty)
    if (!dirty) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => {
      window.removeEventListener('beforeunload', warn)
      onDirtyChange?.(false)
    }
  }, [dirty, onDirtyChange])

  const save = async () => {
    const r = await run((d, ctx) => editDraft(d, requirement.id, { title, text, obligation, sourceReference: source }, ctx))
    setSaved(Boolean(r))
  }

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault()
        void save()
      }}
    >
      <TextField label={t('req.field.title')} value={title} onChange={(e) => (setTitle(e.target.value), setSaved(false))} required />
      <TextArea label={t('req.field.text')} hint={t('req.field.textHint')} value={text} onChange={(e) => (setText(e.target.value), setSaved(false))} rows={8} required />
      <div className="grid gap-3 sm:grid-cols-[12rem_1fr]">
        <Select
          label={t('req.field.obligation')}
          value={obligation}
          onChange={(e) => (setObligation(e.target.value as Obligation), setSaved(false))}
          options={[
            { value: 'shall', label: t('obligation.shall') },
            { value: 'should', label: t('obligation.should') },
          ]}
        />
        <TextField
          label={t('req.field.sourceReference')}
          hint={t('req.field.sourceReferenceHint')}
          value={source}
          onChange={(e) => (setSource(e.target.value), setSaved(false))}
        />
      </div>
      <IssueList issues={issues} />
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" variant="primary" disabled={busy || !dirty}>
          {t('req.action.saveDraft')}
        </Button>
        <span className="text-xs text-neutral-700" aria-live="polite">
          {dirty ? t('req.draft.unsaved') : saved ? t('req.draft.saved') : t('req.draft.lastChange', { date: formatDate(draft.lastChange) })}
        </span>
      </div>
    </form>
  )
}

function ClassificationPanel({ data, requirement }: { data: LibraryData; requirement: Requirement }) {
  const { t } = useI18n()
  const { run, issues, busy } = useOps()
  const [areaId, setAreaId] = useState(requirement.primarySubjectAreaId)
  const [cats, setCats] = useState<string[]>(requirement.categoryIds ?? [])
  const areas = subjectAreas(data)
  const dirty = areaId !== requirement.primarySubjectAreaId || [...cats].sort().join() !== (requirement.categoryIds ?? []).join()
  const toggle = (id: string) => setCats((c) => (c.includes(id) ? c.filter((x) => x !== id) : [...c, id]))
  const allCats = areas.flatMap((a) => childCategories(data, a.id).map((c) => ({ ...c, areaName: a.name })))

  return (
    <Panel title={t('req.classification.title')}>
      <div className="flex flex-col gap-3">
        <Select
          label={t('req.field.subjectArea')}
          value={areaId}
          onChange={(e) => setAreaId(e.target.value)}
          options={areas.map((a) => ({ value: a.id, label: `${a.subjectPrefix} – ${a.name}` }))}
        />
        {requirement.code && <p className="text-xs text-neutral-700">{t('req.classification.codeKept', { code: requirement.code })}</p>}
        <fieldset>
          <legend className="text-sm font-medium text-neutral-800">{t('req.field.categories')}</legend>
          {allCats.length === 0 ? (
            <p className="text-sm text-neutral-700">{t('req.classification.noCategories')}</p>
          ) : (
            <ul className="mt-1 flex flex-col gap-1">
              {allCats.map((c) => (
                <li key={c.id}>
                  <label className="flex items-start gap-2 text-sm">
                    <input type="checkbox" className="mt-0.5 size-4 accent-accent-700" checked={cats.includes(c.id)} onChange={() => toggle(c.id)} />
                    <span className="break-words">
                      {c.areaName} / {c.name}
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          )}
        </fieldset>
        <IssueList issues={issues} />
        <div>
          <Button
            disabled={!dirty || busy}
            onClick={() => run((d, ctx) => changeClassification(d, requirement.id, { primarySubjectAreaId: areaId, categoryIds: cats }, ctx))}
          >
            {t('req.action.saveClassification')}
          </Button>
        </div>
      </div>
    </Panel>
  )
}

function History({ requirement, versions }: { requirement: Requirement; versions: RequirementVersion[] }) {
  const { t } = useI18n()
  type Entry = { at: string; key: string; node: ReactNode }
  const entries: Entry[] = [
    ...versions.map((v) => ({
      at: v.publishedAt ?? v.lastChange,
      key: v.id,
      node: (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-semibold">{t('req.history.version', { n: v.versionNumber })}</span>
            <StatusBadge status={v.status} />
            <span className="text-xs text-neutral-700 tabular-nums">{formatDate(v.publishedAt ?? v.lastChange)}</span>
          </div>
          {v.revisionComment && <PlainText text={v.revisionComment} className="mt-1 text-sm" />}
          <p className="mt-0.5 text-xs text-neutral-700">{authorLabel(v.author)}</p>
        </>
      ),
    })),
    ...(requirement.lifecycle ?? []).map((e, i) => ({
      at: e.at,
      key: `lc-${i}`,
      node: (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-semibold">{e.status === 'withdrawn' ? t('req.history.withdrawn') : t('req.history.reactivated')}</span>
            <StatusBadge status={e.status} />
            <span className="text-xs text-neutral-700 tabular-nums">{formatDate(e.at)}</span>
          </div>
          <PlainText text={e.comment} className="mt-1 text-sm" />
          <p className="mt-0.5 text-xs text-neutral-700">{authorLabel(e.author)}</p>
        </>
      ),
    })),
  ].sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0))

  return (
    <Panel title={t('req.history.title')}>
      <ol className="flex flex-col divide-y divide-neutral-200">
        {entries.map((e) => (
          <li key={e.key} className="py-2 first:pt-0 last:pb-0">
            {e.node}
          </li>
        ))}
      </ol>
    </Panel>
  )
}

export function RequirementDetail({ data, requirement }: { data: LibraryData; requirement: Requirement }) {
  const { t } = useI18n()
  const { run, issues, clearIssues, busy, author } = useOps()
  const { gate, dialog: authorDialog } = useAuthorGate(Boolean(author))
  const [dialog, setDialog] = useState<DialogName>()
  const [comparing, setComparing] = useState(false)
  // Publishing uses the saved draft, so unsaved edits must be saved (or reverted) first.
  const [draftDirty, setDraftDirty] = useState(false)

  const versions = versionsOf(data, requirement.id)
  const published = currentPublishedVersion(data, requirement.id)
  const draft = activeDraft(data, requirement.id)
  const status = lifecycleStatus(requirement)
  const shown = published ?? draft
  const area = data.categories.find((c) => c.id === requirement.primarySubjectAreaId)

  const open = (name: DialogName) => {
    clearIssues()
    setDialog(name)
  }
  const done = (ok: unknown) => {
    if (ok) setDialog(undefined)
  }

  return (
    <>
      <PageHeader
        title={
          <span className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            {requirement.code ? (
              <span className="font-mono">{requirement.code}</span>
            ) : (
              <Badge tone="warning">{t('req.list.noCode')}</Badge>
            )}
            <span className="break-words">{shown?.title}</span>
          </span>
        }
        intro={
          <span className="flex flex-wrap items-center gap-2">
            {published ? <StatusBadge status={status === 'withdrawn' ? 'withdrawn' : 'published'} /> : <StatusBadge status="draft" />}
            {published && draft && <Badge tone="warning">{t('req.list.revisionDraft')}</Badge>}
            {area && (
              <span>
                {t('req.field.subjectArea')}: {area.name}
              </span>
            )}
          </span>
        }
      />
      {!author && <AuthorNotice className="mb-4" />}

      <div className="mb-4 flex flex-wrap gap-2" role="toolbar" aria-label={t('req.actions')}>
        {published && !draft && status === 'active' && (
          <Button variant="primary" onClick={gate(() => void run((d, ctx) => createRevision(d, requirement.id, ctx)))} disabled={busy}>
            {t('req.action.createRevision')}
          </Button>
        )}
        {draft && (
          <Button variant="primary" onClick={gate(() => open('publish'))} disabled={draftDirty} aria-describedby={draftDirty ? 'publish-save-first' : undefined}>
            {t('req.action.publish')}
          </Button>
        )}
        {draft && published && <Button onClick={() => open('discard')}>{t('req.action.discardDraft')}</Button>}
        {!published && (
          <Button variant="danger" onClick={() => open('delete')}>
            {t('req.action.deleteUnpublished')}
          </Button>
        )}
        {published && status === 'active' && <Button onClick={gate(() => open('withdraw'))}>{t('req.action.withdraw')}</Button>}
        {published && status === 'withdrawn' && <Button onClick={gate(() => open('reactivate'))}>{t('req.action.reactivate')}</Button>}
        {versions.length >= 2 && (
          <Button onClick={() => setComparing((c) => !c)} aria-pressed={comparing}>
            {t('req.action.compare')}
          </Button>
        )}
      </div>
      {draft && draftDirty && (
        <p id="publish-save-first" className="-mt-2 mb-4 text-sm text-neutral-700">
          {t('req.publish.saveFirst')}
        </p>
      )}
      {!dialog && <IssueList issues={issues} className="mb-4" />}
      {status === 'withdrawn' && (
        <p className="mb-4 rounded border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-900">{t('req.withdrawnNotice')}</p>
      )}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(16rem,22rem)]">
        <div className="flex min-w-0 flex-col gap-4">
          {comparing && versions.length >= 2 && <ComparePanel versions={versions} />}
          {draft && (
            <Panel title={t('req.draft.title', { n: draft.versionNumber })}>
              <DraftEditor key={draft.id} requirement={requirement} draft={draft} onDirtyChange={setDraftDirty} />
            </Panel>
          )}
          <Panel title={t('req.published.title')}>
            {published ? (
              <>
                <p className="mb-3 text-xs text-neutral-700">{t('req.published.readOnly')}</p>
                <VersionView version={published} />
              </>
            ) : (
              <p className="text-sm text-neutral-700">{t('req.published.none')}</p>
            )}
          </Panel>
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          <ClassificationPanel key={requirement.lastChange} data={data} requirement={requirement} />
          <History requirement={requirement} versions={versions} />
        </div>
      </div>

      <CommentDialog
        open={dialog === 'publish'}
        title={t('req.publish.title')}
        description={requirement.code ? t('req.publish.descriptionRevision') : t('req.publish.descriptionFirst')}
        label={t('req.field.revisionComment')}
        initialComment={requirement.code ? '' : t('req.publish.firstComment')}
        confirmLabel={t('req.action.publish')}
        issues={issues}
        busy={busy}
        onCancel={() => setDialog(undefined)}
        onConfirm={async (c) => done(await run((d, ctx) => publish(d, requirement.id, c, ctx)))}
      />
      <CommentDialog
        open={dialog === 'withdraw'}
        title={t('req.withdraw.title')}
        description={t('req.withdraw.description')}
        label={t('req.field.comment')}
        confirmLabel={t('req.action.withdraw')}
        confirmVariant="danger"
        issues={issues}
        busy={busy}
        onCancel={() => setDialog(undefined)}
        onConfirm={async (c) => done(await run((d, ctx) => withdraw(d, requirement.id, c, ctx)))}
      />
      <CommentDialog
        open={dialog === 'reactivate'}
        title={t('req.reactivate.title')}
        description={t('req.reactivate.description')}
        label={t('req.field.comment')}
        confirmLabel={t('req.action.reactivate')}
        issues={issues}
        busy={busy}
        onCancel={() => setDialog(undefined)}
        onConfirm={async (c) => done(await run((d, ctx) => reactivate(d, requirement.id, c, ctx)))}
      />
      <ConfirmDialog
        open={dialog === 'discard'}
        title={t('req.discard.title')}
        confirmLabel={t('req.action.discardDraft')}
        confirmVariant="danger"
        onCancel={() => setDialog(undefined)}
        onConfirm={async () => done(await run((d, ctx) => discardDraft(d, requirement.id, ctx)))}
      >
        <p>{t('req.discard.description')}</p>
        <IssueList issues={issues} className="mt-2" />
      </ConfirmDialog>
      <ConfirmDialog
        open={dialog === 'delete'}
        title={t('req.delete.title')}
        confirmLabel={t('req.action.deleteUnpublished')}
        confirmVariant="danger"
        onCancel={() => setDialog(undefined)}
        onConfirm={async () => {
          const r = await run((d) => deleteUnpublishedRequirement(d, requirement.id))
          if (r) {
            setDialog(undefined)
            navigate({ view: 'library' })
          }
        }}
      >
        <p>{t('req.delete.description')}</p>
        <IssueList issues={issues} className="mt-2" />
      </ConfirmDialog>
      {authorDialog}
    </>
  )
}
