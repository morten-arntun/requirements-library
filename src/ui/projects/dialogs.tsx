import { useState } from 'react'
import type { LibraryData, Project, ProjectBaseline } from '../../core/models'
import type { ValidationIssue } from '../../core/validation/schemaValidator'
import { nowUtc } from '../../core/time'
import { latestPublishedPackageVersion, sortedPackages } from '../../modules/packages'
import type { ProjectResult } from '../../modules/projects'
import { Button, Dialog, Select } from '../components'
import { useI18n } from '../i18n/I18nContext'
import { downloadTextFile } from '../import-export/download'
import { IssueList, TextArea } from '../packages/shared'
import { Checkbox } from './shared'

type Run = (r: ProjectResult) => Promise<ValidationIssue[]>

/**
 * Dialog with one or two required text fields and a submit button. `build` returns the
 * command for the entered values; the dialog closes when it was saved.
 */
export function TextCommandDialog({
  open,
  title,
  intro,
  fields,
  submitLabel,
  submitVariant = 'primary',
  run,
  build,
  onClose,
  onDone,
}: {
  open: boolean
  title: string
  intro?: string
  fields: { label: string; hint?: string; rows?: number }[]
  submitLabel: string
  submitVariant?: 'primary' | 'danger'
  run: Run
  build: (values: string[]) => ProjectResult | undefined
  onClose: () => void
  onDone?: () => void
}) {
  const { t } = useI18n()
  const [values, setValues] = useState<string[]>(fields.map(() => ''))
  const [issues, setIssues] = useState<ValidationIssue[]>([])
  const formId = `project-text-dialog-${title.replace(/\W+/g, '-')}`
  const close = () => {
    setValues(fields.map(() => ''))
    setIssues([])
    onClose()
  }
  return (
    <Dialog
      open={open}
      onClose={close}
      title={title}
      footer={
        <>
          <Button onClick={close}>{t('action.cancel')}</Button>
          <Button variant={submitVariant} type="submit" form={formId}>
            {submitLabel}
          </Button>
        </>
      }
    >
      <form
        id={formId}
        noValidate
        className="flex flex-col gap-3"
        onSubmit={async (e) => {
          e.preventDefault()
          const r = build(values)
          if (!r) return
          const found = await run(r)
          setIssues(found)
          if (!found.length) {
            close()
            onDone?.()
          }
        }}
      >
        {intro && <p className="text-neutral-800">{intro}</p>}
        {fields.map((f, i) => (
          <TextArea
            key={i}
            label={f.label}
            hint={f.hint}
            rows={f.rows ?? 3}
            required
            value={values[i] ?? ''}
            onChange={(e) => setValues((v) => v.map((x, j) => (j === i ? e.target.value : x)))}
          />
        ))}
        <IssueList issues={issues} />
      </form>
    </Dialog>
  )
}

