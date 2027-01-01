import { describe, expect, it } from 'vitest'
import { applyChangeSet } from '../../src/core/changeset'
import type { Author, LibraryData, PackageVersion, RequirementVersion } from '../../src/core/models'
import { validateDomain } from '../../src/core/validation/validateDomain'
import {
  addableRequirements,
  addRequirementReference,
  addRequirementReferences,
  addSection,
  createPackageRevision,
  editDraft,
  createPackage,
  draftPackageVersion,
  findOutdatedReferences,
  latestPackageVersion,
  publishPackageVersion,
  moveNode,
  moveNodeTo,
  packageVersionsOf,
  referencedVersionIds,
  removeNode,
  renameSection,
  resolveReference,
  sectionTargets,
  updateAllReferences,
  updateReference,
  currentPublishedVersion,
  comparePackageVersions,
  discardPackageDraft,
  latestPublishedPackageVersion,
  packageVersionUsage,
  publishedPackageVersions,
  type CommandResult,
} from '../../src/modules/packages'
import { withProject } from './helpers/projects'
import type { ChangeSet } from '../../src/storage/repository'
import { changeErrors, libraryFrom } from './helpers/fixtures'

const id = (n: string) => `3f0c0000-1a2b-4c3d-8e4f-000000000${n}`
const REQ = { gen: id('008'), ac: id('00b'), ots1: id('00e'), ots2: id('012'), other: id('016'), draftOnly: id('014') }
const RV = { gen1: id('009'), gen2: id('00a'), ac1: id('00c'), acDraft: id('00d'), ots1: id('00f'), ots2: id('010'), ots3: id('011'), remote1: id('013'), other1: id('017'), draftOnly: id('015') }
const TENDER = id('018')
const TENDER_V1 = id('01a')
const TENDER_V2 = id('01b')
const author: Author = { name: 'Kari Tester', title: 'Engineer' }
const NOW = '2026-12-27T20:00:00Z'
const LATER = '2026-12-27T21:00:00Z'

const large = () => libraryFrom('valid/backup-large.json')

/** Apply a successful command like LibraryProvider.apply() does (validateChange). */
function run<T>(data: LibraryData, r: CommandResult<T>): LibraryData {
  if (!r.ok) throw new Error('command failed: ' + JSON.stringify(r.issues))
  expect(changeErrors(data, r.changes)).toEqual([])
  return applyChangeSet(data, r.changes)
}
const codes = (r: CommandResult<unknown>) => (r.ok ? [] : r.issues.map((i) => i.code))

/** Fresh package with an empty draft. */
function withNewPackage(data = large()) {
  const r = createPackage(data, { code: 'NEW-1', name: '  New   package ', description: '  ' }, author, NOW)
  if (!r.ok) throw new Error('create failed')
  return { data: run(data, r), packageId: r.packageId, versionId: r.versionId }
}

function publishNewVersion(data: LibraryData, requirementId: string, at = LATER): { data: LibraryData; version: RequirementVersion } {
  const cur = currentPublishedVersion(data, requirementId)!
  const max = Math.max(...data.requirementVersions.filter((v) => v.requirementId === requirementId).map((v) => v.versionNumber))
  // Discard an existing draft first so the new published version is the latest.
  const drafts = data.requirementVersions.filter((v) => v.requirementId === requirementId && v.status === 'draft')
  const version: RequirementVersion = {
    ...cur,
    id: crypto.randomUUID(),
    versionNumber: drafts.length ? max : max + 1,
    title: cur.title + ' (revised)',
    revisionComment: 'Revised',
    createdAt: at,
    publishedAt: at,
    lastChange: at,
  }
  const changes: ChangeSet = { upsert: { requirementVersions: [version] }, delete: { requirementVersions: drafts.map((d) => d.id) } }
  const next = applyChangeSet(data, changes)
  expect(validateDomain(next).filter((i) => i.severity === 'error')).toEqual([])
  return { data: next, version }
}

function withdraw(data: LibraryData, requirementId: string): LibraryData {
  const req = data.requirements.find((r) => r.id === requirementId)!
  const events = [...(req.lifecycle ?? []), { status: 'withdrawn' as const, comment: 'Obsolete', author, at: LATER }]
  return applyChangeSet(data, { upsert: { requirements: [{ ...req, lifecycle: events, lastChange: LATER }] } })
}

