/** Derived values (never stored, see docs/data-model.md "Design Principles" 6). */
import type { Category, LibraryData, Requirement, RequirementVersion } from '../../core/models'
import { parseCode } from '../../core/validation/validateReferences'

/** All versions of a requirement, oldest first. */
export function versionsOf(data: LibraryData, requirementId: string): RequirementVersion[] {
  return data.requirementVersions.filter((v) => v.requirementId === requirementId).sort((a, b) => a.versionNumber - b.versionNumber)
}

/** Published versions, oldest first. */
export function publishedVersions(data: LibraryData, requirementId: string): RequirementVersion[] {
  return versionsOf(data, requirementId).filter((v) => v.status === 'published')
}

/** The published version with the highest versionNumber. */
export function currentPublishedVersion(data: LibraryData, requirementId: string): RequirementVersion | undefined {
  const published = publishedVersions(data, requirementId)
  return published[published.length - 1]
}

/** The (at most one) draft version. */
export function activeDraft(data: LibraryData, requirementId: string): RequirementVersion | undefined {
  return data.requirementVersions.find((v) => v.requirementId === requirementId && v.status === 'draft')
}

/** Status of the last lifecycle event, or active. */
export function lifecycleStatus(requirement: Requirement): 'active' | 'withdrawn' {
  const events = requirement.lifecycle ?? []
  return events.length ? events[events.length - 1].status : 'active'
}

/** Status for lists and filters: withdrawn wins, then published, otherwise a never-published draft. */
export type ListStatus = 'draft' | 'published' | 'withdrawn'

export function listStatus(data: LibraryData, requirement: Requirement): ListStatus {
  if (lifecycleStatus(requirement) === 'withdrawn') return 'withdrawn'
  return currentPublishedVersion(data, requirement.id) ? 'published' : 'draft'
}

/** The version to show in lists: current published, otherwise the draft. */
export function displayVersion(data: LibraryData, requirementId: string): RequirementVersion | undefined {
  return currentPublishedVersion(data, requirementId) ?? activeDraft(data, requirementId)
}

export function subjectAreas(data: LibraryData): Category[] {
  return data.categories.filter((c) => c.parentId === undefined).sort(byName)
}

export function childCategories(data: LibraryData, parentId: string): Category[] {
  return data.categories.filter((c) => c.parentId === parentId).sort(byName)
}

export function byName(a: { name: string }, b: { name: string }): number {
  return a.name.localeCompare(b.name)
}

/** Code format: <libraryPrefix>-<subjectPrefix>-<number, at least 4 digits>. */
export function formatCode(libraryPrefix: string, subjectPrefix: string, n: number): string {
  return `${libraryPrefix}-${subjectPrefix}-${String(n).padStart(4, '0')}`
}

/**
 * Lowest sequence number that cannot collide with an existing code for this
 * library prefix + subject prefix (1 if none). Used when a subject area is
 * created or gets a new prefix, so codes are never reused.
 */
export function sequenceFloor(data: LibraryData, libraryPrefix: string, subjectPrefix: string): number {
  let max = 0
  for (const r of data.requirements) {
    const p = r.code ? parseCode(r.code) : undefined
    if (p && p.libraryPrefix === libraryPrefix && p.subjectPrefix === subjectPrefix) max = Math.max(max, p.number)
  }
  return max + 1
}
