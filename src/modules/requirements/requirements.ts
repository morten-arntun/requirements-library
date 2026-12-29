/**
 * Requirement and revision workflow (docs/workflow.md "Revisions"). Pure: every
 * function takes the current LibraryData and returns a ChangeSet for
 * useLibrary().apply(), which runs all domain checks before writing.
 */
import type { Author, LibraryData, Requirement, RequirementVersion } from '../../core/models'
import type { ValidationIssue } from '../../core/validation/schemaValidator'
import { incompleteBlock } from '../../core/validation/blocks'
import type { ChangeSet } from '../../storage/repository'
import { activeDraft, currentPublishedVersion, formatCode, lifecycleStatus, sequenceFloor, versionsOf } from './derived'
import { checkMultiLine, checkSingleLine, normaliseMultiLine } from './text'
import { context, fail, failMany, type OpContext, type OpResult } from './types'

export type Obligation = RequirementVersion['obligation']
export type VerificationMethod = NonNullable<RequirementVersion['verificationMethod']>
export const verificationMethods: readonly VerificationMethod[] = ['inspection', 'analysis', 'demonstration', 'test', 'document_review']

export interface DraftContent {
  title: string
  text: string
  obligation: Obligation
  verificationMethod?: VerificationMethod
  contentBlocks?: RequirementVersion['contentBlocks']
  blockReferences?: RequirementVersion['blockReferences']
  sourceReference?: string
}

export interface Classification {
  primarySubjectAreaId: string
  categoryIds?: string[]
}

function checkContent(c: DraftContent): ValidationIssue[] {
  const issues = [
    ...checkSingleLine(c.title, '/requirementVersions/title', 'req.error.titleRequired'),
    ...checkMultiLine(c.text, '/requirementVersions/text', 'req.error.textRequired'),
  ]
  if (c.verificationMethod !== undefined && !verificationMethods.includes(c.verificationMethod))
    issues.push({ path: '/requirementVersions/verificationMethod', code: 'req.error.verificationMethod', params: {}, severity: 'error' })
  if (c.obligation !== 'shall' && c.obligation !== 'should')
    issues.push({ path: '/requirementVersions/obligation', code: 'req.error.obligationInvalid', params: {}, severity: 'error' })
  if (c.sourceReference?.trim()) issues.push(...checkSingleLine(c.sourceReference, '/requirementVersions/sourceReference', 'req.error.singleLine'))
  return issues
}

function checkClassification(data: LibraryData, c: Classification): ValidationIssue[] {
  const area = data.categories.find((x) => x.id === c.primarySubjectAreaId)
  if (!area || area.parentId !== undefined) return fail('req.error.subjectAreaRequired', '/requirements/primarySubjectAreaId').issues
  const known = new Set(data.categories.map((x) => x.id))
  return (c.categoryIds ?? []).filter((id) => !known.has(id)).flatMap(() => fail('req.error.notFound', '/requirements/categoryIds').issues)
}

function contentFields(c: DraftContent) {
  return {
    title: c.title.trim(),
    text: normaliseMultiLine(c.text),
    obligation: c.obligation,
    ...(c.verificationMethod ? { verificationMethod: c.verificationMethod } : {}),
    ...(c.contentBlocks?.length ? { contentBlocks: structuredClone(c.contentBlocks) } : {}),
    ...(c.blockReferences?.length ? { blockReferences: structuredClone(c.blockReferences) } : {}),
    ...(c.sourceReference?.trim() ? { sourceReference: c.sourceReference.trim() } : {}),
  }
}

function classificationFields(c: Classification) {
  const ids = [...new Set(c.categoryIds ?? [])].sort()
  return { primarySubjectAreaId: c.primarySubjectAreaId, ...(ids.length ? { categoryIds: ids } : {}) }
}

function requireAuthor(ctx: OpContext): Author | undefined {
  return ctx.author
}

function findRequirement(data: LibraryData, id: string): Requirement | undefined {
  return data.requirements.find((r) => r.id === id)
}

const touch = (r: Requirement, now: string): Requirement => ({ ...r, lastChange: now })

