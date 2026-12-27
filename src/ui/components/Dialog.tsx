import { useEffect, useId, useRef, type ReactNode } from 'react'
import { useI18n } from '../i18n/I18nContext'
import { Button, type ButtonVariant } from './Button'

export interface DialogProps {
  open: boolean
  onClose: () => void
  title: ReactNode
  children?: ReactNode
  /** Footer buttons. A close button is always shown in the title bar. */
  footer?: ReactNode
}

/**
 * Modal dialog built on the native <dialog> element: focus trap, Escape to close
 * and inert background come from the browser. Never use window.confirm.
 */
export function Dialog({ open, onClose, title, children, footer }: DialogProps) {
  const { t } = useI18n()
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()

  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (open && !el.open) {
      if (typeof el.showModal === 'function') el.showModal()
      else el.setAttribute('open', '')
    } else if (!open && el.open) {
      if (typeof el.close === 'function') el.close()
      else el.removeAttribute('open')
    }
  }, [open])

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      className="m-auto w-[min(32rem,calc(100vw-2rem))] rounded-md border border-neutral-300 bg-white p-0 text-neutral-900 shadow-xl backdrop:bg-neutral-900/40"
    >
      {open && (
        <div className="flex flex-col">
          <div className="flex items-start justify-between gap-3 border-b border-neutral-200 px-4 py-3">
            <h2 id={titleId} className="text-base font-semibold">
              {title}
            </h2>
            <Button variant="ghost" size="sm" onClick={() => onClose()} aria-label={t('action.close')}>
              <span aria-hidden="true">✕</span>
            </Button>
          </div>
          {children && <div className="px-4 py-3 text-sm">{children}</div>}
          {footer && (
            <div className="flex flex-wrap justify-end gap-2 border-t border-neutral-200 px-4 py-3">{footer}</div>
          )}
        </div>
      )}
    </dialog>
  )
}

export interface ConfirmDialogProps {
  open: boolean
  title: ReactNode
  children?: ReactNode
  confirmLabel?: ReactNode
  confirmVariant?: ButtonVariant
  onConfirm: () => void
  onCancel: () => void
}

/** "Are you sure?" dialog. Cancel is focused first so Enter does not confirm by accident. */
export function ConfirmDialog({
  open,
  title,
  children,
  confirmLabel,
  confirmVariant = 'primary',
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const { t } = useI18n()
  return (
    <Dialog
      open={open}
      onClose={onCancel}
      title={title}
      footer={
        <>
          <Button autoFocus onClick={onCancel}>
            {t('action.cancel')}
          </Button>
          <Button variant={confirmVariant} onClick={onConfirm}>
            {confirmLabel ?? t('action.confirm')}
          </Button>
        </>
      }
    >
      {children}
    </Dialog>
  )
}
