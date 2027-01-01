/**
 * Package commands. Each command is pure: it reads LibraryData and returns a
 * ChangeSet to pass to useLibrary().apply(), or issues explaining why the change
 * is not allowed. Issue codes are i18n keys (pkg.error.*), see issueMessageKey.
 */
import type { Author, LibraryData, Package, PackageNode, PackageVersion } from '../../core/models'
import { MAX_SECTION_DEPTH } from '../../core/validation/validateReferences'
import { error } from '../../core/validation/issues'
import type { ValidationIssue } from '../../core/validation/schemaValidator'
import { newId, nowUtc } from '../../core/time'
import type { ChangeSet } from '../../storage/repository'
import {
  currentPublishedVersion,
  draftPackageVersion,
  findOutdatedReferences,
  findPackage,
  findPackageVersion,
  getNode,
  isPrefix,
  isWithdrawn,
  latestPublishedPackageVersion,
  latestPackageVersion,
  referencedVersionIds,
  sectionHeight,
  type NodePath,
} from './queries'

export type CommandResult<T = object> = ({ ok: true; changes: ChangeSet } & T) | { ok: false; issues: ValidationIssue[] }

const fail = (code: string, params: Record<string, unknown> = {}, path = ''): { ok: false; issues: ValidationIssue[] } => ({
  ok: false,
  issues: [error(path, code, params)],
})

export const PACKAGE_CODE_PATTERN = /^[A-Z0-9][A-Z0-9_-]{0,31}$/

/** Single-line field: no line breaks, trimmed, non-empty. */
const cleanLine = (s: string) => s.replace(/\s+/g, ' ').trim()
/** Plain text: trimmed, undefined when empty (optional fields are omitted). */
const cleanText = (s: string | undefined) => {
  const t = s?.replace(/\r\n?/g, '\n').trim()
  return t ? t : undefined
}

export interface NewPackageInput {
  code: string
  name: string
  description?: string
  /** Copy sections and references from this package version (draft or published). */
  fromVersionId?: string
}

/**
 * Create a package with its first draft package version (version 1). Empty, or a copy of
 * the sections and exact requirement references of another package version. The copy has
 * no link to its source.
 */
export function createPackage(
  data: LibraryData,
  input: NewPackageInput,
  author: Author,
  now: string = nowUtc(),
): CommandResult<{ packageId: string; versionId: string }> {
  const code = input.code.trim()
  const name = cleanLine(input.name)
  if (!PACKAGE_CODE_PATTERN.test(code)) return fail('pkg.error.invalidCode', {}, '/code')
  if (data.packages.some((p) => p.code === code)) return fail('pkg.error.codeTaken', { code }, '/code')
  if (!name) return fail('pkg.error.nameRequired', {}, '/name')
  const description = cleanText(input.description)
  let items: PackageNode[] = []
  if (input.fromVersionId) {
    const source = findPackageVersion(data, input.fromVersionId)
    if (!source) return fail('pkg.error.notFound', {}, '/fromVersionId')
    items = structuredClone(source.items)
  }
  const pkg: Package = { id: newId(), code, name, ...(description ? { description } : {}), createdAt: now, lastChange: now }
  const pv: PackageVersion = {
    id: newId(),
    packageId: pkg.id,
    versionNumber: 1,
    status: 'draft',
    items,
    author,
    createdAt: now,
    lastChange: now,
  }
  return { ok: true, changes: { upsert: { packages: [pkg], packageVersions: [pv] } }, packageId: pkg.id, versionId: pv.id }
}

/** Change set that stores a new state of a draft and touches the package. */
function saveDraft(data: LibraryData, pv: PackageVersion, items: PackageNode[], now: string): ChangeSet {
  const pkg = findPackage(data, pv.packageId)
  return {
    upsert: {
      packageVersions: [{ ...pv, items, lastChange: now }],
      ...(pkg ? { packages: [{ ...pkg, lastChange: now }] } : {}),
    },
  }
}

