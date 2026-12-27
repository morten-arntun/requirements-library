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

export function latestLockedPackageVersion(data: LibraryData, packageId: string): PackageVersion | undefined {
  return packageVersionsOf(data, packageId)
    .filter((v) => v.status === 'locked')
    .pop()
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
export function addableRequirements(data: LibraryData, pv: PackageVersion | undefined, query = ''): AddableRequirement[] {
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
