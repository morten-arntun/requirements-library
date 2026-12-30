/**
 * Read-only helpers over LibraryData for projects (docs/projects.md).
 * Pure functions, no React. Nothing derived is stored.
 */
import type {
  LibraryData,
  PackageVersion,
  Project,
  ProjectBaseline,
  ProjectDeviation,
  ProjectEntry,
  Requirement,
  RequirementVersion,
  ReviewItem,
} from '../../core/models'
import { isWithdrawn, referencedVersionIds, walkNodes } from '../packages/queries'

export type ChangeType = 'updated' | 'added' | 'removed' | 'withdrawn'
export const CHANGE_TYPES: readonly ChangeType[] = ['updated', 'added', 'removed', 'withdrawn']

export function findProject(data: LibraryData, projectId: string): Project | undefined {
  return (data.projects ?? []).find((p) => p.id === projectId)
}

export function findBaseline(data: LibraryData, baselineId: string): ProjectBaseline | undefined {
  return (data.projectBaselines ?? []).find((b) => b.id === baselineId)
}

/** Baselines of a project, sorted by versionNumber ascending. */
export function baselinesOf(data: LibraryData, projectId: string): ProjectBaseline[] {
  return (data.projectBaselines ?? []).filter((b) => b.projectId === projectId).sort((a, b) => a.versionNumber - b.versionNumber)
}

export function latestBaseline(data: LibraryData, projectId: string): ProjectBaseline | undefined {
  const all = baselinesOf(data, projectId)
  return all[all.length - 1]
}

/** The current baseline: the published one with the highest number. */
export function latestPublishedBaseline(data: LibraryData, projectId: string): ProjectBaseline | undefined {
  return baselinesOf(data, projectId)
    .filter((b) => b.status === 'published')
    .pop()
}

export function draftBaseline(data: LibraryData, projectId: string): ProjectBaseline | undefined {
  return baselinesOf(data, projectId).find((b) => b.status === 'draft')
}

/** The published baseline a draft was started from (number n-1), if any. */
export function previousPublishedBaseline(data: LibraryData, baseline: ProjectBaseline): ProjectBaseline | undefined {
  return baselinesOf(data, baseline.projectId)
    .filter((b) => b.status === 'published' && b.versionNumber < baseline.versionNumber)
    .pop()
}

/** Projects sorted by code. */
export function sortedProjects(data: LibraryData): Project[] {
  return [...(data.projects ?? [])].sort((a, b) => (a.code < b.code ? -1 : a.code > b.code ? 1 : 0))
}

/** Requirement ID -> referenced requirement versions and the package versions that reference them. */
export interface PackageRefs {
  /** All referenced versions of the requirement, newest first. */
  versions: RequirementVersion[]
  packageVersionIds: string[]
}

/**
 * Requirements referenced by a set of package versions (in package order, then tree
 * order). A requirement referenced by several package versions is listed once with
 * all of them; if they reference different versions, all versions are kept, newest first.
 */
export function refsOfPackageVersions(data: Pick<LibraryData, 'requirementVersions' | 'packageVersions'>, packageVersionIds: readonly string[]): Map<string, PackageRefs> {
  const versions = new Map(data.requirementVersions.map((v) => [v.id, v]))
  const pvs = new Map(data.packageVersions.map((v) => [v.id, v]))
  const out = new Map<string, PackageRefs>()
  for (const pvId of packageVersionIds) {
    const pv = pvs.get(pvId)
    if (!pv) continue
    for (const rvId of referencedVersionIds(pv)) {
      const v = versions.get(rvId)
      if (!v) continue
      let r = out.get(v.requirementId)
      if (!r) {
        r = { versions: [], packageVersionIds: [] }
        out.set(v.requirementId, r)
      }
      if (!r.versions.some((x) => x.id === v.id)) {
        r.versions.push(v)
        r.versions.sort((a, b) => b.versionNumber - a.versionNumber)
      }
      if (!r.packageVersionIds.includes(pv.id)) r.packageVersionIds.push(pv.id)
    }
  }
  return out
}

/** Newest published version of a requirement in the library. */
export function newestPublished(data: LibraryData, requirementId: string): RequirementVersion | undefined {
  let best: RequirementVersion | undefined
  for (const v of data.requirementVersions)
    if (v.requirementId === requirementId && v.status === 'published' && (!best || v.versionNumber > best.versionNumber)) best = v
  return best
}

/** Time of the latest withdrawal event, if the requirement is withdrawn now. */
function withdrawnAt(req: Requirement | undefined): string | undefined {
  if (!isWithdrawn(req)) return undefined
  return req!.lifecycle![req!.lifecycle!.length - 1].at
}

