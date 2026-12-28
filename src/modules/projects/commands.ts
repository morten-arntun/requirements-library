/**
 * Project commands (docs/projects.md). Each command is pure: it reads LibraryData
 * and returns a ChangeSet to pass to useLibrary().apply(), or issues explaining why
 * the change is not allowed. Issue codes are i18n keys (project.error.*).
 *
 * Draft entries are never edited directly. They are always recomputed from the
 * previous published baseline plus all decided review items (computeDraftEntries),
 * so re-deciding an item gives the same result as deciding it once.
 */
import type { Author, LibraryData, Project, ProjectBaseline, ProjectEntry, ReviewItem } from '../../core/models'
import { error } from '../../core/validation/issues'
import type { ValidationIssue } from '../../core/validation/schemaValidator'
import { newId, nowUtc } from '../../core/time'
import type { ChangeSet } from '../../storage/repository'
import { latestPublishedPackageVersion } from '../packages/queries'
import {
  baselinesOf,
  detectChangesFor,
  draftBaseline,
  findBaseline,
  findProject,
  latestPackageVersionsFor,
  latestPublishedBaseline,
  previousPublishedBaseline,
  refsOfPackageVersions,
} from './queries'

export type ProjectResult<T = object> = ({ ok: true; changes: ChangeSet } & T) | { ok: false; issues: ValidationIssue[] }

const fail = (code: string, params: Record<string, unknown> = {}, path = ''): { ok: false; issues: ValidationIssue[] } => ({
  ok: false,
  issues: [error(path, code, params)],
})

export const PROJECT_CODE_PATTERN = /^[A-Z0-9][A-Z0-9_-]{0,31}$/

const cleanLine = (s: string) => s.replace(/\s+/g, ' ').trim()
const cleanText = (s: string | undefined) => {
  const t = s?.replace(/\r\n?/g, '\n').trim()
  return t ? t : undefined
}

export interface NewProjectInput {
  code: string
  name: string
  description?: string
}

/** Create a project (identity only, no baseline yet). */
export function createProject(data: LibraryData, input: NewProjectInput, now: string = nowUtc()): ProjectResult<{ projectId: string }> {
  const code = input.code.trim()
  const name = cleanLine(input.name)
  if (!PROJECT_CODE_PATTERN.test(code)) return fail('project.error.invalidCode', {}, '/code')
  if ((data.projects ?? []).some((p) => p.code === code)) return fail('project.error.codeTaken', { code }, '/code')
  if (!name) return fail('project.error.nameRequired', {}, '/name')
  const description = cleanText(input.description)
  const project: Project = { id: newId(), code, name, ...(description ? { description } : {}), createdAt: now, lastChange: now }
  return { ok: true, changes: { upsert: { projects: [project] } }, projectId: project.id }
}

const touch = (p: Project, now: string): Project => ({ ...p, lastChange: now })

/**
 * «Ta i bruk»: baseline 1, published at once, with the latest published version of
 * each chosen package and one entry per distinct requirement in them. A requirement
 * referenced in several package versions with different versions is pinned to the
 * newest and lists all of them as sources. No review items.
 */
export function takeIntoUse(
  data: LibraryData,
  projectId: string,
  packageIds: readonly string[],
  revisionComment: string,
  author: Author,
  now: string = nowUtc(),
): ProjectResult<{ baselineId: string }> {
  const project = findProject(data, projectId)
  if (!project) return fail('project.error.notFound')
  if (baselinesOf(data, projectId).length) return fail('project.error.alreadyInUse')
  const ids = [...new Set(packageIds)]
  if (!ids.length) return fail('project.error.noPackages', {}, '/packages')
  const comment = cleanText(revisionComment)
  if (!comment) return fail('project.error.commentRequired', {}, '/revisionComment')
  const pvIds: string[] = []
  for (const id of ids) {
    const pv = latestPublishedPackageVersion(data, id)
    if (!pv) return fail('project.error.packageNotPublished', { code: data.packages.find((p) => p.id === id)?.code ?? id }, '/packages')
    pvIds.push(pv.id)
  }
  const refs = refsOfPackageVersions(data, pvIds)
  if (!refs.size) return fail('project.error.emptyPackages', {}, '/packages')
  const entries: ProjectEntry[] = [...refs].map(([requirementId, r]) => ({
    requirementId,
    requirementVersionId: r.versions[0].id,
    sourcePackageVersionIds: r.packageVersionIds,
  }))
  const baseline: ProjectBaseline = {
    id: newId(),
    projectId,
    versionNumber: 1,
    status: 'published',
    packageVersionIds: pvIds,
    entries,
    items: [],
    author,
    revisionComment: comment,
    createdAt: now,
    publishedAt: now,
    lastChange: now,
  }
  return { ok: true, changes: { upsert: { projectBaselines: [baseline], projects: [touch(project, now)] } }, baselineId: baseline.id }
}

