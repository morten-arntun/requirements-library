/**
 * Plain-text comparison at word or line level (docs/data-model.md "Requirement Text").
 * Myers O(ND) shortest edit script over tokens; no dependencies. Output segments
 * concatenate back to the inputs: equal+delete = old text, equal+insert = new text.
 */
export type DiffOp = 'equal' | 'insert' | 'delete'

export interface DiffSegment {
  op: DiffOp
  text: string
}

/** Words, whitespace runs and line breaks as separate tokens. */
export function tokenizeWords(s: string): string[] {
  return s.match(/\n|[^\S\n]+|[^\s]+/g) ?? []
}

/** Lines including their trailing \n (the last line may have none). */
export function tokenizeLines(s: string): string[] {
  return s.match(/[^\n]*\n|[^\n]+$/g) ?? []
}

/** Myers diff over two token arrays. */
export function diffTokens(a: readonly string[], b: readonly string[]): DiffSegment[] {
  // Trim common prefix/suffix: cheap and keeps the core small for typical edits.
  let start = 0
  while (start < a.length && start < b.length && a[start] === b[start]) start++
  let endA = a.length
  let endB = b.length
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) {
    endA--
    endB--
  }
  const out: DiffSegment[] = []
  const push = (op: DiffOp, text: string) => {
    if (!text) return
    const last = out[out.length - 1]
    if (last && last.op === op) last.text += text
    else out.push({ op, text })
  }
  push('equal', a.slice(0, start).join(''))
  for (const [op, tok] of myers(a.slice(start, endA), b.slice(start, endB))) push(op, tok)
  push('equal', a.slice(endA).join(''))
  return out
}

/** Above this edit distance the middle part is shown as one replacement (bounded memory). */
const MAX_EDIT_DISTANCE = 2000

function myers(a: readonly string[], b: readonly string[]): [DiffOp, string][] {
  const n = a.length
  const m = b.length
  const coarse = (): [DiffOp, string][] => [...a.map((t): [DiffOp, string] => ['delete', t]), ...b.map((t): [DiffOp, string] => ['insert', t])]
  if (n === 0 || m === 0) return coarse()
  const max = Math.min(n + m, MAX_EDIT_DISTANCE)
  const offset = max + 1
  const v = new Int32Array(2 * max + 3)
  // trace[d] = V before step d, for k in [-d-1, d+1] (index k + d + 1).
  const trace: Int32Array[] = []
  let done = false
  for (let d = 0; d <= max && !done; d++) {
    trace.push(v.slice(offset - d - 1, offset + d + 2))
    for (let k = -d; k <= d; k += 2) {
      let x = k === -d || (k !== d && v[offset + k - 1] < v[offset + k + 1]) ? v[offset + k + 1] : v[offset + k - 1] + 1
      let y = x - k
      while (x < n && y < m && a[x] === b[y]) {
        x++
        y++
      }
      v[offset + k] = x
      if (x >= n && y >= m) {
        done = true
        break
      }
    }
  }
  if (!done) return coarse()

  const ops: [DiffOp, string][] = []
  let x = n
  let y = m
  for (let d = trace.length - 1; d >= 0; d--) {
    const vd = trace[d]
    const at = (k: number) => vd[k + d + 1]
    const k = x - y
    const prevK = k === -d || (k !== d && at(k - 1) < at(k + 1)) ? k + 1 : k - 1
    const prevX = at(prevK)
    const prevY = prevX - prevK
    while (x > prevX && y > prevY) {
      ops.push(['equal', a[x - 1]])
      x--
      y--
    }
    if (d > 0) {
      if (x === prevX) ops.push(['insert', b[prevY]])
      else ops.push(['delete', a[prevX]])
    }
    x = prevX
    y = prevY
  }
  return ops.reverse()
}

/** Word-level diff of two plain texts (whitespace and line breaks preserved). */
export function diffWords(oldText: string, newText: string): DiffSegment[] {
  return diffTokens(tokenizeWords(oldText), tokenizeWords(newText))
}

/** Line-level diff of two plain texts. */
export function diffLines(oldText: string, newText: string): DiffSegment[] {
  return diffTokens(tokenizeLines(oldText), tokenizeLines(newText))
}

/** True if the diff has any insert or delete. */
export function hasChanges(segments: readonly DiffSegment[]): boolean {
  return segments.some((s) => s.op !== 'equal')
}
