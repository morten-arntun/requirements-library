import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { isEmptyChangeSet } from '../../core/changeset'
import type { LibraryData } from '../../core/models'
import { validateChange } from '../../core/validation/validateChange'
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

  const reload = useCallback(async () => {
    setData(await repository.load())
    setLoading(false)
  }, [repository])

  useEffect(() => {
    void reload()
  }, [reload])

  const apply = useCallback(
    async (changes: ChangeSet): Promise<ApplyResult> => {
      // Validators are loaded on first write, keeping them out of the initial bundle.
      const { ajvValidator } = await import('../../core/validation/ajvValidator')
      const checked = validateChange(data, changes, ajvValidator)
      if (!checked.ok) return checked
      if (!isEmptyChangeSet(changes)) await repository.applyChanges(changes)
      setData(checked.next)
      return { ok: true, data: checked.next }
    },
    [data, repository],
  )

  const replaceAll = useCallback(
    async (d: LibraryData) => {
      await repository.replaceAll(d)
      setData(d)
    },
    [repository],
  )

  const value = useMemo<LibraryValue>(() => ({ loading, data, apply, replaceAll, reload }), [loading, data, apply, replaceAll, reload])
  return <LibraryContext.Provider value={value}>{children}</LibraryContext.Provider>
}
