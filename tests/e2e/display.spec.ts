import { join } from 'node:path'
import { expect, test } from '@playwright/test'

const fixture = join(import.meta.dirname, '..', 'fixtures', 'valid', 'backup-document.json')

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem('reqlib.language')) localStorage.setItem('reqlib.language', 'en')
  })
  await page.goto('./#/import-export')
  await page.getByTestId('io-import-input').setInputFiles(fixture)
  await page.getByTestId('io-import-preview').getByRole('button', { name: /^Import( and upgrade)?…$/ }).click()
  await page.getByRole('dialog', { name: 'Import this file?' }).getByRole('button', { name: /^Import( and upgrade)?$/ }).click()
  await expect(page.getByText(/^Imported /)).toBeVisible()
})

test('«Show» hides text and tables in a package, leaves a marker to show them again, and is remembered', async ({ page }) => {
  await page.goto('./#/packages')
  await page.getByRole('link', { name: /BMS installation|BMS-INSTALL/ }).first().click()
  const toggles = page.getByTestId('display-toggles').first()
  const tree = page.getByRole('group', { name: 'Package contents' })
  await expect(tree.locator('table').first()).toBeVisible()
  const tables = await tree.locator('table').count()

  await toggles.getByLabel('Tables').uncheck()
  await expect(tree.locator('table')).toHaveCount(0)
  const marker = tree.getByRole('button', { name: /tables? hidden/ }).first()
  await expect(marker).toBeVisible()
  await marker.click()
  await expect(tree.locator('table')).toHaveCount(tables)
  await expect(toggles.getByLabel('Tables')).toBeChecked()

  await toggles.getByRole('button', { name: 'Hide all' }).click()
  await expect(toggles.getByLabel('Requirement text')).not.toBeChecked()
  await expect(tree.locator('table')).toHaveCount(0)
  await page.reload()
  await expect(page.getByTestId('display-toggles').first().getByLabel('Figures')).not.toBeChecked()
  await page.getByTestId('display-toggles').first().getByRole('button', { name: 'Show all' }).click()
  await expect(tree.locator('table')).toHaveCount(tables)
})

test('the library list has «Show» too and shows text and tables under each requirement', async ({ page }) => {
  await page.goto('./#/')
  const list = page.getByRole('list', { name: 'Requirements' })
  await expect(list.locator('table').first()).toBeVisible()
  const toggles = page.getByTestId('display-toggles').first()
  await toggles.getByRole('button', { name: 'Hide all' }).click()
  await expect(list.locator('table')).toHaveCount(0)
  await toggles.getByRole('button', { name: 'Show all' }).click()
  await expect(list.locator('table').first()).toBeVisible()
})
