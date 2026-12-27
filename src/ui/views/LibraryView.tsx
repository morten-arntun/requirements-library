import { FirstRun } from '../requirements/FirstRun'
import { LibraryOverview } from '../requirements/LibraryOverview'
import { useI18n } from '../i18n/I18nContext'
import { useLibrary } from '../storage/LibraryContext'

export function LibraryView() {
  const { t } = useI18n()
  const { loading, data } = useLibrary()
  if (loading) return <p className="text-sm text-neutral-700">{t('ui.loading')}</p>
  if (!data) return <FirstRun />
  return <LibraryOverview data={data} />
}
