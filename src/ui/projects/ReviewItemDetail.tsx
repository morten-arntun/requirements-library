import { DisplayToggles, RequirementContent } from '../requirements/Display'
import { useState } from 'react'
import type { Author, LibraryData, ProjectBaseline, Requirement, RequirementVersion, ReviewItem } from '../../core/models'
import type { ValidationIssue } from '../../core/validation/schemaValidator'
import { formatDate } from '../../core/time'
import { diffWords } from '../../modules/revisions/diff'
import { decide, defaultDeviationVersion, deviationVersionChoices, refsOfPackageVersions, sourcePackage, undecide, type Decision, type ProjectResult } from '../../modules/projects'
import { Button, ObligationBadge, Select, StatusBadge } from '../components'
import { useI18n } from '../i18n/I18nContext'
import { authorText } from '../packages/helpers'
import { IssueList, TextArea } from '../packages/shared'
import { DiffText } from '../requirements/Compare'
import { PlainText } from '../requirements/parts'
import { ChangeTypeBadge, DecisionBadge } from './shared'

type ReadData = Pick<LibraryData, 'requirements' | 'requirementVersions' | 'packages' | 'packageVersions'>

function VersionBox({ v, label }: { v: RequirementVersion; label: string }) {
  const { t } = useI18n()
  return (
    <div className="min-w-0 rounded border border-neutral-200 px-2.5 py-2">
      <p className="mb-1 flex flex-wrap items-center gap-1.5 text-xs font-medium text-neutral-700">
        {label} · {t('project.entries.versionValue', { n: v.versionNumber })}
        <ObligationBadge obligation={v.obligation} />
        {v.verificationMethod && (
          <span>
            {t('req.field.verificationMethod')}: {t(`verification.${v.verificationMethod}`)}
          </span>
        )}
      </p>
      <p className="text-sm font-semibold break-words text-neutral-900">{v.title}</p>
      <div className="mt-1 text-sm">
        <RequirementContent version={v} alwaysText />
      </div>
    </div>
  )
}

function RevisionComment({ v }: { v: RequirementVersion }) {
  const { t } = useI18n()
  return (
    <div className="min-w-0 rounded border border-neutral-200 px-2 py-1.5">
      <p className="text-xs font-medium text-neutral-700">{t('req.compare.commentOf', { n: v.versionNumber })}</p>
      {v.revisionComment ? <PlainText text={v.revisionComment} className="text-sm" /> : <p className="text-sm text-neutral-700">{t('req.compare.noComment')}</p>}
    </div>
  )
}

