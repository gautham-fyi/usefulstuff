import { copyText, el, field, flash, panel } from '../lib/dom'

const CROCKFORD = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'
const NANOID_ALPHABET =
  '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ_abcdefghijklmnopqrstuvwxyz-'

function bytes(n: number) {
  const out = new Uint8Array(n)
  crypto.getRandomValues(out)
  return out
}

function uuidV4() {
  return crypto.randomUUID()
}

/** UUID v7: time-ordered (unix ms) + random. */
function uuidV7() {
  const ms = BigInt(Date.now())
  const rand = bytes(10)
  const bytesOut = new Uint8Array(16)
  bytesOut[0] = Number((ms >> 40n) & 0xffn)
  bytesOut[1] = Number((ms >> 32n) & 0xffn)
  bytesOut[2] = Number((ms >> 24n) & 0xffn)
  bytesOut[3] = Number((ms >> 16n) & 0xffn)
  bytesOut[4] = Number((ms >> 8n) & 0xffn)
  bytesOut[5] = Number(ms & 0xffn)
  bytesOut[6] = (rand[0]! & 0x0f) | 0x70
  bytesOut[7] = rand[1]!
  bytesOut[8] = (rand[2]! & 0x3f) | 0x80
  bytesOut.set(rand.subarray(3), 9)
  const hex = [...bytesOut].map((b) => b.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

function nanoid(size = 21) {
  const rnd = bytes(size)
  let id = ''
  for (let i = 0; i < size; i++) {
    id += NANOID_ALPHABET[rnd[i]! & 63]
  }
  return id
}

function ulid(now = Date.now()) {
  let time = now
  let timePart = ''
  for (let i = 9; i >= 0; i--) {
    const mod = time % 32
    timePart = CROCKFORD[mod]! + timePart
    time = Math.floor(time / 32)
  }
  const rnd = bytes(16)
  let randPart = ''
  // 80 bits of randomness → 16 Crockford chars
  let value = 0n
  for (const b of rnd.subarray(0, 10)) value = (value << 8n) | BigInt(b)
  for (let i = 0; i < 16; i++) {
    randPart = CROCKFORD[Number(value & 31n)]! + randPart
    value >>= 5n
  }
  return timePart + randPart
}

type Kind = 'uuid-v4' | 'uuid-v7' | 'nanoid' | 'ulid'

function generateOne(kind: Kind) {
  switch (kind) {
    case 'uuid-v4':
      return uuidV4()
    case 'uuid-v7':
      return uuidV7()
    case 'nanoid':
      return nanoid()
    case 'ulid':
      return ulid()
  }
}

export function mountUuid(root: HTMLElement) {
  const kind = el('select', { class: 'input' }, [
    el('option', { value: 'uuid-v4', text: 'UUID v4' }),
    el('option', { value: 'uuid-v7', text: 'UUID v7 (time-ordered)' }),
    el('option', { value: 'nanoid', text: 'Nano ID' }),
    el('option', { value: 'ulid', text: 'ULID' }),
  ]) as HTMLSelectElement

  const count = el('input', {
    class: 'input',
    type: 'number',
    min: '1',
    max: '100',
    value: '5',
  }) as HTMLInputElement

  const output = el('textarea', {
    class: 'input mono',
    rows: '10',
    readonly: true,
    spellcheck: 'false',
  }) as HTMLTextAreaElement

  const status = el('p', { class: 'status', text: 'Generate IDs locally.' })
  const generateBtn = el('button', {
    class: 'btn',
    type: 'button',
    text: 'Generate',
  }) as HTMLButtonElement
  const copyBtn = el('button', {
    class: 'btn btn-secondary',
    type: 'button',
    text: 'Copy all',
  }) as HTMLButtonElement

  const run = () => {
    const n = Math.min(100, Math.max(1, Number(count.value) || 1))
    count.value = String(n)
    const lines = Array.from({ length: n }, () => generateOne(kind.value as Kind))
    output.value = lines.join('\n')
    status.textContent = `Generated ${n} ${kind.selectedOptions[0]?.text ?? 'ID'}${n === 1 ? '' : 's'}.`
    status.dataset.state = 'ok'
  }

  generateBtn.addEventListener('click', run)
  kind.addEventListener('change', run)
  count.addEventListener('change', run)
  copyBtn.addEventListener('click', async () => {
    if (!output.value) return
    if (await copyText(output.value)) flash(copyBtn)
  })

  run()

  root.append(
    panel('UUID / ID', [
      el('p', {
        class: 'lede',
        text: 'Generate UUID v4/v7, Nano ID, or ULID values entirely in the browser.',
      }),
      el('div', { class: 'grid-2' }, [
        field('Type', kind),
        field('Count', count, '1–100'),
      ]),
      el('div', { class: 'actions' }, [generateBtn, copyBtn]),
      field('Result', output),
      status,
    ]),
  )
}
