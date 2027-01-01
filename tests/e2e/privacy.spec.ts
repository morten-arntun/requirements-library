import { expect, test } from '@playwright/test'

test('Settings › Personvern og lagring explains local storage, no telemetry and the URL import', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('reqlib.language', 'nb-NO'))
  await page.goto('./#/settings')
  await page.getByRole('tab', { name: 'Personvern og lagring' }).click()
  const panel = page.getByTestId('privacy-settings')
  await expect(panel).toContainText('Ingen telemetri')
  await expect(panel).toContainText('Bruk bare kilder du stoler på')
  await expect(panel.getByRole('row')).toHaveCount(9)
})
