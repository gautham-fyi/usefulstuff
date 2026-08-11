#!/usr/bin/env node
/**
 * Renders public/favicon.svg into PNG / ICO / Apple touch assets.
 * Run: node scripts/generate-icons.mjs
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const publicDir = join(root, 'public')
const svgPath = join(publicDir, 'favicon.svg')

const PNG_SIZES = [16, 32, 48, 180, 192, 512]

/** Build a multi-size ICO using PNG-compressed images (Vista+). */
function buildIco(pngs) {
  const count = pngs.length
  const headerSize = 6
  const entrySize = 16
  const dataOffset0 = headerSize + entrySize * count

  let offset = dataOffset0
  const offsets = []
  for (const png of pngs) {
    offsets.push(offset)
    offset += png.data.byteLength
  }

  const out = new Uint8Array(offset)
  const view = new DataView(out.buffer)
  view.setUint16(0, 0, true)
  view.setUint16(2, 1, true)
  view.setUint16(4, count, true)

  pngs.forEach((png, i) => {
    const entry = headerSize + i * entrySize
    const dim = png.size >= 256 ? 0 : png.size
    out[entry] = dim
    out[entry + 1] = dim
    out[entry + 2] = 0
    out[entry + 3] = 0
    view.setUint16(entry + 4, 1, true)
    view.setUint16(entry + 6, 32, true)
    view.setUint32(entry + 8, png.data.byteLength, true)
    view.setUint32(entry + 12, offsets[i], true)
    out.set(png.data, offsets[i])
  })

  return out
}

async function main() {
  const svg = await readFile(svgPath, 'utf8')
  await mkdir(publicDir, { recursive: true })

  const browser = await chromium.launch()
  const page = await browser.newPage()

  const pngBySize = new Map()

  for (const size of PNG_SIZES) {
    await page.setViewportSize({ width: size, height: size })
    await page.setContent(
      `<!doctype html><html><head><style>
        html,body{margin:0;width:${size}px;height:${size}px;background:transparent}
        img{display:block;width:${size}px;height:${size}px}
      </style></head><body>
        <img src="data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}" alt="" />
      </body></html>`,
      { waitUntil: 'load' },
    )
    const buf = await page.locator('img').screenshot({ omitBackground: true, type: 'png' })
    pngBySize.set(size, buf)
  }

  await browser.close()

  const writePng = async (name, size) => {
    const file = join(publicDir, name)
    await writeFile(file, pngBySize.get(size))
    console.log('wrote', name)
  }

  await writePng('favicon-16x16.png', 16)
  await writePng('favicon-32x32.png', 32)
  await writePng('favicon-48x48.png', 48)
  await writePng('apple-touch-icon.png', 180)
  await writePng('android-chrome-192x192.png', 192)
  await writePng('android-chrome-512x512.png', 512)

  // Maskable: pad the mark into the Android safe zone (~80% of canvas).
  const maskable = await (async () => {
    const browser2 = await chromium.launch()
    const page2 = await browser2.newPage()
    const size = 512
    const pad = Math.round(size * 0.1)
    const inner = size - pad * 2
    await page2.setViewportSize({ width: size, height: size })
    await page2.setContent(
      `<!doctype html><html><head><style>
        html,body{margin:0;width:${size}px;height:${size}px;background:#141413}
        .wrap{display:grid;place-items:center;width:${size}px;height:${size}px}
        img{display:block;width:${inner}px;height:${inner}px;border-radius:${Math.round(inner * 0.22)}px}
      </style></head><body>
        <div class="wrap">
          <img src="data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}" alt="" />
        </div>
      </body></html>`,
      { waitUntil: 'load' },
    )
    const buf = await page2.screenshot({ type: 'png' })
    await browser2.close()
    return buf
  })()
  await writeFile(join(publicDir, 'maskable-icon-512x512.png'), maskable)
  console.log('wrote maskable-icon-512x512.png')

  const ico = buildIco([
    { size: 16, data: pngBySize.get(16) },
    { size: 32, data: pngBySize.get(32) },
    { size: 48, data: pngBySize.get(48) },
  ])
  await writeFile(join(publicDir, 'favicon.ico'), ico)
  console.log('wrote favicon.ico')
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
