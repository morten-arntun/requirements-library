import { describe, expect, it } from 'vitest'
import type { LibraryData, PackageNode } from '../../src/core/models'
import { validateDomain } from '../../src/core/validation/validateDomain'
import { validateHistory, validateLimits } from '../../src/core/validation/validateHistory'
import { parseCode, validateReferences } from '../../src/core/validation/validateReferences'
import { issueMessageKey } from '../../src/core/validation/issues'
import { config } from '../../src/config.generated'
import { libraryFrom } from './helpers/fixtures'

const CAT = '0b9e7c2a-6f4d-4f43-9d5e-2a1c3b4d5e6f'
const SUB = '1c2d3e4f-5a6b-4c7d-8e9f-a0b1c2d3e4f5'
const V1 = 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d'
const V2 = 'b2c3d4e5-f6a7-4b8c-9d0e-1f2a3b4c5d6e'
const NEW_ID = '99999999-9999-4999-8999-999999999999'

/** Error issues as "path code" strings. */
const errors = (data: LibraryData) =>
  validateDomain(data)
    .filter((i) => i.severity === 'error')
    .map((i) => `${i.path} ${i.code}`)
const warnings = (data: LibraryData) =>
  validateDomain(data)
    .filter((i) => i.severity === 'warning')
    .map((i) => `${i.path} ${i.code}`)

function mutate(f: (d: LibraryData) => void): LibraryData {
  const d = libraryFrom()
  f(d)
  return d
}

describe('valid fixtures pass all domain checks', () => {
  for (const f of ['valid/backup-full.json', 'valid/backup-minimal.json', 'valid/sharing-redacted.json', 'valid/backup-large.json', 'valid/backup-projects.json']) {
    it(f, () => expect(validateDomain(libraryFrom(f))).toEqual([]))
  }
})

describe('1. unique IDs', () => {
  it('rejects the same ID in two collections', () => {
    const d = mutate((d) => (d.relations[0].id = d.packages[0].id))
    expect(errors(d)).toContain('/relations/0/id domain.duplicateId')
  })
  it('rejects an object reusing the library ID', () => {
    const d = mutate((d) => (d.packages[0].id = d.library.id))
    expect(errors(d)).toContain('/packages/0/id domain.duplicateId')
  })
  it('includes the first occurrence in params', () => {
    const d = mutate((d) => (d.relations[0].id = d.packages[0].id))
    expect(validateReferences(d)[0].params.firstPath).toBe('/packages/0/id')
  })
})

describe('2. references resolve', () => {
  const cases: [string, (d: LibraryData) => void, string][] = [
    ['parentId', (d) => (d.categories[1].parentId = NEW_ID), '/categories/1/parentId'],
    ['primarySubjectAreaId', (d) => (d.requirements[0].primarySubjectAreaId = NEW_ID), '/requirements/0/primarySubjectAreaId'],
    ['categoryIds', (d) => (d.requirements[0].categoryIds = [SUB, NEW_ID]), '/requirements/0/categoryIds/1'],
    ['requirementId', (d) => (d.requirementVersions[2].requirementId = NEW_ID), '/requirementVersions/2/requirementId'],
    ['packageId', (d) => (d.packageVersions[0].packageId = NEW_ID), '/packageVersions/0/packageId'],
    [
      'requirementVersionId',
      (d) => ((d.packageVersions[0].items[1] as { requirementVersionId: string }).requirementVersionId = NEW_ID),
      '/packageVersions/0/items/1/requirementVersionId',
    ],
    ['relation source', (d) => (d.relations[0].sourceRequirementId = NEW_ID), '/relations/0/sourceRequirementId'],
    ['relation target', (d) => (d.relations[0].targetRequirementId = NEW_ID), '/relations/0/targetRequirementId'],
  ]
  for (const [name, f, path] of cases) {
    it(`rejects unknown ${name}`, () => expect(errors(mutate(f))).toContain(`${path} domain.unresolvedReference`))
  }
  it('rejects a relation from a requirement to itself', () => {
    const d = mutate((d) => (d.relations[0].targetRequirementId = d.relations[0].sourceRequirementId))
    expect(errors(d)).toContain('/relations/0/targetRequirementId domain.relationSelfReference')
  })
})

