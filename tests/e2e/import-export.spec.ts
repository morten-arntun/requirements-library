import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'

const fixture = join(import.meta.dirname, '..', 'fixtures', 'valid', 'backup-full.json')

test('newer formats cannot be imported and the next valid file works', async ({ page }) => {
  await page.goto('./#/import-export')
  const input = page.getByTestId('io-import-input')
  await input.setInputFiles({ name: 'future.json', mimeType: 'application/json', buffer: Buffer.from('{"schemaVersion":"1.7"}') })
  await expect(page.getByRole('alert')).toContainText('Newer file format')
  await expect(page.getByRole('alert')).toContainText('1.7')
  await expect(page.getByRole('button', { name: 'Import…' })).toHaveCount(0)
  await input.setInputFiles(fixture)
  await expect(page.getByTestId('schema-status')).toHaveAttribute('data-state', 'compatible')
})
const normalise = (s: string) => s.replace(/("createdAt": )"[^"]*"/, '$1"<normalised>"')

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem('reqlib.language')) localStorage.setItem('reqlib.language', 'en')
  })
})

test('import a complete backup, keep it after reload and export it byte-identically', async ({ page }) => {
  const dialogs: string[] = []
  page.on('dialog', (d) => {
    dialogs.push(d.type())
    void d.dismiss()
  })

  await page.goto('./#/import-export')
  await expect(page.getByText('There is no library in this browser yet', { exact: false })).toBeVisible()

  await page.getByTestId('io-import-input').setInputFiles(fixture)
  const preview = page.getByTestId('io-import-preview')
  await expect(preview.getByText('The file passed all checks', { exact: false })).toBeVisible()
  await expect(preview.getByRole('row', { name: /^Requirements\b/ })).toContainText('2')

  await preview.getByRole('button', { name: 'Import…' }).click()
  const dialog = page.getByRole('dialog', { name: 'Import this file?' })
  await expect(dialog).toBeVisible()
  await dialog.getByRole('button', { name: 'Import', exact: true }).click()
  await expect(page.getByText('Imported backup-full.json.')).toBeVisible()

  // Stored in IndexedDB: still there after a reload
  await page.reload()
  const current = page.getByTestId('io-current-library')
  await expect(current).toContainText('Example OT requirements library (NFK), 2 requirements, 1 packages')
  const status = page.getByTestId('io-storage-status')
  await expect(status).toContainText(/Last saved\s*\d{4}-\d{2}-\d{2}/)
  await expect(status).toContainText(/Changes since export\s*Yes/)

  // Export the complete backup and compare with the original file
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Export complete backup', exact: true }).click(),
  ])
  expect(download.suggestedFilename()).toMatch(/-sikkerhetskopi-\d{4}-\d{2}-\d{2}-\d{4}\.json$/)
  const exported = readFileSync(await download.path(), 'utf8')
  expect(normalise(exported)).toBe(normalise(readFileSync(fixture, 'utf8')))
  await expect(status).toContainText(/Changes since export\s*No/)

  // Status survives a reload as well
  await page.reload()
  await expect(page.getByTestId('io-storage-status')).toContainText(/Changes since export\s*No/)
  expect(dialogs, 'native browser dialogs').toEqual([])
})

test('an invalid file shows errors and leaves the library unchanged', async ({ page }) => {
  await page.goto('./#/import-export')
  await page.getByTestId('io-import-input').setInputFiles(join(import.meta.dirname, '..', 'fixtures', 'invalid', 'bad-code.json'))
  const preview = page.getByTestId('io-import-preview')
  await expect(preview.getByRole('alert')).toContainText('The import was cancelled. Nothing was changed')
  await expect(preview.getByText('/requirements/0/code')).toBeVisible()
  await expect(preview.getByRole('button', { name: 'Import…' })).toHaveCount(0)
  await page.reload()
  await expect(page.getByText('There is no library in this browser yet', { exact: false })).toBeVisible()
})

test('only JSON files are imported: a ZIP and a former per-subject file are refused, and there is no per-subject export', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('reqlib.language', 'en'))
  await page.goto('./#/import-export')
  await expect(page.getByTestId('io-export-set')).toHaveCount(0)
  await page.getByTestId('io-import-input').setInputFiles({ name: 'set.zip', mimeType: 'application/zip', buffer: Buffer.from('PK\u0003\u0004') })
  await expect(page.getByTestId('io-import-preview')).toContainText('ZIP files cannot be imported')
  const subject = JSON.parse(readFileSync(fixture, 'utf8'))
  subject.header.fileType = 'subject'
  await page.getByTestId('io-import-input').setInputFiles({ name: 'subject.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(subject)) })
  await expect(page.getByTestId('io-import-preview')).toContainText('is not supported')
})

test('production offers demo mode (not a demo import) and warns when demo data is imported', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('reqlib.language', 'en'))
  await page.goto('./#/library')
  await expect(page.getByRole('heading', { name: 'Create your library' })).toBeVisible()
  await expect(page.getByTestId('demo-panel')).toContainText('stored separately')
  await page.goto('./#/import-export')
  await page.getByTestId('io-import-input').setInputFiles(join(import.meta.dirname, '..', 'fixtures', 'valid', 'backup-projects.json'))
  await expect(page.getByTestId('demo-import-warning')).toBeVisible()
})
