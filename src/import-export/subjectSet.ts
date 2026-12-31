/**
 * Per-subject set (docs/export.md, export type C): one `subject` file per primary
 * subject area, one `package` file per package and a `manifest` listing every file
 * with its sha256 checksum. Meant for a Git data repository. Projects and project
 * baselines are not part of a set; a set is never a complete backup.
 */
import { GENERATOR, SCHEMA_VERSION, emptyCollections, type DocumentHeader, type LibraryData } from '../core/models'
import { nowUtc } from '../core/time'
import { canonicalDocument, serialize } from './canonical'
import { assertFiguresExportable } from './figures'
import { sha256 } from './projectFile'

export interface SetFile { path: string; text: string }

/** Lowercase ASCII file name part: «OT-sikkerhet» → ot-sikkerhet, «Ærlig Øst Å» → aerlig-ost-a. */
export function slug(s: string): string {
  return s.toLocaleLowerCase('nb').replace(/æ/g, 'ae').replace(/ø/g, 'o').replace(/å/g, 'a')
    .normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'x'
}

function head(data: LibraryData, fileType: DocumentHeader['fileType'], createdAt: string, title: string): DocumentHeader {
  return { fileType, createdAt, generator: { name: GENERATOR.name, version: GENERATOR.version }, libraryId: data.library.id, title, redacted: false }
}

function pick(doc: Record<string, unknown>, keys: string[]) {
  return Object.fromEntries(Object.entries(doc).filter(([k]) => ['schemaVersion', 'header', ...keys].includes(k)))
}

export async function exportSubjectSet(data: LibraryData, opts: { createdAt?: string } = {}): Promise<SetFile[]> {
  assertFiguresExportable(data, data.requirementVersions)
  const createdAt = opts.createdAt ?? nowUtc()
  const files: SetFile[] = []
  const used = new Set<string>()
  const unique = (base: string) => {
    let p = base, n = 2
    while (used.has(p)) p = base.replace(/\.json$/, `-${n++}.json`)
    used.add(p)
    return p
  }
  const empty = { ...emptyCollections(), library: data.library } as LibraryData

  for (const area of data.categories.filter(c => !c.parentId)) {
    const reqs = data.requirements.filter(r => r.primarySubjectAreaId === area.id)
    // The area, its subcategories, and any category (with its parent) used by these requirements.
    const used = new Set(reqs.flatMap(r => r.categoryIds ?? []))
    for (const c of data.categories) if (used.has(c.id) && c.parentId) used.add(c.parentId)
    const cats = data.categories.filter(c => c.id === area.id || c.parentId === area.id || used.has(c.id))
    const ids = new Set(reqs.map(r => r.id))
    const part: LibraryData = {
      ...empty,
      categories: cats,
      requirements: reqs,
      requirementVersions: data.requirementVersions.filter(v => ids.has(v.requirementId)),
      relations: data.relations.filter(r => ids.has(r.sourceRequirementId)),
    }
    const doc = canonicalDocument(head(data, 'subject', createdAt, `${area.subjectPrefix ?? ''} ${area.name}`.trim()), part) as unknown as Record<string, unknown>
    files.push({ path: unique(`requirements/${slug(area.subjectPrefix ? `${area.subjectPrefix}-${area.name}` : area.name)}.json`), text: serialize(pick(doc, ['library', 'categories', 'requirements', 'requirementVersions', 'relations'])) })
  }
  for (const pkg of data.packages) {
    const part: LibraryData = { ...empty, packages: [pkg], packageVersions: data.packageVersions.filter(v => v.packageId === pkg.id) }
    const doc = canonicalDocument(head(data, 'package', createdAt, `${pkg.code} ${pkg.name}`), part) as unknown as Record<string, unknown>
    files.push({ path: unique(`packages/${slug(pkg.code)}.json`), text: serialize(pick(doc, ['library', 'packages', 'packageVersions'])) })
  }
  const manifest = {
    ...pick(canonicalDocument(head(data, 'manifest', createdAt, data.library.name), empty) as unknown as Record<string, unknown>, ['library']),
    files: await Promise.all(files.map(async f => ({ path: f.path, fileType: f.path.startsWith('packages/') ? 'package' : 'subject', checksum: await sha256(f.text) }))),
  }
  return [{ path: 'manifest.json', text: serialize(manifest) }, ...files]
}

