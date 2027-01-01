/**
 * Read-only project file (docs/projects.md "Export the project file"): one published
 * baseline of one project (optionally with earlier published baselines) and only the
 * library data it references. The header carries `readOnly: true` and a `contentHash`
 * (`sha256:` over the canonical serialization of the document without contentHash).
 * Pure apart from Web Crypto (crypto.subtle, available in browsers and Node 20+).
 */
import { assertFiguresExportable } from './figures'
import type {
  LibraryData,
  PackageVersion,
  ProjectBaseline,
  ProjectDocument,
  RedactableField,
} from '../core/models'
import { ajvValidator } from '../core/validation/ajvValidator'
import { validateBlocks } from '../core/validation/blocks'
import type { ValidationIssue } from '../core/validation/schemaValidator'
import { nowUtc } from '../core/time'
import { canonicalProjectDocument, serialize } from '../core/format/canonical'
import { header, redactLibrary, type SharingOptions } from './exportJson'

export interface ProjectFileOptions extends SharingOptions {
  /** Also include all earlier published baselines of the project. */
  includeHistory?: boolean
}

/** Raised when the project or baseline does not exist or the baseline is not published. */
export class ProjectExportError extends Error {
  readonly code: 'export.projectNotFound' | 'export.baselineNotPublished'
  constructor(code: ProjectExportError['code']) {
    super(code)
    this.name = 'ProjectExportError'
    this.code = code
  }
}

function packageRefs(pv: PackageVersion): string[] {
  const out: string[] = []
  const walk = (nodes: PackageVersion['items']) =>
    nodes.forEach((n) => (n.kind === 'section' ? walk(n.children) : out.push(n.requirementVersionId)))
  walk(pv.items)
  return out
}

/**
 * The subset of the library a project file needs: the project, the baseline(s), their
 * package versions and packages, every requirement version they reference (entries,
 * review items and package trees), those requirements and the categories they use
 * (with parents). No relations, no other projects.
 */
export function projectFileData(
  data: LibraryData,
  projectId: string,
  baselineId: string,
  includeHistory = false,
): Omit<LibraryData, 'relations'> {
  const project = data.projects.find((p) => p.id === projectId)
  const baseline = data.projectBaselines.find((b) => b.id === baselineId && b.projectId === projectId)
  if (!project || !baseline) throw new ProjectExportError('export.projectNotFound')
  if (baseline.status !== 'published') throw new ProjectExportError('export.baselineNotPublished')
  const baselines: ProjectBaseline[] = includeHistory
    ? data.projectBaselines.filter(
        (b) => b.projectId === projectId && b.status === 'published' && b.versionNumber <= baseline.versionNumber,
      )
    : [baseline]

  const pvIds = new Set<string>()
  const rvIds = new Set<string>()
  const reqIds = new Set<string>()
  for (const b of baselines) {
    b.packageVersionIds.forEach((id) => pvIds.add(id))
    for (const e of b.entries) {
      reqIds.add(e.requirementId)
      rvIds.add(e.requirementVersionId)
      e.sourcePackageVersionIds.forEach((id) => pvIds.add(id))
    }
    for (const it of b.items) {
      reqIds.add(it.requirementId)
      for (const id of [it.fromVersionId, it.toVersionId, it.chosenVersionId]) if (id) rvIds.add(id)
    }
  }
  const packageVersions = data.packageVersions.filter((pv) => pvIds.has(pv.id))
  for (const pv of packageVersions) packageRefs(pv).forEach((id) => rvIds.add(id))
  const requirementVersions = data.requirementVersions.filter((v) => rvIds.has(v.id))
  requirementVersions.forEach((v) => reqIds.add(v.requirementId))
  const requirements = data.requirements.filter((r) => reqIds.has(r.id))
  const packageIds = new Set(packageVersions.map((pv) => pv.packageId))

  const byId = new Map(data.categories.map((c) => [c.id, c]))
  const catIds = new Set<string>()
  const addCat = (id: string | undefined) => {
    while (id && !catIds.has(id) && byId.has(id)) {
      catIds.add(id)
      id = byId.get(id)!.parentId
    }
  }
  for (const r of requirements) {
    addCat(r.primarySubjectAreaId)
    r.categoryIds?.forEach(addCat)
  }

  const { description: _d, ...library } = data.library
  return {
    library,
    categories: data.categories.filter((c) => catIds.has(c.id)),
    requirements,
    requirementVersions,
    packages: data.packages.filter((p) => packageIds.has(p.id)),
    packageVersions,
    projects: [project],
    projectBaselines: baselines,
  }
}