/** One detected library change for a project (docs/projects.md "Check for updates"). */
export interface DetectedChange {
  type: ChangeType
  requirementId: string
  /** The version in the baseline (updated, removed, withdrawn). */
  fromVersionId?: string
  /** The new version (updated, added). */
  toVersionId?: string
  /** Package versions the change comes from: new ones for added/updated, the baseline's for removed/withdrawn. */
  sourcePackageVersionIds: string[]
}

/** Latest published version of each package used by a baseline, in baseline order. */
export function latestPackageVersionsFor(data: LibraryData, baseline: ProjectBaseline): PackageVersion[] {
  const pvs = new Map(data.packageVersions.map((v) => [v.id, v]))
  const out: PackageVersion[] = []
  for (const id of baseline.packageVersionIds) {
    const pv = pvs.get(id)
    if (!pv) continue
    const latest = data.packageVersions
      .filter((v) => v.packageId === pv.packageId && v.status === 'published')
      .sort((a, b) => b.versionNumber - a.versionNumber)[0]
    const chosen = latest && latest.versionNumber > pv.versionNumber ? latest : pv
    if (!out.some((x) => x.id === chosen.id)) out.push(chosen)
  }
  return out
}

/**
 * Library changes since a published baseline, compared with the latest published
 * versions of the same packages:
 * - updated: a newer published version of an entry's requirement exists (directly or
 *   via a newer package version); the newest published version is offered;
 * - added: a newer package version contains a requirement that is not in the baseline;
 * - removed: a newer package version no longer contains a requirement of the baseline
 *   (and no other project package does);
 * - withdrawn: an entry's requirement is withdrawn in the library.
 * Changes already decided in an earlier baseline (same or newer target version, or
 * a withdrawn item decided after the withdrawal) are not reported again.
 * Sorted by type, then requirement code.
 */
export function detectChangesFor(data: LibraryData, baseline: ProjectBaseline): DetectedChange[] {
  const reqs = new Map(data.requirements.map((r) => [r.id, r]))
  const versions = new Map(data.requirementVersions.map((v) => [v.id, v]))
  const oldRefs = refsOfPackageVersions(data, baseline.packageVersionIds)
  const latest = latestPackageVersionsFor(data, baseline)
  const newRefs = refsOfPackageVersions(
    data,
    latest.map((p) => p.id),
  )
  const entries = new Map(baseline.entries.map((e) => [e.requirementId, e]))

  // Earlier decisions of this project, to avoid reporting a change twice.
  const decided = baselinesOf(data, baseline.projectId)
    .filter((b) => b.status === 'published' && b.versionNumber <= baseline.versionNumber)
    .flatMap((b) => b.items.filter((i) => i.decision))
  const decidedUpTo = new Map<string, number>()
  const withdrawnDecidedAt = new Map<string, string>()
  for (const it of decided) {
    if (it.type === 'updated' && it.toVersionId) {
      const n = versions.get(it.toVersionId)?.versionNumber ?? 0
      decidedUpTo.set(it.requirementId, Math.max(n, decidedUpTo.get(it.requirementId) ?? 0))
    }
    if (it.type === 'withdrawn' && it.decidedAt) {
      const prev = withdrawnDecidedAt.get(it.requirementId)
      if (!prev || it.decidedAt > prev) withdrawnDecidedAt.set(it.requirementId, it.decidedAt)
    }
  }

  const out: DetectedChange[] = []
  for (const e of baseline.entries) {
    const req = reqs.get(e.requirementId)
    const from = versions.get(e.requirementVersionId)
    const wAt = withdrawnAt(req)
    if (wAt) {
      const d = withdrawnDecidedAt.get(e.requirementId)
      if (!d || d < wAt)
        out.push({ type: 'withdrawn', requirementId: e.requirementId, fromVersionId: e.requirementVersionId, sourcePackageVersionIds: [...e.sourcePackageVersionIds] })
      continue
    }
    if (oldRefs.has(e.requirementId) && !newRefs.has(e.requirementId)) {
      const sources = oldRefs.get(e.requirementId)!.packageVersionIds
      out.push({ type: 'removed', requirementId: e.requirementId, fromVersionId: e.requirementVersionId, sourcePackageVersionIds: [...sources] })
      continue
    }
    const newest = newestPublished(data, e.requirementId)
    if (from && newest && newest.versionNumber > from.versionNumber && newest.versionNumber > (decidedUpTo.get(e.requirementId) ?? 0)) {
      const viaPackage = newRefs.get(e.requirementId)
      const sources = viaPackage?.packageVersionIds.filter((id) => !baseline.packageVersionIds.includes(id)) ?? []
      out.push({
        type: 'updated',
        requirementId: e.requirementId,
        fromVersionId: from.id,
        toVersionId: newest.id,
        sourcePackageVersionIds: sources.length ? sources : (viaPackage?.packageVersionIds ?? [...e.sourcePackageVersionIds]),
      })
    }
  }
  for (const [requirementId, r] of newRefs) {
    if (entries.has(requirementId) || oldRefs.has(requirementId)) continue
    if (isWithdrawn(reqs.get(requirementId))) continue
    out.push({ type: 'added', requirementId, toVersionId: r.versions[0].id, sourcePackageVersionIds: [...r.packageVersionIds] })
  }

  const code = (id: string) => reqs.get(id)?.code ?? ''
  return out.sort((a, b) => CHANGE_TYPES.indexOf(a.type) - CHANGE_TYPES.indexOf(b.type) || (code(a.requirementId) < code(b.requirementId) ? -1 : code(a.requirementId) > code(b.requirementId) ? 1 : 0))
}

