import { useSyncExternalStore } from 'react'

/**
 * Hash routing (#/library, #/requirement/<id>, ...). GitHub Pages has no server
 * rewrites, so the History API is not used.
 */
export type ViewName = 'library' | 'review' | 'requirement' | 'packages' | 'projects' | 'import-export' | 'settings'

export type Route =
  | { view: 'library' }
  | { view: 'review' }
  /** `version` and `project`: opened from a project that uses that version (#/requirement/<id>?version=1&project=<code>). */
  | { view: 'requirement'; id?: string; version?: number; project?: string; tab?: string; package?: string }
  | { view: 'packages'; id?: string; document?: number }
  /** `tab` and `package` keep the open tab and package, so Back returns to the same view. */
  | { view: 'projects'; id?: string; tab?: string; package?: string }
  | { view: 'import-export' }
  /** `tab`: open settings tab (#/settings?tab=help). */
  | { view: 'settings'; tab?: string }
  | { view: 'not-found'; path: string }

export const NAV_VIEWS: readonly ViewName[] = ['library', 'review', 'requirement', 'packages', 'projects', 'import-export', 'settings']

export function parseHash(hash: string): Route {
  const [rawPath, query = ''] = hash.replace(/^#/, '').split('?')
  const path = rawPath.replace(/^\/+|\/+$/g, '')
  const params = new URLSearchParams(query)
  const [head, ...rest] = path.split('/')
  switch (head) {
    case '':
    case 'library':
      return { view: 'library' }
    case 'requirement': {
      const id = rest.length ? decodeURIComponent(rest.join('/')) : undefined
      if (!id) return { view: 'requirement' }
      const v = params.get('version')
      const project = params.get('project') ?? undefined
      const from = { ...(params.get('tab') ? { tab: params.get('tab')! } : {}), ...(params.get('package') ? { package: params.get('package')! } : {}) }
      return { view: 'requirement', id, ...(v && /^[1-9][0-9]*$/.test(v) ? { version: Number(v) } : {}), ...(project ? { project, ...from } : {}) }
    }
    case 'package': {
      // Package detail: #/package/<id>; document view: #/package/<id>/document/<version number>
      if (rest.length === 3 && rest[1] === 'document' && /^[1-9][0-9]*$/.test(rest[2])) return { view: 'packages', id: decodeURIComponent(rest[0]), document: Number(rest[2]) }
      return rest.length === 1 && rest[0] ? { view: 'packages', id: decodeURIComponent(rest[0]) } : { view: 'not-found', path }
    }
    case 'project': {
      // Project detail: #/project/<id> (shown in the projects view)
      const id = rest.length ? decodeURIComponent(rest.join('/')) : undefined
      if (!id) return { view: 'not-found', path }
      const tab = params.get('tab') ?? undefined
      const pkg = params.get('package') ?? undefined
      return { view: 'projects', id, ...(tab ? { tab } : {}), ...(pkg ? { package: pkg } : {}) }
    }
    case 'settings': {
      if (rest.length) return { view: 'not-found', path }
      const tab = params.get('tab') ?? undefined
      return { view: 'settings', ...(tab ? { tab } : {}) }
    }
    case 'review':
    case 'packages':
    case 'projects':
    case 'import-export':
      return rest.length ? { view: 'not-found', path } : { view: head }
    default:
      return { view: 'not-found', path }
  }
}

export function routeHref(route: Exclude<Route, { view: 'not-found' }>): string {
  if (route.view === 'requirement' && route.id) {
    const q = new URLSearchParams()
    if (route.version) q.set('version', String(route.version))
    if (route.project) q.set('project', route.project)
    if (route.project && route.tab) q.set('tab', route.tab)
    if (route.project && route.package) q.set('package', route.package)
    return `#/requirement/${encodeURIComponent(route.id)}${q.size ? `?${q}` : ''}`
  }
  if (route.view === 'packages' && route.id) return `#/package/${encodeURIComponent(route.id)}${route.document ? `/document/${route.document}` : ''}`
  if (route.view === 'projects' && route.id) {
    const q = new URLSearchParams()
    if (route.tab) q.set('tab', route.tab)
    if (route.package) q.set('package', route.package)
    return `#/project/${encodeURIComponent(route.id)}${q.size ? `?${q}` : ''}`
  }
  if (route.view === 'settings' && route.tab) return `#/settings?tab=${encodeURIComponent(route.tab)}`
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

// The address before the latest navigation, so a «Tilbake til» link can return to the exact view (tab, open package).
let previous = ''
if (typeof window !== 'undefined')
  window.addEventListener('hashchange', (e) => {
    previous = e.oldURL.includes('#') ? e.oldURL.slice(e.oldURL.indexOf('#')) : ''
  })

/** The address before the latest in-app navigation. */
export function previousHash(): string {
  return previous
}

export function useHashRoute(): Route {
  const hash = useSyncExternalStore(subscribe, getHash, () => '')
  return parseHash(hash)
}
