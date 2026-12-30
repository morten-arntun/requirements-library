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

test('copy a package version to a new package, and «New package» starts empty by default', async ({ page }) => {
  await page.goto('./#/packages')
  await page.getByRole('link', { name: /TENDER/ }).first().click()
  await expect(page.getByTestId('pkg-ref').first()).toBeVisible()
  const refs = await page.getByTestId('pkg-ref').count()
  await page.getByRole('button', { name: 'Copy to new package' }).click()
  const create = page.getByRole('dialog', { name: 'New requirement package' })
  await expect(create.getByLabel('Start from')).not.toHaveValue('')
  await create.getByLabel('Package code').fill('COPY-1')
  await create.getByLabel('Name').fill('Copied package')
  await create.getByRole('button', { name: 'Create package' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Copied package')
  await expect(page.getByText('This is a draft.', { exact: false })).toBeVisible()
  await expect(page.getByTestId('pkg-ref')).toHaveCount(refs)

  await page.goto('./#/packages')
  await page.getByRole('button', { name: 'New package' }).first().click()
  await expect(create.getByLabel('Start from')).toHaveValue('')
  await create.getByLabel('Package code').fill('EMPTY-1')
  await create.getByLabel('Name').fill('Empty package')
  await create.getByRole('button', { name: 'Create package' }).click()
  await expect(page.getByText('Add a section or a requirement to get started.')).toBeVisible()
})
