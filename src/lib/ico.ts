/** Build a multi-size ICO using PNG-compressed images (Vista+). */
export async function buildIco(pngBlobs: { size: number; blob: Blob }[]): Promise<Blob> {
  const images = await Promise.all(
    pngBlobs.map(async ({ size, blob }) => ({
      size,
      data: new Uint8Array(await blob.arrayBuffer()),
    })),
  )

  const count = images.length
  const headerSize = 6
  const entrySize = 16
  const dataOffset0 = headerSize + entrySize * count

  let offset = dataOffset0
  const offsets: number[] = []
  for (const image of images) {
    offsets.push(offset)
    offset += image.data.byteLength
  }

  const total = offset
  const out = new Uint8Array(total)
  const view = new DataView(out.buffer)

  view.setUint16(0, 0, true) // reserved
  view.setUint16(2, 1, true) // ICO
  view.setUint16(4, count, true)

  images.forEach((image, i) => {
    const entry = headerSize + i * entrySize
    const dim = image.size >= 256 ? 0 : image.size
    out[entry] = dim
    out[entry + 1] = dim
    out[entry + 2] = 0
    out[entry + 3] = 0
    view.setUint16(entry + 4, 1, true) // planes
    view.setUint16(entry + 6, 32, true) // bit count
    view.setUint32(entry + 8, image.data.byteLength, true)
    view.setUint32(entry + 12, offsets[i]!, true)
    out.set(image.data, offsets[i]!)
  })

  return new Blob([Uint8Array.from(out)], { type: 'image/x-icon' })
}
