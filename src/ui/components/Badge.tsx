import type { ReactNode } from 'react'
import { useI18n } from '../i18n/I18nContext'
import { cx } from './cx'

export type BadgeTone = 'neutral' | 'accent' | 'success' | 'warning' | 'danger'

const tones: Record<BadgeTone, string> = {
  neutral: 'bg-neutral-100 text-neutral-800 border-neutral-300',
  accent: 'bg-accent-50 text-accent-800 border-accent-200',
  success: 'bg-green-50 text-green-800 border-green-200',
  warning: 'bg-amber-50 text-amber-900 border-amber-300',
  danger: 'bg-red-50 text-red-800 border-red-200',
}

export function Badge({ tone = 'neutral', children, className }: { tone?: BadgeTone; children: ReactNode; className?: string }) {
  return (
    <span
      className={cx(
        'inline-flex items-center rounded-sm border px-1.5 py-px text-xs font-medium whitespace-nowrap',
        tones[tone],
        className,
      )}
    >
      {children}
    </span>
  )
}

export type StatusValue = 'draft' | 'published' | 'locked' | 'active' | 'withdrawn'

const statusTone: Record<StatusValue, BadgeTone> = {
  draft: 'warning',
  published: 'success',
  locked: 'accent',
  active: 'neutral',
  withdrawn: 'danger',
}

export function StatusBadge({ status }: { status: StatusValue }) {
  const { t } = useI18n()
  return <Badge tone={statusTone[status]}>{t(`status.${status}`)}</Badge>
}

export function ObligationBadge({ obligation }: { obligation: 'shall' | 'should' }) {
  const { t } = useI18n()
  return <Badge tone={obligation === 'shall' ? 'accent' : 'neutral'}>{t(`obligation.${obligation}`)}</Badge>
}
