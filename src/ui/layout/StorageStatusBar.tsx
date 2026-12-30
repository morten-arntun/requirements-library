import { ENVIRONMENT, type Environment } from '../../core/environment'
import { formatDate } from '../../core/time'
import type { StorageStatus } from '../../storage/repository'
import { cx } from '../components'
import { useI18n } from '../i18n/I18nContext'

/** Compact status for the header. Never claims data is backed up because it is saved locally. */
export function StorageStatusBar({ status }: { status: StorageStatus | undefined }) {
  const { t } = useI18n()
  if (!status) {
    return (
      <p className="text-xs text-neutral-600" role="status">
        {t('ui.storage.loading')}
      </p>
    )
  }
  const items = [
    { label: t('label.lastSaved'), value: status.lastSavedAt ? formatDate(status.lastSavedAt) : t('label.never') },
    { label: t('label.lastExported'), value: status.lastExportedAt ? formatDate(status.lastExportedAt) : t('label.never') },
    {
      label: t('label.changesSinceExport'),
      value: status.changedSinceExport ? t('label.yes') : t('label.no'),
      warn: status.changedSinceExport,
    },
  ]
  return (
    <section aria-label={t('label.storageStatus')}>
      <dl className="flex flex-wrap gap-x-4 gap-y-0.5 text-xs">
        {items.map((item) => (
          <div key={item.label} className="flex gap-1">
            <dt className="text-neutral-600">{item.label}:</dt>
            <dd className={cx('font-medium tabular-nums', item.warn ? 'text-amber-800' : 'text-neutral-900')}>
              {item.warn && <span aria-hidden="true">● </span>}
              {item.value}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

/** Shown under the header while there are unexported changes. Not in «Demomodus», where nothing needs keeping. */
export function UnexportedChangesWarning({ exportHref, environment = ENVIRONMENT }: { exportHref: string; environment?: Environment }) {
  const { t } = useI18n()
  if (environment.kind === 'demo') return null
  return (
    <div role="alert" className="border-b border-amber-300 bg-amber-50 text-amber-950">
      <div className="mx-auto flex max-w-screen-2xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2 text-sm">
        <p className="min-w-0 flex-1 basis-64">{t('ui.storage.unexportedWarning')}</p>
        <a
          href={exportHref}
          className="inline-flex h-8 shrink-0 items-center rounded border border-amber-700 bg-white px-3 text-sm font-medium text-amber-950 hover:bg-amber-100"
        >
          {t('action.exportBackup')}
        </a>
      </div>
    </div>
  )
}
