/**
 * Cross-object domain checks: identity, uniqueness and references
 * (docs/data-model.md "Domain Checks", items 1, 2, 3, 7, 8, 12, 13).
 * Input is assumed to have passed JSON Schema validation. Paths are JSON Pointers
 * into a backup document (same collection names as LibraryData).
 */
import { LIBRARY_COLLECTIONS, type Category, type LibraryData, type PackageNode } from '../models'
import { error } from './issues'
import type { ValidationIssue } from './schemaValidator'

export const MAX_SECTION_DEPTH = 3

const COLLECTIONS = LIBRARY_COLLECTIONS

/** Requirement code split into parts, or undefined if malformed. */
export function parseCode(code: string): { libraryPrefix: string; subjectPrefix: string; number: number } | undefined {
  const m = /^([A-Z][A-Z0-9]{1,9})-([A-Z0-9]{1,10})-([0-9]{4,})$/.exec(code)
  return m ? { libraryPrefix: m[1], subjectPrefix: m[2], number: Number(m[3]) } : undefined
}

/** NFK-SD-0042 and NFK-SD-00042 denote the same code. */
function normaliseCode(code: string): string {
  const p = parseCode(code)
  return p ? `${p.libraryPrefix}-${p.subjectPrefix}-${p.number}` : code
}

export function validateReferences(data: LibraryData): ValidationIssue[] {
  const issues: ValidationIssue[] = []

  // 1. Unique IDs across the whole file
  const seen = new Map<string, string>()
  const addId = (id: string, path: string) => {
    const first = seen.get(id)
    if (first) issues.push(error(path, 'domain.duplicateId', { id, firstPath: first }))
    else seen.set(id, path)
  }
  addId(data.library.id, '/library/id')
  for (const c of COLLECTIONS) (data[c] ?? []).forEach((o, i) => addId(o.id, `/${c}/${i}/id`))

  const categories = new Map(data.categories.map((c) => [c.id, c]))
  const requirements = new Set(data.requirements.map((r) => r.id))
  const versions = new Map(data.requirementVersions.map((v) => [v.id, v]))
  const packages = new Set(data.packages.map((p) => p.id))
  const unresolved = (path: string, id: string, target: string) =>
    issues.push(error(path, 'domain.unresolvedReference', { id, target }))

  // 2/3. Categories: parents resolve, no cycles; 7. unique subject prefixes
  const prefixes = new Map<string, number>()
  data.categories.forEach((c, i) => {
    if (c.parentId !== undefined) {
      if (!categories.has(c.parentId)) unresolved(`/categories/${i}/parentId`, c.parentId, 'category')
      else if (hasCycle(c, categories)) issues.push(error(`/categories/${i}/parentId`, 'domain.categoryCycle', { id: c.id }))
    }
    if (c.subjectPrefix !== undefined) {
      const first = prefixes.get(c.subjectPrefix)
      if (first !== undefined)
        issues.push(error(`/categories/${i}/subjectPrefix`, 'domain.duplicateSubjectPrefix', { prefix: c.subjectPrefix, firstPath: `/categories/${first}/subjectPrefix` }))
      else prefixes.set(c.subjectPrefix, i)
    }
  })

  // Requirements: subject area, categories, unique codes
  const codes = new Map<string, number>()
  data.requirements.forEach((r, i) => {
    const area = categories.get(r.primarySubjectAreaId)
    if (!area) unresolved(`/requirements/${i}/primarySubjectAreaId`, r.primarySubjectAreaId, 'category')
    else if (area.parentId !== undefined)
      issues.push(error(`/requirements/${i}/primarySubjectAreaId`, 'domain.primaryNotSubjectArea', { id: r.primarySubjectAreaId }))
    r.categoryIds?.forEach((id, j) => {
      if (!categories.has(id)) unresolved(`/requirements/${i}/categoryIds/${j}`, id, 'category')
    })
    if (r.code !== undefined) {
      const key = normaliseCode(r.code)
      const first = codes.get(key)
      if (first !== undefined)
        issues.push(error(`/requirements/${i}/code`, 'domain.duplicateCode', { code: r.code, firstPath: `/requirements/${first}/code` }))
      else codes.set(key, i)
    }
  })

  data.requirementVersions.forEach((v, i) => {
    if (!requirements.has(v.requirementId)) unresolved(`/requirementVersions/${i}/requirementId`, v.requirementId, 'requirement')
  })

  // 7. Unique package codes
  const pkgCodes = new Map<string, number>()
  data.packages.forEach((p, i) => {
    const first = pkgCodes.get(p.code)
    if (first !== undefined)
      issues.push(error(`/packages/${i}/code`, 'domain.duplicatePackageCode', { code: p.code, firstPath: `/packages/${first}/code` }))
    else pkgCodes.set(p.code, i)
  })

  // 8. Package trees
  data.packageVersions.forEach((pv, i) => {
    if (!packages.has(pv.packageId)) unresolved(`/packageVersions/${i}/packageId`, pv.packageId, 'package')
    const used = new Set<string>()
    const walk = (nodes: PackageNode[], base: string, depth: number) => {
      nodes.forEach((n, j) => {
        const path = `${base}/${j}`
        if (n.kind === 'section') {
          if (depth > MAX_SECTION_DEPTH)
            issues.push(error(path, 'domain.sectionTooDeep', { depth, max: MAX_SECTION_DEPTH }))
          walk(n.children, `${path}/children`, depth + 1)
          return
        }
        const ref = `${path}/requirementVersionId`
        const v = versions.get(n.requirementVersionId)
        if (!v) unresolved(ref, n.requirementVersionId, 'requirementVersion')
        else if (pv.status === 'published' && v.status !== 'published') issues.push(error(ref, 'domain.packageReferencesDraft', { id: n.requirementVersionId }))
        if (used.has(n.requirementVersionId))
          issues.push(error(ref, 'domain.duplicatePackageEntry', { id: n.requirementVersionId }))
        used.add(n.requirementVersionId)
      })
    }
    walk(pv.items, `/packageVersions/${i}/items`, 1)
  })

  // Relations
  data.relations.forEach((r, i) => {
    if (!requirements.has(r.sourceRequirementId)) unresolved(`/relations/${i}/sourceRequirementId`, r.sourceRequirementId, 'requirement')
    if (!requirements.has(r.targetRequirementId)) unresolved(`/relations/${i}/targetRequirementId`, r.targetRequirementId, 'requirement')
    if (r.sourceRequirementId === r.targetRequirementId)
      issues.push(error(`/relations/${i}/targetRequirementId`, 'domain.relationSelfReference', { id: r.sourceRequirementId }))
  })

  validateProjectReferences(data, issues)
  return issues
}

