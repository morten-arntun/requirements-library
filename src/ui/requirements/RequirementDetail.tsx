import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { RequirementContent } from './Display'
import { clearRecovery, readRecovery, useRecoveryCopy } from './draftRecovery'
import { VerificationField } from './VerificationField'
import { BlockEditor, Blocks, ReferencedText } from './Blocks'
import { codePointOffset, insertReference } from '../../modules/documents'
import { normaliseMultiLine } from '../../modules/requirements/text'
import type { LibraryData, Requirement, RequirementVersion } from '../../core/models'
import { formatDate } from '../../core/time'
import {
  activeDraft,
  changeClassification,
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
  similarTo,
  displayVersion,
} from '../../modules/requirements'
import { slugFor } from '../slugs'
import { Breadcrumbs, type Crumb, Badge, Button, ConfirmDialog, ObligationBadge, PageHeader, Panel, Select, StatusBadge, TextField } from '../components'
import { useI18n } from '../i18n/I18nContext'
import { navigate, routeHref } from '../routing'
import { CategoryPicker } from './CategoryPicker'
import { ComparePanel } from './Compare'
import { authorLabel } from './format'
import { AuthorNotice, CommentDialog, IssueList, PlainText, SourceReference, TextArea } from './parts'
import { useAuthorGate } from './useAuthorGate'
import { useOps } from './useOps'

type DialogName = 'publish' | 'withdraw' | 'reactivate' | 'discard' | 'delete' | undefined

type RecoveryState = {
  title: string
  text: string
  obligation: Obligation
  method: RequirementVersion['verificationMethod']
  blocks: NonNullable<RequirementVersion['contentBlocks']>
  refs: NonNullable<RequirementVersion['blockReferences']>
  source: string
}

function Meta({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-medium text-neutral-700">{label}</dt>
      <dd className="text-sm text-neutral-900">{children}</dd>
    </div>
  )
}

/** «Opprinnelse»: the library a requirement was fetched from, with its code there and the import date. */
export function OriginNote({ origin }: { origin: Requirement['origin'] }) {
  const { t } = useI18n()
  if (!origin) return null
  const from = [origin.libraryName, origin.organization].filter(Boolean).join(', ')
  return (
    <p className="text-sm text-neutral-700" data-testid="requirement-origin">
      <span className="font-medium text-neutral-800">{t('req.field.origin')}:</span>{' '}
      {t(origin.code ? 'req.origin.withCode' : 'req.origin.text', { from, code: origin.code ?? '', n: origin.versionNumber ?? '', date: formatDate(origin.importedAt) })}
    </p>
  )
}

/** One requirement version. `display` follows the shared «Vis» setting (lists, «Gjennomgang»); the requirement page shows everything. */
export function VersionView({ version, display, origin }: { version: RequirementVersion; display?: boolean; origin?: Requirement['origin'] }) {
  const { t } = useI18n()
  return (
    <div className="flex flex-col gap-3">
      <h3 className="text-base font-semibold break-words text-neutral-900">{version.title}</h3>
      {!display && <ReferencedText version={version} className="text-sm leading-relaxed text-neutral-900" />}
      {display && <RequirementContent version={version} />}
      <dl className="grid gap-3 rounded-lg border border-neutral-200 bg-neutral-50 p-3 sm:grid-cols-2">
        <Meta label={t('req.field.obligation')}>
          <ObligationBadge obligation={version.obligation} />
        </Meta>
        <Meta label={t('req.field.verificationMethod')}>{t(`verification.${version.verificationMethod ?? 'unspecified'}`)}</Meta>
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
      <OriginNote origin={origin} />
      {!display && <Blocks version={version} />}
    </div>
  )
}

