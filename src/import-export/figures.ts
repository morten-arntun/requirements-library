import type { LibraryData, RequirementVersion } from '../core/models'
import { checkSvg } from '../core/svg'

/** Figures that fail the current policy, labelled "<code> v<n>" (or the version ID for drafts). */
export function blockedFigures(data: Pick<LibraryData, 'requirements'>, versions: readonly RequirementVersion[]): string[] {
  const out: string[] = []
  for (const v of versions)
    for (const b of v.contentBlocks ?? [])
      if (b.type === 'illustration' && !checkSvg(b.content).ok) {
        const code = data.requirements.find((r) => r.id === v.requirementId)?.code ?? v.id
        out.push(`${code} v${v.versionNumber}`)
      }
  return [...new Set(out)]
}

/** Thrown when a sharing, project or document export would contain a blocked figure. */
export class FigureExportError extends Error {
  readonly items: string[]
  constructor(items: string[]) {
    super('svg.export.blocked')
    this.name = 'FigureExportError'
    this.items = items
  }
}

/** Blocks the export instead of omitting a figure. Complete backups are lossless and never call this. */
export function assertFiguresExportable(data: Pick<LibraryData, 'requirements'>, versions: readonly RequirementVersion[]) {
  const items = blockedFigures(data, versions)
  if (items.length) throw new FigureExportError(items)
}
