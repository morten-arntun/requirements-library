import { useId, useState } from 'react'
import { formatDate } from '../../core/time'
import type { ProjectFileCheck } from '../../import-export/projectFile'
import { projectSummaries, reviewProgress } from '../../modules/projects'
import { Badge, Button, cx, EmptyState, PageHeader } from '../components'
import { useI18n } from '../i18n/I18nContext'
import { routeHref } from '../routing'
import { slugFor } from '../slugs'
import { useLibrary } from '../storage/LibraryContext'
import { CreateProjectDialog } from './CreateProjectDialog'
import { ProjectFileViewer } from './ProjectFileViewer'

/** «Åpne prosjektfil»: a file picker styled as a button. Reads the file, never writes anything. */
export function OpenProjectFileButton({ onOpened }: { onOpened: (fileName: string, check: ProjectFileCheck) => void }) {
  const { t } = useI18n()
  const inputId = useId()
  const [busy, setBusy] = useState(false)
  return (
    <>
      <input
        id={inputId}
        type="file"
        accept=".json,application/json"
        className="peer sr-only"
        data-testid="project-file-input"
        disabled={busy}
        onChange={async (e) => {
          const file = e.target.files?.[0]
          e.target.value = ''
          if (!file) return
          setBusy(true)
          try {
            // Loaded on demand: keeps the schema validator out of the main bundle.
            const { verifyProjectFile } = await import('../../import-export/projectFile')
            onOpened(file.name, await verifyProjectFile(await file.text()))
          } finally {
            setBusy(false)
          }
        }}
      />
      <label
        htmlFor={inputId}
        className={cx(
          'inline-flex h-9 cursor-pointer items-center rounded border border-neutral-300 bg-white px-3.5 text-sm font-medium whitespace-nowrap text-neutral-900 hover:bg-neutral-100',
          'peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent-700',
          busy && 'cursor-not-allowed opacity-50',
        )}
      >
        {t('project.action.openFile')}
      </label>
    </>
  )
}

export function ProjectList() {
  const { t } = useI18n()
  const { data, loading } = useLibrary()
  const [creating, setCreating] = useState(false)
  const [opened, setOpened] = useState<{ fileName: string; check: ProjectFileCheck } | undefined>(undefined)

  if (opened) return <ProjectFileViewer fileName={opened.fileName} check={opened.check} onClose={() => setOpened(undefined)} />

  const rows = data ? projectSummaries(data) : []

  return (
    <>
      <PageHeader
        title={t('project.title')}
        intro={t('project.intro')}
        actions={
          <>
            <OpenProjectFileButton onOpened={(fileName, check) => setOpened({ fileName, check })} />
            {data && (
              <Button variant="primary" onClick={() => setCreating(true)}>
                {t('project.action.create')}
              </Button>
            )}
          </>
        }
      />
      {loading ? (
        <p className="text-sm text-neutral-700">{t('ui.loading')}</p>
      ) : !data ? (
        <EmptyState description={t('project.noLibrary')} />
      ) : rows.length === 0 ? (
        <EmptyState title={t('project.emptyTitle')} description={t('project.empty')} />
      ) : (
        <div className="overflow-x-auto rounded border border-neutral-200 bg-white">
          <table className="w-full text-left text-sm">
            <caption className="sr-only">{t('project.list.caption')}</caption>
            <thead className="border-b border-neutral-200 bg-neutral-50 text-xs text-neutral-700">
              <tr>
                <th scope="col" className="px-3 py-2 font-semibold">
                  {t('project.list.project')}
                </th>
                <th scope="col" className="hidden px-3 py-2 font-semibold whitespace-nowrap sm:table-cell">
                  {t('project.list.baseline')}
                </th>
                <th scope="col" className="hidden px-3 py-2 font-semibold sm:table-cell">
                  {t('project.list.changes')}
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ project, current, draft, openChanges }) => {
                const progress = draft && reviewProgress(draft)
                const baselineCell = current?.publishedAt ? (
                  <>
                    {t('project.baseline.label', { n: current.versionNumber })}
                    <span className="block text-xs text-neutral-600">{formatDate(current.publishedAt)}</span>
                  </>
                ) : (
                  <span className="text-neutral-700">{t('project.list.notInUse')}</span>
                )
                const badges = (
                  <span className="flex flex-wrap gap-1.5">
                    {current &&
                      (openChanges > 0 ? (
                        <Badge tone="warning">{t('project.list.openChanges', { count: openChanges })}</Badge>
                      ) : (
                        <Badge tone="success">{t('project.list.upToDate')}</Badge>
                      ))}
                    {draft && progress && <Badge tone="accent">{t('project.list.reviewing', { decided: progress.decided, total: progress.total })}</Badge>}
                  </span>
                )
                return (
                  <tr key={project.id} className="border-b border-neutral-100 align-top last:border-0">
                    <td className="min-w-32 px-3 py-2 text-neutral-900">
                      <a
                        href={routeHref(slugFor(data, { view: 'projects', id: project.id }))}
                        className="mb-0.5 block font-mono text-sm font-medium [overflow-wrap:anywhere] text-accent-700 underline underline-offset-2"
                      >
                        {project.code}
                      </a>
                      <span className="break-words">{project.name}</span>
                      {/* Narrow screens: baseline and badges under the name instead of in their own columns. */}
                      <div className="mt-1.5 flex flex-col gap-1 text-sm text-neutral-800 sm:hidden">
                        <div>{baselineCell}</div>
                        {badges}
                      </div>
                    </td>
                    <td className="hidden px-3 py-2 whitespace-nowrap text-neutral-800 sm:table-cell">{baselineCell}</td>
                    <td className="hidden px-3 py-2 sm:table-cell">{badges}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
      <CreateProjectDialog open={creating} onClose={() => setCreating(false)} />
    </>
  )
}
