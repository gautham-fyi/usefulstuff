import { PDFCheckBox, PDFDocument, PDFDropdown, PDFTextField } from 'pdf-lib'
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs'
import pdfWorker from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'
import { downloadBlob, el, field, panel } from '../lib/dom'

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
    min: '40',
    max: '400',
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

  const setStatus = (text: string, state: 'idle' | 'ok' | 'error' | 'busy' = 'idle') => {
    status.textContent = text
    status.dataset.state = state
  }

  const sigCtx = sigPad.getContext('2d')
  if (sigCtx) {
    sigCtx.fillStyle = '#ffffff'
    sigCtx.fillRect(0, 0, sigPad.width, sigPad.height)
    sigCtx.strokeStyle = '#3d3929'
    sigCtx.lineWidth = 2.2
    sigCtx.lineCap = 'round'
    sigCtx.lineJoin = 'round'
  }

  const clearPad = () => {
    if (!sigCtx) return
    sigCtx.fillStyle = '#ffffff'
    sigCtx.fillRect(0, 0, sigPad.width, sigPad.height)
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
    const blob = await new Promise<Blob | null>((resolve) => sigPad.toBlob(resolve, 'image/png'))
    if (!blob) throw new Error('Could not capture signature.')
    // Reject empty/near-white pads by checking ink roughly
    const sample = sigCtx?.getImageData(0, 0, sigPad.width, sigPad.height)
    if (sample) {
      let ink = 0
      for (let i = 0; i < sample.data.length; i += 16) {
        const r = sample.data[i]!
        const g = sample.data[i + 1]!
        const b = sample.data[i + 2]!
        if (r + g + b < 720) ink++
      }
      if (ink < 8) throw new Error('Draw a signature on the pad first (or upload an image).')
    }
    signaturePng = new Uint8Array(await blob.arrayBuffer())
    if (signatureUrl) URL.revokeObjectURL(signatureUrl)
    signatureUrl = URL.createObjectURL(blob)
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
    p.x = Math.max(0, Math.min(p.x, pageWidth - p.width))
    p.y = Math.max(0, Math.min(p.y, pageHeight - p.height))
  }

  const mountStamp = (stage: HTMLElement, placement: Placement, displayScale: number) => {
    if (!signatureUrl) return

    const stamp = el('img', {
      class: 'pdf-sig-stamp',
      src: signatureUrl,
      alt: 'Signature',
      draggable: 'false',
    }) as HTMLImageElement

    const applyDomPos = () => {
      stamp.style.width = `${placement.width * displayScale}px`
      stamp.style.height = `${placement.height * displayScale}px`
      stamp.style.left = `${placement.x * displayScale}px`
      stamp.style.top = `${(pageHeight - placement.y - placement.height) * displayScale}px`
    }
    applyDomPos()

    let drag:
      | {
          pointerId: number
          startClientX: number
          startClientY: number
          originX: number
          originY: number
        }
      | null = null

    stamp.addEventListener('pointerdown', (e) => {
      if (placing) return
      e.preventDefault()
      e.stopPropagation()
      drag = {
        pointerId: e.pointerId,
        startClientX: e.clientX,
        startClientY: e.clientY,
        originX: placement.x,
        originY: placement.y,
      }
      stamp.setPointerCapture(e.pointerId)
      stamp.classList.add('is-dragging')
      setStatus('Drag to move · release to set position.', 'busy')
    })

    stamp.addEventListener('pointermove', (e) => {
      if (!drag || e.pointerId !== drag.pointerId) return
      const dx = (e.clientX - drag.startClientX) / displayScale
      const dy = (e.clientY - drag.startClientY) / displayScale
      // Screen Y down → PDF Y up
      placement.x = drag.originX + dx
      placement.y = drag.originY - dy
      clampPlacement(placement)
      applyDomPos()
    })

    const endDrag = (e: PointerEvent) => {
      if (!drag || e.pointerId !== drag.pointerId) return
      drag = null
      stamp.classList.remove('is-dragging')
      setStatus(
        `Moved signature on page ${pageIndex + 1}. Drag again anytime, or download when ready.`,
        'ok',
      )
    }
    stamp.addEventListener('pointerup', endDrag)
    stamp.addEventListener('pointercancel', endDrag)

    stamp.addEventListener('dblclick', (e) => {
      e.preventDefault()
      e.stopPropagation()
      placements = placements.filter((p) => p.id !== placement.id)
      stamp.remove()
      setStatus('Signature stamp removed.', 'ok')
    })

    stage.append(stamp)
  }

  const refreshPreview = async () => {
    if (!sourceBytes) return
    setStatus('Rendering page preview…', 'busy')
    try {
      const { canvas, pageWidth: w, pageHeight: h } = await renderPageBase(sourceBytes, pageIndex)
      pageWidth = w
      pageHeight = h

      const stage = el('div', { class: 'pdf-preview-stage' })
      stage.append(canvas)

      // displayScale maps PDF points → CSS pixels of the stage
      // canvas is shown at width 100%, so we sync after layout
      previewHost.replaceChildren(stage)

      const syncStamps = () => {
        const displayScale = canvas.getBoundingClientRect().width / pageWidth
        stage.querySelectorAll('.pdf-sig-stamp').forEach((node) => node.remove())
        for (const placement of placements.filter((p) => p.pageIndex === pageIndex)) {
          mountStamp(stage, placement, displayScale)
        }
        canvas.style.cursor = placing ? 'crosshair' : 'default'
      }

      // Wait a frame so CSS width is applied
      requestAnimationFrame(syncStamps)

      canvas.addEventListener('click', (e) => {
        if (!placing || !signatureUrl) return
        const rect = canvas.getBoundingClientRect()
        const displayScale = rect.width / pageWidth
        const cx = (e.clientX - rect.left) / displayScale
        const cy = (e.clientY - rect.top) / displayScale

        const sigW = Math.max(40, Number(sigWidthInput.value) || 160)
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
        placing = false
        placeBtn.textContent = 'Place signature (click page)'
        syncStamps()
        setStatus(
          `Signature stamped on page ${pageIndex + 1}. Drag to move · double-click to remove.`,
          'ok',
        )
      })

      setStatus(
        placements.length
          ? `Page ${pageIndex + 1} · ${placements.length} stamp(s). Drag stamps to reposition.`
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
    placing = false
    placeBtn.textContent = 'Place signature (click page)'
    void refreshPreview()
  })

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
      const ctx = canvas.getContext('2d')
      if (!ctx) throw new Error('Canvas unsupported.')
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
      bitmap.close()
      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
          (b) => (b ? resolve(b) : reject(new Error('Encode failed.'))),
          'image/png',
        )
      })
      signaturePng = new Uint8Array(await blob.arrayBuffer())
      if (signatureUrl) URL.revokeObjectURL(signatureUrl)
      signatureUrl = URL.createObjectURL(blob)
      signatureAspect = canvas.height / canvas.width
      // Mirror onto pad for consistency
      if (sigCtx) {
        clearPad()
        sigCtx.drawImage(canvas, 0, 0, sigPad.width, sigPad.height)
      }
      setStatus('Signature image loaded.', 'ok')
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
            text: 'Draw or upload, place on the page, then drag to fine-tune. Double-click a stamp to remove it.',
          }),
          sigPad,
          el('div', { class: 'actions' }, [usePadBtn, clearPadBtn]),
          field('Or upload signature image', sigFile),
          field('Stamp width (pt)', sigWidthInput),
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
    if (signatureUrl) URL.revokeObjectURL(signatureUrl)
  }
}
