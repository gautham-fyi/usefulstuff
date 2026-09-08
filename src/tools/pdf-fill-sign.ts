import { PDFCheckBox, PDFDocument, PDFDropdown, PDFTextField } from 'pdf-lib'
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs'
import pdfWorker from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'
import { downloadBlob, el, field, panel } from '../lib/dom'
import { knockoutPaperFromContext } from '../lib/signature-image'
import {
  clampStamp,
  MIN_STAMP_WIDTH,
  resizeStamp,
  type ResizeHandle,
} from '../lib/stamp-geometry'

const STAMP_HANDLES: ResizeHandle[] = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w']

function applyStampLayout(
  node: HTMLElement,
  placement: { x: number; y: number; width: number; height: number },
  scale: number,
  pdfPageHeight: number,
) {
  node.style.width = `${placement.width * scale}px`
  node.style.height = `${placement.height * scale}px`
  node.style.left = `${placement.x * scale}px`
  node.style.top = `${(pdfPageHeight - placement.y - placement.height) * scale}px`
}

function encodeTransparentSignature(source: HTMLCanvasElement): Promise<{
  bytes: Uint8Array
  blob: Blob
  width: number
  height: number
}> {
  const canvas = document.createElement('canvas')
  canvas.width = source.width
  canvas.height = source.height
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return Promise.reject(new Error('Canvas unsupported.'))
  ctx.drawImage(source, 0, 0)
  knockoutPaperFromContext(ctx, canvas.width, canvas.height)
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error('Encode failed.'))
        return
      }
      void blob.arrayBuffer().then((buf) =>
        resolve({
          bytes: new Uint8Array(buf),
          blob,
          width: canvas.width,
          height: canvas.height,
        }),
      )
    }, 'image/png')
  })
}

pdfjs.GlobalWorkerOptions.workerSrc = pdfWorker

type FormValue =
  | { kind: 'text'; name: string; value: string }
  | { kind: 'checkbox'; name: string; checked: boolean }
  | { kind: 'dropdown'; name: string; value: string; options: string[] }

type Placement = {
  id: string
  pageIndex: number
  /** PDF coords: bottom-left of signature image */
  x: number
  y: number
  width: number
  height: number
}

const PREVIEW_SCALE = 1.25

async function renderPageBase(
  data: Uint8Array,
  pageIndex: number,
): Promise<{ canvas: HTMLCanvasElement; pageWidth: number; pageHeight: number }> {
  const pdf = await pdfjs.getDocument({ data: data.slice() }).promise
  const page = await pdf.getPage(pageIndex + 1)
  const viewport = page.getViewport({ scale: PREVIEW_SCALE })
  const canvas = document.createElement('canvas')
  canvas.width = Math.floor(viewport.width)
  canvas.height = Math.floor(viewport.height)
  canvas.className = 'pdf-preview-canvas'
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas unsupported.')

  await page.render({ canvas, canvasContext: ctx, viewport }).promise

  return {
    canvas,
    pageWidth: viewport.width / PREVIEW_SCALE,
    pageHeight: viewport.height / PREVIEW_SCALE,
  }
}