describe('3. subject areas and category trees', () => {
  it('rejects a subcategory as primary subject area', () => {
    const d = mutate((d) => (d.requirements[0].primarySubjectAreaId = SUB))
    expect(errors(d)).toContain('/requirements/0/primarySubjectAreaId domain.primaryNotSubjectArea')
  })
  it('rejects category cycles', () => {
    const d = mutate((d) => {
      d.categories.push({ id: NEW_ID, name: 'Loop', parentId: SUB, lastChange: '2026-12-27T18:05:00Z' })
      d.categories[1].parentId = NEW_ID
    })
    const e = errors(d)
    expect(e).toContain('/categories/1/parentId domain.categoryCycle')
    expect(e).toContain('/categories/2/parentId domain.categoryCycle')
  })
  it('rejects a category that is its own parent', () => {
    const d = mutate((d) => (d.categories[1].parentId = SUB))
    expect(errors(d)).toContain('/categories/1/parentId domain.categoryCycle')
  })
  it('accepts a three-level category tree', () => {
    const d = mutate((d) => d.categories.push({ id: NEW_ID, name: 'MS/TP', parentId: SUB, lastChange: '2026-12-27T18:05:00Z' }))
    expect(errors(d)).toEqual([])
  })
})

describe('4./5. version series', () => {
  it('rejects a gap in requirement version numbers', () => {
    const d = mutate((d) => (d.requirementVersions[1].versionNumber = 3))
    expect(errors(d)).toContain('/requirements/0 domain.versionNotConsecutive')
  })
  it('rejects versions not starting at 1', () => {
    const d = mutate((d) => (d.requirementVersions[2].versionNumber = 2))
    expect(errors(d)).toContain('/requirements/1 domain.versionNotConsecutive')
  })
  it('rejects duplicate version numbers', () => {
    const d = mutate((d) => (d.requirementVersions[1].versionNumber = 1))
    expect(errors(d)).toContain('/requirementVersions/1/versionNumber domain.duplicateVersionNumber')
  })
  it('rejects two drafts for one requirement', () => {
    const d = mutate((d) => {
      const v = structuredClone(d.requirementVersions[1])
      d.requirementVersions.push({ ...v, id: NEW_ID, versionNumber: 3 })
    })
    expect(errors(d)).toContain('/requirementVersions/3/status domain.multipleDrafts')
  })
  it('rejects a draft that is older than a published version', () => {
    const d = mutate((d) => {
      const pub = structuredClone(d.requirementVersions[0])
      d.requirementVersions.push({ ...pub, id: NEW_ID, versionNumber: 3 })
    })
    expect(errors(d)).toContain('/requirementVersions/1/status domain.draftNotLatest')
  })
  it('rejects a requirement without versions', () => {
    const d = mutate((d) =>
      d.requirements.push({ id: NEW_ID, primarySubjectAreaId: CAT, createdAt: '2026-12-27T18:10:00Z', lastChange: '2026-12-27T18:10:00Z' }),
    )
    expect(errors(d)).toContain('/requirements/2 domain.requirementWithoutVersions')
  })
  it('rejects gaps and two drafts in package versions', () => {
    const d = mutate((d) => {
      const base = structuredClone(d.packageVersions[0])
      delete base.publishedAt
      delete base.revisionComment
      d.packageVersions.push({ ...base, id: NEW_ID, status: 'draft', versionNumber: 3 })
      d.packageVersions.push({ ...base, id: '99999999-9999-4999-8999-999999999998', status: 'draft', versionNumber: 4 })
    })
    const e = errors(d)
    expect(e).toContain('/packages/0 domain.versionNotConsecutive')
    expect(e).toContain('/packageVersions/2/status domain.multipleDrafts')
  })
  it('accepts a package without versions', () => {
    const d = mutate((d) => {
      d.packageVersions = []
    })
    expect(errors(d)).toEqual([])
  })
})

