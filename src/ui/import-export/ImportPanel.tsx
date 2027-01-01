import { useId, useState, type ChangeEvent } from 'react'
import { config } from '../../config.generated'
import type { CollectionSummary, ImportPlan } from '../../import-export/importJson'
import { totals } from './issues'
import { Button, ConfirmDialog, cx } from '../components'
import { useI18n } from '../i18n/I18nContext'
import type { MessageKey } from '../../i18n'
import { useLibrary } from '../storage/LibraryContext'
import { ImportPreview } from './ImportPreview'
import { upgradeEntries } from '../../import-export/formatCatalogue'
import { SCHEMA_VERSION, type LibraryData } from '../../core/models'
import { useExport } from './useExport'
import { getAuthor } from '../settings/author'
import { newId, nowUtc } from '../../core/time'
import { BundlePreview, SubjectMapStatus } from './BundlePreview'
import { NEW_SUBJECT, type BundleContents, type BundleMode, type BundleSelection, type NewLibrary } from '../../import-export/bundle'
import { LIBRARY_PREFIX_PATTERN } from '../../modules/requirements'

type What = 'library' | 'bundle'

type Phase =
  | { kind: 'idle' }
  | { kind: 'reading'; fileName: string }
  | { kind: 'preview'; file: File; plan: ImportPlan }
  | { kind: 'applying'; file: File; plan: ImportPlan }
  | { kind: 'done'; fileName: string; totals: CollectionSummary; upgradedFrom?: string }
  | { kind: 'failed'; fileName: string; message: string }

