import { useCallback, useState } from 'react'
import type { LibraryData } from '../../core/models'
import type { ValidationIssue } from '../../core/validation/schemaValidator'
import { context, precheckChanges, type OpContext, type OpResult } from '../../modules/requirements'
import { useAuthor } from '../settings/author'
import { useLibrary } from '../storage/LibraryContext'

export type Op<T> = (data: LibraryData, ctx: OpContext) => OpResult<T>

/**
 * Runs a domain operation and writes its ChangeSet through useLibrary().apply().
 * History protection and JSON Schema are checked first (apply() runs the domain
 * checks). Issues from any step are kept in `issues` for display.
 */
export function useOps() {
  const { data, apply } = useLibrary()
  const [author] = useAuthor()
  const [issues, setIssues] = useState<ValidationIssue[]>([])
  const [busy, setBusy] = useState(false)

  const run = useCallback(
    async <T,>(op: Op<T>, base?: LibraryData): Promise<(OpResult<T> & { ok: true }) | undefined> => {
      const current = base ?? data
      const ctx = context({ author })
      const result = op(current as LibraryData, ctx)
      if (!result.ok) {
        setIssues(result.issues)
        return undefined
      }
      const pre = precheckChanges(current, result.changes)
      if (pre.length) {
        setIssues(pre)
        return undefined
      }
      setBusy(true)
      try {
        const applied = await apply(result.changes)
        if (!applied.ok) {
          setIssues(applied.issues)
          return undefined
        }
      } finally {
        setBusy(false)
      }
      setIssues([])
      return result
    },
    [data, apply, author],
  )

  const clearIssues = useCallback(() => setIssues([]), [])
  return { data, author, run, issues, clearIssues, busy }
}
