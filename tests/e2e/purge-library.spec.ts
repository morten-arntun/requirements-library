import { join } from 'node:path'
import { expect, test } from '@playwright/test'

const fixture = join(import.meta.dirname, '..', 'fixtures', 'valid', 'backup-full.json')

test('delete the library after typing its prefix', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('reqlib.language', 'en'))
  await page.goto('./#/import-export')
  await page.getByTestId('io-import-input').setInputFiles(fixture)
  await page.getByTestId('io-import-preview').getByRole('button', { name: 'Import…' }).click()
  await page.getByRole('dialog', { name: 'Import this file?' }).getByRole('button', { name: 'Import', exact: true }).click()
  await expect(page.getByText('Imported backup-full.json.')).toBeVisible()

  await page.goto('./#/settings')
  await page.getByRole('tab', { name: 'Library' }).click()
  await page.getByRole('button', { name: 'Delete library…' }).click()
  const dialog = page.getByRole('dialog')
  const confirm = dialog.getByRole('button', { name: 'Delete library', exact: true })
  await expect(confirm).toBeDisabled()
  await dialog.getByTestId('purge-prefix').fill('nfk')
  await expect(confirm).toBeDisabled()
  await dialog.getByTestId('purge-prefix').fill('NFK')
  await confirm.click()
  await page.waitForURL(/#\/library$/)
  await page.waitForLoadState()
  await expect(page.getByRole('link').filter({ hasText: /NFK-/ })).toHaveCount(0)
  await page.goto('./#/settings')
  await expect(page.getByRole('button', { name: 'Delete library…' })).toHaveCount(0)
})
