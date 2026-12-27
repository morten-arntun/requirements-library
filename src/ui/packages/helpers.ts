import { useCallback, useState } from 'react'
import { issueMessageKey } from '../../core/validation/issues'
import type { ValidationIssue } from '../../core/validation/schemaValidator'
import type { MessageKey } from '../../i18n'
import { checkLockedPackageVersions, type CommandResult } from '../../modules/packages'
import type { TranslateFn } from '../i18n/I18nContext'
import { useLibrary } from '../storage/LibraryContext'

/** "one"/"other" message variant. */
export function plural(t: TranslateFn, base: string, count: number, params: Record<string, unknown> = {}) {
  return t(`${base}.${count === 1 ? 'one' : 'other'}` as MessageKey, { count, ...params })
}

export function issueText(t: TranslateFn, issue: ValidationIssue): string {
  return t(issueMessageKey(issue.code) as MessageKey, issue.params)
}

/**
 * Runs a package command: shows its issues, or checks the locked-version guard
 * and writes through useLibrary().apply() (which runs all domain checks).
 * Returns the issues; an empty list means the change was saved.
 */
export function usePackageCommand() {
  const { data, apply } = useLibrary()
  return useCallback(
    async (result: CommandResult<unknown>): Promise<ValidationIssue[]> => {
      if (!result.ok) return result.issues
      if (!data) return []
      const guard = checkLockedPackageVersions(data, result.changes)
      if (guard.length) return guard
      const r = await apply(result.changes)
      return r.ok ? [] : r.issues
    },
    [data, apply],
  )
}

/** Issue state plus a runner that records issues. */
export function useCommandWithIssues() {
  const exec = usePackageCommand()
  const [issues, setIssues] = useState<ValidationIssue[]>([])
  const run = useCallback(
    async (result: CommandResult<unknown>) => {
      const found = await exec(result)
      setIssues(found)
      return found.length === 0
    },
    [exec],
  )
  return { run, issues, setIssues }
}

export function authorText(a: { name?: string; title?: string }): string {
  return [a.name, a.title].filter(Boolean).join(', ')
}