function newPlacementId() {
  return `sig-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

function readFormFields(pdfDoc: PDFDocument): FormValue[] {
  const form = pdfDoc.getForm()
  const values: FormValue[] = []

  for (const field of form.getFields()) {
    const name = field.getName()
    try {
      if (field instanceof PDFTextField) {
        values.push({ kind: 'text', name, value: field.getText() ?? '' })
      } else if (field instanceof PDFCheckBox) {
        values.push({ kind: 'checkbox', name, checked: field.isChecked() })
      } else if (field instanceof PDFDropdown) {
        const selected = field.getSelected()
        values.push({
          kind: 'dropdown',
          name,
          value: selected[0] ?? '',
          options: field.getOptions(),
        })
      }
    } catch {
      // Skip unsupported/broken fields
    }
  }

  return values
}

async function buildOutput(
  source: Uint8Array,
  formValues: FormValue[],
  signaturePng: Uint8Array | null,
  placements: Placement[],
  flatten: boolean,
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.load(source)
  const form = pdfDoc.getForm()

  for (const item of formValues) {
    try {
      if (item.kind === 'text') {
        form.getTextField(item.name).setText(item.value)
      } else if (item.kind === 'checkbox') {
        const box = form.getCheckBox(item.name)
        if (item.checked) box.check()
        else box.uncheck()
      } else if (item.kind === 'dropdown' && item.value) {
        form.getDropdown(item.name).select(item.value)
      }
    } catch {
      // Field may not exist / wrong type
    }
  }

  if (signaturePng && placements.length) {
    const image = await pdfDoc.embedPng(signaturePng)
    for (const p of placements) {
      const page = pdfDoc.getPage(p.pageIndex)
      page.drawImage(image, {
        x: p.x,
        y: p.y,
        width: p.width,
        height: p.height,
      })
    }
  }

  if (flatten) {
    try {
      form.flatten()
    } catch {
      // Some forms can't flatten; still export filled values
    }
  }

  return pdfDoc.save()
}

export function mountPdfFillSign(root: HTMLElement) {
  const fileInput = el('input', {
    class: 'input',
    type: 'file',
    accept: 'application/pdf,.pdf',
  }) as HTMLInputElement

  const pageSelect = el('select', { class: 'input' }) as HTMLSelectElement
  const sigWidthInput = el('input', {
    class: 'input',
    type: 'number',
    min: String(MIN_STAMP_WIDTH),
    max: '600',
    value: '160',
  }) as HTMLInputElement

  const placeBtn = el('button', {
    class: 'btn btn-secondary',
    type: 'button',
    text: 'Place signature (click page)',
  }) as HTMLButtonElement

  const clearPlacesBtn = el('button', {
    class: 'btn btn-secondary',
    type: 'button',
    text: 'Clear stamps',
  }) as HTMLButtonElement

  const downloadBtn = el('button', {
    class: 'btn',
    type: 'button',
    text: 'Download PDF',
    disabled: true,
  }) as HTMLButtonElement

  const flattenCheck = el('input', {
    type: 'checkbox',
    id: 'pdf-flatten',
  }) as HTMLInputElement
  flattenCheck.checked = true

  const status = el('p', {
    class: 'status',
    text: 'Upload a PDF to fill form fields and stamp a signature.',
  })
  const fieldsHost = el('div', { class: 'pdf-fields' })
  const previewHost = el('div', { class: 'pdf-preview-host' })
  const sigPad = el('canvas', {
    class: 'sig-pad',
    width: '480',
    height: '160',
  }) as HTMLCanvasElement

  const sigFile = el('input', {
    class: 'input',
    type: 'file',
    accept: 'image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp',
  }) as HTMLInputElement

  let sourceBytes: Uint8Array | null = null
  let formValues: FormValue[] = []
  let placements: Placement[] = []
  let placing = false
  let pageIndex = 0
  let pageWidth = 0
  let pageHeight = 0
  let signaturePng: Uint8Array | null = null
  let signatureUrl: string | null = null
  let signatureAspect = sigPad.height / sigPad.width
  let drawing = false
  let selectedId: string | null = null
  let displayScale = 1
  let previewRo: ResizeObserver | null = null

  const setStatus = (text: string, state: 'idle' | 'ok' | 'error' | 'busy' = 'idle') => {
    status.textContent = text
    status.dataset.state = state
  }

  const sigCtx = sigPad.getContext('2d', { willReadFrequently: true })
  if (sigCtx) {
    sigCtx.clearRect(0, 0, sigPad.width, sigPad.height)
    sigCtx.strokeStyle = '#3d3929'
    sigCtx.lineWidth = 2.2
    sigCtx.lineCap = 'round'
    sigCtx.lineJoin = 'round'
  }

  const clearPad = () => {
    if (!sigCtx) return
    sigCtx.clearRect(0, 0, sigPad.width, sigPad.height)
  }

  const pointerPos = (e: PointerEvent) => {
    const rect = sigPad.getBoundingClientRect()
    return {
      x: ((e.clientX - rect.left) / rect.width) * sigPad.width,
      y: ((e.clientY - rect.top) / rect.height) * sigPad.height,
    }
  }

  sigPad.addEventListener('pointerdown', (e) => {
    if (!sigCtx) return
    drawing = true
    sigPad.setPointerCapture(e.pointerId)
    const { x, y } = pointerPos(e)
    sigCtx.beginPath()
    sigCtx.moveTo(x, y)
  })
  sigPad.addEventListener('pointermove', (e) => {
    if (!drawing || !sigCtx) return
    const { x, y } = pointerPos(e)
    sigCtx.lineTo(x, y)
    sigCtx.stroke()
  })
  const endDraw = () => {
    drawing = false
  }
  sigPad.addEventListener('pointerup', endDraw)
  sigPad.addEventListener('pointercancel', endDraw)

  const captureSignatureFromPad = async () => {
    const sample = sigCtx?.getImageData(0, 0, sigPad.width, sigPad.height)
    if (sample) {
      let ink = 0
      for (let i = 0; i < sample.data.length; i += 16) {
        const r = sample.data[i]!
        const g = sample.data[i + 1]!
        const b = sample.data[i + 2]!
        const a = sample.data[i + 3]!
        if (a > 40 && r + g + b < 720) ink++
      }
      if (ink < 8) throw new Error('Draw a signature on the pad first (or upload an image).')
    }
    const encoded = await encodeTransparentSignature(sigPad)
    signaturePng = encoded.bytes
    if (signatureUrl) URL.revokeObjectURL(signatureUrl)
    signatureUrl = URL.createObjectURL(encoded.blob)
    signatureAspect = sigPad.height / sigPad.width
  }

  const renderFieldsUi = () => {
    fieldsHost.replaceChildren()
    if (!formValues.length) {
      fieldsHost.append(
        el('p', {
          class: 'field-hint',
          text: 'No fillable AcroForm fields detected. You can still stamp a signature on the page.',
        }),
      )
      return
    }

    for (const item of formValues) {
      if (item.kind === 'text') {
        const input = el('input', {
          class: 'input',
          type: 'text',
          value: item.value,
        }) as HTMLInputElement
        input.addEventListener('input', () => {
          item.value = input.value
        })
        fieldsHost.append(field(item.name, input))
      } else if (item.kind === 'checkbox') {
        const input = el('input', { type: 'checkbox' }) as HTMLInputElement
        input.checked = item.checked
        input.addEventListener('change', () => {
          item.checked = input.checked
        })
        fieldsHost.append(
          el('label', { class: 'field field-inline' }, [
            el('span', { class: 'field-label', text: item.name }),
            input,
          ]),
        )
      } else if (item.kind === 'dropdown') {
        const select = el(
          'select',
          { class: 'input' },
          [
            el('option', { value: '', text: '—' }),
            ...item.options.map((opt) =>
              el('option', {
                value: opt,
                text: opt,
                ...(opt === item.value ? { selected: true } : {}),
              }),
            ),
          ],
        ) as HTMLSelectElement
        select.addEventListener('change', () => {
          item.value = select.value
        })
        fieldsHost.append(field(item.name, select))
      }
    }
  }

  const clampPlacement = (p: Placement) => {
    const next = clampStamp(p, pageWidth, pageHeight)
    p.x = next.x
    p.y = next.y
    p.width = next.width
    p.height = next.height
  }

  const paintSelection = () => {
    for (const node of previewHost.querySelectorAll('.pdf-sig-stamp')) {
      node.classList.toggle('is-selected', node.getAttribute('data-id') === selectedId)
    }
    const selected = placements.find((p) => p.id === selectedId)
    if (selected) sigWidthInput.value = String(Math.round(selected.width))
  }

  const layoutPlacedStamps = () => {
    const stage = previewHost.querySelector('.pdf-preview-stage')
    const canvas = stage?.querySelector('canvas')
    if (!stage || !canvas || !pageWidth) return
    displayScale = canvas.getBoundingClientRect().width / pageWidth
    for (const node of stage.querySelectorAll<HTMLElement>('.pdf-sig-stamp')) {
      const p = placements.find((pl) => pl.id === node.dataset.id)
      if (p) applyStampLayout(node, p, displayScale, pageHeight)
    }
  }

  const removePlacement = (id: string) => {
    placements = placements.filter((p) => p.id !== id)
    if (selectedId === id) selectedId = null
    previewHost.querySelector(`[data-id="${CSS.escape(id)}"]`)?.remove()
    paintSelection()
    setStatus('Signature stamp removed.', 'ok')
  }

  const mountStamp = (stage: HTMLElement, placement: Placement) => {
    if (!signatureUrl) return

    const stamp = el('div', {
      class: 'pdf-sig-stamp',
      'data-id': placement.id,
    })
    if (placement.id === selectedId) stamp.classList.add('is-selected')

    const img = el('img', {
      class: 'pdf-sig-stamp-img',
      src: signatureUrl,
      alt: 'Signature',
      draggable: 'false',
    }) as HTMLImageElement

    const removeBtn = el(
      'button',
      {
        class: 'pdf-sig-remove',
        type: 'button',
        'aria-label': 'Remove signature',
      },
      ['×'],
    ) as HTMLButtonElement

    stamp.append(img, removeBtn)
    for (const name of STAMP_HANDLES) {
      stamp.append(
        el('button', {
          class: 'pdf-sig-handle',
          type: 'button',
          tabindex: '-1',
          'data-handle': name,
          'aria-label': `Resize ${name}`,
        }),
      )
    }

    applyStampLayout(stamp, placement, displayScale, pageHeight)

    type Gesture =
      | {
          kind: 'move'
          pointerId: number
          startClientX: number
          startClientY: number
          originX: number
          originY: number
        }
      | {
          kind: 'resize'
          pointerId: number
          handle: ResizeHandle
          origin: { x: number; y: number; width: number; height: number }
        }

    let gesture: Gesture | null = null

    const pointerToPdf = (e: PointerEvent) => {
      const rect = stage.getBoundingClientRect()
      return {
        x: (e.clientX - rect.left) / displayScale,
        y: pageHeight - (e.clientY - rect.top) / displayScale,
      }
    }

    const selectThis = () => {
      selectedId = placement.id
      paintSelection()
    }

    const applyGesture = (e: PointerEvent) => {
      if (!gesture || e.pointerId !== gesture.pointerId) return
      if (gesture.kind === 'move') {
        const dx = (e.clientX - gesture.startClientX) / displayScale
        const dy = (e.clientY - gesture.startClientY) / displayScale
        placement.x = gesture.originX + dx
        placement.y = gesture.originY - dy
        clampPlacement(placement)
      } else {
        const pdf = pointerToPdf(e)
        const next = resizeStamp(
          gesture.origin,
          gesture.handle,
          pdf.x,
          pdf.y,
          pageWidth,
          pageHeight,
        )
        placement.x = next.x
        placement.y = next.y
        placement.width = next.width
        placement.height = next.height
        sigWidthInput.value = String(Math.round(placement.width))
      }
      applyStampLayout(stamp, placement, displayScale, pageHeight)
    }

    const stopGesture = (e: PointerEvent) => {
      if (!gesture || e.pointerId !== gesture.pointerId) return
      const kind = gesture.kind
      gesture = null
      stamp.classList.remove('is-dragging')
      window.removeEventListener('pointermove', applyGesture)
      window.removeEventListener('pointerup', stopGesture)
      window.removeEventListener('pointercancel', stopGesture)
      setStatus(
        kind === 'resize'
          ? `Resized signature on page ${pageIndex + 1}. Drag or resize anytime.`
          : `Moved signature on page ${pageIndex + 1}. Drag or resize anytime.`,
        'ok',
      )
    }

    const startGesture = (next: Gesture, target: HTMLElement, pointerId: number) => {
      gesture = next
      stamp.classList.add('is-dragging')
      target.setPointerCapture(pointerId)
      window.addEventListener('pointermove', applyGesture)
      window.addEventListener('pointerup', stopGesture)
      window.addEventListener('pointercancel', stopGesture)
    }

    stamp.addEventListener('pointerdown', (e) => {
      if (placing) return
      const target = e.target
      if (target instanceof HTMLElement && target.closest('.pdf-sig-remove')) return
      if (target instanceof HTMLElement && target.closest('.pdf-sig-handle')) return
      e.preventDefault()
      e.stopPropagation()
      selectThis()
      startGesture(
        {
          kind: 'move',
          pointerId: e.pointerId,
          startClientX: e.clientX,
          startClientY: e.clientY,
          originX: placement.x,
          originY: placement.y,
        },
        stamp,
        e.pointerId,
      )
      setStatus('Drag to move · corners and edges resize · Delete removes.', 'busy')
    })

    stamp.addEventListener('dblclick', (e) => {
      e.preventDefault()
      e.stopPropagation()
      removePlacement(placement.id)
    })

    removeBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault()
      e.stopPropagation()
    })
    removeBtn.addEventListener('click', (e) => {
      e.preventDefault()
      e.stopPropagation()
      removePlacement(placement.id)
    })

    for (const handle of stamp.querySelectorAll<HTMLButtonElement>('.pdf-sig-handle')) {
      handle.addEventListener('pointerdown', (e) => {
        if (placing) return
        e.preventDefault()
        e.stopPropagation()
        selectThis()
        const name = handle.dataset.handle as ResizeHandle | undefined
        if (!name) return
        startGesture(
          {
            kind: 'resize',
            pointerId: e.pointerId,
            handle: name,
            origin: {
              x: placement.x,
              y: placement.y,
              width: placement.width,
              height: placement.height,
            },
          },
          handle,
          e.pointerId,
        )
        setStatus('Drag to resize. Aspect ratio stays locked.', 'busy')
      })
    }

    stage.append(stamp)
  }

  const refreshPreview = async () => {
    if (!sourceBytes) return
    setStatus('Rendering page preview…', 'busy')
    try {
      previewRo?.disconnect()
      const { canvas, pageWidth: w, pageHeight: h } = await renderPageBase(sourceBytes, pageIndex)
      pageWidth = w
      pageHeight = h

      const stage = el('div', { class: 'pdf-preview-stage' })
      stage.append(canvas)
      previewHost.replaceChildren(stage)

      const syncStamps = () => {
        displayScale = canvas.getBoundingClientRect().width / pageWidth
        stage.querySelectorAll('.pdf-sig-stamp').forEach((node) => node.remove())
        for (const placement of placements.filter((p) => p.pageIndex === pageIndex)) {
          mountStamp(stage, placement)
        }
        paintSelection()
        canvas.style.cursor = placing ? 'crosshair' : 'default'
      }

      requestAnimationFrame(syncStamps)

      previewRo = new ResizeObserver(() => layoutPlacedStamps())
      previewRo.observe(canvas)

      canvas.addEventListener('pointerdown', () => {
        if (placing) return
        selectedId = null
        paintSelection()
      })

      canvas.addEventListener('click', (e) => {
        if (!placing || !signatureUrl) return
        const rect = canvas.getBoundingClientRect()
        displayScale = rect.width / pageWidth
        const cx = (e.clientX - rect.left) / displayScale
        const cy = (e.clientY - rect.top) / displayScale

        const sigW = Math.max(MIN_STAMP_WIDTH, Number(sigWidthInput.value) || 160)
        const sigH = sigW * signatureAspect

        const placement: Placement = {
          id: newPlacementId(),
          pageIndex,
          x: cx - sigW / 2,
          y: pageHeight - cy - sigH / 2,
          width: sigW,
          height: sigH,
        }
        clampPlacement(placement)
        placements.push(placement)
        selectedId = placement.id
        placing = false
        placeBtn.textContent = 'Place signature (click page)'
        syncStamps()
        setStatus(
          `Signature stamped on page ${pageIndex + 1}. Drag to move · handles resize · × or Delete removes.`,
          'ok',
        )
      })

      setStatus(
        placements.length
          ? `Page ${pageIndex + 1} · ${placements.length} stamp(s). Drag to move, handles to resize.`
          : `Page ${pageIndex + 1} ready.`,
        'ok',
      )
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Preview failed.', 'error')
    }
  }

  const loadPdf = async (file: File) => {
    setStatus('Loading PDF…', 'busy')
    downloadBtn.disabled = true
    placements = []
    formValues = []
    selectedId = null
    try {
      sourceBytes = new Uint8Array(await file.arrayBuffer())
      const pdfDoc = await PDFDocument.load(sourceBytes)
      formValues = readFormFields(pdfDoc)
      const pageCount = pdfDoc.getPageCount()

      pageSelect.replaceChildren(
        ...Array.from({ length: pageCount }, (_, i) =>
          el('option', { value: String(i), text: `Page ${i + 1}` }),
        ),
      )
      pageIndex = 0
      renderFieldsUi()
      await refreshPreview()
      downloadBtn.disabled = false
      setStatus(
        formValues.length
          ? `Loaded · ${formValues.length} field(s) · ${pageCount} page(s).`
          : `Loaded · ${pageCount} page(s) · no form fields.`,
        'ok',
      )
    } catch (error) {
      sourceBytes = null
      setStatus(error instanceof Error ? error.message : 'Could not load PDF.', 'error')
    }
  }

  fileInput.addEventListener('change', () => {
    const file = fileInput.files?.[0]
    if (file) void loadPdf(file)
  })

  pageSelect.addEventListener('change', () => {
    pageIndex = Number(pageSelect.value) || 0
    void refreshPreview()
  })

  placeBtn.addEventListener('click', async () => {
    try {
      if (!signaturePng) await captureSignatureFromPad()
      placing = !placing
      placeBtn.textContent = placing ? 'Click the page…' : 'Place signature (click page)'
      const canvas = previewHost.querySelector('canvas')
      if (canvas) canvas.style.cursor = placing ? 'crosshair' : 'default'
      setStatus(
        placing ? 'Click on the PDF preview to place your signature.' : 'Placement cancelled.',
        placing ? 'busy' : 'idle',
      )
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Signature missing.', 'error')
    }
  })

  clearPlacesBtn.addEventListener('click', () => {
    placements = []
    selectedId = null
    placing = false
    placeBtn.textContent = 'Place signature (click page)'
    void refreshPreview()
  })

  sigWidthInput.addEventListener('input', () => {
    const selected = placements.find((p) => p.id === selectedId)
    if (!selected || !pageWidth) return
    const width = Math.max(MIN_STAMP_WIDTH, Number(sigWidthInput.value) || MIN_STAMP_WIDTH)
    const height = width * (selected.height / selected.width)
    const next = clampStamp(
      {
        x: selected.x + selected.width / 2 - width / 2,
        y: selected.y + selected.height / 2 - height / 2,
        width,
        height,
      },
      pageWidth,
      pageHeight,
    )
    selected.x = next.x
    selected.y = next.y
    selected.width = next.width
    selected.height = next.height
    layoutPlacedStamps()
  })

  const onStampKey = (e: KeyboardEvent) => {
    if (!selectedId) return
    const target = e.target
    if (
      target instanceof HTMLElement &&
      (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')
    ) {
      return
    }
    const selected = placements.find((p) => p.id === selectedId)
    if (!selected) return

    if (e.key === 'Escape') {
      selectedId = null
      paintSelection()
      return
    }
    if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault()
      removePlacement(selected.id)
      return
    }

    const step = e.shiftKey ? 10 : 1
    if (e.key === 'ArrowLeft') selected.x -= step
    else if (e.key === 'ArrowRight') selected.x += step
    else if (e.key === 'ArrowUp') selected.y += step
    else if (e.key === 'ArrowDown') selected.y -= step
    else return

    e.preventDefault()
    clampPlacement(selected)
    layoutPlacedStamps()
  }
  window.addEventListener('keydown', onStampKey)

  const usePadBtn = el('button', {
    class: 'btn btn-secondary',
    type: 'button',
    text: 'Use drawn signature',
  }) as HTMLButtonElement
  usePadBtn.addEventListener('click', async () => {
    try {
      await captureSignatureFromPad()
      setStatus('Signature captured from pad.', 'ok')
      void refreshPreview()
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Capture failed.', 'error')
    }
  })

  const clearPadBtn = el('button', {
    class: 'btn btn-secondary',
    type: 'button',
    text: 'Clear pad',
  }) as HTMLButtonElement
  clearPadBtn.addEventListener('click', () => {
    clearPad()
    signaturePng = null
    if (signatureUrl) URL.revokeObjectURL(signatureUrl)
    signatureUrl = null
  })

  sigFile.addEventListener('change', async () => {
    const file = sigFile.files?.[0]
    if (!file) return
    try {
      const bitmap = await createImageBitmap(file)
      const canvas = document.createElement('canvas')
      canvas.width = 480
      canvas.height = Math.round((480 * bitmap.height) / bitmap.width)
      const ctx = canvas.getContext('2d', { willReadFrequently: true })
      if (!ctx) throw new Error('Canvas unsupported.')
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
      bitmap.close()
      knockoutPaperFromContext(ctx, canvas.width, canvas.height)
      const encoded = await encodeTransparentSignature(canvas)
      signaturePng = encoded.bytes
      if (signatureUrl) URL.revokeObjectURL(signatureUrl)
      signatureUrl = URL.createObjectURL(encoded.blob)
      signatureAspect = encoded.height / encoded.width
      if (sigCtx) {
        clearPad()
        sigCtx.drawImage(canvas, 0, 0, sigPad.width, sigPad.height)
      }
      setStatus('Signature image loaded. White background removed.', 'ok')
      void refreshPreview()
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Could not load signature image.', 'error')
    }
  })

  downloadBtn.addEventListener('click', async () => {
    if (!sourceBytes) return
    setStatus('Building PDF…', 'busy')
    downloadBtn.disabled = true
    try {
      if (!signaturePng && placements.length) await captureSignatureFromPad()
      const out = await buildOutput(
        sourceBytes,
        formValues,
        signaturePng,
        placements,
        flattenCheck.checked,
      )
      const bytes = new Uint8Array(out.byteLength)
      bytes.set(out)
      downloadBlob(new Blob([bytes], { type: 'application/pdf' }), 'filled-signed.pdf')
      setStatus('Downloaded filled/signed PDF.', 'ok')
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Export failed.', 'error')
    } finally {
      downloadBtn.disabled = false
    }
  })

  root.append(
    panel('PDF fill & sign', [
      el('p', {
        class: 'lede',
        text: 'Fill AcroForm fields and stamp a drawn or uploaded signature onto the page. Everything stays in your browser.',
      }),
      field('PDF file', fileInput),
      status,
      el('div', { class: 'pdf-layout' }, [
        el('div', { class: 'pdf-side' }, [
          el('h3', { class: 'pdf-section-title', text: 'Form fields' }),
          fieldsHost,
          el('h3', { class: 'pdf-section-title', text: 'Signature' }),
          el('p', {
            class: 'field-hint',
            text: 'Draw or upload, then place on the page. After placing you can drag to move, pull the handles to resize, or press Delete to remove. White backgrounds are stripped from uploaded ink.',
          }),
          sigPad,
          el('div', { class: 'actions' }, [usePadBtn, clearPadBtn]),
          field('Or upload signature image', sigFile),
          field('Stamp width (pt) — selected or next', sigWidthInput),
          el('div', { class: 'actions' }, [placeBtn, clearPlacesBtn]),
          el('label', { class: 'field field-inline' }, [
            el('span', { class: 'field-label', text: 'Flatten form fields on download' }),
            flattenCheck,
          ]),
          el('div', { class: 'actions' }, [downloadBtn]),
        ]),
        el('div', { class: 'pdf-side' }, [
          el('h3', { class: 'pdf-section-title', text: 'Preview' }),
          field('Page', pageSelect),
          previewHost,
        ]),
      ]),
    ]),
  )

  return () => {
    previewRo?.disconnect()
    window.removeEventListener('keydown', onStampKey)
    if (signatureUrl) URL.revokeObjectURL(signatureUrl)
  }
}
