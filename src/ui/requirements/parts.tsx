import { useId, useState, type ReactNode, type TextareaHTMLAttributes } from 'react'
import { issueMessageKey } from '../../core/validation/issues'
import type { ValidationIssue } from '../../core/validation/schemaValidator'
import { Button, cx, Dialog } from '../components'
import { fieldClass } from '../components/TextField'
import { useI18n } from '../i18n/I18nContext'
import { routeHref } from '../routing'
import { isHttpUrl } from './format'

/** Validation errors from domain operations or apply(), translated. */
export function IssueList({ issues, className }: { issues: ValidationIssue[]; className?: string }) {
  const { t } = useI18n()
  if (!issues.length) return null
  const seen = new Set<string>()
  const unique = issues.filter((i) => {
    const k = i.code + JSON.stringify(i.params)
    if (seen.has(k)) return false
    seen.add(k)
    return true
  })
  return (
    <div role="alert" className={cx('rounded border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-900', className)}>
      <p className="font-medium">{t('req.error.title')}</p>
      <ul className="mt-1 list-disc pl-5">
        {unique.map((i, n) => (
          <li key={n} className="break-words">
            {t(issueMessageKey(i.code) as never, i.params)}
          </li>
        ))}
      </ul>
    </div>
  )
}

export interface TextAreaProps extends Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'id'> {
  label: ReactNode
  hint?: ReactNode
}

export function TextArea({ label, hint, className, rows = 5, ...rest }: TextAreaProps) {
  const id = useId()
  const hintId = hint ? `${id}-hint` : undefined
  return (
    <div className={cx('flex flex-col gap-1', className)}>
      <label htmlFor={id} className="text-sm font-medium text-neutral-800">
        {label}
      </label>
      <textarea id={id} rows={rows} aria-describedby={hintId} className={cx(fieldClass, 'resize-y leading-relaxed')} {...rest} />
      {hint && (
        <p id={hintId} className="text-xs text-neutral-600">
          {hint}
        </p>
      )}
    </div>
  )
}

/** Source reference as plain text; only http/https URLs become links. */
export function SourceReference({ value }: { value?: string }) {
  const { t } = useI18n()
  if (!value) return <span className="text-neutral-600">{t('req.field.none')}</span>
  if (isHttpUrl(value))
    return (
      <a href={value} target="_blank" rel="noopener noreferrer" className="break-all text-accent-700 underline underline-offset-2">
        {value}
      </a>
    )
  return <span className="break-words">{value}</span>
}

/** Plain text with line breaks preserved. Never interpreted as HTML. */
export function PlainText({ text, className }: { text: string; className?: string }) {
  return <p className={cx('whitespace-pre-wrap break-words', className)}>{text}</p>
}

const linkClass = 'font-medium text-accent-700 underline underline-offset-2'

export function AuthorNotice({ className }: { className?: string }) {
  const { t } = useI18n()
  return (
    <div className={cx('rounded border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-950', className)}>
      {t('req.author.missing')}{' '}
      <a className={linkClass} href={routeHref({ view: 'settings' })}>
        {t('req.author.goToSettings')}
      </a>
    </div>
  )
}

export interface CommentDialogProps {
  open: boolean
  title: ReactNode
  description?: ReactNode
  label: ReactNode
  confirmLabel: ReactNode
  confirmVariant?: 'primary' | 'danger'
  issues: ValidationIssue[]
  busy?: boolean
  initialComment?: string
  onConfirm: (comment: string) => void
  onCancel: () => void
}

/** Dialog with a required comment (publish, withdraw, reactivate). Mounted only while open, so it starts fresh. */
export function CommentDialog(props: CommentDialogProps) {
  return props.open ? <CommentDialogBody {...props} /> : null
}

function CommentDialogBody({
  open,
  title,
  description,
  label,
  confirmLabel,
  confirmVariant = 'primary',
  issues,
  busy,
  initialComment = '',
  onConfirm,
  onCancel,
}: CommentDialogProps) {
  const { t } = useI18n()
  const [comment, setComment] = useState(initialComment)
  const [touched, setTouched] = useState(false)
  const empty = !comment.trim()
  const close = () => {
    setComment(initialComment)
    setTouched(false)
    onCancel()
  }
  return (
    <Dialog
      open={open}
      onClose={close}
      title={title}
      footer={
        <>
          <Button onClick={close}>{t('action.cancel')}</Button>
          <Button
            variant={confirmVariant}
            disabled={busy}
            onClick={() => {
              setTouched(true)
              if (!empty) onConfirm(comment)
            }}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        {description && <p className="text-neutral-800">{description}</p>}
        <TextArea label={label} rows={3} required value={comment} onChange={(e) => setComment(e.target.value)} />
        {touched && empty && (
          <p className="text-xs font-medium text-red-700" role="alert">
            {t('req.error.commentRequired')}
          </p>
        )}
        <IssueList issues={issues} />
      </div>
    </Dialog>
  )
}
