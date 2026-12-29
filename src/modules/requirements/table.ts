import type { Cells, TableBlock } from '../../core/models'

export type Axis = 'row' | 'column'
export type GridAction = 'add' | 'previous' | 'next' | 'remove'

export function blankRow(table: TableBlock): Cells {
  return ['', ...table.rows[0].slice(1).map(() => '')]
}

/** Return a new rectangular table. Column operations include the optional heading. */
export function editGrid(table: TableBlock, axis: Axis, index: number, action: GridAction): TableBlock {
  const size = axis === 'row' ? table.rows.length : table.rows[0].length
  if (!Number.isInteger(index) || index < 0 || index >= size ||
    (action === 'previous' && index === 0) || (action === 'next' && index === size - 1) ||
    (action === 'remove' && size === 1)) return table

  function apply<T>(items: T[], empty: T) {
    if (action === 'add') items.push(empty)
    else if (action === 'remove') items.splice(index, 1)
    else {
      const target = index + (action === 'previous' ? -1 : 1)
      ;[items[target], items[index]] = [items[index], items[target]]
    }
  }
  const next = structuredClone(table)
  if (axis === 'row') apply(next.rows, blankRow(table))
  else {
    if (next.headings) apply(next.headings, '')
    for (const row of next.rows) apply(row, '')
  }
  return next
}
