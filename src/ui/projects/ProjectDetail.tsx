import { useEffect, useState } from 'react'
import type { LibraryData, ProjectBaseline } from '../../core/models'
import { formatDate } from '../../core/time'
import type { ValidationIssue } from '../../core/validation/schemaValidator'
import {
  addDeviation,
  addPackageToReview,
  baselinesOf,
  countChanges,
  detectChangesFor,
  discardDraftBaseline,
  draftBaseline,
  findProject,
  itemFor,
  latestPublishedBaseline,
  liftDeviation,
  previousPublishedBaseline,
  publishBaseline,
  removeDeviation,
  resolveEntries,
  reviewProgress,
  sourcePackage,
  startReview,
  CHANGE_TYPES,
  type ProjectResult,
  type ResolvedEntry,
} from '../../modules/projects'
import { Badge, Breadcrumbs, Button, ConfirmDialog, cx, EmptyState, PageHeader, Select, StatusBadge } from '../components'
import { useI18n } from '../i18n/I18nContext'
import { authorText, usePackageCommand } from '../packages/helpers'
import { IssueList } from '../packages/shared'
import { useAuthorGate } from '../requirements/useAuthorGate'
import { parseHash, routeHref } from '../routing'
import { slugFor } from '../slugs'
import { useAuthor } from '../settings/author'
import { useLibrary } from '../storage/LibraryContext'
import { DecisionsTable } from './DecisionsTable'
import { AddPackageDialog, ExportProjectDialog, TextCommandDialog } from './dialogs'
import { EntriesTable } from './EntriesTable'
import { ProjectMatrix } from './ProjectMatrix'
import { ProjectOverview } from './ProjectOverview'
import { ReviewPanel } from './ReviewPanel'
import { baselineLabel } from './labels'
import { ChangeTypeBadge, ProjectAuthorNotice } from './shared'
import { TakeIntoUse } from './TakeIntoUse'

const TABS = ['overview', 'changes', 'matrix', 'history'] as const
type Tab = (typeof TABS)[number]

type Modal =
  | { kind: 'publish' }
  | { kind: 'discard' }
  | { kind: 'export' }
  | { kind: 'addPackage' }
  | { kind: 'addDeviation'; requirementId: string; code: string }
  | { kind: 'liftDeviation'; requirementId: string; code: string }
  | { kind: 'removeDeviation'; requirementId: string; code: string }

/** Baseline metadata and package versions. */
function BaselineMeta({ data, baseline }: { data: LibraryData; baseline: ProjectBaseline }) {
  const { t } = useI18n()
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 px-3 py-2.5 text-sm sm:grid-cols-[auto_1fr_auto_1fr]">
      <dt className="text-neutral-700">{t('project.meta.author')}</dt>
      <dd className="min-w-0 break-words text-neutral-900">{authorText(baseline.author)}</dd>
      <dt className="text-neutral-700">{baseline.publishedAt ? t('project.meta.publishedAt') : t('project.meta.created')}</dt>
      <dd className="text-neutral-900">{formatDate(baseline.publishedAt ?? baseline.createdAt)}</dd>
      <dt className="text-neutral-700">{t('project.meta.packages')}</dt>
      <dd className="min-w-0 sm:col-span-3">
        <ul className="flex flex-wrap gap-x-3 gap-y-0.5">
          {baseline.packageVersionIds.map((id) => {
            const s = sourcePackage(data, id)
            return (
              <li key={id} className="min-w-0 break-words">
                {s.packageId ? (
                  <a href={routeHref(slugFor(data, { view: 'packages', id: s.packageId }))} className="font-mono text-xs font-medium text-accent-700 underline underline-offset-2">
                    {s.code}
                  </a>
                ) : (
                  <span className="font-mono text-xs">{s.code}</span>
                )}{' '}
                <span className="text-neutral-800">{t('pkg.versionShort', { n: s.versionNumber ?? '?' })}</span>
              </li>
            )
          })}
        </ul>
      </dd>
      {baseline.revisionComment && (
        <>
          <dt className="text-neutral-700">{t('project.meta.comment')}</dt>
          <dd className="min-w-0 break-words whitespace-pre-line text-neutral-900 sm:col-span-3">{baseline.revisionComment}</dd>
        </>
      )}
    </dl>
  )
}

