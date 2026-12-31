import { useState } from 'react'
import { formatDate } from '../../core/time'
import {
  addSection,
  createPackageRevision,
  discardPackageDraft,
  editDraft,
  draftPackageVersion,
  findOutdatedReferences,
  findPackage,
  latestPackageVersion,
  latestPublishedPackageVersion,
  packageVersionUsage,
  packageVersionsOf,
  referencedVersionIds,
  removeNode,
  renameSection,
  updateAllReferences,
  type NodePath,
} from '../../modules/packages'
import { MAX_SECTION_DEPTH } from '../../core/validation/validateReferences'
import { Button, ConfirmDialog, Dialog, EmptyState, PageHeader, Select, StatusBadge } from '../components'
import { useI18n } from '../i18n/I18nContext'
import { routeHref } from '../routing'
import { slugFor } from '../slugs'
import { useAuthor } from '../settings/author'
import { useLibrary } from '../storage/LibraryContext'
import { CompareVersions } from './CompareVersions'
import { PublishDialog, RequirementPicker, TitleDialog } from './dialogs'
import { CreatePackageDialog } from './CreatePackageDialog'
import { DisplayToggles } from '../requirements/Display'
import { PackageTree, type TreeActions } from './PackageTree'
import { authorText, plural, useCommandWithIssues, usePackageCommand } from './helpers'
import { AuthorNotice, IssueList } from './shared'

type Modal =
  | { kind: 'publish' }
  | { kind: 'discard' }
  | { kind: 'updateAll'; count: number }
  | { kind: 'picker'; parent: NodePath; name: string }
  | { kind: 'addSection'; parent: NodePath; name?: string }
  | { kind: 'rename'; path: NodePath; title: string }
  | { kind: 'removeSection'; path: NodePath; title: string }

