import type { LibraryData } from '../models'
import { fingerprint } from '../../import-export/canonical'
import type { ValidationIssue } from './schemaValidator'
import { error } from './issues'

/**
 * Compares a library before and after a change. Published requirement versions,
 * published package versions, published project baselines, assigned codes and
 * recorded lifecycle events are history: they may never be modified or deleted.
 * A package version used by a published baseline can never be deleted.
 * Used by every in-app write.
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
  const projectCode = new Map((before.projects ?? []).map((p) => [p.id, p.code]))
  const usedBy = new Map<string, { project: string; baseline: number }>()
  for (const b of before.projectBaselines ?? [])
    if (b.status === 'published')
      for (const id of b.packageVersionIds)
        if (!usedBy.has(id)) usedBy.set(id, { project: projectCode.get(b.projectId) ?? b.projectId, baseline: b.versionNumber })
  before.packageVersions.forEach((v) => {
    const n = afterPv.get(v.id)
    const use = usedBy.get(v.id)
    if (!n && use) return issues.push(error(`/packageVersions`, 'domain.packageVersionInUse', { id: v.id, ...use }))
    if (v.status !== 'published') return
    if (!n) issues.push(error(`/packageVersions`, 'domain.historyDeleted', { id: v.id }))
    else if (fingerprint('packageVersions', n.v) !== fingerprint('packageVersions', v))
      issues.push(error(`/packageVersions/${n.i}`, 'domain.historyChanged', { id: v.id }))
  })
  const afterBl = new Map((after.projectBaselines ?? []).map((b, i) => [b.id, { b, i }]))
  ;(before.projectBaselines ?? []).forEach((b) => {
    if (b.status !== 'published') return
    const n = afterBl.get(b.id)
    if (!n) issues.push(error(`/projectBaselines`, 'domain.historyDeleted', { id: b.id }))
    else if (fingerprint('projectBaselines', n.b) !== fingerprint('projectBaselines', b))
      issues.push(error(`/projectBaselines/${n.i}`, 'domain.historyChanged', { id: b.id }))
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
