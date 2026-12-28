/**
 * History and lifecycle domain checks (docs/data-model.md "Domain Checks", items 4, 5, 6, 9, 11, 14).
 * Input is assumed to have passed JSON Schema validation.
 */
import { config as defaultConfig } from '../../config.generated'
import { LIBRARY_COLLECTIONS, type AppConfig, type LibraryData } from '../models'
import { error, warning } from './issues'
import type { ValidationIssue } from './schemaValidator'
import { parseCode } from './validateReferences'

type Versioned = { id: string; versionNumber: number; status: string }

/** Checks 4 and 5 for one owner (requirement, package or project). */
function checkVersionSeries(
  versions: { v: Versioned; i: number }[],
  collection: 'requirementVersions' | 'packageVersions' | 'projectBaselines',
  ownerPath: string,
  draftStatus: string,
  issues: ValidationIssue[],
) {
  const sorted = [...versions].sort((a, b) => a.v.versionNumber - b.v.versionNumber)
  const numbers = new Set<number>()
  for (const { v, i } of sorted) {
    if (numbers.has(v.versionNumber))
      issues.push(error(`/${collection}/${i}/versionNumber`, 'domain.duplicateVersionNumber', { versionNumber: v.versionNumber }))
    numbers.add(v.versionNumber)
  }
  const max = sorted.length ? sorted[sorted.length - 1].v.versionNumber : 0
  if (max !== numbers.size || (numbers.size > 0 && !numbers.has(1))) {
    const missing = []
    for (let n = 1; n <= max; n++) if (!numbers.has(n)) missing.push(n)
    issues.push(error(ownerPath, 'domain.versionNotConsecutive', { missing: missing.join(', ') }))
  }
  const drafts = sorted.filter((x) => x.v.status === draftStatus)
  drafts.slice(1).forEach(({ i }) => issues.push(error(`/${collection}/${i}/status`, 'domain.multipleDrafts', {})))
  const last = sorted[sorted.length - 1]
  for (const d of drafts) {
    if (d !== last && d.v.versionNumber !== last.v.versionNumber)
      issues.push(error(`/${collection}/${d.i}/status`, 'domain.draftNotLatest', { versionNumber: d.v.versionNumber }))
  }
}

function groupBy<T>(items: T[], key: (t: T) => string): Map<string, { v: T; i: number }[]> {
  const m = new Map<string, { v: T; i: number }[]>()
  items.forEach((v, i) => {
    const k = key(v)
    const list = m.get(k)
    if (list) list.push({ v, i })
    else m.set(k, [{ v, i }])
  })
  return m
}

