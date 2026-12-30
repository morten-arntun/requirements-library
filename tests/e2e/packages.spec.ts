import { join } from 'node:path'
import { expect, test } from '@playwright/test'

const fixture = join(import.meta.dirname, '..', 'fixtures', 'valid', 'backup-large.json')

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('reqlib.language', 'en')
    localStorage.setItem('reqlib.author', JSON.stringify({ name: 'Kari Nordmann', title: 'BMS engineer' }))
  })
  await page.goto('./#/import-export')
  await page.getByTestId('io-import-input').setInputFiles(fixture)
  await page.getByTestId('io-import-preview').getByRole('button', { name: 'Import…' }).click()
  await page.getByRole('dialog', { name: 'Import this file?' }).getByRole('button', { name: 'Import', exact: true }).click()
  await expect(page.getByText(/^Imported /)).toBeVisible()
})

test('picker adds a filtered selection to a section in one step', async ({ page }) => {
  await page.goto('./#/packages')
  await page.getByRole('button', { name: 'New package' }).first().click()
  const create = page.getByRole('dialog', { name: 'New requirement package' })
  await create.getByLabel('Package code').fill('BULK-1')
  await create.getByLabel('Name').fill('Bulk test')
  await create.getByRole('button', { name: 'Create package' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Bulk test')

  await page.getByRole('button', { name: '+ Add requirement' }).first().click()
  const picker = page.getByRole('dialog', { name: 'Add requirement' })
  await picker.getByLabel('Subject area').selectOption({ label: 'OTS – OT security' })
  await expect(picker.getByText('3 requirements')).toBeVisible()
  await picker.getByLabel('Select all shown (3)').check()
  await picker.getByLabel('Select DEMO-OTS-0002').uncheck()
  await picker.getByTestId('pkg-picker-add-selected').click()
  await expect(picker.getByText('2 requirements were added.')).toBeVisible()
  await expect(picker.getByLabel('Select DEMO-OTS-0002')).toBeVisible()
  await expect(picker.getByLabel('Select DEMO-OTS-0001')).toHaveCount(0)
  await picker.getByLabel('Category').selectOption({ label: 'Network › Firewalls' })
  await expect(picker.getByText('No matching requirements.')).toBeVisible()
  await picker.getByRole('button', { name: 'Close' }).last().click()
  await expect(page.getByTestId('pkg-ref')).toHaveCount(2)
})
