/**
 * Replaceable schema validation interface. Import and domain logic depend on
 * this, never on Ajv directly (see docs/decisions.md).
 */
export interface ValidationIssue {
  /** JSON Pointer to the offending value, e.g. /requirements/0/code */
  path: string
  /** Stable error type used as i18n key suffix, e.g. "required", "format", "domain.duplicateId" */
  code: string
  /** Extra values for the message, e.g. { property: "title" } */
  params: Record<string, unknown>
  severity: 'error' | 'warning'
}

export interface SchemaValidationResult {
  valid: boolean
  issues: ValidationIssue[]
}

export interface SchemaValidator {
  /** Validate any exchange file against schemas/document.schema.json. Never mutates input. */
  validateDocument(data: unknown, version?: string): SchemaValidationResult
}
