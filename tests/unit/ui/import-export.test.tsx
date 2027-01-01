import { GENERATOR } from '../../../src/core/models'
// @vitest-environment jsdom
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../../../src/App'
import type { LibraryData } from '../../../src/core/models'
import { canonicalLibrary } from '../../../src/import-export/canonical'
import { exportBackup, exportFileName } from '../../../src/import-export/exportJson'
import { MemoryRepository } from '../../../src/storage/memoryRepository'
import { libraryFrom, readDoc, readRaw } from '../helpers/fixtures'

interface Download {
  name: string
  text: string
}

let downloads: Download[]
let pending: Promise<void>[]

beforeEach(() => {
  localStorage.clear()
  window.location.hash = '#/import-export'
  downloads = []
  pending = []
  const blobs = new Map<string, Blob>()
  let n = 0
  vi.stubGlobal('URL', Object.assign(URL, {
    createObjectURL: (b: Blob) => {
      const url = `blob:test/${++n}`
      blobs.set(url, b)
      return url
    },
    revokeObjectURL: () => {},
  }))
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    const blob = blobs.get(this.href)
    if (!blob) throw new Error('no blob for ' + this.href)
    const name = this.download
    pending.push(blob.text().then((text) => void downloads.push({ name, text })))
  })
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

async function downloaded(): Promise<Download[]> {
  await Promise.all(pending)
  return downloads
}

async function setup(initialData?: LibraryData) {
  const repo = new MemoryRepository({ initialData })
  const user = userEvent.setup()
  render(<App repository={repo} initialLanguage="en" />)
  await screen.findByText(/^(Library in this browser|There is no library in this browser yet)/)
  return { repo, user }
}

const fileFrom = (name: string, text: string) => new File([text], name, { type: 'application/json' })

async function upload(user: ReturnType<typeof userEvent.setup>, file: File) {
  await user.upload(screen.getByTestId('io-import-input'), file)
  return await screen.findByTestId('io-import-preview')
}

describe('format notice', () => {
  it.each([
    ['1.7', 'Newer file format'], ['0.8', 'Unsupported older file format'],
    ['unknown', 'Missing or invalid schema version'], [undefined, 'Missing or invalid schema version'],
  ])('blocks %s without writing', async (schemaVersion, message) => {
    const { repo, user } = await setup(libraryFrom())
    const before = await repo.load()
    const preview = within(await upload(user, fileFrom('data.json', JSON.stringify({ schemaVersion }))))
    expect(preview.getByText(message!)).toBeTruthy()
    expect(preview.queryByRole('button', { name: 'Import…' })).toBeNull()
    expect(await repo.load()).toEqual(before)
  })
  it.each([['valid', 'compatible'], ['legacy-1.0', 'upgrade_available']])('labels %s', async (dir, state) => {
    const { user } = await setup()
    const preview = within(await upload(user, fileFrom('file.json', readRaw(dir + '/backup-minimal.json'))))
    expect(preview.getByTestId('schema-status').dataset.state).toBe(state)
  })
})

describe('upgrade notice', () => {
  it('shows the path, newest notes expanded and older collapsed, with expand/collapse all', async () => {
    const { user } = await setup()
    const preview = within(await upload(user, fileFrom('file.json', readRaw('legacy-1.0/backup-minimal.json'))))
    expect(preview.getByTestId('upgrade-path').textContent).toBe('Upgrade path: 1.0 → 1.1 → 1.2 → 1.3 → 1.4 → 1.5 → 1.6 (6 transitions)')
    const notes = preview.getByTestId('format-notes')
    const details = [...notes.querySelectorAll('details')] as HTMLDetailsElement[]
    expect(details.map(d => d.dataset.version)).toEqual(['1.6', '1.5', '1.4', '1.3', '1.2', '1.1'])
    expect(details.map(d => d.open)).toEqual([true, false, false, false, false, false])
    await user.click(within(notes).getByRole('button', { name: 'Expand all' }))
    expect(details.every(d => d.open)).toBe(true)
    await user.click(within(notes).getByRole('button', { name: 'Collapse all' }))
    expect(details.some(d => d.open)).toBe(false)
    expect(preview.getByRole('button', { name: 'Import and upgrade…' })).toBeTruthy()
  })
  it('shows the resulting format and offers a complete backup after the upgrade', async () => {
    const { user } = await setup()
    await upload(user, fileFrom('file.json', readRaw('legacy-1.0/backup-minimal.json')))
    await user.click(screen.getByRole('button', { name: 'Import and upgrade…' }))
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: /import/i }))
    const done = await screen.findByTestId('upgrade-done')
    expect(done.textContent).toContain('The library now uses file format 1.6.')
    await user.click(within(done).getByRole('button', { name: 'Export complete backup' }))
    await Promise.all(pending)
    expect(downloads).toHaveLength(1)
    expect(JSON.parse(downloads[0].text).schemaVersion).toBe('1.6')
  })
  it('shows no upgrade notice for the current format', async () => {
    const { user } = await setup()
    const preview = within(await upload(user, fileFrom('file.json', readRaw('valid/backup-minimal.json'))))
    expect(preview.queryByTestId('upgrade-path')).toBeNull()
    expect(preview.queryByTestId('format-notes')).toBeNull()
  })
})

