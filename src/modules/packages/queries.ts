/**
 * Read-only helpers over LibraryData for requirement packages.
 * Pure functions, no React. Derived values ("current published version",
 * "active draft") are computed, never stored (docs/data-model.md).
 */
import type {
  LibraryData,
  Package,
  PackageNode,
  PackageVersion,
  Requirement,
  RequirementVersion,
} from '../../core/models'

/** Index path into a package tree: [topLevelIndex, childIndex, ...]. */
export type NodePath = number[]

/** Versions of one package, sorted by versionNumber ascending. */
export function packageVersionsOf(data: LibraryData, packageId: string): PackageVersion[] {
  return data.packageVersions.filter((v) => v.packageId === packageId).sort((a, b) => a.versionNumber - b.versionNumber)
}

export function latestPackageVersion(data: LibraryData, packageId: string): PackageVersion | undefined {
  const all = packageVersionsOf(data, packageId)
  return all[all.length - 1]
}

export function draftPackageVersion(data: LibraryData, packageId: string): PackageVersion | undefined {
  return packageVersionsOf(data, packageId).find((v) => v.status === 'draft')
}

/** Latest published package version (highest versionNumber), the one a project takes into use. */
export function latestPublishedPackageVersion(data: LibraryData, packageId: string): PackageVersion | undefined {
  return packageVersionsOf(data, packageId)
    .filter((v) => v.status === 'published')
    .pop()
}

/** Published package versions of a package, newest first. */
export function publishedPackageVersions(data: LibraryData, packageId: string): PackageVersion[] {
  return packageVersionsOf(data, packageId)
    .filter((v) => v.status === 'published')
    .reverse()
}

/** A published project baseline that uses a package version. */
export interface PackageVersionUse {
  projectId: string
  projectCode: string
  baselineId: string
  baselineNumber: number
}

/**
 * Projects and published baselines that use a package version ("In use by P-2027-014 (baseline 2)").
 * Such a package version can never be deleted. Sorted by project code, then baseline number.
 */
export function packageVersionUsage(data: LibraryData, packageVersionId: string): PackageVersionUse[] {
  const projects = new Map((data.projects ?? []).map((p) => [p.id, p]))
  return (data.projectBaselines ?? [])
    .filter((b) => b.status === 'published' && b.packageVersionIds.includes(packageVersionId))
    .map((b) => ({
      projectId: b.projectId,
      projectCode: projects.get(b.projectId)?.code ?? b.projectId,
      baselineId: b.id,
      baselineNumber: b.versionNumber,
    }))
    .sort((a, b) => (a.projectCode < b.projectCode ? -1 : a.projectCode > b.projectCode ? 1 : a.baselineNumber - b.baselineNumber))
}

/** One requirement in a package version comparison. Version IDs are absent on the side where it is missing. */
export interface PackageVersionChange {
  requirementId: string
  fromVersionId?: string
  toVersionId?: string
}

export interface PackageVersionComparison {
  /** In `to` but not in `from`. */
  added: PackageVersionChange[]
  /** In `from` but not in `to`. */
  removed: PackageVersionChange[]
  /** In both, with a different requirement version. */
  updated: PackageVersionChange[]
}

/** Requirement ID -> referenced requirement version ID for one package version. */
export function referencesByRequirement(data: LibraryData, pv: PackageVersion): Map<string, string> {
  const versions = new Map(data.requirementVersions.map((v) => [v.id, v.requirementId]))
  const out = new Map<string, string>()
  for (const id of referencedVersionIds(pv)) {
    const reqId = versions.get(id)
    if (reqId && !out.has(reqId)) out.set(reqId, id)
  }
  return out
}

/**
 * Compare two package versions by requirement: added, removed, and updated (same
 * requirement, different version). Section structure and order are ignored.
 * Each list is in tree order of the version it comes from (`to` for added/updated).
 */
export function comparePackageVersions(data: LibraryData, from: PackageVersion, to: PackageVersion): PackageVersionComparison {
  const a = referencesByRequirement(data, from)
  const b = referencesByRequirement(data, to)
  const added: PackageVersionChange[] = []
  const updated: PackageVersionChange[] = []
  const removed: PackageVersionChange[] = []
  for (const [requirementId, toVersionId] of b) {
    const fromVersionId = a.get(requirementId)
    if (fromVersionId === undefined) added.push({ requirementId, toVersionId })
    else if (fromVersionId !== toVersionId) updated.push({ requirementId, fromVersionId, toVersionId })
  }
  for (const [requirementId, fromVersionId] of a) if (!b.has(requirementId)) removed.push({ requirementId, fromVersionId })
  return { added, removed, updated }
}

export function findPackage(data: LibraryData, packageId: string): Package | undefined {
  return data.packages.find((p) => p.id === packageId)
}

export function findPackageVersion(data: LibraryData, versionId: string): PackageVersion | undefined {
  return data.packageVersions.find((v) => v.id === versionId)
}

/** Packages sorted by code. */
export function sortedPackages(data: LibraryData): Package[] {
  return [...data.packages].sort((a, b) => (a.code < b.code ? -1 : a.code > b.code ? 1 : 0))
}

/** Current published version = published version with the highest versionNumber. */
export function currentPublishedVersion(data: LibraryData, requirementId: string): RequirementVersion | undefined {
  let best: RequirementVersion | undefined
  for (const v of data.requirementVersions)
    if (v.requirementId === requirementId && v.status === 'published' && (!best || v.versionNumber > best.versionNumber)) best = v
  return best
}

/** Lifecycle status = status of the last lifecycle event, or active. */
export function isWithdrawn(req: Requirement | undefined): boolean {
  const events = req?.lifecycle ?? []
  return events.length > 0 && events[events.length - 1].status === 'withdrawn'
}

