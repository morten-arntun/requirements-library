/**
 * Build environment (docs/pr-previews.md). Production has no preview metadata and
 * keeps the `reqlib` namespace. A PR preview build gets VITE_PREVIEW_PR and
 * VITE_PREVIEW_COMMIT and must be served from /pr-preview/pr-<n>/.
 */
export interface PreviewInfo {
  pr: number
  commit: string
}

export type Environment =
  | { kind: 'production'; namespace: 'reqlib' }
  /** «Demomodus» in a production build: demo data in its own namespace, never mixed with a real library. */
  | { kind: 'demo'; namespace: string }
  | { kind: 'preview'; namespace: string; preview: PreviewInfo }
  | { kind: 'invalid'; reason: string }

/** Flag in the production namespace that switches a production build to «Demomodus». */
export const DEMO_MODE_KEY = 'reqlib.demoMode'

export function resolveEnvironment(env: { pr?: string; commit?: string }, pathname: string, demoMode = false): Environment {
  const { pr, commit } = env
  if (!pr && !commit) return demoMode ? { kind: 'demo', namespace: 'reqlib-demo' } : { kind: 'production', namespace: 'reqlib' }
  if (!pr || !/^[1-9]\d{0,6}$/.test(pr)) return { kind: 'invalid', reason: 'PR number missing or malformed' }
  if (!commit || !/^[0-9a-f]{7,40}$/.test(commit)) return { kind: 'invalid', reason: 'Commit ID missing or malformed' }
  if (!pathname.includes(`/pr-preview/pr-${pr}/`)) return { kind: 'invalid', reason: `Not served from /pr-preview/pr-${pr}/` }
  if (demoMode) return { kind: 'demo', namespace: `reqlib-preview-${pr}-demo` }
  return { kind: 'preview', namespace: `reqlib-preview-${pr}`, preview: { pr: Number(pr), commit: commit.slice(0, 7) } }
}

const env = (import.meta.env ?? {}) as Record<string, string | undefined>
export const ENVIRONMENT: Environment = resolveEnvironment(
  { pr: env.VITE_PREVIEW_PR, commit: env.VITE_PREVIEW_COMMIT },
  typeof location === 'undefined' ? '/' : location.pathname,
  readDemoFlag(),
)

function readDemoFlag(): boolean {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem(DEMO_MODE_KEY) === '1'
  } catch {
    return false
  }
}

/** Start «Demomodus» (every build): keeps language, then reloads into the demo namespace (`<namespace>-demo`). */
export function startDemoMode(e: Environment = ENVIRONMENT) {
  if (e.kind === 'invalid' || e.kind === 'demo') return
  localStorage.setItem(DEMO_MODE_KEY, '1')
  const lang = localStorage.getItem(`${e.namespace}.language`)
  if (lang) localStorage.setItem(`${e.namespace}-demo.language`, lang)
  location.reload()
}

/** Leave «Demomodus»: removes the flag and the demo's local storage keys; the caller clears the demo database first. */
export function endDemoMode() {
  localStorage.removeItem(DEMO_MODE_KEY)
  const prefix = ENVIRONMENT.kind === 'demo' ? `${ENVIRONMENT.namespace}.` : 'reqlib-demo.'
  for (const k of Object.keys(localStorage)) if (k.startsWith(prefix)) localStorage.removeItem(k)
  location.reload()
}

/** IndexedDB name and local storage prefix. Never falls back to production for a preview build. */
export function storageNamespace(e: Environment = ENVIRONMENT): string {
  if (e.kind === 'invalid') throw new Error(`Preview metadata invalid: ${e.reason}`)
  return e.namespace
}

export const storageKey = (name: string, e: Environment = ENVIRONMENT) => `${storageNamespace(e)}.${name}`