function DraftEditor({ requirement, draft, onDirtyChange }: { requirement: Requirement; draft: RequirementVersion; onDirtyChange?: (dirty: boolean) => void }) {
  const { t } = useI18n()
  const { run, issues, busy } = useOps()
  const [title, setTitle] = useState(draft.title)
  const [text, setText] = useState(draft.text)
  const [obligation, setObligation] = useState<Obligation>(draft.obligation)
  const [method, setMethod] = useState(draft.verificationMethod)
  const [blocks, setBlocks] = useState(draft.contentBlocks ?? [])
  const [refs, setRefs] = useState(draft.blockReferences ?? [])
  const [source, setSource] = useState(draft.sourceReference ?? '')
  const [saved, setSaved] = useState(false)
  const [recovery, setRecovery] = useState(() => readRecovery<RecoveryState>(draft.id, draft.lastChange))
  // Last caret position in the requirement text (UTF-16), used when inserting a table reference.
  const [caret, setCaret] = useState<number>()

  const insertRef = (blockId: string) => {
    // Normalise first so the stored code point offset matches the text that will be saved.
    const lead = text.length - text.trimStart().length
    const normalised = normaliseMultiLine(text)
    const at = codePointOffset(text, caret ?? text.length) - codePointOffset(text, lead)
    const offset = Math.min(Math.max(at, 0), Array.from(normalised).length)
    setText(normalised)
    setRefs(insertReference(refs, { offset, blockId }))
    setSaved(false)
  }

  const dirty =
    JSON.stringify(blocks) !== JSON.stringify(draft.contentBlocks ?? []) ||
    JSON.stringify(refs) !== JSON.stringify(draft.blockReferences ?? []) ||
    title !== draft.title ||
    text !== draft.text ||
    obligation !== draft.obligation ||
    method !== draft.verificationMethod ||
    source !== (draft.sourceReference ?? '')

  const recoveryFailed = useRecoveryCopy<RecoveryState>(draft.id, draft.lastChange, { title, text, obligation, method, blocks, refs, source }, dirty && !recovery)
  const restore = () => {
    if (!recovery) return
    const s = recovery.state
    setTitle(s.title)
    setText(s.text)
    setObligation(s.obligation)
    setMethod(s.method)
    setBlocks(s.blocks)
    setRefs(s.refs)
    setSource(s.source)
    setSaved(false)
    setRecovery(undefined)
  }
  const discardRecovery = () => {
    clearRecovery(draft.id)
    setRecovery(undefined)
  }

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
    const contentBlocks = structuredClone(blocks)
    for (const b of contentBlocks) {
      if (b.title?.trim()) b.title = b.title.trim()
      else delete b.title
      if (b.captionText?.trim()) b.captionText = b.captionText.trim()
      else delete b.captionText
    }
    const r = await run((d, ctx) =>
      editDraft(d, requirement.id, { title, text, obligation, verificationMethod: method, sourceReference: source, contentBlocks, blockReferences: refs }, ctx),
    )
    if (r) {
      setBlocks(contentBlocks)
      clearRecovery(draft.id)
    }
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
      {recovery && (
        <div role="alert" className="flex flex-col gap-2 rounded border border-amber-400 bg-amber-50 p-3 text-sm text-amber-950" data-testid="draft-recovery">
          <p className="font-semibold">{t('req.recovery.title')}</p>
          <p>{t('req.recovery.body', { date: formatDate(recovery.savedAt), time: recovery.savedAt.slice(11, 16) })}</p>
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" onClick={restore}>
              {t('req.recovery.restore')}
            </Button>
            <Button onClick={discardRecovery}>{t('req.recovery.discard')}</Button>
          </div>
        </div>
      )}
      <TextField label={t('req.field.title')} value={title} onChange={(e) => (setTitle(e.target.value), setSaved(false))} required />
      <TextArea
        label={t('req.field.text')}
        hint={refs.length ? t('req.block.prose') : t('req.field.textHint')}
        value={text}
        readOnly={!!refs.length}
        onChange={(e) => (setText(e.target.value), setSaved(false))}
        onSelect={(e) => setCaret(e.currentTarget.selectionStart)}
        onBlur={(e) => setCaret(e.currentTarget.selectionStart)}
        rows={8}
        required
      />
      {refs.length > 0 && (
        <div className="rounded border border-neutral-200 bg-neutral-50 p-2 text-sm">
          <p className="text-xs font-medium text-neutral-700">{t('doc.textPreview')}</p>
          <ReferencedText version={{ text, blockReferences: refs, contentBlocks: blocks }} />
        </div>
      )}
      <fieldset className="grid gap-3 rounded-lg border border-neutral-300 bg-neutral-50 p-3 sm:grid-cols-2">
        <legend className="px-1 text-sm font-semibold text-neutral-900">{t('req.section.properties')}</legend>
        <Select
          label={t('req.field.obligation')}
          value={obligation}
          onChange={(e) => (setObligation(e.target.value as Obligation), setSaved(false))}
          options={[
            { value: 'shall', label: t('obligation.shall') },
            { value: 'should', label: t('obligation.should') },
          ]}
        />
        <VerificationField
          value={method}
          onChange={(value) => {
            setMethod(value)
            setSaved(false)
          }}
        />
        <TextField
          className="sm:col-span-2"
          label={t('req.field.sourceReference')}
          hint={t('req.field.sourceReferenceHint')}
          value={source}
          onChange={(e) => (setSource(e.target.value), setSaved(false))}
        />
      </fieldset>
      <section className="flex flex-col gap-2 border-t-2 border-neutral-200 pt-3" aria-label={t('req.section.blocks')}>
        <BlockEditor
          blocks={blocks}
          references={refs}
          removeReference={(index) => {
            setRefs(refs.filter((_, i) => i !== index))
            setSaved(false)
          }}
          insertReference={insertRef}
          onChange={(next) => {
            setBlocks(next)
            setSaved(false)
          }}
        />
      </section>
      <IssueList issues={issues} />
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" variant="primary" disabled={busy || !dirty}>
          {t('req.action.saveDraft')}
        </Button>
        <span className="text-xs text-neutral-700" aria-live="polite">
          {dirty
            ? recoveryFailed
              ? t('req.draft.unsaved')
              : t('req.recovery.kept')
            : saved
              ? t('req.draft.saved')
              : t('req.draft.lastChange', { date: formatDate(draft.lastChange) })}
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
  const dirty = areaId !== requirement.primarySubjectAreaId || [...cats].sort().join() !== [...(requirement.categoryIds ?? [])].sort().join()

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
        <CategoryPicker data={data} value={cats} onChange={setCats} />
        <IssueList issues={issues} />
        <div>
          <Button disabled={!dirty || busy} onClick={() => run((d, ctx) => changeClassification(d, requirement.id, { primarySubjectAreaId: areaId, categoryIds: cats }, ctx))}>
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

const TAB_KEYS = ['overview', 'changes', 'matrix', 'history'] as const

export function RequirementDetail({
  data,
  requirement,
  pinned,
  project,
  from,
}: {
  data: LibraryData
  requirement: Requirement
  pinned?: number
  project?: string
  /** Tab or package in the project the requirement was opened from. */
  from?: { tab?: string; package?: string }
}) {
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
  // Opened from a project that uses an older version: show that version, with a notice.
  const pinnedVersion = pinned && published && pinned !== published.versionNumber ? versions.find((v) => v.versionNumber === pinned && v.status === 'published') : undefined
  const projectItem = project ? data.projects?.find((p) => p.code === project || p.id === project) : undefined
  const projectLabel = projectItem?.code ?? project
  // Path when opened from a project: Prosjekter › <prosjekt> › <pakke or fane> › <krav>.
  const crumbs: Crumb[] | undefined = projectItem && [
    { label: t('project.nav'), href: routeHref({ view: 'projects' }) },
    { label: projectItem.code, href: routeHref({ view: 'projects', id: projectItem.code }) },
    ...(from?.package
      ? [{ label: from.package, href: routeHref({ view: 'projects', id: projectItem.code, package: from.package }) }]
      : from?.tab && (TAB_KEYS as readonly string[]).includes(from.tab)
        ? [{ label: t(`project.tab.${from.tab as (typeof TAB_KEYS)[number]}`), href: routeHref({ view: 'projects', id: projectItem.code, tab: from.tab }) }]
        : []),
    { label: requirement.code ?? t('req.list.noCode') },
  ]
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
      {crumbs && <Breadcrumbs items={crumbs} label={t('ui.breadcrumb')} />}
      <PageHeader
        title={
          <span className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            {requirement.code ? <span className="font-mono">{requirement.code}</span> : <Badge tone="warning">{t('req.list.noCode')}</Badge>}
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
      {status === 'withdrawn' && <p className="mb-4 rounded border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-900">{t('req.withdrawnNotice')}</p>}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(16rem,22rem)]">
        <div className="flex min-w-0 flex-col gap-4">
          {comparing && versions.length >= 2 && <ComparePanel versions={versions} initialFrom={pinnedVersion?.id} />}
          {pinnedVersion && published && (
            <Panel title={t('req.pinned.title', { n: pinnedVersion.versionNumber })}>
              <p className="mb-3 rounded border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-950" data-testid="pinned-notice">
                {projectLabel
                  ? t('req.pinned.noticeProject', { n: pinnedVersion.versionNumber, project: projectLabel, current: published.versionNumber })
                  : t('req.pinned.notice', { n: pinnedVersion.versionNumber, current: published.versionNumber })}
              </p>
              <div className="mb-3 flex flex-wrap gap-2">
                <a
                  href={routeHref(slugFor(data, { view: 'requirement', id: requirement.id }))}
                  className="inline-flex items-center rounded border border-neutral-300 bg-white px-2.5 py-1 text-sm font-medium text-neutral-800 hover:bg-neutral-50"
                >
                  {t('req.pinned.showCurrent', { n: published.versionNumber })}
                </a>
                <Button size="sm" aria-pressed={comparing} onClick={() => setComparing((c) => !c)}>
                  {t('req.pinned.compare', { from: pinnedVersion.versionNumber, to: published.versionNumber })}
                </Button>
              </div>
              <VersionView version={pinnedVersion} origin={requirement.origin} />
            </Panel>
          )}
          {!published && <OriginNote origin={requirement.origin} />}
          {draft && (
            <Panel title={t('req.draft.title', { n: draft.versionNumber })}>
              <DraftEditor key={draft.id} requirement={requirement} draft={draft} onDirtyChange={setDraftDirty} />
            </Panel>
          )}
          {!pinnedVersion && (
            <Panel title={t('req.published.title')}>
              {published ? (
                <>
                  <p className="mb-3 text-xs text-neutral-700">{t('req.published.readOnly')}</p>
                  <VersionView version={published} origin={requirement.origin} />
                </>
              ) : (
                <p className="text-sm text-neutral-700">{t('req.published.none')}</p>
              )}
            </Panel>
          )}
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          <ClassificationPanel key={requirement.lastChange} data={data} requirement={requirement} />
          <SimilarPanel data={data} requirementId={requirement.id} />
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

/** Up to five requirements with similar wording, to catch duplicates while reviewing. */
function SimilarPanel({ data, requirementId }: { data: LibraryData; requirementId: string }) {
  const { t, formatNumber } = useI18n()
  const similar = useMemo(() => similarTo(data, requirementId), [data, requirementId])
  return (
    <Panel title={t('dup.similar')}>
      {similar.length === 0 ? (
        <p className="text-sm text-neutral-700">{t('dup.similarNone')}</p>
      ) : (
        <ul className="flex flex-col gap-1 text-sm" data-testid="similar">
          {similar.map((s) => {
            const r = data.requirements.find((x) => x.id === s.b)
            const v = displayVersion(data, s.b)
            return (
              <li key={s.b} className="flex gap-2">
                <span className="w-10 shrink-0 tabular-nums text-neutral-700">{formatNumber(Math.round(s.score * 100))} %</span>
                <a className="min-w-0 break-words text-accent-700 underline underline-offset-2" href={routeHref(slugFor(data, { view: 'requirement', id: s.b }))}>
                  {r?.code ?? t('status.draft')} – {v?.title}
                </a>
              </li>
            )
          })}
        </ul>
      )}
    </Panel>
  )
}
