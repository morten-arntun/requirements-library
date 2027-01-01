import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'

const fixturePath = join(import.meta.dirname, '..', 'fixtures', 'valid', 'backup-full.json')

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('reqlib.language', 'en')
  })
})

async function importNow(page: import('@playwright/test').Page, name: RegExp) {
  await page.getByTestId('io-import-preview').getByRole('button', { name: 'Import…' }).click()
  await page.getByRole('dialog', { name: 'Import this file?' }).getByRole('button', { name: 'Import', exact: true }).click()
  await expect(page.getByText(name)).toBeVisible()
}

test('import a complete backup from a URL (github.com blob link becomes the raw file)', async ({ page }) => {
  await page.route('https://raw.githubusercontent.com/**', (r) =>
    r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: readFileSync(fixturePath, 'utf8') }),
  )
  await page.goto('./#/import-export')
  await expect(page.getByTestId('io-import-url-warning')).toContainText('Only use sources you trust')
  await page.getByTestId('io-import-url').fill('https://github.com/example/data/blob/main/backup-full.json')
  await page.getByRole('button', { name: 'Fetch' }).click()
  await importNow(page, /Imported backup-full\.json/)
})

test('requirements and packages as drafts for review', async ({ page }) => {
  await page.goto('./#/import-export')
  await page.getByLabel(/Take requirements from others/).check()
  await expect(page.getByLabel(/Latest version only, as drafts/)).toBeChecked()
  await page.getByTestId('io-import-input').setInputFiles(fixturePath)
  // No library yet: create your own before importing.
  const choices = page.getByTestId('bundle-choices')
  await expect(page.getByTestId('io-import-preview').getByRole('button', { name: 'Import…' })).toBeDisabled()
  await choices.getByTestId('bundle-new-name').fill('My library')
  await choices.getByTestId('bundle-new-prefix').fill('ML')
  await choices.getByTestId('bundle-new-prefix').blur()
  await expect(choices.getByTestId('bundle-select')).toBeVisible()
  await expect(choices.getByTestId('bundle-map')).toBeVisible()
  await importNow(page, /Imported backup-full\.json/)
  await expect(page.getByText('The imported requirements are drafts.', { exact: false })).toBeVisible()
  // Same file again: new drafts, no conflicts
  await page.getByTestId('io-import-input').setInputFiles(fixturePath)
  await expect(page.getByTestId('io-import-preview').getByRole('button', { name: 'Import…' })).toBeEnabled()
  // Second time: the subject areas exist, the preview says so, and duplicate warnings are grouped and named by title
  await expect(page.getByTestId('bundle-map-status').first()).toContainText('Uses: existing')
  const preview = page.getByTestId('bundle-preview')
  await preview.locator('summary').first().click()
  await expect(preview.getByTestId('bundle-preview-area').first()).toContainText('existing subject area')
  const group = page.getByTestId('issue-group').filter({ hasText: 'Possible duplicates: same title' })
  await expect(group).toBeVisible()
  await group.locator('summary').click()
  await expect(group).toContainText('«')
  await expect(group).not.toContainText(/[0-9a-f]{8}-[0-9a-f]{4}-/)
})

test('restore refuses a backup of another library and offers taking requirements instead', async ({ page }) => {
  await page.goto('./#/import-export')
  await page.getByTestId('io-import-input').setInputFiles(fixturePath)
  await importNow(page, /Imported backup-full\.json/)
  const other = JSON.parse(readFileSync(fixturePath, 'utf8'))
  other.header.libraryId = other.library.id = '11111111-1111-4111-8111-111111111111'
  await page.getByTestId('io-import-input').setInputFiles({ name: 'other.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(other)) })
  await expect(page.getByTestId('restore-block')).toContainText('backup of another library')
  await page.getByRole('button', { name: 'Use «Take requirements from others»' }).click()
  await expect(page.getByTestId('bundle-select')).toBeVisible()
})