export function PackageDetail({ id }: { id: string }) {
  const { t } = useI18n()
  const { data, loading } = useLibrary()
  const [author] = useAuthor()
  const { run, issues, setIssues } = useCommandWithIssues()
  const execIssues = usePackageCommand()
  const [selectedId, setSelectedId] = useState<string | undefined>(undefined)
  const [modal, setModal] = useState<Modal | undefined>(undefined)
  const [usageOpen, setUsageOpen] = useState(false)
  const [notice, setNotice] = useState('')
  const [comparing, setComparing] = useState(false)
  const [copying, setCopying] = useState(false)

  const back = (
    <a href={routeHref({ view: 'packages' })} className="text-sm font-medium text-accent-700 underline underline-offset-2">
      ← {t('pkg.back')}
    </a>
  )

  if (loading) return <p className="text-sm text-neutral-700">{t('ui.loading')}</p>
  const pkg = data && findPackage(data, id)
  if (!data || !pkg)
    return (
      <>
        <PageHeader title={t('pkg.notFoundTitle')} />
        <EmptyState description={t('pkg.notFound')} action={back} />
      </>
    )

  const versions = packageVersionsOf(data, pkg.id)
  const draft = draftPackageVersion(data, pkg.id)
  const latest = latestPackageVersion(data, pkg.id)
  const pv = versions.find((v) => v.id === selectedId) ?? draft ?? latest
  const editable = pv?.status === 'draft'
  const outdated = pv ? findOutdatedReferences(data, pv) : []
  const published = latestPublishedPackageVersion(data, pkg.id)
  const canCreateVersion = !draft && !!published
  const canDiscard = editable && !!published
  const usage = pv ? packageVersionUsage(data, pv.id) : []
  const close = () => setModal(undefined)

  const exec = async (r: Parameters<typeof run>[0]) => {
    setNotice('')
    return run(r)
  }

  const actions: TreeActions = {
    run: exec,
    addRequirement: (parent, name) => setModal({ kind: 'picker', parent, name }),
    addSection: (parent, name) => setModal({ kind: 'addSection', parent, name }),
    renameSection: (path, title) => setModal({ kind: 'rename', path, title }),
    removeSection: (path, title) => setModal({ kind: 'removeSection', path, title }),
  }

  return (
    <>
      <div className="mb-2">{back}</div>
      <PageHeader
        title={
          <>
            <span className="block font-mono text-sm font-medium break-all text-neutral-700">{pkg.code}</span>
            <span className="break-words">{pkg.name}</span>
          </>
        }
        intro={pkg.description}
      />

      <div className="flex flex-col gap-4">
        {!author && (editable || canCreateVersion) && <AuthorNotice />}

        {pv && (
          <section aria-labelledby="pkg-version-heading" className="rounded border border-neutral-200 bg-white">
            <h2 id="pkg-version-heading" className="sr-only">
              {t('pkg.versionLabel', { n: pv.versionNumber })}
            </h2>
            <div className="flex flex-wrap items-end justify-between gap-3 border-b border-neutral-200 px-3 py-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <Select
                  label={t('pkg.version.select')}
                  inline
                  labelClassName="whitespace-nowrap"
                  value={pv.id}
                  onChange={(e) => {
                    setSelectedId(e.target.value)
                    setIssues([])
                    setNotice('')
                  }}
                  options={[...versions].reverse().map((v) => ({
                    value: v.id,
                    label: `${t('pkg.versionLabel', { n: v.versionNumber })} – ${t(`status.${v.status}`)}`,
                  }))}
                />
                <StatusBadge status={pv.status} />
                {usage.length > 0 && (
                  <Button size="sm" onClick={() => setUsageOpen(true)}>
                    {t('pkg.inUse.button', { count: usage.length })}
                  </Button>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                {editable && (
                  <Button variant="primary" disabled={!author} onClick={() => setModal({ kind: 'publish' })}>
                    {t('pkg.action.publish')}
                  </Button>
                )}
                {canDiscard && (
                  <Button variant="danger" onClick={() => setModal({ kind: 'discard' })}>
                    {t('pkg.action.discardDraft')}
                  </Button>
                )}
                {canCreateVersion && latest && (
                  <Button
                    variant="primary"
                    disabled={!author}
                    title={t('pkg.revision.hint', { n: latest.versionNumber + 1, from: published.versionNumber })}
                    onClick={async () => {
                      if (!author) return
                      const r = createPackageRevision(data, pkg.id, author)
                      if (await exec(r)) setSelectedId(r.ok ? r.versionId : undefined)
                    }}
                  >
                    {t('pkg.action.createRevision')}
                  </Button>
                )}
                <a
                  href={routeHref(slugFor(data, { view: 'packages', id: pkg.id, document: pv.versionNumber }))}
                  className="inline-flex items-center rounded border border-neutral-300 bg-white px-3 py-1.5 text-sm font-medium text-neutral-900 hover:bg-neutral-50"
                >
                  {t('doc.open')}
                </a>
                <Button disabled={!author} onClick={() => setCopying(true)}>
                  {t('pkg.action.copy')}
                </Button>
                {versions.length > 1 && (
                  <Button aria-pressed={comparing} onClick={() => setComparing((c) => !c)}>
                    {t('pkg.action.compare')}
                  </Button>
                )}
              </div>
            </div>

            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 px-3 py-2.5 text-sm sm:grid-cols-[auto_1fr_auto_1fr]">
              <dt className="text-neutral-700">{t('pkg.meta.author')}</dt>
              <dd className="min-w-0 break-words text-neutral-900">{authorText(pv.author)}</dd>
              <dt className="text-neutral-700">{t('pkg.meta.unit')}</dt>
              <dd className="min-w-0 break-words text-neutral-900">
                {editable ? (
                  <UnitField key={pv.id + (pv.responsibleUnit ?? '')} value={pv.responsibleUnit ?? ''} onSave={(value) => run(editDraft(data, pv.id, { type: 'setResponsibleUnit', value }))} />
                ) : (
                  (pv.responsibleUnit ?? data.library.organization ?? '–')
                )}
              </dd>
              <dt className="text-neutral-700">{t('pkg.meta.created')}</dt>
              <dd className="text-neutral-900">{formatDate(pv.createdAt)}</dd>
              {pv.status === 'published' && pv.publishedAt ? (
                <>
                  <dt className="text-neutral-700">{t('pkg.meta.publishedAt')}</dt>
                  <dd className="text-neutral-900">{formatDate(pv.publishedAt)}</dd>
                </>
              ) : (
                <>
                  <dt className="text-neutral-700">{t('pkg.meta.lastChange')}</dt>
                  <dd className="text-neutral-900">{formatDate(pv.lastChange)}</dd>
                </>
              )}
              <dt className="text-neutral-700">{t('pkg.meta.requirements')}</dt>
              <dd className="text-neutral-900">{t('pkg.tree.count', { count: referencedVersionIds(pv).length })}</dd>
              {pv.status === 'published' && pv.revisionComment && (
                <>
                  <dt className="text-neutral-700">{t('pkg.meta.comment')}</dt>
                  <dd className="min-w-0 break-words whitespace-pre-line text-neutral-900 sm:col-span-3">{pv.revisionComment}</dd>
                </>
              )}
            </dl>

            <div className="flex flex-col gap-3 border-t border-neutral-200 px-3 py-3">
              <p className="text-sm text-neutral-700">{editable ? t('pkg.draftNotice') : t('pkg.publishedNotice')}</p>
              {!editable && draft && (
                <p className="flex flex-wrap items-center gap-2 text-sm text-neutral-800">
                  {t('pkg.openDraft', { n: draft.versionNumber })}
                  <Button size="sm" onClick={() => setSelectedId(draft.id)}>
                    {t('pkg.action.openDraft')}
                  </Button>
                </p>
              )}

              {outdated.length > 0 && (
                <div role="status" className="flex flex-wrap items-center justify-between gap-2 rounded border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
                  <span>
                    <span aria-hidden="true">⚠ </span>
                    {plural(t, 'pkg.outdated', outdated.length)}
                    {!editable && <> {t('pkg.outdated.publishedHint')}</>}
                  </span>
                  {editable && (
                    <Button
                      size="sm"
                      onClick={() => {
                        const r = updateAllReferences(data, pv.id)
                        if (r.ok) setModal({ kind: 'updateAll', count: r.count })
                        else setIssues(r.issues)
                      }}
                    >
                      {t('pkg.action.updateAll')}
                    </Button>
                  )}
                </div>
              )}

              <IssueList issues={issues} title />
              {notice && (
                <p role="status" className="text-sm text-green-800">
                  {notice}
                </p>
              )}

              <DisplayToggles />
              <div aria-label={t('pkg.tree.label')} role="group" className="flex flex-col gap-2">
                <PackageTree data={data} pv={pv} editable={editable} actions={actions} />
              </div>

              {editable && (
                <div className="flex flex-wrap gap-2">
                  <Button onClick={() => setModal({ kind: 'picker', parent: [], name: t('pkg.moveTo.top') })}>+ {t('pkg.action.addRequirement')}</Button>
                  <Button onClick={() => setModal({ kind: 'addSection', parent: [] })}>+ {t('pkg.action.addSection')}</Button>
                </div>
              )}
            </div>
          </section>
        )}

        {pv && comparing && versions.length > 1 && <CompareVersions key={pv.id} data={data} versions={versions} initialTo={pv} onClose={() => setComparing(false)} />}
      </div>

      {pv && editable && author && (
        <PublishDialog
          open={modal?.kind === 'publish'}
          data={data}
          pv={pv}
          author={author}
          onClose={close}
          onPublished={() => {
            close()
            setIssues([])
          }}
        />
      )}
      {pv && canDiscard && published && (
        <ConfirmDialog
          open={modal?.kind === 'discard'}
          title={t('pkg.discard.title')}
          confirmLabel={t('pkg.action.discardDraft')}
          confirmVariant="danger"
          onCancel={close}
          onConfirm={async () => {
            const ok = await exec(discardPackageDraft(data, pkg.id))
            close()
            if (ok) setSelectedId(published.id)
          }}
        >
          {t('pkg.discard.text', { n: pv.versionNumber, from: published.versionNumber })}
        </ConfirmDialog>
      )}
      {pv && editable && (
        <RequirementPicker
          open={modal?.kind === 'picker'}
          data={data}
          pv={pv}
          parent={modal?.kind === 'picker' ? modal.parent : []}
          targetName={modal?.kind === 'picker' ? modal.name : ''}
          onClose={close}
        />
      )}
      {pv && (
        <>
          <TitleDialog
            open={modal?.kind === 'addSection'}
            heading={modal?.kind === 'addSection' && modal.name ? t('pkg.section.newSubTitle', { name: modal.name }) : t('pkg.section.newTitle')}
            submitLabel={t('pkg.section.add')}
            hint={t('pkg.section.depthHint', { max: MAX_SECTION_DEPTH })}
            onClose={close}
            onSubmit={async (title) => {
              if (modal?.kind !== 'addSection') return []
              const r = addSection(data, pv.id, modal.parent, title)
              return execIssues(r)
            }}
          />
          <TitleDialog
            open={modal?.kind === 'rename'}
            heading={t('pkg.rename.title')}
            initial={modal?.kind === 'rename' ? modal.title : ''}
            submitLabel={t('pkg.rename.save')}
            onClose={close}
            onSubmit={async (title) => {
              if (modal?.kind !== 'rename') return []
              const r = renameSection(data, pv.id, modal.path, title)
              return execIssues(r)
            }}
          />
          <ConfirmDialog
            open={modal?.kind === 'removeSection'}
            title={t('pkg.removeSection.title')}
            confirmLabel={t('pkg.action.remove')}
            confirmVariant="danger"
            onCancel={close}
            onConfirm={async () => {
              if (modal?.kind === 'removeSection') await exec(removeNode(data, pv.id, modal.path))
              close()
            }}
          >
            {modal?.kind === 'removeSection' && t('pkg.removeSection.text', { name: modal.title })}
          </ConfirmDialog>
          <ConfirmDialog
            open={modal?.kind === 'updateAll'}
            title={t('pkg.updateAll.title')}
            confirmLabel={t('pkg.updateAll.confirm', { count: modal?.kind === 'updateAll' ? modal.count : 0 })}
            onCancel={close}
            onConfirm={async () => {
              const r = updateAllReferences(data, pv.id)
              close()
              if (await exec(r)) setNotice(plural(t, 'pkg.updated', r.ok ? r.count : 0))
            }}
          >
            {modal?.kind === 'updateAll' && plural(t, 'pkg.updateAll', modal.count)}
          </ConfirmDialog>
          <CreatePackageDialog open={copying} fromVersionId={pv.id} onClose={() => setCopying(false)} />
        </>
      )}
      {pv && (
        <Dialog open={usageOpen} onClose={() => setUsageOpen(false)} title={t('pkg.inUse.title', { n: pv.versionNumber })}>
          <p className="mb-2 text-sm text-neutral-700">{t('pkg.inUse.notice')}</p>
          <ul className="divide-y divide-neutral-100 rounded border border-neutral-200" data-testid="package-usage-list">
            {usage.map((u) => (
              <li key={u.baselineId} className="flex flex-wrap items-baseline gap-x-3 px-3 py-1.5 text-sm">
                <a href={routeHref(slugFor(data, { view: 'projects', id: u.projectId }))} className="font-mono text-xs font-medium text-accent-700 underline underline-offset-2">
                  {u.projectCode}
                </a>
                <span className="min-w-0 flex-1 break-words">{data.projects?.find((p) => p.id === u.projectId)?.name}</span>
                <span className="text-xs text-neutral-700">{t('pkg.inUse.baseline', { n: u.baselineNumber })}</span>
              </li>
            ))}
          </ul>
        </Dialog>
      )}
    </>
  )
}

/** «Ansvarlig enhet» on a draft package version: free text, saved on blur or Enter. */
function UnitField({ value, onSave }: { value: string; onSave: (value: string) => Promise<boolean> }) {
  const { t } = useI18n()
  const [text, setText] = useState(value)
  const save = () => {
    if (text.trim() !== value) void onSave(text)
  }
  return (
    <input
      type="text"
      aria-label={t('pkg.meta.unit')}
      placeholder={t('pkg.meta.unitPlaceholder')}
      className="h-8 w-full max-w-sm rounded border border-neutral-300 bg-white px-2 text-sm text-neutral-900"
      value={text}
      onChange={(e) => setText(e.target.value)}
      onBlur={save}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault()
          save()
        }
      }}
    />
  )
}
