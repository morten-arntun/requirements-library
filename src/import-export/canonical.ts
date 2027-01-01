/**
 * Canonical (deterministic) form of library data, shared by export and import.
 * - Fixed property order as defined in schemas/ (identity, content, timestamps).
 * - Unknown properties, undefined, null and empty strings are dropped.
 * - Optional arrays (categoryIds, lifecycle) are omitted when empty; categoryIds are sorted.
 * - ID lists in project baselines (packageVersionIds, sourcePackageVersionIds) are sorted;
 *   baseline entries are sorted by requirementId and review items by id.
 * - Collections are sorted per docs/data-model.md "Formatting Conventions".
 * Package tree items keep their user-defined order.
 */
import { SCHEMA_VERSION, type DocumentHeader, type LibraryData, type LibraryDocument, type ProjectDocument } from '../core/models'

/** Property order per entity. Must match the `properties` order in schemas/ (checked by a test). */
export const KEY_ORDER = {
  document: ['schemaVersion', 'header', 'library', 'categories', 'requirements', 'requirementVersions', 'packages', 'packageVersions', 'relations', 'projects', 'projectBaselines'],
  header: ['fileType', 'createdAt', 'generator', 'libraryId', 'title', 'comment', 'redacted', 'redactedFields', 'readOnly', 'contentHash'],
  generator: ['name', 'version'],
  library: ['id', 'name', 'prefix', 'organization', 'description', 'createdAt', 'lastChange'],
  category: ['id', 'name', 'parentId', 'subjectPrefix', 'nextSequenceNumber', 'description', 'lastChange'],
  requirement: ['id', 'code', 'primarySubjectAreaId', 'categoryIds', 'lifecycle', 'origin', 'createdAt', 'lastChange'],
  origin: ['libraryId', 'libraryName', 'organization', 'requirementId', 'code', 'versionNumber', 'importedAt'],
  lifecycleEvent: ['status', 'comment', 'author', 'at'],
  author: ['name', 'title'],
  requirementVersion: ['id', 'requirementId', 'versionNumber', 'status', 'title', 'text', 'obligation', 'verificationMethod', 'contentBlocks', 'blockReferences', 'sourceReference', 'author', 'revisionComment', 'createdAt', 'publishedAt', 'lastChange'],
  package: ['id', 'code', 'name', 'description', 'createdAt', 'lastChange'],
  packageVersion: ['id', 'packageId', 'versionNumber', 'status', 'items', 'author', 'responsibleUnit', 'revisionComment', 'createdAt', 'publishedAt', 'lastChange'],
  section: ['kind', 'title', 'children'],
  requirementRef: ['kind', 'requirementVersionId'],
  relation: ['id', 'type', 'sourceRequirementId', 'targetRequirementId', 'comment', 'createdAt', 'lastChange'],
  project: ['id', 'code', 'name', 'description', 'createdAt', 'lastChange'],
  projectBaseline: ['id', 'projectId', 'versionNumber', 'status', 'packageVersionIds', 'entries', 'items', 'author', 'revisionComment', 'createdAt', 'publishedAt', 'lastChange'],
  projectEntry: ['requirementId', 'requirementVersionId', 'sourcePackageVersionIds', 'deviation'],
  projectDeviation: ['text', 'comment', 'author', 'at'],
  reviewItem: ['id', 'type', 'requirementId', 'fromVersionId', 'toVersionId', 'decision', 'chosenVersionId', 'deviationText', 'comment', 'author', 'decidedAt'],
} as const

type Obj = Record<string, unknown>

function isEmpty(v: unknown): boolean {
  return v === undefined || v === null || v === ''
}

/** Copy `src` with keys in `order`, dropping unknown and empty values. `map` transforms nested values. */
function pick(src: unknown, order: readonly string[], map: Record<string, (v: unknown) => unknown> = {}): Obj {
  const o = (src ?? {}) as Obj
  const out: Obj = {}
  for (const k of order) {
    let v = o[k]
    if (isEmpty(v)) continue
    if (map[k]) v = map[k](v)
    if (isEmpty(v)) continue
    out[k] = v
  }
  return out
}

/** Plain code-point string comparison (locale independent, deterministic). */
export function cmp(a: string | number | undefined, b: string | number | undefined): number {
  if (a === b) return 0
  if (a === undefined) return 1
  if (b === undefined) return -1
  return a < b ? -1 : 1
}

const author = (v: unknown) => pick(v, KEY_ORDER.author)
const optionalArray = <T>(f: (a: unknown[]) => T[]) => (v: unknown) => {
  const a = Array.isArray(v) ? f(v) : []
  return a.length ? a : undefined
}

/** Required ID list (never omitted): de-duplicated and sorted. */
const idList = (v: unknown) => (Array.isArray(v) ? [...new Set(v as string[])].sort(cmp) : [])

function node(n: unknown): Obj {
  const o = (n ?? {}) as Obj
  if (o.kind === 'section') return pick(o, KEY_ORDER.section, { children: (c) => (Array.isArray(c) ? c.map(node) : []) })
  return pick(o, KEY_ORDER.requirementRef)
}