const pv = (data: LibraryData, versionId: string) => data.packageVersions.find((v) => v.id === versionId)!

describe('createPackage', () => {
  it('creates a package with an empty draft version 1', () => {
    const { data, packageId, versionId } = withNewPackage()
    const pkg = data.packages.find((p) => p.id === packageId)!
    expect(pkg).toEqual({ id: packageId, code: 'NEW-1', name: 'New package', createdAt: NOW, lastChange: NOW })
    expect(packageVersionsOf(data, packageId)).toEqual([
      { id: versionId, packageId, versionNumber: 1, status: 'draft', items: [], author, createdAt: NOW, lastChange: NOW },
    ])
  })

  it('keeps a non-empty description', () => {
    const r = createPackage(large(), { code: 'X', name: 'X', description: ' Line 1\nLine 2 ' }, author, NOW)
    expect(r.ok && r.changes.upsert?.packages?.[0].description).toBe('Line 1\nLine 2')
  })

  it('rejects invalid and duplicate codes and empty names', () => {
    const data = large()
    expect(codes(createPackage(data, { code: 'lower', name: 'x' }, author))).toEqual(['pkg.error.invalidCode'])
    expect(codes(createPackage(data, { code: '-A', name: 'x' }, author))).toEqual(['pkg.error.invalidCode'])
    expect(codes(createPackage(data, { code: '_A', name: 'x' }, author))).toEqual(['pkg.error.invalidCode'])
    expect(codes(createPackage(data, { code: 'A B', name: 'x' }, author))).toEqual(['pkg.error.invalidCode'])
    expect(codes(createPackage(data, { code: 'ANBUD_2027-01', name: 'x' }, author))).toEqual([])
    expect(codes(createPackage(data, { code: 'DEMO-TENDER-1', name: 'x' }, author))).toEqual(['pkg.error.codeTaken'])
    expect(codes(createPackage(data, { code: 'OK', name: '   ' }, author))).toEqual(['pkg.error.nameRequired'])
  })
})

