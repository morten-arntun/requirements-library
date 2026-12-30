/**
 * Paste from Excel (docs/ui.md "Paste from Excel"). Pure functions.
 * HTML and tabs only identify structure; every value stays a string exactly as
 * displayed. No locale detection, number parsing or reformatting.
 */
import type { TableBlock } from '../../core/models'

type Cells = TableBlock['rows'][number]

export type ParseFailure = 'paste.empty' | 'paste.multipleRanges' | 'paste.inconsistentWidth'
export type ParseResult =
  | { ok: true; rows: string[][]; merged: boolean; source: 'html' | 'tsv' }
  | { ok: false; code: ParseFailure }

/** Parse one rectangular range. Prefer a single usable HTML table, otherwise TSV. */
export function parseClipboard(input: { html?: string; text?: string }, parseHtml: (html: string) => Document = defaultParser): ParseResult {
  if (input.html && /<table[\s>]/i.test(input.html)) {
    const r = parseHtmlTable(input.html, parseHtml)
    if (r) return r
  }
  return parseTsv(input.text ?? '')
}

/** True when a clipboard payload holds more than one cell, so a grid cell should intercept it. */
export function isMultiCell(input: { html?: string; text?: string }): boolean {
  if (input.html && /<table[\s>]/i.test(input.html)) return true
  const r = parseTsv(input.text ?? '')
  return r.ok && (r.rows.length > 1 || r.rows[0].length > 1)
}

function defaultParser(html: string): Document {
  // DOMParser documents are inert: no scripts run and no resources load.
  return new DOMParser().parseFromString(html, 'text/html')
}

function parseHtmlTable(html: string, parseHtml: (html: string) => Document): ParseResult | undefined {
  const doc = parseHtml(html)
  const tables = [...doc.querySelectorAll('table')].filter(t => !t.parentElement?.closest('table'))
  if (tables.length > 1) return { ok: false, code: 'paste.multipleRanges' }
  if (tables.length === 0) return undefined
  const trs = [...tables[0].querySelectorAll('tr')].filter(tr => tr.closest('table') === tables[0])
  if (!trs.length) return undefined
  const grid: (string | undefined)[][] = []
  let merged = false
  trs.forEach((tr, r) => {
    grid[r] ??= []
    let c = 0
    for (const td of [...tr.children].filter(e => e.tagName === 'TD' || e.tagName === 'TH')) {
      while (grid[r][c] !== undefined) c++
      const rs = Math.max(1, Number(td.getAttribute('rowspan')) || 1)
      const cs = Math.max(1, Number(td.getAttribute('colspan')) || 1)
      if (rs > 1 || cs > 1) merged = true
      for (let i = 0; i < rs; i++) for (let j = 0; j < cs; j++) {
        grid[r + i] ??= []
        grid[r + i][c + j] = i === 0 && j === 0 ? cellText(td) : ''
      }
      c += cs
    }
  })
  const rows = grid.slice(0, trs.length)
  const width = Math.max(...rows.map(r => r.length))
  if (width === 0) return { ok: false, code: 'paste.empty' }
  if (!merged && rows.some(r => r.length !== width)) return { ok: false, code: 'paste.inconsistentWidth' }
  return { ok: true, merged, source: 'html', rows: rows.map(r => Array.from({ length: width }, (_, i) => r[i] ?? '')) }
}

/** Text as displayed: <br> and block breaks become line breaks, HTML whitespace collapses. */
function cellText(el: Element): string {
  let out = ''
  const walk = (n: Node) => {
    if (n.nodeType === 3) out += (n.textContent ?? '').replace(/[ \t\r\n\f]+/g, ' ')
    else if (n.nodeType === 1) {
      const tag = (n as Element).tagName
      if (tag === 'BR') { out += '\n'; return }
      if (tag === 'STYLE' || tag === 'SCRIPT') return
      const block = tag === 'P' || tag === 'DIV'
      if (block && out && !out.endsWith('\n')) out += '\n'
      n.childNodes.forEach(walk)
    }
  }
  el.childNodes.forEach(walk)
  return out.replace(/\u00a0/g, ' ').split('\n').map(l => l.replace(/^ | $/g, '')).join('\n').replace(/^\n+|\n+$/g, '')
}

