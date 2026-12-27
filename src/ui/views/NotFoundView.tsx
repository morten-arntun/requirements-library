import { EmptyState, PageHeader } from '../components'
import { useI18n } from '../i18n/I18nContext'
import { routeHref } from '../routing'

export function NotFoundView() {
  const { t } = useI18n()
  return (
    <>
      <PageHeader title={t('ui.notFound.title')} />
      <EmptyState
        description={t('ui.notFound.text')}
        action={
          <a className="text-sm font-medium text-accent-700 underline underline-offset-2" href={routeHref({ view: 'library' })}>
            {t('action.backToLibrary')}
          </a>
        }
      />
    </>
  )
}
