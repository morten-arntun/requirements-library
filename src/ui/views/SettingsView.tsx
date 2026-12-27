import { EmptyState, PageHeader } from '../components'
import { useI18n } from '../i18n/I18nContext'

export function SettingsView() {
  const { t } = useI18n()
  return (
    <>
      <PageHeader title={t('ui.settings.title')} intro={t('ui.settings.intro')} />
      <EmptyState title={t('ui.settings.emptyTitle')} description={t('ui.settings.empty')} />
    </>
  )
}
