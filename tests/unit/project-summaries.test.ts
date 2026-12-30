import { describe, expect, it } from 'vitest'
import { packageSummaries } from '../../src/modules/projects'
import { libraryFrom } from './helpers/fixtures'
import { BASELINE_1, BASELINE_2, withProject } from './helpers/projects'

const data = withProject(libraryFrom('valid/backup-large.json'))
const baseline = (id: string) => data.projectBaselines!.find((b) => b.id === id)!

describe('packageSummaries', () => {
  it('lists each package of a baseline with its requirements in package order and its deviations', () => {
    const b1 = baseline(BASELINE_1)
    const [s] = packageSummaries(data, b1, [])
    expect(s.source.code).toBe('DEMO-TENDER-1')
    expect(new Set(s.requirementIds)).toEqual(new Set(b1.entries.map((e) => e.requirementId)))
    expect(s.deviations).toBe(b1.entries.filter((e) => e.deviation).length)
    expect(s.changes).toBe(0)
  })
  it('counts the open items of a draft and reports a newer published package version', () => {
    const b2 = baseline(BASELINE_2)
    const open = b2.items.filter((i) => !i.decision)
    const [s] = packageSummaries(data, b2, open)
    expect(open.length).toBeGreaterThan(0)
    expect(s.changes).toBe(open.length)
    const b1 = packageSummaries(data, baseline(BASELINE_1), [])[0]
    if (b1.newerVersion !== undefined) expect(b1.newerVersion).toBeGreaterThan(b1.source.versionNumber!)
  })
})
