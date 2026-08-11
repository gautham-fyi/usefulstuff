import { describe, expect, it } from 'vitest'
import { buildDriveLinks, extractDriveId } from '../../src/lib/drive-links'

const SAMPLE_ID = '1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms'

describe('extractDriveId', () => {
  it('parses /file/d/ links', () => {
    expect(
      extractDriveId(`https://drive.google.com/file/d/${SAMPLE_ID}/view?usp=sharing`),
    ).toBe(SAMPLE_ID)
  })

  it('parses open?id= links', () => {
    expect(extractDriveId(`https://drive.google.com/open?id=${SAMPLE_ID}`)).toBe(SAMPLE_ID)
  })

  it('parses docs document links', () => {
    expect(
      extractDriveId(`https://docs.google.com/document/d/${SAMPLE_ID}/edit`),
    ).toBe(SAMPLE_ID)
  })

  it('parses raw file ids', () => {
    expect(extractDriveId(SAMPLE_ID)).toBe(SAMPLE_ID)
  })

  it('rejects junk', () => {
    expect(extractDriveId('not-a-drive-link')).toBeNull()
    expect(extractDriveId('')).toBeNull()
  })
})

describe('buildDriveLinks', () => {
  it('builds all CDN variants', () => {
    const links = buildDriveLinks(SAMPLE_ID)
    expect(links).toHaveLength(5)
    expect(links.map((l) => l.label)).toEqual([
      'Direct download',
      'Image / media CDN',
      'Large thumbnail',
      'Embed preview',
      'View page',
    ])
    expect(links[0]!.url).toContain(`id=${SAMPLE_ID}`)
    expect(links[1]!.url).toBe(`https://lh3.googleusercontent.com/d/${SAMPLE_ID}`)
  })
})
