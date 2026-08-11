import { expect, test } from '@playwright/test'
import { expectStatusOk, fixturePath, openTool } from './helpers'

test('Image format converts PNG to JPEG', async ({ page }) => {
  await openTool(page, 'image-format')
  await page.locator('input[type="file"]').setInputFiles(fixturePath('image-format/sample.png'))
  await page.locator('select.input').selectOption('image/jpeg')
  await expectStatusOk(page, /Converted to JPEG/)
  await expect(page.getByRole('button', { name: /Download JPEG/i })).toBeVisible()
})

test('Image format accepts SVG input', async ({ page }) => {
  await openTool(page, 'image-format')
  await page.locator('input[type="file"]').setInputFiles(fixturePath('image-format/sample.svg'))
  await page.locator('select.input').selectOption('image/png')
  await expectStatusOk(page, /Converted to PNG/)
})

test('Image compress live-updates with quality', async ({ page }) => {
  await openTool(page, 'image-compress')
  await page.locator('input[type="file"]').setInputFiles(fixturePath('image-compress/large-photo.jpg'))
  await expectStatusOk(page, /→/)
  const status = page.locator('.status[data-state="ok"]')
  const before = await status.textContent()
  await page.locator('input[type="range"]').fill('0.2')
  await expect
    .poll(async () => status.textContent(), { timeout: 10_000 })
    .not.toBe(before)
  await expect(status).toContainText(/q20/)
})

test('Image → favicon builds pack', async ({ page }) => {
  await openTool(page, 'image-to-favicon')
  await page.locator('input[type="file"]').setInputFiles(fixturePath('image-to-favicon/logo.png'))
  await expectStatusOk(page, /Ready/)
  await expect(page.locator('.gallery-item')).toHaveCount(6)
  const downloadPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: /Download favicon\.ico/i }).click()
  const download = await downloadPromise
  expect(download.suggestedFilename()).toBe('favicon.ico')
})
