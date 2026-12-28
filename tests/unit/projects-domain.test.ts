import { describe, expect, it } from 'vitest'
import { applyChangeSet } from '../../src/core/changeset'
import type { LibraryData } from '../../src/core/models'
import { validateDomain } from '../../src/core/validation/validateDomain'
import { validateImmutability } from '../../src/core/validation/validateImmutability'
import { changeErrors, libraryFrom } from './helpers/fixtures'
import { BASELINE_1, BASELINE_2, GEN, GEN_V2, id, OTS1, PROJECT, TENDER_V1, withProject } from './helpers/projects'

const base = () => withProject(libraryFrom('valid/backup-large.json'))
const errors = (d: LibraryData) => validateDomain(d).filter((i) => i.severity === 'error').map((i) => `${i.path} ${i.code}`)
function mutate(f: (d: LibraryData) => void): LibraryData {
  const d = base()
  f(d)
  return d
}
const NEW_ID = '99999999-9999-4999-8999-999999999999'

describe('project domain checks', () => {
  it('the demo project passes all checks and matches the fixture', () => {
    expect(validateDomain(base())).toEqual([])
    expect(base().projectBaselines).toEqual(libraryFrom('valid/backup-projects.json').projectBaselines)
  })
  it('project codes are unique', () => {
    const d = mutate((d) => d.projects.push({ ...d.projects[0], id: NEW_ID }))
    expect(errors(d)).toContain('/projects/1/code domain.duplicateProjectCode')
  })
  it('baselines reference an existing project', () => {
    const d = mutate((d) => d.projectBaselines.forEach((b) => (b.projectId = NEW_ID)))
    expect(errors(d)).toContain('/projectBaselines/0/projectId domain.unresolvedReference')
  })
  it('baseline numbers are consecutive per project', () => {
    const d = mutate((d) => (d.projectBaselines[1].versionNumber = 3))
    expect(errors(d).some((e) => e.endsWith('domain.versionNotConsecutive'))).toBe(true)
  })
  it('at most one draft baseline per project, and it is the latest', () => {
    const d = mutate((d) => {
      const b3 = { ...structuredClone(d.projectBaselines[1]), id: NEW_ID, versionNumber: 3, items: [] }
      d.projectBaselines.push(b3)
    })
    expect(errors(d)).toContain('/projectBaselines/2/status domain.multipleDrafts')
  })
  it('entries reference published requirement versions of the same requirement', () => {
    const draftAc = id('00d')
    let d = mutate((d) => (d.projectBaselines[1].entries[0].requirementVersionId = draftAc))
    expect(errors(d)).toEqual(
      expect.arrayContaining([
        '/projectBaselines/1/entries/0/requirementVersionId domain.baselineReferencesDraft',
        '/projectBaselines/1/entries/0/requirementVersionId domain.baselineVersionMismatch',
      ]),
    )
    d = mutate((d) => (d.projectBaselines[1].entries[0].requirementVersionId = NEW_ID))
    expect(errors(d)).toContain('/projectBaselines/1/entries/0/requirementVersionId domain.unresolvedReference')
    d = mutate((d) => (d.projectBaselines[1].entries[0].requirementId = NEW_ID))
    expect(errors(d)).toContain('/projectBaselines/1/entries/0/requirementId domain.unresolvedReference')
  })
  it('one entry per requirement', () => {
    const d = mutate((d) => d.projectBaselines[1].entries.push(structuredClone(d.projectBaselines[1].entries[0])))
    expect(errors(d)).toContain('/projectBaselines/1/entries/3/requirementId domain.duplicateBaselineEntry')
  })
  it('packageVersionIds reference published package versions', () => {
    const draftPv = id('01b')
    let d = mutate((d) => (d.projectBaselines[1].packageVersionIds = [draftPv]))
    expect(errors(d)).toContain('/projectBaselines/1/packageVersionIds/0 domain.baselineReferencesDraftPackage')
    d = mutate((d) => (d.projectBaselines[1].packageVersionIds = [NEW_ID]))
    expect(errors(d)).toContain('/projectBaselines/1/packageVersionIds/0 domain.unresolvedReference')
  })
  it('review items reference existing requirements and versions', () => {
    let d = mutate((d) => (d.projectBaselines[1].items[0].requirementId = NEW_ID))
    expect(errors(d)).toContain('/projectBaselines/1/items/0/requirementId domain.unresolvedReference')
    d = mutate((d) => (d.projectBaselines[1].items[0].toVersionId = NEW_ID))
    expect(errors(d)).toContain('/projectBaselines/1/items/0/toVersionId domain.unresolvedReference')
  })
  it('a published baseline has no undecided items', () => {
    const d = mutate((d) => delete d.projectBaselines[0].items[0].decision)
    expect(errors(d)).toContain('/projectBaselines/0/items/0/decision domain.undecidedReviewItem')
    // A draft may have undecided items
    expect(errors(base())).toEqual([])
  })
  it('decisions need a comment; a deviation needs a deviation text', () => {
    let d = mutate((d) => Object.assign(d.projectBaselines[1].items[0], { decision: 'accept', author: { title: 'PM' }, decidedAt: '2026-11-03T08:10:00Z', comment: ' ' }))
    expect(errors(d)).toContain('/projectBaselines/1/items/0/comment domain.decisionCommentMissing')
    d = mutate((d) => Object.assign(d.projectBaselines[1].items[0], { decision: 'deviation', author: { title: 'PM' }, decidedAt: '2026-11-03T08:10:00Z', comment: 'Keep' }))
    expect(errors(d)).toContain('/projectBaselines/1/items/0/deviationText domain.deviationTextMissing')
  })
  it('a published baseline needs a revision comment and lastChange = publishedAt', () => {
    let d = mutate((d) => (d.projectBaselines[0].revisionComment = ' '))
    expect(errors(d).some((e) => e.startsWith('/projectBaselines/0') && e.endsWith('domain.revisionCommentMissing'))).toBe(true)
    d = mutate((d) => (d.projectBaselines[0].lastChange = '2026-11-02T10:00:00Z'))
    expect(errors(d).some((e) => e.startsWith('/projectBaselines/0') && e.endsWith('domain.lastChangeMismatch'))).toBe(true)
  })
})

