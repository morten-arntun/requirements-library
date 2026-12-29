import { join } from 'node:path'
import { expect, test } from '@playwright/test'

const fixture = join(import.meta.dirname, '..', 'fixtures', 'valid', 'backup-document.json')

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('reqlib.language', 'en')
    localStorage.setItem('reqlib.author', JSON.stringify({ name: 'Test', title: 'Tester' }))
  })
})

test('package document numbers tables across the selection and renumbers a subset', async ({ page }) => {
  await page.goto('./#/import-export')
  await page.getByTestId('io-import-input').setInputFiles(fixture)
  const preview = page.getByTestId('io-import-preview')
  await expect(preview.getByText('The file passed all checks', { exact: false })).toBeVisible()
  await preview.getByRole('button', { name: 'Import…' }).click()
  await page.getByRole('dialog', { name: 'Import this file?' }).getByRole('button', { name: 'Import', exact: true }).click()
  await expect(page.getByText(/^Imported /)).toBeVisible()

  // Readable URL, document link from the package
  await page.goto('./#/package/BMS-INSTALL')
  await page.getByRole('link', { name: 'Show document' }).click()
  await expect(page).toHaveURL(/#\/package\/BMS-INSTALL\/document\/1$/)
  const doc = page.locator('.doc')
  await expect(doc.getByText('Table 5 – Grenseverdier (normative)')).toBeVisible()
  await expect(doc.getByText('Grenseverdiene står i Table 5.')).toBeVisible()

  // Only the requirement containing Table 5: it becomes Table 1 and the reference follows
  await page.getByText('Choose requirements').click()
  await page.getByRole('checkbox', { name: /NFK-SD-0001/ }).uncheck()
  await expect(page.getByText('1 of 2 requirements chosen')).toBeVisible()
  await expect(doc.getByText('Table 1 – Grenseverdier (normative)')).toBeVisible()
  await expect(doc.getByText('Grenseverdiene står i Table 1.')).toBeVisible()
  await expect(doc.getByText('Network', { exact: true })).toHaveCount(0)

  // Print shows the same document without the app chrome
  await page.emulateMedia({ media: 'print' })
  await expect(page.getByRole('navigation', { name: /main/i })).toBeHidden()
  await expect(page.getByRole('button', { name: 'Print or save as PDF' })).toBeHidden()
  await expect(doc.getByText('Grenseverdiene står i Table 1.')).toBeVisible()
  await page.emulateMedia({ media: 'screen' })

  // Standalone requirement uses local numbering
  await page.goto('./#/requirement/NFK-SD-0002')
  await expect(page.getByText('Grenseverdiene står i Table 1.')).toBeVisible()

  // Insert a reference at the caret in a draft (NFK-SD-0001 has an open draft with four tables)
  await page.goto('./#/requirement/NFK-SD-0001')
  const text = page.getByLabel('Requirement text')
  await text.focus()
  await text.evaluate((el: HTMLTextAreaElement) => el.setSelectionRange(3, 3))
  await page.getByRole('button', { name: 'Insert reference in text' }).nth(1).click()
  await expect(page.getByText('Se Table 2.')).toBeVisible()
  await page.getByRole('button', { name: 'Save draft' }).click()
  await expect(page.getByText('Draft saved in this browser')).toBeVisible()
})
