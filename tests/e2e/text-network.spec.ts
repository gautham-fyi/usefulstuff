import { expect, test } from '@playwright/test'
import { expectStatusOk, openTool, readFixture } from './helpers'

test('Base64 encodes and decodes fixtures', async ({ page }) => {
  await openTool(page, 'base64')
  const plain = readFixture('base64/plain.txt').trimEnd()
  const encoded = readFixture('base64/encoded.txt').trim()

  const mode = page.locator('select.input')
  const input = page.locator('textarea').nth(0)
  const output = page.locator('textarea').nth(1)

  await mode.selectOption('encode')
  await input.fill(plain)
  await expectStatusOk(page, /Converted/)
  await expect(output).not.toHaveValue('')

  await mode.selectOption('decode')
  await input.fill(encoded)
  await expectStatusOk(page, /Converted/)
  await expect(output).toHaveValue(/Useful Stuff base64 fixture/)
})

test('JSON format pretty/minify and invalid path', async ({ page }) => {
  await openTool(page, 'json-format')
  const messy = readFixture('json-format/messy.json')
  const invalid = readFixture('json-format/invalid.json')
  const input = page.locator('textarea').nth(0)
  const output = page.locator('textarea').nth(1)

  await input.fill(messy)
  await page.getByRole('button', { name: 'Pretty' }).click()
  await expectStatusOk(page, /Formatted/)
  await expect(output).toHaveValue(/"name": "usefulstuff"/)

  await page.getByRole('button', { name: 'Minify' }).click()
  await expectStatusOk(page, /Minified/)
  await expect(output).toHaveValue(/^{"name":"usefulstuff"/)

  await input.fill(invalid)
  await page.getByRole('button', { name: 'Pretty' }).click()
  await expect(page.locator('.status[data-state="error"]')).toBeVisible()
})

test('Speed test UI is ready', async ({ page }) => {
  await openTool(page, 'speed-test')
  await expect(page.getByRole('button', { name: /Start test/i })).toBeVisible()
  await expect(page.locator('.speed-card')).toHaveCount(3)
})

test('Speed test runs against Cloudflare', async ({ page }) => {
  test.setTimeout(120_000)
  await openTool(page, 'speed-test')
  await page.getByRole('button', { name: /Start test/i }).click()
  await expect(page.locator('.status[data-state="ok"]')).toContainText(/Done/i, {
    timeout: 90_000,
  })
  const values = page.locator('.speed-value')
  await expect(values.nth(0)).not.toHaveText('—')
  await expect(values.nth(1)).not.toHaveText('—')
  await expect(values.nth(2)).not.toHaveText('—')
})
