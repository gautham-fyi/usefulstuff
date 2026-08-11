import { describe, expect, it } from 'vitest'
import { buildIco } from '../../src/lib/ico'

function tinyPng(size: number): Blob {
  // Minimal valid 1x1 PNG bytes, reused as payload for ICO container tests
  const png = Uint8Array.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
    0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01, 0x08, 0x02, 0x00, 0x00, 0x00, 0x90, 0x77, 0x53,
    0xde, 0x00, 0x00, 0x00, 0x0c, 0x49, 0x44, 0x41, 0x54, 0x08, 0xd7, 0x63, 0xf8, 0xcf, 0xc0, 0x00,
    0x00, 0x00, 0x03, 0x00, 0x01, 0x00, 0x05, 0xfe, 0xd4, 0xef, 0x00, 0x00, 0x00, 0x00, 0x49, 0x45,
    0x4e, 0x44, 0xae, 0x42, 0x60, 0x82,
  ])
  void size
  return new Blob([png], { type: 'image/png' })
}

describe('buildIco', () => {
  it('writes a valid ICO header with multiple PNG entries', async () => {
    const blob = await buildIco([
      { size: 16, blob: tinyPng(16) },
      { size: 32, blob: tinyPng(32) },
      { size: 48, blob: tinyPng(48) },
    ])

    expect(blob.type).toBe('image/x-icon')
    const bytes = new Uint8Array(await blob.arrayBuffer())
    const view = new DataView(bytes.buffer)

    expect(view.getUint16(0, true)).toBe(0) // reserved
    expect(view.getUint16(2, true)).toBe(1) // ICO
    expect(view.getUint16(4, true)).toBe(3) // count
    expect(bytes[6]).toBe(16)
    expect(bytes[22]).toBe(32)
    expect(bytes[38]).toBe(48)
    // PNG magic should appear after directory
    expect(bytes[54]).toBe(0x89)
    expect(bytes[55]).toBe(0x50)
  })
})
