import { useState } from 'react'
import { Blocks } from './Blocks'
import type { RequirementVersion } from '../../core/models'
import { formatDate } from '../../core/time'
import { diffWords, hasChanges, type DiffSegment } from '../../modules/revisions/diff'
import { Panel, Select } from '../components'
import { useI18n } from '../i18n/I18nContext'
import { PlainText } from './parts'

/** Inline word diff. Deleted text is struck through, inserted text underlined (not colour alone). */
export function DiffText({ segments, label }: { segments: DiffSegment[]; label: string }) {
  const { t } = useI18n()
  return (
    <p aria-label={label} className="rounded border border-neutral-200 bg-neutral-50 px-2 py-1.5 text-sm leading-relaxed whitespace-pre-wrap break-words">
      {segments.map((s, i) =>
        s.op === 'equal' ? (
          <span key={i}>{s.text}</span>
        ) : s.op === 'delete' ? (
          <del key={i} className="bg-red-100 text-red-900 decoration-red-800" title={t('req.compare.removed')}>
            {s.text}
          </del>
        ) : (
          <ins key={i} className="bg-green-100 text-green-900 decoration-green-800" title={t('req.compare.added')}>
            {s.text}
          </ins>
        ),
      )}
    </p>
  )
}

function versionLabel(t: ReturnType<typeof useI18n>['t'], v: RequirementVersion) {
  const date = formatDate(v.publishedAt ?? v.lastChange)
  return t('req.compare.option', { n: v.versionNumber, status: t(`status.${v.status}`), date })
}

/** Compare two versions: title, text and the revision comments of both. */
export function ComparePanel({ versions }: { versions: RequirementVersion[] }) {
  const { t } = useI18n()
  const latest = versions[versions.length - 1]
  const previous = versions[versions.length - 2] ?? latest
  const [aId, setAId] = useState(previous.id)
  const [bId, setBId] = useState(latest.id)
  const a = versions.find((v) => v.id === aId) ?? previous
  const b = versions.find((v) => v.id === bId) ?? latest
  const options = versions.map((v) => ({ value: v.id, label: versionLabel(t, v) }))
  const title = diffWords(a.title, b.title)
  const text = diffWords(a.text, b.text)
  const before = a.contentBlocks ?? []
  const after = b.contentBlocks ?? []
  const blockChanges = after.flatMap((block, index) => {
    const previousIndex = before.findIndex(old => old.id === block.id)
    const old = before[previousIndex]
    const name = block.title ?? t('req.block.table')
    if (!old) return [t('req.compare.added') + ': ' + name]
    const changes = []
    if (previousIndex !== index) changes.push(t('req.block.moved') + ': ' + name)
    if (old.title !== block.title || old.role !== block.role ||
        (old.captionMode ?? 'auto') !== (block.captionMode ?? 'auto') || old.captionText !== block.captionText ||
        JSON.stringify(old.headings) !== JSON.stringify(block.headings) || JSON.stringify(old.rows) !== JSON.stringify(block.rows))
      changes.push(t('req.block.changed') + ': ' + name)
    return changes
  })
  for (const old of before) if (!after.some(block => block.id === old.id))
    blockChanges.push(t('req.compare.removed') + ': ' + (old.title ?? t('req.block.table')))
  const changedFields = [
    ...blockChanges,
    JSON.stringify(a.blockReferences ?? []) !== JSON.stringify(b.blockReferences ?? []) && t('req.block.references'),
    a.obligation !== b.obligation && t('req.field.obligation'),
    a.verificationMethod !== b.verificationMethod &&
      t('req.field.verificationMethod') + ': ' + t(`verification.${a.verificationMethod ?? 'unspecified'}`) + ' → ' + t(`verification.${b.verificationMethod ?? 'unspecified'}`),
    (a.sourceReference ?? '') !== (b.sourceReference ?? '') && t('req.field.sourceReference'),
  ].filter(Boolean)

  const comment = (v: RequirementVersion) => (
    <div className="min-w-0 rounded border border-neutral-200 px-2 py-1.5">
      <p className="text-xs font-medium text-neutral-700">{t('req.compare.commentOf', { n: v.versionNumber })}</p>
      {v.revisionComment ? <PlainText text={v.revisionComment} className="text-sm" /> : <p className="text-sm text-neutral-700">{t('req.compare.noComment')}</p>}
    </div>
  )

  return (
    <Panel title={t('req.compare.title')}>
      <div className="flex flex-col gap-3">
        <div className="grid gap-2 sm:grid-cols-2">
          <Select label={t('req.compare.from')} value={a.id} onChange={(e) => setAId(e.target.value)} options={options} />
          <Select label={t('req.compare.to')} value={b.id} onChange={(e) => setBId(e.target.value)} options={options} />
        </div>
        <p className="text-xs text-neutral-700">
          <del className="bg-red-100 px-0.5 text-red-900">{t('req.compare.removed')}</del>{' '}
          <ins className="bg-green-100 px-0.5 text-green-900">{t('req.compare.added')}</ins>
        </p>
        {!hasChanges(title) && !hasChanges(text) && changedFields.length === 0 && <p className="text-sm text-neutral-800">{t('req.compare.identical')}</p>}
        <div>
          <h3 className="mb-1 text-sm font-semibold text-neutral-800">{t('req.field.title')}</h3>
          <DiffText segments={title} label={t('req.field.title')} />
        </div>
        <div>
          <h3 className="mb-1 text-sm font-semibold text-neutral-800">{t('req.field.text')}</h3>
          <DiffText segments={text} label={t('req.field.text')} />
        </div>
        {changedFields.length > 0 && <p className="text-sm text-neutral-800">{t('req.compare.otherChanges', { fields: changedFields.join(', ') })}</p>}
        <div className="grid gap-2 sm:grid-cols-2">
          {comment(a)}
          {comment(b)}
          <div className="min-w-0"><Blocks version={a} compare={{ other: b, side: 'before' }} /></div>
          <div className="min-w-0"><Blocks version={b} compare={{ other: a, side: 'after' }} /></div>
        </div>
      </div>
    </Panel>
  )
}