describe('format settings', () => {
  it('shows app version, current and supported formats and the full history', async () => {
    window.location.hash = '#/settings'
    render(<App repository={new MemoryRepository({})} initialLanguage="en" />)
    await userEvent.setup().click(await screen.findByRole('tab', { name: 'File formats' }))
    const box = await screen.findByTestId('format-settings')
    expect(box.textContent).toContain('1.4')
    expect(box.textContent).toContain('1.0, 1.1, 1.2, 1.3, 1.4, 1.5, 1.6')
    const history = screen.getByTestId('format-history')
    expect([...history.querySelectorAll('details')].map(d => (d as HTMLElement).dataset.version)).toEqual(['1.6', '1.5', '1.4', '1.3', '1.2', '1.1'])
  })
})

describe('export complete backup', () => {
  it('downloads exactly the exportBackup output and updates the storage status', async () => {
    const data = libraryFrom()
    const { repo, user } = await setup(data)
    await screen.findByTestId('io-current-library')
    const status = screen.getByTestId('io-storage-status')
    expect(within(status).getAllByText('Never').length).toBeGreaterThan(0)

    await user.click(screen.getByRole('button', { name: 'Export complete backup' }))

    const [file] = await downloaded()
    const createdAt = JSON.parse(file.text).header.createdAt as string
    expect(file.text).toBe(exportBackup(data, { createdAt }))
    expect(file.name).toBe(exportFileName(data, 'backup', createdAt))
    const s = await repo.getStatus()
    expect(s.lastExportedAt).toBe(createdAt)
    expect(s.changedSinceExport).toBe(false)
    await waitFor(() => expect(within(screen.getByTestId('io-storage-status')).getByText(new RegExp(createdAt.slice(0, 10)))).toBeTruthy())
    expect(screen.getByText(`Backup saved as ${file.name}.`)).toBeTruthy()
  })

  it('is disabled without a library', async () => {
    await setup()
    await screen.findByText(/There is no library in this browser yet/)
    expect((screen.getByRole('button', { name: 'Export complete backup' }) as HTMLButtonElement).disabled).toBe(true)
  })
})

