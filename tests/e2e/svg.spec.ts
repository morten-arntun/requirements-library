import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'

const base = JSON.parse(readFileSync(join(import.meta.dirname, '..', 'fixtures', 'valid', 'backup-document.json'), 'utf8'))
const NS = 'xmlns="http://www.w3.org/2000/svg"'
const CLEAN = `<svg ${NS} viewBox="0 0 100 40"><rect x="5" y="5" width="90" height="30" fill="#cde" stroke="#123"/><text x="50" y="25" text-anchor="middle" font-size="10">TT-01</text></svg>`
// Would fetch a remote image if it were ever rendered as markup
const HOSTILE = `<svg ${NS} viewBox="0 0 10 10"><image href="https://evil.invalid/x.png" width="10" height="10"/><script>window.__pwned = 1</script></svg>`

function backup(svg: string) {
  const doc = structuredClone(base)
  const v = doc.requirementVersions.find((x: { id: string }) => x.id.startsWith('c3d4'))
  v.contentBlocks.push({ id: '0d0c0000-0000-4000-8000-0000000000f1', type: 'illustration', format: 'svg', title: 'Prinsippskisse', role: 'informative', content: svg, sanitizationVersion: 'svg-static-1' })
  return { name: 'figure.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(doc, null, 2) + '\n') }
}

async function choose(page: Page, file: ReturnType<typeof backup>) {
  await page.goto('./#/import-export')
  await page.getByTestId('io-import-input').setInputFiles(file)
  return page.getByTestId('io-import-preview')
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('reqlib.language', 'en'))
})

test('a clean figure renders only as an isolated image with a numbered caption', async ({ page }) => {
  const foreign: string[] = []
  page.on('request', (r) => { if (!/^(data|blob):/.test(r.url()) && !r.url().startsWith(new URL(page.url() || 'http://localhost').origin)) foreign.push(r.url()) })
  const preview = await choose(page, backup(CLEAN))
  await preview.getByRole('button', { name: 'Import…' }).click()
  await page.getByRole('dialog', { name: 'Import this file?' }).getByRole('button', { name: 'Import', exact: true }).click()
  await expect(page.getByText(/^Imported /)).toBeVisible()
  await page.goto('./#/requirement/NFK-SD-0002')
  const fig = page.locator('figure[data-figure]')
  await expect(fig.locator('img')).toHaveAttribute('src', /^data:image\/svg\+xml;charset=utf-8,/)
  await expect(fig.getByText('Figure 1 – Prinsippskisse (informative)')).toBeVisible()
  await expect(page.locator('main svg text')).toHaveCount(0) // never inline markup
  await page.goto('./#/package/BMS-INSTALL/document/1')
  await expect(page.locator('.doc').getByText('Figure 1 – Prinsippskisse (informative)')).toBeVisible()
  expect(foreign.filter((u) => u.includes('evil'))).toEqual([])
})

test('a hostile figure blocks an ordinary import, and a confirmed restore keeps it inert', async ({ page }) => {
  const requests: string[] = []
  page.on('request', (r) => requests.push(r.url()))
  const preview = await choose(page, backup(HOSTILE))
  await expect(preview.getByText('The element image is not allowed.').first()).toBeVisible()
  await expect(preview.getByRole('button', { name: 'Import…' })).toHaveCount(0)

  // Separate confirmation for the restore quarantine
  const q = page.getByTestId('svg-quarantine')
  await expect(q).toContainText("Historical figures that fail today's policy")
  await q.getByLabel('Restore these figures in quarantine').check()
  await preview.getByRole('button', { name: 'Import…' }).click()
  await page.getByRole('dialog', { name: 'Import this file?' }).getByRole('button', { name: 'Import', exact: true }).click()
  await expect(page.getByText(/^Imported /)).toBeVisible()

  await page.goto('./#/requirement/NFK-SD-0002')
  await expect(page.locator('[data-blocked-figure]')).toContainText('Figure not shown')
  await expect(page.locator('figure img')).toHaveCount(0)

  await page.goto('./#/package/BMS-INSTALL/document/1')
  await expect(page.getByRole('button', { name: 'Print or save as PDF' })).toBeDisabled()
  await expect(page.getByRole('alert').filter({ hasText: 'cannot be shown' })).toContainText('NFK-SD-0002 v1')
  // Deselecting the affected requirement makes the document printable again
  await page.getByText('Choose requirements').click()
  await page.getByRole('checkbox', { name: /NFK-SD-0002/ }).uncheck()
  await expect(page.getByRole('button', { name: 'Print or save as PDF' })).toBeEnabled()

  expect(await page.evaluate(() => (window as unknown as { __pwned?: number }).__pwned)).toBeUndefined()
  expect(requests.filter((u) => u.includes('evil.invalid'))).toEqual([])
})