describe('editing drafts', () => {
  it('adds sections and references, nested up to depth 3', () => {
    let { data, versionId } = withNewPackage()
    data = run(data, addSection(data, versionId, [], 'General', NOW))
    data = run(data, addSection(data, versionId, [0], 'Level 2', NOW))
    data = run(data, addSection(data, versionId, [0, 0], 'Level 3', NOW))
    expect(codes(addSection(data, versionId, [0, 0, 0], 'Level 4'))).toEqual(['pkg.error.tooDeep'])
    data = run(data, addRequirementReference(data, versionId, [0, 0, 0], RV.gen2, NOW))
    data = run(data, addRequirementReference(data, versionId, [], RV.ots3, NOW))
    expect(pv(data, versionId).items).toEqual([
      {
        kind: 'section',
        title: 'General',
        children: [{ kind: 'section', title: 'Level 2', children: [{ kind: 'section', title: 'Level 3', children: [{ kind: 'requirement', requirementVersionId: RV.gen2 }] }] }],
      },
      { kind: 'requirement', requirementVersionId: RV.ots3 },
    ])
    expect(sectionTargets(pv(data, versionId)).map((t) => t.title ?? '(top)')).toEqual(['(top)', 'General', 'Level 2', 'Level 3'])
  })

  it('validates section titles and paths', () => {
    const { data, versionId } = withNewPackage()
    expect(codes(addSection(data, versionId, [], ' \n '))).toEqual(['pkg.error.titleRequired'])
    expect(codes(addSection(data, versionId, [4], 'x'))).toEqual(['pkg.error.invalidPath'])
    const d2 = run(data, addSection(data, versionId, [], 'Old'))
    const d3 = run(d2, renameSection(d2, versionId, [0], ' New\ttitle '))
    expect(pv(d3, versionId).items[0]).toMatchObject({ title: 'New title' })
  })

  it('references only published versions', () => {
    const { data, versionId } = withNewPackage()
    expect(codes(addRequirementReference(data, versionId, [], RV.acDraft))).toEqual(['pkg.error.notPublished'])
    expect(codes(addRequirementReference(data, versionId, [], RV.draftOnly))).toEqual(['pkg.error.notPublished'])
    expect(codes(addRequirementReference(data, versionId, [], id('fff')))).toEqual(['pkg.error.notFound'])
    // A draft package may hold a draft reference (e.g. from import), but a published one may not
    const draft: ChangeSet = { upsert: { packageVersions: [{ ...pv(data, versionId), items: [{ kind: 'requirement', requirementVersionId: RV.acDraft }] }] } }
    expect(changeErrors(data, draft).map((i) => i.code)).not.toContain('domain.packageReferencesDraft')
    const withDraft = applyChangeSet(data, draft)
    expect(codes(publishPackageVersion(withDraft, versionId, 'Ny', author, LATER))).toEqual(['pkg.error.draftRequirements'])
  })

  it('allows a requirement version at most once (and a requirement only once)', () => {
    let { data, versionId } = withNewPackage()
    data = run(data, addSection(data, versionId, [], 'S'))
    data = run(data, addRequirementReference(data, versionId, [0], RV.gen2))
    expect(codes(addRequirementReference(data, versionId, [], RV.gen2))).toEqual(['pkg.error.duplicate'])
    expect(codes(addRequirementReference(data, versionId, [], RV.gen1))).toEqual(['pkg.error.requirementAlreadyInPackage'])
    const dup: ChangeSet = {
      upsert: { packageVersions: [{ ...pv(data, versionId), items: [...pv(data, versionId).items, { kind: 'requirement', requirementVersionId: RV.gen2 }] }] },
    }
    expect(changeErrors(data, dup).map((i) => i.code)).toContain('domain.duplicatePackageEntry')
  })

  it('does not add withdrawn requirements, but keeps existing references valid', () => {
    let { data, versionId } = withNewPackage()
    data = run(data, addRequirementReference(data, versionId, [], RV.ots3))
    data = withdraw(data, REQ.ots1)
    data = withdraw(data, REQ.gen)
    expect(codes(addRequirementReference(data, versionId, [], RV.gen2))).toEqual(['pkg.error.withdrawn'])
    expect(validateDomain(data).filter((i) => i.severity === 'error')).toEqual([])
    expect(resolveReference(data, RV.ots3).withdrawn).toBe(true)
    // Lock still works with the withdrawn reference
    data = run(data, publishPackageVersion(data, versionId, 'Issued', author, LATER))
    expect(addableRequirements(data, undefined).map((a) => a.requirement.code)).not.toContain('DEMO-GEN-0001')
  })

  it('reorders within a parent and moves between sections', () => {
    let { data, versionId } = withNewPackage()
    data = run(data, addSection(data, versionId, [], 'A'))
    data = run(data, addSection(data, versionId, [], 'B'))
    data = run(data, addRequirementReference(data, versionId, [0], RV.gen2))
    data = run(data, addRequirementReference(data, versionId, [0], RV.ots3))
    data = run(data, moveNode(data, versionId, [0, 1], 'up'))
    expect(referencedVersionIds(pv(data, versionId))).toEqual([RV.ots3, RV.gen2])
    expect(codes(moveNode(data, versionId, [0, 0], 'up'))).toEqual(['pkg.error.cannotMove'])
    expect(codes(moveNode(data, versionId, [1], 'down'))).toEqual(['pkg.error.cannotMove'])
    data = run(data, moveNodeTo(data, versionId, [0, 0], [1]))
    expect(pv(data, versionId).items).toEqual([
      { kind: 'section', title: 'A', children: [{ kind: 'requirement', requirementVersionId: RV.gen2 }] },
      { kind: 'section', title: 'B', children: [{ kind: 'requirement', requirementVersionId: RV.ots3 }] },
    ])
    data = run(data, moveNode(data, versionId, [1], 'up'))
    expect(pv(data, versionId).items.map((n) => (n.kind === 'section' ? n.title : ''))).toEqual(['B', 'A'])
    // A section cannot move into itself, and moves respect the depth limit
    expect(codes(moveNodeTo(data, versionId, [0], [0]))).toEqual(['pkg.error.cannotMove'])
    data = run(data, addSection(data, versionId, [1], 'A2'))
    data = run(data, addSection(data, versionId, [1, 1], 'A3'))
    expect(codes(moveNodeTo(data, versionId, [1], [0]))).toEqual(['pkg.error.tooDeep'])
    data = run(data, moveNodeTo(data, versionId, [0, 0], []))
    expect(pv(data, versionId).items).toHaveLength(3)
    data = run(data, removeNode(data, versionId, [1]))
    expect(referencedVersionIds(pv(data, versionId))).toEqual([RV.ots3])
    expect(codes(removeNode(data, versionId, [9]))).toEqual(['pkg.error.invalidPath'])
  })

  it('edits only drafts', () => {
    const data = large()
    expect(codes(addSection(data, TENDER_V1, [], 'x'))).toEqual(['pkg.error.notDraft'])
    expect(codes(removeNode(data, TENDER_V1, [0]))).toEqual(['pkg.error.notDraft'])
    expect(codes(moveNode(data, TENDER_V1, [1], 'up'))).toEqual(['pkg.error.notDraft'])
    expect(codes(updateAllReferences(data, TENDER_V1))).toEqual(['pkg.error.notDraft'])
    expect(codes(publishPackageVersion(data, TENDER_V1, 'again', author))).toEqual(['pkg.error.notDraft'])
    expect(codes(addSection(data, id('fff'), [], 'x'))).toEqual(['pkg.error.notFound'])
  })

  it('updates the draft and package lastChange', () => {
    const { data, versionId, packageId } = withNewPackage()
    const next = run(data, addSection(data, versionId, [], 'S', LATER))
    expect(pv(next, versionId).lastChange).toBe(LATER)
    expect(next.packages.find((p) => p.id === packageId)!.lastChange).toBe(LATER)
  })
})

