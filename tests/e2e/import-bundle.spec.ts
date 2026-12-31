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
  await page.getByLabel(/Requirements and packages/).check()
  await expect(page.getByLabel(/Active requirements as drafts/)).toBeChecked()
  await page.getByTestId('io-import-input').setInputFiles(fixturePath)
  await importNow(page, /Imported backup-full\.json/)
  await expect(page.getByText('The imported requirements are drafts.', { exact: false })).toBeVisible()
  // Same file again: new drafts, no conflicts
  await page.getByTestId('io-import-input').setInputFiles(fixturePath)
  await expect(page.getByTestId('io-import-preview').getByRole('button', { name: 'Import…' })).toBeEnabled()
})
