/**
 * «Hent krav fra andre» import (docs/workflow.md "Importing requirements and packages").
 * Turns a validated backup or sharing file into the document that is planned and previewed
 * like any other import. Projects, baselines and the source's drafts are never taken along;
 * only published versions are. `selection` limits the content to chosen packages and subject
 * areas (with every requirement a chosen package needs), `subjectMap` maps the source's subject
 * areas to local ones, and `newLibrary` creates this library when the browser has none.
 *
 * - `asIs`: requirements and packages keep their IDs, codes, versions and history.
 * - `drafts`: every active requirement becomes a new draft (new ID, no code, version 1) with the
 *   content of its latest published version, ready for review and publishing in this library.
 *   Withdrawn requirements are skipped. Packages become new draft packages with the same sections and
 *   requirement lines, pointing to the new drafts. A draft package may reference draft versions;
 *   it can only be published once all its requirements are published (domain.packageReferencesDraft).
 *   Subject areas are matched to local ones by subject prefix or name.
 */
import type { Author, Category, LibraryData, LibraryDocument, PackageNode, Relation, Requirement, RequirementVersion } from '../core/models'

export type BundleMode = 'asIs' | 'drafts'

export interface BundleSelection {
  /** Source package IDs to take; undefined = all. */
  packageIds?: readonly string[]
  /** Source subject area IDs whose requirements to take; undefined = all. */
  subjectIds?: readonly string[]
}

export interface NewLibrary {
  name: string
  prefix: string
  organization?: string
}

export interface BundleOptions {
  mode: BundleMode
  existing?: LibraryData
  author: Author
  now: string
  newId: () => string
  selection?: BundleSelection
  /** «Bare siste versjon»: source subject area ID → local subject area ID, or NEW_SUBJECT to add it. */
  subjectMap?: Readonly<Record<string, string>>
  /** Required when there is no library in this browser: the library the content is taken into. */
  newLibrary?: NewLibrary
}

export const NEW_SUBJECT = 'new'

/** What the source offers, for the check boxes in the preview. Counts published content only. */
export interface BundleContents {
  library: { name: string; organization?: string }
  packages: { id: string; code: string; name: string; requirements: number; subjectIds: string[] }[]
  subjects: { id: string; name: string; subjectPrefix?: string; requirements: number }[]
}

const isActive = (r: Requirement) => (r.lifecycle?.at(-1)?.status ?? 'active') === 'active'
const latest = <T extends { versionNumber: number; status: string }>(vs: T[]) =>
  [...vs].sort((a, b) => b.versionNumber - a.versionNumber).find((v) => v.status === 'published') ?? [...vs].sort((a, b) => b.versionNumber - a.versionNumber)[0]

/** Only published versions; requirements and packages without one are left out. */
function publishedOnly(doc: LibraryDocument): LibraryDocument {
  const requirementVersions = doc.requirementVersions.filter((v) => v.status === 'published')
  const withVersion = new Set(requirementVersions.map((v) => v.requirementId))
  const packageVersions = doc.packageVersions.filter((v) => v.status === 'published')
  const withPackageVersion = new Set(packageVersions.map((v) => v.packageId))
  const requirements = doc.requirements.filter((r) => withVersion.has(r.id))
  const ids = new Set(requirements.map((r) => r.id))
  return {
    ...doc,
    requirements,
    requirementVersions,
    relations: doc.relations.filter((r) => ids.has(r.sourceRequirementId) && ids.has(r.targetRequirementId)),
    packages: doc.packages.filter((p) => withPackageVersion.has(p.id)),
    packageVersions,
  }
}

const refsOf = (items: PackageNode[]): string[] => items.flatMap((n) => (n.kind === 'section' ? refsOf(n.children) : [n.requirementVersionId]))
const topArea = (doc: Pick<LibraryDocument, 'categories'>, id: string): string => {
  const c = doc.categories.find((x) => x.id === id)
  return c?.parentId ? topArea(doc, c.parentId) : id
}

