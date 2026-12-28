import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { isEmptyChangeSet } from '../../core/changeset'
import type { LibraryData } from '../../core/models'
import { validateChange } from '../../core/validation/validateChange'
import type { ValidationIssue } from '../../core/validation/schemaValidator'
import type { ChangeSet } from '../../storage/repository'
import { useRepository } from './RepositoryContext'
import { LibraryContext, type ApplyResult, type LibraryValue } from './LibraryContext'

/**
 * Holds the loaded library in memory. apply() is the single enforcement point for
 * in-app writes: history immutability, JSON Schema and domain checks (validateChange).
 */
export function LibraryProvider({ children }: { children: ReactNode }) {
  const { repository } = useRepository()
  const [data, setData] = useState<LibraryData | undefined>(undefined)
  const [loading, setLoading] = useState(true)

  // Latest committed data, independent of render timing, plus a write queue.
  const dataRef = useRef<LibraryData | undefined>(undefined)
  const queue = useRef<Promise<unknown>>(Promise.resolve())
  const commit = (d: LibraryData | undefined) => {
    dataRef.current = d
    setData(d)
  }
  const enqueue = useCallback(<R,>(task: () => Promise<R>): Promise<R> => {
    const run = queue.current.then(task, task)
    queue.current = run.catch(() => undefined)
    return run
  }, [])

  const reload = useCallback(async () => {
    const d = await repository.load()
    commit(d)
    setLoading(false)
  }, [repository])

  useEffect(() => {
    void reload()
  }, [reload])

  const write = useCallback(
    async (changes: ChangeSet): Promise<ApplyResult> => {
      // Validators are loaded on first write, keeping them out of the initial bundle.
      const { ajvValidator } = await import('../../core/validation/ajvValidator')
      const checked = validateChange(dataRef.current, changes, ajvValidator)
      if (!checked.ok) return checked
      if (!isEmptyChangeSet(changes)) await repository.applyChanges(changes)
      commit(checked.next)
      return { ok: true, data: checked.next }
    },
    [repository],
  )

  const apply = useCallback((changes: ChangeSet) => enqueue(() => write(changes)), [enqueue, write])

  const applyWith = useCallback(
    <T extends object>(
      build: (current: LibraryData | undefined) => ({ ok: true; changes: ChangeSet } & T) | { ok: false; issues: ValidationIssue[] },
    ) =>
      enqueue(async () => {
        const built = build(dataRef.current)
        if (!built.ok) return built
        const r = await write(built.changes)
        return r.ok ? { ...r, result: built as unknown as T } : r
      }),
    [enqueue, write],
  )

  const replaceAll = useCallback(
    (d: LibraryData) =>
      enqueue(async () => {
        await repository.replaceAll(d)
        commit(d)
      }),
    [enqueue, repository],
  )

  const value = useMemo<LibraryValue>(() => ({ loading, data, apply, applyWith, replaceAll, reload }), [loading, data, apply, applyWith, replaceAll, reload])
  return <LibraryContext.Provider value={value}>{children}</LibraryContext.Provider>
}
