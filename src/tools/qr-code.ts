import QRCode from 'qrcode'
import { downloadBlob, el, field, panel } from '../lib/dom'

export function mountQrCode(root: HTMLElement) {
  const input = el('textarea', {
    class: 'input',
    rows: '4',
    placeholder: 'https://example.com or any text…',
    spellcheck: 'false',
  }) as HTMLTextAreaElement

  const size = el('input', {
    class: 'input',
    type: 'number',
    min: '128',
    max: '1024',
    step: '32',
    value: '320',
  }) as HTMLInputElement

  const ecc = el('select', { class: 'input' }, [
    el('option', { value: 'M', text: 'M — medium (default)' }),
    el('option', { value: 'L', text: 'L — low' }),
    el('option', { value: 'Q', text: 'Q — quartile' }),
    el('option', { value: 'H', text: 'H — high' }),
  ]) as HTMLSelectElement

  const canvas = el('canvas', {
    class: 'qr-canvas',
    width: '320',
    height: '320',
  }) as HTMLCanvasElement

  const preview = el('div', { class: 'qr-preview' }, [canvas])
  const status = el('p', { class: 'status', text: 'Type something to generate a QR code.' })

  const pngBtn = el('button', {
    class: 'btn',
    type: 'button',
    text: 'Download PNG',
    disabled: true,
  }) as HTMLButtonElement
  const svgBtn = el('button', {
    class: 'btn btn-secondary',
    type: 'button',
    text: 'Download SVG',
    disabled: true,
  }) as HTMLButtonElement

  let lastSvg = ''
  let busy = false

  const run = async () => {
    const text = input.value
    if (!text.trim()) {
      const ctx = canvas.getContext('2d')
      ctx?.clearRect(0, 0, canvas.width, canvas.height)
      lastSvg = ''
      pngBtn.disabled = true
      svgBtn.disabled = true
      status.textContent = 'Type something to generate a QR code.'
      status.dataset.state = 'idle'
      return
    }

    if (busy) return
    busy = true
    try {
      const px = Math.min(1024, Math.max(128, Number(size.value) || 320))
      size.value = String(px)
      const level = ecc.value as 'L' | 'M' | 'Q' | 'H'

      canvas.width = px
      canvas.height = px
      await QRCode.toCanvas(canvas, text, {
        errorCorrectionLevel: level,
        margin: 2,
        width: px,
        color: { dark: '#141413', light: '#ffffff' },
      })
      lastSvg = await QRCode.toString(text, {
        type: 'svg',
        errorCorrectionLevel: level,
        margin: 2,
        color: { dark: '#141413', light: '#ffffff' },
      })
      pngBtn.disabled = false
      svgBtn.disabled = false
      status.textContent = `QR ready — ${px}×${px}, ECC ${level}.`
      status.dataset.state = 'ok'
    } catch (error) {
      lastSvg = ''
      pngBtn.disabled = true
      svgBtn.disabled = true
      status.textContent = error instanceof Error ? error.message : 'Could not generate QR.'
      status.dataset.state = 'error'
    } finally {
      busy = false
    }
  }

  let timer = 0
  const schedule = () => {
    window.clearTimeout(timer)
    timer = window.setTimeout(() => void run(), 120)
  }

  input.addEventListener('input', schedule)
  size.addEventListener('change', () => void run())
  ecc.addEventListener('change', () => void run())

  pngBtn.addEventListener('click', () => {
    canvas.toBlob((blob) => {
      if (blob) downloadBlob(blob, 'qr-code.png')
    }, 'image/png')
  })

  svgBtn.addEventListener('click', () => {
    if (!lastSvg) return
    downloadBlob(new Blob([lastSvg], { type: 'image/svg+xml' }), 'qr-code.svg')
  })

  root.append(
    panel('QR code', [
      el('p', {
        class: 'lede',
        text: 'Turn any URL or text into a downloadable QR code. Generated entirely in your browser.',
      }),
      field('Content', input),
      el('div', { class: 'grid-2' }, [
        field('Size (px)', size),
        field('Error correction', ecc),
      ]),
      preview,
      el('div', { class: 'actions' }, [pngBtn, svgBtn]),
      status,
    ]),
  )
}