function editableDraft(data: LibraryData, versionId: string): PackageVersion | { ok: false; issues: ValidationIssue[] } {
  const pv = findPackageVersion(data, versionId)
  if (!pv) return fail('pkg.error.notFound')
  if (pv.status !== 'draft') return fail('pkg.error.notDraft')
  return pv
}

/** Container (children array) at a section path; [] = top level. */
function containerAt(items: PackageNode[], path: NodePath): PackageNode[] | undefined {
  if (path.length === 0) return items
  const n = getNode(items, path)
  return n?.kind === 'section' ? n.children : undefined
}

export type DraftEdit =
  | { type: 'addRequirement'; parent: NodePath; requirementVersionId: string }
  | { type: 'addRequirements'; parent: NodePath; requirementVersionIds: string[] }
  | { type: 'addSection'; parent: NodePath; title: string }
  | { type: 'renameSection'; path: NodePath; title: string }
  | { type: 'remove'; path: NodePath }
  | { type: 'move'; path: NodePath; direction: 'up' | 'down' }
  | { type: 'moveTo'; path: NodePath; parent: NodePath }
  /** Optional responsible unit (1.5); empty removes it. Frozen when the version is published. */
  | { type: 'setResponsibleUnit'; value: string }

/** Apply one edit to the items of a draft package version. */
export function editDraft(data: LibraryData, versionId: string, edit: DraftEdit, now: string = nowUtc()): CommandResult {
  const pv = editableDraft(data, versionId)
  if ('ok' in pv) return pv
  if (edit.type === 'setResponsibleUnit') {
    const unit = cleanLine(edit.value)
    const { responsibleUnit: _u, ...rest } = pv
    const next: PackageVersion = { ...rest, ...(unit ? { responsibleUnit: unit } : {}), lastChange: now }
    const pkg = findPackage(data, pv.packageId)
    return { ok: true, changes: { upsert: { packageVersions: [next], ...(pkg ? { packages: [{ ...pkg, lastChange: now }] } : {}) } } }
  }
  const items = structuredClone(pv.items)

  switch (edit.type) {
    case 'addRequirement':
    case 'addRequirements': {
      const target = containerAt(items, edit.parent)
      if (!target) return fail('pkg.error.invalidPath')
      const ids = edit.type === 'addRequirement' ? [edit.requirementVersionId] : edit.requirementVersionIds
      if (!ids.length) return fail('pkg.error.nothingSelected')
      const used = new Set(referencedVersionIds(pv))
      const usedReqs = new Set([...used].map((id) => data.requirementVersions.find((x) => x.id === id)?.requirementId))
      // All or nothing: one invalid reference rejects the whole batch.
      for (const id of ids) {
        const v = data.requirementVersions.find((x) => x.id === id)
        if (!v) return fail('pkg.error.notFound')
        if (v.status !== 'published') return fail('pkg.error.notPublished')
        const req = data.requirements.find((r) => r.id === v.requirementId)
        if (isWithdrawn(req)) return fail('pkg.error.withdrawn', { code: req?.code ?? '' })
        if (used.has(v.id)) return fail('pkg.error.duplicate', { code: req?.code ?? '' })
        if (usedReqs.has(v.requirementId)) return fail('pkg.error.requirementAlreadyInPackage', { code: req?.code ?? '' })
        used.add(v.id)
        usedReqs.add(v.requirementId)
        target.push({ kind: 'requirement', requirementVersionId: v.id })
      }
      break
    }
    case 'addSection': {
      const title = cleanLine(edit.title)
      if (!title) return fail('pkg.error.titleRequired')
      const target = containerAt(items, edit.parent)
      if (!target) return fail('pkg.error.invalidPath')
      if (edit.parent.length + 1 > MAX_SECTION_DEPTH) return fail('pkg.error.tooDeep', { max: MAX_SECTION_DEPTH })
      target.push({ kind: 'section', title, children: [] })
      break
    }
    case 'renameSection': {
      const title = cleanLine(edit.title)
      if (!title) return fail('pkg.error.titleRequired')
      const n = getNode(items, edit.path)
      if (n?.kind !== 'section') return fail('pkg.error.invalidPath')
      n.title = title
      break
    }
    case 'remove': {
      const parent = containerAt(items, edit.path.slice(0, -1))
      const i = edit.path[edit.path.length - 1]
      if (!parent || i === undefined || !parent[i]) return fail('pkg.error.invalidPath')
      parent.splice(i, 1)
      break
    }
    case 'move': {
      const parent = containerAt(items, edit.path.slice(0, -1))
      const i = edit.path[edit.path.length - 1]
      if (!parent || i === undefined || !parent[i]) return fail('pkg.error.invalidPath')
      const j = edit.direction === 'up' ? i - 1 : i + 1
      if (j < 0 || j >= parent.length) return fail('pkg.error.cannotMove')
      ;[parent[i], parent[j]] = [parent[j], parent[i]]
      break
    }
    case 'moveTo': {
      const node = getNode(items, edit.path)
      const from = containerAt(items, edit.path.slice(0, -1))
      const target = containerAt(items, edit.parent)
      if (!node || !from || !target) return fail('pkg.error.invalidPath')
      if (isPrefix(edit.path, edit.parent)) return fail('pkg.error.cannotMove')
      if (target === from) return fail('pkg.error.cannotMove')
      if (edit.parent.length + sectionHeight(node) > MAX_SECTION_DEPTH) return fail('pkg.error.tooDeep', { max: MAX_SECTION_DEPTH })
      // Object references keep the target valid even if indexes shift on removal.
      from.splice(from.indexOf(node), 1)
      target.push(node)
      break
    }
  }
  return { ok: true, changes: saveDraft(data, pv, items, now) }
}

