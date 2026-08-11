import { downloadBlob, el, field, panel } from '../lib/dom'

type TargetFormat = {
  mime: string
  ext: string
  label: string
  lossy: boolean
  kind: 'canvas' | 'svg'
}

const FORMATS: TargetFormat[] = [
  { mime: 'image/png', ext: 'png', label: 'PNG', lossy: false, kind: 'canvas' },
  { mime: 'image/jpeg', ext: 'jpg', label: 'JPEG', lossy: true, kind: 'canvas' },
  { mime: 'image/webp', ext: 'webp', label: 'WebP', lossy: true, kind: 'canvas' },
  { mime: 'image/avif', ext: 'avif', label: 'AVIF', lossy: true, kind: 'canvas' },
  { mime: 'image/svg+xml', ext: 'svg', label: 'SVG', lossy: false, kind: 'svg' },
]

function formatBytes(n: number) {
  if (n < 1024) return `${n} B`
  if (n < 1024 ** 2) return `${(n / 1024).toFixed(1)} KB`
  return `${(n / 1024 ** 2).toFixed(2)} MB`
}

/** Browsers silently fall back to PNG — verify the returned type. */
async function canvasCanEncode(mime: string): Promise<boolean> {
  const canvas = document.createElement('canvas')
  canvas.width = 1
  canvas.height = 1
  const ctx = canvas.getContext('2d')
  if (!ctx) return false
  ctx.fillStyle = '#000'
  ctx.fillRect(0, 0, 1, 1)

  const blob = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob(resolve, mime, 0.8)
  })
  return Boolean(blob && blob.type === mime)
}

async function decodeToBitmap(file: File): Promise<ImageBitmap> {
  try {
    return await createImageBitmap(file)
  } catch {
    // SVG and some formats need an <img> decode path
    const url = URL.createObjectURL(file)
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const elImg = new Image()
        elImg.onload = () => resolve(elImg)
        elImg.onerror = () => reject(new Error('Could not decode this image.'))
        elImg.src = url
      })
      return await createImageBitmap(img)
    } finally {
      URL.revokeObjectURL(url)
    }
  }
}

