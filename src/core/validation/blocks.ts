import type { FigureBlock, RequirementVersion, TableBlock } from '../models'
import { checkSvg } from '../svg'
import { error } from './issues'
import type { ValidationIssue } from './schemaValidator'

export function incompleteBlock(b: TableBlock | FigureBlock) {
  return !b.title?.trim() || !b.role || (b.captionMode === 'custom' && !b.captionText?.trim()) ||
    (b.type === 'table' && !b.rows.some(row => row.some(cell => cell.trim())))
}

/** Marker in issue params for SVG policy failures (see import quarantine). */
export const SVG_ISSUE = 'svgPolicy'

export function validateBlocks(v: RequirementVersion, index: number): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  const ids = new Set<string>()
  const base = '/requirementVersions/' + index
  for (const [i, block] of (v.contentBlocks ?? []).entries()) {
    const path = base + '/contentBlocks/' + i
    if (ids.has(block.id)) issues.push(error(path + '/id', 'req.block.duplicate'))
    ids.add(block.id)
    if (block.type === 'illustration') {
      // Every input and use is checked against the current policy, regardless of sanitizationVersion.
      const check = checkSvg(block.content)
      if (!check.ok) {
        const [first] = check.failures
        issues.push(error(path + '/svg', first.code, {
          ...first.params, [SVG_ISSUE]: first.kind, quarantinable: check.failures.every(f => f.kind === 'policy'),
          versionId: v.id, blockId: block.id, published: v.status === 'published',
        }))
      }
      if (v.status === 'published' && incompleteBlock(block)) issues.push(error(path, 'req.block.incomplete'))
      continue
    }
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
