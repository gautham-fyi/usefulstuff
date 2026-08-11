import { copyText, downloadBlob, el, field, flash, panel } from '../lib/dom'
import { buildIco } from '../lib/ico'

type FaviconAsset = {
  name: string
  label: string
  size: number
  blob: Blob
  url: string
}

const PNG_SIZES = [
  { name: 'favicon-16x16.png', label: '16×16 PNG', size: 16 },
  { name: 'favicon-32x32.png', label: '32×32 PNG', size: 32 },
  { name: 'favicon-48x48.png', label: '48×48 PNG', size: 48 },
  { name: 'apple-touch-icon.png', label: '180×180 Apple', size: 180 },
  { name: 'android-chrome-192x192.png', label: '192×192 Android', size: 192 },
  { name: 'android-chrome-512x512.png', label: '512×512 Android', size: 512 },
] as const

const ICO_SIZES = [16, 32, 48] as const

async function decodeToBitmap(file: File): Promise<ImageBitmap> {
  try {
    return await createImageBitmap(file)
  } catch {
    const url = URL.createObjectURL(file)
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const image = new Image()
        image.onload = () => resolve(image)
        image.onerror = () => reject(new Error('Could not decode this image.'))
        image.src = url
      })
      return await createImageBitmap(img)
    } finally {
      URL.revokeObjectURL(url)
    }
  }
}

function drawSquare(
  source: ImageBitmap,
  size: number,
  mode: 'cover' | 'contain',
  background: string,
): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas unsupported.')

  ctx.clearRect(0, 0, size, size)
  if (background !== 'transparent') {
    ctx.fillStyle = background
    ctx.fillRect(0, 0, size, size)
  }

  const scale =
    mode === 'cover'
      ? Math.max(size / source.width, size / source.height)
      : Math.min(size / source.width, size / source.height)

  const w = source.width * scale
  const h = source.height * scale
  const x = (size - w) / 2
  const y = (size - h) / 2
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(source, x, y, w, h)
  return canvas
}

function canvasToPng(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('Failed to encode PNG.'))),
      'image/png',
    )
  })
}

function htmlSnippet(): string {
  return `<link rel="icon" href="/favicon.ico" sizes="any" />
<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32x32.png" />
<link rel="icon" type="image/png" sizes="16x16" href="/favicon-16x16.png" />
<link rel="apple-touch-icon" href="/apple-touch-icon.png" />`
}

