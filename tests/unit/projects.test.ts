import { describe, expect, it } from 'vitest'
import { applyChangeSet } from '../../src/core/changeset'
import type { Author, LibraryData } from '../../src/core/models'
import {
  addRequirementReference,
  createPackage,
  createPackageRevision,
  publishPackageVersion,
  removeNode,
  draftPackageVersion,
} from '../../src/modules/packages'
import {
  addDeviation,
  addPackageToReview,
  computeDraftEntries,
  countChanges,
  createProject,
  decide,
  detectChanges,
  discardDraftBaseline,
  draftBaseline,
  filterEntries,
  latestPublishedBaseline,
  liftDeviation,
  planTakeIntoUse,
  projectSummaries,
  publishBaseline,
  removeDeviation,
  resolveEntries,
  reviewProgress,
  startReview,
  takeIntoUse,
  undecide,
  type ProjectResult,
} from '../../src/modules/projects'
import { withdraw, context } from '../../src/modules/requirements'
import { changeErrors, libraryFrom } from './helpers/fixtures'

const id = (n: string) => `3f0c0000-1a2b-4c3d-8e4f-000000000${n}`
const REQ = { gen: id('008'), ac: id('00b'), ots1: id('00e'), ots2: id('012'), other: id('016') }
const RV = { gen1: id('009'), gen2: id('00a'), ac1: id('00c'), ots1: id('00f'), ots2: id('010'), ots3: id('011'), remote1: id('013'), other1: id('017') }
const TENDER = id('018')
const TENDER_V1 = id('01a')
const TENDER_V2 = id('01b')
const author: Author = { name: 'Per Prosjekt', title: 'Project manager' }
const T0 = '2026-12-28T08:00:00Z'
const T1 = '2026-12-28T09:00:00Z'
const T2 = '2026-12-28T10:00:00Z'
const T3 = '2026-12-28T11:00:00Z'

/** Apply a successful result through the same validation as LibraryProvider.apply(). */
function run<T extends object>(data: LibraryData, r: ProjectResult<T> | { ok: true; changes: object } | { ok: false; issues: unknown[] }): LibraryData {
  if (!r.ok) throw new Error('command failed: ' + JSON.stringify(r.issues))
  const changes = (r as { changes: Parameters<typeof applyChangeSet>[1] }).changes
  expect(changeErrors(data, changes)).toEqual([])
  return applyChangeSet(data, changes)
}

const lib = () => libraryFrom('valid/backup-large.json')

/** Library with project P-1 taken into use with the tender package (v1). */
function inUse(data = lib()): { data: LibraryData; projectId: string; baselineId: string } {
  const p = createProject(data, { code: 'P-1', name: 'New school' }, T0)
  if (!p.ok) throw new Error()
  let d = run(data, p)
  const t = takeIntoUse(d, p.projectId, [TENDER], 'Tender basis', author, T0)
  if (!t.ok) throw new Error(JSON.stringify(t.issues))
  d = run(d, t)
  return { data: d, projectId: p.projectId, baselineId: t.baselineId }
}

/** Publish tender v2 (draft in the fixture: OTS1 v3, GEN v2, AC v1; OTS2 removed). */
const publishTenderV2 = (d: LibraryData) => run(d, publishPackageVersion(d, TENDER_V2, 'Second version', author, T1))

const codes = (d: LibraryData, ids: string[]) => ids.map((x) => d.requirements.find((r) => r.id === x)?.code)
const entryOf = (d: LibraryData, baselineId: string, reqId: string) =>
  d.projectBaselines.find((b) => b.id === baselineId)!.entries.find((e) => e.requirementId === reqId)

describe('createProject', () => {
  it('creates a project with a valid, unique code', () => {
    const r = createProject(lib(), { code: 'P-2027-014', name: '  Nytt   rådhus ', description: ' x ' }, T0)
    expect(r.ok).toBe(true)
    const d = run(lib(), r)
    expect(d.projects[0]).toMatchObject({ code: 'P-2027-014', name: 'Nytt rådhus', description: 'x', createdAt: T0 })
  })
  it('rejects invalid and taken codes and empty names', () => {
    expect(createProject(lib(), { code: 'p-1', name: 'x' })).toMatchObject({ ok: false, issues: [{ code: 'project.error.invalidCode' }] })
    expect(createProject(lib(), { code: 'A'.repeat(33), name: 'x' }).ok).toBe(false)
    const { data } = inUse()
    expect(createProject(data, { code: 'P-1', name: 'x' })).toMatchObject({ ok: false, issues: [{ code: 'project.error.codeTaken' }] })
    expect(createProject(lib(), { code: 'P-2', name: ' ' })).toMatchObject({ ok: false, issues: [{ code: 'project.error.nameRequired' }] })
  })
})

