import { formatDate } from '../../core/time'
import { cx } from '../components'
import { useI18n } from '../i18n/I18nContext'
import { useRepository } from '../storage/RepositoryContext'

/** Last saved / last exported / changes since export, shown next to the backup button. */
export function StorageStatusDetails() {
  const { t } = useI18n()
  const { status } = useRepository()
  if (!status) return <p className="text-sm text-neutral-700">{t('ui.storage.loading')}</p>
  const time = (iso: string | undefined) => (iso ? `${formatDate(iso)} ${iso.slice(11, 16)} UTC` : t('label.never'))
  const rows = [
    { label: t('label.lastSaved'), value: time(status.lastSavedAt) },
    { label: t('label.lastExported'), value: time(status.lastExportedAt) },
    {
      label: t('label.changesSinceExport'),
      value: status.changedSinceExport ? t('label.yes') : t('label.no'),
      warn: status.changedSinceExport,
    },
  ]
  return (
    <dl aria-label={t('label.storageStatus')} className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm" data-testid="io-storage-status">
      {rows.map((r) => (
        <div key={r.label} className="contents">
          <dt className="text-neutral-700">{r.label}</dt>
          <dd className={cx('font-medium tabular-nums', r.warn ? 'text-amber-800' : 'text-neutral-900')}>{r.value}</dd>
        </div>
      ))}
    </dl>
  )
}