describe('publishPackageVersion', () => {
  it('requires a non-empty comment and content', () => {
    let { data, versionId } = withNewPackage()
    expect(codes(publishPackageVersion(data, versionId, 'x', author))).toEqual(['pkg.error.emptyPackage'])
    data = run(data, addRequirementReference(data, versionId, [], RV.gen2))
    expect(codes(publishPackageVersion(data, versionId, '  \n ', author))).toEqual(['pkg.error.commentRequired'])
  })

  it('sets status, comment, author, publishedAt and lastChange', () => {
    let { data, versionId } = withNewPackage()
    data = run(data, addRequirementReference(data, versionId, [], RV.gen2))
    const locker: Author = { title: 'Approver' }
    data = run(data, publishPackageVersion(data, versionId, ' Issued for tender ', locker, LATER))
    expect(pv(data, versionId)).toMatchObject({ status: 'published', revisionComment: 'Issued for tender', author: locker, publishedAt: LATER, lastChange: LATER, createdAt: NOW })
  })

  it('a published version is immutable: changes and deletion are rejected', () => {
    const data = large()
    const published = pv(data, TENDER_V1)
    const changed: PackageVersion = { ...published, items: [] }
    const codes = (c: ChangeSet) => changeErrors(data, c).map((i) => i.code)
    expect(codes({ upsert: { packageVersions: [changed] } })).toEqual(['domain.historyChanged'])
    const { publishedAt: _l, ...unpublished } = published
    expect(codes({ upsert: { packageVersions: [{ ...unpublished, status: 'draft' }] } })).toEqual(['domain.historyChanged'])
    expect(codes({ delete: { packageVersions: [TENDER_V1] } })).toEqual(['domain.historyDeleted'])
    // Re-saving identical content is fine
    expect(codes({ upsert: { packageVersions: [structuredClone(published)] } })).toEqual([])
  })

  it('a published package does not change when requirements get new revisions', () => {
    let { data, versionId } = withNewPackage()
    data = run(data, addRequirementReference(data, versionId, [], RV.gen2))
    data = run(data, publishPackageVersion(data, versionId, 'Issued', author, NOW))
    const before = structuredClone(pv(data, versionId))
    const { data: after, version } = publishNewVersion(data, REQ.gen)
    expect(pv(after, versionId)).toEqual(before)
    expect(findOutdatedReferences(after, pv(after, versionId))).toEqual([{ path: [0], from: expect.objectContaining({ id: RV.gen2 }), to: version }])
    expect(resolveReference(after, RV.gen2)).toMatchObject({ code: 'DEMO-GEN-0001', versionNumber: 2, newerVersion: version })
  })
})

