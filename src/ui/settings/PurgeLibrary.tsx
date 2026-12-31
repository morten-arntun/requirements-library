import { useState } from 'react'
import { ENVIRONMENT, storageKey } from '../../core/environment'
import type { LibraryData } from '../../core/models'
import { Button, Dialog, Panel } from '../components'
import { useI18n } from '../i18n/I18nContext'
import { useExport } from '../import-export/useExport'
import { useRepository } from '../storage/RepositoryContext'

/**
 * Settings › Bibliotek › «Slett biblioteket»: removes the library and everything in it from this
 * browser (IndexedDB, draft recovery, held review items). Language, author and theme are kept.
 * Confirmed by typing the library prefix. Files on disk are never touched.
 */
export function PurgeLibrary({ data }: { data: LibraryData }) {
  const { t } = useI18n()
  const { repository } = useRepository()
  const { exportBackupFile } = useExport()
  const [open, setOpen] = useState(false)
  const [typed, setTyped] = useState('')
  const [busy, setBusy] = useState(false)
  const [exported, setExported] = useState<string>()
  if (ENVIRONMENT.kind === 'demo') return null
  const prefix = data.library.prefix
  const matches = typed.trim() === prefix

  const purge = async () => {
    if (!matches) return
    setBusy(true)
    await repository.clear()
    const own = [storageKey('draftRecovery.'), storageKey('review.held')]
    for (const k of Object.keys(localStorage)) if (own.some((p) => k.startsWith(p))) localStorage.removeItem(k)
    location.hash = '#/library'
    location.reload()
  }

  return (
    <Panel title={t('purge.title')}>
      <div className="flex flex-col gap-3 text-sm" data-testid="purge-library">
        <p className="text-neutral-800">{t('purge.intro')}</p>
        <div>
          <Button variant="danger" onClick={() => (setTyped(''), setOpen(true))}>
            {t('purge.open')}
          </Button>
        </div>
      </div>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title={t('purge.dialogTitle', { name: data.library.name })}
        footer={
          <>
            <Button autoFocus onClick={() => setOpen(false)}>
              {t('action.cancel')}
            </Button>
            <Button variant="danger" disabled={!matches || busy} onClick={() => void purge()}>
              {t('purge.confirm')}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3 text-sm">
          <p>{t('purge.body', { requirements: data.requirements.length, packages: data.packages.length, projects: data.projects.length })}</p>
          <div className="flex flex-wrap items-center gap-2">
            <Button onClick={async () => setExported(await exportBackupFile())}>{t('purge.exportFirst')}</Button>
            {exported && <span role="status">{t('io.export.backupDone', { file: exported })}</span>}
          </div>
          <label className="flex flex-col gap-1">
            <span>{t('purge.typePrefix', { prefix })}</span>
            <input
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              autoComplete="off"
              spellCheck={false}
              className="h-9 rounded border border-neutral-300 bg-white px-2 font-mono text-neutral-900"
              data-testid="purge-prefix"
            />
          </label>
        </div>
      </Dialog>
    </Panel>
  )
}
