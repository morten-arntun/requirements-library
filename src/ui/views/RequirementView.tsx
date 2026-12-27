import { EmptyState, PageHeader } from '../components'
import { useI18n } from '../i18n/I18nContext'
import { routeHref } from '../routing'

export function RequirementView({ id }: { id?: string }) {
  const { t } = useI18n()
  return (
    <>
      <PageHeader title={t('ui.requirement.title')} />
      {id ? (
        <EmptyState description={t('ui.requirement.selected', { id })} />
      ) : (
        <EmptyState
          title={t('ui.requirement.emptyTitle')}
          description={t('ui.requirement.empty')}
          action={
            <a className="text-sm font-medium text-accent-700 underline underline-offset-2" href={routeHref({ view: 'library' })}>
              {t('action.backToLibrary')}
            </a>
          }
        />
      )}
    </>
  )
}
