import { useId, type ReactNode, type TextareaHTMLAttributes } from 'react'
import type { ValidationIssue } from '../../core/validation/schemaValidator'
import { cx } from '../components'
import { fieldClass } from '../components/TextField'
import { useI18n } from '../i18n/I18nContext'
import { issueText } from './helpers'
import { routeHref } from '../routing'

export function IssueList({ issues, title }: { issues: ValidationIssue[]; title?: boolean }) {
  const { t } = useI18n()
  if (!issues.length) return null
  return (
    <div role="alert" className="rounded border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800">
      {title && <p className="font-semibold">{t('pkg.errors.title')}</p>}
      <ul className={cx(title && 'mt-1 list-disc pl-5')}>
        {issues.map((i, n) => (
          <li key={n}>{issueText(t, i)}</li>
        ))}
      </ul>
    </div>
  )
}

export function TextArea({
  label,
  hint,
  className,
  ...rest
}: { label: ReactNode; hint?: ReactNode } & Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'id'>) {
  const id = useId()
  return (
    <div className={cx('flex flex-col gap-1', className)}>
      <label htmlFor={id} className="text-sm font-medium text-neutral-800">
        {label}
      </label>
      <textarea id={id} rows={3} aria-describedby={hint ? `${id}-hint` : undefined} className={fieldClass} {...rest} />
      {hint && (
        <p id={`${id}-hint`} className="text-xs text-neutral-600">
          {hint}
        </p>
      )}
    </div>
  )
}

export function AuthorNotice() {
  const { t } = useI18n()
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
      <span>{t('pkg.author.missing')}</span>
      <a className="font-medium underline underline-offset-2" href={routeHref({ view: 'settings' })}>
        {t('pkg.author.link')}
      </a>
    </div>
  )
}

