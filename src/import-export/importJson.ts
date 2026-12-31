/**
 * JSON import (docs/workflow.md "Import Pipeline", steps 1-10).
 * Produces an ImportPlan for preview. Nothing is written here: after explicit
 * confirmation the caller applies `plan.result` with Repository.replaceAll.
 *
 * Merge semantics (no merging of conflicting content in the MVP):
 * - Objects only in the file are new; objects in both with equal canonical content are identical.
 * - Differing drafts and non-historical objects are changed; the file wins.
 * - Any difference in a published requirement version, a published package version,
 *   a published project baseline, an assigned code, recorded lifecycle events or a lower nextSequenceNumber is a conflict.
 * - Objects only in the existing library are kept (a restore never deletes local work).
 * - The combined result must pass all domain checks; failures are conflicts.
 * - Any error or conflict cancels the import (`result` is undefined).
 */
import { config as defaultConfig } from '../config.generated'
import type { AppConfig, DocumentHeader, LibraryData, Requirement, RequirementVersion } from '../core/models'
import { error, hasErrors, warning } from '../core/validation/issues'
import type { SchemaValidator, ValidationIssue } from '../core/validation/schemaValidator'
import { validateDomain } from '../core/validation/validateDomain'
import { parseCode } from '../core/validation/validateReferences'
import { checkFileSize, validateImport, type ImportInput, type QuarantineCandidates } from '../core/validation/validateImport'
import { SVG_ISSUE } from '../core/validation/blocks'
import { canonicalLibrary, COLLECTION_KEYS, fingerprint, type CollectionKey } from './canonical'
import type { Compatibility } from './migrate'

export type ChangeKind = 'new' | 'identical' | 'changed' | 'conflict'

export interface ObjectChange {
  collection: CollectionKey | 'library'
  id: string
  kind: ChangeKind
  /** JSON Pointer into the import file */
  path: string
}

export interface CollectionSummary {
  new: number
  identical: number
  changed: number
  conflicting: number
  /** Present only in the existing library; kept unchanged. */
  kept: number
}

export interface ImportPlan {
  compatibility?: Compatibility
  /** True if the plan can be applied (no errors, no conflicts). */
  ok: boolean
  header?: DocumentHeader
  summary: Record<CollectionKey | 'library', CollectionSummary>
  /** Per-object classification (not listed for kept objects). */
  changes: ObjectChange[]
  /** Blocking errors, including conflicts (codes import.* / domain.* / schema.*). */
  issues: ValidationIssue[]
  /** Warnings for review. */
  warnings: ValidationIssue[]
  /** Canonical library data to write with Repository.replaceAll. Only when ok. */
  result?: LibraryData
  /** Historical figures eligible for (or accepted into) restore quarantine. */
  quarantine?: QuarantineCandidates
}

export interface PlanImportOptions {
  validator: SchemaValidator
  /** Current library, or undefined for an empty store. */
  existing?: LibraryData
  config?: AppConfig
  /** Separately confirmed restore quarantine; see validateImport. */
  restoreQuarantine?: boolean
}

const emptySummary = (): CollectionSummary => ({ new: 0, identical: 0, changed: 0, conflicting: 0, kept: 0 })
const newSummary = () => Object.fromEntries(['library', ...COLLECTION_KEYS].map((k) => [k, emptySummary()])) as ImportPlan['summary']

function split(issues: ValidationIssue[]) {
  return { issues: issues.filter((i) => i.severity === 'error'), warnings: issues.filter((i) => i.severity === 'warning') }
}

/** Step 1 for browser files: check the size before reading the content. */
/**
 * A ZIP from the per-subject export: checked against its manifest (files, checksums,
 * library), combined, then planned exactly like a JSON import.
 */
export async function planImportZip(file: Blob, opts: PlanImportOptions): Promise<ImportPlan> {
  const tooLarge = checkFileSize(file.size, opts.config ?? defaultConfig)
  if (tooLarge.length) return fail(tooLarge)
  try {
    const { unzipSync, strFromU8 } = await import('fflate')
    const entries = unzipSync(new Uint8Array(await file.arrayBuffer()))
    const files = new Map(
      Object.entries(entries)
        .filter(([p]) => p.endsWith('.json'))
        .map(([p, b]) => [p, strFromU8(b)]),
    )
    return planSet(files, opts)
  } catch (e) {
    return fail([error('/', 'import.readFailed', { message: e instanceof Error ? e.message : String(e) })])
  }
}

