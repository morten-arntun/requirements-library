import { useState } from 'react'
import { formatDate } from '../../core/time'
import type { ProjectFileCheck } from '../../import-export/projectFile'
import { resolveEntries, sourcePackage } from '../../modules/projects'
import { Button, PageHeader, Select, StatusBadge } from '../components'
import { useI18n } from '../i18n/I18nContext'
import { IssueList as ImportIssueList } from '../import-export/IssueList'
import { authorText } from '../packages/helpers'
import { DecisionsTable } from './DecisionsTable'
import { EntriesTable } from './EntriesTable'
import { baselineLabel } from './labels'
import { ReadOnlyBadge } from './shared'

/**
 * Read-only viewer for a project file (docs/projects.md "Open a project file").
 * Shows the hash check, the project, its baseline(s), entries, decisions and deviations.
 * Nothing is written to the library and there are no edit controls.
 */
export function ProjectFileViewer({ fileName, check, onClose }: { fileName: string; check: ProjectFileCheck; onClose: () => void }) {
  const { t } = useI18n()
  const doc = check.document
  const baselines = doc ? [...doc.projectBaselines].sort((a, b) => b.versionNumber - a.versionNumber) : []
  const [selectedId, setSelectedId] = useState(baselines[0]?.id)
  const baseline = baselines.find((b) => b.id === selectedId) ?? baselines[0]
  const project = doc?.projects[0]

  const closeButton = <Button onClick={onClose}>{t('project.viewer.close')}</Button>

  return (
    <>
      <PageHeader
        title={
          <>
            <span className="block text-sm font-medium break-all text-neutral-700">{t('project.viewer.title')}</span>
            <span className="break-words">{project ? `${project.code} ${project.name}` : fileName}</span>
          </>
        }
        intro={t('project.viewer.intro', { file: fileName })}
        actions={closeButton}
      />
      <div className="flex flex-col gap-4" data-testid="project-file-viewer">
        {!check.valid ? (
          <div className="flex flex-col gap-2">
            <ImportIssueList title={t('project.viewer.invalid')} issues={check.issues} tone="error" />
          </div>
        ) : check.hashOk ? (
          <p role="status" className="rounded border border-green-300 bg-green-50 px-3 py-2 text-sm text-green-900" data-testid="project-file-hash">
            <span className="font-semibold">✓ {t('project.viewer.verified')}</span> {t('project.viewer.verifiedText')}
          </p>
        ) : (
          <div role="alert" className="rounded border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-900" data-testid="project-file-hash">
            <p className="font-semibold">⚠ {t('project.viewer.modified')}</p>
            <p className="mt-0.5">{t('project.viewer.modifiedText')}</p>
          </div>
        )}

        {doc && project && baseline && (
          <>
            <section aria-labelledby="viewer-baseline-heading" className="rounded border border-neutral-200 bg-white">
              <h2 id="viewer-baseline-heading" className="sr-only">
                {t('project.baseline.label', { n: baseline.versionNumber })}
              </h2>
              <div className="flex flex-wrap items-center gap-2 border-b border-neutral-200 px-3 py-2.5">
                {baselines.length > 1 ? (
                  <Select
                    label={t('project.baseline.select')}
                    inline
                    labelClassName="whitespace-nowrap max-sm:sr-only"
                    value={baseline.id}
                    onChange={(e) => setSelectedId(e.target.value)}
                    options={baselines.map((b) => ({ value: b.id, label: baselineLabel(t, b) }))}
                  />
                ) : (
                  <span className="text-sm font-semibold text-neutral-900">{baselineLabel(t, baseline)}</span>
                )}
                <StatusBadge status={baseline.status} />
                <ReadOnlyBadge />
                {doc.header.redacted && <span className="text-xs text-neutral-700">{t('project.viewer.redacted')}</span>}
              </div>
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 px-3 py-2.5 text-sm sm:grid-cols-[auto_1fr_auto_1fr]">
                <dt className="text-neutral-700">{t('project.meta.author')}</dt>
                <dd className="min-w-0 break-words text-neutral-900">{authorText(baseline.author)}</dd>
                <dt className="text-neutral-700">{t('project.meta.publishedAt')}</dt>
                <dd className="text-neutral-900">{baseline.publishedAt ? formatDate(baseline.publishedAt) : '–'}</dd>
                <dt className="text-neutral-700">{t('project.viewer.library')}</dt>
                <dd className="min-w-0 break-words text-neutral-900">{doc.library.name}</dd>
                <dt className="text-neutral-700">{t('project.viewer.exported')}</dt>
                <dd className="text-neutral-900">{formatDate(doc.header.createdAt)}</dd>
                <dt className="text-neutral-700">{t('project.meta.packages')}</dt>
                <dd className="min-w-0 font-mono text-xs break-words text-neutral-900 sm:col-span-3">
                  {baseline.packageVersionIds
                    .map((id) => sourcePackage(doc, id))
                    .map((s) => `${s.code} ${t('pkg.versionShort', { n: s.versionNumber ?? '?' })}`)
                    .join(', ')}
                </dd>
                {baseline.revisionComment && (
                  <>
                    <dt className="text-neutral-700">{t('project.meta.comment')}</dt>
                    <dd className="min-w-0 break-words whitespace-pre-line text-neutral-900 sm:col-span-3">{baseline.revisionComment}</dd>
                  </>
                )}
              </dl>
            </section>

            <section aria-labelledby="viewer-entries-heading" className="flex flex-col gap-2">
              <h2 id="viewer-entries-heading" className="text-sm font-semibold text-neutral-800">
                {t('project.entries.title', { n: baseline.versionNumber })}
              </h2>
              <EntriesTable
                key={baseline.id}
                rows={resolveEntries(doc, baseline)}
                packages={baseline.packageVersionIds.map((id) => sourcePackage(doc, id))}
                caption={t('project.entries.title', { n: baseline.versionNumber })}
              />
            </section>

            <section aria-labelledby="viewer-decisions-heading" className="flex flex-col gap-2">
              <h2 id="viewer-decisions-heading" className="text-sm font-semibold text-neutral-800">
                {t('project.decisions.title')}
              </h2>
              <DecisionsTable data={doc} baseline={baseline} />
            </section>
          </>
        )}
        <div>{closeButton}</div>
      </div>
    </>
  )
}
