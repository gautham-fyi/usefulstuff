import { expect, test } from '@playwright/test'

test('home lists every tool card', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Useful Stuff' })).toBeVisible()
  const cards = page.locator('button.tool-card')
  await expect(cards).toHaveCount(14)

  for (const name of [
    'Drive → CDN',
    'PDF fill & sign',
    'Image format',
    'Image → favicon',
    'Image compress',
    'Color from image',
    'QR code',
    'Speed test',
    'UUID / ID',
    'OpenSSL keygen',
    'Hash',
    'Timestamp',
    'Base64',
    'JSON format',
  ]) {
    await expect(page.locator('button.tool-card .tool-name', { hasText: name })).toBeVisible()
  }
})

test('tool card navigates by path and updates tab title', async ({ page }) => {
  await page.goto('/')
  await expect(page).toHaveTitle('Useful Stuff')
  await page.locator('button.tool-card').filter({ has: page.locator('.tool-name', { hasText: /^Base64$/ }) }).click()
  await expect(page).toHaveURL(/\/base64\/?$/)
  await expect(page).toHaveTitle('Base64 · Useful Stuff')
  await expect(page.locator('.panel-title', { hasText: 'Base64' })).toBeVisible()

  const description = page.locator('meta[name="description"]')
  await expect(description).toHaveAttribute(
    'content',
    /Encode and decode Base64 strings/i,
  )
})

test('legacy hash links redirect to path routes', async ({ page }) => {
  await page.goto('/#/uuid')
  await expect(page).toHaveURL(/\/uuid\/?$/)
  await expect(page).toHaveTitle(/UUID \/ ID · Useful Stuff/)
  await expect(page.locator('.panel-title', { hasText: 'UUID / ID' })).toBeVisible()
})

test('search filters tool cards', async ({ page }) => {
  await page.goto('/')
  const search = page.getByRole('searchbox', { name: 'Search tools' })
  // "base64" also hits OpenSSL keygen (blurb mentions −base64)
  await search.fill('base64')
  await expect(page.locator('button.tool-card')).toHaveCount(2)
  await expect(page.locator('button.tool-card .tool-name', { hasText: /^Base64$/ })).toBeVisible()
  await expect(page.locator('button.tool-card .tool-name', { hasText: /OpenSSL keygen/ })).toBeVisible()

  await search.fill('pretty-print')
  await expect(page.locator('button.tool-card')).toHaveCount(1)
  await expect(page.locator('button.tool-card .tool-name', { hasText: 'JSON format' })).toBeVisible()

  await search.fill('zzzz-no-match')
  await expect(page.locator('button.tool-card')).toHaveCount(0)
  await expect(page.getByText('No tools match that search.')).toBeVisible()
})
