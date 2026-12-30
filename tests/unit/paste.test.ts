// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import type { TableBlock } from '../../src/core/models'
import { isMultiCell, parseClipboard, parseTsv, planPaste } from '../../src/modules/requirements/paste'

const id = '00000000-0000-4000-8000-000000000001'
const table = (rows: string[][], headings?: string[]): TableBlock =>
  ({ id, type: 'table', title: 'T', role: 'normative', captionMode: 'custom', captionText: 'Cap', rows, ...(headings ? { headings } : {}) }) as TableBlock

const mixed = ['12,5', '12.00', '1,250', '01/02/2026', '001.360.01']
const excelHtml = (rows: string[][], attrs: (r: number, c: number) => string = () => '') =>
  `<html><head><style>td{mso-number-format:"\\@";}</style></head><body><table>${rows
    .map((r, i) => `<tr>${r.map((v, j) => `<td${attrs(i, j)}>${v.replace(/\n/g, '<br>')}</td>`).join('')}</tr>`).join('')}</table></body></html>`

describe('parse', () => {
  it('keeps mixed Norwegian, US and UK values as exact strings (TSV and HTML)', () => {
    expect(parseTsv(mixed.join('\t') + '\r\n')).toEqual({ ok: true, merged: false, source: 'tsv', rows: [mixed] })
    const html = parseClipboard({ html: excelHtml([mixed]), text: 'ignored' })
    expect(html).toEqual({ ok: true, merged: false, source: 'html', rows: [mixed] })
  })
  it('never uses commas or decimal points as delimiters', () => {
    const r = parseTsv('1,5;2.5,3\n')
    expect(r.ok && r.rows).toEqual([['1,5;2.5,3']])
  })
  it('handles quoted multiline fields, escaped quotes, LF and CRLF, and trailing blank cells', () => {
    const text = 'a\t"line 1\r\nline ""2"""\t\r\n001\tÆØÅ\t\n'
    expect(parseTsv(text)).toMatchObject({ ok: true, rows: [['a', 'line 1\nline "2"', ''], ['001', 'ÆØÅ', '']] })
  })
  it('ignores only the final record terminator', () => {
    expect(parseTsv('a\tb\n\t\n')).toMatchObject({ ok: true, rows: [['a', 'b'], ['', '']] })
  })
  it('rejects inconsistent widths and multiple ranges', () => {
    expect(parseTsv('a\tb\nc\n')).toEqual({ ok: false, code: 'paste.inconsistentWidth' })
    expect(parseClipboard({ html: '<table><tr><td>a</td></tr></table><table><tr><td>b</td></tr></table>' })).toEqual({ ok: false, code: 'paste.multipleRanges' })
    expect(parseClipboard({ text: '' })).toEqual({ ok: false, code: 'paste.empty' })
  })
  it('flattens merged cells into the top-left cell and flags them', () => {
    const html = '<table><tr><td colspan="2">A</td><td>B</td></tr><tr><td rowspan="2">C</td><td>D</td><td>E</td></tr><tr><td>F</td><td>G</td></tr></table>'
    expect(parseClipboard({ html })).toEqual({ ok: true, merged: true, source: 'html', rows: [['A', '', 'B'], ['C', 'D', 'E'], ['', 'F', 'G']] })
  })
  it('reads HTML line breaks and does not load resources or run scripts', () => {
    const html = '<table><tr><td>x<br>y<img src="https://example.invalid/a.png"><script>globalThis.hit=1</script></td></tr></table>'
    expect(parseClipboard({ html })).toMatchObject({ ok: true, rows: [['x\ny']] })
    expect((globalThis as Record<string, unknown>).hit).toBeUndefined()
  })
  it('treats a single value as ordinary text-field paste', () => {
    expect(isMultiCell({ text: '12,5' })).toBe(false)
    expect(isMultiCell({ text: 'a\tb' })).toBe(true)
    expect(isMultiCell({ text: 'a\nb\n' })).toBe(true)
  })
})

describe('plan', () => {
  const range = [['H1', 'H2', 'H3', 'H4'], ['001', '12,5', 'ÆØÅ', ''], ['a\nb', '', '', ''], ['x', 'y', 'z', '']]
  it('uses the first row as headings only when chosen (4×4 → 3 or 4 data rows)', () => {
    const blank = table([['', '']])
    const withHeadings = planPaste(blank, range, { row: 0, column: 0 }, true).table
    expect(withHeadings.headings).toEqual(range[0])
    expect(withHeadings.rows).toEqual(range.slice(1))
    const without = planPaste(blank, range, { row: 0, column: 0 }, false).table
    expect(without.headings).toBeUndefined()
    expect(without.rows).toEqual(range)
  })
  it('pastes from an interior cell, expands both dimensions and flags overwrites including blanks', () => {
    const before = table([['a', 'b', 'c'], ['d', 'e', 'f']], ['A', 'B', 'C'])
    const plan = planPaste(before, [['1', ''], ['3', '4']], { row: 1, column: 2 })
    expect(plan.table.rows).toEqual([['a', 'b', 'c', ''], ['d', 'e', '1', ''], ['', '', '3', '4']])
    expect(plan.table.headings).toEqual(['A', 'B', 'C', ''])
    expect(plan.overwrites).toEqual([{ row: 1, column: 2, before: 'f', after: '1' }])
    expect(plan.addedRows).toBe(1)
    expect(plan.addedColumns).toBe(1)
    const blanks = planPaste(before, [['', 'x']], { row: 0, column: 1 })
    expect(blanks.overwrites.map(o => o.after)).toEqual(['', 'x'])
  })
  it('keeps title, role and custom caption and never mutates the input', () => {
    const before = table([['a']])
    const snapshot = structuredClone(before)
    const next = planPaste(before, [['b']], { row: 0, column: 0 }).table
    expect(next).toMatchObject({ id, title: 'T', role: 'normative', captionMode: 'custom', captionText: 'Cap' })
    expect(before).toEqual(snapshot)
  })
  it('survives a JSON round trip unchanged', () => {
    const next = planPaste(table([['']]), [mixed, ['001', '12,5', 'ÆØÅ', 'a\n"b"', '']], { row: 0, column: 0 }).table
    expect(JSON.parse(JSON.stringify(next))).toEqual(next)
    expect(next.rows[0]).toEqual(mixed)
  })
})
