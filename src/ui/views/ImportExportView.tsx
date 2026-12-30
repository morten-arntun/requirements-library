import { PageHeader, Panel } from '../components'
import { useI18n } from '../i18n/I18nContext'
import { BackupExportSection, SharingExportSection, SubjectSetExportSection } from '../import-export/ExportPanel'
import { ImportPanel } from '../import-export/ImportPanel'
import { PersistentStorageSection } from '../import-export/PersistentStorageSection'
import { useLibrary } from '../storage/LibraryContext'

function CurrentLibrary() {
  const { t, formatNumber } = useI18n()
  const { data, loading } = useLibrary()
  if (loading) return <p className="text-sm text-neutral-700">{t('ui.loading')}</p>
  if (!data) return <p className="text-sm text-neutral-700">{t('io.library.none')}</p>
  return (
    <p className="text-sm text-neutral-900" data-testid="io-current-library">
      {t('io.library.current', {
        name: data.library.name,
        prefix: data.library.prefix,
        requirements: formatNumber(data.requirements.length),
        packages: formatNumber(data.packages.length),
      })}
    </p>
  )
}

export function ImportExportView() {
  const { t } = useI18n()
  return (
    <>
      <PageHeader title={t('ui.importExport.title')} intro={t('ui.importExport.intro')} />
      <div className="mb-4 rounded border border-neutral-200 bg-white px-3 py-2">
        <CurrentLibrary />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title={t('ui.importExport.export')}>
          <div className="flex flex-col gap-6">
            <BackupExportSection />
            <hr className="border-neutral-200" />
            <SharingExportSection />
            <hr className="border-neutral-200" />
            <SubjectSetExportSection />
            <hr className="border-neutral-200" />
            <PersistentStorageSection />
          </div>
        </Panel>
        <Panel title={t('ui.importExport.import')}>
          <ImportPanel />
        </Panel>
      </div>
    </>
  )
}