export function ImportPanel() {
  const { t, formatNumber } = useI18n()
  const { data, loading, replaceAll } = useLibrary()
  const { exportBackupFile } = useExport()
  const inputId = useId()
  const [phase, setPhase] = useState<Phase>({ kind: 'idle' })
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [backupFile, setBackupFile] = useState<string>()
  const [backupError, setBackupError] = useState<string>()

  // The import pipeline and the Ajv validators are loaded on demand to keep the initial bundle small.
  const [quarantine, setQuarantine] = useState(false)
  const [acknowledged, setAcknowledged] = useState(false)
  const [what, setWhat] = useState<What>('library')
  const [mode, setMode] = useState<BundleMode>('drafts')
  const [url, setUrl] = useState('')
  const author = getAuthor()
  // «Hent krav fra andre»: what the source offers, the choice, the subject mapping and (without a library) the new library.
  const [contents, setContents] = useState<BundleContents>()
  const [selection, setSelection] = useState<BundleSelection>({})
  const [subjectMap, setSubjectMap] = useState<Record<string, string>>({})
  const [bundlePreview, setBundlePreview] = useState<LibraryData>()
  const [newLib, setNewLib] = useState<NewLibrary>({ name: '', prefix: '', organization: '' })
  const newLibValid = newLib.name.trim().length > 0 && LIBRARY_PREFIX_PATTERN.test(newLib.prefix.trim().toUpperCase())
  type Sel = { what: What; mode: BundleMode; selection: BundleSelection; subjectMap: Record<string, string>; newLib: NewLibrary }
  const plan = async (file: File, restoreQuarantine = quarantine, sel: Sel = { what, mode, selection, subjectMap, newLib }) => {
    const [{ planImportFile }, { ajvValidator }, { toBundle, bundleContents, suggestSubjectMap }] = await Promise.all([
      import('../../import-export/importJson'),
      import('../../core/validation/ajvValidator'),
      import('../../import-export/bundle'),
    ])
    const transform =
      sel.what === 'bundle'
        ? (d: Parameters<typeof toBundle>[0]) => {
            setContents(bundleContents(d, sel.mode))
            const suggested = suggestSubjectMap(d, data)
            const map = { ...suggested, ...sel.subjectMap }
            if (Object.keys(suggested).some((k) => !(k in sel.subjectMap))) setSubjectMap(map)
            const result = toBundle(d, {
              mode: sel.mode,
              existing: data,
              author: author ?? { name: t('bundle.unknownAuthor') },
              now: nowUtc(),
              newId,
              selection: sel.selection,
              subjectMap: map,
              ...(!data && sel.newLib.name.trim() && LIBRARY_PREFIX_PATTERN.test(sel.newLib.prefix.trim().toUpperCase()) ? { newLibrary: sel.newLib } : {}),
            })
            setBundlePreview(result)
            return result
          }
        : undefined
    const opts = { validator: ajvValidator, existing: data, config, restoreQuarantine, transform }
    return planImportFile(file, opts)
  }

  const onFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = '' // allow picking the same file again
    if (file) await start(file)
  }

  const onUrl = async () => {
    if (!url.trim()) return
    setPhase({ kind: 'reading', fileName: url.trim() })
    try {
      const { fetchImportFile } = await import('../../import-export/fetchUrl')
      await start(await fetchImportFile(url, config.maxImportFileSizeMB * 1024 * 1024))
    } catch (err) {
      const e = err as { code?: string; params?: Record<string, unknown> }
      const message = e.code?.startsWith('url.') ? t(`io.${e.code}` as MessageKey, e.params) : err instanceof Error ? err.message : String(err)
      setPhase({ kind: 'failed', fileName: url.trim(), message })
    }
  }

  const reselect = async (change: Partial<Sel>) => {
    const sel: Sel = { what, mode, selection, subjectMap, newLib, ...change }
    setWhat(sel.what)
    setMode(sel.mode)
    setSelection(sel.selection)
    setSubjectMap(sel.subjectMap)
    setNewLib(sel.newLib)
    if (phase.kind === 'preview') setPhase({ kind: 'preview', file: phase.file, plan: await plan(phase.file, quarantine, sel) })
  }
  const allIds = (key: 'packageIds' | 'subjectIds') => (key === 'packageIds' ? (contents?.packages ?? []).map((p) => p.id) : (contents?.subjects ?? []).map((x) => x.id))
  const toggle = (key: 'packageIds' | 'subjectIds', id: string, on: boolean) => {
    const other = key === 'packageIds' ? 'subjectIds' : 'packageIds'
    const cur = selection[key] ?? allIds(key)
    void reselect({ selection: { [other]: selection[other] ?? allIds(other), [key]: on ? [...new Set([...cur, id])] : cur.filter((x) => x !== id) } })
  }
  const setAll = (on: boolean) => void reselect({ selection: on ? {} : { packageIds: [], subjectIds: [] } })
  const isOn = (key: 'packageIds' | 'subjectIds', id: string) => (selection[key] ? selection[key]!.includes(id) : true)

  const start = async (file: File) => {
    setContents(undefined)
    setSelection({})
    setSubjectMap({})
    setBackupFile(undefined)
    setBackupError(undefined)
    setQuarantine(false)
    setAcknowledged(false)
    setPhase({ kind: 'reading', fileName: file.name })
    try {
      // A new file starts with a fresh choice; state set above is not visible in this closure yet.
      setPhase({ kind: 'preview', file, plan: await plan(file, false, { what, mode, selection: {}, subjectMap: {}, newLib }) })
    } catch (err) {
      setPhase({ kind: 'failed', fileName: file.name, message: err instanceof Error ? err.message : String(err) })
    }
  }

  const exportFirst = async () => {
    setBackupError(undefined)
    try {
      setBackupFile(await exportBackupFile())
    } catch (err) {
      setBackupError(t('io.export.failed', { message: err instanceof Error ? err.message : String(err) }))
    }
  }

  const confirm = async () => {
    if (phase.kind !== 'preview') return
    setConfirmOpen(false)
    const { file } = phase
    setPhase({ kind: 'applying', file, plan: phase.plan })
    try {
      // Re-check against the current library in case it changed after the preview.
      const fresh = await plan(file)
      if (!fresh.ok || !fresh.result) {
        setPhase({ kind: 'preview', file, plan: fresh })
        return
      }
      await replaceAll(fresh.result)
      setBackupFile(undefined)
      setBackupError(undefined)
      setPhase({
        kind: 'done',
        fileName: file.name,
        totals: totals(fresh),
        upgradedFrom: fresh.compatibility?.state === 'upgrade_available' ? fresh.compatibility.source : undefined,
      })
    } catch (err) {
      setPhase({ kind: 'failed', fileName: file.name, message: err instanceof Error ? err.message : String(err) })
    }
  }

  const toggleQuarantine = async (on: boolean) => {
    if (phase.kind !== 'preview') return
    setQuarantine(on)
    setPhase({ kind: 'preview', file: phase.file, plan: await plan(phase.file, on) })
  }

  const reset = () => {
    setContents(undefined)
    setSelection({})
    setSubjectMap({})
    setQuarantine(false)
    setAcknowledged(false)
    setPhase({ kind: 'idle' })
    setBackupFile(undefined)
    setBackupError(undefined)
  }

  const busy = loading || phase.kind === 'reading' || phase.kind === 'applying'
  const current = phase.kind === 'preview' || phase.kind === 'applying' ? phase : undefined
  const upgrading = current?.plan.ok && current.plan.compatibility?.state === 'upgrade_available'
  const reviews = upgrading && current ? upgradeEntries(current.plan.compatibility!.source).filter((e) => e.review) : []
  const needsAck = reviews.length > 0 && !acknowledged
  // «Gjenopprett mitt bibliotek» takes only this library's own, complete backup.
  const header = current?.plan.header
  const restoreBlock: MessageKey | undefined =
    what !== 'library' || !header ? undefined
    : header.fileType === 'sharing' || header.redacted ? 'bundle.block.sharing'
    : data && header.libraryId !== data.library.id ? 'bundle.block.otherLibrary'
    : undefined
  const importBlocked = Boolean(restoreBlock) || (what === 'bundle' && !data && !newLibValid)

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-neutral-700">{t('io.import.help', { maxMB: formatNumber(config.maxImportFileSizeMB) })}</p>
      <fieldset className="flex flex-col gap-1.5 text-sm" data-testid="import-what">
        <legend className="mb-1 font-medium text-neutral-900">{t('bundle.what')}</legend>
        {(['library', 'bundle'] as const).map((w) => (
          <label key={w} className="inline-flex items-start gap-2">
            <input type="radio" name="import-what" className="mt-0.5 size-4" checked={what === w} disabled={busy} onChange={() => void reselect({ what: w, mode })} />
            <span>
              <span className="font-medium">{t(`bundle.what.${w}`)}</span>
              <span className="block text-xs text-neutral-700">{t(`bundle.what.${w}.help`)}</span>
            </span>
          </label>
        ))}
        {what === 'bundle' && (
          <div className="ml-6 flex flex-col gap-1.5 border-l-2 border-neutral-200 pl-3" data-testid="import-mode">
            {(['drafts', 'asIs'] as const).map((m) => (
              <label key={m} className="inline-flex items-start gap-2">
                <input type="radio" name="import-mode" className="mt-0.5 size-4" checked={mode === m} disabled={busy} onChange={() => void reselect({ what, mode: m })} />
                <span>
                  <span className="font-medium">{t(`bundle.mode.${m}`)}</span>
                  <span className="block text-xs text-neutral-700">{t(`bundle.mode.${m}.help`)}</span>
                </span>
              </label>
            ))}
            {mode === 'drafts' && !author && <p className="text-xs font-medium text-amber-900">{t('bundle.noAuthor')}</p>}
          </div>
        )}
      </fieldset>
      <div className="flex flex-wrap items-center gap-2">
        <input
          id={inputId}
          type="file"
          accept=".json,application/json"
          className="peer sr-only"
          onChange={onFile}
          disabled={busy}
          data-testid="io-import-input"
        />
        <label
          htmlFor={inputId}
          className={cx(
            'inline-flex h-9 cursor-pointer items-center rounded border border-accent-700 bg-accent-700 px-3.5 text-sm font-medium whitespace-nowrap text-white hover:bg-accent-800',
            'peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent-700',
            busy && 'cursor-not-allowed opacity-50',
          )}
        >
          {t('io.import.chooseFile')}
        </label>
        <span className="text-sm text-neutral-700">{t('io.url.or')}</span>
        <form
          className="flex min-w-0 flex-1 flex-wrap gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            void onUrl()
          }}
        >
          <input
            type="url"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://…"
            aria-label={t('io.url.label')}
            className="h-9 min-w-0 flex-1 rounded border border-neutral-300 bg-white px-2 text-sm text-neutral-900"
            disabled={busy}
            data-testid="io-import-url"
          />
          <Button type="submit" disabled={busy || !url.trim()}>
            {t('io.url.fetch')}
          </Button>
          <p className="w-full text-xs text-amber-900" data-testid="io-import-url-warning">
            {t('io.url.trust')}
          </p>
        </form>
        {phase.kind === 'reading' && (
          <p role="status" className="text-sm text-neutral-700">
            {t('io.import.reading', { file: phase.fileName })}
          </p>
        )}
      </div>

      {phase.kind === 'done' && (
        <div role="status" className="rounded border border-green-300 bg-green-50 px-3 py-2 text-sm text-green-900">
          <p className="font-medium">{t('io.import.done', { file: phase.fileName })}</p>
          <p className="mt-1">
            {t('io.import.doneCounts', {
              new: formatNumber(phase.totals.new),
              changed: formatNumber(phase.totals.changed),
              identical: formatNumber(phase.totals.identical),
              kept: formatNumber(phase.totals.kept),
            })}
          </p>
          {what === 'bundle' && mode === 'drafts' && <p className="mt-1">{t('bundle.doneDrafts')}</p>}
          {phase.upgradedFrom ? (
            <div className="mt-2 flex flex-col gap-2" data-testid="upgrade-done">
              <p className="font-medium">{t('format.done', { current: SCHEMA_VERSION })}</p>
              <div>
                <Button onClick={exportFirst}>{t('format.exportBackup')}</Button>
              </div>
              {backupFile && <p role="status">{t('io.export.backupDone', { file: backupFile })}</p>}
              {backupError && <p className="font-medium text-red-700">{backupError}</p>}
            </div>
          ) : (
            <p className="mt-1">{t('io.import.doneBackupHint')}</p>
          )}
        </div>
      )}

      {phase.kind === 'failed' && (
        <div role="alert" className="rounded border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-950">
          <p className="font-medium">{t('io.import.failed', { file: phase.fileName })}</p>
          <p className="mt-1 break-words">{phase.message}</p>
          <p className="mt-1">{t('import.cancelled')}</p>
        </div>
      )}

      {current && (
        <ImportPreview fileName={current.file.name} plan={current.plan}>
          {current.plan.quarantine && (
            <div
              role="region"
              aria-label={t('svg.quarantine.title')}
              className="mb-3 rounded border border-amber-400 bg-amber-50 p-3 text-sm text-amber-950"
              data-testid="svg-quarantine"
            >
              <p className="font-semibold">{t('svg.quarantine.title')}</p>
              <p className="mt-1">{t('svg.quarantine.intro')}</p>
              <ul className="mt-2 list-disc pl-5">
                {current.plan.quarantine.items.map((i) => (
                  <li key={i.path}>
                    <code className="text-xs">{i.path}</code>: {t(i.code as MessageKey, i.params)}
                  </li>
                ))}
              </ul>
              <label className="mt-2 inline-flex items-center gap-2 font-medium">
                <input type="checkbox" className="size-4" checked={quarantine} disabled={busy} onChange={(e) => void toggleQuarantine(e.target.checked)} />
                {t('svg.quarantine.confirm')}
              </label>
            </div>
          )}
          {what === 'library' && restoreBlock && (
            <div role="alert" className="mb-3 flex flex-col gap-2 rounded border border-amber-400 bg-amber-50 p-3 text-sm text-amber-950" data-testid="restore-block">
              <p className="font-medium">{t(restoreBlock)}</p>
              <div>
                <Button onClick={() => void reselect({ what: 'bundle' })}>{t('bundle.useOthers')}</Button>
              </div>
            </div>
          )}
          {what === 'bundle' && contents && (
            <div className="mb-3 flex min-w-0 flex-col gap-3 rounded border border-neutral-300 bg-neutral-50 p-3 text-sm" data-testid="bundle-choices">
              <p>{t('bundle.source', { source: [contents.library.organization, contents.library.name].filter(Boolean).join(' · ') })}</p>
              {!data && (
                <fieldset className="flex flex-col gap-2" data-testid="bundle-new-library">
                  <legend className="font-medium text-neutral-900">{t('bundle.newLibrary')}</legend>
                  <p className="text-xs text-neutral-700">{t('bundle.newLibrary.help')}</p>
                  <div className="grid min-w-0 gap-2">
                    {(['name', 'prefix', 'organization'] as const).map((k) => (
                      <label key={k} className="flex flex-col gap-1">
                        <span className="text-xs font-medium">{t(k === 'name' ? 'settings.library.name' : k === 'prefix' ? 'settings.library.prefix' : 'settings.library.organization')}</span>
                        <input
                          className="h-8 w-full min-w-0 rounded border border-neutral-300 bg-white px-2 text-sm text-neutral-900"
                          value={newLib[k] ?? ''}
                          maxLength={k === 'prefix' ? 10 : undefined}
                          onChange={(e) => setNewLib({ ...newLib, [k]: k === 'prefix' ? e.target.value.toUpperCase() : e.target.value })}
                          onBlur={() => void reselect({})}
                          data-testid={`bundle-new-${k}`}
                        />
                      </label>
                    ))}
                  </div>
                  {!newLibValid && <p className="text-xs font-medium text-amber-900">{t('bundle.newLibrary.required')}</p>}
                </fieldset>
              )}
              <fieldset className="flex flex-col gap-1" data-testid="bundle-select">
                <legend className="font-medium text-neutral-900">{t('bundle.select')}</legend>
                <p className="text-xs text-neutral-700">{t('bundle.select.help')}</p>
                <div className="flex gap-2">
                  <Button size="sm" onClick={() => setAll(true)} disabled={busy}>{t('doc.selectAll')}</Button>
                  <Button size="sm" onClick={() => setAll(false)} disabled={busy}>{t('doc.selectNone')}</Button>
                </div>
                {current.plan.ok && current.plan.result && (
                  <p className="mt-1 rounded border border-accent-200 bg-accent-50 px-2 py-1 font-medium text-accent-900" role="status" data-testid="bundle-total">
                    {t('bundle.total', { requirements: formatNumber(current.plan.summary.requirements.new + current.plan.summary.requirements.changed + current.plan.summary.requirements.identical), packages: formatNumber(current.plan.summary.packages.new + current.plan.summary.packages.changed + current.plan.summary.packages.identical) })}
                  </p>
                )}
                {contents.packages.length > 0 && <p className="mt-1 text-xs font-semibold uppercase text-neutral-700">{t('bundle.select.packages')}</p>}
                {contents.packages.map((p) => (
                  <label key={p.id} className="inline-flex items-center gap-2">
                    <input type="checkbox" className="size-4" checked={isOn('packageIds', p.id)} disabled={busy} onChange={(e) => toggle('packageIds', p.id, e.target.checked)} />
                    <span><span className="font-mono text-xs">{p.code}</span> {p.name} <span className="text-xs text-neutral-700">({t('bundle.count', { n: formatNumber(p.requirements) })}{p.subjectIds.length ? `, ${p.subjectIds.map((id) => contents.subjects.find((x) => x.id === id)?.subjectPrefix ?? '').filter(Boolean).join(', ')}` : ''})</span></span>
                  </label>
                ))}
                {contents.subjects.length > 0 && <p className="mt-1 text-xs font-semibold uppercase text-neutral-700">{t('bundle.select.subjects')}</p>}
                {contents.subjects.map((x) => (
                  <label key={x.id} className="inline-flex items-center gap-2">
                    <input type="checkbox" className="size-4" checked={isOn('subjectIds', x.id)} disabled={busy} onChange={(e) => toggle('subjectIds', x.id, e.target.checked)} />
                    <span>{x.subjectPrefix && <span className="font-mono text-xs">{x.subjectPrefix} </span>}{x.name} <span className="text-xs text-neutral-700">({t('bundle.count', { n: formatNumber(x.requirements) })})</span></span>
                  </label>
                ))}
              </fieldset>
              {mode === 'drafts' && contents.subjects.some((x) => isOn('subjectIds', x.id)) && (
                <fieldset className="flex flex-col gap-1" data-testid="bundle-map">
                  <legend className="font-medium text-neutral-900">{t('bundle.map')}</legend>
                  <p className="text-xs text-neutral-700">{t('bundle.map.help')}</p>
                  {contents.subjects.map((x) => (
                    <label key={x.id} className="flex min-w-0 flex-col gap-1">
                      <span>{x.subjectPrefix && <span className="font-mono text-xs">{x.subjectPrefix} </span>}{x.name}</span>
                      <select
                        className="h-8 w-full min-w-0 rounded border border-neutral-300 bg-white px-2 text-sm text-neutral-900"
                        value={subjectMap[x.id] ?? NEW_SUBJECT}
                        disabled={busy}
                        onChange={(e) => void reselect({ subjectMap: { ...subjectMap, [x.id]: e.target.value } })}
                        aria-label={t('bundle.map.target', { name: x.name })}
                      >
                        <option value={NEW_SUBJECT}>{t('bundle.map.new', { prefix: x.subjectPrefix ?? '' })}</option>
                        {(data?.categories ?? []).filter((c) => !c.parentId).map((c) => (
                          <option key={c.id} value={c.id}>{c.subjectPrefix ? `${c.subjectPrefix} – ` : ''}{c.name}</option>
                        ))}
                      </select>
                      <SubjectMapStatus target={subjectMap[x.id]} prefix={x.subjectPrefix} name={x.name} local={data?.categories ?? []} />
                    </label>
                  ))}
                </fieldset>
              )}
              {bundlePreview && current.plan.ok && <BundlePreview bundle={bundlePreview} contents={contents} local={data?.categories ?? []} />}
            </div>
          )}
          {current.plan.ok ? (
            <div className="flex flex-col gap-3">
              {data && (
                <div className="flex flex-col gap-2 rounded border border-neutral-300 bg-neutral-50 p-3 text-sm">
                  <p className="text-neutral-900">{t('io.import.replaceNotice')}</p>
                  <div>
                    <Button onClick={exportFirst} disabled={busy}>
                      {t('io.import.exportFirst')}
                    </Button>
                  </div>
                  {backupFile && (
                    <p role="status" className="text-green-800">
                      {t('io.export.backupDone', { file: backupFile })}
                    </p>
                  )}
                  {backupError && <p className="font-medium text-red-700">{backupError}</p>}
                </div>
              )}
              {reviews.length > 0 && (
                <label className="inline-flex items-center gap-2 text-sm font-medium text-amber-900">
                  <input type="checkbox" className="size-4" checked={acknowledged} disabled={busy} onChange={(e) => setAcknowledged(e.target.checked)} data-testid="upgrade-ack" />
                  {t('format.acknowledge')}
                </label>
              )}
              <div className="flex flex-wrap gap-2">
                <Button variant="primary" onClick={() => setConfirmOpen(true)} disabled={busy || needsAck || importBlocked}>
                  {upgrading ? t('format.importUpgrade') : t('io.import.importButton')}
                </Button>
                <Button onClick={reset} disabled={busy}>
                  {t('action.cancel')}
                </Button>
              </div>
            </div>
          ) : (
            <div>
              <Button onClick={reset}>{t('io.import.closePreview')}</Button>
            </div>
          )}
        </ImportPreview>
      )}

      <ConfirmDialog
        open={confirmOpen && phase.kind === 'preview'}
        title={t('io.import.confirmTitle')}
        confirmLabel={t('io.import.confirmButton')}
        onConfirm={confirm}
        onCancel={() => setConfirmOpen(false)}
      >
        {phase.kind === 'preview' && (
          <div className="flex flex-col gap-2">
            <p>
              {t('io.import.confirmCounts', {
                new: formatNumber(totals(phase.plan).new),
                changed: formatNumber(totals(phase.plan).changed),
                identical: formatNumber(totals(phase.plan).identical),
              })}
            </p>
            <p>{data ? t('io.import.confirmExisting', { kept: formatNumber(totals(phase.plan).kept) }) : t('io.import.confirmEmpty')}</p>
            {phase.plan.header?.redacted || phase.plan.header?.fileType === 'sharing' ? <p className="font-medium text-amber-900">{t('import.redactedFile')}</p> : null}
            {data && !backupFile && <p className="font-medium text-amber-900">{t('io.import.confirmNoBackup')}</p>}
          </div>
        )}
      </ConfirmDialog>
    </div>
  )
}
