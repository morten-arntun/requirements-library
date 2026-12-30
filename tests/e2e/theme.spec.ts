import { test, expect } from '@playwright/test'

test('theme follows OS by default and can be overridden', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.goto('/#/settings')
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await page
    .getByRole('tab', { name: /Utseende|Appearance/ })
    .or(page.getByRole('button', { name: /Utseende|Appearance/ }))
    .first()
    .click()
  await page.getByLabel(/^(Lys|Light)$/).check()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
})
