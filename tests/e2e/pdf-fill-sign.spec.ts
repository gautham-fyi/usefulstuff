import { expect, test } from '@playwright/test'
import { expectStatusOk, fixturePath, openTool } from './helpers'

test('PDF fill & sign loads form fixture and downloads', async ({ page }) => {
  await openTool(page, 'pdf-fill-sign')
  await expect(page.locator('.panel-title', { hasText: 'PDF fill & sign' })).toBeVisible()

  await page
    .locator('input[type="file"][accept*="pdf"]')
    .setInputFiles(fixturePath('pdf-fill-sign/form-fixture.pdf'))

  await expectStatusOk(page, /field/)
  await expect(page.locator('.pdf-fields input, .pdf-fields select')).not.toHaveCount(0)
  await expect(page.locator('.pdf-preview-canvas')).toBeVisible()

  await page
    .locator('input[type="file"][accept*="image"]')
    .setInputFiles(fixturePath('pdf-fill-sign/signature.png'))

  // Wait for upload + preview refresh to finish (avoids clicking a detached canvas)
  await expect(page.locator('.status[data-state="busy"]')).toHaveCount(0, { timeout: 20_000 })
  await expect(page.locator('.pdf-preview-canvas')).toBeVisible()

  await page.getByRole('button', { name: /Place signature/i }).click()
  await expect(page.getByRole('button', { name: /Click the page/i })).toBeVisible()
  await expect(page.locator('.pdf-preview-canvas')).toHaveCSS('cursor', 'crosshair')

  const canvas = page.locator('.pdf-preview-canvas')
  const box = await canvas.boundingBox()
  expect(box).toBeTruthy()
  await canvas.click({
    position: { x: box!.width * 0.35, y: box!.height * 0.72 },
  })

  const stamp = page.locator('.pdf-sig-stamp')
  await expect(stamp).toHaveCount(1)
  await expect(stamp).toHaveClass(/is-selected/)
  await expect(stamp).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')

  const beforeResize = await stamp.boundingBox()
  expect(beforeResize).toBeTruthy()
  const handle = page.locator('.pdf-sig-handle[data-handle="se"]')
  await expect(handle).toBeVisible()
  const handleBox = await handle.boundingBox()
  expect(handleBox).toBeTruthy()
  await page.mouse.move(handleBox!.x + handleBox!.width / 2, handleBox!.y + handleBox!.height / 2)
  await page.mouse.down()
  await page.mouse.move(handleBox!.x + 56, handleBox!.y + 24, { steps: 5 })
  await page.mouse.up()
  const afterResize = await stamp.boundingBox()
  expect(afterResize).toBeTruthy()
  expect(afterResize!.width).toBeGreaterThan(beforeResize!.width + 8)

  const stampBox = await stamp.boundingBox()
  expect(stampBox).toBeTruthy()
  await page.mouse.move(stampBox!.x + stampBox!.width / 2, stampBox!.y + stampBox!.height / 2)
  await page.mouse.down()
  await page.mouse.move(stampBox!.x + 40, stampBox!.y - 30, { steps: 5 })
  await page.mouse.up()
  await expectStatusOk(page, /Moved signature|stamp/)

  const downloadPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: /Download PDF/i }).click()
  const download = await downloadPromise
  expect(download.suggestedFilename()).toBe('filled-signed.pdf')
})

test('PDF fill & sign handles plain PDF', async ({ page }) => {
  await openTool(page, 'pdf-fill-sign')
  await expect(page.locator('.panel-title', { hasText: 'PDF fill & sign' })).toBeVisible()
  await page
    .locator('input[type="file"][accept*="pdf"]')
    .setInputFiles(fixturePath('pdf-fill-sign/plain.pdf'))
  await expectStatusOk(page, /no form fields/)
  await expect(page.getByText(/No fillable AcroForm fields/i)).toBeVisible()
})