/** Library changes for a project since its current (latest published) baseline. */
export function detectChanges(data: LibraryData, projectId: string): DetectedChange[] {
  const b = latestPublishedBaseline(data, projectId)
  return b ? detectChangesFor(data, b) : []
}

/** Number of changes per type. */
export function countChanges(changes: readonly { type: string }[]): Record<ChangeType, number> {
  const out: Record<ChangeType, number> = { updated: 0, added: 0, removed: 0, withdrawn: 0 }
  for (const c of changes) if (c.type in out) out[c.type as ChangeType]++
  return out
}

/** Review progress of a baseline: decided and total items. */
export function reviewProgress(b: ProjectBaseline): { decided: number; total: number } {
  return { decided: b.items.filter((i) => i.decision).length, total: b.items.length }
}

/** One row of the project overview list. */
export interface ProjectSummary {
  project: Project
  current?: ProjectBaseline
  draft?: ProjectBaseline
  /** Library changes not yet in a review (0 without a published baseline). */
  openChanges: number
}

export function projectSummaries(data: LibraryData): ProjectSummary[] {
  return sortedProjects(data).map((project) => {
    const current = latestPublishedBaseline(data, project.id)
    return {
      project,
      current,
      draft: draftBaseline(data, project.id),
      openChanges: current ? detectChangesFor(data, current).length : 0,
    }
  })
}

/** A package version shown with its package code. */
export interface SourcePackage {
  packageVersionId: string
  packageId?: string
  code: string
  name: string
  versionNumber?: number
}

export function sourcePackage(data: Pick<LibraryData, 'packages' | 'packageVersions'>, packageVersionId: string): SourcePackage {
  const pv = data.packageVersions.find((v) => v.id === packageVersionId)
  const pkg = pv && data.packages.find((p) => p.id === pv.packageId)
  return { packageVersionId, packageId: pkg?.id, code: pkg?.code ?? '?', name: pkg?.name ?? '', versionNumber: pv?.versionNumber }
}

/** A baseline entry resolved for display. */
export interface ResolvedEntry {
  entry: ProjectEntry
  requirement?: Requirement
  version?: RequirementVersion
  code: string
  title: string
  versionNumber?: number
  obligation?: RequirementVersion['obligation']
  verificationMethod?: RequirementVersion['verificationMethod']
  withdrawn: boolean
  sources: SourcePackage[]
  deviation?: ProjectDeviation
  /** Number of a newer published version in the library, if the baseline pins an older one. */
  newerVersion?: number
}

type ReadData = Pick<LibraryData, 'requirements' | 'requirementVersions' | 'packages' | 'packageVersions'>

/** Entries of a baseline with code, title, version, obligation, withdrawn flag and source packages. Sorted by code. */
export function resolveEntries(data: ReadData, baseline: ProjectBaseline): ResolvedEntry[] {
  const reqs = new Map(data.requirements.map((r) => [r.id, r]))
  const versions = new Map(data.requirementVersions.map((v) => [v.id, v]))
  const latest = new Map<string, number>()
  for (const v of data.requirementVersions) if (v.status === 'published' && v.versionNumber > (latest.get(v.requirementId) ?? 0)) latest.set(v.requirementId, v.versionNumber)
  return baseline.entries
    .map((entry) => {
      const requirement = reqs.get(entry.requirementId)
      const newest = latest.get(entry.requirementId)
      const version = versions.get(entry.requirementVersionId)
      return {
        entry,
        requirement,
        version,
        code: requirement?.code ?? '',
        title: version?.title ?? '',
        versionNumber: version?.versionNumber,
        obligation: version?.obligation,
        verificationMethod: version?.verificationMethod,
        withdrawn: isWithdrawn(requirement),
        sources: entry.sourcePackageVersionIds.map((id) => sourcePackage(data, id)),
        deviation: entry.deviation,
        newerVersion: version && newest && newest > version.versionNumber ? newest : undefined,
      }
    })
    .sort((a, b) => (a.code < b.code ? -1 : a.code > b.code ? 1 : 0))
}

