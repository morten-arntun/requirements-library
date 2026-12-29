import type { ReactNode } from 'react'
import type { FigureBlock } from '../../core/models'
import { checkSvgCached } from '../../core/svg'
import type { MessageKey } from '../../i18n'
import { cx } from '../components'
import { useI18n } from '../i18n/I18nContext'

/**
 * Renders a figure only as an isolated image (img + app-generated data URL), never as inline
 * markup. The drawing is rechecked against the current policy on every use; a drawing that fails
 * is never rendered. A labelled placeholder with the reason is shown instead.
 */
export function FigureView({ block, caption, changed, side }: {
  block: FigureBlock
  caption: ReactNode
  changed?: boolean
  side?: 'before' | 'after'
}) {
  const { t } = useI18n()
  const check = checkSvgCached(block.content)
  const highlight = changed && side ? (side === 'before' ? 'ring-2 ring-red-300' : 'ring-2 ring-green-300') : undefined
  return (
    <figure className={cx('my-3 max-w-full break-inside-avoid', highlight)} data-figure={block.id}>
      {check.ok ? (
        <img
          src={'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(block.content)}
          alt={block.altText?.trim() || block.title || ''}
          className="max-h-[32rem] max-w-full border border-neutral-200 bg-white"
          decoding="async"
          referrerPolicy="no-referrer"
        />
      ) : (
        <div role="note" data-blocked-figure={block.id} className="rounded border border-amber-400 bg-amber-50 p-3 text-sm text-amber-950">
          <p className="font-semibold">{t('svg.blocked.title')}</p>
          <p>{t(check.failures[0].code as MessageKey, check.failures[0].params)}</p>
          <p className="mt-1 text-xs">{t('svg.blocked.help')}</p>
        </div>
      )}
      <figcaption className="pt-1 text-left text-sm font-semibold">{caption}</figcaption>
    </figure>
  )
}
