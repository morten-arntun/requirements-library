import type { ReactNode } from 'react'
import { cx } from './cx'

export function EmptyState({
  title,
  description,
  action,
  className,
}: {
  title?: ReactNode
  description: ReactNode
  action?: ReactNode
  className?: string
}) {
  return (
    <div
      className={cx(
        'flex flex-col items-start gap-2 rounded border border-dashed border-neutral-300 bg-neutral-50 px-4 py-6 text-sm',
        className,
      )}
    >
      {title && <p className="font-medium text-neutral-900">{title}</p>}
      <p className="text-neutral-700">{description}</p>
      {action && <div className="mt-1">{action}</div>}
    </div>
  )
}