/** Old vs new for one review item: word diff of title and text, both revision comments and the source package. */
export function ItemComparison({ data, item, baseline }: { data: ReadData; item: ReviewItem; baseline: ProjectBaseline }) {
  const { t } = useI18n()
  const versions = new Map(data.requirementVersions.map((v) => [v.id, v]))
  const req: Requirement | undefined = data.requirements.find((r) => r.id === item.requirementId)
  const entry = baseline.entries.find((e) => e.requirementId === item.requirementId)
  const from = item.fromVersionId ? versions.get(item.fromVersionId) : undefined
  const to = item.toVersionId ? versions.get(item.toVersionId) : undefined
  const current = entry ? versions.get(entry.requirementVersionId) : undefined
  const sources = (entry?.sourcePackageVersionIds ?? []).map((id) => sourcePackage(data, id))
  const pkgFromItem = sources.length
    ? sources
    : (refsOfPackageVersions(data, baseline.packageVersionIds).get(item.requirementId)?.packageVersionIds ?? []).map((id) => sourcePackage(data, id))
  const lastEvent = req?.lifecycle?.[req.lifecycle.length - 1]

  return (
    <div className="flex flex-col gap-3">
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
        <dt className="text-neutral-700">{t('project.item.source')}</dt>
        <dd className="min-w-0 font-mono text-xs break-words text-neutral-900">
          {pkgFromItem.length ? pkgFromItem.map((s) => `${s.code} ${t('pkg.versionShort', { n: s.versionNumber ?? '?' })}`).join(', ') : '–'}
        </dd>
      </dl>
      <DisplayToggles />

      {item.type === 'updated' && from && to && (
        <>
          <p className="text-xs text-neutral-700">
            <del className="bg-red-100 px-0.5 text-red-900">{t('req.compare.removed')}</del> <ins className="bg-green-100 px-0.5 text-green-900">{t('req.compare.added')}</ins>{' '}
            {t('project.item.fromTo', { from: from.versionNumber, to: to.versionNumber })}
          </p>
          <div>
            <h4 className="mb-1 text-sm font-semibold text-neutral-800">{t('req.field.title')}</h4>
            <DiffText segments={diffWords(from.title, to.title)} label={t('req.field.title')} />
          </div>
          <div>
            <h4 className="mb-1 text-sm font-semibold text-neutral-800">{t('req.field.text')}</h4>
            <DiffText segments={diffWords(from.text, to.text)} label={t('req.field.text')} />
          </div>
          {from.verificationMethod !== to.verificationMethod && (
            <p className="text-sm">
              {t('req.field.verificationMethod')}: {t(`verification.${from.verificationMethod ?? 'unspecified'}`)} → {t(`verification.${to.verificationMethod ?? 'unspecified'}`)}
            </p>
          )}
          {from.obligation !== to.obligation && (
            <p className="flex flex-wrap items-center gap-1.5 text-sm text-neutral-800">
              {t('req.field.obligation')}: <ObligationBadge obligation={from.obligation} /> → <ObligationBadge obligation={to.obligation} />
            </p>
          )}
          <div className="grid gap-2 sm:grid-cols-2">
            <RevisionComment v={from} />
            <RevisionComment v={to} />
          </div>
        </>
      )}
      {item.type === 'added' && to && (
        <>
          <VersionBox v={to} label={t('project.item.newVersion')} />
          <RevisionComment v={to} />
        </>
      )}
      {(item.type === 'removed' || item.type === 'withdrawn' || item.type === 'deviationOnly') && (from ?? current) && (
        <VersionBox v={(from ?? current)!} label={t('project.item.currentVersion')} />
      )}
      {item.type === 'withdrawn' && lastEvent?.status === 'withdrawn' && (
        <div className="rounded border border-red-200 bg-red-50 px-2.5 py-2 text-sm text-red-900">
          <p className="flex flex-wrap items-center gap-1.5 font-medium">
            <StatusBadge status="withdrawn" /> {formatDate(lastEvent.at)} · {authorText(lastEvent.author)}
          </p>
          <PlainText text={lastEvent.comment} className="mt-1" />
        </div>
      )}
      {item.type === 'removed' && <p className="text-sm text-neutral-800">{t('project.item.removedHint')}</p>}
    </div>
  )
}

/** The decision recorded on an item (read-only). */
export function DecisionSummary({ data, item }: { data: ReadData; item: ReviewItem }) {
  const { t } = useI18n()
  if (!item.decision) return null
  const chosen = item.chosenVersionId ? data.requirementVersions.find((v) => v.id === item.chosenVersionId) : undefined
  return (
    <div className="rounded border border-neutral-200 bg-neutral-50 px-2.5 py-2 text-sm">
      <p className="flex flex-wrap items-center gap-1.5 font-medium text-neutral-900">
        <DecisionBadge item={item} />
        {item.decidedAt && formatDate(item.decidedAt)}
        {item.author && <span className="font-normal text-neutral-700">· {authorText(item.author)}</span>}
      </p>
      {item.comment && <PlainText text={item.comment} className="mt-1" />}
      {chosen && item.decision === 'deviation' && <p className="mt-1 text-xs text-neutral-700">{t('project.decision.keptVersion', { n: chosen.versionNumber })}</p>}
      {item.deviationText && (
        <div className="mt-1.5 border-l-2 border-amber-400 pl-2">
          <p className="text-xs font-medium text-neutral-700">{t('project.field.deviationText')}</p>
          <PlainText text={item.deviationText} />
        </div>
      )}
    </div>
  )
}

