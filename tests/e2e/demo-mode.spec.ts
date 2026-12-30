import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'

/** «Demomodus» in the production build (docs/ui.md "Demo mode"). */
const fixture = join(import.meta.dirname, '..', 'fixtures', 'valid', 'backup-large.json')

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem('reqlib.language')) localStorage.setItem('reqlib.language', 'en')
  })
})

async function libraryTab(page: Page) {
  await page.goto('./#/settings')
  await page.getByRole('tab', { name: 'Library' }).click()
  return page.getByTestId('demo-mode-panel')
}

test('demo mode: start from Settings › Library, banner on every screen, demo data, leave again', async ({ page }) => {
  const panel = await libraryTab(page)
  await expect(page.getByTestId('demo-banner')).toHaveCount(0)
  await panel.getByRole('button', { name: 'Start demo mode' }).click()

  const banner = page.getByTestId('demo-banner')
  await expect(banner).toContainText('Demo mode')
  // Demo library loaded: quoted requirements and three projects
  await page.goto('./#/library')
  await expect(page.getByRole('link', { name: /DEMO-SD-0001/ }).first()).toBeVisible()
  await page.getByLabel('Search').first().fill('BTL-sertifisert')
  await expect(page.getByText('Software for SD-anlegg skal være BTL-sertifisert.').first()).toBeVisible()
  await page.goto('./#/projects')
  for (const code of ['DEMO-P-001', 'DEMO-P-002', 'DEMO-P-003']) await expect(page.getByText(code).first()).toBeVisible()
  await expect(banner).toBeVisible()
  await page.reload()
  await expect(page.getByTestId('demo-banner')).toBeVisible()
  await expect(page.getByText('DEMO-P-002').first()).toBeVisible()

  // Leave: demo data is deleted and the app has no library again
  await page.getByTestId('demo-banner').getByRole('button', { name: 'Leave demo mode' }).click()
  await page.getByRole('dialog', { name: 'Leave demo mode?' }).getByRole('button', { name: 'Leave demo mode' }).click()
  await expect(page.getByTestId('demo-banner')).toHaveCount(0)
  const again = await libraryTab(page)
  await expect(again.getByRole('button', { name: 'Start demo mode' })).toBeEnabled()
})

test('demo mode is unavailable while a library is connected', async ({ page }) => {
  await page.goto('./#/import-export')
  await page.getByTestId('io-import-input').setInputFiles(fixture)
  await page.getByTestId('io-import-preview').getByRole('button', { name: 'Import…' }).click()
  await page.getByRole('dialog', { name: 'Import this file?' }).getByRole('button', { name: 'Import', exact: true }).click()
  await expect(page.getByText(/^Imported /)).toBeVisible()
  const panel = await libraryTab(page)
  await expect(panel.getByRole('button', { name: 'Start demo mode' })).toBeDisabled()
  await expect(panel).toContainText('Not available while a library is connected')
})
