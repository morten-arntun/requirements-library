/**
 * Explicit file format migrations (docs/data-model.md "Versioning and Migration").
 * Import pipeline step 3: a known older schemaVersion is migrated to the current one
 * before JSON Schema validation; unknown versions are rejected. Exports are always current.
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

/** Older file format versions that can be migrated to SCHEMA_VERSION. */
export const MIGRATABLE_SCHEMA_VERSIONS = ['1.0'] as const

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

export type MigrationResult = { ok: true; document: Obj; from?: string } | { ok: false; found: string }

/**
 * Bring a parsed document to SCHEMA_VERSION. `from` is set when a migration was applied.
 * Unknown or missing versions return ok: false (the caller rejects the file).
 */
export function migrateDocument(doc: Obj): MigrationResult {
  const found = doc.schemaVersion
  if (found === SCHEMA_VERSION) return { ok: true, document: doc }
  if (found === '1.0') return { ok: true, document: migrate10to11(doc), from: '1.0' }
  return { ok: false, found: found === undefined ? '' : String(found) }
}