export type CombineIssue = {
  code: 'set.noManifest' | 'set.missingFile' | 'set.checksum' | 'set.unlisted' | 'set.otherLibrary' | 'set.notJson' | 'set.wrongType' | 'set.conflict' | 'set.missingRequirements'
  path: string
  count?: number
}

/**
 * Check a set against its manifest and combine it into one backup-shaped document
 * for full schema and domain validation. Returns issues instead of throwing.
 */
export async function combineSubjectSet(files: ReadonlyMap<string, string>): Promise<{ ok: true; document: Record<string, unknown> } | { ok: false; issues: CombineIssue[] }> {
  const issues: CombineIssue[] = []
  const manifestPath = [...files.keys()].find(p => p === 'manifest.json' || p.endsWith('/manifest.json'))
  if (!manifestPath) return { ok: false, issues: [{ code: 'set.noManifest', path: '' }] }
  const root = manifestPath.slice(0, -'manifest.json'.length)
  let manifest: { schemaVersion?: string; header?: DocumentHeader; library?: unknown; files?: { path: string; fileType: string; checksum: string }[] }
  try { manifest = JSON.parse(files.get(manifestPath)!) } catch { return { ok: false, issues: [{ code: 'set.notJson', path: manifestPath }] } }
  if (manifest.header?.fileType !== 'manifest') return { ok: false, issues: [{ code: 'set.wrongType', path: manifestPath }] }
  const out: Record<string, unknown[]> = { categories: [], requirements: [], requirementVersions: [], packages: [], packageVersions: [], relations: [] }
  const listed = new Set<string>()
  for (const entry of manifest.files ?? []) {
    const path = root + entry.path
    listed.add(path)
    const text = files.get(path)
    if (text === undefined) { issues.push({ code: 'set.missingFile', path: entry.path }); continue }
    if ((await sha256(text)) !== entry.checksum) { issues.push({ code: 'set.checksum', path: entry.path }); continue }
    let doc: Record<string, unknown> & { header?: DocumentHeader }
    try { doc = JSON.parse(text) } catch { issues.push({ code: 'set.notJson', path: entry.path }); continue }
    if (doc.header?.fileType !== entry.fileType) { issues.push({ code: 'set.wrongType', path: entry.path }); continue }
    if (doc.header?.libraryId !== manifest.header?.libraryId) { issues.push({ code: 'set.otherLibrary', path: entry.path }); continue }
    for (const k of Object.keys(out)) if (Array.isArray(doc[k])) out[k].push(...(doc[k] as unknown[]))
  }
  for (const p of files.keys()) if (p.startsWith(root) && p.endsWith('.json') && p !== manifestPath && !listed.has(p)) issues.push({ code: 'set.unlisted', path: p.slice(root.length) })
  // The same object may appear in several files (shared categories); copies must be identical.
  for (const k of Object.keys(out)) {
    const seen = new Map<string, string>()
    out[k] = out[k].filter(o => {
      const id = (o as { id: string }).id, json = JSON.stringify(o)
      const prev = seen.get(id)
      if (prev === undefined) { seen.set(id, json); return true }
      if (prev !== json) issues.push({ code: 'set.conflict', path: `${k}/${id}` })
      return false
    })
    out[k].sort((a, b) => ((a as { id: string }).id < (b as { id: string }).id ? -1 : 1))
  }
  if (issues.length) return { ok: false, issues }
  return {
    ok: true,
    document: {
      schemaVersion: manifest.schemaVersion ?? SCHEMA_VERSION,
      header: { ...manifest.header, fileType: 'backup', comment: 'Combined from a per-subject set' },
      library: manifest.library,
      ...out,
      projects: [],
      projectBaselines: [],
    },
  }
}

const COLLECTIONS = ['categories', 'requirements', 'requirementVersions', 'packages', 'packageVersions', 'relations'] as const
type Loose = Record<(typeof COLLECTIONS)[number], { id: string }[]>

/**
 * Subject and package files without a manifest: one file, several files chosen together, or a ZIP
 * without manifest.json (e.g. files copied out of a data repository). Checksums cannot be checked.
 * Requirement versions a package refers to may come from the other files or, if they are already in
 * the local library with the same ID, from there; otherwise the import stops with set.missingRequirements.
 */
