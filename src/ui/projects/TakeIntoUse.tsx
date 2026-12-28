import { useState } from 'react'
import type { Author, LibraryData, Project } from '../../core/models'
import type { ValidationIssue } from '../../core/validation/schemaValidator'
import { formatDate } from '../../core/time'
import { latestPublishedPackageVersion, sortedPackages } from '../../modules/packages'
import { planTakeIntoUse, takeIntoUse, type ProjectResult } from '../../modules/projects'
import { Button, TextField } from '../components'
import { useI18n } from '../i18n/I18nContext'
import { IssueList, TextArea } from '../packages/shared'
import { Checkbox } from './shared'

/** Show a filter field when there are more packages than this. */
const FILTER_FROM = 8

/** «Ta i bruk» for a new project: choose packages, see the versions used, revision comment. */
export function TakeIntoUse({
  data,
  project,
  author,
  run,
  gate,
}: {
  data: LibraryData
  project: Project
  author: Author | undefined
  run: (r: ProjectResult) => Promise<ValidationIssue[]>
  gate: (fn: () => void) => () => void
}) {
  const { t } = useI18n()
  const [chosen, setChosen] = useState<string[]>([])
  const [comment, setComment] = useState('')
  const [filter, setFilter] = useState('')
  const [issues, setIssues] = useState<ValidationIssue[]>([])
  const packages = sortedPackages(data).map((p) => ({ p, pv: latestPublishedPackageVersion(data, p.id) }))
  const q = filter.trim().toLocaleLowerCase()
  const shown = q ? packages.filter(({ p }) => `${p.code} ${p.name}`.toLocaleLowerCase().includes(q)) : packages
  const plan = planTakeIntoUse(data, chosen)

  const submit = gate(async () => {
    if (!author) return
    setIssues(await run(takeIntoUse(data, project.id, chosen, comment, author)))
  })

  return (
    <section aria-labelledby="project-take-heading" className="rounded border border-neutral-200 bg-white">
      <h2 id="project-take-heading" className="border-b border-neutral-200 px-3 py-2 text-sm font-semibold text-neutral-800">
        {t('project.take.title')}
      </h2>
      <form
        noValidate
        className="flex flex-col gap-3 p-3"
        onSubmit={(e) => {
          e.preventDefault()
          submit()
        }}
      >
        <p className="text-sm text-neutral-800">{t('project.take.intro')}</p>
        {packages.length === 0 ? (
          <p className="text-sm text-neutral-700">{t('project.take.noPackages')}</p>
        ) : (
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1 text-sm font-semibold text-neutral-800">{t('project.take.packages')}</legend>
            {packages.length > FILTER_FROM && <TextField label={t('project.take.filter')} type="search" value={filter} onChange={(e) => setFilter(e.target.value)} />}
            <ul className="flex max-h-80 flex-col gap-1.5 overflow-y-auto rounded border border-neutral-200 p-2">
              {shown.map(({ p, pv }) => (
                <li key={p.id}>
                  <Checkbox
                    label={
                      <>
                        <span className="font-mono text-xs font-medium">{p.code}</span> {p.name}
                      </>
                    }
                    hint={
                      pv
                        ? t('project.take.versionUsed', { n: pv.versionNumber, date: formatDate(pv.publishedAt ?? pv.lastChange) })
                        : t('project.take.unpublished')
                    }
                    disabled={!pv}
                    checked={chosen.includes(p.id)}
                    onChange={(on) => setChosen((c) => (on ? [...c, p.id] : c.filter((x) => x !== p.id)))}
                  />
                </li>
              ))}
            </ul>
          </fieldset>
        )}
        {chosen.length > 0 && (
          <p className="text-sm text-neutral-800" role="status">
            {t('project.take.summary', { count: plan.requirementCount, packages: plan.packageVersions.length })}
            {plan.withdrawnCount > 0 && <span className="block text-amber-900">{t('project.take.withdrawn', { count: plan.withdrawnCount })}</span>}
          </p>
        )}
        <TextArea label={t('project.field.revisionComment')} hint={t('project.take.commentHint')} rows={2} value={comment} onChange={(e) => setComment(e.target.value)} required />
        <IssueList issues={issues} />
        <div>
          <Button variant="primary" type="submit" disabled={chosen.length === 0}>
            {t('project.action.takeIntoUse')}
          </Button>
        </div>
      </form>
    </section>
  )
}