/** Default version kept on a deviation: old for updated, new for added, current for removed/withdrawn. */
export function defaultDeviationVersion(item: ReviewItem, current?: ProjectEntry): string | undefined {
  if (item.type === 'updated') return item.fromVersionId
  if (item.type === 'added') return item.toVersionId
  return current?.requirementVersionId ?? item.fromVersionId
}

/**
 * Entries of a draft: the previous published baseline's entries with all decided
 * items applied (docs/projects.md "Process changes"). Undecided items change nothing.
 * Change items are applied before deviation-only items. Entries keep earlier
 * deviations unless an item replaces (deviation) or lifts them (deviationOnly + accept).
 * Sources are the draft's package versions that contain the requirement, otherwise
 * (e.g. a rejected removal) the previous sources.
 */
export function computeDraftEntries(
  data: LibraryData,
  previous: readonly ProjectEntry[],
  items: readonly ReviewItem[],
  packageVersionIds: readonly string[],
): ProjectEntry[] {
  const entries = new Map<string, ProjectEntry>(previous.map((e) => [e.requirementId, structuredClone(e)]))
  const ordered = [...items.filter((i) => i.type !== 'deviationOnly'), ...items.filter((i) => i.type === 'deviationOnly')]
  for (const it of ordered) {
    if (!it.decision) continue
    const current = entries.get(it.requirementId)
    const deviation =
      it.decision === 'deviation' && it.deviationText && it.comment && it.author && it.decidedAt
        ? { text: it.deviationText, comment: it.comment, author: it.author, at: it.decidedAt }
        : undefined
    const keep = (versionId: string | undefined, lift = false) => {
      const dev = lift ? undefined : (deviation ?? current?.deviation)
      if (!versionId) return
      const e: ProjectEntry = { requirementId: it.requirementId, requirementVersionId: versionId, sourcePackageVersionIds: current?.sourcePackageVersionIds ?? [] }
      if (dev) e.deviation = dev
      entries.set(it.requirementId, e)
    }
    switch (it.type) {
      case 'updated':
        if (it.decision === 'accept') keep(it.toVersionId)
        else if (it.decision === 'reject') keep(current?.requirementVersionId ?? it.fromVersionId)
        else keep(it.chosenVersionId ?? defaultDeviationVersion(it, current))
        break
      case 'added':
        if (it.decision === 'accept') keep(it.toVersionId)
        else if (it.decision === 'reject') entries.delete(it.requirementId)
        else keep(it.chosenVersionId ?? defaultDeviationVersion(it, current))
        break
      case 'removed':
      case 'withdrawn':
        if (it.decision === 'accept') entries.delete(it.requirementId)
        else if (it.decision === 'reject') keep(current?.requirementVersionId ?? it.fromVersionId)
        else keep(it.chosenVersionId ?? defaultDeviationVersion(it, current))
        break
      case 'deviationOnly':
        if (!current) break
        if (it.decision === 'deviation') keep(current.requirementVersionId)
        else if (it.decision === 'accept') keep(current.requirementVersionId, true)
        break
    }
  }
  const refs = refsOfPackageVersions(data, packageVersionIds)
  for (const e of entries.values()) {
    const sources = refs.get(e.requirementId)?.packageVersionIds
    if (sources?.length) e.sourcePackageVersionIds = [...sources]
  }
  return [...entries.values()]
}

function editableDraft(data: LibraryData, baselineId: string): ProjectBaseline | { ok: false; issues: ValidationIssue[] } {
  const b = findBaseline(data, baselineId)
  if (!b) return fail('project.error.baselineNotFound')
  if (b.status !== 'draft') return fail('project.error.notDraft')
  return b
}