/** Visit every node with its path and section depth (top-level nodes have depth 1). */
export function walkNodes(
  items: PackageNode[],
  visit: (node: PackageNode, path: NodePath, depth: number) => void,
  base: NodePath = [],
  depth = 1,
) {
  items.forEach((n, i) => {
    const path = [...base, i]
    visit(n, path, depth)
    if (n.kind === 'section') walkNodes(n.children, visit, path, depth + 1)
  })
}

export function getNode(items: PackageNode[], path: NodePath): PackageNode | undefined {
  let list = items
  let node: PackageNode | undefined
  for (const i of path) {
    node = list[i]
    if (!node) return undefined
    list = node.kind === 'section' ? node.children : []
  }
  return node
}

/** Requirement version IDs referenced by a package version, in tree order. */
export function referencedVersionIds(pv: PackageVersion): string[] {
  const ids: string[] = []
  walkNodes(pv.items, (n) => {
    if (n.kind === 'requirement') ids.push(n.requirementVersionId)
  })
  return ids
}

/** A requirement reference node resolved for display. */
export interface ResolvedReference {
  requirementVersionId: string
  version?: RequirementVersion
  requirement?: Requirement
  /** Requirement code, undefined if the reference is broken. */
  code?: string
  title?: string
  versionNumber?: number
  obligation?: RequirementVersion['obligation']
  verificationMethod?: RequirementVersion['verificationMethod']
  withdrawn: boolean
  /** The current published version, if newer than the referenced one. */
  newerVersion?: RequirementVersion
}

export function resolveReference(data: LibraryData, requirementVersionId: string): ResolvedReference {
  const version = data.requirementVersions.find((v) => v.id === requirementVersionId)
  const requirement = version ? data.requirements.find((r) => r.id === version.requirementId) : undefined
  const current = version ? currentPublishedVersion(data, version.requirementId) : undefined
  return {
    requirementVersionId,
    version,
    requirement,
    code: requirement?.code,
    title: version?.title,
    versionNumber: version?.versionNumber,
    obligation: version?.obligation,
    verificationMethod: version?.verificationMethod,
    withdrawn: isWithdrawn(requirement),
    newerVersion: current && version && current.versionNumber > version.versionNumber ? current : undefined,
  }
}

export interface OutdatedReference {
  path: NodePath
  from: RequirementVersion
  to: RequirementVersion
}

/** References where a newer published version of the same requirement exists. */
export function findOutdatedReferences(data: LibraryData, pv: PackageVersion): OutdatedReference[] {
  const out: OutdatedReference[] = []
  walkNodes(pv.items, (n, path) => {
    if (n.kind !== 'requirement') return
    const r = resolveReference(data, n.requirementVersionId)
    if (r.version && r.newerVersion) out.push({ path, from: r.version, to: r.newerVersion })
  })
  return out
}

/** A requirement that may be added to a package version. */
export interface AddableRequirement {
  requirement: Requirement
  version: RequirementVersion
}

/**
 * Requirements that can be added to a package version: published, not withdrawn,
 * and not already referenced (in any version). Optional case-insensitive search on
 * code, title and text. Sorted by code.
 */
export interface AddableFilter {
  /** Primary subject area. */
  areaId?: string
  /** Category (or subject area) the requirement is classified with, primary or additional. */
  categoryId?: string
}

export function addableRequirements(data: LibraryData, pv: PackageVersion | undefined, query = '', filter: AddableFilter = {}): AddableRequirement[] {
  const used = new Set<string>()
  if (pv)
    for (const id of referencedVersionIds(pv)) {
      const v = data.requirementVersions.find((x) => x.id === id)
      if (v) used.add(v.requirementId)
    }
  const q = query.trim().toLocaleLowerCase()
  const out: AddableRequirement[] = []
  for (const requirement of data.requirements) {
    if (used.has(requirement.id) || isWithdrawn(requirement)) continue
    if (filter.areaId && requirement.primarySubjectAreaId !== filter.areaId) continue
    if (filter.categoryId && requirement.primarySubjectAreaId !== filter.categoryId && !requirement.categoryIds?.includes(filter.categoryId)) continue
    const version = currentPublishedVersion(data, requirement.id)
    if (!version) continue
    if (q && ![requirement.code ?? '', version.title, version.text].some((s) => s.toLocaleLowerCase().includes(q))) continue
    out.push({ requirement, version })
  }
  return out.sort((a, b) => ((a.requirement.code ?? '') < (b.requirement.code ?? '') ? -1 : 1))
}

/** Number of section levels at and below a node (0 for a requirement reference). */
export function sectionHeight(node: PackageNode): number {
  if (node.kind !== 'section') return 0
  return 1 + Math.max(0, ...node.children.map(sectionHeight))
}

/** Section depth of the section at `path` (1 = top level). Empty path = root (0). */
export function sectionDepth(path: NodePath): number {
  return path.length
}

export interface SectionTarget {
  /** Path of the section, [] for the top level. */
  path: NodePath
  title?: string
  depth: number
}

/** All places a node can be placed into: the top level and every section. */
export function sectionTargets(pv: PackageVersion): SectionTarget[] {
  const out: SectionTarget[] = [{ path: [], depth: 0 }]
  walkNodes(pv.items, (n, path, depth) => {
    if (n.kind === 'section') out.push({ path, title: n.title, depth })
  })
  return out
}

export const samePath = (a: NodePath, b: NodePath) => a.length === b.length && a.every((x, i) => x === b[i])
export const isPrefix = (prefix: NodePath, path: NodePath) =>
  prefix.length <= path.length && prefix.every((x, i) => x === path[i])
