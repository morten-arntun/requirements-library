import { createContext, useContext } from 'react'
import type { LibraryData } from '../../core/models'
import type { ValidationIssue } from '../../core/validation/schemaValidator'
import type { ChangeSet } from '../../storage/repository'

export type ApplyResult = { ok: true; data: LibraryData } | { ok: false; issues: ValidationIssue[] }

export interface LibraryValue {
  /** True until the first load has finished. */
  loading: boolean
  /** undefined when no library exists yet (first start). */
  data: LibraryData | undefined
  /**
   * The ONLY way UI code writes library data. Applies the change in memory,
   * checks history immutability, JSON Schema and all domain rules on the result
   * (core/validation/validateChange), and writes to the repository in one
   * transaction only if there are no errors.
   */
  apply: (changes: ChangeSet) => Promise<ApplyResult>
  /**
   * Like apply(), but builds the change from the latest committed data. Writes are
   * queued one at a time, so rapid repeated clicks always see the previous result.
   */
  applyWith: <T extends object>(
    build: (current: LibraryData | undefined) => ({ ok: true; changes: ChangeSet } & T) | { ok: false; issues: ValidationIssue[] },
  ) => Promise<({ ok: true; data: LibraryData } & { result: T }) | { ok: false; issues: ValidationIssue[] }>
  /** Replace everything (restore after a validated import). */
  replaceAll: (data: LibraryData) => Promise<void>
  /** Re-read from storage. */
  reload: () => Promise<void>
}

export const LibraryContext = createContext<LibraryValue | null>(null)

export function useLibrary(): LibraryValue {
  const v = useContext(LibraryContext)
  if (!v) throw new Error('useLibrary must be used inside <LibraryProvider>')
  return v
}
