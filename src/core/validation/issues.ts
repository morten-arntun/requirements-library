import type { ValidationIssue } from './schemaValidator'

export function error(path: string, code: string, params: Record<string, unknown> = {}): ValidationIssue {
  return { path, code, params, severity: 'error' }
}

export function warning(path: string, code: string, params: Record<string, unknown> = {}): ValidationIssue {
  return { path, code, params, severity: 'warning' }
}

/**
 * i18n message key for an issue code.
 * schema.* and domain.* -> validation.<code>; import.* and export.* are used as-is.
 */
export function issueMessageKey(code: string): string {
  return code.startsWith('schema.') || code.startsWith('domain.') ? 'validation.' + code : code
}

export const hasErrors = (issues: ValidationIssue[]) => issues.some((i) => i.severity === 'error')