/** Several files chosen together: subject and package files (with or without manifest.json), or one backup. */
export async function planImportFiles(list: File[], opts: PlanImportOptions): Promise<ImportPlan> {
  if (list.length === 1) return /\.zip$/i.test(list[0].name) || list[0].type === 'application/zip' ? planImportZip(list[0], opts) : planImportFile(list[0], opts)
  const total = list.reduce((n, f) => n + f.size, 0)
  const tooLarge = checkFileSize(total, opts.config ?? defaultConfig)
  if (tooLarge.length) return fail(tooLarge)
  try {
    return planSet(new Map(await Promise.all(list.map(async (f) => [f.name, await f.text()] as [string, string]))), opts)
  } catch (e) {
    return fail([error('/', 'import.readFailed', { message: e instanceof Error ? e.message : String(e) })])
  }
}

const fail = (issues: ImportPlan['issues']): ImportPlan => ({ ok: false, summary: newSummary(), changes: [], issues, warnings: [] })

/** With manifest.json: checked set. Without: loose subject/package files (checksums not checked, warning). */
async function planSet(files: Map<string, string>, opts: PlanImportOptions): Promise<ImportPlan> {
  const { combineSubjectSet, combineLooseFiles } = await import('./subjectSet')
  const withManifest = [...files.keys()].some((p) => p === 'manifest.json' || p.endsWith('/manifest.json'))
  const r = withManifest ? await combineSubjectSet(files) : combineLooseFiles(files, opts.existing)
  if (!r.ok) return fail(r.issues.map((i) => error('/' + i.path, i.code, { path: i.path, count: i.count ?? 0 })))
  const plan = planImport(new TextEncoder().encode(JSON.stringify(r.document)), opts)
  return withManifest ? plan : { ...plan, warnings: [warning('/', 'set.looseFiles', { count: files.size }), ...plan.warnings] }
}

export async function planImportFile(file: Blob, opts: PlanImportOptions): Promise<ImportPlan> {
  const tooLarge = checkFileSize(file.size, opts.config ?? defaultConfig)
  if (tooLarge.length) return { ok: false, summary: newSummary(), changes: [], issues: tooLarge, warnings: [] }
  let buf: ArrayBuffer
  try {
    buf = await file.arrayBuffer()
  } catch (e) {
    const issue = error('/', 'import.readFailed', { message: e instanceof Error ? e.message : String(e) })
    return { ok: false, summary: newSummary(), changes: [], issues: [issue], warnings: [] }
  }
  // A single subject or package file (from the per-subject export) is planned like a set without manifest.
  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(buf)
    const type = (JSON.parse(text) as { header?: { fileType?: string } }).header?.fileType
    if (type === 'subject' || type === 'package') return planSet(new Map([[(file as File).name ?? 'file.json', text]]), opts)
  } catch {
    // not JSON or not UTF-8: planImport reports it
  }
  return planImport(buf, opts)
}