/** Limit to the selection: chosen subject areas plus every requirement a chosen package references. */
function selected(doc: LibraryDocument, sel: BundleSelection | undefined): LibraryDocument {
  if (!sel || (!sel.packageIds && !sel.subjectIds)) return doc
  const pkgIds = new Set(sel.packageIds ?? doc.packages.map((p) => p.id))
  const subjIds = new Set(sel.subjectIds ?? [])
  const packages = doc.packages.filter((p) => pkgIds.has(p.id))
  const packageVersions = doc.packageVersions.filter((v) => pkgIds.has(v.packageId))
  const versionOwner = new Map(doc.requirementVersions.map((v) => [v.id, v.requirementId]))
  const reqIds = new Set<string>()
  for (const v of packageVersions) for (const ref of refsOf(v.items)) reqIds.add(versionOwner.get(ref) ?? '')
  for (const r of doc.requirements) if (subjIds.has(topArea(doc, r.primarySubjectAreaId))) reqIds.add(r.id)
  const requirements = doc.requirements.filter((r) => reqIds.has(r.id))
  // Categories in use, with their parents.
  const used = new Set<string>()
  const addCat = (id: string | undefined) => {
    if (!id || used.has(id)) return
    used.add(id)
    addCat(doc.categories.find((c) => c.id === id)?.parentId)
  }
  for (const r of requirements) [r.primarySubjectAreaId, ...(r.categoryIds ?? [])].forEach(addCat)
  subjIds.forEach(addCat)
  return {
    ...doc,
    categories: doc.categories.filter((c) => used.has(c.id)),
    requirements,
    requirementVersions: doc.requirementVersions.filter((v) => reqIds.has(v.requirementId)),
    relations: doc.relations.filter((r) => reqIds.has(r.sourceRequirementId) && reqIds.has(r.targetRequirementId)),
    packages,
    packageVersions,
  }
}

/** Packages and subject areas the source offers (published content only; as drafts, withdrawn requirements are not counted). */
export function bundleContents(source: LibraryDocument, mode: BundleMode = 'asIs'): BundleContents {
  const doc = publishedOnly(source)
  const counted = (r: Requirement) => mode === 'asIs' || isActive(r)
  const reqById = new Map(doc.requirements.map((r) => [r.id, r]))
  const owner = new Map(doc.requirementVersions.map((v) => [v.id, v.requirementId]))
  const packages = doc.packages.map((p) => {
    const reqs = [...new Set(doc.packageVersions.filter((v) => v.packageId === p.id).flatMap((v) => refsOf(v.items).map((r) => owner.get(r))))]
      .map((id) => reqById.get(id ?? ''))
      .filter((r): r is Requirement => !!r && counted(r))
    return { id: p.id, code: p.code, name: p.name, requirements: reqs.length, subjectIds: [...new Set(reqs.map((r) => topArea(doc, r.primarySubjectAreaId)))] }
  })
  const subjects = doc.categories
    .filter((c) => !c.parentId)
    .map((c) => ({ id: c.id, name: c.name, subjectPrefix: c.subjectPrefix, requirements: doc.requirements.filter((r) => counted(r) && topArea(doc, r.primarySubjectAreaId) === c.id).length }))
  return { library: { name: source.library.name, ...(source.library.organization ? { organization: source.library.organization } : {}) }, packages, subjects }
}

/** Default subject area mapping for «Bare siste versjon»: same ID, subject prefix or name, otherwise a new area. */
export function suggestSubjectMap(source: LibraryDocument, existing?: LibraryData): Record<string, string> {
  const local = (existing?.categories ?? []).filter((c) => !c.parentId)
  return Object.fromEntries(
    source.categories
      .filter((c) => !c.parentId)
      .map((c) => [c.id, (local.find((l) => l.id === c.id) ?? (c.subjectPrefix ? local.find((l) => l.subjectPrefix === c.subjectPrefix) : undefined) ?? local.find((l) => l.name === c.name))?.id ?? NEW_SUBJECT]),
  )
}

