import { copyText, el, field, flash, panel } from '../lib/dom'

type Format = 'hex' | 'base64' | 'base64url'

const PRESETS: { label: string; bytes: number }[] = [
  { label: '16 bytes · AES-128 / openssl rand 16', bytes: 16 },
  { label: '24 bytes · AES-192', bytes: 24 },
  { label: '32 bytes · AES-256 / JWT secret', bytes: 32 },
  { label: '48 bytes', bytes: 48 },
  { label: '64 bytes · HMAC-SHA512', bytes: 64 },
  { label: 'Custom…', bytes: 0 },
]

function randomBytes(n: number) {
  const out = new Uint8Array(n)
  crypto.getRandomValues(out)
  return out
}

function toHex(bytes: Uint8Array) {
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('')
}

function toBase64(bytes: Uint8Array) {
  let bin = ''
  for (const b of bytes) bin += String.fromCharCode(b)
  return btoa(bin)
}

function toBase64Url(bytes: Uint8Array) {
  return toBase64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function encode(bytes: Uint8Array, format: Format) {
  switch (format) {
    case 'hex':
      return toHex(bytes)
    case 'base64':
      return toBase64(bytes)
    case 'base64url':
      return toBase64Url(bytes)
  }
}

function opensslHint(bytes: number, format: Format) {
  if (format === 'hex') return `openssl rand -hex ${bytes}`
  if (format === 'base64') return `openssl rand -base64 ${bytes}`
  return `openssl rand ${bytes} | basenc --base64url -w0`
}

export function mountKeygen(root: HTMLElement) {
  const preset = el(
    'select',
    { class: 'input' },
    PRESETS.map((p) => el('option', { value: String(p.bytes), text: p.label })),
  ) as HTMLSelectElement
  preset.value = '32'

  const customBytes = el('input', {
    class: 'input',
    type: 'number',
    min: '1',
    max: '1024',
    value: '32',
  }) as HTMLInputElement
  const customField = field('Bytes', customBytes, '1–1024')
  customField.hidden = true

  const format = el('select', { class: 'input' }, [
    el('option', { value: 'hex', text: 'Hex (−hex)' }),
    el('option', { value: 'base64', text: 'Base64 (−base64)' }),
    el('option', { value: 'base64url', text: 'Base64url' }),
  ]) as HTMLSelectElement

  const count = el('input', {
    class: 'input',
    type: 'number',
    min: '1',
    max: '50',
    value: '1',
  }) as HTMLInputElement

  const output = el('textarea', {
    class: 'input mono',
    rows: '8',
    readonly: true,
    spellcheck: 'false',
  }) as HTMLTextAreaElement

  const cmd = el('input', {
    class: 'input mono',
    type: 'text',
    readonly: true,
  }) as HTMLInputElement

  const status = el('p', {
    class: 'status',
    text: 'Cryptographically secure keys via Web Crypto (same idea as openssl rand).',
  })

  const generateBtn = el('button', {
    class: 'btn',
    type: 'button',
    text: 'Generate',
  }) as HTMLButtonElement
  const copyBtn = el('button', {
    class: 'btn btn-secondary',
    type: 'button',
    text: 'Copy key',
  }) as HTMLButtonElement
  const copyCmdBtn = el('button', {
    class: 'btn btn-secondary',
    type: 'button',
    text: 'Copy openssl cmd',
  }) as HTMLButtonElement

  const resolvedBytes = () => {
    const fromPreset = Number(preset.value)
    if (fromPreset > 0) return fromPreset
    return Math.min(1024, Math.max(1, Number(customBytes.value) || 32))
  }

  const syncPreset = () => {
    customField.hidden = Number(preset.value) !== 0
  }

  const run = () => {
    const n = resolvedBytes()
    if (Number(preset.value) === 0) customBytes.value = String(n)
    const howMany = Math.min(50, Math.max(1, Number(count.value) || 1))
    count.value = String(howMany)
    const fmt = format.value as Format
    const lines = Array.from({ length: howMany }, () => encode(randomBytes(n), fmt))
    output.value = lines.join('\n')
    cmd.value = opensslHint(n, fmt)
    status.textContent = `Generated ${howMany} × ${n}-byte key${howMany === 1 ? '' : 's'} (${fmt}).`
    status.dataset.state = 'ok'
  }

  preset.addEventListener('change', () => {
    syncPreset()
    run()
  })
  customBytes.addEventListener('change', run)
  format.addEventListener('change', run)
  count.addEventListener('change', run)
  generateBtn.addEventListener('click', run)
  copyBtn.addEventListener('click', async () => {
    if (!output.value) return
    if (await copyText(output.value)) flash(copyBtn)
  })
  copyCmdBtn.addEventListener('click', async () => {
    if (!cmd.value) return
    if (await copyText(cmd.value)) flash(copyCmdBtn)
  })

  root.append(
    panel('OpenSSL keygen', [
      el('p', {
        class: 'lede',
        text: 'Generate random keys like openssl rand — hex or Base64 — entirely in the browser.',
      }),
      field('Size', preset),
      customField,
      el('div', { class: 'grid-2' }, [
        field('Format', format),
        field('Count', count, '1–50'),
      ]),
      el('div', { class: 'actions' }, [generateBtn, copyBtn, copyCmdBtn]),
      field('Key', output),
      field('Equivalent openssl', cmd),
      status,
    ]),
  )

  syncPreset()
  run()
}
