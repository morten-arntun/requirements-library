import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { strFromU8, unzipSync } from 'fflate'
import { expect, test, type Page } from '@playwright/test'

const fixtures = join(import.meta.dirname, '..', 'fixtures')
const inkscape = readFileSync(join(fixtures, 'svg', 'ventilasjon-inkscape.svg'), 'utf8').replace('fill:context-stroke', 'fill:#000000')
const NS = 'xmlns="http://www.w3.org/2000/svg"'
const SECOND = `<svg ${NS} viewBox="0 0 100 40"><circle cx="20" cy="20" r="15" fill="#fde"/><text x="60" y="24">Ny tegning</text></svg>`
const HOSTILE = `<svg ${NS}><script>window.__pwned = 1</script><image href="https://evil.invalid/x.png"/></svg>`

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('reqlib.language', 'en')
    localStorage.setItem('reqlib.author', JSON.stringify({ name: 'Test', title: 'Tester' }))
  })
})

async function publish(page: Page, comment: string) {
  await page.getByRole('button', { name: 'Save draft' }).click()
  await expect(page.getByText('Draft saved in this browser')).toBeVisible()
  await page.getByRole('toolbar', { name: 'Requirement actions' }).getByRole('button', { name: 'Publish revision' }).click()
  const dialog = page.getByRole('dialog', { name: 'Publish revision' })
  await dialog.getByLabel('Revision comment').fill(comment)
  await dialog.getByRole('button', { name: 'Publish revision' }).click()
  await expect(dialog).toHaveCount(0)
}

const imgSrc = (svg: string) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)

