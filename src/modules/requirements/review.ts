/**
 * Review queue: every requirement with an active draft, for one-by-one review of
 * imported or edited drafts. Pure and derived; nothing is stored.
 */
import type { LibraryData, Requirement, RequirementVersion } from '../../core/models'
import { activeDraft, lifecycleStatus, subjectAreas } from './derived'

export type ReviewKind = 'all' | 'new' | 'revision'
export interface ReviewFilter {
  areaId?: string
  kind?: ReviewKind
  /** Case-insensitive substring of the draft's source reference, title or text. */
  query?: string
}
export interface ReviewItem {
  requirement: Requirement
  draft: RequirementVersion
  isNew: boolean
}

export function reviewQueue(data: LibraryData, filter: ReviewFilter = {}): ReviewItem[] {
  const order = new Map(subjectAreas(data).map((a, i) => [a.id, i]))
  const q = filter.query?.trim().toLocaleLowerCase('nb')
  const items: ReviewItem[] = []
  for (const requirement of data.requirements) {
    if (lifecycleStatus(requirement) === 'withdrawn') continue
    const draft = activeDraft(data, requirement.id)
    if (!draft) continue
    const isNew = !requirement.code
    if (filter.areaId && requirement.primarySubjectAreaId !== filter.areaId) continue
    if (filter.kind === 'new' && !isNew) continue
    if (filter.kind === 'revision' && isNew) continue
    if (q && ![draft.sourceReference, draft.title, draft.text].some(s => s?.toLocaleLowerCase('nb').includes(q))) continue
    items.push({ requirement, draft, isNew })
  }
  // Subject area order, then creation time. Timestamps have second precision and storage order
  // is not insertion order, so ties fall back to code, title and ID for a stable order.
  return items.sort((a, b) =>
    (order.get(a.requirement.primarySubjectAreaId) ?? 1e9) - (order.get(b.requirement.primarySubjectAreaId) ?? 1e9) ||
    a.requirement.createdAt.localeCompare(b.requirement.createdAt) ||
    (a.requirement.code ?? '').localeCompare(b.requirement.code ?? '', 'nb') ||
    a.draft.title.localeCompare(b.draft.title, 'nb') ||
    a.requirement.id.localeCompare(b.requirement.id))
}

/** Count of all reviewable drafts, for the navigation badge. */
export const reviewCount = (data: LibraryData | undefined) => (data ? reviewQueue(data).length : 0)
