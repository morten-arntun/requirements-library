import { useState } from 'react'
import type { FigureBlock, RequirementVersion, TableBlock } from '../../core/models'
import { FigureView } from './FigureView'
import { SvgImportDialog } from './SvgImportDialog'
import { SVG_POLICY_VERSION } from '../../core/svg'
import { newId } from '../../core/time'
import { incompleteBlock } from '../../core/validation/blocks'
import { Button, TextField } from '../components'
import { useI18n } from '../i18n/I18nContext'
import { TableGrid } from './TableGrid'
import { cx } from '../components'
import { localNumbers, segmentText, type BlockNumbers } from '../../modules/documents'

type References = NonNullable<RequirementVersion['blockReferences']>
type ContentBlock = TableBlock | FigureBlock

export function Caption({ block, number }: { block: ContentBlock; number: number }) {
  const { t } = useI18n()
  const wording = block.captionMode === 'custom' ? block.captionText : block.title
  return <>{t(block.type === 'illustration' ? 'doc.figure' : 'req.block.table')} {number} – {wording?.trim() || t('req.block.missing')} ({block.role
    ? t(`req.block.${block.role}`).toLowerCase() : t('req.block.missing')})</>
}

function TableView({ block, number, other, side }: {
  block: TableBlock; number: number; other?: TableBlock; side?: 'before' | 'after'
}) {
  const { t } = useI18n()
  function value(text: string, previous?: string) {
    if (!side || text === previous) return text
    const Tag = side === 'before' ? 'del' : 'ins'
    return <Tag className={side === 'before' ? 'bg-red-100 text-red-900' : 'bg-green-100 text-green-900'}>
      <span className="sr-only">{side === 'before' ? t('req.compare.removed') : t('req.compare.added')}: </span>
      {text || t('grid.empty')}
    </Tag>
  }
  return <div className="my-3 max-w-full overflow-x-auto">
    <table className="w-full border-collapse text-left text-sm">
      <caption className="pb-1 text-left font-semibold"><Caption block={block} number={number} /></caption>
      {block.headings && <thead><tr>{block.headings.map((h, j) =>
        <th key={j} scope="col" className="border border-neutral-300 bg-neutral-50 p-2 whitespace-pre-wrap">{value(h, other?.headings?.[j])}</th>)}</tr></thead>}
      <tbody>{block.rows.map((row, r) => <tr key={r}>{row.map((cell, c) =>
        <td key={c} className="border border-neutral-300 p-2 whitespace-pre-wrap">{value(cell, other?.rows[r]?.[c])}</td>)}</tr>)}</tbody>
    </table>
  </div>
}

/** Wording with generated table labels inserted at the stored reference offsets. */
export function ReferencedText({ version, numbers, className }: {
  version: Pick<RequirementVersion, 'text' | 'blockReferences' | 'contentBlocks'>; numbers?: BlockNumbers; className?: string
}) {
  const { t } = useI18n()
  const map = numbers ?? localNumbers(version as RequirementVersion)
  return <p className={cx('whitespace-pre-wrap break-words', className)}>
    {segmentText(version, map).map((s, i) => s.kind === 'text' ? s.text
      : s.target ? <span key={i} data-ref={s.blockId}>{t(s.target.kind === 'figure' ? 'doc.figure' : 'req.block.table')} {s.target.number}</span>
        : <mark key={i} className="bg-amber-100 text-amber-950">[{t('doc.unresolved')}]</mark>)}
  </p>
}

export function Blocks({ version, compare, numbers, show }: {
  version: RequirementVersion; compare?: { other: RequirementVersion; side: 'before' | 'after' }; numbers?: BlockNumbers
  /** Hide tables or figures (numbering stays as if all were shown). Default: show all. */
  show?: { tables: boolean; figures: boolean }
}) {
  const map = numbers ?? localNumbers(version)
  return <>
    {(version.contentBlocks ?? []).map((block, i) => {
      if (show && !(block.type === 'illustration' ? show.figures : show.tables)) return null
      const number = map.get(block.id)?.number ?? i + 1
      const other = compare?.other.contentBlocks?.find(candidate => candidate.id === block.id)
      if (block.type === 'illustration') return <FigureView key={block.id} block={block} caption={<Caption block={block} number={number} />}
        changed={!!compare && (!other || other.type !== 'illustration' || other.content !== block.content)} side={compare?.side} />
      return <TableView key={block.id} block={block} number={number} other={other?.type === 'table' ? other : undefined} side={compare?.side} />
    })}
  </>
}