/** Godta / Avvis / Avvik with a required comment; Avvik also needs a version choice and a deviation text. */
export function DecisionForm({
  data,
  baseline,
  previousVersionId,
  item,
  author,
  run,
  onDecided,
}: {
  data: LibraryData
  baseline: ProjectBaseline
  previousVersionId?: string
  item: ReviewItem
  author: Author | undefined
  run: (r: ProjectResult) => Promise<ValidationIssue[]>
  onDecided: () => void
}) {
  const { t } = useI18n()
  const [decision, setDecision] = useState<Decision | undefined>(item.decision)
  const [comment, setComment] = useState(item.comment ?? '')
  const [deviationText, setDeviationText] = useState(item.deviationText ?? '')
  const choices = deviationVersionChoices(item)
  const prevEntry = previousVersionId ? { requirementId: item.requirementId, requirementVersionId: previousVersionId, sourcePackageVersionIds: [] } : undefined
  const [chosen, setChosen] = useState(item.chosenVersionId ?? defaultDeviationVersion(item, prevEntry) ?? choices[0] ?? '')
  const [issues, setIssues] = useState<ValidationIssue[]>([])
  const versions = new Map(data.requirementVersions.map((v) => [v.id, v]))
  const options: Decision[] = item.type === 'deviationOnly' ? ['deviation'] : ['accept', 'reject', 'deviation']
  const effect = (d: Decision) => t(`project.effect.${item.type === 'withdrawn' ? 'removed' : item.type}.${d}` as 'project.effect.updated.accept')

  return (
    <form
      noValidate
      className="flex flex-col gap-3 border-t border-neutral-200 pt-3"
      onSubmit={async (e) => {
        e.preventDefault()
        if (!author || !decision) return
        const found = await run(
          decide(
            data,
            baseline.id,
            item.id,
            decision,
            { comment, deviationText, chosenVersionId: decision === 'deviation' && item.type !== 'deviationOnly' ? chosen : undefined },
            author,
          ),
        )
        setIssues(found)
        if (!found.length) onDecided()
      }}
    >
      <fieldset className="flex flex-col gap-1.5">
        <legend className="mb-1 text-sm font-semibold text-neutral-800">{t('project.decision.legend')}</legend>
        <div className="flex flex-wrap gap-2" role="group">
          {options.map((d) => (
            <Button
              key={d}
              aria-pressed={decision === d}
              variant={decision === d ? 'primary' : 'secondary'}
              onClick={() => {
                setDecision(d)
                setIssues([])
              }}
            >
              {t(`project.decision.${d}`)}
            </Button>
          ))}
        </div>
        {decision && <p className="text-xs text-neutral-700">{effect(decision)}</p>}
      </fieldset>
      {decision === 'deviation' && choices.length > 1 && (
        <Select
          label={t('project.field.chosenVersion')}
          value={chosen}
          onChange={(e) => setChosen(e.target.value)}
          options={choices.map((id) => ({
            value: id,
            label: t(id === item.fromVersionId ? 'project.field.chosenOld' : 'project.field.chosenNew', { n: versions.get(id)?.versionNumber ?? '?' }),
          }))}
        />
      )}
      {decision === 'deviation' && (
        <TextArea
          label={t('project.field.deviationText')}
          hint={t('project.field.deviationTextHint')}
          value={deviationText}
          onChange={(e) => setDeviationText(e.target.value)}
          required
        />
      )}
      {decision && (
        <TextArea label={t('project.field.comment')} hint={t('project.field.commentHint')} value={comment} onChange={(e) => setComment(e.target.value)} rows={2} required />
      )}
      <IssueList issues={issues} />
      <div className="flex flex-wrap gap-2">
        <Button variant="primary" type="submit" disabled={!decision || !author}>
          {t('project.decision.save')}
        </Button>
        {item.decision && item.type !== 'deviationOnly' && (
          <Button
            variant="ghost"
            onClick={async () => {
              const found = await run(undecide(data, baseline.id, item.id))
              setIssues(found)
              if (!found.length) {
                setDecision(undefined)
                setComment('')
                setDeviationText('')
              }
            }}
          >
            {t('project.decision.reopen')}
          </Button>
        )}
      </div>
    </form>
  )
}

export function ItemHeader({ data, item, baseline }: { data: ReadData; item: ReviewItem; baseline: ProjectBaseline }) {
  const req = data.requirements.find((r) => r.id === item.requirementId)
  const vid = item.toVersionId ?? item.fromVersionId ?? baseline.entries.find((e) => e.requirementId === item.requirementId)?.requirementVersionId
  const v = data.requirementVersions.find((x) => x.id === vid)
  return (
    <div className="flex flex-col gap-1">
      <p className="flex flex-wrap items-center gap-1.5">
        <ChangeTypeBadge type={item.type} />
        <DecisionBadge item={item} />
        <span className="font-mono text-xs font-medium text-neutral-800">{req?.code}</span>
      </p>
      {v && <h3 className="text-base font-semibold break-words text-neutral-900">{v.title}</h3>}
    </div>
  )
}
