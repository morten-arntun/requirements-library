import { useId, type ReactNode } from 'react'
import type { ReviewItem } from '../../core/models'
import type { MessageKey } from '../../i18n'
import { Badge, cx, type BadgeTone } from '../components'
import { useI18n } from '../i18n/I18nContext'
import { routeHref } from '../routing'

const typeTone: Record<ReviewItem['type'], BadgeTone> = {
  updated: 'warning',
  added: 'success',
  removed: 'neutral',
  withdrawn: 'danger',
  deviationOnly: 'warning',
}

export function ChangeTypeBadge({ type }: { type: ReviewItem['type'] }) {
  const { t } = useI18n()
  return <Badge tone={typeTone[type]}>{t(`project.type.${type}` as MessageKey)}</Badge>
}

const decisionTone: Record<NonNullable<ReviewItem['decision']>, BadgeTone> = { accept: 'success', reject: 'neutral', deviation: 'warning' }

/** Decision of an item, or «Åpen» when undecided. */
export function DecisionBadge({ item }: { item: ReviewItem }) {
  const { t } = useI18n()
  if (!item.decision)
    return (
      <Badge tone="warning" className="border-dashed">
        {t('project.item.open')}
      </Badge>
    )
  const key = item.type === 'deviationOnly' && item.decision === 'accept' ? 'project.decision.lifted' : `project.decision.${item.decision}`
  return <Badge tone={decisionTone[item.decision]}>{t(key as MessageKey)}</Badge>
}

export function DeviationBadge() {
  const { t } = useI18n()
  return <Badge tone="warning">{t('project.badge.deviation')}</Badge>
}

export function ReadOnlyBadge() {
  const { t } = useI18n()
  return <Badge tone="neutral">{t('project.badge.readOnly')}</Badge>
}

export function ProjectAuthorNotice() {
  const { t } = useI18n()
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
      <span>{t('project.author.missing')}</span>
      <a className="font-medium underline underline-offset-2" href={routeHref({ view: 'settings' })}>
        {t('project.author.link')}
      </a>
    </div>
  )
}

/** Checkbox with label, same look as the export options. */
export function Checkbox({
  label,
  checked,
  onChange,
  disabled,
  hint,
}: {
  label: ReactNode
  checked: boolean
  onChange: (v: boolean) => void
  disabled?: boolean
  hint?: ReactNode
}) {
  const hintId = useId()
  return (
    <div className="text-sm text-neutral-900">
      <label className="flex items-start gap-2">
        <input
          type="checkbox"
          aria-describedby={hint ? hintId : undefined}
          className="mt-0.5 size-4 shrink-0 accent-accent-700"
          checked={checked}
          disabled={disabled}
          onChange={(e) => onChange(e.target.checked)}
        />
        <span className={cx('min-w-0', disabled && 'text-neutral-600')}>{label}</span>
      </label>
      {hint && (
        <p id={hintId} className="ml-6 text-xs text-neutral-600">
          {hint}
        </p>
      )}
    </div>
  )
}

/** Same tag as in «Kravpakker»: «Nyere versjon n finnes». */
export function NewerVersionBadge({ n }: { n: number }) {
  const { t } = useI18n()
  return <Badge tone="warning">⚠ {t('pkg.outdated.badge', { n })}</Badge>
}
