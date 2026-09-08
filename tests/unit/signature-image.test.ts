import { describe, expect, it } from 'vitest'
import { knockoutPaperPixels } from '../../src/lib/signature-image'

function rgba(...pixels: [number, number, number, number][]): Uint8Array {
  return Uint8Array.from(pixels.flat())
}

describe('knockoutPaperPixels', () => {
  it('clears pure white to transparent', () => {
    const data = rgba([255, 255, 255, 255])
    knockoutPaperPixels(data)
    expect([...data]).toEqual([0, 0, 0, 0])
  })

  it('keeps dark ink opaque', () => {
    const data = rgba([20, 32, 25, 255])
    knockoutPaperPixels(data)
    expect([...data]).toEqual([20, 32, 25, 255])
  })

  it('leaves already-transparent pixels unchanged', () => {
    const data = rgba([255, 255, 255, 0], [0, 0, 0, 0])
    knockoutPaperPixels(data)
    expect([...data]).toEqual([255, 255, 255, 0, 0, 0, 0, 0])
  })

  it('fades near-white paper instead of leaving a box', () => {
    const data = rgba([240, 240, 238, 255])
    knockoutPaperPixels(data)
    expect(data[3]!).toBeLessThan(80)
  })
})
