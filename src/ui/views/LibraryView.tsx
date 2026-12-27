import { EmptyState, PageHeader, Panel } from '../components'
import { useI18n } from '../i18n/I18nContext'

export function LibraryView() {
  const { t } = useI18n()
  return (
    <>
      <PageHeader title={t('ui.library.title')} intro={t('ui.library.intro')} />
      <div className="grid gap-4 md:grid-cols-[minmax(12rem,16rem)_1fr]">
        <Panel title={t('ui.library.subjectAreas')}>
          <EmptyState description={t('ui.library.subjectAreasEmpty')} />
        </Panel>
        <Panel title={t('ui.library.requirements')}>
          <EmptyState title={t('ui.library.requirementsEmptyTitle')} description={t('ui.library.requirementsEmpty')} />
        </Panel>
      </div>
    </>
  )
}
