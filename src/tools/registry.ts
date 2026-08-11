import type { Tool } from './types'
import { mountDriveLink } from './drive-link'
import { mountImageCompress } from './image-compress'
import { mountImageFormat } from './image-format'
import { mountImageToFavicon } from './image-to-favicon'
import { mountBase64 } from './base64'
import { mountJsonFormat } from './json-format'
import { mountSpeedTest } from './speed-test'
import { mountUuid } from './uuid'
import { mountHash } from './hash'
import { mountTimestamp } from './timestamp'
import { mountKeygen } from './keygen'
import { mountColorPicker } from './color-picker'

export const tools: Tool[] = [
  {
    id: 'drive-link',
    name: 'Drive → CDN',
    blurb: 'Convert Google Drive share links into direct, embed, and CDN URLs.',
    tag: 'Links',
    mount: mountDriveLink,
  },
  {
    id: 'pdf-fill-sign',
    name: 'PDF fill & sign',
    blurb: 'Fill PDF form fields and stamp a drawn or uploaded signature.',
    tag: 'Files',
    mount: (root) => {
      let cleanup: void | (() => void)
      let cancelled = false
      const host = document.createElement('div')
      const loading = document.createElement('p')
      loading.className = 'status'
      loading.dataset.state = 'busy'
      loading.textContent = 'Loading PDF tools…'
      host.append(loading)
      root.append(host)

      void import('./pdf-fill-sign').then(({ mountPdfFillSign }) => {
        if (cancelled) return
        host.replaceChildren()
        cleanup = mountPdfFillSign(host)
      })

      return () => {
        cancelled = true
        if (typeof cleanup === 'function') cleanup()
      }
    },
  },
  {
    id: 'image-format',
    name: 'Image format',
    blurb: 'Convert images between PNG, JPEG, WebP, AVIF, and SVG in the browser.',
    tag: 'Files',
    mount: mountImageFormat,
  },
  {
    id: 'image-to-favicon',
    name: 'Image → favicon',
    blurb: 'Generate favicon.ico plus PNG sizes and an Apple touch icon from any image.',
    tag: 'Files',
    mount: mountImageToFavicon,
  },
  {
    id: 'image-compress',
    name: 'Image compress',
    blurb: 'Resize and recompress images to a smaller JPEG before you upload elsewhere.',
    tag: 'Files',
    mount: mountImageCompress,
  },
  {
    id: 'color-picker',
    name: 'Color from image',
    blurb: 'Sample HEX/RGB/HSL from an image — paste from clipboard or click the canvas.',
    tag: 'Files',
    mount: mountColorPicker,
  },
  {
    id: 'qr-code',
    name: 'QR code',
    blurb: 'Turn any URL or text into a downloadable PNG/SVG QR code.',
    tag: 'Files',
    mount: (root) => {
      let cleanup: void | (() => void)
      let cancelled = false
      const host = document.createElement('div')
      const loading = document.createElement('p')
      loading.className = 'status'
      loading.dataset.state = 'busy'
      loading.textContent = 'Loading QR engine…'
      host.append(loading)
      root.append(host)

      void import('./qr-code').then(({ mountQrCode }) => {
        if (cancelled) return
        host.replaceChildren()
        cleanup = mountQrCode(host)
      })

      return () => {
        cancelled = true
        if (typeof cleanup === 'function') cleanup()
      }
    },
  },
  {
    id: 'speed-test',
    name: 'Speed test',
    blurb: 'Measure ping, download, and upload against Cloudflare’s edge.',
    tag: 'Network',
    mount: mountSpeedTest,
  },
  {
    id: 'uuid',
    name: 'UUID / ID',
    blurb: 'Generate UUID v4/v7, Nano ID, or ULID batches locally.',
    tag: 'Text',
    mount: mountUuid,
  },
  {
    id: 'keygen',
    name: 'OpenSSL keygen',
    blurb: 'Cryptographically secure random keys like openssl rand −hex / −base64.',
    tag: 'Text',
    mount: mountKeygen,
  },
  {
    id: 'hash',
    name: 'Hash',
    blurb: 'SHA digests of text or files via Web Crypto.',
    tag: 'Text',
    mount: mountHash,
  },
  {
    id: 'timestamp',
    name: 'Timestamp',
    blurb: 'Convert Unix timestamps ↔ ISO dates with a live clock.',
    tag: 'Text',
    mount: mountTimestamp,
  },
  {
    id: 'base64',
    name: 'Base64',
    blurb: 'Encode and decode Base64 strings with no network round trip.',
    tag: 'Text',
    mount: mountBase64,
  },
  {
    id: 'json-format',
    name: 'JSON format',
    blurb: 'Pretty-print or minify JSON payloads locally.',
    tag: 'Text',
    mount: mountJsonFormat,
  },
]

export function getTool(id: string | null | undefined) {
  if (!id) return undefined
  return tools.find((tool) => tool.id === id)
}