/** «Grunnlag og historikk»: all baselines, newest first. */
function BaselineHistory({ baselines, selectedId, onShow }: { baselines: ProjectBaseline[]; selectedId: string; onShow: (id: string) => void }) {
  const { t } = useI18n()
  return (
    <div className="overflow-x-auto rounded border border-neutral-200 bg-white">
      <table className="w-full text-sm">
        <caption className="sr-only">{t('project.history.caption')}</caption>
        <thead className="bg-neutral-50 text-left text-xs text-neutral-700">
          <tr>
            {(['baseline', 'status', 'date', 'packages', 'requirements', 'comment'] as const).map((k) => (
              <th key={k} scope="col" className="px-3 py-2 font-medium">
                {t(`project.history.${k}`)}
              </th>
            ))}
            <th scope="col" className="px-3 py-2">
              <span className="sr-only">{t('project.history.show')}</span>
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-neutral-100">
          {[...baselines].reverse().map((b) => (
            <tr key={b.id} className={b.id === selectedId ? 'bg-accent-50' : undefined}>
              <td className="px-3 py-1.5 font-medium tabular-nums">{b.versionNumber}</td>
              <td className="px-3 py-1.5">
                <StatusBadge status={b.status} />
              </td>
              <td className="px-3 py-1.5 whitespace-nowrap">{formatDate(b.publishedAt ?? b.createdAt)}</td>
              <td className="px-3 py-1.5 tabular-nums">{b.packageVersionIds.length}</td>
              <td className="px-3 py-1.5 tabular-nums">{b.entries.length}</td>
              <td className="min-w-48 px-3 py-1.5 break-words whitespace-pre-line">{b.revisionComment}</td>
              <td className="px-3 py-1.5 text-right">
                {b.id === selectedId ? (
                  <span className="text-xs text-neutral-700">{t('project.history.shown')}</span>
                ) : (
                  <Button size="sm" onClick={() => onShow(b.id)}>
                    {t('project.history.show')}
                  </Button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function ProjectDetail({ id, initialTab, initialPackage }: { id: string; initialTab?: string; initialPackage?: string }) {
  const { t } = useI18n()
  const { data, loading } = useLibrary()
  const [author] = useAuthor()
  const { gate, dialog: authorDialog } = useAuthorGate(Boolean(author))
  const exec = usePackageCommand()
  const [issues, setIssues] = useState<ValidationIssue[]>([])
  const [selectedId, setSelectedId] = useState<string | undefined>(undefined)
  const [itemId, setItemId] = useState<string | undefined>(undefined)
  const [modal, setModal] = useState<Modal | undefined>(undefined)
  const [notice, setNotice] = useState('')
  const [tab, setTab] = useState<Tab>((TABS as readonly string[]).includes(initialTab ?? '') ? (initialTab as Tab) : 'overview')
  // Package code open in «Oversikt».
  const [openPackage, setOpenPackage] = useState<string | undefined>(initialPackage)
  // Following a link to this project (e.g. the path on a requirement page) sets tab and package from the address.
  const [fromAddress, setFromAddress] = useState({ initialTab, initialPackage })
  if (fromAddress.initialTab !== initialTab || fromAddress.initialPackage !== initialPackage) {
    setFromAddress({ initialTab, initialPackage })
    setTab((TABS as readonly string[]).includes(initialTab ?? '') ? (initialTab as Tab) : 'overview')
    setOpenPackage(initialPackage)
  }
  // Keep tab and open package in the address without new history entries, so Back from a requirement returns here.
  useEffect(() => {
    const p = data && findProject(data, id)
    if (!p) return
    const href = routeHref({ view: 'projects', id: p.code || p.id, ...(tab !== 'overview' ? { tab } : {}), ...(tab === 'overview' && openPackage ? { package: openPackage } : {}) })
    // Only while this project is still the page in the address: after navigating away, never write it back.
    const current = parseHash(window.location.hash)
    if (current.view !== 'projects' || (current.id !== p.code && current.id !== p.id)) return
    if (window.location.hash !== href) history.replaceState(history.state, '', href)
  }, [data, id, tab, openPackage])

  const back = (
    <a href={routeHref({ view: 'projects' })} className="text-sm font-medium text-accent-700 underline underline-offset-2">
      ← {t('project.back')}
    </a>
  )
  if (loading) return <p className="text-sm text-neutral-700">{t('ui.loading')}</p>
  const project = data && findProject(data, id)
  if (!data || !project)
    return (
      <>
        <PageHeader title={t('project.notFoundTitle')} />
        <EmptyState description={t('project.notFound')} action={back} />
      </>
    )

  const baselines = baselinesOf(data, project.id)
  const draft = draftBaseline(data, project.id)
  const current = latestPublishedBaseline(data, project.id)
  const selected = baselines.find((b) => b.id === selectedId) ?? draft ?? current
  const isDraft = selected?.status === 'draft'
  const previous = selected && isDraft ? previousPublishedBaseline(data, selected) : undefined
  const changes = current && !draft ? detectChangesFor(data, current) : []
  const counts = countChanges(changes)
  const progress = draft ? reviewProgress(draft) : undefined
  const close = () => setModal(undefined)

  /** Run a command; returns its issues (shown by the caller) and clears the notice. */
  const run = async (r: ProjectResult) => {
    setNotice('')
    return exec(r)
  }
  const runShown = async (r: ProjectResult) => {
    const found = await run(r)
    setIssues(found)
    return found
  }

  const rows = selected ? resolveEntries(data, selected) : []
  const openChanges = isDraft ? selected.items.filter((i) => !i.decision) : selected && selected.id === current?.id ? changes : []
  const changesBox =
    current && !draft ? (
      <section aria-labelledby="project-changes-heading" className="rounded border border-neutral-200 bg-white">
        <h2 id="project-changes-heading" className="border-b border-neutral-200 px-3 py-2 text-sm font-semibold text-neutral-800">
          {t('project.changes.title')}
        </h2>
        <div className="flex flex-wrap items-center justify-between gap-3 px-3 py-2.5">
          {changes.length ? (
            <ul className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm text-neutral-900" data-testid="project-change-counts">
              {CHANGE_TYPES.map((type) => (
                <li key={type} className="flex items-center gap-1.5">
                  <ChangeTypeBadge type={type} />
                  <span className="font-medium tabular-nums">{counts[type]}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-neutral-800">{t('project.changes.none', { n: current.versionNumber })}</p>
          )}
          <div className="flex flex-wrap gap-2">
            {changes.length > 0 ? (
              <Button
                variant="primary"
                onClick={gate(async () => {
                  if (!author) return
                  const r = startReview(data, project.id, author)
                  if (!(await runShown(r)).length && r.ok) {
                    setSelectedId(r.baselineId)
                    setItemId(undefined)
                    setTab('changes')
                  }
                })}
              >
                {t('project.action.startReview')}
              </Button>
            ) : (
              <Button
                onClick={gate(async () => {
                  if (!author) return
                  const r = startReview(data, project.id, author, undefined, {
                    allowEmpty: true,
                  })
                  if (!(await runShown(r)).length && r.ok) {
                    setSelectedId(r.baselineId)
                    setTab('changes')
                  }
                })}
              >
                {t('project.action.startEmptyReview')}
              </Button>
            )}
          </div>
        </div>
        {changes.length > 0 && <p className="border-t border-neutral-100 px-3 py-2 text-xs text-neutral-700">{t('project.changes.hint', { n: current.versionNumber + 1 })}</p>}
      </section>
    ) : undefined
  const extra =
    selected && isDraft
      ? (r: ResolvedEntry) => {
          const it = itemFor(selected, r.entry.requirementId)
          const code = r.code
          if (it && it.type !== 'deviationOnly')
            return (
              <button
                type="button"
                className="text-xs font-medium text-accent-700 underline underline-offset-2 hover:text-accent-800"
                onClick={() => {
                  setItemId(it.id)
                  setTab('changes')
                }}
              >
                {t('project.entries.showChange')}
              </button>
            )
          if (it?.type === 'deviationOnly')
            return (
              <Button
                size="sm"
                onClick={() =>
                  setModal({
                    kind: 'removeDeviation',
                    requirementId: r.entry.requirementId,
                    code,
                  })
                }
              >
                {t(it.decision === 'accept' ? 'project.action.undoLift' : 'project.action.removeDeviation')}
              </Button>
            )
          return (
            <>
              <Button
                size="sm"
                onClick={gate(() =>
                  setModal({
                    kind: 'addDeviation',
                    requirementId: r.entry.requirementId,
                    code,
                  }),
                )}
              >
                {t('project.action.addDeviation')}
              </Button>
              {r.deviation && (
                <Button
                  size="sm"
                  onClick={gate(() =>
                    setModal({
                      kind: 'liftDeviation',
                      requirementId: r.entry.requirementId,
                      code,
                    }),
                  )}
                >
                  {t('project.action.liftDeviation')}
                </Button>
              )}
            </>
          )
        }
      : undefined
  const packages = selected ? selected.packageVersionIds.map((pv) => sourcePackage(data, pv)) : []

  return (
    <>
      <Breadcrumbs
        label={t('ui.breadcrumb')}
        items={[
          { label: t('project.nav'), href: routeHref({ view: 'projects' }) },
          ...(tab === 'overview' && openPackage
            ? [{ label: project.code, href: routeHref({ view: 'projects', id: project.code }) }, { label: openPackage }]
            : [{ label: project.code }]),
        ]}
      />
      <PageHeader
        title={
          <>
            <span className="block font-mono text-sm font-medium break-all text-neutral-700">{project.code}</span>
            <span className="break-words">{project.name}</span>
          </>
        }
        intro={project.description}
      />

      <div className="flex flex-col gap-4">
        {!author && <ProjectAuthorNotice />}
        <IssueList issues={issues} title />
        {notice && (
          <p role="status" className="rounded border border-green-300 bg-green-50 px-3 py-2 text-sm text-green-900">
            {notice}
          </p>
        )}

        {!selected && (
          <TakeIntoUse
            data={data}
            project={project}
            author={author}
            gate={gate}
            run={async (r) => {
              const found = await run(r)
              if (!found.length) setNotice(t('project.take.done'))
              return found
            }}
          />
        )}

        {selected && (
          <section aria-labelledby="project-baseline-heading" className="rounded border border-neutral-200 bg-white">
            <h2 id="project-baseline-heading" className="sr-only">
              {t('project.baseline.label', { n: selected.versionNumber })}
            </h2>
            <div className="flex flex-wrap items-end justify-between gap-3 border-b border-neutral-200 px-3 py-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <Select
                  label={t('project.baseline.select')}
                  inline
                  labelClassName="whitespace-nowrap max-sm:sr-only"
                  value={selected.id}
                  onChange={(e) => {
                    setSelectedId(e.target.value)
                    setIssues([])
                    setNotice('')
                  }}
                  options={[...baselines].reverse().map((b) => ({ value: b.id, label: baselineLabel(t, b) }))}
                />
                <StatusBadge status={selected.status} />
                {selected.id === current?.id && <Badge tone="accent">{t('project.baseline.current')}</Badge>}
              </div>
              <div className="flex flex-wrap gap-2">
                {isDraft && (
                  <>
                    <Button
                      variant="primary"
                      disabled={!progress || progress.decided < progress.total}
                      title={
                        progress && progress.decided < progress.total
                          ? t('project.publish.blocked', {
                              count: progress.total - progress.decided,
                            })
                          : undefined
                      }
                      onClick={gate(() => setModal({ kind: 'publish' }))}
                    >
                      {t('project.action.publish')}
                    </Button>
                    <Button onClick={() => setModal({ kind: 'addPackage' })}>{t('project.action.addPackage')}</Button>
                    <Button variant="danger" onClick={() => setModal({ kind: 'discard' })}>
                      {t('project.action.discard')}
                    </Button>
                  </>
                )}
                {selected.status === 'published' && (
                  <Button variant="primary" onClick={() => setModal({ kind: 'export' })}>
                    {t('project.action.export')}
                  </Button>
                )}
              </div>
            </div>
            <p className="border-t border-neutral-200 px-3 py-2 text-sm text-neutral-700">
              {isDraft
                ? t('project.baseline.draftNotice', {
                    n: previous?.versionNumber ?? 1,
                  })
                : t('project.baseline.publishedNotice')}
            </p>
            {!isDraft && draft && (
              <p className="flex flex-wrap items-center gap-2 border-t border-neutral-200 px-3 py-2 text-sm text-neutral-800">
                {t('project.baseline.draftOpen', {
                  n: draft.versionNumber,
                  decided: progress?.decided ?? 0,
                  total: progress?.total ?? 0,
                })}
                <Button size="sm" onClick={() => setSelectedId(draft.id)}>
                  {t('project.action.openDraft')}
                </Button>
              </p>
            )}
          </section>
        )}

        {selected && (
          <>
            <div role="tablist" aria-label={t('project.tabs')} className="flex flex-wrap gap-1 border-b border-neutral-200">
              {TABS.map((k) => (
                <button
                  key={k}
                  type="button"
                  role="tab"
                  id={`project-tab-${k}`}
                  aria-selected={tab === k}
                  aria-controls="project-tabpanel"
                  onClick={() => setTab(k)}
                  className={cx(
                    '-mb-px flex items-center gap-1.5 border-b-2 px-3 py-2 text-sm font-medium',
                    tab === k ? 'border-accent-700 text-accent-800' : 'border-transparent text-neutral-700 hover:text-neutral-900',
                  )}
                >
                  {t(`project.tab.${k}`)}
                  {k === 'changes' && openChanges.length > 0 && <Badge tone="warning">{openChanges.length}</Badge>}
                </button>
              ))}
            </div>
            <div role="tabpanel" id="project-tabpanel" aria-labelledby={`project-tab-${tab}`} className="flex flex-col gap-4">
              {tab === 'overview' && (
                <ProjectOverview
                  openPackage={openPackage}
                  onOpenPackage={setOpenPackage}
                  project={project.code}
                  key={selected.id}
                  data={data}
                  baseline={selected}
                  changes={openChanges}
                  changesBox={changesBox}
                  onOpenChanges={() => setTab('changes')}
                  extra={extra}
                />
              )}
              {tab === 'changes' &&
                (isDraft ? (
                  <ReviewPanel data={data} draft={selected} previous={previous} author={author} run={run} selectedId={itemId} onSelect={setItemId} />
                ) : (
                  (changesBox ?? <p className="text-sm text-neutral-700">{t('project.baseline.publishedNotice')}</p>)
                ))}
              {tab === 'matrix' && <ProjectMatrix project={project.code} data={data} baseline={selected} changes={openChanges} />}
              {tab === 'history' && (
                <>
                  <BaselineHistory baselines={baselines} selectedId={selected.id} onShow={(id) => setSelectedId(id)} />
                  <section className="rounded border border-neutral-200 bg-white">
                    <BaselineMeta data={data} baseline={selected} />
                  </section>
                  <section aria-labelledby="project-entries-heading" className="flex flex-col gap-2">
                    <h2 id="project-entries-heading" className="text-sm font-semibold text-neutral-800">
                      {isDraft
                        ? t('project.entries.titleDraft', {
                            n: selected.versionNumber,
                          })
                        : t('project.entries.title', {
                            n: selected.versionNumber,
                          })}
                    </h2>
                    <EntriesTable
                      project={project.code}
                      rows={rows}
                      packages={packages}
                      linkRequirements
                      caption={t('project.entries.title', {
                        n: selected.versionNumber,
                      })}
                      extra={extra}
                    />
                  </section>
                  {!isDraft && selected.items.length > 0 && (
                    <section aria-labelledby="project-decisions-heading" className="flex flex-col gap-2">
                      <h2 id="project-decisions-heading" className="text-sm font-semibold text-neutral-800">
                        {t('project.decisions.title')}
                      </h2>
                      <DecisionsTable data={data} baseline={selected} />
                    </section>
                  )}
                </>
              )}
            </div>
          </>
        )}
        {!selected && changesBox}
      </div>

      {authorDialog}
      {selected && isDraft && author && (
        <>
          <TextCommandDialog
            open={modal?.kind === 'publish'}
            title={t('project.publish.title', { n: selected.versionNumber })}
            intro={t('project.publish.intro')}
            fields={[
              {
                label: t('project.field.revisionComment'),
                hint: t('project.publish.commentHint'),
              },
            ]}
            submitLabel={t('project.action.publish')}
            run={run}
            build={([c]) => publishBaseline(data, selected.id, c, author)}
            onClose={close}
            onDone={() => {
              setNotice(t('project.publish.done', { n: selected.versionNumber }))
              setSelectedId(selected.id)
            }}
          />
          <TextCommandDialog
            key={modal?.kind === 'addDeviation' ? modal.requirementId : 'add'}
            open={modal?.kind === 'addDeviation'}
            title={t('project.deviation.title', {
              code: modal?.kind === 'addDeviation' ? modal.code : '',
            })}
            intro={t('project.deviation.intro')}
            fields={[
              {
                label: t('project.field.deviationText'),
                hint: t('project.field.deviationTextHint'),
              },
              {
                label: t('project.field.comment'),
                hint: t('project.field.commentHint'),
                rows: 2,
              },
            ]}
            submitLabel={t('project.action.addDeviation')}
            run={run}
            build={([text, comment]) => (modal?.kind === 'addDeviation' ? addDeviation(data, selected.id, modal.requirementId, text, comment, author) : undefined)}
            onClose={close}
          />
          <TextCommandDialog
            key={modal?.kind === 'liftDeviation' ? modal.requirementId : 'lift'}
            open={modal?.kind === 'liftDeviation'}
            title={t('project.lift.title', {
              code: modal?.kind === 'liftDeviation' ? modal.code : '',
            })}
            intro={t('project.lift.intro')}
            fields={[
              {
                label: t('project.field.comment'),
                hint: t('project.field.commentHint'),
                rows: 2,
              },
            ]}
            submitLabel={t('project.action.liftDeviation')}
            run={run}
            build={([comment]) => (modal?.kind === 'liftDeviation' ? liftDeviation(data, selected.id, modal.requirementId, comment, author) : undefined)}
            onClose={close}
          />
        </>
      )}
      {selected && isDraft && (
        <>
          <AddPackageDialog
            open={modal?.kind === 'addPackage'}
            data={data}
            draft={selected}
            run={run}
            build={(packageId) => addPackageToReview(data, selected.id, packageId)}
            onClose={close}
          />
          <ConfirmDialog
            open={modal?.kind === 'removeDeviation'}
            title={t('project.removeDeviation.title', {
              code: modal?.kind === 'removeDeviation' ? modal.code : '',
            })}
            confirmLabel={t('project.action.removeDeviation')}
            confirmVariant="danger"
            onCancel={close}
            onConfirm={async () => {
              if (modal?.kind === 'removeDeviation') await runShown(removeDeviation(data, selected.id, modal.requirementId))
              close()
            }}
          >
            {t('project.removeDeviation.text')}
          </ConfirmDialog>
          <ConfirmDialog
            open={modal?.kind === 'discard'}
            title={t('project.discard.title', { n: selected.versionNumber })}
            confirmLabel={t('project.action.discard')}
            confirmVariant="danger"
            onCancel={close}
            onConfirm={async () => {
              const found = await runShown(discardDraftBaseline(data, selected.id))
              close()
              if (!found.length) {
                setSelectedId(undefined)
                setItemId(undefined)
              }
            }}
          >
            {t('project.discard.text', {
              n: selected.versionNumber,
              from: previous?.versionNumber ?? 1,
            })}
          </ConfirmDialog>
        </>
      )}
      {selected && selected.status === 'published' && (
        <ExportProjectDialog
          key={selected.id}
          open={modal?.kind === 'export'}
          data={data}
          project={project}
          baseline={selected}
          onClose={close}
          onExported={(name) => {
            close()
            setNotice(t('project.export.done', { file: name }))
          }}
        />
      )}
    </>
  )
}