export const addRequirementReference = (data: LibraryData, versionId: string, parent: NodePath, requirementVersionId: string, now?: string) =>
  editDraft(data, versionId, { type: 'addRequirement', parent, requirementVersionId }, now)
/** Add several requirement versions to one section in the given order, as one edit. */
export const addRequirementReferences = (data: LibraryData, versionId: string, parent: NodePath, requirementVersionIds: string[], now?: string) =>
  editDraft(data, versionId, { type: 'addRequirements', parent, requirementVersionIds }, now)
export const addSection = (data: LibraryData, versionId: string, parent: NodePath, title: string, now?: string) =>
  editDraft(data, versionId, { type: 'addSection', parent, title }, now)
export const renameSection = (data: LibraryData, versionId: string, path: NodePath, title: string, now?: string) =>
  editDraft(data, versionId, { type: 'renameSection', path, title }, now)
export const removeNode = (data: LibraryData, versionId: string, path: NodePath, now?: string) =>
  editDraft(data, versionId, { type: 'remove', path }, now)
export const moveNode = (data: LibraryData, versionId: string, path: NodePath, direction: 'up' | 'down', now?: string) =>
  editDraft(data, versionId, { type: 'move', path, direction }, now)
export const moveNodeTo = (data: LibraryData, versionId: string, path: NodePath, parent: NodePath, now?: string) =>
  editDraft(data, versionId, { type: 'moveTo', path, parent }, now)

/**
 * Publish a draft package version: requires a non-empty revision comment and at least
 * one requirement reference. Sets status published, publishedAt = lastChange = now and
 * the publishing author. A published version can never change again.
 */
export function publishPackageVersion(
  data: LibraryData,
  versionId: string,
  revisionComment: string,
  author: Author,
  now: string = nowUtc(),
): CommandResult {
  const pv = editableDraft(data, versionId)
  if ('ok' in pv) return pv
  const comment = cleanText(revisionComment)
  if (!comment) return fail('pkg.error.commentRequired', {}, '/revisionComment')
  if (referencedVersionIds(pv).length === 0) return fail('pkg.error.emptyPackage')
  const drafts = referencedVersionIds(pv).filter((id) => data.requirementVersions.find((v) => v.id === id)?.status !== 'published')
  if (drafts.length) return fail('pkg.error.draftRequirements', { count: drafts.length })
  const pkg = findPackage(data, pv.packageId)
  const published: PackageVersion = { ...pv, status: 'published', author, revisionComment: comment, publishedAt: now, lastChange: now }
  return {
    ok: true,
    changes: { upsert: { packageVersions: [published], ...(pkg ? { packages: [{ ...pkg, lastChange: now }] } : {}) } },
  }
}

