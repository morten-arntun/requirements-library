import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'

/** Settings › Library › Linked library file, with a simulated File System Access API. */
const fixture = readFileSync(join(import.meta.dirname, '..', 'fixtures', 'valid', 'backup-full.json'), 'utf8')

test('link an existing file, load it, and write the library back when the file is emptied elsewhere', async ({ page }) => {
  await page.addInitScript((initial) => {
    localStorage.setItem('reqlib.language', 'en')
    const disk = { text: initial, modified: 1000 }
    ;(window as unknown as { __disk: typeof disk }).__disk = disk
    const handle = {
      name: 'bibliotek.json',
      kind: 'file',
      getFile: async () => new File([disk.text], 'bibliotek.json', { lastModified: disk.modified }),
      createWritable: async () => {
        let buf = ''
        return {
          write: async (s: string) => void (buf += s),
          close: async () => {
            disk.text = buf
            disk.modified += 1
          },
        }
      },
      queryPermission: async () => 'granted',
      requestPermission: async () => 'granted',
    }
    Object.assign(window, { showOpenFilePicker: async () => [handle], showSaveFilePicker: async () => handle })
  }, fixture)

  await page.goto('./#/settings')
  await page.getByRole('tab', { name: 'Library' }).click()
  const panel = page.getByTestId('linked-file')
  await panel.getByRole('button', { name: 'Link existing file…' }).click()
  await expect(panel.getByTestId('linked-status')).toContainText('In sync')

  await page.goto('./#/library')
  await expect(
    page
      .getByRole('link')
      .filter({ hasText: /-\d{4}/ })
      .first(),
  ).toBeVisible()

  // Emptied elsewhere: the next check fills the file again.
  await page.evaluate(() => {
    const d = (window as unknown as { __disk: { text: string; modified: number } }).__disk
    d.text = ''
    d.modified = 5000
    window.dispatchEvent(new Event('focus'))
  })
  await expect.poll(() => page.evaluate(() => (window as unknown as { __disk: { text: string } }).__disk.text.length)).toBeGreaterThan(1000)
  await expect(page.getByTestId('linked-banner')).toHaveCount(0)
})