/** Store a new state of a draft: items as given, entries recomputed. */
function saveDraft(data: LibraryData, draft: ProjectBaseline, patch: Partial<Pick<ProjectBaseline, 'items' | 'packageVersionIds'>>, now: string): ChangeSet {
  const next: ProjectBaseline = { ...draft, ...patch, lastChange: now }
  const prev = previousPublishedBaseline(data, draft)
  next.entries = computeDraftEntries(data, prev?.entries ?? [], next.items, next.packageVersionIds)
  const project = findProject(data, draft.projectId)
  return { upsert: { projectBaselines: [next], ...(project ? { projects: [touch(project, now)] } : {}) } }
}

export interface StartReviewOptions {
  /** Start a review without library changes, e.g. to register deviations or add a package. */
  allowEmpty?: boolean
}

/**
 * «Start endringsgjennomgang»: draft baseline n+1 that refers to the latest
 * published versions of the project's packages, with the current entries and one
 * open review item per detected change.
 */
export function startReview(
  data: LibraryData,
  projectId: string,
  author: Author,
  now: string = nowUtc(),
  opts: StartReviewOptions = {},
): ProjectResult<{ baselineId: string }> {
  const project = findProject(data, projectId)
  if (!project) return fail('project.error.notFound')
  if (draftBaseline(data, projectId)) return fail('project.error.draftExists')
  const current = latestPublishedBaseline(data, projectId)
  if (!current) return fail('project.error.notInUse')
  const changes = detectChangesFor(data, current)
  if (!changes.length && !opts.allowEmpty) return fail('project.error.noChanges')
  const items: ReviewItem[] = changes.map((c) => ({
    id: newId(),
    type: c.type,
    requirementId: c.requirementId,
    ...(c.fromVersionId ? { fromVersionId: c.fromVersionId } : {}),
    ...(c.toVersionId ? { toVersionId: c.toVersionId } : {}),
  }))
  const packageVersionIds = latestPackageVersionsFor(data, current).map((p) => p.id)
  const draft: ProjectBaseline = {
    id: newId(),
    projectId,
    versionNumber: current.versionNumber + 1,
    status: 'draft',
    packageVersionIds,
    entries: computeDraftEntries(data, current.entries, items, packageVersionIds),
    items,
    author,
    createdAt: now,
    lastChange: now,
  }
  return { ok: true, changes: { upsert: { projectBaselines: [draft], projects: [touch(project, now)] } }, baselineId: draft.id }
}

export type Decision = 'accept' | 'reject' | 'deviation'

export interface DecisionInput {
  comment: string
  /** Deviation only: the version kept (default: old for updated, new for added, current for removed/withdrawn). */
  chosenVersionId?: string
  /** Deviation only: what applies in the project instead. */
  deviationText?: string
}

/** Versions a deviation may keep for an item: the old and the new one where they exist. */
export function deviationVersionChoices(item: ReviewItem): string[] {
  return [item.fromVersionId, item.toVersionId].filter((x): x is string => Boolean(x))
}

/** Godta / Avvis / Avvik on a review item of a draft. Can be repeated; the latest decision applies. */
export function decide(
  data: LibraryData,
  baselineId: string,
  itemId: string,
  decision: Decision,
  input: DecisionInput,
  author: Author,
  now: string = nowUtc(),
): ProjectResult {
  const draft = editableDraft(data, baselineId)
  if ('ok' in draft) return draft
  const item = draft.items.find((i) => i.id === itemId)
  if (!item) return fail('project.error.itemNotFound')
  const comment = cleanText(input.comment)
  if (!comment) return fail('project.error.decisionCommentRequired', {}, '/comment')
  const next: ReviewItem = { id: item.id, type: item.type, requirementId: item.requirementId }
  if (item.fromVersionId) next.fromVersionId = item.fromVersionId
  if (item.toVersionId) next.toVersionId = item.toVersionId
  next.decision = decision
  if (decision === 'deviation') {
    const text = cleanText(input.deviationText)
    if (!text) return fail('project.error.deviationTextRequired', {}, '/deviationText')
    if (input.chosenVersionId) {
      const choices = deviationVersionChoices(item)
      if (item.type !== 'deviationOnly' && !choices.includes(input.chosenVersionId)) return fail('project.error.invalidVersionChoice', {}, '/chosenVersionId')
      if (item.type !== 'deviationOnly') next.chosenVersionId = input.chosenVersionId
    } else if (item.type !== 'deviationOnly') {
      const prev = previousPublishedBaseline(data, draft)
      const def = defaultDeviationVersion(item, prev?.entries.find((e) => e.requirementId === item.requirementId))
      if (def) next.chosenVersionId = def
    }
    next.deviationText = text
  } else if (item.type === 'deviationOnly' && decision === 'reject') {
    return fail('project.error.invalidDecision')
  }
  next.comment = comment
  next.author = author
  next.decidedAt = now
  return { ok: true, changes: saveDraft(data, draft, { items: draft.items.map((i) => (i.id === itemId ? next : i)) }, now) }
}