describe('createPackageRevision', () => {
  it('copies the latest published version as the next draft', () => {
    let { data, versionId, packageId } = withNewPackage()
    data = run(data, addSection(data, versionId, [], 'S'))
    data = run(data, addRequirementReference(data, versionId, [0], RV.gen1))
    data = run(data, publishPackageVersion(data, versionId, 'Issued', author, NOW))
    const r = createPackageRevision(data, packageId, { title: 'Other' }, LATER)
    data = run(data, r)
    const draft = draftPackageVersion(data, packageId)!
    expect(r.ok && draft.id).toBe(r.ok && r.versionId)
    expect(draft).toMatchObject({ versionNumber: 2, status: 'draft', items: pv(data, versionId).items, author: { title: 'Other' }, createdAt: LATER })
    expect(draft).not.toHaveProperty('revisionComment')
    expect(draft).not.toHaveProperty('publishedAt')
    expect(latestPackageVersion(data, packageId)!.id).toBe(draft.id)
  })

  it('allows only one draft per package and requires a published version', () => {
    const data = large()
    expect(codes(createPackageRevision(data, TENDER, author))).toEqual(['pkg.error.draftExists'])
    const { data: d2, packageId } = withNewPackage(data)
    expect(codes(createPackageRevision(d2, packageId, author))).toEqual(['pkg.error.draftExists'])
    const d3 = applyChangeSet(data, { delete: { packageVersions: [TENDER_V2] } })
    expect(codes(createPackageRevision(d3, id('019'), author))).toEqual(['pkg.error.noPublishedVersion'])
    expect(codes(createPackageRevision(d3, id('fff'), author))).toEqual(['pkg.error.notFound'])
    // A second draft is also rejected by the domain check behind apply()
    const second: PackageVersion = { ...pv(data, TENDER_V2), id: crypto.randomUUID(), versionNumber: 3 }
    expect(changeErrors(data, { upsert: { packageVersions: [second] } }).map((i) => i.code)).toContain('domain.multipleDrafts')
  })
})

describe('outdated references', () => {
  /** Tender v1 (published) references GEN v1, OTS-0001 v1 and OTS-0002 v1. */
  function newTenderDraft() {
    let data = applyChangeSet(large(), { delete: { packageVersions: [TENDER_V2] } })
    const r = createPackageRevision(data, TENDER, author, NOW)
    data = run(data, r)
    return { data, versionId: r.ok ? r.versionId : '' }
  }

  it('detects references with a newer published version', () => {
    const data = large()
    const out = findOutdatedReferences(data, pv(data, TENDER_V1))
    expect(out.map((o) => [o.path, o.from.id, o.to.id])).toEqual([
      [[0, 0], RV.gen1, RV.gen2],
      [[1, 0, 0, 0], RV.ots1, RV.ots3],
    ])
    // A draft newer version does not count
    expect(findOutdatedReferences(data, pv(data, TENDER_V2))).toEqual([])
  })

  it('updates one reference', () => {
    let { data, versionId } = newTenderDraft()
    data = run(data, updateReference(data, versionId, [0, 0], LATER))
    expect(referencedVersionIds(pv(data, versionId))).toEqual([RV.gen2, RV.ots1, RV.remote1])
    expect(codes(updateReference(data, versionId, [0, 0]))).toEqual(['pkg.error.notOutdated'])
    expect(codes(updateReference(data, versionId, [0]))).toEqual(['pkg.error.invalidPath'])
    // The published source version is unchanged
    expect(referencedVersionIds(pv(data, TENDER_V1))).toEqual([RV.gen1, RV.ots1, RV.remote1])
  })

  it('updates all and reports the count', () => {
    let { data, versionId } = newTenderDraft()
    const r = updateAllReferences(data, versionId, LATER)
    expect(r.ok && r.count).toBe(2)
    data = run(data, r)
    expect(referencedVersionIds(pv(data, versionId))).toEqual([RV.gen2, RV.ots3, RV.remote1])
    expect(findOutdatedReferences(data, pv(data, versionId))).toEqual([])
    expect(codes(updateAllReferences(data, versionId))).toEqual(['pkg.error.notOutdated'])
  })
})

describe('createPackage from another version', () => {
  it('copies sections and exact references into a new draft version 1 with no link to the source', () => {
    const data = large()
    const source = pv(data, TENDER_V1)
    const r = createPackage(data, { code: 'COPY-1', name: 'Copy', fromVersionId: TENDER_V1 }, author, NOW)
    const after = run(data, r)
    const copy = r.ok ? pv(after, r.versionId) : undefined
    expect(copy).toMatchObject({ versionNumber: 1, status: 'draft', items: source.items })
    expect(copy!.packageId).not.toBe(source.packageId)
    expect(copy!.items).not.toBe(source.items)
    expect(pv(after, TENDER_V1)).toEqual(source)
    expect(validateDomain(after)).toEqual([])
  })
  it('refuses an unknown source version', () => {
    expect(codes(createPackage(large(), { code: 'COPY-2', name: 'Copy', fromVersionId: id('fff') }, author, NOW))).toEqual(['pkg.error.notFound'])
  })
})