function rasterToSvgBlob(canvas: HTMLCanvasElement, mimeHint: string): Blob {
  // Embed the raster as a PNG data URL inside a simple SVG wrapper.
  // True vectorization isn’t possible client-side without a heavy ML/tracer lib.
  const dataUrl = canvas.toDataURL(mimeHint === 'image/jpeg' ? 'image/jpeg' : 'image/png')
  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${canvas.width}" height="${canvas.height}" viewBox="0 0 ${canvas.width} ${canvas.height}">
  <image href="${dataUrl}" width="${canvas.width}" height="${canvas.height}" />
</svg>
`
  return new Blob([svg], { type: 'image/svg+xml' })
}

async function encodeCanvas(
  canvas: HTMLCanvasElement,
  format: TargetFormat,
  quality: number,
): Promise<Blob> {
  if (format.kind === 'svg') {
    return rasterToSvgBlob(canvas, 'image/png')
  }

  const blob = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob(resolve, format.mime, format.lossy ? quality : undefined)
  })

  if (!blob) throw new Error(`Failed to encode ${format.label}.`)
  if (blob.type && blob.type !== format.mime) {
    throw new Error(
      `${format.label} encoding isn’t supported in this browser (got ${blob.type || 'unknown'}).`,
    )
  }
  return blob
}

export function mountImageFormat(root: HTMLElement) {
  const fileInput = el('input', {
    class: 'input',
    type: 'file',
    accept: 'image/*,.svg,.avif,.webp,.gif,.bmp,.ico',
  }) as HTMLInputElement

  const formatSelect = el('select', { class: 'input' }, [
    el('option', { value: '', text: 'Detecting browser support…', disabled: true, selected: true }),
  ]) as HTMLSelectElement

  const qualityInput = el('input', {
    class: 'input',
    type: 'range',
    min: '0.1',
    max: '1',
    step: '0.05',
    value: '0.92',
  }) as HTMLInputElement

  const qualityLabel = el('span', { class: 'field-hint', text: 'Quality: 92%' })
  const qualityField = el('label', { class: 'field' }, [
    el('span', { class: 'field-label', text: 'Quality' }),
    qualityInput,
    qualityLabel,
  ])

  const status = el('p', {
    class: 'status',
    text: 'Checking which formats this browser can encode…',
  })
  const supportNote = el('p', { class: 'field-hint', text: '' })
  const preview = el('div', { class: 'compare' })

  let supported: TargetFormat[] = []
  let objectUrls: string[] = []
  let currentFile: File | null = null

  const revokeUrls = () => {
    for (const url of objectUrls) URL.revokeObjectURL(url)
    objectUrls = []
  }

  const selectedFormat = () =>
    supported.find((f) => f.mime === formatSelect.value) ?? supported[0]

  const syncQualityVisibility = () => {
    const format = selectedFormat()
    qualityField.hidden = !format?.lossy
  }

  qualityInput.addEventListener('input', () => {
    qualityLabel.textContent = `Quality: ${Math.round(Number(qualityInput.value) * 100)}%`
  })

  const convert = async (file: File) => {
    const format = selectedFormat()
    if (!format) return

    revokeUrls()
    preview.replaceChildren()
    status.textContent = 'Converting…'
    status.dataset.state = 'busy'

    try {
      const bitmap = await decodeToBitmap(file)
      const width = bitmap.width
      const height = bitmap.height
      const canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height
      const ctx = canvas.getContext('2d')
      if (!ctx) throw new Error('Canvas unsupported.')

      if (format.mime === 'image/jpeg') {
        ctx.fillStyle = '#ffffff'
        ctx.fillRect(0, 0, width, height)
      }

      ctx.drawImage(bitmap, 0, 0)
      bitmap.close()

      const quality = Number(qualityInput.value)
      const blob = await encodeCanvas(canvas, format, quality)

      const beforeUrl = URL.createObjectURL(file)
      const afterUrl = URL.createObjectURL(blob)
      objectUrls.push(beforeUrl, afterUrl)

      const dl = el('button', {
        class: 'btn',
        type: 'button',
        text: `Download ${format.label}`,
      }) as HTMLButtonElement
      dl.addEventListener('click', () => {
        const base = file.name.replace(/\.[^.]+$/, '') || 'image'
        downloadBlob(blob, `${base}.${format.ext}`)
      })

      const afterCaption =
        format.kind === 'svg'
          ? `${format.label} wrapper · ${width}×${height} · ${formatBytes(blob.size)}`
          : `${format.label} · ${width}×${height} · ${formatBytes(blob.size)}`

      preview.append(
        el('figure', {}, [
          el('img', { src: beforeUrl, alt: 'Original' }),
          el('figcaption', {
            text: `Original · ${file.type || file.name.split('.').pop() || 'unknown'} · ${formatBytes(file.size)}`,
          }),
        ]),
        el('figure', {}, [
          el('img', { src: afterUrl, alt: 'Converted' }),
          el('figcaption', { text: afterCaption }),
        ]),
        dl,
      )

      status.textContent =
        format.kind === 'svg'
          ? 'Exported as SVG with an embedded raster image (not a traced vector).'
          : `Converted to ${format.label} locally.`
      status.dataset.state = 'ok'
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Conversion failed.'
      status.textContent = message
      status.dataset.state = 'error'
    }
  }

  const initFormats = async () => {
    const available: TargetFormat[] = []
    const missing: string[] = []

    for (const format of FORMATS) {
      if (format.kind === 'svg') {
        available.push(format)
        continue
      }
      if (await canvasCanEncode(format.mime)) {
        available.push(format)
      } else {
        missing.push(format.label)
      }
    }

    supported = available
    formatSelect.replaceChildren(
      ...available.map((f, i) =>
        el('option', {
          value: f.mime,
          text: f.label,
          ...(i === 0 ? { selected: true } : {}),
        }),
      ),
    )

    supportNote.textContent = missing.length
      ? `This browser can’t encode: ${missing.join(', ')}. Inputs like GIF, BMP, ICO, and SVG still work when converting to a supported output.`
      : 'Inputs: PNG, JPEG, WebP, AVIF, GIF, BMP, ICO, SVG. SVG export embeds the image (raster-in-SVG), not a vector trace.'

    status.textContent = available.length
      ? 'Choose an image to convert.'
      : 'This browser can’t encode any supported formats.'
    status.dataset.state = 'idle'
    syncQualityVisibility()
  }

  fileInput.addEventListener('change', () => {
    currentFile = fileInput.files?.[0] ?? null
    if (currentFile) void convert(currentFile)
  })

  formatSelect.addEventListener('change', () => {
    syncQualityVisibility()
    if (currentFile) void convert(currentFile)
  })

  qualityInput.addEventListener('change', () => {
    if (currentFile && selectedFormat()?.lossy) void convert(currentFile)
  })

  root.append(
    panel('Image format converter', [
      el('p', {
        class: 'lede',
        text: 'Convert images between PNG, JPEG, WebP, AVIF, and SVG in your browser. Transparent backgrounds become white when exporting JPEG.',
      }),
      field('Image', fileInput),
      el('div', { class: 'grid-2' }, [
        field('Output format', formatSelect),
        qualityField,
      ]),
      status,
      supportNote,
      preview,
    ]),
  )

  void initFormats()

  return () => revokeUrls()
}
