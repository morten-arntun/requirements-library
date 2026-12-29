import type { LibraryData } from '../core/models'
import { useLibrary } from './storage/LibraryContext'
import { routeHref, type Route } from './routing'

type Linkable = Exclude<Route, { view: 'not-found' }>
const list = (data: LibraryData, view: string) =>
  view === 'requirement' ? data.requirements : view === 'packages' ? data.packages : view === 'projects' ? data.projects : undefined

/**
 * URLs use readable codes (#/requirement/NFK-SD-0001, #/package/<code>, #/project/<code>).
 * UUIDs stay the data identity and still work in URLs; drafts without a code fall back to the UUID.
 */
export function slugFor(data: LibraryData | undefined, route: Linkable): Linkable {
  if (!data || !('id' in route) || !route.id) return route
  const item = list(data, route.view)?.find((x) => x.id === route.id)
  return item?.code ? { ...route, id: item.code } : route
}

/** Finds an item by UUID or code. */
export function resolveSlug<T extends { id: string; code?: string }>(items: readonly T[] | undefined, slug: string): T | undefined {
  return items?.find((x) => x.id === slug) ?? items?.find((x) => x.code === slug)
}

/** Replaces a UUID in the address bar with the readable code, without adding a history entry. */
export function canonicalize(data: LibraryData, route: Linkable) {
  const href = routeHref(slugFor(data, route))
  if (window.location.hash !== href) history.replaceState(history.state, '', href)
}

/** routeHref with readable codes. */
export function useRouteHref() {
  const { data } = useLibrary()
  return (route: Linkable) => routeHref(slugFor(data, route))
}