/** «Legg til kravpakke» during a review: packages with a published version not yet in the draft. */
export function AddPackageDialog({
  open,
  data,
  draft,
  run,
  build,
  onClose,
}: {
  open: boolean
  data: LibraryData
  draft: ProjectBaseline
  run: Run
  build: (packageId: string) => ProjectResult
  onClose: () => void
}) {
  const { t } = useI18n()
  const used = new Set(draft.packageVersionIds.map((id) => data.packageVersions.find((v) => v.id === id)?.packageId))
  const candidates = sortedPackages(data)
    .filter((p) => !used.has(p.id))
    .map((p) => ({ p, pv: latestPublishedPackageVersion(data, p.id) }))
    .filter((x) => x.pv)
  const [packageId, setPackageId] = useState('')
  const [issues, setIssues] = useState<ValidationIssue[]>([])
  const chosen = packageId || candidates[0]?.p.id || ''
  const close = () => {
    setPackageId('')
    setIssues([])
    onClose()
  }
  return (
    <Dialog
      open={open}
      onClose={close}
      title={t('project.addPackage.title')}
      footer={
        <>
          <Button onClick={close}>{t('action.cancel')}</Button>
          <Button
            variant="primary"
            disabled={!chosen}
            onClick={async () => {
              const found = await run(build(chosen))
              setIssues(found)
              if (!found.length) close()
            }}
          >
            {t('project.addPackage.submit')}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <p className="text-neutral-800">{t('project.addPackage.intro')}</p>
        {candidates.length ? (
          <Select
            label={t('project.addPackage.package')}
            value={chosen}
            onChange={(e) => setPackageId(e.target.value)}
            options={candidates.map(({ p, pv }) => ({ value: p.id, label: `${p.code} – ${p.name} (${t('pkg.versionLabel', { n: pv!.versionNumber })})` }))}
          />
        ) : (
          <p className="text-neutral-700">{t('project.addPackage.none')}</p>
        )}
        <IssueList issues={issues} />
      </div>
    </Dialog>
  )
}

/** «Eksporter prosjektfil» with options: earlier baselines, anonymise authors, omit source references. */
export function ExportProjectDialog({
  open,
  data,
  project,
  baseline,
  onClose,
  onExported,
}: {
  open: boolean
  data: LibraryData
  project: Project
  baseline: ProjectBaseline
  onClose: () => void
  onExported: (fileName: string) => void
}) {
  const { t } = useI18n()
  const [includeHistory, setIncludeHistory] = useState(false)
  const [anonymiseAuthor, setAnonymiseAuthor] = useState(false)
  const [omitSourceReferences, setOmitSourceReferences] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const hasHistory = baseline.versionNumber > 1
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={t('project.export.title', { n: baseline.versionNumber })}
      footer={
        <>
          <Button onClick={onClose}>{t('action.cancel')}</Button>
          <Button
            variant="primary"
            disabled={busy}
            onClick={async () => {
              setBusy(true)
              setError('')
              // Loaded on demand: keeps the schema validator out of the main bundle.
              const { exportProjectFile, projectFileName, ProjectExportError } = await import('../../import-export/projectFile')
              const { FigureExportError } = await import('../../import-export/figures')
              try {
                const createdAt = nowUtc()
                const text = await exportProjectFile(data, project.id, baseline.id, {
                  createdAt,
                  includeHistory: hasHistory && includeHistory,
                  anonymiseAuthor,
                  omitSourceReferences,
                  anonymousAuthorTitle: t('export.anonymousAuthor'),
                })
                const name = projectFileName(project.code, baseline.versionNumber, createdAt)
                downloadTextFile(name, text)
                onExported(name)
              } catch (e) {
                setError(
                  e instanceof ProjectExportError
                    ? t(e.code)
                    : e instanceof FigureExportError
                      ? t('svg.export.blocked', { items: e.items.join(', ') })
                      : e instanceof Error
                        ? e.message
                        : String(e),
                )
              } finally {
                setBusy(false)
              }
            }}
          >
            {t('project.export.submit')}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <p className="text-neutral-800">{t('project.export.intro')}</p>
        <Checkbox
          label={t('project.export.includeHistory')}
          hint={hasHistory ? t('project.export.includeHistoryHint', { n: baseline.versionNumber }) : t('project.export.noHistory')}
          checked={hasHistory && includeHistory}
          disabled={!hasHistory}
          onChange={setIncludeHistory}
        />
        <Checkbox label={t('export.anonymiseAuthor')} checked={anonymiseAuthor} onChange={setAnonymiseAuthor} />
        <Checkbox label={t('export.omitSourceReferences')} checked={omitSourceReferences} onChange={setOmitSourceReferences} />
        <p className="text-xs text-neutral-700">{t('project.export.readOnlyHint')}</p>
        {error && (
          <p role="alert" className="text-sm text-red-700">
            {error}
          </p>
        )}
      </div>
    </Dialog>
  )
}
