import type { ValidationIssue } from '../../core/validation/schemaValidator'
import { cx } from '../components'
import { useI18n } from '../i18n/I18nContext'
import { issueMessage, MAX_SHOWN_ISSUES } from './issues'

export interface IssueListProps {
  title: string
  issues: ValidationIssue[]
  tone: 'error' | 'conflict' | 'warning'
}

const tones = {
  error: 'border-red-300 bg-red-50 text-red-950',
  conflict: 'border-red-300 bg-red-50 text-red-950',
  warning: 'border-amber-300 bg-amber-50 text-amber-950',
}

export function IssueList({ title, issues, tone }: IssueListProps) {
  const { t, formatNumber } = useI18n()
  if (!issues.length) return null
  const shown = issues.slice(0, MAX_SHOWN_ISSUES)
  return (
    <section className={cx('min-w-0 rounded border p-3', tones[tone])} aria-label={title}>
      <h3 className="text-sm font-semibold">
        {title} ({formatNumber(issues.length)})
      </h3>
      <ul className="mt-2 flex flex-col gap-2 text-sm">
        {shown.map((issue, i) => (
          <li key={`${issue.path}|${issue.code}|${i}`} className="min-w-0">
            <p className="break-words">{issueMessage(t, issue)}</p>
            <p className="mt-0.5 flex flex-wrap gap-x-2 text-xs">
              <span>
                <span className="sr-only">{t('io.issue.path')}: </span>
                <code className="rounded-sm bg-white/70 px-1 font-mono break-all">{issue.path}</code>
              </span>
              {typeof issue.params.source === 'string' && (
                <span>{t(issue.params.source === 'library' ? 'import.source.library' : 'import.source.import')}</span>
              )}
              {typeof issue.params.firstPath === 'string' && (
                <span>
                  {t('io.issue.firstPath')}{' '}
                  <code className="rounded-sm bg-white/70 px-1 font-mono break-all">{issue.params.firstPath}</code>
                  {typeof issue.params.firstSource === 'string' &&
                    ` (${t(issue.params.firstSource === 'library' ? 'import.source.library' : 'import.source.import')})`}
                </span>
              )}
            </p>
          </li>
        ))}
      </ul>
      {issues.length > shown.length && (
        <p className="mt-2 text-xs font-medium">{t('io.issue.more', { count: formatNumber(issues.length - shown.length) })}</p>
      )}
    </section>
  )
}