describe('project immutability', () => {
  const data = base()
  const codes = (after: LibraryData) => validateImmutability(data, after).map((i) => i.code)
  it('published baselines can never be changed or deleted', () => {
    const b1 = data.projectBaselines.find((b) => b.id === BASELINE_1)!
    expect(codes(applyChangeSet(data, { upsert: { projectBaselines: [{ ...b1, revisionComment: 'changed' }] } }))).toEqual(['domain.historyChanged'])
    expect(codes(applyChangeSet(data, { delete: { projectBaselines: [BASELINE_1] } }))).toEqual(['domain.historyDeleted'])
  })
  it('draft baselines can be edited and deleted', () => {
    const b2 = data.projectBaselines.find((b) => b.id === BASELINE_2)!
    const edited = { ...b2, entries: b2.entries.map((e) => (e.requirementId === GEN ? { ...e, requirementVersionId: GEN_V2 } : e)) }
    expect(codes(applyChangeSet(data, { upsert: { projectBaselines: [edited] } }))).toEqual([])
    expect(codes(applyChangeSet(data, { delete: { projectBaselines: [BASELINE_2] } }))).toEqual([])
  })
  it('a package version used by a published baseline can never be deleted', () => {
    const issues = validateImmutability(data, applyChangeSet(data, { delete: { packageVersions: [TENDER_V1] } }))
    expect(issues).toEqual([expect.objectContaining({ code: 'domain.packageVersionInUse', params: { id: TENDER_V1, project: 'P-2027', baseline: 1 } })])
  })
  it('in-app writes go through the same checks', () => {
    expect(changeErrors(data, { delete: { projectBaselines: [BASELINE_1] } }).map((i) => i.code)).toContain('domain.historyDeleted')
    const p = data.projects.find((x) => x.id === PROJECT)!
    expect(changeErrors(data, { upsert: { projects: [{ ...p, name: 'Renamed school', lastChange: '2026-11-04T08:00:00Z' }] } })).toEqual([])
    expect(changeErrors(data, { upsert: { projects: [{ ...p, code: 'bad code' }] } }).length).toBeGreaterThan(0)
    void OTS1
  })
})
