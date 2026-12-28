import { useCallback, useState } from 'react'
import type { LibraryData } from '../../core/models'
import type { ValidationIssue } from '../../core/validation/schemaValidator'
import { context, type OpContext, type OpResult } from '../../modules/requirements'
import { useAuthor } from '../settings/author'
import { useLibrary } from '../storage/LibraryContext'

export type Op<T> = (data: LibraryData, ctx: OpContext) => OpResult<T>

/**
 * Runs a domain operation and writes its ChangeSet through useLibrary().apply().
 * apply() enforces history immutability, JSON Schema and domain checks.
 * Issues from any step are kept in `issues` for display.
 */
export function useOps() {
  const { data, applyWith } = useLibrary()
  const [author] = useAuthor()
  const [issues, setIssues] = useState<ValidationIssue[]>([])
  const [busy, setBusy] = useState(false)

  const run = useCallback(
    async <T,>(op: Op<T>, base?: LibraryData): Promise<(OpResult<T> & { ok: true }) | undefined> => {
      const ctx = context({ author })
      setBusy(true)
      try {
        // The op is evaluated against the latest committed data inside the write queue,
        // so repeated clicks cannot create duplicates from a stale snapshot.
        const applied = await applyWith((current) => op((base ?? current) as LibraryData, ctx) as never)
        if (!applied.ok) {
          setIssues(applied.issues)
          return undefined
        }
        setIssues([])
        return (applied as unknown as { result: OpResult<T> & { ok: true } }).result
      } finally {
        setBusy(false)
      }
    },
    [applyWith, author],
  )

  const clearIssues = useCallback(() => setIssues([]), [])
  return { data, author, run, issues, clearIssues, busy }
}
