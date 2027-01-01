/**
 * Deterministic JSON export (docs/export.md, data-model.md "Formatting Conventions").
 * Pure functions: no storage access, no network. The caller writes the file.
 */
import { assertFiguresExportable } from './figures'
import { GENERATOR, type DocumentHeader, type LibraryData, type RedactableField } from '../core/models'
import { nowUtc } from '../core/time'
import { canonicalDocument, serialize } from '../core/format/canonical'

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
  /** Keep projects and their baselines. Default false: «Del med andre» leaves them out. */
  includeProjects?: boolean
}

/**
 * Published content only: draft requirement and package versions are removed, and requirements or
 * packages with no published version go with them, together with relations to removed requirements.
 * Projects and baselines are removed unless includeProjects is set. Never mutates the input.
 */
export function sharedContent(data: LibraryData, includeProjects = false): { data: LibraryData; removed: { drafts: boolean; projects: boolean } } {
  const requirementVersions = data.requirementVersions.filter((v) => v.status === 'published')
  const withVersion = new Set(requirementVersions.map((v) => v.requirementId))
  const requirements = data.requirements.filter((r) => withVersion.has(r.id))
  const packageVersions = data.packageVersions.filter((v) => v.status === 'published')
  const withPackageVersion = new Set(packageVersions.map((v) => v.packageId))
  const packages = data.packages.filter((p) => withPackageVersion.has(p.id))
  const relations = data.relations.filter((r) => withVersion.has(r.sourceRequirementId) && withVersion.has(r.targetRequirementId))
  const projects = includeProjects ? data.projects : []
  const projectBaselines = includeProjects ? (data.projectBaselines ?? []) : []
  return {
    data: { ...data, requirements, requirementVersions, packages, packageVersions, relations, projects, projectBaselines },
    removed: {
      drafts: requirementVersions.length < data.requirementVersions.length || packageVersions.length < data.packageVersions.length,
      projects: projects.length < data.projects.length || projectBaselines.length < (data.projectBaselines ?? []).length,
    },
  }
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
  const { data: shared, removed } = sharedContent(data, opts.includeProjects)
  assertFiguresExportable(shared, shared.requirementVersions)
  const fields: RedactableField[] = []
  if (opts.anonymiseAuthor) fields.push('author.name')
  if (opts.omitSourceReferences) fields.push('sourceReference')
  if (removed.drafts) fields.push('drafts')
  if (removed.projects) fields.push('projects')
  return serialize(canonicalDocument(header(shared, 'sharing', opts, fields), redactLibrary(shared, opts)))
}

/** Lowercase ASCII for file names: æ→ae, ø→o, å→a, other characters → «-», at most `max` characters. */
export function fileSlug(s: string, max = 40): string {
  const ascii = s.toLowerCase().replace(/æ/g, 'ae').replace(/[øö]/g, 'o').replace(/[åä]/g, 'a').normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
  return ascii.replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, max).replace(/-+$/g, '')
}

const KIND_NAME = { backup: 'sikkerhetskopi', sharing: 'deling' } as const

/**
 * File name `<organisation>-<library>-<type>-<YYYY-MM-DD-HHMM>.json` in local time, e.g.
 * bergen-kommune-sd-krav-sikkerhetskopi-2027-01-01-1301.json. The organisation is left out when
 * missing; the prefix is used when the name gives no usable characters. Only a hint for people:
 * the import reads the type from the file, never from its name.
 */
export function exportFileName(data: Pick<LibraryData, 'library'>, kind: 'backup' | 'sharing', at: string | Date = new Date()): string {
  const d = typeof at === 'string' ? new Date(at) : at
  const p = (n: number) => String(n).padStart(2, '0')
  const stamp = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`
  const lib = fileSlug(data.library.name) || fileSlug(data.library.prefix) || 'kravbibliotek'
  const org = data.library.organization ? fileSlug(data.library.organization) : ''
  return [org, lib, KIND_NAME[kind], stamp].filter(Boolean).join('-') + '.json'
}
