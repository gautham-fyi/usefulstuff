import { expect, test } from '@playwright/test'
import { expectStatusOk, openTool } from './helpers'

test('UUID / ID generates values', async ({ page }) => {
  await openTool(page, 'uuid')
  await expect(page.locator('.panel-title', { hasText: 'UUID / ID' })).toBeVisible()
  const output = page.locator('textarea.input').first()
  await expect(output).not.toHaveValue('')
  const first = await output.inputValue()
  expect(first.split('\n').length).toBeGreaterThanOrEqual(1)
  await page.getByRole('button', { name: 'Generate' }).click()
  await expectStatusOk(page, /Generated/)
})

test('Hash digests text', async ({ page }) => {
  await openTool(page, 'hash')
  await page.locator('textarea.input').fill('hello')
  await expectStatusOk(page, /SHA-256/)
  const digest = page.locator('input.input.mono[readonly]')
  await expect(digest).toHaveValue(
    '2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824',
  )
})

test('QR code renders from text', async ({ page }) => {
  await openTool(page, 'qr-code')
  await page.locator('textarea.input').fill('https://example.com')
  await expectStatusOk(page, /QR ready/)
  await expect(page.locator('canvas.qr-canvas')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Download PNG' })).toBeEnabled()
})

test('Timestamp converts unix seconds', async ({ page }) => {
  await openTool(page, 'timestamp')
  await page.locator('.field', { hasText: 'Input' }).locator('input').fill('1710000000')
  await expectStatusOk(page, /Converted/)
  await expect(page.locator('.field', { hasText: 'ISO UTC' }).locator('input')).toHaveValue(
    /2024-03-09T/,
  )
})

test('OpenSSL keygen produces hex key', async ({ page }) => {
  await openTool(page, 'keygen')
  await expect(page.locator('.panel-title', { hasText: 'OpenSSL keygen' })).toBeVisible()
  await expectStatusOk(page, /32-byte/)
  const key = page.locator('.field', { hasText: 'Key' }).locator('textarea')
  await expect(key).toHaveValue(/^[0-9a-f]{64}$/)
  await expect(page.locator('.field', { hasText: 'Equivalent openssl' }).locator('input')).toHaveValue(
    'openssl rand -hex 32',
  )
})
