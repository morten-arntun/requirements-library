/**
 * Explicit file format migrations (docs/data-model.md "Versioning and Migration").
 * Validate the original and every step before allowing domain checks or writes.
 *
 * 1.0 -> 1.1
 * - Package versions: status `locked` becomes `published`, `lockedAt` becomes `publishedAt`.
 * - Backup and sharing files get empty `projects` and `projectBaselines`.
 * - schemaVersion becomes "1.1".
 *
 * Pure functions; the input is never mutated. The same package version migration is used
 * by the IndexedDB upgrade (src/storage/indexeddb/db.ts).
 */
import { SCHEMA_VERSION } from '../core/models'
import { error } from '../core/validation/issues'
import { countObjects } from '../core/validation/validateHistory'
import type { SchemaValidator, ValidationIssue } from '../core/validation/schemaValidator'

/** Older file format versions that can be migrated to SCHEMA_VERSION. */
export const MIGRATABLE_SCHEMA_VERSIONS = ['1.0', '1.1', '1.2', '1.3', '1.4', '1.5'] as const
export const SUPPORTED_FORMATS = [...MIGRATABLE_SCHEMA_VERSIONS, SCHEMA_VERSION] as const

export type CompatibilityState = 'compatible' | 'upgrade_available' | 'newer_unsupported' | 'legacy_unsupported' | 'invalid_version'
export interface Compatibility {
  state: CompatibilityState
  source: string
  current: string
  supported: string
}

// Compare canonical decimal components, not floats or whole strings (1.10 > 1.9).
// Only registry membership authorises conversion, never the numeric ordering.
export function classifyFormat(value: unknown, versions: readonly string[] = SUPPORTED_FORMATS): Compatibility {
  const current = versions[versions.length - 1]
  const supported = versions.join(', ')
  if (typeof value !== 'string' || !/^(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(value)) {
    return { state: 'invalid_version', source: '', current, supported }
  }
  const info = { source: value, current, supported }
  if (value === current) return { ...info, state: 'compatible' }
  if (versions.includes(value)) return { ...info, state: 'upgrade_available' }
  const [major, minor] = value.split('.')
  const [targetMajor, targetMinor] = current.split('.')
  const greater = (a: string, b: string) => a.length === b.length ? a > b : a.length > b.length
  const newer = major === targetMajor ? greater(minor, targetMinor) : greater(major, targetMajor)
  return { ...info, state: newer ? 'newer_unsupported' : 'legacy_unsupported' }
}

type Obj = Record<string, unknown>

const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v)

/** 1.0 -> 1.1 for one package version: locked -> published, lockedAt -> publishedAt (key position kept). */
export function migratePackageVersion<T>(pv: T): T {
  if (!isObj(pv)) return pv
  const out: Obj = {}
  for (const [k, v] of Object.entries(pv)) {
    if (k === 'lockedAt') out.publishedAt = v
    else if (k === 'status' && v === 'locked') out.status = 'published'
    else out[k] = v
  }
  return out as T
}

function migrate10to11(doc: Obj): Obj {
  const out: Obj = {}
  for (const [k, v] of Object.entries(doc)) {
    if (k === 'schemaVersion') out[k] = '1.1'
    else if (k === 'packageVersions' && Array.isArray(v)) out[k] = v.map(migratePackageVersion)
    else out[k] = v
  }
  const fileType = isObj(doc.header) ? doc.header.fileType : undefined
  if (fileType === 'backup' || fileType === 'sharing') {
    if (!('projects' in out)) out.projects = []
    if (!('projectBaselines' in out)) out.projectBaselines = []
  }
  return out
}

export type Transition = { from: string; to: string; convert: (doc: Obj) => Obj }
export type MigrationResult =
  | { ok: true; document: Obj; from?: string; compatibility: Compatibility }
  | { ok: false; issues: ValidationIssue[]; compatibility?: Compatibility }

/** Compile an ordered chain once. A broken release must not skip a format. */
export function createMigrator(versions: readonly string[], steps: readonly Transition[]) {
  if (!versions.length || new Set(versions).size !== versions.length ||
      steps.length !== versions.length - 1 ||
      steps.some((step, i) => step.from !== versions[i] || step.to !== versions[i + 1])) {
    throw new Error('Incomplete schema migration chain')
  }
  return (doc: Obj, validator: SchemaValidator, maxObjects = Infinity): MigrationResult => {
    const compatibility = classifyFormat(doc.schemaVersion, versions)
    const { source: found, state, current: target, supported } = compatibility
    if (state !== 'compatible' && state !== 'upgrade_available') {
      return { ok: false, compatibility, issues: [error('/schemaVersion', 'import.unsupportedSchemaVersion',
        { found, supported, target, state })] }
    }
    const start = versions.indexOf(found)

    let current = doc
    for (let i = start; i < versions.length; i++) {
      const version = versions[i]
      const failure = (details: ValidationIssue[] = []): MigrationResult => ({
        ok: false,
        issues: [error('/schemaVersion', 'import.migrationFailed', { from: i === start ? found : versions[i - 1], to: version }), ...details],
      })
      try {
        if (i > start) {
          const input = i === start + 1 ? structuredClone(doc) : current
          current = steps[i - 1].convert(input)
          if (!isObj(current) || current.schemaVersion !== version) return failure()
        }
        const count = countObjects(current)
        if (count > maxObjects) return { ok: false, issues: [error('/', 'domain.tooManyObjects', { count, max: maxObjects })] }
        const checked = validator.validateDocument(current, version)
        if (!checked.valid) {
          const issues = checked.issues.length ? checked.issues : [error('/', 'schema.unknown')]
          if (i === start) return { ok: false, issues }
          return failure(issues)
        }
      } catch {
        return failure()
      }
    }
    return { ok: true, document: current, compatibility, from: start === steps.length ? undefined : found }
  }
}

export const migrateDocument = createMigrator(SUPPORTED_FORMATS, [
  { from: '1.0', to: '1.1', convert: migrate10to11 },
  // Never assign a verification method retroactively.
  { from: '1.1', to: '1.2', convert: doc => ({ ...doc, schemaVersion: '1.2' }) },
  { from: '1.2', to: '1.3', convert: doc => ({ ...doc, schemaVersion: '1.3' }) },
  { from: '1.3', to: '1.4', convert: doc => ({ ...doc, schemaVersion: '1.4' }) },
  { from: '1.4', to: '1.5', convert: doc => ({ ...doc, schemaVersion: '1.5' }) },
  { from: '1.5', to: '1.6', convert: doc => ({ ...doc, schemaVersion: '1.6' }) },
])
