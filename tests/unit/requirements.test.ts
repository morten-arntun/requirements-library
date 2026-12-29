import { describe, expect, it } from 'vitest'
import { applyChangeSet } from '../../src/core/changeset'
import type { LibraryData } from '../../src/core/models'
import { hasErrors } from '../../src/core/validation/issues'
import { validateDomain } from '../../src/core/validation/validateDomain'
import { changeErrors } from './helpers/fixtures'
import {
  activeDraft,
  categoryUsage,
  changeClassification,
  context,
  createCategory,
  createLibrary,
  createRequirement,
  createRevision,
  createSubjectArea,
  currentPublishedVersion,
  deleteCategory,
  deleteUnpublishedRequirement,
  discardDraft,
  editDraft,
  formatCode,
  lifecycleStatus,
  listStatus,
  publish,
  reactivate,
  renameCategory,
  updateLibrary,
  updateSubjectArea,
  versionsOf,
  withdraw,
  type OpContext,
  type OpResult,
} from '../../src/modules/requirements'
import type { ChangeSet } from '../../src/storage/repository'

const author = { name: 'Kari Nordmann', title: 'BMS engineer' }

/** Deterministic ids and a clock that advances one minute per call. */
function makeCtx() {
  let n = 0
  let minute = 0
  return (): OpContext =>
    context({
      author,
      now: `2026-12-27T10:${String(minute++).padStart(2, '0')}:00Z`,
      newId: () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`,
    })
}

/** Apply like the app does: validateChange (history, schema, domain), then domain checks again incl. warnings. */
function step<T>(data: LibraryData | undefined, r: OpResult<T>): LibraryData {
  if (!r.ok) throw new Error('operation failed: ' + JSON.stringify(r.issues))
  expect(changeErrors(data, r.changes)).toEqual([])
  const base = data ?? { library: r.changes.library!, categories: [], requirements: [], requirementVersions: [], packages: [], packageVersions: [], relations: [], projects: [], projectBaselines: [] }
  const next = applyChangeSet(base, r.changes)
  const issues = validateDomain(next)
  expect(issues.filter((i) => i.severity === 'error')).toEqual([])
  return next
}

function codes(r: OpResult<unknown>): string[] {
  return r.ok ? [] : r.issues.map((i) => i.code)
}

function setup() {
  const ctx = makeCtx()
  let data = step(undefined, createLibrary({ name: 'OT library', prefix: 'NFK' }, ctx()))
  const sd = createSubjectArea(data, { name: 'Building automation', subjectPrefix: 'SD' }, ctx())
  data = step(data, sd)
  const el = createSubjectArea(data, { name: 'Electrical', subjectPrefix: 'EL' }, ctx())
  data = step(data, el)
  const sdId = sd.ok ? sd.category.id : ''
  const elId = el.ok ? el.category.id : ''
  return { ctx, data, sdId, elId }
}

function newReq(data: LibraryData, ctx: () => OpContext, areaId: string, title = 'BACnet device instance numbers') {
  const r = createRequirement(
    data,
    { primarySubjectAreaId: areaId, title, text: 'Each BACnet device shall have a unique instance number.', obligation: 'shall' },
    ctx(),
  )
  return { data: step(data, r), id: r.ok ? r.requirementId : '' }
}

describe('library and subject areas', () => {
  it('creates a library on first run', () => {
    const r = createLibrary({ name: '  OT library ', prefix: 'NFK' }, makeCtx()())
    expect(r.ok && r.library).toMatchObject({ name: 'OT library', prefix: 'NFK', createdAt: '2026-12-27T10:00:00Z' })
    expect(codes(createLibrary({ name: '', prefix: 'nfk' }))).toEqual(['req.error.nameRequired', 'req.error.libraryPrefixInvalid'])
    expect(codes(createLibrary({ name: 'X', prefix: 'N' }))).toEqual(['req.error.libraryPrefixInvalid'])
  })

  it('creates subject areas with a sequence starting at 1 and unique prefixes', () => {
    const { data, ctx } = setup()
    const areas = data.categories.filter((c) => !c.parentId)
    expect(areas.map((a) => [a.subjectPrefix, a.nextSequenceNumber])).toEqual(
      expect.arrayContaining([
        ['SD', 1],
        ['EL', 1],
      ]),
    )
    expect(codes(createSubjectArea(data, { name: 'Dup', subjectPrefix: 'SD' }, ctx()))).toEqual(['req.error.subjectPrefixTaken'])
    expect(codes(createSubjectArea(data, { name: 'Bad', subjectPrefix: 'sd' }, ctx()))).toEqual(['req.error.subjectPrefixInvalid'])
  })

  it('accepts NS 3451 building element codes as subject prefixes', () => {
    const { data: d0, ctx } = setup()
    for (const p of ['36', '360', '3601', 'SD3']) expect(codes(createSubjectArea(d0, { name: 'NS ' + p, subjectPrefix: p }, ctx()))).toEqual([])
    expect(codes(createSubjectArea(d0, { name: 'Too long', subjectPrefix: '12345678901' }, ctx()))).toEqual(['req.error.subjectPrefixInvalid'])
    const a = createSubjectArea(d0, { name: 'Automatisering', subjectPrefix: '360' }, ctx())
    let data = step(d0, a)
    const r = newReq(data, ctx, a.ok ? a.category.id : '')
    data = step(r.data, publish(r.data, r.id, 'First publication', ctx()))
    expect(data.requirements.find((x) => x.id === r.id)?.code).toBe('NFK-360-0001')
    expect(validateDomain(data).filter((i) => i.severity === 'error')).toEqual([])
  })

  it('edits, adds subcategories and deletes only unused categories', () => {
    const { data: d0, ctx, sdId } = setup()
    let data = step(d0, updateSubjectArea(d0, sdId, { name: 'BMS', subjectPrefix: 'BA' }, ctx()))
    expect(data.categories.find((c) => c.id === sdId)).toMatchObject({ name: 'BMS', subjectPrefix: 'BA', nextSequenceNumber: 1 })
    const sub = createCategory(data, { name: 'Networks', parentId: sdId }, ctx())
    data = step(data, sub)
    const subId = sub.ok ? sub.category.id : ''
    data = step(data, renameCategory(data, subId, 'IP networks', ctx()))
    expect(data.categories.find((c) => c.id === subId)?.name).toBe('IP networks')
    expect(codes(deleteCategory(data, sdId))).toEqual(['req.error.categoryHasChildren'])
    const r = newReq(data, ctx, sdId)
    data = step(r.data, changeClassification(r.data, r.id, { primarySubjectAreaId: sdId, categoryIds: [subId] }, ctx()))
    expect(categoryUsage(data, subId)).toBe(1)
    expect(codes(deleteCategory(data, subId))).toEqual(['req.error.categoryInUse'])
    data = step(data, changeClassification(data, r.id, { primarySubjectAreaId: sdId }, ctx()))
    data = step(data, deleteCategory(data, subId))
    expect(data.categories.some((c) => c.id === subId)).toBe(false)
  })

  it('keeps a subject area that has assigned codes', () => {
    const { data: d0, ctx, sdId, elId } = setup()
    const r = newReq(d0, ctx, sdId)
    let data = step(r.data, publish(r.data, r.id, 'First publication', ctx()))
    data = step(data, changeClassification(data, r.id, { primarySubjectAreaId: elId }, ctx()))
    expect(codes(deleteCategory(data, sdId))).toEqual(['req.error.subjectAreaHasCodes'])
  })
})

describe('requirement lifecycle', () => {
  it('creates a requirement with its first draft in one change set', () => {
    const { data, ctx, sdId } = setup()
    const r = createRequirement(data, { primarySubjectAreaId: sdId, title: ' T ', text: ' line 1\r\nline 2 ', obligation: 'should', sourceReference: '' }, ctx())
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.changes.upsert?.requirements).toHaveLength(1)
    expect(r.changes.upsert?.requirementVersions).toEqual([
      expect.objectContaining({ versionNumber: 1, status: 'draft', title: 'T', text: 'line 1\nline 2', obligation: 'should', author }),
    ])
    expect(r.changes.upsert?.requirementVersions?.[0]).not.toHaveProperty('sourceReference')
    const next = step(data, r)
    expect(next.requirements[0]).not.toHaveProperty('code')
    expect(listStatus(next, next.requirements[0])).toBe('draft')
  })

  it('validates input and requires an author', () => {
    const { data, sdId } = setup()
    const base = { primarySubjectAreaId: sdId, title: 'T', text: 'x', obligation: 'shall' as const }
    expect(codes(createRequirement(data, base, context()))).toEqual(['req.error.authorRequired'])
    expect(codes(createRequirement(data, { ...base, title: '', text: ' ' }, context({ author })))).toEqual([
      'req.error.titleRequired',
      'req.error.textRequired',
    ])
    expect(codes(createRequirement(data, { ...base, primarySubjectAreaId: 'nope' }, context({ author })))).toEqual(['req.error.subjectAreaRequired'])
  })

  it('edits the draft', () => {
    const { data: d0, ctx, sdId } = setup()
    const r = newReq(d0, ctx, sdId)
    const data = step(r.data, editDraft(r.data, r.id, { title: 'New title', text: 'New text', obligation: 'should', sourceReference: 'https://example.org/x' }, ctx()))
    expect(activeDraft(data, r.id)).toMatchObject({ title: 'New title', text: 'New text', obligation: 'should', sourceReference: 'https://example.org/x', versionNumber: 1 })
  })

  it('assigns codes at first publication and increments the sequence', () => {
    const { data: d0, ctx, sdId, elId } = setup()
    const a = newReq(d0, ctx, sdId, 'A')
    const b = newReq(a.data, ctx, sdId, 'B')
    const c = newReq(b.data, ctx, elId, 'C')
    let data = c.data
    expect(codes(publish(data, a.id, '   ', ctx()))).toEqual(['req.error.commentRequired'])
    const now = ctx()
    const pa = publish(data, a.id, 'First publication', now)
    data = step(data, pa)
    expect(pa.ok && pa.code).toBe('NFK-SD-0001')
    const v = currentPublishedVersion(data, a.id)!
    expect(v).toMatchObject({ status: 'published', revisionComment: 'First publication', publishedAt: now.now, lastChange: now.now })
    data = step(data, publish(data, b.id, 'First publication', ctx()))
    data = step(data, publish(data, c.id, 'First publication', ctx()))
    const byId = (id: string) => data.requirements.find((r) => r.id === id)!
    expect([byId(a.id).code, byId(b.id).code, byId(c.id).code]).toEqual(['NFK-SD-0001', 'NFK-SD-0002', 'NFK-EL-0001'])
    expect(data.categories.find((x) => x.id === sdId)?.nextSequenceNumber).toBe(3)
    expect(data.categories.find((x) => x.id === elId)?.nextSequenceNumber).toBe(2)
    expect(activeDraft(data, a.id)).toBeUndefined()
  })

  it('never reuses numbers after deleting an unpublished requirement', () => {
    const { data: d0, ctx, sdId } = setup()
    const a = newReq(d0, ctx, sdId, 'A')
    let data = step(a.data, publish(a.data, a.id, 'First', ctx()))
    const b = newReq(data, ctx, sdId, 'B')
    data = step(b.data, deleteUnpublishedRequirement(b.data, b.id))
    expect(data.requirements.some((r) => r.id === b.id)).toBe(false)
    expect(data.requirementVersions.some((v) => v.requirementId === b.id)).toBe(false)
    const c = newReq(data, ctx, sdId, 'C')
    data = step(c.data, publish(c.data, c.id, 'First', ctx()))
    expect(data.requirements.find((r) => r.id === c.id)?.code).toBe('NFK-SD-0002')
    // Published requirements cannot be deleted.
    expect(codes(deleteUnpublishedRequirement(data, a.id))).toEqual(['req.error.alreadyPublished'])
  })

  it('allows incomplete tables in drafts and preserves block identity when revising and reordering', () => {
    const { data: d0, ctx, sdId } = setup()
    const a = newReq(d0, ctx, sdId)
    const v = activeDraft(a.data, a.id)!
    const id = '7da88100-5750-4e91-8096-58885cb1a721'
    const second = '7da88100-5750-4e91-8096-58885cb1a722'
    const draft = { ...v, contentBlocks: [{ id, type: 'table' as const, rows: [['001']] as [[string]] }] }
    let data = step(a.data, editDraft(a.data, a.id, draft, ctx()))
    expect(codes(publish(data, a.id, 'First', ctx()))).toContain('req.block.incomplete')
    const block = { ...draft.contentBlocks[0], title: 'First', role: 'normative' as const }
    data = step(data, editDraft(data, a.id, { ...v, contentBlocks: [{ ...block, captionMode: 'custom' }] }, ctx()))
    expect(codes(publish(data, a.id, 'First', ctx()))).toContain('req.block.incomplete')
    data = step(data, editDraft(data, a.id, { ...v, contentBlocks: [block, { ...block, id: second, title: 'Second' }],
      blockReferences: [{ blockId: id, offset: 0 }] }, ctx()))
    data = step(data, publish(data, a.id, 'First', ctx()))
    data = step(data, createRevision(data, a.id, ctx()))
    const next = activeDraft(data, a.id)!
    expect(next.blockReferences).toEqual([{ blockId: id, offset: 0 }])
    data = step(data, editDraft(data, a.id, { ...next, contentBlocks: next.contentBlocks!.slice().reverse() }, ctx()))
    expect(currentPublishedVersion(data, a.id)!.contentBlocks!.map(b => b.id)).toEqual([id, second])
    expect(activeDraft(data, a.id)!.contentBlocks!.map(b => b.id)).toEqual([second, id])
  })

  it('creates a revision from the current published version, at most one draft', () => {
    const { data: d0, ctx, sdId } = setup()
    const a = newReq(d0, ctx, sdId)
    // Unpublished requirement: its only draft is opened.
    const open = createRevision(a.data, a.id, ctx())
    expect(open.ok && open.existing).toBe(true)
    let data = step(a.data, publish(a.data, a.id, 'First', ctx()))
    const rev = createRevision(data, a.id, ctx())
    data = step(data, rev)
    const draft = activeDraft(data, a.id)!
    expect(draft).toMatchObject({ versionNumber: 2, status: 'draft', title: 'BACnet device instance numbers' })
    expect(draft).not.toHaveProperty('revisionComment')
    const again = createRevision(data, a.id, ctx())
    expect(again.ok && again.existing && again.versionId).toBe(draft.id)
    expect(again.ok && again.changes).toEqual({})
    data = step(data, editDraft(data, a.id, { title: 'Changed', text: 'Changed text', obligation: 'should' }, ctx()))
    data = step(data, publish(data, a.id, 'Clarified', ctx()))
    expect(versionsOf(data, a.id).map((v) => [v.versionNumber, v.status, v.title])).toEqual([
      [1, 'published', 'BACnet device instance numbers'],
      [2, 'published', 'Changed'],
    ])
    expect(currentPublishedVersion(data, a.id)?.versionNumber).toBe(2)
    expect(data.requirements[0].code).toBe('NFK-SD-0001')
    expect(data.categories.find((x) => x.id === sdId)?.nextSequenceNumber).toBe(2)
  })

  it('rejects a second draft through domain validation', () => {
    const { data: d0, ctx, sdId } = setup()
    const a = newReq(d0, ctx, sdId)
    const draft = activeDraft(a.data, a.id)!
    const second = { ...draft, id: '00000000-0000-4000-8000-999999999999', versionNumber: 2 }
    const next = applyChangeSet(a.data, { upsert: { requirementVersions: [second] } })
    expect(validateDomain(next).map((i) => i.code)).toContain('domain.multipleDrafts')
  })

  it('discards a draft only when a published version exists', () => {
    const { data: d0, ctx, sdId } = setup()
    const a = newReq(d0, ctx, sdId)
    expect(codes(discardDraft(a.data, a.id))).toEqual(['req.error.discardUnpublished'])
    let data = step(a.data, publish(a.data, a.id, 'First', ctx()))
    expect(codes(discardDraft(data, a.id))).toEqual(['req.error.noDraft'])
    data = step(data, createRevision(data, a.id, ctx()))
    data = step(data, discardDraft(data, a.id))
    expect(activeDraft(data, a.id)).toBeUndefined()
    expect(versionsOf(data, a.id)).toHaveLength(1)
  })

  it('withdraws and reactivates with mandatory comments', () => {
    const { data: d0, ctx, sdId } = setup()
    const a = newReq(d0, ctx, sdId)
    expect(codes(withdraw(a.data, a.id, 'x', ctx()))).toEqual(['req.error.notPublished'])
    let data = step(a.data, publish(a.data, a.id, 'First', ctx()))
    expect(codes(withdraw(data, a.id, ' ', ctx()))).toEqual(['req.error.commentRequired'])
    expect(codes(reactivate(data, a.id, 'x', ctx()))).toEqual(['req.error.notWithdrawn'])
    data = step(data, withdraw(data, a.id, 'Replaced by new standard', ctx()))
    const req = () => data.requirements.find((r) => r.id === a.id)!
    expect(lifecycleStatus(req())).toBe('withdrawn')
    expect(listStatus(data, req())).toBe('withdrawn')
    expect(codes(withdraw(data, a.id, 'again', ctx()))).toEqual(['req.error.alreadyWithdrawn'])
    expect(codes(createRevision(data, a.id, ctx()))).toEqual(['req.error.withdrawnNoRevision'])
    data = step(data, reactivate(data, a.id, 'Still needed', ctx()))
    expect(lifecycleStatus(req())).toBe('active')
    expect(req().lifecycle?.map((e) => [e.status, e.comment])).toEqual([
      ['withdrawn', 'Replaced by new standard'],
      ['active', 'Still needed'],
    ])
    expect(req().code).toBe('NFK-SD-0001')
    expect(versionsOf(data, a.id)).toHaveLength(1)
  })

  it('keeps the code when primary subject area or prefixes change', () => {
    const { data: d0, ctx, sdId, elId } = setup()
    const a = newReq(d0, ctx, sdId)
    let data = step(a.data, publish(a.data, a.id, 'First', ctx()))
    data = step(data, changeClassification(data, a.id, { primarySubjectAreaId: elId }, ctx()))
    data = step(data, updateLibrary(data, { name: 'Renamed', prefix: 'ABC' }, ctx()))
    data = step(data, updateSubjectArea(data, sdId, { name: 'BMS', subjectPrefix: 'BA' }, ctx()))
    expect(data.requirements.find((r) => r.id === a.id)?.code).toBe('NFK-SD-0001')
    // New codes use the new prefixes and continue the sequence.
    const b = newReq(data, ctx, sdId, 'B')
    const pb = publish(b.data, b.id, 'First', ctx())
    expect(pb.ok && pb.code).toBe('ABC-BA-0002')
    const c = newReq(b.data, ctx, elId, 'C')
    const pc = publish(c.data, c.id, 'First', ctx())
    expect(pc.ok && pc.code).toBe('ABC-EL-0001')
  })

  it('skips numbers already used by codes with the same prefixes', () => {
    const { data: d0, ctx, sdId } = setup()
    const a = newReq(d0, ctx, sdId)
    let data = step(a.data, publish(a.data, a.id, 'First', ctx()))
    // Move SD away and create a new area that takes over the SD prefix.
    data = step(data, updateSubjectArea(data, sdId, { name: 'Old', subjectPrefix: 'OLD' }, ctx()))
    const sd2 = createSubjectArea(data, { name: 'New SD', subjectPrefix: 'SD' }, ctx())
    expect(sd2.ok && sd2.category.nextSequenceNumber).toBe(2)
  })

  it('formats codes with at least four digits', () => {
    expect(formatCode('NFK', 'SD', 42)).toBe('NFK-SD-0042')
    expect(formatCode('NFK', 'SD', 12345)).toBe('NFK-SD-12345')
  })
})

const codesOf = (data: LibraryData, changes: ChangeSet) => changeErrors(data, changes).map((i) => i.code)

describe('history protection (validateChange, behind LibraryProvider.apply)', () => {
  function published() {
    const { data: d0, ctx, sdId } = setup()
    const a = newReq(d0, ctx, sdId)
    const data = step(a.data, publish(a.data, a.id, 'First', ctx()))
    return { data, id: a.id, ctx, sdId }
  }

  it('rejects changes to published versions', () => {
    const { data, id } = published()
    const v = currentPublishedVersion(data, id)!
    expect(codesOf(data, { upsert: { requirementVersions: [{ ...v, title: 'Tampered' }] } })).toEqual(['domain.historyChanged'])
    expect(codesOf(data, { delete: { requirementVersions: [v.id] } })).toEqual(['domain.historyDeleted'])
    expect(codesOf(data, { upsert: { requirementVersions: [structuredClone(v)] } })).toEqual([])
  })

  it('rejects code changes, lifecycle rewrites and sequence decreases', () => {
    const { data, id, ctx, sdId } = published()
    const r = data.requirements.find((x) => x.id === id)!
    expect(codesOf(data, { upsert: { requirements: [{ ...r, code: 'NFK-SD-0009' }] } })).toEqual(['domain.codeChanged'])
    const w = step(data, withdraw(data, id, 'Gone', ctx()))
    const rw = w.requirements.find((x) => x.id === id)!
    expect(codesOf(w, { upsert: { requirements: [{ ...rw, lifecycle: [] }] } })).toEqual(['domain.lifecycleChanged'])
    const area = data.categories.find((c) => c.id === sdId)!
    expect(codesOf(data, { upsert: { categories: [{ ...area, nextSequenceNumber: 1 }] } })).toEqual(['domain.sequenceDecreased'])
    expect(codesOf(data, { delete: { requirements: [id] } })).toContain('domain.historyDeleted')
  })

  it('schema-checks the result (e.g. empty title)', () => {
    const { data, id } = published()
    const v = currentPublishedVersion(data, id)!
    const draft = { ...v, id: '00000000-0000-4000-8000-999999999999', versionNumber: 2, status: 'draft' as const, title: '' }
    delete (draft as { publishedAt?: string }).publishedAt
    delete (draft as { revisionComment?: string }).revisionComment
    const issues = changeErrors(data, { upsert: { requirementVersions: [draft] } })
    expect(hasErrors(issues)).toBe(true)
    expect(issues.map((i) => i.code)).toContain('schema.minLength')
  })
})
