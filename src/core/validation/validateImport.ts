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
import { SVG_ISSUE } from './blocks'
import { migrateDocument, type Compatibility } from '../../import-export/migrate'

export type ImportInput = string | ArrayBuffer | Uint8Array

export interface ImportValidationOptions {
  validator: SchemaValidator
  config?: AppConfig
  /**
   * Explicit, separately confirmed restore quarantine (docs/svg.md#restore-quarantine).
   * Only honoured for a complete, unredacted backup whose failing drawings are all in published
   * revisions and fail only the display policy. A file's own flags never grant this.
   */
  restoreQuarantine?: boolean
}

/** Historical drawings that fail today's display policy and may be restored in quarantine. */
export interface QuarantineCandidates {
  items: ValidationIssue[]
  /** True when the caller confirmed the quarantine and the items were not treated as errors. */
  accepted: boolean
}

export interface ImportValidationResult {
  compatibility?: Compatibility
  /** Present only if there are no errors. */
  document?: LibraryDocument
  /** Errors (severity "error") and warnings. */
  issues: ValidationIssue[]
  /** Present when the file is eligible for a restore quarantine. */
  quarantine?: QuarantineCandidates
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

    // Files from the former per-subject export are refused by type before schema checks, so the message is clear.
    const rawType = ((parsed as { header?: { fileType?: unknown } }).header?.fileType ?? '') as string
    if (['subject', 'package', 'manifest'].includes(rawType)) return { issues: [error('/header/fileType', 'import.unsupportedFileType', { fileType: rawType })] }

    // 3-4. Check limits and validate the original and every migration target.
    const migrated = migrateDocument(parsed as Record<string, unknown>, opts.validator, cfg.maxImportObjects)
    if (!migrated.ok) return { issues: migrated.issues, compatibility: migrated.compatibility }
    if (migrated.from) issues.push(warning('/schemaVersion', 'import.migrated', { from: migrated.from, to: SCHEMA_VERSION }))
    const obj = migrated.document

    const header = (obj.header ?? {}) as { fileType?: string; redacted?: boolean; redactedFields?: string[] }
    if (header.fileType === 'project') return { issues: [error('/header/fileType', 'import.projectFile')] }
    if (!(IMPORTABLE_FILE_TYPES as readonly string[]).includes(header.fileType ?? ''))
      return { issues: [error('/header/fileType', 'import.unsupportedFileType', { fileType: header.fileType ?? '' })] }

    const doc = obj as unknown as LibraryDocument
    if (header.fileType === 'sharing' || header.redacted)
      issues.push(
        warning('/header', 'import.redactedFile', {
          fileType: header.fileType,
          fields: (header.redactedFields ?? []).join(', '),
        }),
      )

    // 5-7. Domain checks
    let domain = validateDomain(doc, cfg)
    const svg = domain.filter((i) => i.severity === 'error' && i.params[SVG_ISSUE])
    let quarantine: QuarantineCandidates | undefined
    const eligible = svg.length > 0 && header.fileType === 'backup' && !header.redacted &&
      svg.every((i) => i.params.quarantinable === true && i.params.published === true)
    if (eligible) {
      quarantine = { items: svg, accepted: !!opts.restoreQuarantine }
      if (opts.restoreQuarantine) domain = domain.filter((i) => !svg.includes(i))
    }
    issues.push(...domain)
    return hasErrors(issues) ? { issues, quarantine } : { document: doc, issues, compatibility: migrated.compatibility, quarantine }
  } catch (e) {
    return { issues: [...issues, error('/', 'import.unexpectedError', { message: e instanceof Error ? e.message : String(e) })] }
  }
}
