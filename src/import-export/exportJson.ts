/**
 * Deterministic JSON export (docs/export.md, data-model.md "Formatting Conventions").
 * Pure functions: no storage access, no network. The caller writes the file.
 */
import { assertFiguresExportable } from './figures'
import { GENERATOR, type DocumentHeader, type LibraryData, type RedactableField } from '../core/models'
import { nowUtc } from '../core/time'
import { canonicalDocument, serialize } from './canonical'

export interface ExportOptions {
  /** Header timestamp. Defaults to now (UTC, second precision). */
  createdAt?: string
  /** Optional header comment. */
  comment?: string
}

export interface SharingOptions extends ExportOptions {
  /** Remove author names everywhere (versions, package versions, lifecycle events, project baselines, decisions, deviations). */
  anonymiseAuthor?: boolean
  /** Remove sourceReference from all requirement versions. */
  omitSourceReferences?: boolean
  /**
   * Title used when an anonymised author had a name but no title, because
   * Author requires name or title. Defaults to "Anonymous". The UI may pass a translated label.
   */
  anonymousAuthorTitle?: string
}

export function header(data: Pick<LibraryData, 'library'>, fileType: 'backup' | 'sharing' | 'project', opts: ExportOptions, redactedFields: RedactableField[]): DocumentHeader {
  const h: DocumentHeader = {
    fileType,
    createdAt: opts.createdAt ?? nowUtc(),
    generator: { name: GENERATOR.name, version: GENERATOR.version },
    libraryId: data.library.id,
    title: data.library.name,
    redacted: redactedFields.length > 0,
  }
  if (opts.comment?.trim()) h.comment = opts.comment.trim()
  if (redactedFields.length) h.redactedFields = redactedFields
  return h
}

/** Complete backup (never redacted). Byte-identical for identical data and createdAt. */
export function exportBackup(data: LibraryData, opts: ExportOptions = {}): string {
  return serialize(canonicalDocument(header(data, 'backup', opts, []), data))
}

type AuthorLike = { name?: string; title?: string }

/** Apply redaction to a copy of the data. Never mutates the input. */
export function redactLibrary(data: LibraryData, opts: SharingOptions): LibraryData {
  const fallback = opts.anonymousAuthorTitle?.trim() || 'Anonymous'
  const anon = <T extends AuthorLike>(a: T): T => {
    if (!opts.anonymiseAuthor) return a
    return (a.title ? { title: a.title } : { title: fallback }) as T
  }
  return {
    ...data,
    requirements: data.requirements.map((r) =>
      r.lifecycle ? { ...r, lifecycle: r.lifecycle.map((e) => ({ ...e, author: anon(e.author) })) } : r,
    ),
    requirementVersions: data.requirementVersions.map((v) => {
      const copy = { ...v, author: anon(v.author) }
      if (opts.omitSourceReferences) delete copy.sourceReference
      return copy
    }),
    packageVersions: data.packageVersions.map((pv) => ({ ...pv, author: anon(pv.author) })),
    projectBaselines: (data.projectBaselines ?? []).map((b) => ({
      ...b,
      author: anon(b.author),
      entries: b.entries.map((e) => (e.deviation ? { ...e, deviation: { ...e.deviation, author: anon(e.deviation.author) } } : e)),
      items: b.items.map((it) => (it.author ? { ...it, author: anon(it.author) } : it)),
    })),
  }
}

/** Sharing export. Marked redacted with the list of affected fields when anything is removed. */
export function exportSharing(data: LibraryData, opts: SharingOptions = {}): string {
  assertFiguresExportable(data, data.requirementVersions)
  const fields: RedactableField[] = []
  if (opts.anonymiseAuthor) fields.push('author.name')
  if (opts.omitSourceReferences) fields.push('sourceReference')
  return serialize(canonicalDocument(header(data, 'sharing', opts, fields), redactLibrary(data, opts)))
}

/** File name, e.g. NFK-backup-2026-12-27.json. `at` is an ISO timestamp or Date (UTC date used). */
export function exportFileName(data: Pick<LibraryData, 'library'>, kind: 'backup' | 'sharing', at: string | Date = new Date()): string {
  const iso = typeof at === 'string' ? at : nowUtc(at)
  const prefix = data.library.prefix.replace(/[^A-Za-z0-9-]/g, '') || 'library'
  return `${prefix}-${kind}-${iso.slice(0, 10)}.json`
}
