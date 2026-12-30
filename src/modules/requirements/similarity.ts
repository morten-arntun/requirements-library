/**
 * Near-duplicate detection for requirement wording (title + text + table cells).
 * Language-light: lowercases, strips punctuation and common Norwegian/English
 * function words, then compares word sets (Jaccard) and word pairs (Dice).
 * Candidate pairs come from an inverted index, so large imports stay fast.
 */
import type { LibraryData, RequirementVersion } from '../../core/models'
import { displayVersion, lifecycleStatus } from './derived'

const STOP = new Set(('og i å skal bør som for med til av på er en et ei den det de at om ved fra eller ikke kan være være skal må ' +
  'the and or of to a an in on for with by be is are shall should must not as at from that this').split(' '))

export function words(s: string): string[] {
  return s.toLocaleLowerCase('nb').normalize('NFC').replace(/[^\p{L}\p{N}]+/gu, ' ').split(' ').filter(w => w.length > 1 && !STOP.has(w))
}

export function versionWords(v: Pick<RequirementVersion, 'title' | 'text' | 'contentBlocks'>): string[] {
  const cells = (v.contentBlocks ?? []).flatMap(b => (b.type === 'table' ? [...(b.headings ?? []), ...b.rows.flat()] : []))
  return words([v.title, v.text, ...cells].join(' '))
}

interface Sig { set: Set<string>; pairs: Set<string> }
const sig = (w: string[]): Sig => ({ set: new Set(w), pairs: new Set(w.slice(1).map((x, i) => w[i] + ' ' + x)) })

function overlap(a: Set<string>, b: Set<string>) {
  let n = 0
  const [small, big] = a.size <= b.size ? [a, b] : [b, a]
  for (const x of small) if (big.has(x)) n++
  return n
}

/** 0..1. Average of word-set Jaccard and word-pair Dice. */
export function similarity(a: Sig, b: Sig): number {
  if (!a.set.size || !b.set.size) return 0
  const i = overlap(a.set, b.set)
  const jac = i / (a.set.size + b.set.size - i)
  const pi = overlap(a.pairs, b.pairs)
  const dice = a.pairs.size + b.pairs.size ? (2 * pi) / (a.pairs.size + b.pairs.size) : jac
  return (jac + dice) / 2
}

export interface DuplicatePair { a: string; b: string; score: number }

function signatures(data: LibraryData) {
  const out = new Map<string, Sig>()
  for (const r of data.requirements) {
    if (lifecycleStatus(r) === 'withdrawn') continue
    const v = displayVersion(data, r.id)
    if (v) out.set(r.id, sig(versionWords(v)))
  }
  return out
}

/** Pairs at or above `threshold`, highest first. */
export function findDuplicates(data: LibraryData, threshold = 0.6): DuplicatePair[] {
  const sigs = signatures(data)
  const index = new Map<string, string[]>()
  for (const [id, s] of sigs) for (const w of s.set) (index.get(w) ?? index.set(w, []).get(w)!).push(id)
  const maxPosting = Math.max(50, Math.ceil(sigs.size * 0.2)) // skip words common to many requirements
  const shared = new Map<string, number>()
  for (const ids of index.values()) {
    if (ids.length < 2 || ids.length > maxPosting) continue
    for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
      const k = ids[i] < ids[j] ? ids[i] + '|' + ids[j] : ids[j] + '|' + ids[i]
      shared.set(k, (shared.get(k) ?? 0) + 1)
    }
  }
  const pairs: DuplicatePair[] = []
  for (const [k, n] of shared) {
    if (n < 2) continue
    const [a, b] = k.split('|')
    const score = similarity(sigs.get(a)!, sigs.get(b)!)
    if (score >= threshold) pairs.push({ a, b, score })
  }
  return pairs.sort((x, y) => y.score - x.score || x.a.localeCompare(y.a) || x.b.localeCompare(y.b))
}

/** Most similar other requirements to one requirement. */
export function similarTo(data: LibraryData, requirementId: string, limit = 5, threshold = 0.45): DuplicatePair[] {
  const sigs = signatures(data)
  const me = sigs.get(requirementId)
  if (!me) return []
  const out: DuplicatePair[] = []
  for (const [id, s] of sigs) {
    if (id === requirementId) continue
    const score = similarity(me, s)
    if (score >= threshold) out.push({ a: requirementId, b: id, score })
  }
  return out.sort((x, y) => y.score - x.score).slice(0, limit)
}
