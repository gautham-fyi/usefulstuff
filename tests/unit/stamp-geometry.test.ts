import { describe, expect, it } from 'vitest'
import { clampStamp, MIN_STAMP_WIDTH, resizeStamp } from '../../src/lib/stamp-geometry'

const origin = { x: 100, y: 80, width: 160, height: 50 }

describe('clampStamp', () => {
  it('keeps a stamp inside the page', () => {
    const next = clampStamp({ x: -40, y: 900, width: 160, height: 50 }, 400, 600)
    expect(next.x).toBe(0)
    expect(next.y + next.height).toBeLessThanOrEqual(600)
    expect(next.width).toBe(160)
  })
})

describe('resizeStamp', () => {
  it('grows from the south-east handle while anchoring the top-left', () => {
    const next = resizeStamp(origin, 'se', 100 + 240, 80 + 50 - 75, 800, 1000)
    expect(next.width).toBeCloseTo(240)
    expect(next.height).toBeCloseTo(75)
    expect(next.x).toBe(origin.x)
    expect(next.y + next.height).toBeCloseTo(origin.y + origin.height)
  })

  it('does not shrink below the minimum width', () => {
    const next = resizeStamp(origin, 'e', origin.x + 2, origin.y, 800, 1000)
    expect(next.width).toBe(MIN_STAMP_WIDTH)
  })
})
