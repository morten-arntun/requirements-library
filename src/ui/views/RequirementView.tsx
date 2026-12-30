import { canonicalize, resolveSlug } from '../slugs'
import { EmptyState, PageHeader } from '../components'
import { useI18n } from '../i18n/I18nContext'
import { RequirementDetail } from '../requirements/RequirementDetail'
import { routeHref } from '../routing'
import { useLibrary } from '../storage/LibraryContext'

export function RequirementView({ id, version, project, tab, pkg }: { id?: string; version?: number; project?: string; tab?: string; pkg?: string }) {
  const { t } = useI18n()
  const { loading, data } = useLibrary()
  if (loading) return <p className="text-sm text-neutral-700">{t('ui.loading')}</p>
  const requirement = id ? resolveSlug(data?.requirements, id) : undefined
  if (data && requirement) canonicalize(data, { view: 'requirement', id: requirement.id, version, project, tab, package: pkg })
  if (data && requirement) return <RequirementDetail key={requirement.id} data={data} requirement={requirement} pinned={version} project={project} from={{ tab, package: pkg }} />
  return (
    <>
      <PageHeader title={t('ui.requirement.title')} />
      <EmptyState
        title={id ? t('req.notFound.title') : t('ui.requirement.emptyTitle')}
        description={id ? t('req.notFound.text', { id }) : t('ui.requirement.empty')}
        action={
          <a className="text-sm font-medium text-accent-700 underline underline-offset-2" href={routeHref({ view: 'library' })}>
            {t('action.backToLibrary')}
          </a>
        }
      />
    </>
  )
}
