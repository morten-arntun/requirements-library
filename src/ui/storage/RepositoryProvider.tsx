import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Repository, StorageStatus } from '../../storage/repository'
import { RepositoryContext, type RepositoryValue } from './RepositoryContext'

const WRITE_METHODS = ['replaceAll', 'applyChanges', 'markExported', 'clear'] as const

/**
 * Provides a Repository to the UI. Pass any implementation of the interface
 * (MemoryRepository now, the IndexedDB adapter later).
 */
export function RepositoryProvider({ repository, children }: { repository: Repository; children: ReactNode }) {
  const [status, setStatus] = useState<StorageStatus | undefined>(undefined)

  const refreshStatus = useCallback(async () => {
    setStatus(await repository.getStatus())
  }, [repository])

  useEffect(() => {
    let active = true
    repository.getStatus().then((s) => {
      if (active) setStatus(s)
    })
    return () => {
      active = false
    }
  }, [repository])

  const value = useMemo<RepositoryValue>(() => {
    const wrapped: Repository = {
      load: () => repository.load(),
      getStatus: () => repository.getStatus(),
      replaceAll: (d) => repository.replaceAll(d),
      applyChanges: (c) => repository.applyChanges(c),
      markExported: (at) => repository.markExported(at),
      clear: () => repository.clear(),
    }
    for (const m of WRITE_METHODS) {
      const original = wrapped[m] as (...args: unknown[]) => Promise<void>
      ;(wrapped as unknown as Record<string, unknown>)[m] = async (...args: unknown[]) => {
        try {
          await original(...args)
        } finally {
          await refreshStatus()
        }
      }
    }
    return { repository: wrapped, status, refreshStatus }
  }, [repository, status, refreshStatus])

  return <RepositoryContext.Provider value={value}>{children}</RepositoryContext.Provider>
}
