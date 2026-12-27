import { useId, type ReactNode, type SelectHTMLAttributes } from 'react'
import { cx } from './cx'
import { fieldClass } from './TextField'

export interface SelectOption {
  value: string
  label: string
}

export interface SelectProps extends Omit<SelectHTMLAttributes<HTMLSelectElement>, 'id' | 'children'> {
  label: ReactNode
  options: readonly SelectOption[]
  /** Render the label for screen readers only (compact toolbars). */
  hideLabel?: boolean
  inline?: boolean
  labelClassName?: string
}

export function Select({ label, options, hideLabel, inline, className, labelClassName, ...rest }: SelectProps) {
  const id = useId()
  return (
    <div className={cx(inline ? 'flex items-center gap-2' : 'flex flex-col gap-1', className)}>
      <label htmlFor={id} className={cx('text-sm font-medium text-neutral-800', hideLabel && 'sr-only', labelClassName)}>
        {label}
      </label>
      <select id={id} className={cx(fieldClass, inline && 'w-auto py-1')} {...rest}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  )
}