export function combineLooseFiles(
  files: ReadonlyMap<string, string>,
  existing?: LibraryData,
): { ok: true; document: Record<string, unknown> } | { ok: false; issues: CombineIssue[] } {
  const issues: CombineIssue[] = []
  const out = Object.fromEntries(COLLECTIONS.map((k) => [k, []])) as unknown as Loose
  let first: (Record<string, unknown> & { header?: DocumentHeader; schemaVersion?: string; library?: { id: string } }) | undefined
  for (const [path, text] of files) {
    let doc: Record<string, unknown> & { header?: DocumentHeader; schemaVersion?: string; library?: { id: string } }
    try {
      doc = JSON.parse(text)
    } catch {
      issues.push({ code: 'set.notJson', path })
      continue
    }
    if (doc.header?.fileType !== 'subject' && doc.header?.fileType !== 'package') {
      issues.push({ code: 'set.wrongType', path })
      continue
    }
    if (first && doc.header.libraryId !== first.header?.libraryId) {
      issues.push({ code: 'set.otherLibrary', path })
      continue
    }
    first ??= doc
    for (const k of COLLECTIONS) if (Array.isArray(doc[k])) out[k].push(...(doc[k] as { id: string }[]))
  }
  if (!first) return { ok: false, issues: issues.length ? issues : [{ code: 'set.wrongType', path: '' }] }

  // Requirement versions referenced by packages but not in the files: take them from the local library.
  const have = new Set(out.requirementVersions.map((v) => v.id))
  const refs = (items: { kind: string; requirementVersionId?: string; children?: unknown[] }[], acc: string[] = []): string[] => {
    for (const n of items) n.kind === 'section' ? refs(n.children as never, acc) : acc.push(n.requirementVersionId!)
    return acc
  }
  for (const pv of out.packageVersions as unknown as { packageId: string; items: never[] }[]) {
    const missing = refs(pv.items).filter((id) => !have.has(id))
    const fromLocal = missing.map((id) => existing?.requirementVersions.find((v) => v.id === id)).filter((v): v is NonNullable<typeof v> => !!v)
    for (const v of fromLocal) {
      have.add(v.id)
      out.requirementVersions.push(v)
      for (const o of existing!.requirementVersions.filter((x) => x.requirementId === v.requirementId)) if (!have.has(o.id)) (have.add(o.id), out.requirementVersions.push(o))
      const r = existing!.requirements.find((x) => x.id === v.requirementId)
      if (r) out.requirements.push(r)
      const cats = new Set([r?.primarySubjectAreaId, ...(r?.categoryIds ?? [])])
      for (const cat of existing!.categories.filter((x) => cats.has(x.id)))
        for (let k: typeof cat | undefined = cat; k; k = existing!.categories.find((x) => x.id === k!.parentId)) out.categories.push(k)
    }
    const still = missing.length - fromLocal.length
    if (still > 0) {
      const code = (out.packages as unknown as { id: string; code: string }[]).find((p) => p.id === pv.packageId)?.code ?? pv.packageId
      issues.push({ code: 'set.missingRequirements', path: code, count: still })
    }
  }
  for (const k of COLLECTIONS) {
    const seen = new Map<string, string>()
    out[k] = out[k].filter((o) => {
      const json = JSON.stringify(o)
      const prev = seen.get(o.id)
      if (prev === undefined) return (seen.set(o.id, json), true)
      if (prev !== json && k !== 'categories') issues.push({ code: 'set.conflict', path: `${k}/${o.id}` })
      return false
    })
    out[k].sort((a, b) => (a.id < b.id ? -1 : 1))
  }
  if (issues.length) return { ok: false, issues }
  return {
    ok: true,
    document: {
      schemaVersion: first.schemaVersion ?? SCHEMA_VERSION,
      header: {
        ...first.header,
        fileType: 'backup',
        title: (first.library as { name?: string } | undefined)?.name ?? first.header!.title,
        comment: 'Combined from subject/package files without manifest',
      },
      library: first.library,
      ...out,
      projects: [],
      projectBaselines: [],
    },
  }
}