describe('6. codes', () => {
  it('requires a code after publication', () => {
    const d = mutate((d) => delete d.requirements[0].code)
    expect(errors(d)).toContain('/requirements/0/code domain.codeMissing')
  })
  it('forbids a code before publication', () => {
    const d = mutate((d) => {
      d.requirementVersions[0] = { ...d.requirementVersions[1], id: V1, versionNumber: 1 }
      d.requirementVersions.splice(1, 1)
      d.packageVersions = []
      d.packages = []
    })
    expect(errors(d)).toContain('/requirements/0/code domain.codeWithoutPublication')
  })
  it('rejects a local code number not below nextSequenceNumber', () => {
    const d = mutate((d) => (d.requirements[1].code = 'NFK-SD-0003'))
    expect(errors(d)).toContain('/requirements/1/code domain.codeNumberNotBelowNext')
  })
  it('does not check the number for another library prefix', () => {
    const d = mutate((d) => (d.requirements[1].code = 'ABC-SD-0099'))
    expect(errors(d)).toEqual([])
  })
  it('warns about a local code with an unknown subject prefix', () => {
    const d = mutate((d) => (d.requirements[1].code = 'NFK-XX-0001'))
    expect(errors(d)).toEqual([])
    expect(warnings(d)).toContain('/requirements/1/code domain.codeSubjectPrefixUnknown')
  })
  it('parses codes', () => {
    expect(parseCode('NFK-SD-0042')).toEqual({ libraryPrefix: 'NFK', subjectPrefix: 'SD', number: 42 })
    expect(parseCode('nfk-SD-1')).toBeUndefined()
  })
})

describe('7. uniqueness', () => {
  it('rejects duplicate requirement codes', () => {
    const d = mutate((d) => (d.requirements[1].code = 'NFK-SD-0001'))
    expect(errors(d)).toContain('/requirements/1/code domain.duplicateCode')
  })
  it('treats codes with extra leading zeros as the same code', () => {
    const d = mutate((d) => (d.requirements[1].code = 'NFK-SD-00001'))
    expect(errors(d)).toContain('/requirements/1/code domain.duplicateCode')
  })
  it('rejects duplicate subject prefixes', () => {
    const d = mutate((d) =>
      d.categories.push({ id: NEW_ID, name: 'Other', subjectPrefix: 'SD', nextSequenceNumber: 1, lastChange: '2026-12-27T18:05:00Z' }),
    )
    expect(errors(d)).toContain('/categories/2/subjectPrefix domain.duplicateSubjectPrefix')
  })
  it('rejects duplicate package codes', () => {
    const d = mutate((d) => d.packages.push({ ...d.packages[0], id: NEW_ID }))
    expect(errors(d)).toContain('/packages/1/code domain.duplicatePackageCode')
  })
})

describe('8. package trees', () => {
  const ref = (id: string): PackageNode => ({ kind: 'requirement', requirementVersionId: id })
  const section = (children: PackageNode[]): PackageNode => ({ kind: 'section', title: 'S', children })
  it('rejects a reference to a draft version', () => {
    const d = mutate((d) => d.packageVersions[0].items.push(ref(V2)))
    expect(errors(d)).toContain('/packageVersions/0/items/2/requirementVersionId domain.packageReferencesDraft')
  })
  it('accepts sections nested three levels', () => {
    const d = mutate((d) => (d.packageVersions[0].items = [section([section([section([ref(V1)])])])]))
    expect(errors(d)).toEqual([])
  })
  it('rejects sections nested four levels', () => {
    const d = mutate((d) => (d.packageVersions[0].items = [section([section([section([section([ref(V1)])])])])]))
    expect(errors(d)).toContain('/packageVersions/0/items/0/children/0/children/0/children/0 domain.sectionTooDeep')
  })
  it('rejects the same version twice in one package version, also across sections', () => {
    const d = mutate((d) => d.packageVersions[0].items.push(ref(V1)))
    expect(errors(d)).toContain('/packageVersions/0/items/2/requirementVersionId domain.duplicatePackageEntry')
  })
})