export function planImport(input: ImportInput, opts: PlanImportOptions): ImportPlan {
  const summary = newSummary()
  const validated = validateImport(input, opts)
  const { issues, warnings } = split(validated.issues)
  const doc = validated.document
  const quarantine = validated.quarantine
  if (!doc) return { ok: false, summary, changes: [], issues, warnings, compatibility: validated.compatibility, quarantine }

  const imported: LibraryData = {
    library: doc.library,
    categories: doc.categories,
    requirements: doc.requirements,
    requirementVersions: doc.requirementVersions,
    packages: doc.packages,
    packageVersions: doc.packageVersions,
    relations: doc.relations,
    projects: doc.projects,
    projectBaselines: doc.projectBaselines,
  }
  const existing = opts.existing
  const changes: ObjectChange[] = []
  const conflict = (path: string, code: string, params: Record<string, unknown> = {}) => issues.push(error(path, code, params))

  // Library object
  let library = imported.library
  if (!existing) {
    summary.library.new = 1
    changes.push({ collection: 'library', id: library.id, kind: 'new', path: '/library' })
  } else if (existing.library.id !== imported.library.id) {
    library = existing.library
    summary.library.kept = 1
    warnings.push(warning('/library/id', 'import.differentLibrary', { name: imported.library.name, prefix: imported.library.prefix }))
  } else {
    const kind = fingerprint('library', existing.library) === fingerprint('library', imported.library) ? 'identical' : 'changed'
    summary.library[kind]++
    changes.push({ collection: 'library', id: library.id, kind, path: '/library' })
  }

  // Index existing objects
  const existingById = new Map<string, { collection: CollectionKey; obj: Record<string, unknown> }>()
  if (existing) for (const c of COLLECTION_KEYS) for (const o of existing[c] ?? []) existingById.set(o.id, { collection: c, obj: o as never })
  if (existing) existingById.set(existing.library.id, { collection: 'library' as never, obj: {} })

  // Compare (step 8)
  const merged = { library } as LibraryData
  const importedIds = new Set<string>()
  const localOnly: Record<string, number[]> = {}
  for (const c of COLLECTION_KEYS) {
    const out: unknown[] = []
    imported[c].forEach((obj, i) => {
      const path = `/${c}/${i}`
      importedIds.add(obj.id)
      out.push(obj)
      const prev = existingById.get(obj.id)
      let kind: ChangeKind
      if (!prev) kind = 'new'
      else if (prev.collection !== c) {
        kind = 'conflict'
        conflict(`${path}/id`, 'import.idCollision', { id: obj.id, collection: prev.collection })
      } else if (fingerprint(c, prev.obj) === fingerprint(c, obj)) kind = 'identical'
      else {
        const reason = historyConflict(c, prev.obj, obj as never)
        if (reason) {
          kind = 'conflict'
          conflict(path, reason, { id: obj.id })
        } else kind = 'changed'
      }
      summary[c][kind === 'conflict' ? 'conflicting' : kind]++
      changes.push({ collection: c, id: obj.id, kind, path })
    })
    localOnly[c] = []
    ;(existing?.[c] ?? []).forEach((obj, i) => {
      if (importedIds.has(obj.id)) return
      out.push(obj)
      localOnly[c].push(i)
      summary[c].kept++
    })
    ;(merged as unknown as Record<string, unknown[]>)[c] = out
  }

  // Combined result must still satisfy all domain rules (e.g. code collisions with
  // a different UUID, two drafts, duplicate subject prefixes). New errors are conflicts.
  if (existing && !hasErrors(issues)) {
    for (const i of validateDomain(merged, opts.config)) {
      if (i.severity !== 'error') continue
      const mapped = remap(i, imported, localOnly)
      // Drawings already kept in the local library, or accepted into quarantine by this restore,
      // are not new failures. Everything else is.
      if (i.params[SVG_ISSUE] && (mapped.params.source === 'library' || quarantine?.accepted)) continue
      issues.push(mapped)
    }
  }

  warnings.push(...reviewWarnings(imported, merged, existing, changes))

  if (hasErrors(issues)) return { ok: false, header: doc.header, summary, changes, issues, warnings, quarantine }
  return { ok: true, header: doc.header, summary, changes, issues, warnings, result: canonicalLibrary(merged), compatibility: validated.compatibility, quarantine }
}

/** Reason code if replacing `prev` with `next` would change history, else undefined. */
function historyConflict(c: CollectionKey, prev: Record<string, unknown>, next: Record<string, unknown>): string | undefined {
  switch (c) {
    case 'requirementVersions':
      return prev.status === 'published' ? 'import.publishedVersionChanged' : undefined
    case 'packageVersions':
      return prev.status === 'published' ? 'import.publishedPackageVersionChanged' : undefined
    case 'projectBaselines':
      return prev.status === 'published' ? 'import.publishedBaselineChanged' : undefined
    case 'requirements': {
      const p = prev as unknown as Requirement
      const n = next as unknown as Requirement
      if (p.code !== undefined && p.code !== n.code) return 'import.codeChanged'
      const pe = p.lifecycle ?? []
      const ne = n.lifecycle ?? []
      if (pe.length > ne.length || pe.some((e, i) => JSON.stringify(sortKeys(e)) !== JSON.stringify(sortKeys(ne[i])))) return 'import.lifecycleChanged'
      return undefined
    }
    case 'categories':
      return typeof prev.nextSequenceNumber === 'number' && (typeof next.nextSequenceNumber !== 'number' || next.nextSequenceNumber < prev.nextSequenceNumber)
        ? 'import.sequenceNumberDecreased'
        : undefined
    default:
      return undefined
  }
}

function sortKeys(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(sortKeys)
  if (v && typeof v === 'object')
    return Object.fromEntries(
      Object.entries(v as Record<string, unknown>)
        .sort(([a], [b]) => (a < b ? -1 : 1))
        .map(([k, x]) => [k, sortKeys(x)]),
    )
  return v
}

