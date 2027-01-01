import { useCallback } from 'react'
import { nowUtc } from '../../core/time'
import { exportBackup, exportFileName, exportSharing } from '../../import-export/exportJson'
import { useI18n } from '../i18n/I18nContext'
import { useLibrary } from '../storage/LibraryContext'
import { useRepository } from '../storage/RepositoryContext'
import { downloadTextFile } from './download'

export interface SharingChoice {
  anonymiseAuthor: boolean
  omitSourceReferences: boolean
  includeProjects: boolean
}

/** Export actions. Only the complete backup updates "last exported". */
export function useExport() {
  const { data } = useLibrary()
  const { repository } = useRepository()
  const { t } = useI18n()

  /** Download a complete backup, then record the export. Returns the file name. */
  const exportBackupFile = useCallback(async (): Promise<string | undefined> => {
    if (!data) return undefined
    const createdAt = nowUtc()
    const name = exportFileName(data, 'backup', createdAt)
    downloadTextFile(name, exportBackup(data, { createdAt }))
    await repository.markExported(createdAt)
    return name
  }, [data, repository])

  /** Download a sharing file. Never counts as a backup. */
  const exportSharingFile = useCallback(
    (choice: SharingChoice): string | undefined => {
      if (!data) return undefined
      const createdAt = nowUtc()
      const name = exportFileName(data, 'sharing', createdAt)
      downloadTextFile(name, exportSharing(data, { createdAt, ...choice, anonymousAuthorTitle: t('export.anonymousAuthor') }))
      return name
    },
    [data, t],
  )

  return { canExport: Boolean(data), exportBackupFile, exportSharingFile }
}