describe('addableRequirements', () => {
  it('lists current published, non-withdrawn requirements not yet in the package, with search', () => {
    const data = large()
    const all = addableRequirements(data, undefined)
    expect(all.map((a) => [a.requirement.code, a.version.versionNumber])).toEqual([
      ['DEMO-AC-0001', 1],
      ['DEMO-GEN-0001', 2],
      ['DEMO-OTS-0001', 3],
      ['DEMO-OTS-0002', 1],
      ['OTHER-SEC-0007', 1],
    ])
    expect(addableRequirements(data, pv(data, TENDER_V2)).map((a) => a.requirement.code)).toEqual(['DEMO-OTS-0002', 'OTHER-SEC-0007'])
    expect(addableRequirements(data, undefined, 'segmented').map((a) => a.requirement.code)).toEqual(['DEMO-OTS-0001'])
    expect(addableRequirements(data, undefined, 'demo-ac').map((a) => a.requirement.code)).toEqual(['DEMO-AC-0001'])
  })
  it('filters by primary subject area and by category', () => {
    const data = large()
    const cat = (name: string) => data.categories.find((c) => c.name === name)!.id
    const area = (r: ReturnType<typeof addableRequirements>) => r.map((a) => a.requirement.code)
    expect(area(addableRequirements(data, undefined, '', { areaId: cat('OT security') }))).toEqual(['DEMO-OTS-0001', 'DEMO-OTS-0002', 'OTHER-SEC-0007'])
    expect(area(addableRequirements(data, undefined, '', { categoryId: cat('Firewalls') }))).toEqual(['DEMO-OTS-0001'])
    expect(area(addableRequirements(data, undefined, 'segmented', { areaId: cat('Access control') }))).toEqual([])
  })
})

describe('addRequirementReferences', () => {
  it('adds several requirements to one section in the given order as one edit', () => {
    const { data, versionId } = withNewPackage()
    const s = run(data, addSection(data, versionId, [], 'Security', NOW))
    const ids = addableRequirements(s, undefined, '', { areaId: s.categories.find((c) => c.name === 'OT security')!.id }).map((a) => a.version.id).reverse()
    const after = run(s, addRequirementReferences(s, versionId, [0], ids, LATER))
    const section = pv(after, versionId).items[0]
    expect(section.kind === 'section' && section.children.map((n) => n.kind === 'requirement' && n.requirementVersionId)).toEqual(ids)
    expect(validateDomain(after)).toEqual([])
  })
  it('is all or nothing: one duplicate, withdrawn or draft reference rejects the batch', () => {
    const { data, versionId } = withNewPackage()
    const ok = addableRequirements(data, undefined).map((a) => a.version.id)
    const once = run(data, addRequirementReference(data, versionId, [], ok[0], NOW))
    expect(codes(addRequirementReferences(once, versionId, [], [ok[1], ok[0]]))).toEqual(['pkg.error.duplicate'])
    expect(codes(addRequirementReferences(data, versionId, [], [ok[0], ok[0]]))).toEqual(['pkg.error.duplicate'])
    expect(codes(addRequirementReferences(data, versionId, [], [ok[0], RV.draftOnly]))).toEqual(['pkg.error.notPublished'])
    expect(codes(addRequirementReferences(data, versionId, [], []))).toEqual(['pkg.error.nothingSelected'])
    expect(pv(once, versionId).items).toHaveLength(1)
  })
})

