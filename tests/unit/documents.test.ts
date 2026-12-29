import { describe, expect, it } from 'vitest'
import type { LibraryData, PackageVersion, RequirementVersion, TableBlock } from '../../src/core/models'
import { buildPackageDocument, codePointOffset, insertReference, localNumbers, numberBlocks, occurrenceKeys, segmentText, type DocNode } from '../../src/modules/documents'

const table = (id: string): TableBlock => ({ id, type: 'table', title: id, role: 'normative', rows: [['x']] }) as TableBlock
const version = (id: string, blocks: string[], text = 'Se .', refs: { offset: number; blockId: string }[] = []) =>
  ({ id, requirementId: 'r-' + id, text, contentBlocks: blocks.map(table), blockReferences: refs }) as unknown as RequirementVersion

describe('block numbering', () => {
  it('numbers tables across occurrences without resetting', () => {
    const n = numberBlocks([version('a', ['t1', 't2']), version('b', []), version('c', ['t3'])])
    expect(n.map((m) => [...m.values()].map((v) => v.number))).toEqual([[1, 2], [], [3]])
  })

  it('uses local numbering for a standalone requirement', () => {
    expect(localNumbers(version('a', ['t1', 't2'])).get('t2')).toEqual({ kind: 'table', number: 2 })
  })

  it('splits text at code point offsets and keeps unresolved references visible', () => {
    const v = version('a', ['t1'], 'Æ😀 se . og .', [{ offset: 6, blockId: 't1' }, { offset: 11, blockId: 'missing' }])
    expect(segmentText(v, localNumbers(v))).toEqual([
      { kind: 'text', text: 'Æ😀 se ' },
      { kind: 'ref', blockId: 't1', target: { kind: 'table', number: 1 } },
      { kind: 'text', text: '. og ' },
      { kind: 'ref', blockId: 'missing', target: undefined },
      { kind: 'text', text: '.' },
    ])
  })

  it('converts UTF-16 caret positions and inserts after equal offsets', () => {
    expect(codePointOffset('😀ab', 3)).toBe(2)
    const refs = [{ offset: 1, blockId: 'a' }, { offset: 3, blockId: 'b' }]
    expect(insertReference(refs, { offset: 1, blockId: 'c' }).map((r) => r.blockId)).toEqual(['a', 'c', 'b'])
  })
})

describe('package document', () => {
  const v1 = version('v1', ['t1', 't2', 't3', 't4'])
  const v2 = version('v2', ['t5'], 'Se .', [{ offset: 3, blockId: 't5' }])
  const data = {
    requirements: [{ id: 'r-v1', code: 'NFK-SD-0001' }, { id: 'r-v2', code: 'NFK-SD-0002' }],
    requirementVersions: [v1, v2],
  } as unknown as LibraryData
  const pv = {
    items: [
      { kind: 'section', title: 'A', children: [{ kind: 'requirement', requirementVersionId: 'v1' }] },
      { kind: 'section', title: 'B', children: [{ kind: 'requirement', requirementVersionId: 'v2' }, { kind: 'requirement', requirementVersionId: 'v2' }] },
    ],
  } as unknown as PackageVersion
  const reqs = (nodes: DocNode[]): Extract<DocNode, { kind: 'requirement' }>[] =>
    nodes.flatMap((n) => (n.kind === 'section' ? reqs(n.children) : [n]))

  it('numbers in reading order and gives repeated requirements their own numbers', () => {
    const doc = buildPackageDocument(data, pv)
    expect(occurrenceKeys(pv)).toEqual(['0.0', '1.0', '1.1'])
    const [, first, second] = reqs(doc)
    expect(first.numbers.get('t5')?.number).toBe(5)
    expect(second.numbers.get('t5')?.number).toBe(6)
  })

  it('renumbers a selected subset from 1 and drops empty sections', () => {
    const doc = buildPackageDocument(data, pv, new Set(['0.0', '1.1']))
    expect(doc.map((n) => n.kind === 'section' && n.title)).toEqual(['B'])
    const [only] = reqs(doc)
    expect(only.code).toBe('NFK-SD-0002')
    expect(segmentText(only.version!, only.numbers)[1]).toMatchObject({ target: { number: 1 } })
  })
})