export function mountImageToFavicon(root: HTMLElement) {
  const fileInput = el('input', {
    class: 'input',
    type: 'file',
    accept: 'image/*,.svg,.webp,.avif',
  }) as HTMLInputElement

  const fitSelect = el('select', { class: 'input' }, [
    el('option', { value: 'cover', text: 'Cover (crop to fill)' }),
    el('option', { value: 'contain', text: 'Contain (fit inside)' }),
  ]) as HTMLSelectElement

  const bgSelect = el('select', { class: 'input' }, [
    el('option', { value: 'transparent', text: 'Transparent' }),
    el('option', { value: '#ffffff', text: 'White' }),
    el('option', { value: '#000000', text: 'Black' }),
    el('option', { value: '#3d3929', text: 'Brand dark' }),
  ]) as HTMLSelectElement

  const status = el('p', {
    class: 'status',
    text: 'Pick a square-ish logo or icon to generate favicon set.',
  })
  const gallery = el('div', { class: 'gallery' })
  const actions = el('div', { class: 'actions' })
  const snippetBox = el('textarea', {
    class: 'input mono',
    rows: '5',
    readonly: true,
    value: htmlSnippet(),
  }) as HTMLTextAreaElement

  let assets: FaviconAsset[] = []
  let icoBlob: Blob | null = null
  let source: ImageBitmap | null = null
  let busy = false

  const clearAssets = () => {
    for (const asset of assets) URL.revokeObjectURL(asset.url)
    assets = []
    icoBlob = null
    gallery.replaceChildren()
    actions.replaceChildren()
  }

  const setStatus = (text: string, state: 'idle' | 'ok' | 'error' | 'busy' = 'idle') => {
    status.textContent = text
    status.dataset.state = state
  }

  const renderResults = () => {
    gallery.replaceChildren()
    actions.replaceChildren()

    for (const asset of assets) {
      const btn = el('button', {
        class: 'btn btn-secondary',
        type: 'button',
        text: 'Download',
      }) as HTMLButtonElement
      btn.addEventListener('click', () => downloadBlob(asset.blob, asset.name))

      gallery.append(
        el('figure', { class: 'gallery-item favicon-preview' }, [
          el('div', { class: 'favicon-swatch' }, [
            el('img', {
              src: asset.url,
              alt: asset.label,
              width: String(asset.size),
              height: String(asset.size),
            }),
          ]),
          el('figcaption', {}, [
            el('span', { text: `${asset.label}` }),
            btn,
          ]),
        ]),
      )
    }

    if (icoBlob) {
      const icoBtn = el('button', {
        class: 'btn',
        type: 'button',
        text: 'Download favicon.ico',
      }) as HTMLButtonElement
      icoBtn.addEventListener('click', () => downloadBlob(icoBlob!, 'favicon.ico'))

      const allBtn = el('button', {
        class: 'btn btn-secondary',
        type: 'button',
        text: 'Download all PNGs',
      }) as HTMLButtonElement
      allBtn.addEventListener('click', async () => {
        for (const asset of assets) {
          downloadBlob(asset.blob, asset.name)
          await new Promise((r) => setTimeout(r, 100))
        }
      })

      const copyBtn = el('button', {
        class: 'btn btn-secondary',
        type: 'button',
        text: 'Copy HTML',
      }) as HTMLButtonElement
      copyBtn.addEventListener('click', async () => {
        if (await copyText(snippetBox.value)) flash(copyBtn)
      })

      actions.append(icoBtn, allBtn, copyBtn)
    }
  }

  const generate = async () => {
    if (!source || busy) return
    const bitmap = source
    busy = true
    clearAssets()
    setStatus('Generating favicon set…', 'busy')

    try {
      const mode = fitSelect.value === 'contain' ? 'contain' : 'cover'
      const background = bgSelect.value

      for (const spec of PNG_SIZES) {
        const canvas = drawSquare(bitmap, spec.size, mode, background)
        const blob = await canvasToPng(canvas)
        assets.push({
          name: spec.name,
          label: spec.label,
          size: spec.size,
          blob,
          url: URL.createObjectURL(blob),
        })
      }

      const icoParts = await Promise.all(
        ICO_SIZES.map(async (size) => {
          const canvas = drawSquare(bitmap, size, mode, background)
          return { size, blob: await canvasToPng(canvas) }
        }),
      )
      icoBlob = await buildIco(icoParts)

      setStatus(`Ready — ${assets.length} PNGs + favicon.ico (16/32/48).`, 'ok')
      renderResults()
    } catch (error) {
      clearAssets()
      setStatus(error instanceof Error ? error.message : 'Favicon generation failed.', 'error')
    } finally {
      busy = false
    }
  }

  fileInput.addEventListener('change', () => {
    const file = fileInput.files?.[0]
    if (!file) return
    void (async () => {
      source?.close()
      source = null
      clearAssets()
      setStatus('Loading image…', 'busy')
      try {
        source = await decodeToBitmap(file)
        await generate()
      } catch (error) {
        setStatus(error instanceof Error ? error.message : 'Could not load image.', 'error')
      }
    })()
  })

  fitSelect.addEventListener('change', () => void generate())
  bgSelect.addEventListener('change', () => void generate())

  root.append(
    panel('Image → favicon', [
      el('p', {
        class: 'lede',
        text: 'Turn any logo into a favicon pack: multi-size favicon.ico, PNGs for browsers, and an Apple touch icon — all in your browser.',
      }),
      field('Image', fileInput),
      el('div', { class: 'grid-2' }, [
        field('Fit', fitSelect, 'Cover crops edges; contain letterboxes.'),
        field('Background', bgSelect, 'Use a solid fill when the source isn’t square.'),
      ]),
      status,
      actions,
      gallery,
      field('HTML snippet', snippetBox),
    ]),
  )

  return () => {
    source?.close()
    clearAssets()
  }
}
