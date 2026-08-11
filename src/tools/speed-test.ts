import { el, panel } from '../lib/dom'

const META_URL = 'https://speed.cloudflare.com/meta'
const DOWN_URL = 'https://speed.cloudflare.com/__down'
const UP_URL = 'https://speed.cloudflare.com/__up'

function median(values: number[]) {
  if (!values.length) return 0
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2
}

function formatMbps(mbps: number) {
  if (mbps >= 100) return mbps.toFixed(0)
  if (mbps >= 10) return mbps.toFixed(1)
  return mbps.toFixed(2)
}

function mbpsFrom(bytes: number, ms: number) {
  const seconds = ms / 1000
  if (seconds <= 0) return 0
  return (bytes * 8) / seconds / 1_000_000
}

async function pingOnce(): Promise<number> {
  const url = `${DOWN_URL}?bytes=0&r=${Math.random()}`
  const t0 = performance.now()
  const res = await fetch(url, { cache: 'no-store', mode: 'cors' })
  if (!res.ok) throw new Error(`Ping failed (${res.status})`)
  await res.arrayBuffer()
  return performance.now() - t0
}

async function downloadOnce(bytes: number): Promise<number> {
  const url = `${DOWN_URL}?bytes=${bytes}&r=${Math.random()}`
  const t0 = performance.now()
  const res = await fetch(url, { cache: 'no-store', mode: 'cors' })
  if (!res.ok) throw new Error(`Download failed (${res.status})`)
  const buf = await res.arrayBuffer()
  return mbpsFrom(buf.byteLength, performance.now() - t0)
}

async function uploadOnce(bytes: number): Promise<number> {
  const body = new Uint8Array(bytes)
  const t0 = performance.now()
  const res = await fetch(`${UP_URL}?r=${Math.random()}`, {
    method: 'POST',
    body,
    cache: 'no-store',
    mode: 'cors',
  })
  if (!res.ok) throw new Error(`Upload failed (${res.status})`)
  await res.arrayBuffer()
  return mbpsFrom(bytes, performance.now() - t0)
}

type Meta = {
  client?: { ip?: string; asOrganization?: string; city?: string; country?: string }
  server?: { city?: string; country?: string }
}

export function mountSpeedTest(root: HTMLElement) {
  const startBtn = el('button', {
    class: 'btn',
    type: 'button',
    text: 'Start test',
  }) as HTMLButtonElement

  const status = el('p', {
    class: 'status',
    text: 'Measures latency, download, and upload against Cloudflare’s edge. Needs a live connection.',
  })

  const metrics = el('div', { class: 'speed-metrics' }, [
    metricCard('Ping', '—', 'ms'),
    metricCard('Download', '—', 'Mbps'),
    metricCard('Upload', '—', 'Mbps'),
  ])

  const metaLine = el('p', { class: 'field-hint', text: '' })

  let running = false
  let abort = false

  const setMetric = (index: number, value: string) => {
    const valueEl = metrics.children[index]?.querySelector('.speed-value')
    if (valueEl) valueEl.textContent = value
  }

  const setStatus = (text: string, state: 'idle' | 'ok' | 'error' | 'busy' = 'idle') => {
    status.textContent = text
    status.dataset.state = state
  }

  const run = async () => {
    if (running) return
    if (!navigator.onLine) {
      setStatus('You’re offline — speed tests need the internet.', 'error')
      return
    }

    running = true
    abort = false
    startBtn.disabled = true
    startBtn.textContent = 'Testing…'
    setMetric(0, '—')
    setMetric(1, '—')
    setMetric(2, '—')
    metaLine.textContent = ''

    try {
      setStatus('Fetching network info…', 'busy')
      try {
        const metaRes = await fetch(META_URL, { cache: 'no-store', mode: 'cors' })
        if (metaRes.ok) {
          const meta = (await metaRes.json()) as Meta
          const bits = [
            meta.client?.asOrganization,
            meta.client?.city,
            meta.client?.country,
            meta.client?.ip ? `IP ${meta.client.ip}` : '',
          ].filter(Boolean)
          if (bits.length) metaLine.textContent = bits.join(' · ')
        }
      } catch {
        // Meta is optional
      }

      if (abort) return

      setStatus('Measuring ping…', 'busy')
      const pings: number[] = []
      for (let i = 0; i < 5; i++) {
        if (abort) return
        pings.push(await pingOnce())
        setMetric(0, median(pings).toFixed(0))
      }

      setStatus('Measuring download…', 'busy')
      const downSizes = [1_000_000, 5_000_000, 25_000_000]
      const downRates: number[] = []
      for (const size of downSizes) {
        if (abort) return
        const rate = await downloadOnce(size)
        downRates.push(rate)
        setMetric(1, formatMbps(Math.max(...downRates)))
      }

      setStatus('Measuring upload…', 'busy')
      const upSizes = [500_000, 2_000_000, 5_000_000]
      const upRates: number[] = []
      for (const size of upSizes) {
        if (abort) return
        const rate = await uploadOnce(size)
        upRates.push(rate)
        setMetric(2, formatMbps(Math.max(...upRates)))
      }

      setStatus('Done — measured against Cloudflare’s network.', 'ok')
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : 'Speed test failed. Check your connection or ad blocker.'
      setStatus(message, 'error')
    } finally {
      running = false
      startBtn.disabled = false
      startBtn.textContent = 'Run again'
    }
  }

  startBtn.addEventListener('click', () => void run())

  root.append(
    panel('Internet speed test', [
      el('p', {
        class: 'lede',
        text: 'Browser-side latency, download, and upload test using Cloudflare’s public measurement endpoints. No account, no app install — results stay on this page.',
      }),
      el('div', { class: 'actions' }, [startBtn]),
      status,
      metrics,
      metaLine,
    ]),
  )

  return () => {
    abort = true
  }
}

function metricCard(label: string, value: string, unit: string) {
  return el('div', { class: 'speed-card' }, [
    el('span', { class: 'speed-label', text: label }),
    el('div', { class: 'speed-readout' }, [
      el('span', { class: 'speed-value', text: value }),
      el('span', { class: 'speed-unit', text: unit }),
    ]),
  ])
}
