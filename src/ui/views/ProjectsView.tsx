import { ProjectDetail } from '../projects/ProjectDetail'
import { ProjectList } from '../projects/ProjectList'

/** #/projects lists projects; #/project/<id> shows one project. */
export function ProjectsView({ id }: { id?: string }) {
  return id ? <ProjectDetail key={id} id={id} /> : <ProjectList />
}
