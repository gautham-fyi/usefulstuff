/**
 * Punch paper-white (and near-white) pixels to transparent so a signature
 * stamp does not cover the PDF with a white rectangle.
 *
 * Dark ink is left alone. Existing transparent pixels stay transparent.
 * Operates in-place on RGBA bytes.
 */
export function knockoutPaperPixels(data: Uint8Array | Uint8ClampedArray): void {
  const fadeStart = 208
  const fadeEnd = 246
  const range = fadeEnd - fadeStart

  for (let i = 0; i < data.length; i += 4) {
    const alpha = data[i + 3]!
    if (alpha === 0) continue

    const r = data[i]!
    const g = data[i + 1]!
    const b = data[i + 2]!
    const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b

    if (lum < fadeStart) continue

    if (lum >= fadeEnd) {
      data[i] = 0
      data[i + 1] = 0
      data[i + 2] = 0
      data[i + 3] = 0
      continue
    }

    const t = (fadeEnd - lum) / range
    const nextAlpha = Math.round(alpha * t * t)
    if (nextAlpha < 10) {
      data[i] = 0
      data[i + 1] = 0
      data[i + 2] = 0
      data[i + 3] = 0
    } else {
      data[i + 3] = nextAlpha
    }
  }
}

export function knockoutPaperFromContext(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
): void {
  const image = ctx.getImageData(0, 0, width, height)
  knockoutPaperPixels(image.data)
  ctx.putImageData(image, 0, 0)
}
