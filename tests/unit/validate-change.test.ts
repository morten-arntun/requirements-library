import { describe, expect, it } from 'vitest'
import { ajvValidator } from '../../src/core/validation/ajvValidator'
import { validateChange } from '../../src/core/validation/validateChange'
import { changeErrors, libraryFrom } from './helpers/fixtures'

const data = libraryFrom('valid/backup-full.json')
const codes = (r: ReturnType<typeof validateChange>) => (r.ok ? [] : r.issues.map((i) => i.code))

describe('validateChange: the single enforcement point behind LibraryProvider.apply()', () => {
  it('accepts a valid change and returns the resulting data', () => {
    const draft = data.requirementVersions.find((v) => v.status === 'draft')!
    const r = validateChange(data, { upsert: { requirementVersions: [{ ...draft, text: 'Edited draft' }] } }, ajvValidator)
    expect(r.ok).toBe(true)
    if (r.ok) expect(r.next.requirementVersions.find((v) => v.id === draft.id)!.text).toBe('Edited draft')
  })

  it('checks history first: a changed published version is rejected before schema and domain checks', () => {
    const pub = data.requirementVersions.find((v) => v.status === 'published')!
    expect(codes(validateChange(data, { upsert: { requirementVersions: [{ ...pub, title: '' }] } }, ajvValidator))).toEqual(['domain.historyChanged'])
  })

  it('rejects results that violate JSON Schema (e.g. an unknown property or a bad uuid)', () => {
    const draft = data.requirementVersions.find((v) => v.status === 'draft')!
    const extra = { ...draft, note: 'x' } as typeof draft
    expect(codes(validateChange(data, { upsert: { requirementVersions: [extra] } }, ajvValidator))).toContain('schema.unevaluatedProperties')
    const pkg = data.packages[0]
    expect(codes(validateChange(data, { upsert: { packages: [{ ...pkg, code: 'lower case' }] } }, ajvValidator))).toContain('schema.pattern')
  })

  it('rejects results that fail domain checks (e.g. a broken reference)', () => {
    const req = data.requirements[0]
    expect(changeErrors(data, { upsert: { requirements: [{ ...req, primarySubjectAreaId: crypto.randomUUID() }] } }).map((i) => i.code)).toContain(
      'domain.unresolvedReference',
    )
  })

  it('needs a library object when there is no data yet', () => {
    expect(codes(validateChange(undefined, { upsert: { categories: [] } }, ajvValidator))).toEqual(['req.error.noLibrary'])
    expect(validateChange(undefined, { library: data.library }, ajvValidator).ok).toBe(true)
  })

  it('does not mutate its input', () => {
    const before = structuredClone(data)
    const pub = data.requirementVersions.find((v) => v.status === 'published')!
    validateChange(data, { delete: { requirementVersions: [pub.id] } }, ajvValidator)
    expect(data).toEqual(before)
  })
})

describe('validateChange: existing errors do not block repairs', () => {
  const sd = data.categories.find((c) => c.subjectPrefix)!
  const dup = (n: number) => Array.from({ length: n }, (_, k) => ({ ...sd, id: `00000000-0000-4000-8000-00000000000${k}`, name: `VENT ${k}`, subjectPrefix: 'VENT' }))
  const broken = { ...data, categories: [...data.categories, ...dup(3)] }

  it('blocks creating a new duplicate subject prefix', () => {
    expect(codes(validateChange(data, { upsert: { categories: dup(2) } }, ajvValidator))).toContain('domain.duplicateSubjectPrefix')
  })
  it('allows deleting one of several duplicates, and renaming one', () => {
    expect(validateChange(broken, { delete: { categories: [dup(3)[0].id] } }, ajvValidator).ok).toBe(true)
    expect(validateChange(broken, { upsert: { categories: [{ ...dup(3)[1], subjectPrefix: 'VENT2' }] } }, ajvValidator).ok).toBe(true)
  })
  it('still blocks adding one more duplicate to already broken data', () => {
    const extra = { ...sd, id: '00000000-0000-4000-8000-000000000009', name: 'VENT 9', subjectPrefix: 'VENT' }
    expect(codes(validateChange(broken, { upsert: { categories: [extra] } }, ajvValidator))).toContain('domain.duplicateSubjectPrefix')
  })
})