describe('takeIntoUse', () => {
  it('creates published baseline 1 pinned to the latest published package version', () => {
    const { data, baselineId } = inUse()
    const b = data.projectBaselines.find((x) => x.id === baselineId)!
    expect(b).toMatchObject({ versionNumber: 1, status: 'published', packageVersionIds: [TENDER_V1], items: [], revisionComment: 'Tender basis', publishedAt: T0 })
    expect(b.entries.map((e) => e.requirementVersionId)).toEqual([RV.gen1, RV.ots1, RV.remote1])
    expect(b.entries.every((e) => e.sourcePackageVersionIds.join() === TENDER_V1)).toBe(true)
  })
  it('requires a comment, packages and a published package version, and only once', () => {
    let d = lib()
    const p = createProject(d, { code: 'P-1', name: 'x' })
    if (!p.ok) throw new Error()
    d = run(d, p)
    expect(takeIntoUse(d, p.projectId, [TENDER], ' ', author)).toMatchObject({ ok: false, issues: [{ code: 'project.error.commentRequired' }] })
    expect(takeIntoUse(d, p.projectId, [], 'c', author)).toMatchObject({ ok: false, issues: [{ code: 'project.error.noPackages' }] })
    expect(takeIntoUse(d, p.projectId, [id('019')], 'c', author)).toMatchObject({ ok: false, issues: [{ code: 'project.error.packageNotPublished' }] })
    d = run(d, takeIntoUse(d, p.projectId, [TENDER], 'c', author))
    expect(takeIntoUse(d, p.projectId, [TENDER], 'c', author)).toMatchObject({ ok: false, issues: [{ code: 'project.error.alreadyInUse' }] })
  })
  it('one entry per requirement across packages, pinned to the newest referenced version, with all sources', () => {
    let d = lib()
    const pk = createPackage(d, { code: 'SECOND', name: 'Second' }, author, T0)
    if (!pk.ok) throw new Error()
    d = run(d, pk)
    d = run(d, addRequirementReference(d, pk.versionId, [], RV.ots2, T0))
    d = run(d, addRequirementReference(d, pk.versionId, [], RV.other1, T0))
    d = run(d, publishPackageVersion(d, pk.versionId, 'First', author, T0))
    expect(planTakeIntoUse(d, [TENDER, pk.packageId])).toMatchObject({ requirementCount: 4, unpublished: [] })
    const p = createProject(d, { code: 'P-2', name: 'Two' })
    if (!p.ok) throw new Error()
    let d2 = run(d, p)
    d2 = run(d2, takeIntoUse(d2, p.projectId, [TENDER, pk.packageId], 'Both', author, T0))
    const b2 = latestPublishedBaseline(d2, p.projectId)!
    expect(b2.packageVersionIds).toEqual([TENDER_V1, pk.versionId])
    expect(b2.entries).toHaveLength(4)
    const ots1 = b2.entries.find((e) => e.requirementId === REQ.ots1)!
    expect(ots1.requirementVersionId).toBe(RV.ots2)
    expect(ots1.sourcePackageVersionIds).toEqual([TENDER_V1, pk.versionId])
  })
})

