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
  | { kind: 'preview'; namespace: string; preview: PreviewInfo }
  | { kind: 'invalid'; reason: string }

export function resolveEnvironment(env: { pr?: string; commit?: string }, pathname: string): Environment {
  const { pr, commit } = env
  if (!pr && !commit) return { kind: 'production', namespace: 'reqlib' }
  if (!pr || !/^[1-9]\d{0,6}$/.test(pr)) return { kind: 'invalid', reason: 'PR number missing or malformed' }
  if (!commit || !/^[0-9a-f]{7,40}$/.test(commit)) return { kind: 'invalid', reason: 'Commit ID missing or malformed' }
  if (!pathname.includes(`/pr-preview/pr-${pr}/`)) return { kind: 'invalid', reason: `Not served from /pr-preview/pr-${pr}/` }
  return { kind: 'preview', namespace: `reqlib-preview-${pr}`, preview: { pr: Number(pr), commit: commit.slice(0, 7) } }
}

const env = (import.meta.env ?? {}) as Record<string, string | undefined>
export const ENVIRONMENT: Environment = resolveEnvironment(
  { pr: env.VITE_PREVIEW_PR, commit: env.VITE_PREVIEW_COMMIT },
  typeof location === 'undefined' ? '/' : location.pathname,
)

/** IndexedDB name and local storage prefix. Never falls back to production for a preview build. */
export function storageNamespace(e: Environment = ENVIRONMENT): string {
  if (e.kind === 'invalid') throw new Error(`Preview metadata invalid: ${e.reason}`)
  return e.namespace
}

export const storageKey = (name: string, e: Environment = ENVIRONMENT) => `${storageNamespace(e)}.${name}`

/** Demo data and preview reset exist only in PR previews and the local dev server, never in production. */
export const DEMO_ENABLED: boolean = ENVIRONMENT.kind === 'preview' || Boolean((import.meta.env ?? {}).DEV)