/**
 * 12/13. Projects: unique codes; baselines reference an existing project, published
 * package versions and published requirement versions of existing requirements.
 */
function validateProjectReferences(data: LibraryData, issues: ValidationIssue[]) {
  const projects = data.projects ?? []
  const baselines = data.projectBaselines ?? []
  if (!projects.length && !baselines.length) return
  const requirements = new Set(data.requirements.map((r) => r.id))
  const versions = new Map(data.requirementVersions.map((v) => [v.id, v]))
  const packageVersions = new Map(data.packageVersions.map((v) => [v.id, v]))
  const projectIds = new Set(projects.map((p) => p.id))
  const unresolved = (path: string, id: string, target: string) =>
    issues.push(error(path, 'domain.unresolvedReference', { id, target }))

  const codes = new Map<string, number>()
  projects.forEach((p, i) => {
    const first = codes.get(p.code)
    if (first !== undefined)
      issues.push(error(`/projects/${i}/code`, 'domain.duplicateProjectCode', { code: p.code, firstPath: `/projects/${first}/code` }))
    else codes.set(p.code, i)
  })

  /** A requirement version reference: must exist, be published and belong to `requirementId`. */
  const checkVersion = (path: string, id: string, requirementId: string) => {
    const v = versions.get(id)
    if (!v) return unresolved(path, id, 'requirementVersion')
    if (v.status !== 'published') issues.push(error(path, 'domain.baselineReferencesDraft', { id }))
    if (v.requirementId !== requirementId) issues.push(error(path, 'domain.baselineVersionMismatch', { id, requirementId }))
  }

  baselines.forEach((b, i) => {
    const base = `/projectBaselines/${i}`
    if (!projectIds.has(b.projectId)) unresolved(`${base}/projectId`, b.projectId, 'project')
    b.packageVersionIds.forEach((id, j) => {
      const pv = packageVersions.get(id)
      if (!pv) unresolved(`${base}/packageVersionIds/${j}`, id, 'packageVersion')
      else if (pv.status !== 'published') issues.push(error(`${base}/packageVersionIds/${j}`, 'domain.baselineReferencesDraftPackage', { id }))
    })
    const seenReq = new Set<string>()
    b.entries.forEach((e, j) => {
      const p = `${base}/entries/${j}`
      if (!requirements.has(e.requirementId)) unresolved(`${p}/requirementId`, e.requirementId, 'requirement')
      else checkVersion(`${p}/requirementVersionId`, e.requirementVersionId, e.requirementId)
      if (seenReq.has(e.requirementId)) issues.push(error(`${p}/requirementId`, 'domain.duplicateBaselineEntry', { id: e.requirementId }))
      seenReq.add(e.requirementId)
      e.sourcePackageVersionIds.forEach((id, k) => {
        if (!packageVersions.has(id)) unresolved(`${p}/sourcePackageVersionIds/${k}`, id, 'packageVersion')
      })
    })
    const itemIds = new Set<string>()
    b.items.forEach((it, j) => {
      const p = `${base}/items/${j}`
      if (itemIds.has(it.id)) issues.push(error(`${p}/id`, 'domain.duplicateId', { id: it.id }))
      itemIds.add(it.id)
      if (!requirements.has(it.requirementId)) return unresolved(`${p}/requirementId`, it.requirementId, 'requirement')
      for (const k of ['fromVersionId', 'toVersionId', 'chosenVersionId'] as const) {
        const id = it[k]
        if (id !== undefined) checkVersion(`${p}/${k}`, id, it.requirementId)
      }
    })
  })
}

/** True if following parentId from `c` leads back to `c`. */
function hasCycle(c: Category, all: Map<string, Category>): boolean {
  const visited = new Set<string>([c.id])
  let cur = c.parentId ? all.get(c.parentId) : undefined
  while (cur) {
    if (cur.id === c.id) return true
    if (visited.has(cur.id)) return false // cycle elsewhere, reported for its members
    visited.add(cur.id)
    cur = cur.parentId ? all.get(cur.parentId) : undefined
  }
  return false
}