describe('detectChanges', () => {
  it('reports direct newer requirement versions as updated', () => {
    const { data, projectId } = inUse()
    const changes = detectChanges(data, projectId)
    expect(changes.map((c) => [c.type, c.fromVersionId, c.toVersionId])).toEqual([
      ['updated', RV.gen1, RV.gen2],
      ['updated', RV.ots1, RV.ots3],
    ])
    expect(countChanges(changes)).toEqual({ updated: 2, added: 0, removed: 0, withdrawn: 0 })
  })
  it('reports added, removed and updated via a newer package version', () => {
    const { data, projectId } = inUse()
    const d = publishTenderV2(data)
    const changes = detectChanges(d, projectId)
    expect(changes.map((c) => [c.type, codes(d, [c.requirementId])[0]])).toEqual([
      ['updated', 'DEMO-GEN-0001'],
      ['updated', 'DEMO-OTS-0001'],
      ['added', 'DEMO-AC-0001'],
      ['removed', 'DEMO-OTS-0002'],
    ])
    expect(changes.find((c) => c.type === 'added')).toMatchObject({ toVersionId: RV.ac1, sourcePackageVersionIds: [TENDER_V2] })
    expect(changes.find((c) => c.type === 'removed')).toMatchObject({ fromVersionId: RV.remote1, sourcePackageVersionIds: [TENDER_V1] })
    expect(changes[0].sourcePackageVersionIds).toEqual([TENDER_V2])
  })
  it('reports withdrawn requirements', () => {
    const { data, projectId } = inUse()
    const w = withdraw(data, REQ.gen, 'Obsolete', context({ author, now: T1 }))
    const d = run(data, w)
    const changes = detectChanges(d, projectId)
    expect(changes.map((c) => c.type)).toEqual(['updated', 'withdrawn'])
    expect(changes.find((c) => c.type === 'withdrawn')).toMatchObject({ requirementId: REQ.gen, fromVersionId: RV.gen1 })
  })
  it('a baseline pins its versions; later library changes do not alter it', () => {
    const { data, baselineId } = inUse()
    const before = structuredClone(data.projectBaselines.find((b) => b.id === baselineId))
    const d = publishTenderV2(data)
    expect(d.projectBaselines.find((b) => b.id === baselineId)).toEqual(before)
  })
  it('counts open changes in the project list', () => {
    const { data } = inUse()
    expect(projectSummaries(data)).toMatchObject([{ project: { code: 'P-1' }, current: { versionNumber: 1 }, openChanges: 2 }])
  })
})

