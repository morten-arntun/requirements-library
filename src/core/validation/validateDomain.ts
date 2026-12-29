import type { AppConfig, LibraryData } from '../models'
import type { ValidationIssue } from './schemaValidator'
import { validateHistory, validateLimits } from './validateHistory'
import { validateReferences } from './validateReferences'
import { validateBlocks } from './blocks'

/**
 * All domain checks beyond JSON Schema. Use for imports and before saving
 * app changes (publish, revise, ...). Returns errors and warnings.
 */
export function validateDomain(data: LibraryData, cfg?: AppConfig): ValidationIssue[] {
  return [...validateReferences(data), ...validateHistory(data), ...validateLimits(data, cfg), ...data.requirementVersions.flatMap(validateBlocks)]
}
