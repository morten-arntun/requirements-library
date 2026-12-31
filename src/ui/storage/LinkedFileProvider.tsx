import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { config } from '../../config.generated'
import { ENVIRONMENT } from '../../core/environment'
import type { LibraryData } from '../../core/models'
import { nowUtc } from '../../core/time'
import type { ValidationIssue } from '../../core/validation/schemaValidator'
import { exportBackup } from '../../import-export/exportJson'
import { forgetHandle, hasPermission, linkedFileSupported, loadHandle, pickExistingFile, pickNewFile, saveHandle, writeText, type FileHandleLike } from '../../storage/linkedFile'
import { totals } from '../import-export/issues'
import { useLibrary } from './LibraryContext'
import { useRepository } from './RepositoryContext'
import { LinkedFileContext as Ctx, type LinkedFileStatus, type LinkedFileValue } from './LinkedFileContext'

/** Content key without the export timestamp: equal keys mean equal library content. */
const contentKey = (d: LibraryData | undefined) => (d ? exportBackup(d, { createdAt: '2000-01-01T00:00:00Z' }) : '')
const SAVE_DELAY_MS = 1000
const POLL_MS = 30_000

export function LinkedFileProvider({ children }: { children: ReactNode }) {
  const { data, loading, replaceAll } = useLibrary()
  const { repository } = useRepository()
  // Demo mode never touches files on disk.
  const supported = linkedFileSupported() && ENVIRONMENT.kind !== 'demo'
  const [status, setStatus] = useState<LinkedFileStatus>(supported ? 'off' : 'unsupported')
  const [fileName, setFileName] = useState<string>()
  const [savedAt, setSavedAt] = useState<string>()
  const [issues, setIssues] = useState<ValidationIssue[]>([])
  const [message, setMessage] = useState<string>()
  const [busy, setBusy] = useState(false)

  const handle = useRef<FileHandleLike | undefined>(undefined)
  const known = useRef<number>(-1) // file lastModified after our last read or write
  const written = useRef<string | undefined>(undefined) // content key of the library at the last sync
  const dataRef = useRef(data)
  const statusRef = useRef(status)
  useEffect(() => {
    dataRef.current = data
    statusRef.current = status
  }, [data, status])
  const queue = useRef<Promise<unknown>>(Promise.resolve())
  const run = useCallback(<R,>(task: () => Promise<R>) => {
    const p = queue.current.then(task, task)
    queue.current = p.catch(() => undefined)
    setBusy(true)
    void p.finally(() => setBusy(false)).catch(() => undefined)
    return p
  }, [])

  const fail = (e: unknown) => {
    setStatus('error')
    setMessage(e instanceof Error ? e.message : String(e))
  }

  const write = useCallback(async () => {
    const h = handle.current
    const d = dataRef.current
    if (!h || !d) return
    const createdAt = nowUtc()
    known.current = await writeText(h, exportBackup(d, { createdAt }))
    written.current = contentKey(d)
    setSavedAt(createdAt)
    await repository.markExported(createdAt)
    setIssues([])
    setMessage(undefined)
    setStatus('synced')
  }, [repository])

  /** Read the file. `auto`: background check, which never overrides unsaved local changes. */
  const readFile = useCallback(
    async (auto: boolean) => {
      const h = handle.current
      if (!h) return
      const file = await h.getFile()
      setFileName(h.name)
      if (auto && file.lastModified === known.current) return
      const text = await file.text()
      const local = dataRef.current
      if (!text.trim()) {
        // A new, empty file: fill it with the library.
        if (local) await write()
        return
      }
      const [{ planImport }, { ajvValidator }] = await Promise.all([import('../../import-export/importJson'), import('../../core/validation/ajvValidator')])
      const plan = planImport(new TextEncoder().encode(text), { validator: ajvValidator, existing: local, config })
      if (!plan.ok || !plan.result) {
        setIssues(plan.issues)
        setStatus('conflict')
        return
      }
      const sum = totals(plan)
      const localChanged = local !== undefined && contentKey(local) !== written.current
      if (sum.new + sum.changed > 0) {
        if (auto && localChanged && written.current !== undefined) {
          setStatus('outside')
          return
        }
        await replaceAll(plan.result)
        dataRef.current = plan.result
      }
      known.current = file.lastModified
      // Write back when the library holds something the file lacks.
      if (sum.kept > 0 || contentKey(dataRef.current) !== contentKey(plan.result) || localChanged) await write()
      else {
        written.current = contentKey(dataRef.current)
        setIssues([])
        setStatus('synced')
      }
    },
    [replaceAll, write],
  )

  // Start: reconnect a remembered file.
  useEffect(() => {
    if (!supported || loading) return
    let cancelled = false
    void run(async () => {
      const h = await loadHandle()
      if (!h || cancelled) return
      handle.current = h
      setFileName(h.name)
      if (await hasPermission(h, false)) await readFile(false)
      else setStatus('permission')
    }).catch(fail)
    return () => {
      cancelled = true
    }
    // Only once, after the library has loaded.
  }, [supported, loading, run, readFile])

  // Save local changes shortly after they happen. A changed file on disk is read first.
  useEffect(() => {
    if (status !== 'synced' || !data || contentKey(data) === written.current) return
    const timer = setTimeout(() => {
      void run(async () => {
        if (statusRef.current !== 'synced' || !handle.current) return
        const file = await handle.current.getFile()
        if (file.lastModified !== known.current) await readFile(true)
        if (statusRef.current === 'synced' && contentKey(dataRef.current) !== written.current) await write()
      }).catch(fail)
    }, SAVE_DELAY_MS)
    return () => clearTimeout(timer)
  }, [data, status, run, readFile, write])

  // Notice changes made elsewhere: on focus and every half minute while visible.
  useEffect(() => {
    if (status !== 'synced' && status !== 'outside') return
    const check = () => {
      if (document.visibilityState === 'visible') void run(() => readFile(true)).catch(fail)
    }
    const timer = setInterval(check, POLL_MS)
    window.addEventListener('focus', check)
    document.addEventListener('visibilitychange', check)
    return () => {
      clearInterval(timer)
      window.removeEventListener('focus', check)
      document.removeEventListener('visibilitychange', check)
    }
  }, [status, run, readFile])

  const link = useCallback(async (h: FileHandleLike) => {
    if (!(await hasPermission(h, true))) throw new Error('permission')
    await saveHandle(h).catch(() => undefined) // not cloneable (tests): linked until reload
    handle.current = h
    known.current = -1
    written.current = undefined
    setFileName(h.name)
  }, [])

  const value = useMemo<LinkedFileValue>(
    () => ({
      status,
      fileName,
      savedAt,
      issues,
      message,
      busy,
      connectExisting: () =>
        run(async () => {
          const h = await pickExistingFile().catch(() => undefined)
          if (!h) return
          await link(h)
          await readFile(false)
        }).catch(fail),
      connectNew: () =>
        run(async () => {
          const h = await pickNewFile('bibliotek.json').catch(() => undefined)
          if (!h) return
          await link(h)
          await write()
        }).catch(fail),
      grant: () =>
        run(async () => {
          if (handle.current && (await hasPermission(handle.current, true))) await readFile(false)
        }).catch(fail),
      mergeFromFile: () => run(() => readFile(false)).catch(fail),
      overwriteFile: () => run(write).catch(fail),
      disconnect: () =>
        run(async () => {
          await forgetHandle()
          handle.current = undefined
          written.current = undefined
          setFileName(undefined)
          setSavedAt(undefined)
          setIssues([])
          setMessage(undefined)
          setStatus('off')
        }).catch(fail),
    }),
    [status, fileName, savedAt, issues, message, busy, run, link, readFile, write],
  )
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}
