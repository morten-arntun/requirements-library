/**
 * Import pipeline steps 1-7 (docs/workflow.md "Import Pipeline"): size limit, parse,
 * schemaVersion, JSON Schema, domain checks. Comparison with an existing library
 * (steps 8-10) is in src/import-export/importJson.ts. Never writes to storage.
 */
import { config as defaultConfig } from '../../config.generated'
import { SCHEMA_VERSION, type AppConfig, type LibraryDocument } from '../models'
import { error, hasErrors, warning } from './issues'
import type { SchemaValidator, ValidationIssue } from './schemaValidator'
import { validateDomain } from './validateDomain'
import { countObjects } from './validateHistory'
import { MIGRATABLE_SCHEMA_VERSIONS, migrateDocument } from '../../import-export/migrate'

export type ImportInput = string | ArrayBuffer | Uint8Array

export interface ImportValidationOptions {
  validator: SchemaValidator
  config?: AppConfig
}

export interface ImportValidationResult {
  /** Present only if there are no errors. */
  document?: LibraryDocument
  /** Errors (severity "error") and warnings. */
  issues: ValidationIssue[]
}

/** File types accepted as a single-file import in the MVP. */
export const IMPORTABLE_FILE_TYPES = ['backup', 'sharing'] as const

export const maxBytes = (cfg: AppConfig) => cfg.maxImportFileSizeMB * 1024 * 1024

/** UTF-8 byte length of a string without allocating for obviously small/large inputs. */
function utf8Length(s: string): number {
  return new TextEncoder().encode(s).length
}

/** Step 1: size check before reading a Blob/File into memory. */
export function checkFileSize(size: number, cfg: AppConfig = defaultConfig): ValidationIssue[] {
  return size > maxBytes(cfg) ? [error('/', 'import.fileTooLarge', { size, maxMB: cfg.maxImportFileSizeMB })] : []
}

function decode(input: ImportInput): string {
  if (typeof input === 'string') return input
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input)
  return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
}

export function validateImport(input: ImportInput, opts: ImportValidationOptions): ImportValidationResult {
  const cfg = opts.config ?? defaultConfig
  const issues: ValidationIssue[] = []
  try {
    // 1. Size limit
    const size = typeof input === 'string' ? (input.length > maxBytes(cfg) ? input.length : utf8Length(input)) : input.byteLength
    const sizeIssues = checkFileSize(size, cfg)
    if (sizeIssues.length) return { issues: sizeIssues }

    let text: string
    try {
      text = decode(input)
    } catch {
      return { issues: [error('/', 'import.invalidEncoding')] }
    }
    if (text.charCodeAt(0) === 0xfeff) text = text.slice(1) // tolerate a UTF-8 BOM
    if (!text.trim()) return { issues: [error('/', 'import.emptyFile')] }

    // 2. Parse
    let parsed: unknown
    try {
      parsed = JSON.parse(text)
    } catch (e) {
      return { issues: [error('/', 'import.invalidJson', { message: e instanceof Error ? e.message : String(e) })] }
    }
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed))
      return { issues: [error('/', 'import.notAnObject')] }

    // 3. schemaVersion: reject unknown versions, migrate known older ones explicitly
    const migrated = migrateDocument(parsed as Record<string, unknown>)
    if (!migrated.ok)
      return {
        issues: [
          error('/schemaVersion', 'import.unsupportedSchemaVersion', {
            found: migrated.found,
            supported: [...MIGRATABLE_SCHEMA_VERSIONS, SCHEMA_VERSION].join(', '),
          }),
        ],
      }
    if (migrated.from) issues.push(warning('/schemaVersion', 'import.migrated', { from: migrated.from, to: SCHEMA_VERSION }))
    parsed = migrated.document
    const obj = parsed as Record<string, unknown>

    // Object count before schema validation, so huge files do not freeze the browser
    const count = countObjects(obj)
    if (count > cfg.maxImportObjects) return { issues: [error('/', 'domain.tooManyObjects', { count, max: cfg.maxImportObjects })] }

    // 4. JSON Schema
    const schema = opts.validator.validateDocument(parsed)
    if (!schema.valid) return { issues: schema.issues.length ? schema.issues : [error('/', 'schema.unknown')] }

    const header = (obj.header ?? {}) as { fileType?: string; redacted?: boolean; redactedFields?: string[] }
    if (header.fileType === 'project') return { issues: [error('/header/fileType', 'import.projectFile')] }
    if (!(IMPORTABLE_FILE_TYPES as readonly string[]).includes(header.fileType ?? ''))
      return { issues: [error('/header/fileType', 'import.unsupportedFileType', { fileType: header.fileType ?? '' })] }

    const doc = parsed as LibraryDocument
    if (header.fileType === 'sharing' || header.redacted)
      issues.push(
        warning('/header', 'import.redactedFile', {
          fileType: header.fileType,
          fields: (header.redactedFields ?? []).join(', '),
        }),
      )

    // 5-7. Domain checks
    issues.push(...validateDomain(doc, cfg))
    return hasErrors(issues) ? { issues } : { document: doc, issues }
  } catch (e) {
    return { issues: [...issues, error('/', 'import.unexpectedError', { message: e instanceof Error ? e.message : String(e) })] }
  }
}
