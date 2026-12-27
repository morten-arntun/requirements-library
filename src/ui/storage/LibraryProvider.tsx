import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { applyChangeSet, isEmptyChangeSet } from '../../core/changeset'
import type { LibraryData } from '../../core/models'
import { hasErrors } from '../../core/validation/issues'
import { validateDomain } from '../../core/validation/validateDomain'
import { validateImmutability } from '../../core/validation/validateImmutability'
import type { ChangeSet } from '../../storage/repository'
import { useRepository } from './RepositoryContext'
import { LibraryContext, type ApplyResult, type LibraryValue } from './LibraryContext'

/** Holds the loaded library in memory and funnels every write through domain validation. */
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
      if (!data && !changes.library) throw new Error('No library: create one first by passing changes.library')
      const base: LibraryData = data ?? {
        library: changes.library!,
        categories: [],
        requirements: [],
        requirementVersions: [],
        packages: [],
        packageVersions: [],
        relations: [],
      }
      const next = applyChangeSet(base, changes)
      const issues = [...(data ? validateImmutability(data, next) : []), ...validateDomain(next)]
      if (hasErrors(issues)) return { ok: false, issues: issues.filter((i) => i.severity === 'error') }
      if (!isEmptyChangeSet(changes)) await repository.applyChanges(changes)
      setData(next)
      return { ok: true, data: next }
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
