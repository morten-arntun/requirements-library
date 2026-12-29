import { useState } from 'react'
import type { FormatEntry } from '../../import-export/formatCatalogue'
import { useI18n } from '../i18n/I18nContext'

/** Collapsible release notes per format, newest first. The newest is expanded by default. */
export function FormatNotes({ entries, testId = 'format-notes' }: { entries: readonly FormatEntry[]; testId?: string }) {
  const { t } = useI18n()
  const [open, setOpen] = useState<Record<string, boolean>>(() => (entries[0] ? { [entries[0].version]: true } : {}))
  const setAll = (value: boolean) => setOpen(Object.fromEntries(entries.map(e => [e.version, value])))
  if (!entries.length) return null
  return (
    <div className="mt-2" data-testid={testId}>
      <div className="flex flex-wrap items-center gap-2">
        <p className="font-medium">{t('format.whatsNew')}</p>
        {entries.length > 1 && (
          <>
            <button type="button" className="text-xs font-medium text-accent-700 underline underline-offset-2" onClick={() => setAll(true)}>
              {t('format.expandAll')}
            </button>
            <button type="button" className="text-xs font-medium text-accent-700 underline underline-offset-2" onClick={() => setAll(false)}>
              {t('format.collapseAll')}
            </button>
          </>
        )}
      </div>
      {entries.map(e => (
        <details
          key={e.version}
          open={Boolean(open[e.version])}
          data-version={e.version}
          className="mt-1"
          onToggle={(ev) => {
            const isOpen = (ev.currentTarget as HTMLDetailsElement).open
            setOpen(o => (o[e.version] === isOpen ? o : { ...o, [e.version]: isOpen }))
          }}
        >
          <summary className="cursor-pointer font-medium">{e.version}: {t(e.title)}</summary>
          <dl className="mt-1 grid gap-x-3 gap-y-0.5 pl-4 sm:grid-cols-[auto_minmax(0,1fr)]">
            <dt className="text-neutral-700">{t('format.features')}</dt>
            <dd>{t(e.features)}</dd>
            <dt className="text-neutral-700">{t('format.formatChanges')}</dt>
            <dd>{t(e.format)}</dd>
            <dt className="text-neutral-700">{t('format.dataEffects')}</dt>
            <dd>{t(e.data)}</dd>
            {e.review && (
              <>
                <dt className="font-semibold text-amber-900">{t('format.reviewTitle')}</dt>
                <dd className="font-medium text-amber-900">{t(e.review)}</dd>
              </>
            )}
          </dl>
        </details>
      ))}
    </div>
  )
}