describe('9. lifecycle', () => {
  const ev = (status: 'withdrawn' | 'active', at: string, comment = 'Because') => ({ status, comment, author: { title: 'Engineer' }, at })
  it('accepts withdraw then reactivate in order', () => {
    const d = mutate((d) => d.requirements[1].lifecycle!.push(ev('active', '2026-12-27T18:45:00Z')))
    expect(errors(d)).toEqual([])
  })
  it('rejects two withdrawals in a row', () => {
    const d = mutate((d) => d.requirements[1].lifecycle!.push(ev('withdrawn', '2026-12-27T18:45:00Z')))
    expect(errors(d)).toContain('/requirements/1/lifecycle/1/status domain.lifecycleNotAlternating')
  })
  it('rejects reactivation as the first event', () => {
    const d = mutate((d) => (d.requirements[1].lifecycle![0].status = 'active'))
    expect(errors(d)).toContain('/requirements/1/lifecycle/0/status domain.lifecycleNotAlternating')
  })
  it('rejects events out of chronological order', () => {
    const d = mutate((d) => d.requirements[1].lifecycle!.push(ev('active', '2026-12-27T18:00:00Z')))
    expect(errors(d)).toContain('/requirements/1/lifecycle/1/at domain.lifecycleNotChronological')
  })
  it('rejects blank comments', () => {
    const d = mutate((d) => (d.requirements[1].lifecycle![0].comment = ' '))
    expect(errors(d)).toContain('/requirements/1/lifecycle/0/comment domain.lifecycleCommentMissing')
  })
  it('rejects lifecycle events on an unpublished requirement', () => {
    const d = mutate((d) => {
      d.requirements.push({
        id: NEW_ID,
        primarySubjectAreaId: CAT,
        lifecycle: [ev('withdrawn', '2026-12-27T18:45:00Z')],
        createdAt: '2026-12-27T18:10:00Z',
        lastChange: '2026-12-27T18:10:00Z',
      })
      d.requirementVersions.push({ ...d.requirementVersions[1], id: '99999999-9999-4999-8999-999999999998', requirementId: NEW_ID, versionNumber: 1 })
    })
    expect(errors(d)).toContain('/requirements/2/lifecycle domain.lifecycleWithoutPublication')
  })
})

describe('published history consistency', () => {
  it('requires lastChange = publishedAt for published versions', () => {
    const d = mutate((d) => (d.requirementVersions[0].lastChange = '2026-12-27T18:21:00Z'))
    expect(errors(d)).toContain('/requirementVersions/0/lastChange domain.lastChangeMismatch')
  })
  it('requires lastChange = publishedAt for published package versions', () => {
    const d = mutate((d) => (d.packageVersions[0].lastChange = '2026-12-27T18:56:00Z'))
    expect(errors(d)).toContain('/packageVersions/0/lastChange domain.lastChangeMismatch')
  })
  it('rejects publishedAt before createdAt', () => {
    const d = mutate((d) => {
      d.requirementVersions[0].createdAt = '2026-12-27T18:25:00Z'
    })
    expect(errors(d)).toContain('/requirementVersions/0/publishedAt domain.timestampOrder')
  })
  it('rejects blank revision comments on published versions', () => {
    const d = mutate((d) => (d.requirementVersions[0].revisionComment = ' '))
    expect(validateHistory(d).map((i) => i.code)).toContain('domain.revisionCommentMissing')
  })
})

describe('11. limits', () => {
  it('warns about long texts and rejects too long texts', () => {
    const d = mutate((d) => {
      d.requirementVersions[0].text = 'a'.repeat(config.warnRequirementTextLength + 1)
      d.requirementVersions[1].text = 'b'.repeat(config.maxRequirementTextLength + 1)
    })
    const res = validateLimits(d)
    expect(res).toContainEqual(expect.objectContaining({ path: '/requirementVersions/0/text', code: 'domain.longText', severity: 'warning' }))
    expect(res).toContainEqual(expect.objectContaining({ path: '/requirementVersions/1/text', code: 'domain.textTooLong', severity: 'error' }))
  })
  it('counts characters, not UTF-16 units', () => {
    const d = mutate((d) => (d.requirementVersions[0].text = '😀'.repeat(config.maxRequirementTextLength)))
    expect(validateLimits(d).map((i) => i.code)).not.toContain('domain.textTooLong')
  })
  it('rejects too many objects', () => {
    const d = libraryFrom()
    expect(validateLimits(d, { ...config, maxImportObjects: 5 }).map((i) => i.code)).toContain('domain.tooManyObjects')
  })
})

describe('issue message keys', () => {
  it('maps codes to i18n keys', () => {
    expect(issueMessageKey('domain.duplicateId')).toBe('validation.domain.duplicateId')
    expect(issueMessageKey('schema.required')).toBe('validation.schema.required')
    expect(issueMessageKey('import.invalidJson')).toBe('import.invalidJson')
  })
})
