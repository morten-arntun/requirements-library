/**
 * «Krav og kravpakker» import (docs/workflow.md "Importing requirements and packages").
 * Turns a validated backup, sharing file or subject set into the document that is planned
 * and previewed like any other import. Projects and baselines are never taken along.
 *
 * - `asIs`: requirements and packages keep their IDs, codes, versions and history.
 * - `drafts`: every active requirement becomes a new draft (new ID, no code, version 1) with the
 *   content of its latest published version, ready for review and publishing in this library.
 *   Withdrawn requirements are skipped. Packages become new draft packages with the same sections;
 *   requirement lines are left out, because a package may only reference published versions
 *   (domain.packageReferencesDraft). Add the requirements again after publishing them.
 *   Subject areas are matched to local ones by subject prefix or name.
 */
import type { Author, Category, LibraryData, LibraryDocument, PackageNode, Relation, Requirement, RequirementVersion } from '../core/models'

export type BundleMode = 'asIs' | 'drafts'

export interface BundleOptions {
  mode: BundleMode
  existing?: LibraryData
  author: Author
  now: string
  newId: () => string
}

const isActive = (r: Requirement) => (r.lifecycle?.at(-1)?.status ?? 'active') === 'active'
const latest = <T extends { versionNumber: number; status: string }>(vs: T[]) =>
  [...vs].sort((a, b) => b.versionNumber - a.versionNumber).find((v) => v.status === 'published') ?? [...vs].sort((a, b) => b.versionNumber - a.versionNumber)[0]

export function toBundle(doc: LibraryDocument, opts: BundleOptions): LibraryDocument {
  const base = { ...doc, projects: [], projectBaselines: [] }
  if (opts.existing) base.library = opts.existing.library
  base.header = { ...doc.header, fileType: 'backup', libraryId: base.library.id, title: base.library.name }
  if (opts.mode === 'asIs') return base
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
    const same =
      local.find((l) => l.id === c.id) ??
      (c.subjectPrefix ? local.find((l) => l.subjectPrefix === c.subjectPrefix) : undefined) ??
      local.find((l) => l.name === c.name && l.parentId === parent)
    if (same) catMap.set(id, same.id)
    else {
      catMap.set(id, c.id)
      categories.push({ ...c, parentId: parent })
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

  const mapItems = (items: PackageNode[]): PackageNode[] => items.flatMap((n): PackageNode[] => (n.kind === 'section' ? [{ ...n, children: mapItems(n.children) }] : []))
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
