import type { Author, LibraryData, Project, ProjectBaseline } from '../../../src/core/models'

/** Ids in the made-up demo library (tests/fixtures/valid/backup-large.json). */
export const id = (s: string) => `3f0c0000-1a2b-4c3d-8e4f-000000000${s}`
export const PROJECT = id('101')
export const BASELINE_1 = id('102')
export const BASELINE_2 = id('103')
export const TENDER = id('018')
export const TENDER_V1 = id('01a')
export const GEN = id('008')
export const GEN_V1 = id('009')
export const GEN_V2 = id('00a')
export const OTS1 = id('00e')
export const OTS1_V1 = id('00f')
export const OTS2 = id('012')
export const OTS2_V1 = id('013')

const author: Author = { name: 'Per Prosjekt', title: 'Project manager' }

/**
 * Add one project to the demo library: baseline 1 published from Tender v1 (all
 * items accepted, one deviation) and baseline 2 as a draft with one undecided update.
 */
export function withProject(data: LibraryData): LibraryData {
  const project: Project = {
    id: PROJECT,
    code: 'P-2027',
    name: 'New school',
    description: 'Made-up project.',
    createdAt: '2026-11-02T08:00:00Z',
    lastChange: '2026-11-02T08:00:00Z',
  }
  const decided = { decision: 'accept' as const, comment: 'Taken into use', author, decidedAt: '2026-11-02T08:30:00Z' }
  const b1: ProjectBaseline = {
    id: BASELINE_1,
    projectId: PROJECT,
    versionNumber: 1,
    status: 'published',
    packageVersionIds: [TENDER_V1],
    entries: [
      { requirementId: GEN, requirementVersionId: GEN_V1, sourcePackageVersionIds: [TENDER_V1] },
      { requirementId: OTS1, requirementVersionId: OTS1_V1, sourcePackageVersionIds: [TENDER_V1] },
      {
        requirementId: OTS2,
        requirementVersionId: OTS2_V1,
        sourcePackageVersionIds: [TENDER_V1],
        deviation: { text: 'Firewall logs are kept for 90 days.', comment: 'Agreed with the owner', author, at: '2026-11-02T08:40:00Z' },
      },
    ],
    items: [
      { id: id('111'), type: 'added', requirementId: GEN, toVersionId: GEN_V1, ...decided },
      { id: id('112'), type: 'added', requirementId: OTS1, toVersionId: OTS1_V1, ...decided },
      { id: id('113'), type: 'added', requirementId: OTS2, toVersionId: OTS2_V1, ...decided },
    ],
    author,
    revisionComment: 'Baseline for tender',
    createdAt: '2026-11-02T08:00:00Z',
    publishedAt: '2026-11-02T09:00:00Z',
    lastChange: '2026-11-02T09:00:00Z',
  }
  const b2: ProjectBaseline = {
    ...structuredClone(b1),
    id: BASELINE_2,
    versionNumber: 2,
    status: 'draft',
    items: [{ id: id('121'), type: 'updated', requirementId: GEN, fromVersionId: GEN_V1, toVersionId: GEN_V2 }],
    createdAt: '2026-11-03T08:00:00Z',
    lastChange: '2026-11-03T08:00:00Z',
  }
  delete b2.revisionComment
  delete b2.publishedAt
  return { ...structuredClone(data), projects: [project], projectBaselines: [b1, b2] }
}
