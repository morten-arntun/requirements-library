import type { LibraryData, PackageNode, PackageVersion, RequirementVersion } from '../../core/models'
import { resolveReference } from '../packages/queries'

/** Kind of numbered block. Format 1.3 has tables only; figures arrive with format 1.4. */
export type BlockKind = 'table' | 'figure'

/** Numbers for one displayed occurrence of a requirement version, keyed by block ID. */
export type BlockNumbers = ReadonlyMap<string, { kind: BlockKind; number: number }>

/** Text split into plain runs and generated block labels. */
export type Segment =
  | { kind: 'text'; text: string }
  | { kind: 'ref'; blockId: string; target?: { kind: BlockKind; number: number } }

const kindOf = (block: { type: string }): BlockKind => (block.type === 'illustration' ? 'figure' : 'table')

/**
 * Assigns independent table and figure numbers to a sequence of occurrences in reading order.
 * Counters start at 1 per output document and are never reset by sections or packages.
 */
export function numberBlocks(versions: readonly RequirementVersion[]): BlockNumbers[] {
  const counters: Record<BlockKind, number> = { table: 0, figure: 0 }
  return versions.map((version) => {
    const numbers = new Map<string, { kind: BlockKind; number: number }>()
    for (const block of version.contentBlocks ?? []) {
      const kind = kindOf(block)
      numbers.set(block.id, { kind, number: ++counters[kind] })
    }
    return numbers
  })
}

/** Local numbering for a standalone requirement preview. */
export const localNumbers = (version: RequirementVersion): BlockNumbers => numberBlocks([version])[0]

/**
 * Splits the stored wording at reference offsets (Unicode code points, before insertions).
 * A reference whose target is not in `numbers` is returned without a target so the caller
 * can show it as unresolved instead of silently dropping it.
 */
export function segmentText(version: Pick<RequirementVersion, 'text' | 'blockReferences'>, numbers: BlockNumbers): Segment[] {
  const chars = Array.from(version.text)
  const segments: Segment[] = []
  let at = 0
  for (const ref of version.blockReferences ?? []) {
    const offset = Math.min(Math.max(ref.offset, at), chars.length)
    if (offset > at) segments.push({ kind: 'text', text: chars.slice(at, offset).join('') })
    segments.push({ kind: 'ref', blockId: ref.blockId, target: numbers.get(ref.blockId) })
    at = offset
  }
  if (at < chars.length) segments.push({ kind: 'text', text: chars.slice(at).join('') })
  return segments
}

/** Converts a UTF-16 index (e.g. textarea selectionStart) into a code point offset. */
export const codePointOffset = (text: string, utf16Index: number) => Array.from(text.slice(0, utf16Index)).length

/** Inserts a reference at `offset`, after any existing references at the same offset. */
export function insertReference<T extends { offset: number; blockId: string }>(refs: readonly T[], ref: T): T[] {
  const index = refs.findIndex((r) => r.offset > ref.offset)
  return index < 0 ? [...refs, ref] : [...refs.slice(0, index), ref, ...refs.slice(index)]
}

/** Document tree for a package version. Keys identify occurrences (node paths), so repeats stay distinct. */
export type DocNode =
  | { kind: 'section'; key: string; title: string; depth: number; children: DocNode[] }
  | { kind: 'requirement'; key: string; version?: RequirementVersion; code?: string; numbers: BlockNumbers }

/** Requirement occurrence keys of a package version in reading order. */
export function occurrenceKeys(pv: PackageVersion): string[] {
  const keys: string[] = []
  const walk = (items: PackageNode[], base: string) =>
    items.forEach((n, i) => {
      const key = base ? `${base}.${i}` : String(i)
      if (n.kind === 'section') walk(n.children, key)
      else keys.push(key)
    })
  walk(pv.items, '')
  return keys
}

/**
 * Builds the document for the selected occurrences. Excluded requirements consume no number,
 * and sections without any selected requirement are left out.
 */
export function buildPackageDocument(data: LibraryData, pv: PackageVersion, excluded: ReadonlySet<string> = new Set()): DocNode[] {
  const pending: { node: Extract<DocNode, { kind: 'requirement' }>; version?: RequirementVersion }[] = []
  const walk = (items: PackageNode[], base: string, depth: number): DocNode[] =>
    items.flatMap((n, i): DocNode[] => {
      const key = base ? `${base}.${i}` : String(i)
      if (n.kind === 'section') {
        const children = walk(n.children, key, depth + 1)
        return children.length ? [{ kind: 'section', key, title: n.title, depth, children }] : []
      }
      if (excluded.has(key)) return []
      const resolved = resolveReference(data, n.requirementVersionId)
      const node: Extract<DocNode, { kind: 'requirement' }> = { kind: 'requirement', key, version: resolved.version, code: resolved.code, numbers: new Map() }
      pending.push({ node, version: resolved.version })
      return [node]
    })
  const tree = walk(pv.items, '', 1)
  const present = pending.filter((p) => p.version)
  numberBlocks(present.map((p) => p.version!)).forEach((numbers, i) => (present[i].node.numbers = numbers))
  return tree
}
