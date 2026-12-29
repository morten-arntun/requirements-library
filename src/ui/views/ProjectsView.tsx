import { useLibrary } from '../storage/LibraryContext'
import { canonicalize, resolveSlug } from '../slugs'
import { ProjectDetail } from '../projects/ProjectDetail'
import { ProjectList } from '../projects/ProjectList'

/** #/projects lists projects; #/project/<id> shows one project. */
export function ProjectsView({ id }: { id?: string }) {
  const { data } = useLibrary()
  const item = id ? resolveSlug(data?.projects, id) : undefined
  if (data && item) canonicalize(data, { view: 'projects', id: item.id })
  const realId = item?.id ?? id
  return realId ? <ProjectDetail key={realId} id={realId} /> : <ProjectList />
}