/** Map a path in the merged data back to the import file, or to the existing library (params.source = "library"). */
function remap(issue: ValidationIssue, imported: LibraryData, localOnly: Record<string, number[]>): ValidationIssue {
  const r = remapPath(issue.path, imported, localOnly)
  const params: Record<string, unknown> = { ...issue.params, conflict: true, source: r.source }
  if (typeof params.firstPath === 'string') {
    const f = remapPath(params.firstPath, imported, localOnly)
    params.firstPath = f.path
    params.firstSource = f.source
  }
  return { ...issue, path: r.path, params }
}

function remapPath(path: string, imported: LibraryData, localOnly: Record<string, number[]>) {
  const m = /^\/(\w+)\/(\d+)(.*)$/.exec(path)
  if (!m || !(m[1] in localOnly)) return { path, source: 'import' }
  const c = m[1] as CollectionKey
  const idx = Number(m[2])
  const n = imported[c].length
  return idx < n ? { path, source: 'import' } : { path: `/${c}/${localOnly[c][idx - n]}${m[3]}`, source: 'library' }
}

/** Latest version per requirement (highest versionNumber). */
function latestVersions(versions: RequirementVersion[]): Map<string, RequirementVersion> {
  const m = new Map<string, RequirementVersion>()
  for (const v of versions) {
    const cur = m.get(v.requirementId)
    if (!cur || v.versionNumber > cur.versionNumber) m.set(v.requirementId, v)
  }
  return m
}

const norm = (s: string) => s.trim().replace(/\s+/g, ' ').toLowerCase()

/** Warnings for review (docs/workflow.md "Warnings for Review"). */
function reviewWarnings(imported: LibraryData, merged: LibraryData, existing: LibraryData | undefined, changes: ObjectChange[]): ValidationIssue[] {
  const out: ValidationIssue[] = []
  const kindOf = new Map(changes.map((c) => [c.collection + ':' + c.id, c.kind]))

  // New subject areas
  imported.categories.forEach((c, i) => {
    if (c.parentId === undefined && kindOf.get('categories:' + c.id) === 'new')
      out.push(warning(`/categories/${i}`, 'import.newSubjectArea', { name: c.name, prefix: c.subjectPrefix ?? '' }))
  })

  // Same title / identical content on different requirements (current versions, combined library)
  const latest = latestVersions(merged.requirementVersions)
  const codeOf = new Map(merged.requirements.map((r) => [r.id, r.code ?? r.id]))
  const byTitle = new Map<string, string[]>()
  const byContent = new Map<string, string[]>()
  for (const [reqId, v] of latest) {
    const t = norm(v.title)
    byTitle.set(t, [...(byTitle.get(t) ?? []), reqId])
    const c = norm(v.text) + '\u0000' + v.obligation
    byContent.set(c, [...(byContent.get(c) ?? []), reqId])
  }
  const versionIndex = new Map(imported.requirementVersions.map((v, i) => [v.id, i]))
  for (const [reqId, v] of latest) {
    const i = versionIndex.get(v.id)
    if (i === undefined) continue // only report for objects in the file
    const others = (list: string[] | undefined) => (list ?? []).filter((id) => id !== reqId).map((id) => codeOf.get(id))
    const sameTitle = others(byTitle.get(norm(v.title)))
    if (sameTitle.length) out.push(warning(`/requirementVersions/${i}/title`, 'import.duplicateTitle', { title: v.title, others: sameTitle.join(', ') }))
    const sameText = others(byContent.get(norm(v.text) + '\u0000' + v.obligation))
    if (sameText.length) out.push(warning(`/requirementVersions/${i}/text`, 'import.identicalContent', { others: sameText.join(', ') }))
  }

  // Codes with a different library prefix than the local library
  const localPrefix = (existing ?? imported).library.prefix
  const foreign = new Map<string, number>()
  for (const r of imported.requirements) {
    const p = r.code ? parseCode(r.code) : undefined
    if (p && p.libraryPrefix !== localPrefix) foreign.set(p.libraryPrefix, (foreign.get(p.libraryPrefix) ?? 0) + 1)
  }
  for (const [prefix, count] of [...foreign].sort()) out.push(warning('/requirements', 'import.otherLibraryPrefix', { prefix, localPrefix, count }))

  return out
}
