import { expect, test } from '@playwright/test'
import { expectStatusOk, openTool, readFixture } from './helpers'

test('Drive → CDN converts share links', async ({ page }) => {
  await openTool(page, 'drive-link')
  const sample = readFixture('drive-link/sample-links.txt')
  const link = sample
    .split('\n')
    .map((l) => l.trim())
    .find((l) => l.startsWith('https://drive.google.com/file/'))
  expect(link).toBeTruthy()

  const input = page.locator('input[placeholder*="Drive"]')
  await input.fill(link!)
  await expectStatusOk(page, /File ID:/)
  await expect(page.locator('.result-card')).toHaveCount(5)
  await expect(page.locator('.result-card input').first()).toHaveValue(/export=download/)
})
