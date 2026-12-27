import { PageHeader } from '../components'
import { useI18n } from '../i18n/I18nContext'
import { AuthorSettings, LibrarySettingsSections } from '../requirements/Settings'
import { useLibrary } from '../storage/LibraryContext'

export function SettingsView() {
  const { t } = useI18n()
  const { loading, data } = useLibrary()
  return (
    <>
      <PageHeader title={t('ui.settings.title')} intro={t('ui.settings.intro')} />
      {loading ? (
        <p className="text-sm text-neutral-700">{t('ui.loading')}</p>
      ) : (
        <div className="grid max-w-4xl gap-4">
          <LibrarySettingsSections data={data} />
          <AuthorSettings />
        </div>
      )}
    </>
  )
}