/** Tab-separated text with quoted fields, "" escapes, embedded line breaks, CRLF or LF. */
export function parseTsv(text: string): ParseResult {
  if (text === '') return { ok: false, code: 'paste.empty' }
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let i = 0
  let atFieldStart = true
  while (i < text.length) {
    const ch = text[i]
    if (atFieldStart && ch === '"') {
      // Quoted field: read until a lone closing quote.
      let j = i + 1
      let value = ''
      let closed = false
      while (j < text.length) {
        if (text[j] === '"') {
          if (text[j + 1] === '"') { value += '"'; j += 2; continue }
          closed = true; j++; break
        }
        value += text[j++]
      }
      const next = text[j]
      if (closed && (next === undefined || next === '\t' || next === '\n' || next === '\r')) {
        field = value.replace(/\r\n/g, '\n')
        i = j
        atFieldStart = false
        continue
      }
      // Not a well-formed quoted field: treat the quote literally.
    }
    if (ch === '\t') { row.push(field); field = ''; atFieldStart = true; i++; continue }
    if (ch === '\r' || ch === '\n') {
      row.push(field); rows.push(row); row = []; field = ''; atFieldStart = true
      i += ch === '\r' && text[i + 1] === '\n' ? 2 : 1
      continue
    }
    field += ch; atFieldStart = false; i++
  }
  // A final record terminator ends the last row; it does not add an empty row.
  if (!atFieldStart || row.length || field) { row.push(field); rows.push(row) }
  if (!rows.length) return { ok: false, code: 'paste.empty' }
  const width = rows[0].length
  if (rows.some(r => r.length !== width)) return { ok: false, code: 'paste.inconsistentWidth' }
  return { ok: true, merged: false, source: 'tsv', rows }
}

export interface PastePlan {
  table: TableBlock
  /** Populated cells that will change, including cells cleared by incoming blanks. */
  overwrites: { row: number; column: number; before: string; after: string }[]
  addedRows: number
  addedColumns: number
}

/** A table is new while every heading and cell is empty. */
export function isBlankTable(table: TableBlock): boolean {
  return [...(table.headings ?? []), ...table.rows.flat()].every(v => v === '')
}

/** Apply a range at a data cell (or at 0,0 for a new table). Headings, title, role and caption are kept. */
export function planPaste(table: TableBlock, range: string[][], at: { row: number; column: number }, firstRowHeadings = false): PastePlan {
  const newTable = isBlankTable(table)
  let headings = table.headings
  let data = range
  if (newTable && firstRowHeadings && range.length > 1) {
    headings = [...range[0]] as Cells
    data = range.slice(1)
  }
  const start = newTable ? { row: 0, column: 0 } : at
  const oldWidth = table.rows[0].length
  const width = newTable ? Math.max(range[0].length, 1) : Math.max(oldWidth, start.column + range[0].length)
  const height = newTable ? data.length : Math.max(table.rows.length, start.row + data.length)
  const pad = (r: readonly string[]) => Array.from({ length: width }, (_, i) => r[i] ?? '') as Cells
  const rows = Array.from({ length: height }, (_, r) => pad(newTable ? [] : table.rows[r] ?? []))
  const overwrites: PastePlan['overwrites'] = []
  data.forEach((line, r) => line.forEach((value, c) => {
    const row = start.row + r, column = start.column + c
    const before = rows[row][column]
    if (before !== '' && before !== value) overwrites.push({ row, column, before, after: value })
    rows[row][column] = value
  }))
  if (headings && headings.length !== width) headings = pad(headings)
  if (newTable && !firstRowHeadings && table.headings) headings = pad([])
  const next: TableBlock = { ...table, rows: rows as TableBlock['rows'] }
  if (headings) next.headings = headings
  else delete next.headings
  return {
    table: next,
    overwrites,
    addedRows: newTable ? 0 : height - table.rows.length,
    addedColumns: newTable ? 0 : width - oldWidth,
  }
}
