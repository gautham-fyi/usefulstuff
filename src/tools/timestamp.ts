import { copyText, el, field, flash, panel } from '../lib/dom'

function pad(n: number, w = 2) {
  return String(n).padStart(w, '0')
}

function toIsoLocal(d: Date) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
}

function parseInput(raw: string): Date | null {
  const trimmed = raw.trim()
  if (!trimmed) return null

  if (/^-?\d+(\.\d+)?$/.test(trimmed)) {
    const n = Number(trimmed)
    if (!Number.isFinite(n)) return null
    // Heuristic: < 1e12 → seconds, else milliseconds
    const ms = Math.abs(n) < 1e12 ? n * 1000 : n
    const d = new Date(ms)
    return Number.isNaN(d.getTime()) ? null : d
  }

  const d = new Date(trimmed)
  return Number.isNaN(d.getTime()) ? null : d
}

export function mountTimestamp(root: HTMLElement) {
  const input = el('input', {
    class: 'input mono',
    type: 'text',
    placeholder: '1710000000 · 1710000000000 · 2024-03-09T12:00:00Z',
    spellcheck: 'false',
  }) as HTMLInputElement

  const nowBtn = el('button', {
    class: 'btn btn-secondary',
    type: 'button',
    text: 'Use now',
  }) as HTMLButtonElement

  const unixSec = el('input', {
    class: 'input mono',
    type: 'text',
    readonly: true,
  }) as HTMLInputElement
  const unixMs = el('input', {
    class: 'input mono',
    type: 'text',
    readonly: true,
  }) as HTMLInputElement
  const isoUtc = el('input', {
    class: 'input mono',
    type: 'text',
    readonly: true,
  }) as HTMLInputElement
  const isoLocal = el('input', {
    class: 'input mono',
    type: 'text',
    readonly: true,
  }) as HTMLInputElement
  const locale = el('input', {
    class: 'input',
    type: 'text',
    readonly: true,
  }) as HTMLInputElement
  const relative = el('input', {
    class: 'input',
    type: 'text',
    readonly: true,
  }) as HTMLInputElement

  const live = el('p', {
    class: 'live-clock',
    text: 'Live clock…',
  })
  const status = el('p', { class: 'status', text: 'Paste a Unix timestamp or ISO date.' })

  const copyUnix = el('button', {
    class: 'btn btn-secondary',
    type: 'button',
    text: 'Copy seconds',
  }) as HTMLButtonElement
  const copyIso = el('button', {
    class: 'btn btn-secondary',
    type: 'button',
    text: 'Copy ISO UTC',
  }) as HTMLButtonElement

  const fill = (d: Date) => {
    unixSec.value = String(Math.floor(d.getTime() / 1000))
    unixMs.value = String(d.getTime())
    isoUtc.value = d.toISOString()
    isoLocal.value = toIsoLocal(d)
    locale.value = d.toLocaleString(undefined, {
      dateStyle: 'full',
      timeStyle: 'long',
    })
    const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' })
    const deltaSec = Math.round((d.getTime() - Date.now()) / 1000)
    const abs = Math.abs(deltaSec)
    if (abs < 60) relative.value = rtf.format(deltaSec, 'second')
    else if (abs < 3600) relative.value = rtf.format(Math.round(deltaSec / 60), 'minute')
    else if (abs < 86400) relative.value = rtf.format(Math.round(deltaSec / 3600), 'hour')
    else relative.value = rtf.format(Math.round(deltaSec / 86400), 'day')
  }

  const run = () => {
    const d = parseInput(input.value)
    if (!d) {
      if (!input.value.trim()) {
        status.textContent = 'Paste a Unix timestamp or ISO date.'
        status.dataset.state = 'idle'
      } else {
        status.textContent = 'Could not parse that value.'
        status.dataset.state = 'error'
      }
      unixSec.value = ''
      unixMs.value = ''
      isoUtc.value = ''
      isoLocal.value = ''
      locale.value = ''
      relative.value = ''
      return
    }
    fill(d)
    status.textContent = 'Converted locally.'
    status.dataset.state = 'ok'
  }

  const tick = () => {
    const now = new Date()
    live.textContent = `Now · ${now.toISOString()} · ${Math.floor(now.getTime() / 1000)}`
  }

  nowBtn.addEventListener('click', () => {
    input.value = String(Math.floor(Date.now() / 1000))
    run()
  })
  input.addEventListener('input', run)
  copyUnix.addEventListener('click', async () => {
    if (!unixSec.value) return
    if (await copyText(unixSec.value)) flash(copyUnix)
  })
  copyIso.addEventListener('click', async () => {
    if (!isoUtc.value) return
    if (await copyText(isoUtc.value)) flash(copyIso)
  })

  tick()
  const timer = window.setInterval(tick, 1000)
  input.value = String(Math.floor(Date.now() / 1000))
  run()

  root.append(
    panel('Timestamp', [
      el('p', {
        class: 'lede',
        text: 'Convert Unix seconds/milliseconds ↔ ISO dates. Live clock included.',
      }),
      live,
      field('Input', input, 'Unix seconds, milliseconds, or any Date-parseable string.'),
      el('div', { class: 'actions' }, [nowBtn, copyUnix, copyIso]),
      el('div', { class: 'grid-2' }, [
        field('Unix (seconds)', unixSec),
        field('Unix (milliseconds)', unixMs),
      ]),
      field('ISO UTC', isoUtc),
      field('Local ISO-ish', isoLocal),
      field('Locale', locale),
      field('Relative', relative),
      status,
    ]),
  )

  return () => window.clearInterval(timer)
}