describe('export for sharing', () => {
  it('removes author names and source references and does not count as a backup', async () => {
    const data = libraryFrom()
    const { repo, user } = await setup(data)
    await screen.findByTestId('io-current-library')
    expect(screen.getByText(/A sharing file is not a backup/)).toBeTruthy()

    await user.click(screen.getByLabelText('Anonymise authors (keep only title/role)'))
    await user.click(screen.getByLabelText('Omit source references'))
    expect(screen.getByText('This file is redacted and is not a complete backup')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Export for sharing' }))

    const [file] = await downloaded()
    expect(file.name).toMatch(/-deling-\d{4}-\d{2}-\d{2}-\d{4}\.json$/)
    const doc = JSON.parse(file.text)
    expect(doc.header).toMatchObject({ fileType: 'sharing', redacted: true, redactedFields: ['author.name', 'drafts', 'sourceReference'] })
    expect(file.text).not.toContain('Kari Nordmann')
    for (const v of doc.requirementVersions) expect(v).not.toHaveProperty('sourceReference')
    expect(file.text).not.toContain('"name": "Kari')
    for (const v of doc.requirementVersions) expect(v.author).toEqual({ title: 'BMS engineer' })
    expect((await repo.getStatus()).lastExportedAt).toBeUndefined()
  })
})

describe('import JSON', () => {
  it('imports backup-full.json into an empty library after explicit confirmation', async () => {
    const { repo, user } = await setup()
    await screen.findByText(/There is no library in this browser yet/)
    const preview = await upload(user, fileFrom('backup-full.json', readRaw('valid/backup-full.json')))

    expect(within(preview).getByText('The file passed all checks. Review the summary and warnings, then import.')).toBeTruthy()
    expect(within(preview).getByText('Complete backup')).toBeTruthy()
    expect(within(preview).getByText('Example OT requirements library')).toBeTruthy()
    expect(within(preview).getByText(`requirements-library ${GENERATOR.version}`)).toBeTruthy()
    const row = within(preview).getByRole('row', { name: /^Requirement versions/ })
    expect(within(row).getAllByRole('cell').map((c) => c.textContent)).toEqual(['3', '0', '0', '0', '0'])
    // No "export first" offer when there is nothing to back up
    expect(within(preview).queryByRole('button', { name: 'Export complete backup first' })).toBeNull()
    expect(await repo.load()).toBeUndefined()

    await user.click(within(preview).getByRole('button', { name: 'Import…' }))
    const dialog = screen.getByRole('dialog', { name: 'Import this file?' })
    expect(within(dialog).getByText('The library will be created in this browser.')).toBeTruthy()
    expect(await repo.load()).toBeUndefined() // still nothing before confirming
    await user.click(within(dialog).getByRole('button', { name: 'Import' }))

    await screen.findByText('Imported backup-full.json.')
    expect(await repo.load()).toEqual(canonicalLibrary(libraryFrom()))
    expect(screen.getByTestId('io-current-library').textContent).toContain('Example OT requirements library (NFK), 2 requirements, 1 packages')

    // Round trip: export after import is byte-identical to the fixture apart from createdAt
    await user.click(screen.getByRole('button', { name: 'Export complete backup' }))
    const [file] = await downloaded()
    const norm = (s: string) => s.replace(/"createdAt": "[^"]*"/, '"createdAt": "X"')
    expect(norm(file.text)).toBe(norm(readRaw('valid/backup-full.json')))
  })

  it('cancel in the dialog leaves the library unchanged', async () => {
    const { repo, user } = await setup()
    await screen.findByText(/There is no library in this browser yet/)
    const preview = await upload(user, fileFrom('backup-full.json', readRaw('valid/backup-full.json')))
    await user.click(within(preview).getByRole('button', { name: 'Import…' }))
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(await repo.load()).toBeUndefined()
  })

  it('shows translated errors with JSON Pointer for an invalid file and changes nothing', async () => {
    const data = libraryFrom('valid/backup-minimal.json')
    const { repo, user } = await setup(data)
    await screen.findByTestId('io-current-library')
    const before = await repo.load()
    const preview = await upload(user, fileFrom('bad-code.json', readRaw('invalid/bad-code.json')))

    expect(within(preview).getByRole('alert').textContent).toContain('The import was cancelled. Nothing was changed')
    const errors = within(preview).getByRole('region', { name: 'Errors' })
    expect(within(errors).getByText('Value does not have the expected format')).toBeTruthy()
    expect(within(errors).getByText('/requirements/0/code')).toBeTruthy()
    expect(within(preview).queryByRole('button', { name: 'Import…' })).toBeNull()
    expect(await repo.load()).toEqual(before)

    await user.click(within(preview).getByRole('button', { name: 'Close preview' }))
    expect(screen.queryByTestId('io-import-preview')).toBeNull()
  })

  it('shows invalid JSON as an error', async () => {
    const { repo, user } = await setup()
    const preview = await upload(user, fileFrom('broken.json', '{"schemaVersion": '))
    expect(within(preview).getByText(/The file is not valid JSON/)).toBeTruthy()
    expect(within(preview).getByText('/')).toBeTruthy()
    expect(await repo.load()).toBeUndefined()
  })

  it('cancels a conflicting import and lists the conflict', async () => {
    const data = libraryFrom()
    const { repo, user } = await setup(data)
    await screen.findByTestId('io-current-library')
    const before = await repo.load()
    const doc = readDoc('valid/backup-full.json')
    const i = doc.requirementVersions.findIndex((v) => v.status === 'published')
    doc.requirementVersions[i].text = 'Changed published text'
    const preview = await upload(user, fileFrom('conflict.json', JSON.stringify(doc, null, 2)))

    const alert = within(preview).getByRole('alert')
    expect(alert.textContent).toContain('The import was cancelled. Nothing was changed')
    expect(alert.textContent).toContain('The file conflicts with the library. The import is cancelled')
    const conflicts = within(preview).getByRole('region', { name: 'Conflicts' })
    expect(within(conflicts).getByText('Conflict: a published requirement version differs from the library')).toBeTruthy()
    expect(within(conflicts).getByText(`/requirementVersions/${i}`)).toBeTruthy()
    const row = within(preview).getByRole('row', { name: /^Requirement versions/ })
    expect(within(row).getAllByRole('cell')[3].textContent).toBe('1')
    expect(within(preview).queryByRole('button', { name: 'Import…' })).toBeNull()
    expect(await repo.load()).toEqual(before)
  })

  it('warns about a redacted sharing file', async () => {
    const { user } = await setup()
    const preview = await upload(user, fileFrom('sharing-redacted.json', readRaw('valid/sharing-redacted.json')))
    const warnings = within(preview).getByRole('region', { name: 'Warnings' })
    expect(within(warnings).getByText('The file is a sharing file, not a complete backup. Do not use it as a restore')).toBeTruthy()
    expect(within(warnings).getByText('/header')).toBeTruthy()
    expect(within(preview).getByText('Sharing file')).toBeTruthy()
    expect(within(preview).getByText('Author names')).toBeTruthy()
    // «Restore my library» refuses a sharing file and offers «Take requirements from others».
    expect(within(preview).getByTestId('restore-block').textContent).toContain('This is a sharing file, not a backup')
    expect((within(preview).getByRole('button', { name: 'Import…' }) as HTMLButtonElement).disabled).toBe(true)
    await user.click(within(preview).getByRole('button', { name: 'Use «Take requirements from others»' }))
    const choices = await screen.findByTestId('bundle-choices')
    // No library in this browser: a name and prefix of your own are required first.
    expect(within(choices).getByTestId('bundle-new-library')).toBeTruthy()
    expect((screen.getByRole('button', { name: 'Import…' }) as HTMLButtonElement).disabled).toBe(true)
    await user.type(within(choices).getByTestId('bundle-new-name'), 'Mitt bibliotek')
    await user.type(within(choices).getByTestId('bundle-new-prefix'), 'mb')
    await user.tab()
    await waitFor(() => expect((screen.getByRole('button', { name: 'Import…' }) as HTMLButtonElement).disabled).toBe(false))
  })

  it('offers a backup export before importing over an existing library', async () => {
    const data = libraryFrom()
    const { repo, user } = await setup(data)
    await screen.findByTestId('io-current-library')
    const doc = readDoc('valid/backup-full.json')
    doc.library.name = 'Renamed library'
    const preview = await upload(user, fileFrom('renamed.json', JSON.stringify(doc)))

    await user.click(within(preview).getByRole('button', { name: 'Import…' }))
    expect(within(screen.getByRole('dialog')).getByText('You have not exported a backup of the current library.')).toBeTruthy()
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' }))

    await user.click(within(preview).getByRole('button', { name: 'Export complete backup first' }))
    const [file] = await downloaded()
    expect(file.text).toBe(exportBackup(data, { createdAt: JSON.parse(file.text).header.createdAt }))
    expect((await repo.getStatus()).lastExportedAt).toBeDefined()

    await user.click(within(preview).getByRole('button', { name: 'Import…' }))
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).queryByText('You have not exported a backup of the current library.')).toBeNull()
    await user.click(within(dialog).getByRole('button', { name: 'Import' }))
    await screen.findByText('Imported renamed.json.')
    expect((await repo.load())!.library.name).toBe('Renamed library')
  })

  it('never uses window.confirm or window.alert', async () => {
    const confirm = vi.spyOn(window, 'confirm')
    const alert = vi.spyOn(window, 'alert')
    const { user } = await setup()
    const preview = await upload(user, fileFrom('backup-full.json', readRaw('valid/backup-full.json')))
    await user.click(within(preview).getByRole('button', { name: 'Import…' }))
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Import' }))
    await screen.findByText('Imported backup-full.json.')
    expect(confirm).not.toHaveBeenCalled()
    expect(alert).not.toHaveBeenCalled()
  })
})

