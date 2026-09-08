export const MIN_STAMP_WIDTH = 36

export type StampRect = {
  x: number
  y: number
  width: number
  height: number
}

export type ResizeHandle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w'

export function clampStamp(
  rect: StampRect,
  pageWidth: number,
  pageHeight: number,
): StampRect {
  const ratio = rect.width > 0 ? rect.height / rect.width : 1
  let width = Math.max(MIN_STAMP_WIDTH, Math.min(rect.width, pageWidth))
  let height = width * ratio
  if (height > pageHeight && ratio > 0) {
    height = pageHeight
    width = height / ratio
  }
  return {
    x: Math.max(0, Math.min(rect.x, pageWidth - width)),
    y: Math.max(0, Math.min(rect.y, pageHeight - height)),
    width,
    height,
  }
}

export function resizeStamp(
  origin: StampRect,
  handle: ResizeHandle,
  pdfX: number,
  pdfY: number,
  pageWidth: number,
  pageHeight: number,
): StampRect {
  const ratio = origin.height / origin.width
  const left = origin.x
  const right = origin.x + origin.width
  const bottom = origin.y
  const top = origin.y + origin.height
  const cx = origin.x + origin.width / 2

  let width = origin.width

  switch (handle) {
    case 'e':
    case 'se':
    case 'ne':
      width = pdfX - left
      break
    case 'w':
    case 'sw':
    case 'nw':
      width = right - pdfX
      break
    case 'n':
      width = (pdfY - bottom) / ratio
      break
    case 's':
      width = (top - pdfY) / ratio
      break
  }

  width = Math.max(MIN_STAMP_WIDTH, width)
  const height = width * ratio

  let x = left
  let y = bottom

  switch (handle) {
    case 'se':
      x = left
      y = top - height
      break
    case 'ne':
      x = left
      y = bottom
      break
    case 'sw':
      x = right - width
      y = top - height
      break
    case 'nw':
      x = right - width
      y = bottom
      break
    case 'e':
      x = left
      y = origin.y + (origin.height - height) / 2
      break
    case 'w':
      x = right - width
      y = origin.y + (origin.height - height) / 2
      break
    case 'n':
      x = cx - width / 2
      y = bottom
      break
    case 's':
      x = cx - width / 2
      y = top - height
      break
  }

  return clampStamp({ x, y, width, height }, pageWidth, pageHeight)
}