/** `sha256:<64 hex>` of a string (UTF-8). */
export async function sha256(text: string): Promise<string> {
  const digest = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return 'sha256:' + [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

/** Hash of a project document: canonical serialization with header.contentHash removed. */
export async function projectContentHash(doc: ProjectDocument | Record<string, unknown>): Promise<string> {
  const d = doc as ProjectDocument
  const { contentHash: _h, ...h } = (d.header ?? {}) as ProjectDocument['header']
  const { schemaVersion: _s, header: _x, ...data } = d
  const canon = canonicalProjectDocument(h as ProjectDocument['header'], data as Omit<LibraryData, 'relations'>)
  return sha256(serialize({ ...canon, schemaVersion: d.schemaVersion }))
}

/**
 * Export one published baseline as a read-only project file. Same redaction options as
 * the sharing export. Throws ProjectExportError if the baseline is missing or a draft.
 */
export async function exportProjectFile(
  data: LibraryData,
  projectId: string,
  baselineId: string,
  opts: ProjectFileOptions = {},
): Promise<string> {
  const subset = projectFileData(data, projectId, baselineId, opts.includeHistory)
  assertFiguresExportable(subset, subset.requirementVersions)
  const fields: RedactableField[] = []
  if (opts.anonymiseAuthor) fields.push('author.name')
  if (opts.omitSourceReferences) fields.push('sourceReference')
  const redacted = redactLibrary({ ...subset, relations: [] }, opts)
  const { relations: _r, ...content } = redacted
  const project = subset.projects[0]
  const h = { ...header(data, 'project', opts, fields), title: `${project.code} ${project.name}`, readOnly: true as const }
  const doc = canonicalProjectDocument(h, content)
  const contentHash = await projectContentHash(doc)
  return serialize(canonicalProjectDocument({ ...h, contentHash }, content))
}

export interface ProjectFileCheck {
  /** Passed JSON Schema and is a project file. */
  valid: boolean
  /** Schema issues, or import.notProjectFile / import.invalidJson. */
  issues: ValidationIssue[]
  /** The recalculated hash equals header.contentHash. False when invalid. */
  hashOk: boolean
  /** Parsed document when it is valid. */
  document?: ProjectDocument
}

/** Open a project file: validate, then recalculate the content hash ("Modified outside the app" when false). */
export async function verifyProjectFile(text: string): Promise<ProjectFileCheck> {
  let parsed: unknown
  try {
    parsed = JSON.parse(text.charCodeAt(0) === 0xfeff ? text.slice(1) : text)
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e)
    return { valid: false, hashOk: false, issues: [{ path: '/', code: 'import.invalidJson', params: { message }, severity: 'error' }] }
  }
  const fileType = (parsed as { header?: { fileType?: unknown } } | null)?.header?.fileType
  if (fileType !== 'project')
    return { valid: false, hashOk: false, issues: [{ path: '/header/fileType', code: 'import.notProjectFile', params: {}, severity: 'error' }] }
  // Check a frozen file against its original contract and hash, not a converted copy.
  const version = (parsed as { schemaVersion?: unknown }).schemaVersion
  const schema = ajvValidator.validateDocument(parsed, version === '1.1' || version === '1.2' || version === '1.3' || version === '1.4' || version === '1.5' ? version : undefined)
  if (!schema.valid) return { valid: false, hashOk: false, issues: schema.issues }
  const document = parsed as ProjectDocument
  const issues = document.requirementVersions.flatMap(validateBlocks)
  if (issues.length) return { valid: false, hashOk: false, issues }
  const hashOk = (await projectContentHash(document)) === document.header.contentHash
  return { valid: true, hashOk, issues: [], document }
}

/** File name `<project code>-baseline-<n>-YYYY-MM-DD.json` (UTC date). */
export function projectFileName(projectCode: string, baselineNumber: number, at: string | Date = new Date()): string {
  const iso = typeof at === 'string' ? at : nowUtc(at)
  const code = projectCode.replace(/[^A-Za-z0-9_-]/g, '') || 'project'
  return `${code}-baseline-${baselineNumber}-${iso.slice(0, 10)}.json`
}