describe('change review', () => {
  function reviewing() {
    const x = inUse()
    let d = publishTenderV2(x.data)
    const r = startReview(d, x.projectId, author, T2)
    if (!r.ok) throw new Error(JSON.stringify(r.issues))
    d = run(d, r)
    const draft = d.projectBaselines.find((b) => b.id === r.baselineId)!
    const item = (type: string, req?: string) => draft.items.find((i) => i.type === type && (!req || i.requirementId === req))!
    return { ...x, data: d, draftId: r.baselineId, item }
  }

  it('creates draft baseline 2 with the latest package versions, current entries and one open item per change', () => {
    const { data, draftId, baselineId } = reviewing()
    const draft = data.projectBaselines.find((b) => b.id === draftId)!
    expect(draft).toMatchObject({ versionNumber: 2, status: 'draft', packageVersionIds: [TENDER_V2] })
    expect(draft.items.map((i) => i.type)).toEqual(['updated', 'updated', 'added', 'removed'])
    expect(draft.items.every((i) => !i.decision)).toBe(true)
    const b1 = data.projectBaselines.find((b) => b.id === baselineId)!
    expect(draft.entries.map((e) => e.requirementVersionId)).toEqual(b1.entries.map((e) => e.requirementVersionId))
    expect(reviewProgress(draft)).toEqual({ decided: 0, total: 4 })
  })

  it('refuses a second draft and a review without changes', () => {
    const { data, projectId } = reviewing()
    expect(startReview(data, projectId, author)).toMatchObject({ ok: false, issues: [{ code: 'project.error.draftExists' }] })
    let d = lib()
    const p = createProject(d, { code: 'P-9', name: 'x' })
    if (!p.ok) throw new Error()
    d = run(d, p)
    expect(startReview(d, p.projectId, author)).toMatchObject({ ok: false, issues: [{ code: 'project.error.notInUse' }] })
  })

  it('accept, reject and deviation change the draft entries as specified', () => {
    const { data, draftId, item } = reviewing()
    let d = data
    d = run(d, decide(d, draftId, item('updated', REQ.gen).id, 'accept', { comment: 'OK' }, author, T3))
    d = run(d, decide(d, draftId, item('updated', REQ.ots1).id, 'reject', { comment: 'Keep' }, author, T3))
    d = run(d, decide(d, draftId, item('added').id, 'deviation', { comment: 'Agreed', deviationText: 'Only for the main building.' }, author, T3))
    d = run(d, decide(d, draftId, item('removed').id, 'accept', { comment: 'Gone' }, author, T3))
    expect(entryOf(d, draftId, REQ.gen)).toMatchObject({ requirementVersionId: RV.gen2, sourcePackageVersionIds: [TENDER_V2] })
    expect(entryOf(d, draftId, REQ.ots1)?.requirementVersionId).toBe(RV.ots1)
    expect(entryOf(d, draftId, REQ.ac)).toMatchObject({
      requirementVersionId: RV.ac1,
      deviation: { text: 'Only for the main building.', comment: 'Agreed', author, at: T3 },
    })
    expect(entryOf(d, draftId, REQ.ots2)).toBeUndefined()
    const added = d.projectBaselines.find((b) => b.id === draftId)!.items.find((i) => i.type === 'added')!
    expect(added.chosenVersionId).toBe(RV.ac1)
  })

  it('reject on added and removed keeps the old state; deviation on updated defaults to the old version', () => {
    const { data, draftId, item } = reviewing()
    let d = data
    d = run(d, decide(d, draftId, item('added').id, 'reject', { comment: 'No' }, author, T3))
    d = run(d, decide(d, draftId, item('removed').id, 'reject', { comment: 'Keep' }, author, T3))
    d = run(d, decide(d, draftId, item('updated', REQ.gen).id, 'deviation', { comment: 'c', deviationText: 'Old applies' }, author, T3))
    d = run(d, decide(d, draftId, item('updated', REQ.ots1).id, 'deviation', { comment: 'c', deviationText: 'New applies', chosenVersionId: RV.ots3 }, author, T3))
    expect(entryOf(d, draftId, REQ.ac)).toBeUndefined()
    expect(entryOf(d, draftId, REQ.ots2)).toMatchObject({ requirementVersionId: RV.remote1, sourcePackageVersionIds: [TENDER_V1] })
    expect(entryOf(d, draftId, REQ.gen)).toMatchObject({ requirementVersionId: RV.gen1, deviation: { text: 'Old applies' } })
    expect(entryOf(d, draftId, REQ.ots1)).toMatchObject({ requirementVersionId: RV.ots3, deviation: { text: 'New applies' } })
  })

  it('requires a comment, a deviation text and a valid version choice', () => {
    const { data, draftId, item } = reviewing()
    const it1 = item('updated', REQ.gen).id
    expect(decide(data, draftId, it1, 'accept', { comment: ' ' }, author)).toMatchObject({ ok: false, issues: [{ code: 'project.error.decisionCommentRequired' }] })
    expect(decide(data, draftId, it1, 'deviation', { comment: 'c' }, author)).toMatchObject({ ok: false, issues: [{ code: 'project.error.deviationTextRequired' }] })
    expect(decide(data, draftId, it1, 'deviation', { comment: 'c', deviationText: 't', chosenVersionId: RV.ac1 }, author)).toMatchObject({
      ok: false,
      issues: [{ code: 'project.error.invalidVersionChoice' }],
    })
  })

  it('re-deciding recomputes the entry from the previous baseline', () => {
    const { data, draftId, item } = reviewing()
    const it1 = item('updated', REQ.gen).id
    let d = run(data, decide(data, draftId, it1, 'deviation', { comment: 'c', deviationText: 't', chosenVersionId: RV.gen2 }, author, T3))
    expect(entryOf(d, draftId, REQ.gen)).toMatchObject({ requirementVersionId: RV.gen2, deviation: { text: 't' } })
    d = run(d, decide(d, draftId, it1, 'reject', { comment: 'Keep' }, author, T3))
    expect(entryOf(d, draftId, REQ.gen)).toEqual({ requirementId: REQ.gen, requirementVersionId: RV.gen1, sourcePackageVersionIds: [TENDER_V2] })
    const itemAfter = d.projectBaselines.find((b) => b.id === draftId)!.items.find((i) => i.id === it1)!
    expect(itemAfter.deviationText).toBeUndefined()
    expect(itemAfter.chosenVersionId).toBeUndefined()
    const addId = item('added').id
    d = run(d, decide(d, draftId, addId, 'accept', { comment: 'a' }, author, T3))
    expect(entryOf(d, draftId, REQ.ac)).toBeDefined()
    d = run(d, decide(d, draftId, addId, 'reject', { comment: 'r' }, author, T3))
    expect(entryOf(d, draftId, REQ.ac)).toBeUndefined()
    d = run(d, undecide(d, draftId, it1, T3))
    expect(reviewProgress(d.projectBaselines.find((b) => b.id === draftId)!).decided).toBe(1)
  })

  it('publishing is blocked with open items and needs a comment', () => {
    const { data, draftId, item } = reviewing()
    expect(publishBaseline(data, draftId, 'Rev 2', author)).toMatchObject({ ok: false, issues: [{ code: 'project.error.openItems', params: { count: 4 } }] })
    let d = data
    for (const type of ['added', 'removed'] as const) d = run(d, decide(d, draftId, item(type).id, 'accept', { comment: 'ok' }, author, T3))
    for (const req of [REQ.gen, REQ.ots1]) d = run(d, decide(d, draftId, item('updated', req).id, 'accept', { comment: 'ok' }, author, T3))
    expect(publishBaseline(d, draftId, ' ', author)).toMatchObject({ ok: false, issues: [{ code: 'project.error.commentRequired' }] })
    d = run(d, publishBaseline(d, draftId, 'Rev 2', author, T3))
    const b2 = d.projectBaselines.find((b) => b.id === draftId)!
    expect(b2).toMatchObject({ status: 'published', revisionComment: 'Rev 2', publishedAt: T3, lastChange: T3 })
    expect(b2.entries.map((e) => e.requirementVersionId).sort()).toEqual([RV.gen2, RV.ots3, RV.ac1].sort())
    // Everything is decided: nothing left to report.
    expect(detectChanges(d, b2.projectId)).toEqual([])
    // Published baselines are immutable.
    expect(decide(d, draftId, item('added').id, 'reject', { comment: 'x' }, author)).toMatchObject({ ok: false, issues: [{ code: 'project.error.notDraft' }] })
  })

  it('rejected changes are not reported again, newer versions are', () => {
    const { data, draftId, item, projectId } = reviewing()
    let d = data
    for (const it of d.projectBaselines.find((b) => b.id === draftId)!.items) d = run(d, decide(d, draftId, it.id, 'reject', { comment: 'no' }, author, T3))
    void item
    d = run(d, publishBaseline(d, draftId, 'Rev 2', author, T3))
    expect(detectChanges(d, projectId)).toEqual([])
    // A newer package version that removes another requirement is reported.
    const rev = createPackageRevision(d, TENDER, author, T3)
    if (!rev.ok) throw new Error()
    d = run(d, rev)
    d = run(d, removeNode(d, rev.versionId, [0], T3))
    d = run(d, publishPackageVersion(d, rev.versionId, 'Third', author, T3))
    const changes = detectChanges(d, projectId)
    expect(changes.map((c) => c.type)).toEqual(['removed'])
    void draftPackageVersion
  })

  it('discards a draft baseline', () => {
    const { data, draftId, projectId } = reviewing()
    const d = run(data, discardDraftBaseline(data, draftId))
    expect(draftBaseline(d, projectId)).toBeUndefined()
    expect(discardDraftBaseline(d, latestPublishedBaseline(d, projectId)!.id)).toMatchObject({ ok: false, issues: [{ code: 'project.error.notDraft' }] })
  })

  it('deviations without library changes (deviationOnly), lift and remove', () => {
    const x = inUse()
    // Decide the two direct updates first in a review started from the changes.
    let d = x.data
    const r = startReview(d, x.projectId, author, T1)
    if (!r.ok) throw new Error()
    d = run(d, r)
    expect(addDeviation(d, r.baselineId, REQ.gen, 't', 'c', author)).toMatchObject({ ok: false, issues: [{ code: 'project.error.itemExists' }] })
    const a = addDeviation(d, r.baselineId, REQ.ots2, 'Logs kept 90 days.', 'Agreed with client', author, T2)
    if (!a.ok) throw new Error()
    d = run(d, a)
    expect(entryOf(d, r.baselineId, REQ.ots2)).toMatchObject({ requirementVersionId: RV.remote1, deviation: { text: 'Logs kept 90 days.', comment: 'Agreed with client', at: T2 } })
    d = run(d, removeDeviation(d, r.baselineId, REQ.ots2, T2))
    expect(entryOf(d, r.baselineId, REQ.ots2)?.deviation).toBeUndefined()
    d = run(d, addDeviation(d, r.baselineId, REQ.ots2, 'Logs kept 90 days.', 'Agreed', author, T2))
    for (const it of d.projectBaselines.find((b) => b.id === r.baselineId)!.items)
      if (!it.decision) d = run(d, decide(d, r.baselineId, it.id, 'accept', { comment: 'ok' }, author, T2))
    d = run(d, publishBaseline(d, r.baselineId, 'Rev 2', author, T2))
    // Inherited by the next review; can be lifted with a comment.
    const r3 = startReview(d, x.projectId, author, T3, { allowEmpty: true })
    expect(startReview(d, x.projectId, author, T3).ok).toBe(false)
    if (!r3.ok) throw new Error(JSON.stringify(r3.issues))
    d = run(d, r3)
    expect(entryOf(d, r3.baselineId, REQ.ots2)?.deviation?.text).toBe('Logs kept 90 days.')
    expect(publishBaseline(d, r3.baselineId, 'Nothing', author)).toMatchObject({ ok: false, issues: [{ code: 'project.error.nothingToPublish' }] })
    d = run(d, liftDeviation(d, r3.baselineId, REQ.ots2, 'No longer needed', author, T3))
    expect(entryOf(d, r3.baselineId, REQ.ots2)?.deviation).toBeUndefined()
    d = run(d, publishBaseline(d, r3.baselineId, 'Rev 3', author, T3))
    expect(latestPublishedBaseline(d, x.projectId)?.versionNumber).toBe(3)
  })

  it('adds a package during a review', () => {
    let d = lib()
    const pk = createPackage(d, { code: 'SECOND', name: 'Second' }, author, T0)
    if (!pk.ok) throw new Error()
    d = run(d, pk)
    d = run(d, addRequirementReference(d, pk.versionId, [], RV.other1, T0))
    d = run(d, addRequirementReference(d, pk.versionId, [], RV.ots3, T0))
    d = run(d, publishPackageVersion(d, pk.versionId, 'First', author, T0))
    const x = inUse(d)
    d = x.data
    const r = startReview(d, x.projectId, author, T1)
    if (!r.ok) throw new Error()
    d = run(d, r)
    const add = addPackageToReview(d, r.baselineId, pk.packageId, T2)
    if (!add.ok) throw new Error(JSON.stringify(add.issues))
    expect(add.count).toBe(1) // OTS1 already has an item
    d = run(d, add)
    const draft = d.projectBaselines.find((b) => b.id === r.baselineId)!
    expect(draft.packageVersionIds).toEqual([TENDER_V1, pk.versionId])
    expect(draft.items.find((i) => i.type === 'added')).toMatchObject({ requirementId: REQ.other, toVersionId: RV.other1 })
    expect(entryOf(d, r.baselineId, REQ.ots1)?.sourcePackageVersionIds).toEqual([TENDER_V1, pk.versionId])
    expect(addPackageToReview(d, r.baselineId, pk.packageId).ok).toBe(false)
  })
})

describe('queries', () => {
  it('resolves entries with code, title, version, obligation and sources, and filters them', () => {
    const { data, baselineId } = inUse()
    const rows = resolveEntries(data, data.projectBaselines.find((b) => b.id === baselineId)!)
    expect(rows.map((r) => r.code)).toEqual(['DEMO-GEN-0001', 'DEMO-OTS-0001', 'DEMO-OTS-0002'])
    expect(rows[0]).toMatchObject({ versionNumber: 1, withdrawn: false, sources: [{ code: 'DEMO-TENDER-1', versionNumber: 1 }] })
    expect(filterEntries(rows, 'ots-0002').map((r) => r.code)).toEqual(['DEMO-OTS-0002'])
  })
  it('computeDraftEntries ignores undecided items', () => {
    const { data, baselineId } = inUse()
    const b = data.projectBaselines.find((x) => x.id === baselineId)!
    const out = computeDraftEntries(data, b.entries, [{ id: id('999'), type: 'removed', requirementId: REQ.gen, fromVersionId: RV.gen1 }], b.packageVersionIds)
    expect(out).toEqual(b.entries)
  })
})
