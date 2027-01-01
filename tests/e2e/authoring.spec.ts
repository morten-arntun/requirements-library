import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'

/**
 * Main authoring flow in the built app (docs/acceptance.md): first run -> library ->
 * author -> subject area -> requirement -> publish (code assigned) -> revision ->
 * compare -> package -> publish -> revision -> compare/discard -> export backup -> new empty browser context ->
 * import -> export again gives a byte-identical file (except header.createdAt).
 * No request may leave the app origin, and no CSP violation may occur.
 */

const fixture = join(import.meta.dirname, '..', 'fixtures', 'valid', 'backup-full.json')
const normalise = (s: string) => s.replace(/("createdAt": )"[^"]*"/, '$1"<normalised>"')

/** Collect foreign requests, page errors and CSP violations for a page. */
async function watch(page: Page, appOrigin: string) {
  const problems: string[] = []
  page.on('request', (req) => {
    const url = req.url()
    if (url.startsWith('data:') || url.startsWith('blob:')) return
    if (new URL(url).origin !== appOrigin) problems.push(`foreign request: ${url}`)
  })
  page.on('pageerror', (err) => problems.push(`pageerror: ${err.message}`))
  page.on('console', (msg) => {
    if (msg.type() === 'error') problems.push(`console: ${msg.text()}`)
  })
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (e) => {
      console.error(`CSP violation: ${e.violatedDirective} ${e.blockedURI}`)
    })
  })
  return problems
}

async function exportBackup(page: Page): Promise<string> {
  await page.goto('./#/import-export')
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Export complete backup', exact: true }).first().click(),
  ])
  return readFileSync(await download.path(), 'utf8')
}

async function importFile(page: Page, file: string | { name: string; mimeType: string; buffer: Buffer }) {
  await page.goto('./#/import-export')
  await page.getByTestId('io-import-input').setInputFiles(file)
  const preview = page.getByTestId('io-import-preview')
  await expect(preview.getByText('The file passed all checks', { exact: false })).toBeVisible()
  await preview.getByRole('button', { name: /^Import( and upgrade)?…$/ }).click()
  await page.getByRole('dialog', { name: 'Import this file?' }).getByRole('button', { name: 'Import', exact: true }).click()
  await expect(page.getByText(/^Imported /)).toBeVisible()
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem('reqlib.language')) localStorage.setItem('reqlib.language', 'en')
  })
})

