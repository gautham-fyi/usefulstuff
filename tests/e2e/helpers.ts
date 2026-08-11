import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, type Page } from '@playwright/test'

const repoRoot = join(fileURLToPath(new URL('.', import.meta.url)), '../..')

export function fixturePath(...parts: string[]) {
  return join(repoRoot, 'test', ...parts)
}

export function readFixture(...parts: string[]) {
  return readFileSync(fixturePath(...parts), 'utf8')
}

export async function openTool(page: Page, id: string) {
  await page.goto(`/${id}`)
  await expect(page.locator('main.site-main .panel')).toBeVisible()
}

export async function expectStatusOk(page: Page, partial?: string | RegExp) {
  const status = page.locator('.status[data-state="ok"]')
  await expect(status).toBeVisible()
  if (partial) await expect(status).toContainText(partial)
}
