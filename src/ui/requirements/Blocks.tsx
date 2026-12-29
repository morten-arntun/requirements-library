import { useState } from 'react'
import type { RequirementVersion, TableBlock } from '../../core/models'
import { newId } from '../../core/time'
import { incompleteBlock } from '../../core/validation/blocks'
import { Button, TextField } from '../components'
import { useI18n } from '../i18n/I18nContext'

type References = NonNullable<RequirementVersion['blockReferences']>

function Caption({ block, number }: { block: TableBlock; number: number }) {
  const { t } = useI18n()
  const wording = block.captionMode === 'custom' ? block.captionText : block.title
  return <>{t('req.block.table')} {number} – {wording?.trim() || t('req.block.missing')} ({block.role
    ? t(`req.block.${block.role}`).toLowerCase() : t('req.block.missing')})</>
}

export function Blocks({ version }: { version: RequirementVersion }) {
  const { t } = useI18n()
  const blocks = version.contentBlocks ?? []
  return <>
    {version.blockReferences?.map((ref, i) => <p key={i} className="text-xs">
      {t('req.block.offset')} {ref.offset}: {t('req.block.table')} {blocks.findIndex(b => b.id === ref.blockId) + 1}
    </p>)}
    {blocks.map((block, i) => <div key={block.id} className="my-3 max-w-full overflow-x-auto">
      <table className="w-full border-collapse text-left text-sm">
        <caption className="pb-1 text-left font-semibold"><Caption block={block} number={i + 1} /></caption>
        {block.headings && <thead><tr>{block.headings.map((h, j) => <th key={j} scope="col" className="border bg-neutral-50 p-2 whitespace-pre-wrap">{h}</th>)}</tr></thead>}
        <tbody>{block.rows.map((row, r) => <tr key={r}>{row.map((cell, c) =>
          <td key={c} className="border border-neutral-300 p-2 whitespace-pre-wrap">{cell}</td>)}</tr>)}</tbody>
      </table>
    </div>)}
  </>
}

export function BlockEditor({ blocks, onChange, references, removeReference }: {
  blocks: TableBlock[]
  onChange: (blocks: TableBlock[]) => void
  references: References
  removeReference: (index: number) => void
}) {
  const { t } = useI18n()
  const [custom, setCustom] = useState<Record<string, string>>({})
  function move(from: number, to: number) {
    const next = blocks.slice()
    next.splice(to, 0, ...next.splice(from, 1))
    onChange(next)
  }
  return <section className="min-w-0 space-y-3 text-sm">
    <h3 className="font-semibold">{t('req.block.heading')}</h3>
    {references.map((ref, index) => <div key={index}>
      {t('req.block.offset')} {ref.offset}: {t('req.block.table')} {blocks.findIndex(b => b.id === ref.blockId) + 1}
      <Button onClick={() => removeReference(index)}>{t('req.block.unlink')}</Button>
    </div>)}
    {blocks.map((b, i) => {
      const locked = references.some(ref => ref.blockId === b.id)
      const update = (patch: Partial<TableBlock>) => onChange(blocks.map(block => {
        if (block.id !== b.id) return block
        const next = { ...block, ...patch }
        if (!next.title) delete next.title
        if (!next.captionText || next.captionMode !== 'custom') delete next.captionText
        if (!next.captionMode) delete next.captionMode
        return next
      }))
      const cells = (row: string[], r: number) => <tr key={r}>{row.map((value, c) =>
        <td key={c}><textarea className="block min-w-28 w-full rounded border border-neutral-300 p-1" rows={2}
          aria-label={r < 0 ? t('req.block.header') + ' ' + (c+1) : t('req.block.cell') + ' ' + (r+1) + ', ' + (c+1)}
          value={value} onChange={event => {
            const { rows, headings } = structuredClone(b)
            const target = r < 0 ? headings : rows[r]
            if (target) target[c] = event.target.value
            update(headings ? { rows, headings } : { rows })
          }} /></td>)}</tr>
      return <fieldset key={b.id} className="min-w-0 space-y-3 rounded border border-neutral-300 p-3">
        <legend className="px-1 font-semibold">{t('req.block.table')} {i+1}</legend>
        <TextField label={t('req.block.name')} value={b.title ?? ''} onChange={e => update({ title: e.target.value })} />
        <fieldset>
          <legend className="font-medium">{t('req.block.role')}</legend>
          {(['normative', 'informative'] as const).map(role => <label key={role} className="mr-4 inline-flex items-center gap-1">
            <input type="radio" name={'role-' + b.id} checked={b.role === role} onChange={() => update({ role })} />
            {t(`req.block.${role}`)}
          </label>)}
          <p className="text-xs text-neutral-600">{t('req.block.help')}</p>
        </fieldset>
        <fieldset>
          <legend className="font-medium">{t('req.block.caption')}</legend>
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
        {b.captionMode === 'custom' && <TextField label={t('req.block.wording')} value={b.captionText ?? ''}
          onChange={e => update({ captionText: e.target.value })} />}
        <p className="bg-neutral-50 p-2">{t('req.block.preview')}: <Caption block={b} number={i+1} /></p>
        <div className="overflow-x-auto"><table className="w-full"><tbody>
          {b.headings && cells(b.headings, -1)}
          {b.rows.map(cells)}
        </tbody></table></div>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => {
            const rows = structuredClone(b.rows)
            rows.push(['', ...rows[0].slice(1).map(() => '')])
            update({ rows })
          }}>{t('req.block.row')}</Button>
          <Button onClick={() => {
            const next = structuredClone(b)
            next.headings?.push('')
            next.rows.forEach(row => row.push(''))
            update(next)
          }}>{t('req.block.column')}</Button>
          <Button disabled={!i} onClick={() => move(i, i-1)}>{t('req.block.up')}</Button>
          <Button disabled={i === blocks.length-1} onClick={() => move(i, i+1)}>{t('req.block.down')}</Button>
          <Button disabled={locked} onClick={() => onChange(blocks.filter(block => block.id !== b.id))}>{t('req.block.remove')}</Button>
        </div>
        {locked && <p>{t('req.block.locked')}</p>}
        {incompleteBlock(b) && <p className="text-amber-900">{t('req.block.incomplete')}</p>}
      </fieldset>
    })}
    <Button onClick={() => onChange([...blocks, { id: newId(), type: 'table', headings: ['', ''], rows: [['', '']] }])}>{t('req.block.add')}</Button>
  </section>
}