export function BlockEditor({ blocks, onChange, references, removeReference, insertReference }: {
  blocks: ContentBlock[]
  onChange: (blocks: ContentBlock[]) => void
  references: References
  removeReference: (index: number) => void
  /** Inserts a reference to the block at the caret in the requirement text. */
  insertReference?: (blockId: string) => void
}) {
  const { t } = useI18n()
  const [custom, setCustom] = useState<Record<string, string>>({})
  // undefined: closed; null: new figure; string: replace the drawing of that block
  const [svgDialog, setSvgDialog] = useState<string | null | undefined>(undefined)
  const numbers = localNumbers({ contentBlocks: blocks } as RequirementVersion)
  const label = (b: ContentBlock | undefined) => b ? `${t(b.type === 'illustration' ? 'doc.figure' : 'req.block.table')} ${numbers.get(b.id)?.number ?? ''}` : '?'
  function move(from: number, to: number) {
    const next = blocks.slice()
    next.splice(to, 0, ...next.splice(from, 1))
    onChange(next)
  }
  return <section className="min-w-0 space-y-3 text-sm">
    <h3 className="font-semibold">{t('req.block.heading')}</h3>
    {references.length > 0 && <div className="space-y-1">
      <h4 className="font-medium">{t('doc.references')}</h4>
      <ul className="space-y-1">
        {references.map((ref, index) => <li key={index} className="flex flex-wrap items-center gap-2">
          <span>{label(blocks.find(b => b.id === ref.blockId))} – {t('req.block.offset').toLowerCase()} {ref.offset}</span>
          <Button size="sm" onClick={() => removeReference(index)}>{t('req.block.unlink')}</Button>
        </li>)}
      </ul>
    </div>}
    {blocks.map((b, i) => {
      const locked = references.some(ref => ref.blockId === b.id)
      const update = (patch: Partial<Pick<ContentBlock, 'title' | 'role' | 'captionMode' | 'captionText'>> & { altText?: string }) => onChange(blocks.map(block => {
        if (block.id !== b.id) return block
        const next = { ...block, ...patch } as ContentBlock
        if (!next.title) delete next.title
        if (next.type === 'illustration' && !next.altText) delete next.altText
        if (!next.captionText || next.captionMode !== 'custom') delete next.captionText
        if (!next.captionMode) delete next.captionMode
        return next
      }))
      return <fieldset key={b.id} className="min-w-0 space-y-3 rounded border border-neutral-300 p-3">
        <legend className="px-1 font-semibold">{label(b)}</legend>
        <TextField label={t(b.type === 'illustration' ? 'svg.name' : 'req.block.name')} value={b.title ?? ''} onChange={e => update({ title: e.target.value })} />
        {b.type === 'illustration' && <TextField label={t('svg.altText')} hint={t('svg.altTextHint')} value={b.altText ?? ''} onChange={e => update({ altText: e.target.value })} />}
        <fieldset>
          <legend className="font-medium">{t('req.block.role')}</legend>
          {(['normative', 'informative'] as const).map(role => <label key={role} className="mr-4 inline-flex items-center gap-1">
            <input type="radio" name={'role-' + b.id} checked={b.role === role} onChange={() => update({ role })} />
            {t(`req.block.${role}`)}
          </label>)}
          <p className="text-xs text-neutral-600">{t('req.block.help')}</p>
        </fieldset>
        <fieldset>
          <legend className="font-medium">{t(b.type === 'illustration' ? 'svg.caption' : 'req.block.caption')}</legend>
          {(['auto', 'custom'] as const).map(mode => <label key={mode} className="mr-4 inline-flex items-center gap-1">
            <input type="radio" name={'caption-' + b.id} checked={(b.captionMode ?? 'auto') === mode} onChange={() => {
              if (mode === 'auto') {
                setCustom({ ...custom, [b.id]: b.captionText ?? '' })
                update({ captionMode: undefined })
              } else update({ captionMode: 'custom', captionText: custom[b.id] ?? b.title })
            }} />
            {t(`req.block.${mode}`)}
          </label>)}
        </fieldset>
        {b.captionMode === 'custom' && <TextField label={t(b.type === 'illustration' ? 'svg.customCaption' : 'req.block.wording')} value={b.captionText ?? ''}
          onChange={e => update({ captionText: e.target.value })} />}
        <p className="bg-neutral-50 p-2">{t('req.block.preview')}: <Caption block={b} number={numbers.get(b.id)?.number ?? i + 1} /></p>
        {b.type === 'illustration'
          ? <>
            <FigureView block={b} caption={<Caption block={b} number={numbers.get(b.id)?.number ?? i + 1} />} />
            <div><Button onClick={() => setSvgDialog(b.id)}>{t('svg.import.replaceButton')}</Button></div>
          </>
          : <>
            <TableGrid table={b} onChange={next => onChange(blocks.map(item => item.id === b.id ? next : item))} />
            <details>
              <summary className="cursor-pointer font-medium">{t('grid.preview')}</summary>
              <TableView block={b} number={numbers.get(b.id)?.number ?? i + 1} />
            </details>
          </>}
        <div className="flex flex-wrap gap-2">
          <Button disabled={!i} onClick={() => move(i, i-1)}>{t('req.block.up')}</Button>
          <Button disabled={i === blocks.length-1} onClick={() => move(i, i+1)}>{t('req.block.down')}</Button>
          <Button disabled={locked} onClick={() => onChange(blocks.filter(block => block.id !== b.id))}>{t(b.type === 'illustration' ? 'svg.remove' : 'req.block.remove')}</Button>
          {insertReference && <Button onClick={() => insertReference(b.id)}>{t('doc.insertReference')}</Button>}
        </div>
        {locked && <p>{t('req.block.locked')}</p>}
        {incompleteBlock(b) && <p className="text-amber-900">{t(b.type === 'illustration' ? 'svg.incomplete' : 'req.block.incomplete')}</p>}
      </fieldset>
    })}
    <div className="flex flex-wrap gap-2">
      <Button onClick={() => onChange([...blocks, { id: newId(), type: 'table', headings: ['', ''], rows: [['', '']] }])}>{t('req.block.add')}</Button>
      <Button onClick={() => setSvgDialog(null)}>{t('svg.import.addButton')}</Button>
    </div>
    <SvgImportDialog
      open={svgDialog !== undefined}
      replacing={typeof svgDialog === 'string'}
      onCancel={() => setSvgDialog(undefined)}
      onAccept={({ svg, sanitizationVersion }) => {
        if (typeof svgDialog === 'string')
          // Replacing keeps the block's ID, name, alternative text, role and caption inputs.
          onChange(blocks.map(block => block.id === svgDialog && block.type === 'illustration' ? { ...block, content: svg, sanitizationVersion } : block))
        else onChange([...blocks, { id: newId(), type: 'illustration', format: 'svg', content: svg, sanitizationVersion: sanitizationVersion ?? SVG_POLICY_VERSION }])
        setSvgDialog(undefined)
      }}
    />
  </section>
}
