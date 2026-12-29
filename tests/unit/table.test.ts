import { describe, expect, it } from 'vitest'
import type { TableBlock } from '../../src/core/models'
import { editGrid } from '../../src/modules/requirements/table'

const table: TableBlock = {
  id: '7da88100-5750-4e91-8096-58885cb1a721',
  type: 'table',
  role: 'normative',
  title: 'Limits',
  headings: ['ID', 'Value'],
  rows: [['001', '12,50'], ['002', '  A\nB  ']],
}

describe('table builder', () => {
  it('keeps headings and data aligned through reversible moves without modifying the source', () => {
    const moved = editGrid(editGrid(table, 'column', 0, 'next'), 'row', 0, 'next')
    expect(moved.headings).toEqual(['Value', 'ID'])
    expect(moved.rows).toEqual([['  A\nB  ', '002'], ['12,50', '001']])
    expect(table.rows[0]).toEqual(['001', '12,50'])
    expect(editGrid(editGrid(moved, 'row', 1, 'previous'), 'column', 1, 'previous')).toEqual(table)
  })

  it('extends the entire rectangle and removes only the selected cells', () => {
    const extended = editGrid(editGrid(table, 'row', 0, 'add'), 'column', 0, 'add')
    expect(extended.headings).toEqual(['ID', 'Value', ''])
    expect(extended.rows).toEqual([['001', '12,50', ''], ['002', '  A\nB  ', ''], ['', '', '']])
    const reduced = editGrid(editGrid(extended, 'column', 0, 'remove'), 'row', 1, 'remove')
    expect(reduced.headings).toEqual(['Value', ''])
    expect(reduced.rows).toEqual([['12,50', ''], ['', '']])
  })

  it.each(['row', 'column'] as const)('protects the last %s and refuses invalid moves', axis => {
    const single: TableBlock = { id: table.id, type: 'table', rows: [['=1+1']] }
    for (const action of ['previous', 'next', 'remove'] as const) expect(editGrid(single, axis, 0, action)).toBe(single)
    expect(editGrid(single, axis, -1, 'add')).toBe(single)
    const next = editGrid(single, axis, 0, 'add')
    expect(next).not.toHaveProperty('headings')
    expect(next.rows[0][0]).toBe('=1+1')
    expect(editGrid(next, axis, 1, 'remove')).toEqual(single)
  })
})