/** Case-insensitive filter on code, title and deviation text. */
export function filterEntries(rows: ResolvedEntry[], query: string): ResolvedEntry[] {
  const q = query.trim().toLocaleLowerCase()
  if (!q) return rows
  return rows.filter((r) => [r.code, r.title, r.deviation?.text ?? ''].some((s) => s.toLocaleLowerCase().includes(q)))
}

/** The review item of a baseline for a requirement, if any. */
export function itemFor(b: ProjectBaseline, requirementId: string): ReviewItem | undefined {
  return b.items.find((i) => i.requirementId === requirementId)
}

/** What «Ta i bruk» will use: the latest published version of each package, or a reason why not. */
export interface TakeIntoUsePlan {
  packageVersions: PackageVersion[]
  /** Packages without a published version. */
  unpublished: string[]
  requirementCount: number
  withdrawnCount: number
}

export function planTakeIntoUse(data: LibraryData, packageIds: readonly string[]): TakeIntoUsePlan {
  const packageVersions: PackageVersion[] = []
  const unpublished: string[] = []
  for (const id of packageIds) {
    const pv = data.packageVersions
      .filter((v) => v.packageId === id && v.status === 'published')
      .sort((a, b) => b.versionNumber - a.versionNumber)[0]
    if (pv) packageVersions.push(pv)
    else unpublished.push(id)
  }
  const refs = refsOfPackageVersions(
    data,
    packageVersions.map((p) => p.id),
  )
  const reqs = new Map(data.requirements.map((r) => [r.id, r]))
  let withdrawnCount = 0
  for (const id of refs.keys()) if (isWithdrawn(reqs.get(id))) withdrawnCount++
  return { packageVersions, unpublished, requirementCount: refs.size, withdrawnCount }
}

/** One package of a baseline, for «Oversikt» and «Kravmatrise». */
export interface PackageSummary {
  source: SourcePackage
  /** Requirements in the baseline that come from this package, in package order. */
  requirementIds: string[]
  /** `requirementIds` plus requirements referenced by the package but not (yet) in the baseline, e.g. added ones. */
  memberIds: string[]
  /** Open changes for these requirements: undecided items of a draft, or detected changes of a published baseline. */
  changes: number
  deviations: number
  /** Latest published version number of the package when newer than the one in the baseline. */
  newerVersion?: number
}

/**
 * Per-package summary of a baseline. `changes` are the open changes to count: the
 * draft's undecided items, or `detectChangesFor` of a published baseline. A change
 * counts for a package when it concerns one of its requirements or comes from a
 * version of that package.
 */
export function packageSummaries(
  data: LibraryData,
  baseline: ProjectBaseline,
  changes: readonly { requirementId: string; sourcePackageVersionIds?: readonly string[] }[],
): PackageSummary[] {
  const pkgOf = new Map(data.packageVersions.map((v) => [v.id, v.packageId]))
  const latest = new Map(latestPackageVersionsFor(data, baseline).map((v) => [v.packageId, v.versionNumber]))
  return baseline.packageVersionIds.map((pvId) => {
    const source = sourcePackage(data, pvId)
    const pv = data.packageVersions.find((v) => v.id === pvId)
    const order = new Map<string, number>()
    if (pv)
      walkNodes(pv.items, (n) => {
        if (n.kind !== 'requirement') return
        const rid = data.requirementVersions.find((v) => v.id === n.requirementVersionId)?.requirementId
        if (rid && !order.has(rid)) order.set(rid, order.size)
      })
    const entries = baseline.entries.filter((e) => e.sourcePackageVersionIds.includes(pvId))
    const ids = entries.map((e) => e.requirementId).sort((a, b) => (order.get(a) ?? 1e9) - (order.get(b) ?? 1e9))
    // Also the package's own references: an added requirement is in the package but not yet in the entries.
    const idSet = new Set([...ids, ...order.keys()])
    const changeCount = changes.filter(
      (c) => idSet.has(c.requirementId) || (c.sourcePackageVersionIds ?? []).some((id) => pkgOf.get(id) === source.packageId),
    ).length
    const newest = source.packageId ? latest.get(source.packageId) : undefined
    return {
      source,
      requirementIds: ids,
      memberIds: [...idSet],
      changes: changeCount,
      deviations: entries.filter((e) => e.deviation).length,
      ...(newest !== undefined && source.versionNumber !== undefined && newest > source.versionNumber ? { newerVersion: newest } : {}),
    }
  })
}