export function validateHistory(data: LibraryData): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  const versionsByReq = groupBy(data.requirementVersions, (v) => v.requirementId)
  const subjectAreasByPrefix = new Map(
    data.categories.filter((c) => c.parentId === undefined && c.subjectPrefix).map((c) => [c.subjectPrefix!, c]),
  )

  data.requirements.forEach((r, i) => {
    const base = `/requirements/${i}`
    const versions = versionsByReq.get(r.id) ?? []
    if (versions.length === 0) issues.push(error(base, 'domain.requirementWithoutVersions', { id: r.id }))
    checkVersionSeries(versions, 'requirementVersions', base, 'draft', issues)

    // 6. Code iff published, consistent prefixes and number
    const published = versions.some(({ v }) => v.status === 'published')
    if (published && r.code === undefined) issues.push(error(`${base}/code`, 'domain.codeMissing', { id: r.id }))
    if (!published && r.code !== undefined) issues.push(error(`${base}/code`, 'domain.codeWithoutPublication', { code: r.code }))
    const code = r.code !== undefined ? parseCode(r.code) : undefined
    if (code && code.libraryPrefix === data.library.prefix) {
      const area = subjectAreasByPrefix.get(code.subjectPrefix)
      if (!area) issues.push(warning(`${base}/code`, 'domain.codeSubjectPrefixUnknown', { code: r.code, prefix: code.subjectPrefix }))
      else if (code.number >= area.nextSequenceNumber!)
        issues.push(error(`${base}/code`, 'domain.codeNumberNotBelowNext', { code: r.code, next: area.nextSequenceNumber }))
    }

    // 9. Lifecycle events
    const events = r.lifecycle ?? []
    if (events.length && !published) issues.push(error(`${base}/lifecycle`, 'domain.lifecycleWithoutPublication', {}))
    events.forEach((e, j) => {
      const p = `${base}/lifecycle/${j}`
      const expected = j % 2 === 0 ? 'withdrawn' : 'active'
      if (e.status !== expected) issues.push(error(`${p}/status`, 'domain.lifecycleNotAlternating', { expected }))
      if (!e.comment?.trim()) issues.push(error(`${p}/comment`, 'domain.lifecycleCommentMissing', {}))
      if (j > 0 && e.at < events[j - 1].at) issues.push(error(`${p}/at`, 'domain.lifecycleNotChronological', {}))
    })
  })

  data.requirementVersions.forEach((v, i) => {
    const base = `/requirementVersions/${i}`
    if (v.status === 'published') {
      if (!v.revisionComment?.trim()) issues.push(error(`${base}/revisionComment`, 'domain.revisionCommentMissing', {}))
      if (v.publishedAt !== undefined && v.lastChange !== v.publishedAt)
        issues.push(error(`${base}/lastChange`, 'domain.lastChangeMismatch', { expected: v.publishedAt }))
      if (v.publishedAt !== undefined && v.publishedAt < v.createdAt)
        issues.push(error(`${base}/publishedAt`, 'domain.timestampOrder', {}))
    }
  })

  // Packages
  const versionsByPkg = groupBy(data.packageVersions, (v) => v.packageId)
  data.packages.forEach((p, i) =>
    checkVersionSeries(versionsByPkg.get(p.id) ?? [], 'packageVersions', `/packages/${i}`, 'draft', issues),
  )
  data.packageVersions.forEach((pv, i) => checkPublished(pv, `/packageVersions/${i}`, issues))

  // Projects: consecutive baselines, one draft, publication rules, decisions
  const baselines = data.projectBaselines ?? []
  const baselinesByProject = groupBy(baselines, (b) => b.projectId)
  ;(data.projects ?? []).forEach((p, i) =>
    checkVersionSeries(baselinesByProject.get(p.id) ?? [], 'projectBaselines', `/projects/${i}`, 'draft', issues),
  )
  baselines.forEach((b, i) => {
    const base = `/projectBaselines/${i}`
    checkPublished(b, base, issues)
    b.items.forEach((it, j) => {
      const p = `${base}/items/${j}`
      if (it.decision === undefined) {
        if (b.status === 'published') issues.push(error(`${p}/decision`, 'domain.undecidedReviewItem', { id: it.id }))
        return
      }
      if (!it.comment?.trim()) issues.push(error(`${p}/comment`, 'domain.decisionCommentMissing', {}))
      if (it.decision === 'deviation' && !it.deviationText?.trim())
        issues.push(error(`${p}/deviationText`, 'domain.deviationTextMissing', {}))
    })
    b.entries.forEach((e, j) => {
      if (!e.deviation) return
      const p = `${base}/entries/${j}/deviation`
      if (!e.deviation.text?.trim()) issues.push(error(`${p}/text`, 'domain.deviationTextMissing', {}))
      if (!e.deviation.comment?.trim()) issues.push(error(`${p}/comment`, 'domain.decisionCommentMissing', {}))
    })
  })

  return issues
}

/** Rules for a published package version or project baseline: comment, lastChange = publishedAt, order. */
function checkPublished(
  v: { status: string; revisionComment?: string; createdAt: string; publishedAt?: string; lastChange: string },
  base: string,
  issues: ValidationIssue[],
) {
  if (v.status !== 'published') return
  if (!v.revisionComment?.trim()) issues.push(error(`${base}/revisionComment`, 'domain.revisionCommentMissing', {}))
  if (v.publishedAt !== undefined && v.lastChange !== v.publishedAt)
    issues.push(error(`${base}/lastChange`, 'domain.lastChangeMismatch', { expected: v.publishedAt }))
  if (v.publishedAt !== undefined && v.publishedAt < v.createdAt) issues.push(error(`${base}/publishedAt`, 'domain.timestampOrder', {}))
}

/** Number of objects counted against maxImportObjects (library + all collection items). */
export function countObjects(data: Partial<Record<string, unknown>>): number {
  let n = data.library ? 1 : 0
  for (const k of LIBRARY_COLLECTIONS)
    if (Array.isArray(data[k])) n += (data[k] as unknown[]).length
  return n
}

/** 11. Text lengths and object counts within config.md limits. Long texts give a warning. */
export function validateLimits(data: LibraryData, cfg: AppConfig = defaultConfig): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  const count = countObjects(data as unknown as Record<string, unknown>)
  if (count > cfg.maxImportObjects) issues.push(error('/', 'domain.tooManyObjects', { count, max: cfg.maxImportObjects }))
  data.requirementVersions.forEach((v, i) => {
    const length = [...v.text].length
    if (length > cfg.maxRequirementTextLength)
      issues.push(error(`/requirementVersions/${i}/text`, 'domain.textTooLong', { length, max: cfg.maxRequirementTextLength }))
    else if (length > cfg.warnRequirementTextLength)
      issues.push(warning(`/requirementVersions/${i}/text`, 'domain.longText', { length, limit: cfg.warnRequirementTextLength }))
  })
  return issues
}