/** Remove the decision from an item (back to open). */
export function undecide(data: LibraryData, baselineId: string, itemId: string, now: string = nowUtc()): ProjectResult {
  const draft = editableDraft(data, baselineId)
  if ('ok' in draft) return draft
  const item = draft.items.find((i) => i.id === itemId)
  if (!item) return fail('project.error.itemNotFound')
  if (item.type === 'deviationOnly') return removeDeviation(data, baselineId, item.requirementId, now)
  const open: ReviewItem = { id: item.id, type: item.type, requirementId: item.requirementId }
  if (item.fromVersionId) open.fromVersionId = item.fromVersionId
  if (item.toVersionId) open.toVersionId = item.toVersionId
  return { ok: true, changes: saveDraft(data, draft, { items: draft.items.map((i) => (i.id === itemId ? open : i)) }, now) }
}

/**
 * «Legg til avvik» on an entry of a draft without a library change: a deviationOnly
 * item decided as deviation. Not allowed when the requirement already has a review
 * item (decide that item with Avvik instead).
 */
export function addDeviation(
  data: LibraryData,
  baselineId: string,
  requirementId: string,
  text: string,
  comment: string,
  author: Author,
  now: string = nowUtc(),
): ProjectResult<{ itemId: string }> {
  const draft = editableDraft(data, baselineId)
  if ('ok' in draft) return draft
  if (!draft.entries.some((e) => e.requirementId === requirementId)) return fail('project.error.entryNotFound')
  if (draft.items.some((i) => i.requirementId === requirementId)) return fail('project.error.itemExists')
  const t = cleanText(text)
  const c = cleanText(comment)
  if (!t) return fail('project.error.deviationTextRequired', {}, '/deviationText')
  if (!c) return fail('project.error.decisionCommentRequired', {}, '/comment')
  const item: ReviewItem = { id: newId(), type: 'deviationOnly', requirementId, decision: 'deviation', deviationText: t, comment: c, author, decidedAt: now }
  return { ok: true, changes: saveDraft(data, draft, { items: [...draft.items, item] }, now), itemId: item.id }
}

/**
 * Lift a deviation inherited from an earlier baseline: a deviationOnly item decided
 * as accept (the library version applies again). Comment required.
 */
export function liftDeviation(
  data: LibraryData,
  baselineId: string,
  requirementId: string,
  comment: string,
  author: Author,
  now: string = nowUtc(),
): ProjectResult<{ itemId: string }> {
  const draft = editableDraft(data, baselineId)
  if ('ok' in draft) return draft
  const entry = draft.entries.find((e) => e.requirementId === requirementId)
  if (!entry?.deviation) return fail('project.error.noDeviation')
  if (draft.items.some((i) => i.requirementId === requirementId)) return fail('project.error.itemExists')
  const c = cleanText(comment)
  if (!c) return fail('project.error.decisionCommentRequired', {}, '/comment')
  const item: ReviewItem = { id: newId(), type: 'deviationOnly', requirementId, decision: 'accept', comment: c, author, decidedAt: now }
  return { ok: true, changes: saveDraft(data, draft, { items: [...draft.items, item] }, now), itemId: item.id }
}

