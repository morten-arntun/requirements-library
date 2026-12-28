import type { ProjectBaseline } from '../../core/models'
import { formatDate } from '../../core/time'
import type { TranslateFn } from '../i18n/I18nContext'

/** "Grunnlag 2 – publisert 2026-12-28" / "Grunnlag 3 – utkast". */
export function baselineLabel(t: TranslateFn, b: ProjectBaseline): string {
  return b.status === 'published' && b.publishedAt
    ? t('project.baseline.optionPublished', { n: b.versionNumber, date: formatDate(b.publishedAt) })
    : t('project.baseline.optionDraft', { n: b.versionNumber })
}
