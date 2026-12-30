import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'

/**
 * Project flow in the built app (docs/projects.md): create project -> take a package into use ->
 * a new requirement revision is published in the library -> change review -> accept / reject /
 * deviation -> publish baseline 2 -> export the project file -> open it read-only (verified).
 */

const fixture = join(import.meta.dirname, '..', 'fixtures', 'valid', 'backup-large.json')

async function importFixture(page: Page) {
  await page.goto('./#/import-export')
  await page.getByTestId('io-import-input').setInputFiles(fixture)
  const preview = page.getByTestId('io-import-preview')
  await expect(preview.getByText('The file passed all checks', { exact: false })).toBeVisible()
  await preview.getByRole('button', { name: 'Import…' }).click()
  await page.getByRole('dialog', { name: 'Import this file?' }).getByRole('button', { name: 'Import', exact: true }).click()
  await expect(page.getByText(/^Imported /)).toBeVisible()
}

async function decideCurrent(page: Page, decision: 'Accept' | 'Reject' | 'Deviation', comment: string, deviationText?: string) {
  await page.getByRole('button', { name: decision, exact: true }).click()
  if (deviationText) await page.getByLabel('Deviation text').fill(deviationText)
  await page.getByLabel('Comment', { exact: true }).fill(comment)
  await page.getByRole('button', { name: 'Save decision' }).click()
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem('reqlib.language')) localStorage.setItem('reqlib.language', 'en')
    if (!localStorage.getItem('reqlib.author')) localStorage.setItem('reqlib.author', JSON.stringify({ name: 'Kari Nordmann', title: 'BMS engineer' }))
  })
})

