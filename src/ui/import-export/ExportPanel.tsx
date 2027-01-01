import { useId, useState } from 'react'
import { FigureExportError } from '../../import-export/figures'
import { Button } from '../components'
import { useI18n } from '../i18n/I18nContext'
import { StorageStatusDetails } from './StorageStatusDetails'
import { useExport } from './useExport'
import { useLibrary } from '../storage/LibraryContext'
import { downloadBlob } from './download'
import { exportFileName } from '../../import-export/exportJson'
import { nowUtc } from '../../core/time'

function Checkbox({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  const id = useId()
  return (
    <div className="flex items-start gap-2">
      <input
        id={id}
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-0.5 size-4 shrink-0 accent-accent-700"
      />
      <label htmlFor={id} className="text-sm text-neutral-900">
        {label}
      </label>
    </div>
  )
}

type Msg = { tone: 'ok' | 'error'; text: string }

function Message({ msg }: { msg: Msg | undefined }) {
  if (!msg) return null
  return (
    <p role="status" className={msg.tone === 'ok' ? 'text-sm text-green-800' : 'text-sm font-medium text-red-700'}>
      {msg.text}
    </p>
  )
}

export function BackupExportSection() {
  const { t } = useI18n()
  const { canExport, exportBackupFile } = useExport()
  const [msg, setMsg] = useState<Msg>()
  const [busy, setBusy] = useState(false)

  const run = async () => {
    setBusy(true)
    setMsg(undefined)
    try {
      const name = await exportBackupFile()
      if (name) setMsg({ tone: 'ok', text: t('io.export.backupDone', { file: name }) })
    } catch (e) {
      setMsg({ tone: 'error', text: e instanceof FigureExportError ? t('svg.export.blocked', { items: e.items.join(', ') }) : t('io.export.failed', { message: e instanceof Error ? e.message : String(e) }) })
    } finally {
      setBusy(false)
    }
  }

  return (
    <section aria-labelledby="io-backup-title" className="flex flex-col gap-3">
      <h3 id="io-backup-title" className="text-sm font-semibold text-neutral-900">
        {t('export.backup')}
      </h3>
      <p className="text-sm text-neutral-700">{t('io.export.backupHelp')}</p>
      <StorageStatusDetails />
      <div>
        <Button variant="primary" onClick={run} disabled={!canExport || busy}>
          {t('io.export.backupButton')}
        </Button>
      </div>
      {!canExport && <p className="text-sm text-neutral-700">{t('io.export.noLibrary')}</p>}
      <Message msg={msg} />
    </section>
  )
}

export function SharingExportSection() {
  const { t } = useI18n()
  const { canExport, exportSharingFile } = useExport()
  const [anonymiseAuthor, setAnonymiseAuthor] = useState(false)
  const [omitSourceReferences, setOmitSourceReferences] = useState(false)
  const [msg, setMsg] = useState<Msg>()
  const redacted = anonymiseAuthor || omitSourceReferences

  const run = () => {
    setMsg(undefined)
    try {
      const name = exportSharingFile({ anonymiseAuthor, omitSourceReferences })
      if (name) setMsg({ tone: 'ok', text: t('io.export.sharingDone', { file: name }) })
    } catch (e) {
      setMsg({ tone: 'error', text: e instanceof FigureExportError ? t('svg.export.blocked', { items: e.items.join(', ') }) : t('io.export.failed', { message: e instanceof Error ? e.message : String(e) }) })
    }
  }

  return (
    <section aria-labelledby="io-sharing-title" className="flex flex-col gap-3">
      <h3 id="io-sharing-title" className="text-sm font-semibold text-neutral-900">
        {t('export.sharing')}
      </h3>
      <p className="text-sm text-neutral-700">{t('io.export.sharingHelp')}</p>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-medium text-neutral-800">{t('io.export.sharingOptions')}</legend>
        <Checkbox label={t('export.anonymiseAuthor')} checked={anonymiseAuthor} onChange={setAnonymiseAuthor} />
        <Checkbox label={t('export.omitSourceReferences')} checked={omitSourceReferences} onChange={setOmitSourceReferences} />
      </fieldset>
      <p className="rounded border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-950">
        {redacted ? t('export.redactedNotice') : t('io.export.sharingNotBackup')}
      </p>
      <div>
        <Button onClick={run} disabled={!canExport}>
          {t('io.export.sharingButton')}
        </Button>
      </div>
      <Message msg={msg} />
    </section>
  )
}

/** Per-subject set as ZIP for a Git data repository. */
export function SubjectSetExportSection() {
  const { t } = useI18n()
  const { data } = useLibrary()
  const [msg, setMsg] = useState<Msg>()
  const [busy, setBusy] = useState(false)
  const run = async () => {
    if (!data) return
    setBusy(true)
    setMsg(undefined)
    try {
      const [{ exportSubjectSet }, { zipSync, strToU8 }] = await Promise.all([import('../../import-export/subjectSet'), import('fflate')])
      const files = await exportSubjectSet(data)
      // Fixed timestamps keep the ZIP byte-identical for identical data.
      const zip = zipSync(Object.fromEntries(files.map((f) => [f.path, [strToU8(f.text), { mtime: new Date('2026-01-01T00:00:00Z') }]])))
      const name = exportFileName(data, 'backup', nowUtc()).replace(/sikkerhetskopi/, 'fagomrader').replace(/\.json$/, '.zip')
      downloadBlob(name, new Blob([zip as BlobPart], { type: 'application/zip' }))
      setMsg({ tone: 'ok', text: t('io.export.setDone', { file: name, n: files.length }) })
    } catch (e) {
      setMsg({ tone: 'error', text: e instanceof FigureExportError ? t('svg.export.blocked', { items: e.items.join(', ') }) : t('io.export.failed', { message: e instanceof Error ? e.message : String(e) }) })
    } finally {
      setBusy(false)
    }
  }
  return (
    <section aria-labelledby="io-set-title" className="flex flex-col gap-3">
      <h3 id="io-set-title" className="text-sm font-semibold text-neutral-900">{t('io.export.setTitle')}</h3>
      <p className="text-sm text-neutral-700">{t('io.export.setHelp')}</p>
      <div>
        <Button onClick={() => void run()} disabled={!data || busy} data-testid="io-export-set">{t('io.export.setButton')}</Button>
      </div>
      <Message msg={msg} />
    </section>
  )
}
