import { downloadBlob, el, field, panel } from '../lib/dom'

export function mountImageCompress(root: HTMLElement) {
  const fileInput = el('input', {
    class: 'input',
    type: 'file',
    accept: 'image/*',
  }) as HTMLInputElement

  const qualityInput = el('input', {
    class: 'input',
    type: 'range',
    min: '0.05',
    max: '1',
    step: '0.05',
    value: '0.8',
  }) as HTMLInputElement

  const maxWidthInput = el('input', {
    class: 'input',
    type: 'number',
    min: '1',
    value: '1600',
  }) as HTMLInputElement

  const qualityLabel = el('span', { class: 'field-hint', text: 'Quality: 80%' })
  const status = el('p', { class: 'status', text: 'Choose an image to compress.' })
  const preview = el('div', { class: 'compare' })

  let currentFile: File | null = null
  let objectUrls: string[] = []
  let busy = false
  let rerunTimer = 0

  const revokeUrls = () => {
    for (const url of objectUrls) URL.revokeObjectURL(url)
    objectUrls = []
  }

  const formatBytes = (n: number) => {
    if (n < 1024) return `${n} B`
    if (n < 1024 ** 2) return `${(n / 1024).toFixed(1)} KB`
    return `${(n / 1024 ** 2).toFixed(2)} MB`
  }

  const compress = async (file: File) => {
    if (busy) {
      // Queue another pass with the latest slider values once free
      window.clearTimeout(rerunTimer)
      rerunTimer = window.setTimeout(() => {
        if (currentFile) void compress(currentFile)
      }, 80)
      return
    }

    busy = true
    revokeUrls()
    preview.replaceChildren()
    status.textContent = 'Compressing…'
    status.dataset.state = 'busy'

    try {
      const bitmap = await createImageBitmap(file)
      const maxW = Math.max(1, Number(maxWidthInput.value) || 1600)
      const scale = Math.min(1, maxW / bitmap.width)
      const width = Math.round(bitmap.width * scale)
      const height = Math.round(bitmap.height * scale)

      const canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height
      const ctx = canvas.getContext('2d')
      if (!ctx) throw new Error('Canvas unsupported.')

      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, 0, width, height)
      ctx.drawImage(bitmap, 0, 0, width, height)
      bitmap.close()

      const quality = Math.min(1, Math.max(0.05, Number(qualityInput.value) || 0.8))
      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
          (b) => (b ? resolve(b) : reject(new Error('Encode failed.'))),
          'image/jpeg',
          quality,
        )
      })

      if (blob.type && blob.type !== 'image/jpeg') {
        throw new Error('Browser could not encode JPEG.')
      }

      const beforeUrl = URL.createObjectURL(file)
      const afterUrl = URL.createObjectURL(blob)
      objectUrls.push(beforeUrl, afterUrl)
      const saved = 1 - blob.size / file.size
      const savedLabel =
        saved >= 0
          ? `Saved ~${Math.round(saved * 100)}%`
          : `Grew ~${Math.round(Math.abs(saved) * 100)}%`

      const dl = el('button', {
        class: 'btn',
        type: 'button',
        text: 'Download JPEG',
      }) as HTMLButtonElement
      dl.addEventListener('click', () => {
        const base = file.name.replace(/\.[^.]+$/, '') || 'image'
        downloadBlob(blob, `${base}-q${Math.round(quality * 100)}.jpg`)
      })

      preview.append(
        el('figure', {}, [
          el('img', { src: beforeUrl, alt: 'Original' }),
          el('figcaption', { text: `Original · ${formatBytes(file.size)}` }),
        ]),
        el('figure', {}, [
          el('img', { src: afterUrl, alt: 'Compressed' }),
          el('figcaption', {
            text: `JPEG q${Math.round(quality * 100)} · ${formatBytes(blob.size)} · ${width}×${height}`,
          }),
        ]),
        dl,
      )

      status.textContent = `${savedLabel} · ${formatBytes(file.size)} → ${formatBytes(blob.size)} at q${Math.round(quality * 100)}`
      status.dataset.state = 'ok'
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Compression failed.'
      status.textContent = message
      status.dataset.state = 'error'
    } finally {
      busy = false
    }
  }

  const scheduleCompress = () => {
    if (!currentFile) return
    window.clearTimeout(rerunTimer)
    rerunTimer = window.setTimeout(() => {
      if (currentFile) void compress(currentFile)
    }, 120)
  }

  qualityInput.addEventListener('input', () => {
    qualityLabel.textContent = `Quality: ${Math.round(Number(qualityInput.value) * 100)}%`
    scheduleCompress()
  })

  maxWidthInput.addEventListener('input', scheduleCompress)
  maxWidthInput.addEventListener('change', scheduleCompress)

  fileInput.addEventListener('change', () => {
    currentFile = fileInput.files?.[0] ?? null
    if (currentFile) void compress(currentFile)
  })

  root.append(
    panel('Image compress', [
      el('p', {
        class: 'lede',
        text: 'Resize and recompress images to JPEG in your browser. Drag the quality slider to live-update size.',
      }),
      field('Image', fileInput),
      el('div', { class: 'grid-2' }, [
        field('Max width (px)', maxWidthInput),
        el('label', { class: 'field' }, [
          el('span', { class: 'field-label', text: 'JPEG quality' }),
          qualityInput,
          qualityLabel,
        ]),
      ]),
      status,
      preview,
    ]),
  )

  return () => {
    window.clearTimeout(rerunTimer)
    revokeUrls()
  }
}
