import { copyText, el, field, flash, panel } from '../lib/dom'

type Rgba = { r: number; g: number; b: number; a: number }

function clamp(n: number, min: number, max: number) {
  return Math.min(max, Math.max(min, n))
}

function toHex({ r, g, b }: Rgba) {
  return `#${[r, g, b].map((c) => c.toString(16).padStart(2, '0')).join('')}`
}

function toRgb({ r, g, b, a }: Rgba) {
  if (a < 255) return `rgba(${r}, ${g}, ${b}, ${(a / 255).toFixed(3).replace(/0+$/, '').replace(/\.$/, '')})`
  return `rgb(${r}, ${g}, ${b})`
}

function toHsl({ r, g, b }: Rgba) {
  const rn = r / 255
  const gn = g / 255
  const bn = b / 255
  const max = Math.max(rn, gn, bn)
  const min = Math.min(rn, gn, bn)
  const l = (max + min) / 2
  let h = 0
  let s = 0
  if (max !== min) {
    const d = max - min
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
    switch (max) {
      case rn:
        h = ((gn - bn) / d + (gn < bn ? 6 : 0)) / 6
        break
      case gn:
        h = ((bn - rn) / d + 2) / 6
        break
      default:
        h = ((rn - gn) / d + 4) / 6
    }
  }
  return `hsl(${Math.round(h * 360)}, ${Math.round(s * 100)}%, ${Math.round(l * 100)}%)`
}

async function blobToImageData(blob: Blob, maxEdge = 1600): Promise<{
  canvas: HTMLCanvasElement
  imageData: ImageData
  name: string
}> {
  const bitmap = await createImageBitmap(blob)
  const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height))
  const w = Math.max(1, Math.round(bitmap.width * scale))
  const h = Math.max(1, Math.round(bitmap.height * scale))
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) throw new Error('Canvas unsupported.')
  ctx.drawImage(bitmap, 0, 0, w, h)
  bitmap.close()
  return {
    canvas,
    imageData: ctx.getImageData(0, 0, w, h),
    name: blob instanceof File ? blob.name : 'clipboard-image',
  }
}

async function readClipboardImage(): Promise<Blob | null> {
  if (!navigator.clipboard?.read) return null
  try {
    const items = await navigator.clipboard.read()
    for (const item of items) {
      const type = item.types.find((t) => t.startsWith('image/'))
      if (type) return await item.getType(type)
    }
  } catch {
    return null
  }
  return null
}

