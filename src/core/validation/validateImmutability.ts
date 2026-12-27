import type { LibraryData } from '../models'
import { fingerprint } from '../../import-export/canonical'
import type { ValidationIssue } from './schemaValidator'
import { error } from './issues'

/**
 * Compares a library before and after a change. Published requirement versions,
 * locked package versions, assigned codes and recorded lifecycle events are history:
 * they may never be modified or deleted. Used by every in-app write.
 */
export function validateImmutability(before: LibraryData, after: LibraryData): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  const afterVersions = new Map(after.requirementVersions.map((v, i) => [v.id, { v, i }]))
  before.requirementVersions.forEach((v) => {
    if (v.status !== 'published') return
    const n = afterVersions.get(v.id)
    if (!n) issues.push(error(`/requirementVersions`, 'domain.historyDeleted', { id: v.id }))
    else if (fingerprint('requirementVersions', n.v) !== fingerprint('requirementVersions', v))
      issues.push(error(`/requirementVersions/${n.i}`, 'domain.historyChanged', { id: v.id }))
  })
  const afterPv = new Map(after.packageVersions.map((v, i) => [v.id, { v, i }]))
  before.packageVersions.forEach((v) => {
    if (v.status !== 'locked') return
    const n = afterPv.get(v.id)
    if (!n) issues.push(error(`/packageVersions`, 'domain.historyDeleted', { id: v.id }))
    else if (fingerprint('packageVersions', n.v) !== fingerprint('packageVersions', v))
      issues.push(error(`/packageVersions/${n.i}`, 'domain.historyChanged', { id: v.id }))
  })
  const afterReq = new Map(after.requirements.map((r, i) => [r.id, { r, i }]))
  before.requirements.forEach((r) => {
    const n = afterReq.get(r.id)
    if (!n) {
      if (r.code) issues.push(error(`/requirements`, 'domain.historyDeleted', { id: r.id }))
      return
    }
    if (r.code && n.r.code !== r.code) issues.push(error(`/requirements/${n.i}/code`, 'domain.codeChanged', { id: r.id, code: r.code }))
    const old = r.lifecycle ?? []
    const now = n.r.lifecycle ?? []
    const same = old.every((e, k) => now[k] && JSON.stringify(now[k]) === JSON.stringify(e))
    if (!same || now.length < old.length) issues.push(error(`/requirements/${n.i}/lifecycle`, 'domain.lifecycleChanged', { id: r.id }))
  })
  const afterCat = new Map(after.categories.map((c) => [c.id, c]))
  before.categories.forEach((c) => {
    const n = afterCat.get(c.id)
    if (c.nextSequenceNumber && n?.nextSequenceNumber && n.nextSequenceNumber < c.nextSequenceNumber)
      issues.push(error(`/categories`, 'domain.sequenceDecreased', { id: c.id }))
  })
  return issues
}
