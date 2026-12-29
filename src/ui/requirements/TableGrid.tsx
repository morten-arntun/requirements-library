import { useState } from 'react'
import type { TableBlock } from '../../core/models'
import { blankRow, editGrid, type Axis, type GridAction } from '../../modules/requirements/table'
import { Button, ConfirmDialog, Select } from '../components'
import { useI18n } from '../i18n/I18nContext'

export function TableGrid({ table, onChange }: { table: TableBlock; onChange: (next: TableBlock) => void }) {
  const { t } = useI18n()
  const [row, setRow] = useState(0)
  const [column, setColumn] = useState(0)
  const [pending, setPending] = useState<Axis | 'headings'>()
  const width = table.rows[0].length

  function change(axis: Axis, action: GridAction) {
    const index = axis === 'row' ? row : column
    const next = editGrid(table, axis, index, action)
    if (next === table) return
    const last = (axis === 'row' ? next.rows.length : next.rows[0].length) - 1
    const select = axis === 'row' ? setRow : setColumn
    select(action === 'add' ? last : action === 'remove' ? Math.min(index, last) : index + (action === 'next' ? 1 : -1))
    onChange(next)
  }

  function controls(axis: Axis) {
    const vertical = axis === 'row'
    const index = vertical ? row : column
    const size = vertical ? table.rows.length : width
    return <div className="flex flex-wrap items-center gap-1.5">
      <Select inline label={vertical ? t('grid.row') : t('grid.column')} value={String(index)}
        options={Array.from({ length: size }, (_, i) => ({ value: String(i), label: String(i + 1) }))}
        onChange={e => (vertical ? setRow : setColumn)(Number(e.target.value))} />
      <Button size="sm" disabled={!index} onClick={() => change(axis, 'previous')}>{vertical ? t('grid.up') : t('grid.left')}</Button>
      <Button size="sm" disabled={index === size - 1} onClick={() => change(axis, 'next')}>{vertical ? t('grid.down') : t('grid.right')}</Button>
      <Button size="sm" onClick={() => change(axis, 'add')}>{vertical ? t('req.block.row') : t('req.block.column')}</Button>
      <Button size="sm" variant="ghost" disabled={size === 1} onClick={() => setPending(axis)}>
        {vertical ? t('grid.removeRow') : t('grid.removeColumn')}
      </Button>
    </div>
  }

  function cells(values: string[], r: number) {
    return <tr key={r}>
      <th scope="row" className="p-1 text-xs">{r < 0 ? t('req.block.header') : r + 1}</th>
      {values.map((value, c) => <td key={c} className={r === row || c === column ? 'bg-accent-100 p-1' : 'p-1'}>
        <textarea className="block w-full min-w-28 rounded border border-neutral-300 bg-white p-1.5 focus:outline-accent-700"
          rows={2} value={value}
          aria-label={r < 0 ? t('req.block.header') + ' ' + (c+1) : t('req.block.cell') + ' ' + (r+1) + ', ' + (c+1)}
          onFocus={() => { if (r >= 0) setRow(r); setColumn(c) }}
          onChange={e => {
            const next = { ...table }
            const updated = [...values] as TableBlock['rows'][number]
            updated[c] = e.target.value
            if (r < 0) next.headings = updated
            else {
              next.rows = [...table.rows]
              next.rows[r] = updated
            }
            onChange(next)
          }} />
      </td>)}
    </tr>
  }

  return <div className="space-y-2">
    <label className="inline-flex items-center gap-2">
      <input type="checkbox" checked={!!table.headings} onChange={e => {
        if (e.target.checked) onChange({ ...table, headings: blankRow(table) })
        else setPending('headings')
      }} />
      {t('grid.headings')}
    </label>
    {controls('row')}
    {controls('column')}
    <div className="overflow-x-auto rounded border border-neutral-200">
      <table className="w-full text-sm">
        <thead className="bg-neutral-50 text-xs"><tr><th>{t('grid.row')}</th>
          {table.rows[0].map((_, c) => <th key={c} scope="col" className="p-1">{t('grid.column')} {c+1}</th>)}
        </tr></thead>
        <tbody>{table.headings && cells(table.headings, -1)}{table.rows.map(cells)}</tbody>
      </table>
    </div>
    <ConfirmDialog open={!!pending} title={pending === 'row' ? t('grid.removeRow') + ' ' + (row+1)
      : pending === 'column' ? t('grid.removeColumn') + ' ' + (column+1) : t('grid.removeHeadings')}
      confirmVariant="danger" confirmLabel={t('grid.remove')} onCancel={() => setPending(undefined)}
      onConfirm={() => {
        if (pending === 'headings') {
          const { headings: _removed, ...next } = table
          onChange(next)
        } else if (pending) change(pending, 'remove')
        setPending(undefined)
      }}>{t('grid.warning')}</ConfirmDialog>
  </div>
}