export function mountColorPicker(root: HTMLElement) {
  const fileInput = el('input', {
    class: 'input',
    type: 'file',
    accept: 'image/*,.png,.jpg,.jpeg,.webp,.gif,.bmp,.avif',
  }) as HTMLInputElement

  const pasteBtn = el('button', {
    class: 'btn',
    type: 'button',
    text: 'Paste image',
  }) as HTMLButtonElement

  const format = el('select', { class: 'input' }, [
    el('option', { value: 'hex', text: 'HEX' }),
    el('option', { value: 'rgb', text: 'RGB' }),
    el('option', { value: 'hsl', text: 'HSL' }),
  ]) as HTMLSelectElement

  const stage = el('div', {
    class: 'color-picker-stage',
    tabindex: '0',
    role: 'img',
    'aria-label': 'Click image to sample a color. Paste with ⌘V / Ctrl+V.',
  })
  const display = el('canvas', { class: 'color-picker-canvas' }) as HTMLCanvasElement
  stage.append(display)

  const swatch = el('div', { class: 'color-swatch' })
  const hexOut = el('input', {
    class: 'input mono',
    type: 'text',
    readonly: true,
    placeholder: '#000000',
  }) as HTMLInputElement
  const rgbOut = el('input', {
    class: 'input mono',
    type: 'text',
    readonly: true,
    placeholder: 'rgb(0, 0, 0)',
  }) as HTMLInputElement
  const hslOut = el('input', {
    class: 'input mono',
    type: 'text',
    readonly: true,
    placeholder: 'hsl(0, 0%, 0%)',
  }) as HTMLInputElement

  const copyBtn = el('button', {
    class: 'btn',
    type: 'button',
    text: 'Copy color',
    disabled: true,
  }) as HTMLButtonElement

  const palette = el('div', { class: 'color-palette', role: 'list' })
  const status = el('p', {
    class: 'status',
    text: 'Drop, choose, or paste (⌘V / Ctrl+V) an image, then click to sample.',
  })

  let imageData: ImageData | null = null
  let history: Rgba[] = []
  let current: Rgba | null = null

  const formatColor = (c: Rgba) => {
    if (format.value === 'rgb') return toRgb(c)
    if (format.value === 'hsl') return toHsl(c)
    return toHex(c)
  }

  const setCurrent = (c: Rgba, pushHistory: boolean) => {
    current = c
    const hex = toHex(c)
    hexOut.value = hex
    rgbOut.value = toRgb(c)
    hslOut.value = toHsl(c)
    swatch.style.background = hex
    copyBtn.disabled = false
    if (pushHistory) {
      history = [c, ...history.filter((h) => toHex(h) !== hex)].slice(0, 12)
      paintPalette()
    }
    status.textContent = `Sampled ${hex}`
    status.dataset.state = 'ok'
  }

  const paintPalette = () => {
    palette.replaceChildren(
      ...history.map((c) => {
        const hex = toHex(c)
        const chip = el('button', {
          class: 'color-chip',
          type: 'button',
          title: hex,
          role: 'listitem',
          'aria-label': `Select ${hex}`,
        }) as HTMLButtonElement
        chip.style.background = hex
        chip.addEventListener('click', async () => {
          setCurrent(c, false)
          if (await copyText(formatColor(c))) flash(chip, '✓')
        })
        return chip
      }),
    )
  }

  const loadBlob = async (blob: Blob) => {
    try {
      status.textContent = 'Loading image…'
      status.dataset.state = 'busy'
      const loaded = await blobToImageData(blob)
      imageData = loaded.imageData
      display.width = loaded.canvas.width
      display.height = loaded.canvas.height
      const ctx = display.getContext('2d')
      ctx?.drawImage(loaded.canvas, 0, 0)
      stage.classList.add('has-image')
      status.textContent = `${loaded.name} · ${loaded.canvas.width}×${loaded.canvas.height} — click to sample, paste another anytime.`
      status.dataset.state = 'ok'
      stage.focus()
    } catch (error) {
      imageData = null
      status.textContent = error instanceof Error ? error.message : 'Could not load image.'
      status.dataset.state = 'error'
    }
  }

  const sampleAtClient = (clientX: number, clientY: number) => {
    if (!imageData) return
    const rect = display.getBoundingClientRect()
    if (rect.width === 0 || rect.height === 0) return
    const x = clamp(Math.floor(((clientX - rect.left) / rect.width) * display.width), 0, display.width - 1)
    const y = clamp(Math.floor(((clientY - rect.top) / rect.height) * display.height), 0, display.height - 1)
    const i = (y * imageData.width + x) * 4
    const c: Rgba = {
      r: imageData.data[i]!,
      g: imageData.data[i + 1]!,
      b: imageData.data[i + 2]!,
      a: imageData.data[i + 3]!,
    }
    setCurrent(c, true)
  }

  const tryPaste = async () => {
    const blob = await readClipboardImage()
    if (!blob) {
      status.textContent =
        'No image on the clipboard (or permission denied). Copy an image, then Paste / ⌘V.'
      status.dataset.state = 'error'
      return
    }
    await loadBlob(blob)
  }

  const onPaste = (event: ClipboardEvent) => {
    const items = event.clipboardData?.items
    if (!items) return
    for (const item of items) {
      if (item.type.startsWith('image/')) {
        const file = item.getAsFile()
        if (file) {
          event.preventDefault()
          void loadBlob(file)
        }
        return
      }
    }
  }

  fileInput.addEventListener('change', () => {
    const file = fileInput.files?.[0]
    if (file) void loadBlob(file)
  })

  pasteBtn.addEventListener('click', () => void tryPaste())

  stage.addEventListener('click', (event) => {
    sampleAtClient(event.clientX, event.clientY)
  })

  stage.addEventListener('dragover', (event) => {
    event.preventDefault()
    stage.classList.add('is-dragover')
  })
  stage.addEventListener('dragleave', () => stage.classList.remove('is-dragover'))
  stage.addEventListener('drop', (event) => {
    event.preventDefault()
    stage.classList.remove('is-dragover')
    const file = event.dataTransfer?.files?.[0]
    if (file?.type.startsWith('image/')) void loadBlob(file)
  })

  copyBtn.addEventListener('click', async () => {
    if (!current) return
    if (await copyText(formatColor(current))) flash(copyBtn)
  })

  window.addEventListener('paste', onPaste)

  root.append(
    panel('Color from image', [
      el('p', {
        class: 'lede',
        text: 'Sample colors from any image. Paste from the clipboard, drop a file, or click the canvas.',
      }),
      field('Image file', fileInput),
      el('div', { class: 'actions' }, [pasteBtn]),
      stage,
      el('div', { class: 'color-readout' }, [
        swatch,
        el('div', { class: 'color-values' }, [
          field('HEX', hexOut),
          field('RGB', rgbOut),
          field('HSL', hslOut),
        ]),
      ]),
      el('div', { class: 'grid-2' }, [
        field('Copy as', format),
        el('div', { class: 'field' }, [
          el('span', { class: 'field-label', text: '\u00a0' }),
          copyBtn,
        ]),
      ]),
      el('p', { class: 'field-label', text: 'Recent samples' }),
      palette,
      status,
    ]),
  )

  return () => window.removeEventListener('paste', onPaste)
}
