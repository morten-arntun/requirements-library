import { issueMessageKey } from '../../core/validation/issues'
import type { ValidationIssue } from '../../core/validation/schemaValidator'
import type { CollectionSummary, ImportPlan } from '../../import-export/importJson'
import { COLLECTION_KEYS } from '../../import-export/canonical'
import { en, type MessageKey } from '../../i18n/en'
import type { TranslateFn } from '../i18n/I18nContext'

/** Conflict codes from planImport (history changes). Domain errors on the combined library carry params.conflict. */
const CONFLICT_CODES = new Set([
  'import.idCollision',
  'import.publishedVersionChanged',
  'import.publishedPackageVersionChanged',
  'import.publishedBaselineChanged',
  'import.codeChanged',
  'import.lifecycleChanged',
  'import.sequenceNumberDecreased',
])

export const isConflict = (i: ValidationIssue) => CONFLICT_CODES.has(i.code) || i.params.conflict === true

/** Show at most this many issues per list to keep large files responsive. */
export const MAX_SHOWN_ISSUES = 200

function hasKey(key: string): key is MessageKey {
  return Object.prototype.hasOwnProperty.call(en, key)
}

/** Translated message for a validation issue. Unknown codes fall back to a generic text with the code. */
export function issueMessage(t: TranslateFn, issue: ValidationIssue): string {
  const key = issueMessageKey(issue.code)
  const params: Record<string, unknown> = { ...issue.params }
  // Ajv reports the missing field as missingProperty; message templates use {property}.
  if (params.property === undefined) params.property = params.missingProperty ?? issue.path.split('/').pop() ?? ''
  if (hasKey(key)) return t(key, params)
  return t('io.issue.unknown', { code: issue.code })
}

/** Sum of the per-collection summary. */
export function totals(plan: ImportPlan): CollectionSummary {
  const out: CollectionSummary = { new: 0, identical: 0, changed: 0, conflicting: 0, kept: 0 }
  for (const k of ['library', ...COLLECTION_KEYS] as const) {
    const s = plan.summary[k]
    out.new += s.new
    out.identical += s.identical
    out.changed += s.changed
    out.conflicting += s.conflicting
    out.kept += s.kept
  }
  return out
}
