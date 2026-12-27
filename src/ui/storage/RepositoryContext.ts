import { createContext, useContext } from 'react'
import type { Repository, StorageStatus } from '../../storage/repository'

export interface RepositoryValue {
  /** Writes through this repository refresh `status` automatically. */
  repository: Repository
  /** undefined until the first status read has completed. */
  status: StorageStatus | undefined
  refreshStatus: () => Promise<void>
}

export const RepositoryContext = createContext<RepositoryValue | null>(null)

export function useRepository(): RepositoryValue {
  const value = useContext(RepositoryContext)
  if (!value) throw new Error('useRepository must be used inside <RepositoryProvider>')
  return value
}
