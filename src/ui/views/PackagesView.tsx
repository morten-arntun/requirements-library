import { EmptyState, PageHeader } from '../components'
import { useI18n } from '../i18n/I18nContext'

export function PackagesView() {
  const { t } = useI18n()
  return (
    <>
      <PageHeader title={t('ui.packages.title')} intro={t('ui.packages.intro')} />
      <EmptyState title={t('ui.packages.emptyTitle')} description={t('ui.packages.empty')} />
    </>
  )
}
