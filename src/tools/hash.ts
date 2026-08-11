import { copyText, el, field, flash, panel } from '../lib/dom'

type Algo = 'SHA-1' | 'SHA-256' | 'SHA-384' | 'SHA-512'

async function digest(algo: Algo, data: BufferSource) {
  const buf = await crypto.subtle.digest(algo, data)
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

function formatBytes(n: number) {
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`
  return `${(n / (1024 * 1024)).toFixed(2)} MB`
}

export function mountHash(root: HTMLElement) {
  const algo = el('select', { class: 'input' }, [
    el('option', { value: 'SHA-256', text: 'SHA-256' }),
    el('option', { value: 'SHA-1', text: 'SHA-1' }),
    el('option', { value: 'SHA-384', text: 'SHA-384' }),
    el('option', { value: 'SHA-512', text: 'SHA-512' }),
  ]) as HTMLSelectElement

  const source = el('select', { class: 'input' }, [
    el('option', { value: 'text', text: 'Text' }),
    el('option', { value: 'file', text: 'File' }),
  ]) as HTMLSelectElement

  const textInput = el('textarea', {
    class: 'input mono',
    rows: '6',
    placeholder: 'Type or paste text to hash…',
    spellcheck: 'false',
  }) as HTMLTextAreaElement

  const fileInput = el('input', {
    class: 'input',
    type: 'file',
  }) as HTMLInputElement

  const textField = field('Text', textInput)
  const fileField = field('File', fileInput)
  fileField.hidden = true

  const output = el('input', {
    class: 'input mono',
    type: 'text',
    readonly: true,
    placeholder: 'Hex digest appears here',
  }) as HTMLInputElement

  const status = el('p', {
    class: 'status',
    text: 'Hash with Web Crypto — nothing leaves the browser.',
  })
  const copyBtn = el('button', {
    class: 'btn btn-secondary',
    type: 'button',
    text: 'Copy hash',
  }) as HTMLButtonElement

  let fileBytes: ArrayBuffer | null = null
  let fileName = ''
  let busy = false

  const syncSource = () => {
    const isFile = source.value === 'file'
    textField.hidden = isFile
    fileField.hidden = !isFile
  }

  const run = async () => {
    if (busy) return
    busy = true
    try {
      const algorithm = algo.value as Algo
      let data: BufferSource
      let label: string

      if (source.value === 'file') {
        if (!fileBytes) {
          output.value = ''
          status.textContent = 'Pick a file to hash.'
          status.dataset.state = 'idle'
          return
        }
        data = fileBytes
        label = `${fileName} (${formatBytes(fileBytes.byteLength)})`
      } else {
        data = new TextEncoder().encode(textInput.value)
        label = `${textInput.value.length} character${textInput.value.length === 1 ? '' : 's'}`
      }

      status.textContent = 'Hashing…'
      status.dataset.state = 'busy'
      output.value = await digest(algorithm, data)
      status.textContent = `${algorithm} of ${label}.`
      status.dataset.state = 'ok'
    } catch (error) {
      output.value = ''
      status.textContent = error instanceof Error ? error.message : 'Hash failed.'
      status.dataset.state = 'error'
    } finally {
      busy = false
    }
  }

  source.addEventListener('change', () => {
    syncSource()
    void run()
  })
  algo.addEventListener('change', () => void run())
  textInput.addEventListener('input', () => void run())
  fileInput.addEventListener('change', async () => {
    const file = fileInput.files?.[0]
    if (!file) {
      fileBytes = null
      fileName = ''
      void run()
      return
    }
    fileName = file.name
    fileBytes = await file.arrayBuffer()
    void run()
  })
  copyBtn.addEventListener('click', async () => {
    if (!output.value) return
    if (await copyText(output.value)) flash(copyBtn)
  })

  root.append(
    panel('Hash', [
      el('p', {
        class: 'lede',
        text: 'SHA-1 / SHA-256 / SHA-384 / SHA-512 digests of text or files via Web Crypto.',
      }),
      el('div', { class: 'grid-2' }, [field('Algorithm', algo), field('Source', source)]),
      textField,
      fileField,
      field('Digest (hex)', output),
      el('div', { class: 'actions' }, [copyBtn]),
      status,
    ]),
  )

  syncSource()
  void run()
}