/** «Opprinnelse»: where a requirement came from. An origin set by an earlier import is kept. */
function originOf(src: LibraryDocument, r: Requirement, versionNumber: number | undefined, now: string): NonNullable<Requirement['origin']> {
  if (r.origin) return r.origin
  return {
    libraryId: src.library.id,
    libraryName: src.library.name,
    ...(src.library.organization ? { organization: src.library.organization } : {}),
    requirementId: r.id,
    ...(r.code ? { code: r.code } : {}),
    ...(versionNumber ? { versionNumber } : {}),
    importedAt: now,
  }
}

export function toBundle(source: LibraryDocument, opts: BundleOptions): LibraryDocument {
  const doc = selected(publishedOnly(source), opts.selection)
  const base = { ...doc, projects: [], projectBaselines: [] }
  if (opts.existing) base.library = opts.existing.library
  else if (opts.newLibrary) {
    const { name, prefix, organization } = opts.newLibrary
    base.library = {
      id: opts.newId(),
      name: name.trim(),
      prefix: prefix.trim().toUpperCase(),
      ...(organization?.trim() ? { organization: organization.trim() } : {}),
      createdAt: opts.now,
      lastChange: opts.now,
    }
  }
  base.header = { ...doc.header, fileType: 'backup', libraryId: base.library.id, title: base.library.name }
  // The result is this library's content, not the sender's sharing file.
  base.header = { ...base.header, redacted: false }
  delete (base.header as { redactedFields?: unknown }).redactedFields
  if (opts.mode === 'asIs') {
    if (opts.existing?.library.id === source.library.id) return base
    const newest = new Map<string, number>()
    for (const v of doc.requirementVersions) newest.set(v.requirementId, Math.max(newest.get(v.requirementId) ?? 0, v.versionNumber))
    const known = new Map((opts.existing?.requirements ?? []).map((r) => [r.id, r.origin]))
    // A re-import keeps the origin already stored, so unchanged requirements stay identical.
    return { ...base, requirements: doc.requirements.map((r) => ({ ...r, origin: known.get(r.id) ?? originOf(source, r, newest.get(r.id), opts.now) })) }
  }
  const { existing, author, now, newId } = opts

  // Subject areas and categories: reuse local ones where possible.
  const local = existing?.categories ?? []
  const catMap = new Map<string, string>()
  const categories: Category[] = []
  const byId = new Map(doc.categories.map((c) => [c.id, c]))
  const mapCat = (id: string): string => {
    const hit = catMap.get(id)
    if (hit) return hit
    const c = byId.get(id)!
    const parent = c.parentId ? mapCat(c.parentId) : undefined
    const mapped = !c.parentId ? opts.subjectMap?.[c.id] : undefined
    const same =
      mapped === NEW_SUBJECT ? undefined :
      mapped ? local.find((l) => l.id === mapped) :
      local.find((l) => l.id === c.id) ??
      (c.subjectPrefix ? local.find((l) => l.subjectPrefix === c.subjectPrefix) : undefined) ??
      local.find((l) => l.name === c.name && l.parentId === parent)
    if (same) catMap.set(id, same.id)
    else {
      // A new area keeps the source ID unless that ID is already a local area (e.g. chosen «Opprett nytt» on a re-import).
      const nid = local.some((l) => l.id === c.id) ? newId() : c.id
      catMap.set(id, nid)
      categories.push({ ...c, id: nid, parentId: parent })
    }
    return catMap.get(id)!
  }
  doc.categories.forEach((c) => mapCat(c.id))
  // The file must be valid on its own, so local categories that are referenced travel along unchanged.
  const localById = new Map(local.map((l) => [l.id, l]))
  const addLocal = (id: string | undefined) => {
    const l = id ? localById.get(id) : undefined
    if (!l || categories.some((c) => c.id === l.id)) return
    categories.push(l)
    addLocal(l.parentId)
  }
  new Set(catMap.values()).forEach(addLocal)

  const reqMap = new Map<string, string>()
  const verMap = new Map<string, string>()
  const requirements: Requirement[] = []
  const requirementVersions: RequirementVersion[] = []
  for (const r of doc.requirements) {
    if (!isActive(r)) continue
    const own = doc.requirementVersions.filter((v) => v.requirementId === r.id)
    const v = latest(own)
    if (!v) continue
    const id = newId()
    const vid = newId()
    reqMap.set(r.id, id)
    own.forEach((o) => verMap.set(o.id, vid))
    requirements.push({
      id,
      primarySubjectAreaId: catMap.get(r.primarySubjectAreaId) ?? r.primarySubjectAreaId,
      ...(r.categoryIds?.length ? { categoryIds: r.categoryIds.map((c) => catMap.get(c) ?? c) } : {}),
      origin: originOf(source, r, v.versionNumber, now),
      createdAt: now,
      lastChange: now,
    } as Requirement)
    const blockIds = new Map((v.contentBlocks ?? []).map((b) => [b.id, newId()]))
    const { publishedAt: _p, revisionComment: _c, ...content } = v as RequirementVersion & { publishedAt?: string }
    requirementVersions.push({
      ...content,
      id: vid,
      requirementId: id,
      versionNumber: 1,
      status: 'draft',
      ...(v.contentBlocks ? { contentBlocks: v.contentBlocks.map((b) => ({ ...b, id: blockIds.get(b.id)! })) } : {}),
      ...(v.blockReferences ? { blockReferences: v.blockReferences.map((b) => ({ ...b, blockId: blockIds.get(b.blockId) ?? b.blockId })) } : {}),
      ...(v.sourceReference || r.code ? { sourceReference: v.sourceReference ?? r.code } : {}),
      author,
      createdAt: now,
      lastChange: now,
    } as RequirementVersion)
  }

  const relations: Relation[] = doc.relations
    .filter((rel) => reqMap.has(rel.sourceRequirementId) && reqMap.has(rel.targetRequirementId))
    .map((rel) => ({
      ...rel,
      id: newId(),
      sourceRequirementId: reqMap.get(rel.sourceRequirementId)!,
      targetRequirementId: reqMap.get(rel.targetRequirementId)!,
      createdAt: now,
      lastChange: now,
    }))

  const mapItems = (items: PackageNode[]): PackageNode[] => items.flatMap((n): PackageNode[] => (n.kind === 'section' ? [{ ...n, children: mapItems(n.children) }] : verMap.has(n.requirementVersionId) ? [{ ...n, requirementVersionId: verMap.get(n.requirementVersionId)! }] : []))
  const packages: LibraryData['packages'] = []
  const packageVersions: LibraryData['packageVersions'] = []
  const usedCodes = new Set((existing?.packages ?? []).map((p) => p.code))
  const freeCode = (code: string) => {
    let c = code
    for (let i = 2; usedCodes.has(c); i++) c = `${code}-${i}`
    usedCodes.add(c)
    return c
  }
  for (const p of doc.packages) {
    const v = latest(doc.packageVersions.filter((x) => x.packageId === p.id))
    const id = newId()
    packages.push({ ...p, id, code: freeCode(p.code), createdAt: now, lastChange: now })
    const { publishedAt: _p, revisionComment: _c, ...rest } = v ?? ({} as never)
    packageVersions.push({ ...rest, id: newId(), packageId: id, versionNumber: 1, status: 'draft', items: v ? mapItems(v.items) : [], author, createdAt: now, lastChange: now })
  }

  return { ...base, categories, requirements, requirementVersions, relations, packages, packageVersions }
}