/** New requirement with its first draft version, in one change set (a requirement without versions is invalid). */
export function createRequirement(
  data: LibraryData,
  input: DraftContent & Classification,
  ctx: OpContext = context(),
): OpResult<{ requirementId: string; versionId: string }> {
  const author = requireAuthor(ctx)
  if (!author) return fail('req.error.authorRequired')
  const issues = [...checkClassification(data, input), ...checkContent(input)]
  if (issues.length) return failMany(issues)
  const requirement: Requirement = {
    id: ctx.newId(),
    ...classificationFields(input),
    createdAt: ctx.now,
    lastChange: ctx.now,
  }
  const version: RequirementVersion = {
    id: ctx.newId(),
    requirementId: requirement.id,
    versionNumber: 1,
    status: 'draft',
    ...contentFields(input),
    author,
    createdAt: ctx.now,
    lastChange: ctx.now,
  }
  return {
    ok: true,
    changes: { upsert: { requirements: [requirement], requirementVersions: [version] } },
    requirementId: requirement.id,
    versionId: version.id,
  }
}

/** Save changes to the active draft. Published versions are never touched. */
export function editDraft(data: LibraryData, requirementId: string, content: DraftContent, ctx: OpContext = context()): OpResult {
  const req = findRequirement(data, requirementId)
  if (!req) return fail('req.error.notFound')
  const draft = activeDraft(data, requirementId)
  if (!draft) return fail('req.error.noDraft')
  const issues = checkContent(content)
  if (issues.length) return failMany(issues)
  const { sourceReference: _s, verificationMethod: _v, contentBlocks, blockReferences, ...rest } = draft
  const fields = contentFields({ contentBlocks, blockReferences, ...content })
  const version: RequirementVersion = { ...rest, ...fields, ...(ctx.author ? { author: ctx.author } : {}), lastChange: ctx.now }
  return { ok: true, changes: { upsert: { requirements: [touch(req, ctx.now)], requirementVersions: [version] } } }
}

/**
 * "Create revision": copy the current published version into a new draft.
 * If a draft already exists it is returned instead and nothing changes.
 */
export function createRevision(
  data: LibraryData,
  requirementId: string,
  ctx: OpContext = context(),
): OpResult<{ versionId: string; existing: boolean }> {
  const req = findRequirement(data, requirementId)
  if (!req) return fail('req.error.notFound')
  const existing = activeDraft(data, requirementId)
  if (existing) return { ok: true, changes: {}, versionId: existing.id, existing: true }
  const author = requireAuthor(ctx)
  if (!author) return fail('req.error.authorRequired')
  if (lifecycleStatus(req) === 'withdrawn') return fail('req.error.withdrawnNoRevision')
  const current = currentPublishedVersion(data, requirementId)
  if (!current) return fail('req.error.notPublished')
  const all = versionsOf(data, requirementId)
  const version: RequirementVersion = {
    id: ctx.newId(),
    requirementId,
    versionNumber: all[all.length - 1].versionNumber + 1,
    status: 'draft',
    title: current.title,
    text: current.text,
    obligation: current.obligation,
    ...(current.verificationMethod ? { verificationMethod: current.verificationMethod } : {}),
    ...(current.contentBlocks ? { contentBlocks: structuredClone(current.contentBlocks) } : {}),
    ...(current.blockReferences ? { blockReferences: structuredClone(current.blockReferences) } : {}),
    ...(current.sourceReference ? { sourceReference: current.sourceReference } : {}),
    author,
    createdAt: ctx.now,
    lastChange: ctx.now,
  }
  return {
    ok: true,
    changes: { upsert: { requirements: [touch(req, ctx.now)], requirementVersions: [version] } },
    versionId: version.id,
    existing: false,
  }
}

/** Discard the draft of a published requirement. A never-published requirement is deleted instead. */
export function discardDraft(data: LibraryData, requirementId: string, ctx: OpContext = context()): OpResult {
  const req = findRequirement(data, requirementId)
  if (!req) return fail('req.error.notFound')
  const draft = activeDraft(data, requirementId)
  if (!draft) return fail('req.error.noDraft')
  if (!currentPublishedVersion(data, requirementId)) return fail('req.error.discardUnpublished')
  return {
    ok: true,
    changes: { upsert: { requirements: [touch(req, ctx.now)] }, delete: { requirementVersions: [draft.id] } },
  }
}

/** Delete a requirement that was never published (no code, so no gap in the sequence). */
export function deleteUnpublishedRequirement(data: LibraryData, requirementId: string): OpResult {
  const req = findRequirement(data, requirementId)
  if (!req) return fail('req.error.notFound')
  if (req.code !== undefined || currentPublishedVersion(data, requirementId)) return fail('req.error.alreadyPublished')
  const versionIds = versionsOf(data, requirementId).map((v) => v.id)
  const relationIds = data.relations
    .filter((r) => r.sourceRequirementId === requirementId || r.targetRequirementId === requirementId)
    .map((r) => r.id)
  const changes: ChangeSet = { delete: { requirements: [requirementId], requirementVersions: versionIds } }
  if (relationIds.length) changes.delete!.relations = relationIds
  return { ok: true, changes }
}

