import { EmptyState, PageHeader, Panel } from '../components'
import { useI18n } from '../i18n/I18nContext'

export function ImportExportView() {
  const { t } = useI18n()
  return (
    <>
      <PageHeader title={t('ui.importExport.title')} intro={t('ui.importExport.intro')} />
      <div className="grid gap-4 md:grid-cols-2">
        <Panel title={t('ui.importExport.import')}>
          <EmptyState description={t('ui.importExport.importEmpty')} />
        </Panel>
        <Panel title={t('ui.importExport.export')}>
          <EmptyState description={t('ui.importExport.exportEmpty')} />
        </Panel>
      </div>
    </>
  )
}
