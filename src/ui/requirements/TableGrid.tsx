import { useState } from 'react'
import type { TableBlock } from '../../core/models'
import { blankRow, editGrid, type Axis, type GridAction } from '../../modules/requirements/table'
import { Button, ConfirmDialog, cx } from '../components'
import { useI18n } from '../i18n/I18nContext'
import { isMultiCell } from '../../modules/requirements/paste'
import { PasteDialog, readClipboard, type PasteSource } from './PasteDialog'

type Pending = { axis: Axis; index: number } | 'headings' | undefined

/**
 * Table editor. Every row and column has its own move and delete buttons, the heading
 * row is marked clearly, and all cells in a row share one height (the tallest cell).
 */
export function TableGrid({ table, onChange }: { table: TableBlock; onChange: (next: TableBlock) => void }) {
  const { t } = useI18n()
  const [pending, setPending] = useState<Pending>()
  const [selected, setSelected] = useState({ row: 0, column: 0 })
  const [paste, setPaste] = useState<{ initial?: PasteSource } | undefined>()
  const [undo, setUndo] = useState<{ before: TableBlock; after: TableBlock } | undefined>()
  const width = table.rows[0].length
  const rowCount = table.rows.length

  const change = (axis: Axis, index: number, action: GridAction) => {
    const next = editGrid(table, axis, index, action)
    if (next !== table) onChange(next)
  }
  const hasContent = (axis: Axis, index: number) =>
    axis === 'row'
      ? table.rows[index].some((v) => v.trim())
      : [...(table.headings ? [table.headings] : []), ...table.rows].some((r) => r[index]?.trim())
  // Empty rows/columns are removed at once; ones with content ask first.
  const remove = (axis: Axis, index: number) => (hasContent(axis, index) ? setPending({ axis, index }) : change(axis, index, 'remove'))

  const setCell = (r: number, c: number, value: string) => {
    if (r < 0) {
      const headings = [...table.headings!] as TableBlock['rows'][number]
      headings[c] = value
      onChange({ ...table, headings })
    } else {
      const rows = table.rows.map((row) => [...row]) as TableBlock['rows']
      rows[r][c] = value
      onChange({ ...table, rows })
    }
  }

  const iconBtn =
    'inline-flex size-7 items-center justify-center rounded text-neutral-700 hover:bg-neutral-200 disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-accent-700'

  const cell = (value: string, r: number, c: number) => {
    const heading = r < 0
    return (
      // h-px on the cell + h-full on the textarea makes every textarea fill the row height,
      // which is set by the tallest cell (field-sizing grows each textarea with its content).
      <td key={c} className={cx('h-px border border-neutral-300 p-0 align-top', heading && 'bg-accent-50')}>
        <textarea
          className={cx(
            'block h-full min-h-16 w-full min-w-32 resize-none bg-transparent p-2 [field-sizing:content] focus:bg-white focus:outline-2 focus:-outline-offset-2 focus:outline-accent-700',
            heading && 'font-semibold text-neutral-900 placeholder:font-normal',
          )}
          value={value}
          placeholder={heading ? t('grid.headingPlaceholder') : undefined}
          aria-label={heading ? t('grid.headingCell', { n: c + 1 }) : t('grid.cell', { row: r + 1, column: c + 1 })}
          onChange={(e) => setCell(r, c, e.target.value)}
          onFocus={() => setSelected({ row: Math.max(r, 0), column: c })}
          onPaste={heading ? undefined : (e) => {
            const source = readClipboard(e)
            // Single values paste into the field as usual; ranges open the preview.
            if (!isMultiCell(source)) return
            e.preventDefault()
            setSelected({ row: r, column: c })
            setPaste({ initial: source })
          }}
        />
      </td>
    )
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" onClick={() => change('row', rowCount - 1, 'add')}>
          + {t('req.block.row')}
        </Button>
        <Button size="sm" onClick={() => change('column', width - 1, 'add')}>
          + {t('req.block.column')}
        </Button>
        <Button size="sm" onClick={() => setPaste({})}>
          {t('paste.button')}
        </Button>
        {undo && undo.after === table && (
          <Button size="sm" onClick={() => { onChange(undo.before); setUndo(undefined) }}>
            {t('paste.undo')}
          </Button>
        )}
        <label className="ml-1 inline-flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            className="size-4 accent-accent-700"
            checked={!!table.headings}
            onChange={(e) => {
              if (e.target.checked) onChange({ ...table, headings: blankRow(table) })
              else if (table.headings?.some((h) => h.trim())) setPending('headings')
              else {
                const { headings: _h, ...next } = table
                onChange(next)
              }
            }}
          />
          {t('grid.headings')}
        </label>
      </div>
      <p className="text-xs text-neutral-700">{t('grid.help')}</p>

      <div className="overflow-x-auto rounded border border-neutral-200">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="bg-neutral-50 text-xs text-neutral-700">
              <th scope="col" className="w-24 p-1 text-left font-medium">
                <span className="sr-only">{t('grid.row')}</span>
              </th>
              {table.rows[0].map((_, c) => (
                <th key={c} scope="col" className="p-1 text-left font-medium">
                  <div className="flex items-center gap-0.5">
                    <span className="mr-1 whitespace-nowrap">
                      {t('grid.column')} {c + 1}
                    </span>
                    <button type="button" className={iconBtn} disabled={c === 0} aria-label={t('grid.leftN', { n: c + 1 })} title={t('grid.left')} onClick={() => change('column', c, 'previous')}>
                      ◀
                    </button>
                    <button type="button" className={iconBtn} disabled={c === width - 1} aria-label={t('grid.rightN', { n: c + 1 })} title={t('grid.right')} onClick={() => change('column', c, 'next')}>
                      ▶
                    </button>
                    <button type="button" className={cx(iconBtn, 'hover:bg-red-100 hover:text-red-800')} disabled={width === 1} aria-label={t('grid.removeColumnN', { n: c + 1 })} title={t('grid.removeColumn')} onClick={() => remove('column', c)}>
                      ✕
                    </button>
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {table.headings && (
              <tr>
                <th scope="row" className="h-px border border-neutral-300 bg-accent-100 p-1 text-left align-top text-xs font-semibold text-accent-900">
                  {t('grid.headingRow')}
                </th>
                {table.headings.map((v, c) => cell(v, -1, c))}
              </tr>
            )}
            {table.rows.map((row, r) => (
              <tr key={r}>
                <th scope="row" className="border border-neutral-300 bg-neutral-50 p-1 text-left align-top text-xs font-medium text-neutral-700">
                  <div className="flex items-center gap-0.5">
                    <span className="mr-1 w-5 text-right">{r + 1}</span>
                    <button type="button" className={iconBtn} disabled={r === 0} aria-label={t('grid.upN', { n: r + 1 })} title={t('grid.up')} onClick={() => change('row', r, 'previous')}>
                      ▲
                    </button>
                    <button type="button" className={iconBtn} disabled={r === rowCount - 1} aria-label={t('grid.downN', { n: r + 1 })} title={t('grid.down')} onClick={() => change('row', r, 'next')}>
                      ▼
                    </button>
                    <button type="button" className={cx(iconBtn, 'hover:bg-red-100 hover:text-red-800')} disabled={rowCount === 1} aria-label={t('grid.removeRowN', { n: r + 1 })} title={t('grid.removeRow')} onClick={() => remove('row', r)}>
                      ✕
                    </button>
                  </div>
                </th>
                {row.map((v, c) => cell(v, r, c))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {paste && (
        <PasteDialog
          table={table}
          at={selected}
          initial={paste.initial}
          onClose={() => setPaste(undefined)}
          onApply={(next) => {
            setUndo({ before: table, after: next })
            setPaste(undefined)
            onChange(next)
          }}
        />
      )}

      <ConfirmDialog
        open={!!pending}
        title={
          pending === 'headings'
            ? t('grid.removeHeadings')
            : pending?.axis === 'row'
              ? t('grid.removeRowN', { n: pending.index + 1 })
              : pending
                ? t('grid.removeColumnN', { n: pending.index + 1 })
                : ''
        }
        confirmVariant="danger"
        confirmLabel={t('grid.remove')}
        onCancel={() => setPending(undefined)}
        onConfirm={() => {
          if (pending === 'headings') {
            const { headings: _removed, ...next } = table
            onChange(next)
          } else if (pending) change(pending.axis, pending.index, 'remove')
          setPending(undefined)
        }}
      >
        {t('grid.warning')}
      </ConfirmDialog>
    </div>
  )
}