/**
 * Create a revision: a new draft package version copied from the latest published
 * version. At most one draft per package. References are copied unchanged
 * (packages are never updated automatically).
 */
export function createPackageRevision(
  data: LibraryData,
  packageId: string,
  author: Author,
  now: string = nowUtc(),
): CommandResult<{ versionId: string }> {
  const pkg = findPackage(data, packageId)
  if (!pkg) return fail('pkg.error.notFound')
  if (draftPackageVersion(data, packageId)) return fail('pkg.error.draftExists')
  const published = latestPublishedPackageVersion(data, packageId)
  if (!published) return fail('pkg.error.noPublishedVersion')
  const latest = latestPackageVersion(data, packageId)!
  const pv: PackageVersion = {
    id: newId(),
    packageId,
    versionNumber: latest.versionNumber + 1,
    status: 'draft',
    items: structuredClone(published.items),
    ...(published.responsibleUnit ? { responsibleUnit: published.responsibleUnit } : {}),
    author,
    createdAt: now,
    lastChange: now,
  }
  return { ok: true, changes: { upsert: { packageVersions: [pv], packages: [{ ...pkg, lastChange: now }] } }, versionId: pv.id }
}

/**
 * Discard the draft package version. Only allowed when the package has a published
 * version (the package then shows that version again); a package's first draft is kept.
 */
export function discardPackageDraft(data: LibraryData, packageId: string, now: string = nowUtc()): CommandResult {
  const pkg = findPackage(data, packageId)
  if (!pkg) return fail('pkg.error.notFound')
  const draft = draftPackageVersion(data, packageId)
  if (!draft) return fail('pkg.error.noDraft')
  if (!latestPublishedPackageVersion(data, packageId)) return fail('pkg.error.noPublishedVersion')
  return { ok: true, changes: { delete: { packageVersions: [draft.id] }, upsert: { packages: [{ ...pkg, lastChange: now }] } } }
}

/** Point the reference at `path` to the current published version of its requirement. */
export function updateReference(data: LibraryData, versionId: string, path: NodePath, now: string = nowUtc()): CommandResult {
  const pv = editableDraft(data, versionId)
  if ('ok' in pv) return pv
  const items = structuredClone(pv.items)
  const node = getNode(items, path)
  if (node?.kind !== 'requirement') return fail('pkg.error.invalidPath')
  const from = data.requirementVersions.find((v) => v.id === node.requirementVersionId)
  const to = from && currentPublishedVersion(data, from.requirementId)
  if (!from || !to || to.versionNumber <= from.versionNumber) return fail('pkg.error.notOutdated')
  if (referencedVersionIds(pv).includes(to.id)) return fail('pkg.error.duplicate', {})
  node.requirementVersionId = to.id
  return { ok: true, changes: saveDraft(data, pv, items, now) }
}

/**
 * Update every outdated reference in a draft. `count` is the number of references
 * that will change (shown in the confirmation dialog). References whose newer
 * version is already in the package are left unchanged.
 */
export function updateAllReferences(data: LibraryData, versionId: string, now: string = nowUtc()): CommandResult<{ count: number }> {
  const pv = editableDraft(data, versionId)
  if ('ok' in pv) return pv
  const items = structuredClone(pv.items)
  const used = new Set(referencedVersionIds(pv))
  let count = 0
  for (const o of findOutdatedReferences(data, pv)) {
    if (used.has(o.to.id)) continue
    const node = getNode(items, o.path)
    if (node?.kind !== 'requirement') continue
    node.requirementVersionId = o.to.id
    used.add(o.to.id)
    count++
  }
  if (count === 0) return fail('pkg.error.notOutdated')
  return { ok: true, changes: saveDraft(data, pv, items, now), count }
}
