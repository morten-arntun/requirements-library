import { createContext, useContext } from 'react'
import type { ValidationIssue } from '../../core/validation/schemaValidator'

/**
 * - off: no file linked; permission: linked, but the browser needs a click to allow access again
 * - synced: library and file are in step; changes are saved automatically
 * - outside: the file was changed elsewhere while there are unsaved local changes; waits for the user
 * - conflict: the file cannot be combined with the library (or is not a valid backup); sync paused
 */
export type LinkedFileStatus = 'unsupported' | 'off' | 'permission' | 'synced' | 'outside' | 'conflict' | 'error'

export interface LinkedFileValue {
  status: LinkedFileStatus
  fileName?: string
  savedAt?: string
  issues: ValidationIssue[]
  message?: string
  busy: boolean
  connectExisting: () => Promise<void>
  connectNew: () => Promise<void>
  grant: () => Promise<void>
  mergeFromFile: () => Promise<void>
  overwriteFile: () => Promise<void>
  disconnect: () => Promise<void>
}

export const LinkedFileContext = createContext<LinkedFileValue | null>(null)
/** For components that may render outside the provider (tests of AppShell alone). */
export const useLinkedFileOptional = () => useContext(LinkedFileContext)

export function useLinkedFile(): LinkedFileValue {
  const v = useContext(LinkedFileContext)
  if (!v) throw new Error('useLinkedFile must be used inside <LinkedFileProvider>')
  return v
}
