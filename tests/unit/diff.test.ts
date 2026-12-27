import { describe, expect, it } from 'vitest'
import { diffLines, diffTokens, diffWords, hasChanges, tokenizeWords, type DiffSegment } from '../../src/modules/revisions/diff'

const oldOf = (s: DiffSegment[]) => s.filter((x) => x.op !== 'insert').map((x) => x.text).join('')
const newOf = (s: DiffSegment[]) => s.filter((x) => x.op !== 'delete').map((x) => x.text).join('')

/** Classic LCS length for checking minimality. */
function lcs(a: string[], b: string[]): number {
  const dp = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0))
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++) dp[i][j] = a[i - 1] === b[j - 1] ? dp[i - 1][j - 1] + 1 : Math.max(dp[i - 1][j], dp[i][j - 1])
  return dp[a.length][b.length]
}

describe('diff', () => {
  it('diffs words and keeps whitespace', () => {
    expect(diffWords('The device shall work.', 'The device should work.')).toEqual([
      { op: 'equal', text: 'The device ' },
      { op: 'delete', text: 'shall' },
      { op: 'insert', text: 'should' },
      { op: 'equal', text: ' work.' },
    ])
  })

  it('handles empty and identical inputs', () => {
    expect(diffWords('', '')).toEqual([])
    expect(diffWords('a b', 'a b')).toEqual([{ op: 'equal', text: 'a b' }])
    expect(hasChanges(diffWords('a b', 'a b'))).toBe(false)
    expect(diffWords('', 'new text')).toEqual([{ op: 'insert', text: 'new text' }])
    expect(diffWords('old', '')).toEqual([{ op: 'delete', text: 'old' }])
  })

  it('treats line breaks as tokens', () => {
    expect(tokenizeWords('a  b\nc')).toEqual(['a', '  ', 'b', '\n', 'c'])
    const d = diffWords('line one\nline two', 'line one\nline 2\nline three')
    expect(oldOf(d)).toBe('line one\nline two')
    expect(newOf(d)).toBe('line one\nline 2\nline three')
  })

  it('diffs lines', () => {
    expect(diffLines('a\nb\nc\n', 'a\nB\nc\n')).toEqual([
      { op: 'equal', text: 'a\n' },
      { op: 'delete', text: 'b\n' },
      { op: 'insert', text: 'B\n' },
      { op: 'equal', text: 'c\n' },
    ])
  })

  it('reconstructs both inputs and is minimal (random)', () => {
    let seed = 7
    const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31)
    const alphabet = ['a', 'b', 'c', 'd']
    for (let n = 0; n < 300; n++) {
      const a = Array.from({ length: Math.floor(rnd() * 12) }, () => alphabet[Math.floor(rnd() * 4)])
      const b = Array.from({ length: Math.floor(rnd() * 12) }, () => alphabet[Math.floor(rnd() * 4)])
      const d = diffTokens(a, b)
      expect(oldOf(d)).toBe(a.join(''))
      expect(newOf(d)).toBe(b.join(''))
      const equalTokens = d.filter((s) => s.op === 'equal').reduce((sum, s) => sum + s.text.length, 0)
      expect(equalTokens).toBe(lcs(a, b))
    }
  })

  it('stays fast and bounded on large, very different texts', () => {
    const a = Array.from({ length: 5000 }, (_, i) => `w${i}`).join(' ')
    const b = Array.from({ length: 5000 }, (_, i) => `x${i}`).join(' ')
    const t = performance.now()
    const d = diffWords(a, b)
    expect(performance.now() - t).toBeLessThan(3000)
    expect(oldOf(d)).toBe(a)
    expect(newOf(d)).toBe(b)
  })
})