describe('discardPackageDraft', () => {
  it('deletes the draft and the package shows the latest published version again', () => {
    let data = large()
    data = run(data, discardPackageDraft(data, TENDER, LATER))
    expect(draftPackageVersion(data, TENDER)).toBeUndefined()
    expect(latestPackageVersion(data, TENDER)!.id).toBe(TENDER_V1)
    expect(data.packages.find((p) => p.id === TENDER)!.lastChange).toBe(LATER)
    expect(validateDomain(data)).toEqual([])
    // A revision can be created again with the same number
    const r = createPackageRevision(data, TENDER, author, LATER)
    expect(r.ok && pv(run(data, r), r.versionId).versionNumber).toBe(2)
  })
  it('refuses without a draft, without a published version and for unknown packages', () => {
    const data = large()
    const after = run(data, discardPackageDraft(data, TENDER))
    expect(codes(discardPackageDraft(after, TENDER))).toEqual(['pkg.error.noDraft'])
    const fresh = withNewPackage()
    expect(codes(discardPackageDraft(fresh.data, fresh.packageId))).toEqual(['pkg.error.noPublishedVersion'])
    expect(codes(discardPackageDraft(data, id('fff')))).toEqual(['pkg.error.notFound'])
  })
})

describe('comparePackageVersions', () => {
  it('lists added, removed and updated requirements regardless of sections', () => {
    const data = large()
    const diff = comparePackageVersions(data, pv(data, TENDER_V1), pv(data, TENDER_V2))
    expect(diff.added).toEqual([{ requirementId: REQ.ac, toVersionId: RV.ac1 }])
    expect(diff.removed).toEqual([{ requirementId: REQ.ots2, fromVersionId: RV.remote1 }])
    expect(diff.updated).toEqual([
      { requirementId: REQ.ots1, fromVersionId: RV.ots1, toVersionId: RV.ots3 },
      { requirementId: REQ.gen, fromVersionId: RV.gen1, toVersionId: RV.gen2 },
    ])
    const back = comparePackageVersions(data, pv(data, TENDER_V2), pv(data, TENDER_V1))
    expect([back.added.length, back.removed.length, back.updated.length]).toEqual([1, 1, 2])
    expect(comparePackageVersions(data, pv(data, TENDER_V1), pv(data, TENDER_V1))).toEqual({ added: [], removed: [], updated: [] })
  })
})

describe('published package version queries', () => {
  it('latest and all published versions', () => {
    const data = large()
    expect(latestPublishedPackageVersion(data, TENDER)!.id).toBe(TENDER_V1)
    expect(latestPublishedPackageVersion(data, id('019'))).toBeUndefined()
    expect(publishedPackageVersions(data, TENDER).map((v) => v.id)).toEqual([TENDER_V1])
  })
  it('packageVersionUsage lists published baselines that use a version', () => {
    const data = withProject(large())
    expect(packageVersionUsage(data, TENDER_V1)).toEqual([
      { projectId: data.projects[0].id, projectCode: 'P-2027', baselineId: data.projectBaselines[0].id, baselineNumber: 1 },
    ])
    expect(packageVersionUsage(data, TENDER_V2)).toEqual([])
    expect(packageVersionUsage(large(), TENDER_V1)).toEqual([])
  })
})

describe('responsible unit (1.5)', () => {
  it('is set and cleared on a draft, refused on a published version and copied into a revision', () => {
    const { data, versionId } = withNewPackage()
    const set = run(data, editDraft(data, versionId, { type: 'setResponsibleUnit', value: '  Etat for   bygg ' }, LATER))
    expect(set.packageVersions.find((v) => v.id === versionId)?.responsibleUnit).toBe('Etat for bygg')
    const cleared = run(set, editDraft(set, versionId, { type: 'setResponsibleUnit', value: ' ' }, LATER))
    expect(cleared.packageVersions.find((v) => v.id === versionId)).not.toHaveProperty('responsibleUnit')

    const published = data.packageVersions.find((v) => v.status === 'published')!
    expect(codes(editDraft(data, published.id, { type: 'setResponsibleUnit', value: 'IKT' }))).toEqual(['pkg.error.notDraft'])
    const base = data.packageVersions.filter((v) => v.packageId === published.packageId)
    const noDraft = applyChangeSet(data, {
      upsert: { packageVersions: base.filter((v) => v.status === 'published').map((v) => ({ ...v, responsibleUnit: 'IKT' })) },
      delete: { packageVersions: base.filter((v) => v.status === 'draft').map((v) => v.id) },
    })
    const r = createPackageRevision(noDraft, published.packageId, author, LATER)
    if (!r.ok) throw new Error(JSON.stringify(r.issues))
    expect(applyChangeSet(noDraft, r.changes).packageVersions.find((v) => v.id === r.versionId)?.responsibleUnit).toBe('IKT')
  })
})