/** Remove a deviationOnly item from a draft (the entry goes back to its previous state). */
export function removeDeviation(data: LibraryData, baselineId: string, requirementId: string, now: string = nowUtc()): ProjectResult {
  const draft = editableDraft(data, baselineId)
  if ('ok' in draft) return draft
  const item = draft.items.find((i) => i.requirementId === requirementId && i.type === 'deviationOnly')
  if (!item) return fail('project.error.noDeviation')
  return { ok: true, changes: saveDraft(data, draft, { items: draft.items.filter((i) => i.id !== item.id) }, now) }
}

/**
 * Add a package to a review: its latest published version joins the draft, with an
 * 'added' item for each requirement not in the project yet and an 'updated' item where
 * the package references a newer version than the entry.
 */
export function addPackageToReview(data: LibraryData, baselineId: string, packageId: string, now: string = nowUtc()): ProjectResult<{ count: number }> {
  const draft = editableDraft(data, baselineId)
  if ('ok' in draft) return draft
  const pv = latestPublishedPackageVersion(data, packageId)
  if (!pv) return fail('project.error.packageNotPublished', { code: data.packages.find((p) => p.id === packageId)?.code ?? packageId })
  const used = new Set(draft.packageVersionIds.map((id) => data.packageVersions.find((v) => v.id === id)?.packageId))
  if (used.has(packageId)) return fail('project.error.packageInProject')
  const prev = previousPublishedBaseline(data, draft)
  const entries = new Map((prev?.entries ?? []).map((e) => [e.requirementId, e]))
  const versions = new Map(data.requirementVersions.map((v) => [v.id, v]))
  const hasItem = new Set(draft.items.map((i) => i.requirementId))
  const items: ReviewItem[] = []
  for (const [requirementId, r] of refsOfPackageVersions(data, [pv.id])) {
    if (hasItem.has(requirementId)) continue
    const e = entries.get(requirementId)
    const to = r.versions[0]
    if (!e) items.push({ id: newId(), type: 'added', requirementId, toVersionId: to.id })
    else if ((versions.get(e.requirementVersionId)?.versionNumber ?? 0) < to.versionNumber)
      items.push({ id: newId(), type: 'updated', requirementId, fromVersionId: e.requirementVersionId, toVersionId: to.id })
  }
  return {
    ok: true,
    changes: saveDraft(data, draft, { items: [...draft.items, ...items], packageVersionIds: [...draft.packageVersionIds, pv.id] }, now),
    count: items.length,
  }
}

/** «Publiser grunnlag»: requires a revision comment and every item decided. */
export function publishBaseline(
  data: LibraryData,
  baselineId: string,
  revisionComment: string,
  author: Author,
  now: string = nowUtc(),
): ProjectResult {
  const draft = editableDraft(data, baselineId)
  if ('ok' in draft) return draft
  const comment = cleanText(revisionComment)
  if (!comment) return fail('project.error.commentRequired', {}, '/revisionComment')
  const open = draft.items.filter((i) => !i.decision).length
  if (open) return fail('project.error.openItems', { count: open })
  const prev = previousPublishedBaseline(data, draft)
  const samePackages = prev && prev.packageVersionIds.length === draft.packageVersionIds.length && prev.packageVersionIds.every((id) => draft.packageVersionIds.includes(id))
  if (!draft.items.length && samePackages) return fail('project.error.nothingToPublish')
  const entries = computeDraftEntries(data, prev?.entries ?? [], draft.items, draft.packageVersionIds)
  const published: ProjectBaseline = { ...draft, entries, status: 'published', author, revisionComment: comment, publishedAt: now, lastChange: now }
  const project = findProject(data, draft.projectId)
  return { ok: true, changes: { upsert: { projectBaselines: [published], ...(project ? { projects: [touch(project, now)] } : {}) } } }
}

/** «Forkast utkast»: delete the draft baseline. */
export function discardDraftBaseline(data: LibraryData, baselineId: string, now: string = nowUtc()): ProjectResult {
  const draft = editableDraft(data, baselineId)
  if ('ok' in draft) return draft
  const project = findProject(data, draft.projectId)
  return { ok: true, changes: { delete: { projectBaselines: [draft.id] }, ...(project ? { upsert: { projects: [touch(project, now)] } } : {}) } }
}
