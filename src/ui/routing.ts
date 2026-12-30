import { useSyncExternalStore } from 'react'

/**
 * Hash routing (#/library, #/requirement/<id>, ...). GitHub Pages has no server
 * rewrites, so the History API is not used.
 */
export type ViewName = 'library' | 'review' | 'requirement' | 'packages' | 'projects' | 'import-export' | 'settings'

export type Route =
  | { view: 'library' }
  | { view: 'review' }
  | { view: 'requirement'; id?: string }
  | { view: 'packages'; id?: string; document?: number }
  | { view: 'projects'; id?: string }
  | { view: 'import-export' }
  | { view: 'settings' }
  | { view: 'not-found'; path: string }

export const NAV_VIEWS: readonly ViewName[] = ['library', 'review', 'requirement', 'packages', 'projects', 'import-export', 'settings']

export function parseHash(hash: string): Route {
  const path = hash.replace(/^#/, '').replace(/^\/+|\/+$/g, '')
  const [head, ...rest] = path.split('/')
  switch (head) {
    case '':
    case 'library':
      return { view: 'library' }
    case 'requirement': {
      const id = rest.length ? decodeURIComponent(rest.join('/')) : undefined
      return id ? { view: 'requirement', id } : { view: 'requirement' }
    }
    case 'package': {
      // Package detail: #/package/<id>; document view: #/package/<id>/document/<version number>
      if (rest.length === 3 && rest[1] === 'document' && /^[1-9][0-9]*$/.test(rest[2]))
        return { view: 'packages', id: decodeURIComponent(rest[0]), document: Number(rest[2]) }
      return rest.length === 1 && rest[0] ? { view: 'packages', id: decodeURIComponent(rest[0]) } : { view: 'not-found', path }
    }
    case 'project': {
      // Project detail: #/project/<id> (shown in the projects view)
      const id = rest.length ? decodeURIComponent(rest.join('/')) : undefined
      return id ? { view: 'projects', id } : { view: 'not-found', path }
    }
    case 'review':
    case 'packages':
    case 'projects':
    case 'import-export':
    case 'settings':
      return rest.length ? { view: 'not-found', path } : { view: head }
    default:
      return { view: 'not-found', path }
  }
}

export function routeHref(route: Exclude<Route, { view: 'not-found' }>): string {
  if (route.view === 'requirement' && route.id) return `#/requirement/${encodeURIComponent(route.id)}`
  if (route.view === 'packages' && route.id)
    return `#/package/${encodeURIComponent(route.id)}${route.document ? `/document/${route.document}` : ''}`
  if (route.view === 'projects' && route.id) return `#/project/${encodeURIComponent(route.id)}`
  return `#/${route.view}`
}

export function navigate(route: Exclude<Route, { view: 'not-found' }>) {
  window.location.hash = routeHref(route)
}

function subscribe(cb: () => void) {
  window.addEventListener('hashchange', cb)
  return () => window.removeEventListener('hashchange', cb)
}

const getHash = () => window.location.hash

export function useHashRoute(): Route {
  const hash = useSyncExternalStore(subscribe, getHash, () => '')
  return parseHash(hash)
}
