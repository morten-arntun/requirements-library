import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { LibraryData, LibraryDocument } from '../../../src/core/models'
import { ajvValidator } from '../../../src/core/validation/ajvValidator'
import type { ValidationIssue } from '../../../src/core/validation/schemaValidator'
import { validateChange } from '../../../src/core/validation/validateChange'
import type { ChangeSet } from '../../../src/storage/repository'

export const fixturesDir = join(import.meta.dirname, '..', '..', 'fixtures')
export const readRaw = (p: string) => readFileSync(join(fixturesDir, p), 'utf8')
export const readDoc = (p: string): LibraryDocument => JSON.parse(readRaw(p))

/** Deep-cloned LibraryData from a fixture document. */
export function libraryFrom(p = 'valid/backup-full.json'): LibraryData {
  const { schemaVersion: _s, header: _h, ...data } = readDoc(p)
  return structuredClone(data)
}

export const clone = <T>(v: T): T => structuredClone(v)

/** Wrap data into a backup document string. */
export function toBackupText(data: LibraryData): string {
  const doc = {
    schemaVersion: '1.0',
    header: {
      fileType: 'backup',
      createdAt: '2026-12-27T19:08:00Z',
      generator: { name: 'requirements-library', version: '0.1.0' },
      libraryId: data.library.id,
      title: data.library.name,
      redacted: false,
    },
    ...data,
  }
  return JSON.stringify(doc, null, 2) + '\n'
}

/** Errors LibraryProvider.apply() would return for this change (history, JSON Schema, domain). */
export function changeErrors(data: LibraryData | undefined, changes: ChangeSet): ValidationIssue[] {
  const r = validateChange(data, changes, ajvValidator)
  return r.ok ? [] : r.issues
}
