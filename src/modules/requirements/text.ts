import type { ValidationIssue } from '../../core/validation/schemaValidator'

const issue = (path: string, code: string): ValidationIssue => ({ path, code, params: {}, severity: 'error' })

/** Plain text: LF line endings, no leading/trailing whitespace. */
export function normaliseMultiLine(s: string): string {
  return s.replace(/\r\n?/g, '\n').trim()
}

/** Single-line field: trimmed, non-empty, no line breaks. */
export function checkSingleLine(value: string | undefined, path: string, emptyCode: string): ValidationIssue[] {
  const v = (value ?? '').trim()
  if (!v) return [issue(path, emptyCode)]
  if (/[\r\n]/.test(v)) return [issue(path, 'req.error.singleLine')]
  return []
}

export function checkMultiLine(value: string | undefined, path: string, emptyCode: string): ValidationIssue[] {
  return normaliseMultiLine(value ?? '') ? [] : [issue(path, emptyCode)]
}