/**
 * "Publish revision": the draft becomes an immutable published version.
 * On first publication the requirement gets its permanent code from the primary
 * subject area's sequence, which is then incremented.
 */
export function publish(
  data: LibraryData,
  requirementId: string,
  revisionComment: string,
  ctx: OpContext = context(),
): OpResult<{ code: string; versionId: string }> {
  const req = findRequirement(data, requirementId)
  if (!req) return fail('req.error.notFound')
  const draft = activeDraft(data, requirementId)
  if (!draft) return fail('req.error.noDraft')
  const author = requireAuthor(ctx)
  if (!author) return fail('req.error.authorRequired')
  const comment = normaliseMultiLine(revisionComment ?? '')
  if (!comment) return fail('req.error.commentRequired', '/requirementVersions/revisionComment')
  if (draft.contentBlocks?.some(incompleteBlock)) return fail('req.block.incomplete', '/requirementVersions/contentBlocks')

  const version: RequirementVersion = {
    ...draft,
    status: 'published',
    author,
    revisionComment: comment,
    publishedAt: ctx.now,
    lastChange: ctx.now,
  }
  const changes: ChangeSet = { upsert: { requirementVersions: [version] } }
  let code = req.code
  if (code === undefined) {
    const area = data.categories.find((c) => c.id === req.primarySubjectAreaId && c.parentId === undefined)
    if (!area?.subjectPrefix) return fail('req.error.subjectAreaRequired')
    const number = Math.max(area.nextSequenceNumber ?? 1, sequenceFloor(data, data.library.prefix, area.subjectPrefix))
    code = formatCode(data.library.prefix, area.subjectPrefix, number)
    changes.upsert!.categories = [{ ...area, nextSequenceNumber: number + 1, lastChange: ctx.now }]
  }
  changes.upsert!.requirements = [{ ...req, code, lastChange: ctx.now }]
  return { ok: true, changes, code, versionId: version.id }
}

function lifecycleChange(
  data: LibraryData,
  requirementId: string,
  status: 'withdrawn' | 'active',
  comment: string,
  ctx: OpContext,
): OpResult {
  const req = findRequirement(data, requirementId)
  if (!req) return fail('req.error.notFound')
  if (!currentPublishedVersion(data, requirementId)) return fail('req.error.notPublished')
  const current = lifecycleStatus(req)
  if (status === 'withdrawn' && current === 'withdrawn') return fail('req.error.alreadyWithdrawn')
  if (status === 'active' && current === 'active') return fail('req.error.notWithdrawn')
  const author = requireAuthor(ctx)
  if (!author) return fail('req.error.authorRequired')
  const text = normaliseMultiLine(comment ?? '')
  if (!text) return fail('req.error.commentRequired', '/requirements/lifecycle/comment')
  const events = req.lifecycle ?? []
  const last = events[events.length - 1]
  // Keep events chronological even if the clock went backwards.
  const at = last && last.at > ctx.now ? last.at : ctx.now
  const updated: Requirement = { ...req, lifecycle: [...events, { status, comment: text, author, at }], lastChange: ctx.now }
  return { ok: true, changes: { upsert: { requirements: [updated] } } }
}

/** "Withdraw": mandatory comment; published versions and package references stay valid. */
export function withdraw(data: LibraryData, requirementId: string, comment: string, ctx: OpContext = context()): OpResult {
  return lifecycleChange(data, requirementId, 'withdrawn', comment, ctx)
}

/** "Reactivate" a withdrawn requirement, with mandatory comment. */
export function reactivate(data: LibraryData, requirementId: string, comment: string, ctx: OpContext = context()): OpResult {
  return lifecycleChange(data, requirementId, 'active', comment, ctx)
}

/** Change primary subject area and extra categories. The code never changes. */
export function changeClassification(data: LibraryData, requirementId: string, input: Classification, ctx: OpContext = context()): OpResult {
  const req = findRequirement(data, requirementId)
  if (!req) return fail('req.error.notFound')
  const issues = checkClassification(data, input)
  if (issues.length) return failMany(issues)
  const { categoryIds: _c, ...rest } = req
  const updated: Requirement = { ...rest, ...classificationFields(input), lastChange: ctx.now }
  return { ok: true, changes: { upsert: { requirements: [updated] } } }
}