test('import, publish, replace in a new revision and reopen the frozen package version', async ({ page }) => {
  test.setTimeout(60_000)
  const requests: string[] = []
  page.on('request', (r) => requests.push(r.url()))
  await page.goto('./#/import-export')
  await page.getByTestId('io-import-input').setInputFiles(join(fixtures, 'valid', 'backup-document.json'))
  await page.getByTestId('io-import-preview').getByRole('button', { name: 'Import…' }).click()
  await page.getByRole('dialog', { name: 'Import this file?' }).getByRole('button', { name: 'Import', exact: true }).click()
  await expect(page.getByText(/^Imported /)).toBeVisible()

  // NFK-SD-0001 has an open draft
  await page.goto('./#/requirement/NFK-SD-0001')
  await page.getByRole('button', { name: 'Add figure' }).click()
  const dialog = page.getByRole('dialog', { name: 'Add SVG figure' })

  // Rejected input: no preview, nothing inserted on cancel
  await dialog.getByLabel('Paste SVG').fill(HOSTILE)
  await dialog.getByRole('button', { name: 'Check pasted SVG' }).click()
  await expect(dialog.getByTestId('svg-review')).toHaveAttribute('data-status', 'rejected')
  await expect(dialog.locator('img')).toHaveCount(0)
  await expect(dialog.getByRole('button', { name: 'Insert figure' })).toBeDisabled()
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  await expect(page.locator('figure[data-figure]')).toHaveCount(0)

  // Modified file: summary, safe preview, approval required
  await page.getByRole('button', { name: 'Add figure' }).click()
  await dialog.getByTestId('svg-file-input').setInputFiles({ name: 'ventilasjon.svg', mimeType: 'image/svg+xml', buffer: Buffer.from(inkscape) })
  await expect(dialog.getByTestId('svg-review')).toHaveAttribute('data-status', 'modified')
  await expect(dialog.getByText('Editor metadata: 2')).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'Insert figure' })).toBeDisabled()
  await dialog.getByLabel('I have checked that labels, arrows and symbols are correct').check()
  await dialog.getByRole('button', { name: 'Insert figure' }).click()
  await expect(dialog).toBeHidden()

  const fig = page.getByRole('group', { name: 'Figure 1' })
  await fig.getByLabel('Figure name').fill('Prinsippskisse')
  await fig.getByLabel('Alternative text').fill('Aggregat med tilluft til rom')
  await fig.getByRole('radio', { name: 'Informative' }).check()
  const first = await fig.locator('figure img').getAttribute('src')
  expect(first).toContain(encodeURIComponent('Aggregat 360.01'))

  // Reference to the figure in the text
  const text = page.getByLabel('Requirement text')
  await text.focus()
  await text.evaluate((el: HTMLTextAreaElement) => el.setSelectionRange(3, 3))
  await fig.getByRole('button', { name: 'Insert reference in text' }).click()
  await expect(page.getByText('Se Figure 1.')).toBeVisible()
  await publish(page, 'Prinsippskisse lagt til')
  await expect(page.getByText('Figure 1 – Prinsippskisse (informative)').first()).toBeVisible()
  await expect(page.locator('figure img').first()).toHaveAttribute('alt', 'Aggregat med tilluft til rom')

  // Freeze it in a package version
  await page.goto('./#/package/BMS-INSTALL')
  await page.getByRole('button', { name: 'Create revision' }).click()
  await page.getByRole('button', { name: 'Update all' }).click()
  await page.getByRole('dialog').getByRole('button', { name: /^Update/ }).click()
  await page.getByRole('button', { name: 'Publish package version' }).click()
  const pub = page.getByRole('dialog', { name: /Publish package version/ })
  await pub.getByLabel('Revision comment').fill('Med figur')
  await pub.getByRole('button', { name: 'Publish version' }).click()
  await expect(pub).toHaveCount(0)

  // Replace in a new revision: cancel first, then replace; name, role and caption stay
  await page.goto('./#/requirement/NFK-SD-0001')
  await page.getByRole('button', { name: 'Create revision' }).click()
  await page.getByRole('button', { name: 'Replace drawing' }).click()
  const replace = page.getByRole('dialog', { name: 'Replace drawing' })
  await replace.getByLabel('Paste SVG').fill(SECOND)
  await replace.getByRole('button', { name: 'Check pasted SVG' }).click()
  await expect(replace.getByTestId('svg-review')).toHaveAttribute('data-status', 'clean')
  await replace.getByRole('button', { name: 'Cancel' }).click()
  await expect(page.getByRole('group', { name: 'Figure 1' }).locator('figure img')).toHaveAttribute('src', first!)
  await page.getByRole('button', { name: 'Replace drawing' }).click()
  await replace.getByLabel('Paste SVG').fill(SECOND)
  await replace.getByRole('button', { name: 'Check pasted SVG' }).click()
  await replace.getByRole('button', { name: 'Replace drawing' }).click()
  const replaced = page.getByRole('group', { name: 'Figure 1' })
  await expect(replaced.getByLabel('Figure name')).toHaveValue('Prinsippskisse')
  await expect(replaced.getByRole('radio', { name: 'Informative' })).toBeChecked()
  await expect(replaced.locator('figure img')).toHaveAttribute('src', imgSrc(SECOND))
  await publish(page, 'Ny tegning')

  // The frozen package version still shows the original drawing, caption and reference
  await page.goto('./#/package/BMS-INSTALL/document/2')
  const doc = page.locator('.doc')
  await expect(doc.getByText('Se Figure 1.')).toBeVisible()
  await expect(doc.getByText('Figure 1 – Prinsippskisse (informative)')).toBeVisible()
  await expect(doc.locator('figure img')).toHaveAttribute('src', first!)

  // Word export embeds the approved drawing as PNG with the same caption and reference
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('doc-word').click()])
  expect(download.suggestedFilename()).toBe('BMS-INSTALL-v2.docx')
  const files = unzipSync(new Uint8Array(readFileSync(await download.path())))
  const xml = strFromU8(files['word/document.xml'])
  expect(xml).toContain('Figure 1 – Prinsippskisse (informative)')
  expect(xml.replace(/<[^>]+>/g, '')).toContain('Se Figure 1.')
  expect(Object.keys(files).some((f) => f.startsWith('word/media/') && f.endsWith('.png'))).toBe(true)

  // Comparison highlights the changed drawing
  await page.goto('./#/requirement/NFK-SD-0001')
  await page.getByRole('button', { name: 'Compare versions' }).click()
  await expect(page.getByText(/Changed: Prinsippskisse/)).toBeVisible()

  expect(await page.evaluate(() => (window as unknown as { __pwned?: number }).__pwned)).toBeUndefined()
  expect(requests.filter((u) => u.includes('evil.invalid'))).toEqual([])
})
