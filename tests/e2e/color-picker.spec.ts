import { expect, test } from '@playwright/test'
import { expectStatusOk, fixturePath, openTool } from './helpers'
import { readFileSync } from 'node:fs'

test('Color from image samples a pixel', async ({ page }) => {
  await openTool(page, 'color-picker')
  await expect(page.locator('.panel-title', { hasText: 'Color from image' })).toBeVisible()

  await page
    .locator('input[type="file"][accept*="image"]')
    .setInputFiles(fixturePath('image-format/sample.png'))

  await expect(page.locator('canvas.color-picker-canvas')).toBeVisible()
  await page.locator('canvas.color-picker-canvas').click({ position: { x: 20, y: 20 } })

  await expectStatusOk(page, /Sampled #/)
  await expect(page.locator('.field', { hasText: 'HEX' }).locator('input')).toHaveValue(/^#[0-9a-f]{6}$/i)
  await expect(page.getByRole('button', { name: 'Copy color' })).toBeEnabled()
})

test('Color from image accepts clipboard paste', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await openTool(page, 'color-picker')

  const png = readFileSync(fixturePath('image-to-favicon/logo.png'))
  await page.evaluate(async (b64) => {
    const binary = atob(b64)
    const bytes = new Uint8Array(binary.length)
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
    const blob = new Blob([bytes], { type: 'image/png' })
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
  }, png.toString('base64'))

  await page.getByRole('button', { name: 'Paste image' }).click()
  await expect(page.locator('canvas.color-picker-canvas')).toBeVisible({ timeout: 10_000 })
  await expect(page.locator('.status[data-state="ok"]')).toContainText(/clipboard-image|logo/i)
})
