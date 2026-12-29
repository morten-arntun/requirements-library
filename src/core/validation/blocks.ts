import type { RequirementVersion, TableBlock } from '../models'
import { error } from './issues'
import type { ValidationIssue } from './schemaValidator'

export function incompleteBlock(b: TableBlock) {
  return !b.title?.trim() || !b.role || (b.captionMode === 'custom' && !b.captionText?.trim()) ||
    !b.rows.some(row => row.some(cell => cell.trim()))
}

export function validateBlocks(v: RequirementVersion, index: number): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  const ids = new Set<string>()
  const base = '/requirementVersions/' + index
  for (const [i, block] of (v.contentBlocks ?? []).entries()) {
    const path = base + '/contentBlocks/' + i
    if (ids.has(block.id)) issues.push(error(path + '/id', 'req.block.duplicate'))
    ids.add(block.id)
    const width = block.rows[0]?.length
    if (!width || block.rows.some(row => row.length !== width) || (block.headings && block.headings.length !== width))
      issues.push(error(path, 'req.block.shape'))
    if (v.status === 'published' && incompleteBlock(block)) issues.push(error(path, 'req.block.incomplete'))
  }
  if (v.blockReferences?.length) {
    const length = Array.from(v.text).length
    let last = 0
    for (const [i, ref] of v.blockReferences.entries()) {
      if (ref.offset < last || ref.offset > length || !ids.has(ref.blockId))
        issues.push(error(base + '/blockReferences/' + i, 'req.block.invalidReference'))
      last = ref.offset
    }
  }
  return issues
}
