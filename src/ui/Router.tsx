import type { Route } from './routing'
import { ImportExportView, LibraryView, NotFoundView, PackagesView, ProjectsView, RequirementView, ReviewView, SettingsView } from './views'

export function RouteView({ route }: { route: Route }) {
  switch (route.view) {
    case 'library':
      return <LibraryView />
    case 'requirement':
      return <RequirementView id={route.id} version={route.version} project={route.project} tab={route.tab} pkg={route.package} />
    case 'review':
      return <ReviewView />
    case 'packages':
      return <PackagesView id={route.id} document={route.document} />
    case 'projects':
      return <ProjectsView id={route.id} tab={route.tab} pkg={route.package} />
    case 'import-export':
      return <ImportExportView />
    case 'settings':
      return <SettingsView />
    case 'not-found':
      return <NotFoundView />
  }
}
