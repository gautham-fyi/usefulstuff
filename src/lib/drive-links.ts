const ID_PATTERNS = [
  /\/file\/d\/([a-zA-Z0-9_-]+)/,
  /\/document\/d\/([a-zA-Z0-9_-]+)/,
  /\/spreadsheets\/d\/([a-zA-Z0-9_-]+)/,
  /\/presentation\/d\/([a-zA-Z0-9_-]+)/,
  /[?&]id=([a-zA-Z0-9_-]+)/,
  /^([a-zA-Z0-9_-]{20,})$/,
]

export function extractDriveId(input: string): string | null {
  const trimmed = input.trim()
  if (!trimmed) return null
  for (const pattern of ID_PATTERNS) {
    const match = trimmed.match(pattern)
    if (match?.[1]) return match[1]
  }
  return null
}

export type DriveLinkKind = {
  label: string
  note: string
  build: (id: string) => string
}

export const DRIVE_LINK_KINDS: DriveLinkKind[] = [
  {
    label: 'Direct download',
    note: 'Forces a download for any publicly shared file.',
    build: (id) => `https://drive.google.com/uc?export=download&id=${id}`,
  },
  {
    label: 'Image / media CDN',
    note: 'Best for images & video embeds. File must be “Anyone with the link”.',
    build: (id) => `https://lh3.googleusercontent.com/d/${id}`,
  },
  {
    label: 'Large thumbnail',
    note: 'Resizable preview via sz= (e.g. w2000). Handy for CMS/hero images.',
    build: (id) => `https://drive.google.com/thumbnail?id=${id}&sz=w2000`,
  },
  {
    label: 'Embed preview',
    note: 'iframe-friendly Drive preview page.',
    build: (id) => `https://drive.google.com/file/d/${id}/preview`,
  },
  {
    label: 'View page',
    note: 'Standard Drive share view URL.',
    build: (id) => `https://drive.google.com/file/d/${id}/view`,
  },
]

export function buildDriveLinks(id: string) {
  return DRIVE_LINK_KINDS.map((kind) => ({
    label: kind.label,
    note: kind.note,
    url: kind.build(id),
  }))
}
