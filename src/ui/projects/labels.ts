import type { ProjectBaseline } from '../../core/models'
import { formatDate } from '../../core/time'
import type { TranslateFn } from '../i18n/I18nContext'
import { routeHref } from '../routing'

/** "Grunnlag 2 – publisert 2026-12-28" / "Grunnlag 3 – utkast". */
export function baselineLabel(t: TranslateFn, b: ProjectBaseline): string {
  return b.status === 'published' && b.publishedAt
    ? t('project.baseline.optionPublished', { n: b.versionNumber, date: formatDate(b.publishedAt) })
    : t('project.baseline.optionDraft', { n: b.versionNumber })
}

/** Link to a requirement as pinned in a project: opens that version, with a way back to the project. */
export function pinnedHref(
  r: { code: string; entry: { requirementId: string }; versionNumber?: number; newerVersion?: number },
  project?: string,
  /** Where in the project the link is: a tab or an open package, shown in the path on the requirement page. */
  from: { tab?: string; package?: string } = {},
) {
  return routeHref({
    view: 'requirement',
    id: r.code || r.entry.requirementId,
    ...(r.newerVersion && r.versionNumber ? { version: r.versionNumber } : {}),
    ...(project ? { project, ...from } : {}),
  })
}
