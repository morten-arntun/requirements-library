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

/** Warning codes that are collapsed into one group when they occur more than once. */
const GROUPED: Record<string, 'io.issue.group.duplicateTitle' | 'io.issue.group.identicalContent' | 'io.issue.group.newSubjectArea'> = {
  'import.duplicateTitle': 'io.issue.group.duplicateTitle',
  'import.identicalContent': 'io.issue.group.identicalContent',
  'import.newSubjectArea': 'io.issue.group.newSubjectArea',
}

export function IssueList({ title, issues, tone }: IssueListProps) {
  const { t, formatNumber } = useI18n()
  if (!issues.length) return null
  const groups = new Map<string, ValidationIssue[]>()
  const single: ValidationIssue[] = []
  for (const i of issues) {
    if (GROUPED[i.code]) groups.set(i.code, [...(groups.get(i.code) ?? []), i])
    else single.push(i)
  }
  for (const [code, list] of groups) if (list.length < 2) (single.push(...list), groups.delete(code))
  return (
    <section className={cx('min-w-0 rounded border p-3', tones[tone])} aria-label={title}>
      <h3 className="text-sm font-semibold">
        {title} ({formatNumber(issues.length)})
      </h3>
      {[...groups].map(([code, list]) => (
        <details key={code} className="mt-2 min-w-0" data-testid="issue-group">
          <summary className="cursor-pointer text-sm font-medium">
            {t(GROUPED[code])} ({formatNumber(list.length)})
          </summary>
          <Items issues={list} />
        </details>
      ))}
      {single.length > 0 && <Items issues={single} />}
    </section>
  )
}

function Items({ issues }: { issues: ValidationIssue[] }) {
  const { t, formatNumber } = useI18n()
  const shown = issues.slice(0, MAX_SHOWN_ISSUES)
  return (
    <>
      <ul className="mt-2 flex flex-col gap-2 text-sm">
        {shown.map((issue, i) => (
          <li key={`${issue.path}|${issue.code}|${i}`} className="min-w-0">
            <p className="break-words">
              {typeof issue.params.name === 'string' && issue.params.name && <span className="font-medium">{issue.params.name}: </span>}
              {issueMessage(t, issue)}
            </p>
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
    </>
  )
}