export const canonical = {
  library: (v: unknown) => pick(v, KEY_ORDER.library),
  category: (v: unknown) => pick(v, KEY_ORDER.category),
  requirement: (v: unknown) =>
    pick(v, KEY_ORDER.requirement, {
      categoryIds: optionalArray((a) => [...new Set(a as string[])].sort(cmp)),
      lifecycle: optionalArray((a) => a.map((e) => pick(e, KEY_ORDER.lifecycleEvent, { author }))),
      origin: (o: unknown) => pick(o, KEY_ORDER.origin),
    }),
  requirementVersion: (v: unknown) => pick(v, KEY_ORDER.requirementVersion, {
    author,
    contentBlocks: optionalArray(a => a.map(block => {
      const b = pick(block, ['id', 'type', 'title', 'role', 'captionMode', 'captionText', 'headings', 'rows', 'altText', 'format', 'content', 'sanitizationVersion'])
      if (b.captionMode === 'auto') delete b.captionMode
      return b
    })),
    blockReferences: optionalArray(a => a.map(ref => pick(ref, ['offset', 'blockId']))),
  }),
  package: (v: unknown) => pick(v, KEY_ORDER.package),
  packageVersion: (v: unknown) =>
    pick(v, KEY_ORDER.packageVersion, { items: (a) => (Array.isArray(a) ? a.map(node) : []), author }),
  relation: (v: unknown) => pick(v, KEY_ORDER.relation),
  project: (v: unknown) => pick(v, KEY_ORDER.project),
  projectBaseline: (v: unknown) =>
    pick(v, KEY_ORDER.projectBaseline, {
      packageVersionIds: idList,
      entries: (a) =>
        (Array.isArray(a) ? a : [])
          .map((e) =>
            pick(e, KEY_ORDER.projectEntry, {
              sourcePackageVersionIds: idList,
              deviation: (d) => pick(d, KEY_ORDER.projectDeviation, { author }),
            }),
          )
          .sort((x, y) => cmp(x.requirementId as string, y.requirementId as string)),
      items: (a) =>
        (Array.isArray(a) ? a : [])
          .map((it) => pick(it, KEY_ORDER.reviewItem, { author }))
          .sort((x, y) => cmp(x.id as string, y.id as string)),
      author,
    }),
  header: (v: unknown) =>
    pick(v, KEY_ORDER.header, {
      generator: (g) => pick(g, KEY_ORDER.generator),
      redactedFields: (a) => (Array.isArray(a) && a.length ? [...a].sort(cmp) : undefined),
    }),
}

/** Collection name -> canonicaliser. */
export const COLLECTIONS = {
  categories: canonical.category,
  requirements: canonical.requirement,
  requirementVersions: canonical.requirementVersion,
  packages: canonical.package,
  packageVersions: canonical.packageVersion,
  relations: canonical.relation,
  projects: canonical.project,
  projectBaselines: canonical.projectBaseline,
} as const
export type CollectionKey = keyof typeof COLLECTIONS
export const COLLECTION_KEYS = Object.keys(COLLECTIONS) as CollectionKey[]

type WithId = { id: string; code?: string }
/** By code where present (coded first), otherwise by id. */
const byCodeThenId = (a: WithId, b: WithId) => cmp(a.code, b.code) || cmp(a.id, b.id)
const byId = (a: WithId, b: WithId) => cmp(a.id, b.id)

/** Normalise and sort all collections. Never mutates the input. */
export function canonicalLibrary(data: LibraryData): LibraryData {
  const c = <K extends CollectionKey>(k: K) => (data[k] ?? []).map((x) => COLLECTIONS[k](x)) as unknown as LibraryData[K]
  return {
    library: canonical.library(data.library) as unknown as LibraryData['library'],
    categories: c('categories').sort(byId),
    requirements: c('requirements').sort(byCodeThenId),
    requirementVersions: c('requirementVersions').sort(
      (a, b) => cmp(a.requirementId, b.requirementId) || cmp(a.versionNumber, b.versionNumber) || cmp(a.id, b.id),
    ),
    packages: c('packages').sort(byCodeThenId),
    packageVersions: c('packageVersions').sort(
      (a, b) => cmp(a.packageId, b.packageId) || cmp(a.versionNumber, b.versionNumber) || cmp(a.id, b.id),
    ),
    relations: c('relations').sort(byId),
    projects: c('projects').sort(byCodeThenId),
    projectBaselines: c('projectBaselines').sort(
      (a, b) => cmp(a.projectId, b.projectId) || cmp(a.versionNumber, b.versionNumber) || cmp(a.id, b.id),
    ),
  }
}

/** Build a canonical document object (header + sorted content). */
export function canonicalDocument(header: DocumentHeader, data: LibraryData): LibraryDocument {
  return { schemaVersion: SCHEMA_VERSION, header: canonical.header(header) as unknown as DocumentHeader, ...canonicalLibrary(data) }
}

/** Canonical project file object (no relations). */
export function canonicalProjectDocument(header: DocumentHeader, data: Omit<LibraryData, 'relations'>): ProjectDocument {
  const { relations: _r, ...rest } = canonicalLibrary({ ...data, relations: [] })
  return { schemaVersion: SCHEMA_VERSION, header: canonical.header(header) as unknown as ProjectDocument['header'], ...rest }
}

/** 2-space indent, LF, final newline. Key order is the insertion order produced above. */
export function serialize(doc: unknown): string {
  return JSON.stringify(doc, null, 2) + '\n'
}

/** Stable string for equality comparison of one object (canonical key order). */
export function fingerprint(collection: CollectionKey | 'library', obj: unknown): string {
  const f = collection === 'library' ? canonical.library : COLLECTIONS[collection]
  return JSON.stringify(f(obj))
}