async function createDraft(page: Page) {
  // First run: create the library and the local author
  await page.goto('./#/library')
  await expect(page.getByRole('heading', { name: 'Create your library' })).toBeVisible()
  await page.getByLabel('Library name').fill('E2E library')
  await page.getByLabel('Library prefix').fill('nfk')
  await page.getByLabel('Name', { exact: true }).fill('Kari Nordmann')
  await page.getByLabel('Title or role').fill('BMS engineer')
  await page.getByRole('button', { name: 'Create library' }).click()
  await expect(page.getByRole('heading', { name: 'Create your library' })).toHaveCount(0)

  // Subject area in Settings
  await page.goto('./#/settings')
  await page.getByRole('button', { name: 'New subject area' }).click()
  const newArea = page.getByRole('dialog', { name: 'New subject area' })
  await newArea.getByLabel('Name', { exact: true }).fill('Building automation')
  await newArea.getByLabel('Subject prefix').fill('SD')
  await newArea.getByRole('button', { name: 'Add subject area' }).click()
  await expect(page.getByText('Next number: 1', { exact: false })).toBeVisible()

  // New requirement (draft, no code yet)
  await page.goto('./#/library')
  await page.getByRole('button', { name: 'New requirement' }).first().click()
  const newReq = page.getByRole('dialog', { name: 'New requirement' })
  await newReq.getByLabel('Title').fill('BACnet device instance numbers')
  await newReq.getByLabel('Requirement text').fill('Each BACnet device shall have a unique device instance number.')
  await newReq.getByLabel('Verification method').selectOption('inspection')
  await newReq.getByRole('button', { name: 'Create draft' }).click()
  await expect(page).toHaveURL(/#\/requirement\//)
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Draft')
}

test('table builder preserves both revisions through publication, comparison and restore', async ({ page, browser }) => {
  await createDraft(page)
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const cell = (r: number, c: number) => page.getByLabel('Row ' + r + ', column ' + c, { exact: true })
  async function publishTable(comment: string) {
    await button('Save draft').click()
    await expect(page.getByText('Draft saved in this browser')).toBeVisible()
    await button('Publish revision').click()
    const dialog = page.getByRole('dialog', { name: 'Publish revision' })
    await dialog.getByLabel('Revision comment').fill(comment)
    await dialog.getByRole('button', { name: 'Publish revision' }).click()
    await expect(dialog).toHaveCount(0)
  }

  await button('Add table').click()
  await page.getByLabel('Table name').fill('Limits')
  await page.getByRole('radio', { name: 'Normative' }).check()
  await expect(button('Remove row 1')).toBeDisabled()
  // Empty headings are removed without asking
  await page.getByLabel('Use column headings').click()
  await expect(page.getByLabel('Column heading 1')).toHaveCount(0)
  await page.getByLabel('Use column headings').check()
  await expect(page.getByRole('rowheader', { name: 'Heading row' })).toBeVisible()
  await page.getByLabel('Column heading 1').fill('ID')
  await page.getByLabel('Column heading 2').fill('Value')
  await cell(1, 1).fill('001')
  await cell(1, 2).fill('12,50')
  await button('+ Add row').click()
  await cell(2, 1).fill('002')
  await cell(2, 2).fill('ÆØÅ\n  line 2 ')
  // Cells in a row share the height of the tallest cell
  const [h1, h2] = await Promise.all([cell(2, 1).boundingBox(), cell(2, 2).boundingBox()])
  expect(Math.round(h1!.height)).toBe(Math.round(h2!.height))
  // An empty column is removed at once; a row with content asks first
  await button('+ Add column').click()
  await button('Remove column 3').click()
  await expect(cell(1, 3)).toHaveCount(0)
  await button('Remove row 2').click()
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click()
  await expect(cell(2, 1)).toHaveValue('002')
  await page.getByText('Preview table', { exact: true }).click()
  await expect(page.locator('details').getByRole('cell', { name: '12,50' })).toBeVisible()
  await publishTable('Original values')
  await button('Create revision').click()
  await button('Move row 2 up').click()
  await button('Move column 2 left').click()
  await expect(page.getByLabel('Column heading 1')).toHaveValue('Value')
  await expect(cell(1, 1)).toHaveValue('ÆØÅ\n  line 2 ')
  await cell(2, 1).fill('12.75')
  await button('+ Add row').click()
  await cell(3, 1).fill('x')
  await button('Remove row 3').click()
  await page.getByRole('dialog').getByRole('button', { name: 'Remove', exact: true }).click()
  await expect(cell(3, 1)).toHaveCount(0)
  await publishTable('Reordered and updated')
  await button('Compare versions').click()
  await expect(page.locator('td del').filter({ hasText: '12,50' })).toBeVisible()
  await expect(page.locator('td ins').filter({ hasText: '12.75' })).toBeVisible()
  const backup = await exportBackup(page)
  const fresh = await browser.newContext()
  const restored = await fresh.newPage()
  await restored.addInitScript(() => localStorage.setItem('reqlib.language', 'en'))
  await importFile(restored, { name: 'table.json', mimeType: 'application/json', buffer: Buffer.from(backup) })
  await restored.reload()
  const { requirementVersions: versions } = JSON.parse(await exportBackup(restored))
  expect(versions[0].contentBlocks[0]).toMatchObject({ headings: ['ID', 'Value'], rows: [['001', '12,50'], ['002', 'ÆØÅ\n  line 2 ']] })
  expect(versions[1].contentBlocks[0]).toMatchObject({ id: versions[0].contentBlocks[0].id, headings: ['Value', 'ID'], rows: [['ÆØÅ\n  line 2 ', '002'], ['12.75', '001']] })
  await fresh.close()
})

test('author, publish, revise, compare, package, publish package, export and restore in an empty browser', async ({ page, browser, baseURL }) => {
  test.setTimeout(60_000)
  const origin = new URL(baseURL!).origin
  const problems = await watch(page, origin)
  await createDraft(page)

  // First publication: comment is prefilled, code is assigned
  await page.getByRole('toolbar', { name: 'Requirement actions' }).getByRole('button', { name: 'Publish revision' }).click()
  const publish = page.getByRole('dialog', { name: 'Publish revision' })
  await expect(publish.getByLabel('Revision comment')).toHaveValue('First publication')
  await publish.getByRole('button', { name: 'Publish revision' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toContainText('NFK-SD-0001')

  // Revision: edit the draft, save, publish with a comment
  await page.getByRole('button', { name: 'Create revision' }).click()
  await expect(page.getByLabel('Verification method')).toHaveValue('inspection')
  await page.getByLabel('Verification method').selectOption('')
  await page.getByRole('button', { name: 'Add table', exact: true }).click()
  await expect(page.getByRole('radio', { name: 'Normative' })).not.toBeChecked()
  await page.getByLabel('Table name').fill('Limits')
  await page.getByRole('radio', { name: 'Informative' }).check()
  await page.getByRole('radio', { name: 'Custom', exact: true }).check()
  await expect(page.getByLabel('Custom caption text')).toHaveValue('Limits')
  await page.getByLabel('Custom caption text').fill('Operating range')
  await page.getByRole('radio', { name: 'Automatic' }).check()
  await page.getByRole('radio', { name: 'Custom', exact: true }).check()
  await expect(page.getByText('Local preview: Table 1 – Operating range (informative)')).toBeVisible()
  await page.getByLabel('Row 1, column 1').fill('001.20')
  await page.getByRole('button', { name: 'Save draft' }).click()
  await expect(page.getByText('Draft saved in this browser')).toBeVisible()
  await page.reload()
  await expect(page.getByLabel('Verification method')).toHaveValue('')
  await expect(page.getByLabel('Row 1, column 1')).toHaveValue('001.20')
  await page.getByLabel('Verification method').selectOption('test')
  await page.getByLabel('Requirement text').fill('Each BACnet device shall have a device instance number that is unique across the site.')
  await page.getByRole('button', { name: 'Save draft' }).click()
  await expect(page.getByText('Draft saved in this browser')).toBeVisible()
  await page.getByRole('toolbar', { name: 'Requirement actions' }).getByRole('button', { name: 'Publish revision' }).click()
  const publish2 = page.getByRole('dialog', { name: 'Publish revision' })
  await expect(publish2.getByLabel('Revision comment')).toHaveValue('')
  await publish2.getByRole('button', { name: 'Publish revision' }).click()
  await expect(publish2.getByText('A comment is required')).toBeVisible()
  await publish2.getByLabel('Revision comment').fill('Unique across the site')
  await publish2.getByRole('button', { name: 'Publish revision' }).click()
  await expect(publish2).toHaveCount(0)
  await expect(page.getByRole('heading', { level: 1 })).toContainText('NFK-SD-0001')

  // Compare versions 1 and 2: word diff and both revision comments
  await page.getByRole('button', { name: 'Compare versions' }).click()
  const compare = page.getByRole('region', { name: 'Compare versions' }).or(page.locator('section').filter({ has: page.getByRole('heading', { name: 'Compare versions' }) }))
  await expect(compare.locator('ins').filter({ hasText: 'across' })).toBeVisible()
  await expect(compare.getByText('First publication', { exact: true })).toBeVisible()
  await expect(compare.getByText('Unique across the site', { exact: true })).toBeVisible()

  // Package: create, add the requirement, publish (an empty package would be rejected)
  await page.goto('./#/packages')
  await page.getByRole('button', { name: 'New package' }).first().click()
  const createPkg = page.getByRole('dialog', { name: 'New requirement package' })
  await createPkg.getByLabel('Package code').fill('TENDER-2027')
  await createPkg.getByLabel('Name').fill('Tender 2027')
  await createPkg.getByRole('button', { name: 'Create package' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Tender 2027')
  await page.getByRole('button', { name: '+ Add requirement' }).click()
  const picker = page.getByRole('dialog', { name: 'Add requirement' })
  await picker.getByRole('button', { name: 'Add NFK-SD-0001' }).click()
  await expect(picker.getByText('NFK-SD-0001 was added.')).toBeVisible()
  await picker.getByRole('button', { name: 'Close' }).last().click()
  await page.getByRole('button', { name: 'Publish package version' }).click()
  const publishPkg = page.getByRole('dialog', { name: 'Publish package version 1' })
  await publishPkg.getByLabel('Revision comment').fill('Issued for tender')
  await publishPkg.getByRole('button', { name: 'Publish version' }).click()
  await expect(page.getByText('This package version is published and can never be changed.')).toBeVisible()

  // Revision 2 as a draft: compare with version 1, then discard it again
  await page.getByRole('button', { name: 'Create revision' }).click()
  await expect(page.getByLabel('Package version')).toHaveValue(/.+/)
  await expect(page.getByRole('button', { name: 'Discard draft' })).toBeVisible()
  await page.getByRole('button', { name: 'Compare versions' }).click()
  const cmp = page.getByRole('region', { name: 'Compare versions' })
  await expect(cmp.getByText('No differences in requirements.')).toBeVisible()
  await expect(cmp.getByText('Issued for tender')).toBeVisible()
  await cmp.getByRole('button', { name: 'Close comparison' }).click()
  await page.getByRole('button', { name: 'Discard draft' }).click()
  await page.getByRole('dialog', { name: 'Discard draft?' }).getByRole('button', { name: 'Discard draft' }).click()
  await expect(page.getByText('This package version is published and can never be changed.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Discard draft' })).toHaveCount(0)

  // Export the complete backup
  const backup = await exportBackup(page)
  const doc = JSON.parse(backup)
  expect(doc.header.fileType).toBe('backup')
  expect(doc.requirementVersions[0].contentBlocks).toBeUndefined()
  expect(doc.requirementVersions[1].contentBlocks[0]).toMatchObject({ title: 'Limits', role: 'informative', captionMode: 'custom', captionText: 'Operating range', rows: [['001.20', '']] })
  expect(doc.requirementVersions.map((v: { verificationMethod: string }) => v.verificationMethod)).toEqual(['inspection', 'test'])
  expect(doc.schemaVersion).toBe('1.6')
  expect(doc.projects).toEqual([])
  expect(doc.projectBaselines).toEqual([])
  expect(doc.requirements.map((r: { code: string }) => r.code)).toEqual(['NFK-SD-0001'])
  expect(doc.requirementVersions.map((v: { revisionComment: string }) => v.revisionComment)).toEqual(['First publication', 'Unique across the site'])
  expect(doc.packageVersions).toHaveLength(1)
  expect(doc.packageVersions[0]).toMatchObject({ status: 'published', revisionComment: 'Issued for tender' })
  expect(problems).toEqual([])

  // Restore in a new, empty browser context (like cleared site data)
  const fresh = await browser.newContext()
  const page2 = await fresh.newPage()
  await page2.addInitScript(() => localStorage.setItem('reqlib.language', 'en'))
  const problems2 = await watch(page2, origin)
  await page2.goto('./#/library')
  await expect(page2.getByRole('heading', { name: 'Create your library' })).toBeVisible()
  await importFile(page2, { name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(backup) })
  await page2.reload()
  await page2.goto('./#/library')
  await expect(page2.getByRole('link', { name: /NFK-SD-0001/ }).first()).toBeVisible()
  const again = await exportBackup(page2)
  expect(normalise(again)).toBe(normalise(backup))
  expect(problems2).toEqual([])
  await fresh.close()
})

test('a restored backup shows its requirements after reload and opens a requirement', async ({ page, baseURL }) => {
  const problems = await watch(page, new URL(baseURL!).origin)
  await importFile(page, fixture)
  await page.reload()
  await page.goto('./#/library')
  const link = page.getByRole('link', { name: /NFK-SD-0001/ }).first()
  await expect(link).toBeVisible()
  await link.click()
  await expect(page).toHaveURL(/#\/requirement\//)
  await expect(page.getByRole('heading', { level: 1 })).toContainText('NFK-SD-0001')
  await expect(page.getByRole('heading', { name: 'History' })).toBeVisible()
  expect(problems).toEqual([])
})

test('upgrade notes show only newer versions with the newest expanded', async ({ page }) => {
  await page.goto('./#/import-export')
  const expected: Record<string, string[]> = {
    '1.1': ['1.5: Organisation and responsible unit', '1.4: Static SVG figures', '1.3: Content blocks and tables', '1.2: Verification methods'],
    '1.2': ['1.5: Organisation and responsible unit', '1.4: Static SVG figures', '1.3: Content blocks and tables'],
    '1.3': ['1.5: Organisation and responsible unit', '1.4: Static SVG figures'],
    '1.4': ['1.5: Organisation and responsible unit'],
    '1.5': [],
  }
  for (const [version, older] of Object.entries(expected)) {
    await page.getByTestId('io-import-input').setInputFiles(join(import.meta.dirname, '..', 'fixtures', 'legacy-' + version, 'backup-full.json'))
    const notice = page.getByTestId('schema-status')
    await expect(notice.locator('details')).toHaveCount(older.length + 1)
    await expect(notice.locator('details[open] summary')).toHaveText('1.6: Origin and sharing without drafts')
    await expect(notice.locator('details:not([open]) summary')).toHaveText(older)
  }
})

test('a file format 1.0 backup is migrated on import and exported as 1.6', async ({ page, baseURL }) => {
  const problems = await watch(page, new URL(baseURL!).origin)
  const legacy = join(import.meta.dirname, '..', 'fixtures', 'legacy-1.0', 'backup-full.json')
  await page.goto('./#/import-export')
  await page.getByTestId('io-import-input').setInputFiles(legacy)
  await expect(page.getByTestId('upgrade-path')).toContainText('1.0 → 1.1 → 1.2 → 1.3 → 1.4 → 1.5 → 1.6')
  await importFile(page, legacy)
  const doc = JSON.parse(await exportBackup(page))
  expect(doc.schemaVersion).toBe('1.6')
  expect(JSON.stringify(doc)).not.toContain('locked')
  expect(normalise(JSON.stringify(doc, null, 2) + '\n')).toBe(normalise(readFileSync(fixture, 'utf8')))
  expect(problems).toEqual([])
})

test('the language choice survives a reload and does not change library data', async ({ page }) => {
  await page.addInitScript(() => {
    if (!sessionStorage.getItem('started')) {
      sessionStorage.setItem('started', '1')
      localStorage.removeItem('reqlib.language')
    }
  })
  await page.goto('./#/library')
  // Default UI language is Norwegian Bokmål
  await expect(page.locator('html')).toHaveAttribute('lang', 'nb')
  await expect(page.getByRole('navigation', { name: 'Hovednavigasjon' })).toBeVisible()
  await page.getByLabel('Språk').selectOption('en')
  await expect(page.getByRole('navigation', { name: 'Main navigation' })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('navigation', { name: 'Main navigation' })).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')

  // Library data and exports do not depend on the language
  await importFile(page, fixture)
  const en = await exportBackup(page)
  await page.getByLabel('Language').selectOption('nb-NO')
  await page.reload()
  await expect(page.getByRole('navigation', { name: 'Hovednavigasjon' })).toBeVisible()
  await expect(page.getByTestId('io-current-library')).toContainText('Example OT requirements library')
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Eksporter komplett sikkerhetskopi', exact: true }).click(),
  ])
  const nb = readFileSync(await download.path(), 'utf8')
  expect(normalise(nb)).toBe(normalise(en))
  expect(normalise(en)).toBe(normalise(readFileSync(fixture, 'utf8')))
})

test('imported text is shown as plain text, never as HTML', async ({ page, baseURL }) => {
  const problems = await watch(page, new URL(baseURL!).origin)
  const doc = JSON.parse(readFileSync(fixture, 'utf8'))
  const v = doc.requirementVersions.find((x: { status: string }) => x.status === 'published')
  const req = doc.requirements.find((r: { id: string }) => r.id === v.requirementId)
  v.title = '<img src=x onerror="window.__xss=1">Title'
  v.text = '<script>window.__xss=1</script>\n<b>bold</b>'
  v.sourceReference = 'javascript:window.__xss=1'
  await page.addInitScript(() => window.addEventListener('dialog', () => ((window as unknown as { __xss: number }).__xss = 1)))
  await importFile(page, { name: 'xss.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(doc, null, 2) + '\n') })
  await page.goto(`./#/requirement/${req.id}`)
  const main = page.getByRole('main')
  await expect(main.getByText('<script>window.__xss=1</script>', { exact: false })).toBeVisible()
  await expect(main.getByRole('heading', { level: 1 })).toContainText('<img src=x')
  await expect(main.locator('img, script, b')).toHaveCount(0)
  await expect(main.getByText('javascript:window.__xss=1')).toHaveJSProperty('tagName', 'SPAN')
  expect(await page.evaluate(() => (window as unknown as { __xss?: number }).__xss)).toBeUndefined()
  expect(problems).toEqual([])
})

test('unsaved draft edits survive in-app navigation and can be restored or discarded', async ({ page }) => {
  await createDraft(page)
  const url = page.url()
  const text = page.getByLabel('Requirement text')
  await text.fill('Changed wording that was never saved.')
  await expect(page.getByText('a recovery copy is kept in this browser')).toBeVisible()
  await page.waitForTimeout(700)
  await page.goto('./#/library')
  await page.goto(url)
  await expect(page.getByTestId('draft-recovery')).toBeVisible()
  await expect(text).toHaveValue('Each BACnet device shall have a unique device instance number.')
  await page.getByRole('button', { name: 'Restore changes', exact: true }).click()
  await expect(text).toHaveValue('Changed wording that was never saved.')
  await page.getByRole('button', { name: 'Save draft', exact: true }).click()
  await expect(page.getByText('Draft saved in this browser')).toBeVisible()
  await page.goto('./#/library')
  await page.goto(url)
  await expect(page.getByTestId('draft-recovery')).toHaveCount(0)
  // Discard
  await text.fill('Another unsaved change.')
  await page.waitForTimeout(700)
  await page.goto('./#/library')
  await page.goto(url)
  await page.getByRole('button', { name: 'Discard', exact: true }).click()
  await expect(page.getByTestId('draft-recovery')).toHaveCount(0)
  await expect(text).toHaveValue('Changed wording that was never saved.')
})

test('search matches all words and source, filters by method and lists likely duplicates', async ({ page }) => {
  await createDraft(page)
  await page.goto('./#/library')
  await page.getByRole('button', { name: 'New requirement' }).first().click()
  const d = page.getByRole('dialog', { name: 'New requirement' })
  await d.getByLabel('Title').fill('Unique BACnet instance')
  await d.getByLabel('Requirement text').fill('Every BACnet device shall have a unique device instance number in the plant.')
  await d.getByRole('button', { name: 'Create draft' }).click()
  await expect(page).toHaveURL(/#\/requirement\//)
  await expect(page.getByTestId('similar')).toContainText('BACnet device instance numbers')

  await page.goto('./#/library')
  const search = page.getByRole('searchbox', { name: 'Search' })
  await search.fill('instance unique')
  await expect(page.getByText('2 of 2', { exact: false })).toBeVisible()
  await search.fill('instance plant')
  await expect(page.getByText('1 of 2', { exact: false })).toBeVisible()
  await search.fill('')
  await page.getByLabel('Verification method').selectOption('inspection')
  await expect(page.getByText('1 of 2', { exact: false })).toBeVisible()
  await page.getByLabel('Verification method').selectOption('')
  await page.getByTestId('duplicates').locator('summary').click()
  await expect(page.getByTestId('duplicate-pair')).toHaveCount(1)
})

test('review queue publishes drafts one by one with the keyboard', async ({ page }) => {
  await createDraft(page)
  // Second draft
  await page.goto('./#/library')
  await page.getByRole('button', { name: 'New requirement' }).first().click()
  const newReq = page.getByRole('dialog', { name: 'New requirement' })
  await newReq.getByLabel('Title').fill('Second draft')
  await newReq.getByLabel('Requirement text').fill('Controllers shall use NTP.')
  await newReq.getByRole('button', { name: 'Create draft' }).click()
  await expect(page).toHaveURL(/#\/requirement\//)

  await page.getByRole('link', { name: 'Review' }).click()
  await expect(page.getByTestId('review-progress')).toContainText('Draft 1 of 2')
  await expect(page.getByTestId('review-item')).toContainText('BACnet device instance numbers')
  await page.keyboard.press('ArrowRight')
  await expect(page.getByTestId('review-item')).toContainText('Second draft')
  await page.keyboard.press('ArrowLeft')
  await expect(page.getByTestId('review-item')).toContainText('BACnet device instance numbers')
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('p')
  const dialog = page.getByRole('dialog', { name: 'Publish revision' })
  await expect(dialog.getByLabel('Revision comment')).toHaveValue('First publication')
  await dialog.getByLabel('Revision comment').fill('Reviewed in queue')
  await dialog.getByRole('button', { name: 'Publish revision' }).click()
  await expect(page.getByTestId('review-progress')).toContainText('Draft 1 of 1')
  await expect(page.getByTestId('review-item')).toContainText('BACnet device instance numbers')
  await page.keyboard.press('p')
  await expect(dialog.getByLabel('Revision comment')).toHaveValue('Reviewed in queue')
  await dialog.getByRole('button', { name: 'Publish revision' }).click()
  await expect(page.getByText('No drafts to review')).toBeVisible()
  await expect(page.getByText('2 published in this session.')).toBeVisible()
})

test('review queue: H puts a draft on hold, the hold survives reload and can be released', async ({ page }) => {
  await createDraft(page)
  await page.goto('./#/library')
  await page.getByRole('button', { name: 'New requirement' }).first().click()
  const newReq = page.getByRole('dialog', { name: 'New requirement' })
  await newReq.getByLabel('Title').fill('Second draft')
  await newReq.getByLabel('Requirement text').fill('Controllers shall use NTP.')
  await newReq.getByRole('button', { name: 'Create draft' }).click()
  await expect(page).toHaveURL(/#\/requirement\//)

  await page.getByRole('link', { name: 'Review' }).click()
  const lists = page.getByTestId('review-lists')
  await expect(page.getByTestId('review-progress')).toContainText('Draft 1 of 2')
  await page.keyboard.press('h')
  await expect(page.getByTestId('review-progress')).toContainText('Draft 1 of 1')
  await expect(page.getByTestId('review-item')).toContainText('Second draft')
  await expect(lists.getByRole('button', { name: 'On hold (1)' })).toBeVisible()
  await page.reload()
  await lists.getByRole('button', { name: 'On hold (1)' }).click()
  await expect(page.getByTestId('review-item')).toContainText('BACnet device instance numbers')
  await expect(page.getByTestId('review-progress')).toContainText('On hold')
  await page.getByRole('button', { name: /Release from hold/ }).click()
  await expect(page.getByText('Nothing on hold')).toBeVisible()
  await lists.getByRole('button', { name: 'To review (2)' }).click()
  await expect(page.getByTestId('review-progress')).toContainText('Draft 1 of 2')
})

test('paste from Excel: HTML and TSV keep exact strings, overwrites need confirmation and undo restores', async ({ page, baseURL }) => {
  const problems = await watch(page, new URL(baseURL!).origin)
  await createDraft(page)
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const cell = (r: number, c: number) => page.getByLabel('Row ' + r + ', column ' + c, { exact: true })
  const paste = (selector: string, data: Record<string, string>) => page.locator(selector).evaluate((el, d) => {
    const dt = new DataTransfer()
    for (const [k, v] of Object.entries(d)) dt.setData(k, v)
    el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }))
  }, data)
  await button('Add table').click()
  await page.getByLabel('Table name').fill('Points')
  await page.getByRole('radio', { name: 'Normative' }).check()

  // New table from Excel HTML with the first row as headings
  const rows = [['ID', 'Value', 'Text', 'Note'], ['001', '12,5', 'ÆØÅ', ''], ['002', '1,250', 'a<br>b', ''], ['003', '01/02/2026', '001.360.01', '']]
  const html = `<table>${rows.map(r => `<tr>${r.map(v => `<td>${v}</td>`).join('')}</tr>`).join('')}</table>`
  await button('Paste from Excel').click()
  await paste('[data-testid="paste-target"]', { 'text/html': html, 'text/plain': 'ignored' })
  await expect(page.getByTestId('paste-summary')).toContainText('4 rows × 4 columns')
  await page.getByLabel('First row contains column headings').check()
  await button('Insert').click()
  await expect(page.getByLabel('Column heading 1')).toHaveValue('ID')
  await expect(cell(1, 2)).toHaveValue('12,5')
  await expect(cell(2, 3)).toHaveValue('a\nb')
  await expect(cell(3, 2)).toHaveValue('01/02/2026')
  await expect(cell(3, 3)).toHaveValue('001.360.01')

  // TSV pasted on an interior cell: extends both dimensions, flags overwrites, cancel changes nothing
  await cell(3, 4).focus()
  await paste('[aria-label="Row 3, column 4"]', { 'text/plain': '"x\ny"\t""\r\n\t12.00\r\n' })
  const dialog = page.getByTestId('paste-dialog')
  await expect(page.getByTestId('paste-summary')).toContainText('grows by 1 rows and 1 columns')
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click()
  await expect(dialog).toHaveCount(0)
  await expect(cell(4, 1)).toHaveCount(0)
  await cell(3, 4).fill('keep')
  await paste('[aria-label="Row 3, column 4"]', { 'text/plain': '"x\ny"\t""\r\n\t12.00\r\n' })
  await expect(page.getByTestId('paste-dialog').locator('[data-overwrite]')).toHaveCount(1)
  await expect(button('Insert')).toBeDisabled()
  await page.getByTestId('paste-ack-overwrite').check()
  await button('Insert').click()
  await expect(cell(3, 4)).toHaveValue('x\ny')
  await expect(cell(4, 5)).toHaveValue('12.00')
  await button('Undo paste').click()
  await expect(cell(3, 4)).toHaveValue('keep')
  await expect(cell(4, 1)).toHaveCount(0)
  await expect(cell(1, 5)).toHaveCount(0)

  // A single value pastes into the field as ordinary text
  await cell(1, 4).fill('')
  await cell(1, 4).focus()
  await page.keyboard.insertText('12,5')
  await expect(cell(1, 4)).toHaveValue('12,5')
  expect(problems).toEqual([])
})