describe('persistent storage', () => {
  it('asks the browser and shows the result, stating it is not a backup', async () => {
    const persist = vi.fn().mockResolvedValue(true)
    vi.stubGlobal('navigator', Object.assign(Object.create(navigator), { storage: { persist, persisted: vi.fn().mockResolvedValue(false) } }))
    const { user } = await setup()
    await screen.findByText('The browser may delete data when space runs low')
    expect(screen.getByText(/it is not a backup/)).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Ask the browser to keep data' }))
    expect(persist).toHaveBeenCalledOnce()
    await screen.findByText('The browser will keep the data. Keep exporting backups anyway.')
    expect(screen.getByText('The browser keeps data')).toBeTruthy()
  })

  it('reports when the API is unsupported', async () => {
    vi.stubGlobal('navigator', Object.assign(Object.create(navigator), { storage: undefined }))
    const { user } = await setup()
    await user.click(screen.getByRole('button', { name: 'Ask the browser to keep data' }))
    await screen.findByText('This browser does not support the request. Export backups regularly.')
  })
})

describe('Norwegian', () => {
  it('shows the view and messages in Norwegian', async () => {
    const repo = new MemoryRepository()
    const user = userEvent.setup()
    render(<App repository={repo} initialLanguage="nb-NO" />)
    await act(async () => {})
    expect(screen.getByRole('button', { name: 'Eksporter komplett sikkerhetskopi' })).toBeTruthy()
    await user.upload(screen.getByTestId('io-import-input'), fileFrom('bad-code.json', readRaw('invalid/bad-code.json')))
    const preview = await screen.findByTestId('io-import-preview')
    expect(within(preview).getByRole('alert').textContent).toContain('Importen ble avbrutt. Ingenting ble endret')
  })
})
