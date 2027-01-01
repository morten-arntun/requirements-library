/**
 * Linked library file (docs/linked-file.md). A complete backup JSON file on disk,
 * typically in a folder synced by Nextcloud or OneDrive, kept in step with the
 * IndexedDB working store. Uses the File System Access API (Chromium browsers only).
 * The file handle is kept in its own small IndexedDB database per environment.
 */
import { storageKey } from '../core/environment'

export interface FileHandleLike {
  name: string
  kind: 'file'
  getFile(): Promise<File>
  createWritable(): Promise<{ write(data: string): Promise<void>; close(): Promise<void> }>
  queryPermission?(d: { mode: 'readwrite' }): Promise<PermissionState>
  requestPermission?(d: { mode: 'readwrite' }): Promise<PermissionState>
}

type PickerWindow = Window & {
  showOpenFilePicker?: (o: unknown) => Promise<FileHandleLike[]>
  showSaveFilePicker?: (o: unknown) => Promise<FileHandleLike>
}

const TYPES = [{ description: 'JSON', accept: { 'application/json': ['.json'] } }]

export const linkedFileSupported = (): boolean => typeof window !== 'undefined' && 'showOpenFilePicker' in window && 'showSaveFilePicker' in window

export async function pickExistingFile(): Promise<FileHandleLike> {
  const [h] = await (window as PickerWindow).showOpenFilePicker!({ types: TYPES, multiple: false })
  return h
}

export async function pickNewFile(suggestedName: string): Promise<FileHandleLike> {
  return (window as PickerWindow).showSaveFilePicker!({ types: TYPES, suggestedName })
}

export async function hasPermission(h: FileHandleLike, ask: boolean): Promise<boolean> {
  if (!h.queryPermission) return true
  if ((await h.queryPermission({ mode: 'readwrite' })) === 'granted') return true
  return ask && h.requestPermission ? (await h.requestPermission({ mode: 'readwrite' })) === 'granted' : false
}

export async function writeText(h: FileHandleLike, text: string): Promise<number> {
  const w = await h.createWritable()
  await w.write(text)
  await w.close()
  return (await h.getFile()).lastModified
}

// Handle persistence
const DB = () => storageKey('linkedFile')
function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open(DB(), 1)
    r.onupgradeneeded = () => r.result.createObjectStore('kv')
    r.onsuccess = () => resolve(r.result)
    r.onerror = () => reject(r.error)
  })
}
async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest): Promise<T> {
  const db = await open()
  try {
    return await new Promise<T>((resolve, reject) => {
      const req = fn(db.transaction('kv', mode).objectStore('kv'))
      req.onsuccess = () => resolve(req.result as T)
      req.onerror = () => reject(req.error)
    })
  } finally {
    db.close()
  }
}
export const loadHandle = () => tx<FileHandleLike | undefined>('readonly', (s) => s.get('handle')).catch(() => undefined)
export const saveHandle = (h: FileHandleLike) => tx<unknown>('readwrite', (s) => s.put(h, 'handle'))
export const forgetHandle = () => tx<unknown>('readwrite', (s) => s.delete('handle'))
