import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'

const distAssets = join(import.meta.dirname, '..', '..', 'dist', 'assets')

test('app loads without console errors, CSP violations or foreign requests', async ({ page, baseURL }) => {
  const appOrigin = new URL(baseURL!).origin
  const consoleErrors: string[] = []
  const foreignRequests: string[] = []

  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text())
  })
  page.on('pageerror', (err) => consoleErrors.push(`pageerror: ${err.message}`))
  page.on('request', (req) => {
    const url = req.url()
    if (url.startsWith('data:') || url.startsWith('blob:')) return
    if (new URL(url).origin !== appOrigin) foreignRequests.push(url)
  })

  // Record CSP violations before any app script runs
  await page.addInitScript(() => {
    const w = window as unknown as { __cspViolations: string[] }
    w.__cspViolations = []
    document.addEventListener('securitypolicyviolation', (e) => {
      w.__cspViolations.push(`${e.violatedDirective}: ${e.blockedURI}`)
    })
  })

  await page.goto('./')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await expect(page.getByRole('heading', { level: 1 })).not.toBeEmpty()
  await expect(page).toHaveTitle(/\S/)
  await page.waitForLoadState('networkidle')

  // The CSP meta tag must actually be in the served page
  const csp = await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute('content')
  expect(csp).toContain("script-src 'self'")
  expect(csp).not.toContain('unsafe-eval')

  const violations = await page.evaluate(() => (window as unknown as { __cspViolations: string[] }).__cspViolations)
  expect(violations, 'CSP violations').toEqual([])
  expect(consoleErrors, 'console errors').toEqual([])
  expect(foreignRequests, 'requests to other origins').toEqual([])
})

test('built JavaScript contains no eval or new Function', () => {
  const files = readdirSync(distAssets).filter((f) => f.endsWith('.js'))
  expect(files.length).toBeGreaterThan(0)
  for (const f of files) {
    const js = readFileSync(join(distAssets, f), 'utf8')
    expect(js, f).not.toMatch(/new Function\s*\(/)
    expect(js, f).not.toMatch(/\beval\s*\(/)
  }
})