test('create project, take into use, review a library revision, publish and export the project file', async ({ page }) => {
  test.setTimeout(90_000)
  const errors: string[] = []
  page.on('pageerror', (err) => errors.push(err.message))
  await importFixture(page)

  // Create the project and take the tender package into use
  await page.goto('./#/projects')
  await page.getByRole('button', { name: 'New project' }).click()
  const create = page.getByRole('dialog', { name: 'New project' })
  await create.getByLabel('Project code').fill('P-2027-014')
  await create.getByLabel('Name').fill('New town hall')
  await create.getByRole('button', { name: 'Create project' }).click()
  await expect(page).toHaveURL(/#\/project\//)
  await page.getByRole('checkbox', { name: /DEMO-TENDER-1/ }).check()
  await expect(page.getByText('Uses version 1, published 2026-11-01')).toBeVisible()
  await page.getByLabel('Revision comment').fill('Tender basis')
  await page.getByRole('button', { name: 'Take into use' }).click()
  await expect(page.getByText('Baseline 1 was published.')).toBeVisible()
  const projectUrl = page.url()

  // A new revision of DEMO-OTS-0002 is published in the library
  await page.goto('./#/library')
  await page.getByRole('link', { name: /DEMO-OTS-0002/ }).first().click()
  await page.getByRole('button', { name: 'Create revision' }).click()
  await page.getByLabel('Requirement text').fill('Remote access shall be logged centrally and kept for 12 months.')
  await page.getByRole('button', { name: 'Save draft' }).click()
  await expect(page.getByText('Draft saved in this browser')).toBeVisible()
  await page.getByRole('toolbar', { name: 'Requirement actions' }).getByRole('button', { name: 'Publish revision' }).click()
  const publishReq = page.getByRole('dialog', { name: 'Publish revision' })
  await publishReq.getByLabel('Revision comment').fill('Retention period added')
  await publishReq.getByRole('button', { name: 'Publish revision' }).click()
  await expect(publishReq).toHaveCount(0)

  // The project list shows the open changes
  await page.goto('./#/projects')
  await expect(page.getByRole('table', { name: 'Projects' }).getByText('Changes: 3').filter({ visible: true })).toBeVisible()

  // Change review
  await page.goto(projectUrl)
  await page.getByRole('button', { name: 'Start change review' }).click()
  const progress = page.getByTestId('project-review-progress')
  await expect(progress).toHaveText('0 of 3 decided')
  await expect(page.getByRole('button', { name: 'Publish baseline' })).toBeDisabled()
  const filter = page.getByLabel('Code or text contains')
  const position = page.getByTestId('project-queue-position')
  await filter.fill('DEMO-OTS-0002')
  await expect(position).toHaveText('Change 1 of 1')
  await expect(page.locator('ins').filter({ hasText: 'centrally' }).first()).toBeVisible()
  await expect(page.getByText('Retention period added').first()).toBeVisible()
  await decideCurrent(page, 'Deviation', 'Agreed with the client', 'Logs are kept for 6 months in this project.')
  await expect(progress).toHaveText('1 of 3 decided')
  await filter.fill('DEMO-GEN-0001')
  await expect(position).toHaveText('Change 1 of 1')
  await decideCurrent(page, 'Accept', 'New wording is fine')
  await expect(progress).toHaveText('2 of 3 decided')
  await filter.fill('DEMO-OTS-0001')
  await expect(position).toHaveText('Change 1 of 1')
  await decideCurrent(page, 'Reject', 'Keep version 1 for this tender')
  await expect(progress).toHaveText('3 of 3 decided')

  // Publish baseline 2
  await page.getByRole('button', { name: 'Publish baseline' }).click()
  const publish = page.getByRole('dialog', { name: 'Publish baseline 2' })
  await publish.getByLabel('Revision comment').fill('Updated after library revision')
  await publish.getByRole('button', { name: 'Publish baseline' }).click()
  await expect(page.getByText('Baseline 2 was published.')).toBeVisible()
  await page.getByRole('tab', { name: 'Baselines and history' }).click()
  await expect(page.getByRole('table', { name: 'Requirements in baseline 2' }).getByText('Deviation').first()).toBeVisible()

  // Overview: package card opens the package with its sections; the matrix filters deviations
  await page.getByRole('tab', { name: 'Overview' }).click()
  await page.getByTestId('project-package-card').first().click()
  await expect(page.getByTestId('project-package-view')).toBeVisible()
  await expect(page.getByTestId('project-entry').first()).toBeVisible()
  await page.getByRole('navigation', { name: 'Breadcrumb' }).getByRole('link', { name: 'P-2027-014' }).click()
  await page.getByRole('tab', { name: 'Requirement matrix' }).click()
  await page.getByLabel('Show', { exact: true }).selectOption('deviation')
  await expect(page.getByTestId('project-matrix-count')).toContainText('1 of')

  // DEMO-OTS-0001 was rejected, so the project keeps version 1: tag, and the link opens version 1 with a way back
  await page.getByLabel('Show', { exact: true }).selectOption('all')
  const ots1 = page.getByRole('row').filter({ hasText: 'DEMO-OTS-0001' })
  await expect(ots1.getByText(/Newer version [0-9]+ available/)).toBeVisible()
  await ots1.getByRole('link', { name: 'DEMO-OTS-0001' }).click()
  await expect(page.getByTestId('pinned-notice')).toContainText('version 1, which is used in')
  await page.getByRole('button', { name: /^Compare 1 → / }).click()
  await expect(page.getByRole('button', { name: /^Compare 1 → / })).toHaveAttribute('aria-pressed', 'true')
  // The path and the browser's Back return to the same tab
  await page.getByRole('navigation', { name: 'Breadcrumb' }).getByRole('link', { name: 'Requirement matrix' }).click()
  await expect(page.getByRole('tab', { name: 'Requirement matrix' })).toHaveAttribute('aria-selected', 'true')
  await page.goForward()
  await expect(page.getByTestId('pinned-notice')).toBeVisible()
  await page.goBack()
  await expect(page.getByRole('tab', { name: 'Requirement matrix' })).toHaveAttribute('aria-selected', 'true')
  // From a package in «Oversikt» Back returns to that package
  await page.getByRole('tab', { name: 'Overview' }).click()
  await page.getByTestId('project-package-card').first().click()
  await page.getByTestId('project-package-view').getByRole('link', { name: 'DEMO-OTS-0001' }).click()
  await expect(page.getByTestId('pinned-notice')).toBeVisible()
  await page.goBack()
  await expect(page.getByTestId('project-package-view')).toBeVisible()
  // The package page lists projects in a dialog
  await page.goto('./#/packages')
  await page.getByRole('link', { name: /DEMO-TENDER-1/ }).first().click()
  const versionSelect = page.getByLabel('Package version')
  const v1 = await versionSelect.locator('option', { hasText: 'Version 1 ' }).getAttribute('value')
  await versionSelect.selectOption(v1!)
  await page.getByRole('button', { name: /^Used in projects \(/ }).click()
  await expect(page.getByTestId('package-usage-list')).toContainText('P-2027-014')
  await page.keyboard.press('Escape')
  await page.goto(projectUrl)
  await expect(page.getByRole('tab', { name: 'Overview' })).toBeVisible()

  // Export the project file
  await page.getByRole('button', { name: 'Export project file' }).click()
  const exportDialog = page.getByRole('dialog', { name: /Export project file/ })
  await exportDialog.getByRole('checkbox', { name: 'Include earlier baselines' }).check()
  const [download] = await Promise.all([page.waitForEvent('download'), exportDialog.getByRole('button', { name: 'Export project file' }).click()])
  expect(download.suggestedFilename()).toMatch(/^P-2027-014.*\.json$/)
  const path = await download.path()
  const doc = JSON.parse(readFileSync(path, 'utf8'))
  expect(doc.header.fileType).toBe('project')
  expect(doc.projectBaselines.map((b: { versionNumber: number }) => b.versionNumber).sort()).toEqual([1, 2])

  // Open it read-only: verified
  await page.goto('./#/projects')
  await page.getByTestId('project-file-input').setInputFiles(path)
  const viewer = page.getByTestId('project-file-viewer')
  await expect(viewer.getByTestId('project-file-hash')).toContainText('Verified')
  await expect(viewer.getByText('Logs are kept for 6 months in this project.').first()).toBeVisible()
  await expect(viewer.getByRole('button', { name: /Accept|Publish|Add deviation/ })).toHaveCount(0)
  expect(errors).toEqual([])
})
