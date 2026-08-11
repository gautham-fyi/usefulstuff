#!/usr/bin/env node
/**
 * Generates fixtures under test/ for manually exercising every tool.
 * Run: node test/generate-fixtures.mjs
 */
import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib'

const root = dirname(fileURLToPath(import.meta.url))

async function ensure(dir) {
  await mkdir(dir, { recursive: true })
}

async function write(rel, data) {
  const path = join(root, rel)
  await ensure(dirname(path))
  await writeFile(path, data)
  console.log('wrote', rel)
}

function runPython(code) {
  const result = spawnSync('python3', ['-c', code], { encoding: 'utf8' })
  if (result.status !== 0) {
    throw new Error(result.stderr || result.stdout || 'python failed')
  }
}

async function generateImages() {
  const out = join(root, 'image-format')
  await ensure(out)
  await ensure(join(root, 'image-compress'))
  await ensure(join(root, 'image-to-favicon'))
  await ensure(join(root, 'pdf-fill-sign'))

  runPython(`
from PIL import Image, ImageDraw, ImageFont
import os

root = ${JSON.stringify(root)}

def save(path, img, **kwargs):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    img.save(path, **kwargs)
    print('wrote', os.path.relpath(path, root))

# Sample photo-like gradient for compress / format
w, h = 2400, 1600
img = Image.new('RGB', (w, h))
px = img.load()
for y in range(h):
    for x in range(w):
        px[x, y] = (
            int(40 + 180 * x / w),
            int(90 + 100 * y / h),
            int(160 + 60 * ((x + y) % 255) / 255),
        )
draw = ImageDraw.Draw(img)
draw.rectangle((80, 80, w - 80, h - 80), outline=(255, 255, 255), width=8)
draw.text((120, 120), 'Useful Stuff test image', fill=(255, 255, 255))

fmt = os.path.join(root, 'image-format')
save(os.path.join(fmt, 'sample.png'), img, format='PNG')
save(os.path.join(fmt, 'sample.jpg'), img, format='JPEG', quality=92)
save(os.path.join(fmt, 'sample.webp'), img, format='WEBP', quality=90)
try:
    save(os.path.join(fmt, 'sample.avif'), img, format='AVIF', quality=80)
except Exception as e:
    print('avif skipped:', e)

# Transparent PNG for JPEG-flatten tests
rgba = Image.new('RGBA', (640, 400), (0, 0, 0, 0))
d = ImageDraw.Draw(rgba)
d.ellipse((80, 40, 560, 360), fill=(31, 111, 74, 220))
d.rectangle((220, 140, 420, 260), fill=(240, 199, 94, 255))
save(os.path.join(fmt, 'transparent.png'), rgba, format='PNG')

# SVG (vector)
svg = '''<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <rect width="512" height="512" rx="64" fill="#1C2B24"/>
  <circle cx="256" cy="220" r="96" fill="#9BE7B5"/>
  <rect x="160" y="340" width="192" height="48" rx="12" fill="#F0C75E"/>
  <text x="256" y="470" text-anchor="middle" font-family="Arial, sans-serif" font-size="28" fill="#EEF1EB">SVG FIXTURE</text>
</svg>
'''
open(os.path.join(fmt, 'sample.svg'), 'w').write(svg)
print('wrote image-format/sample.svg')

# GIF + BMP
save(os.path.join(fmt, 'sample.gif'), img.resize((480, 320)), format='GIF')
save(os.path.join(fmt, 'sample.bmp'), img.resize((480, 320)), format='BMP')

# Compress: large noisy JPEG
big = img.resize((3200, 2133))
save(os.path.join(root, 'image-compress', 'large-photo.jpg'), big, format='JPEG', quality=95)

# Favicon source: bold square logo
logo = Image.new('RGBA', (1024, 1024), (28, 43, 36, 255))
ld = ImageDraw.Draw(logo)
ld.rounded_rectangle((96, 96, 928, 928), radius=96, fill=(155, 231, 181, 255))
ld.ellipse((320, 280, 704, 664), fill=(28, 43, 36, 255))
ld.rectangle((400, 720, 624, 800), fill=(240, 199, 94, 255))
save(os.path.join(root, 'image-to-favicon', 'logo.png'), logo, format='PNG')
save(os.path.join(root, 'image-to-favicon', 'logo-wide.png'), logo.resize((1280, 720)), format='PNG')

# Signature image for PDF tool
sig = Image.new('RGBA', (600, 200), (255, 255, 255, 0))
sd = ImageDraw.Draw(sig)
# faux ink stroke
pts = [(40, 140), (90, 80), (150, 150), (220, 70), (300, 130), (380, 90), (460, 150), (540, 60)]
sd.line(pts, fill=(20, 32, 25, 255), width=6, joint='curve')
sd.arc((480, 40, 580, 160), start=200, end=40, fill=(20, 32, 25, 255), width=5)
save(os.path.join(root, 'pdf-fill-sign', 'signature.png'), sig, format='PNG')
`)
}

async function generatePdf() {
  const pdfDoc = await PDFDocument.create()
  const page = pdfDoc.addPage([612, 792])
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica)
  const bold = await pdfDoc.embedFont(StandardFonts.HelveticaBold)

  page.drawText('Useful Stuff — Form Fixture', {
    x: 50,
    y: 740,
    size: 20,
    font: bold,
    color: rgb(0.08, 0.13, 0.1),
  })
  page.drawText('Fill the fields below, then stamp a signature.', {
    x: 50,
    y: 712,
    size: 11,
    font,
    color: rgb(0.25, 0.3, 0.27),
  })

  const form = pdfDoc.getForm()

  page.drawText('Full name', { x: 50, y: 660, size: 12, font })
  const name = form.createTextField('full_name')
  name.setText('Ada Lovelace')
  name.addToPage(page, { x: 50, y: 630, width: 260, height: 24 })

  page.drawText('Email', { x: 330, y: 660, size: 12, font })
  const email = form.createTextField('email')
  email.setText('ada@example.com')
  email.addToPage(page, { x: 330, y: 630, width: 230, height: 24 })

  page.drawText('Role', { x: 50, y: 590, size: 12, font })
  const role = form.createDropdown('role')
  role.addOptions(['Engineer', 'Designer', 'Founder', 'Other'])
  role.select('Engineer')
  role.addToPage(page, { x: 50, y: 560, width: 200, height: 24 })

  page.drawText('Agree to terms', { x: 50, y: 520, size: 12, font })
  const agree = form.createCheckBox('agree_terms')
  agree.check()
  agree.addToPage(page, { x: 50, y: 490, width: 18, height: 18 })

  page.drawText('Notes', { x: 50, y: 450, size: 12, font })
  const notes = form.createTextField('notes')
  notes.enableMultiline()
  notes.setText('Sample note for PDF fill & sign testing.')
  notes.addToPage(page, { x: 50, y: 360, width: 510, height: 80 })

  page.drawRectangle({
    x: 50,
    y: 120,
    width: 240,
    height: 100,
    borderColor: rgb(0.55, 0.6, 0.55),
    borderWidth: 1,
  })
  page.drawText('Signature area', {
    x: 60,
    y: 200,
    size: 11,
    font,
    color: rgb(0.4, 0.45, 0.4),
  })

  // Second blank-ish page for multi-page stamp tests
  const page2 = pdfDoc.addPage([612, 792])
  page2.drawText('Page 2 — stamp placement playground', {
    x: 50,
    y: 740,
    size: 16,
    font: bold,
  })
  page2.drawText('Use this page to test multi-page signature stamps.', {
    x: 50,
    y: 710,
    size: 11,
    font,
  })

  const bytes = await pdfDoc.save()
  await write('pdf-fill-sign/form-fixture.pdf', Buffer.from(bytes))

  // Plain PDF without fields
  const plain = await PDFDocument.create()
  const p = plain.addPage([612, 792])
  const f = await plain.embedFont(StandardFonts.Helvetica)
  p.drawText('Plain PDF (no AcroForm fields)', { x: 50, y: 720, size: 18, font: f })
  p.drawText('Use this to test signature-only workflow.', { x: 50, y: 690, size: 12, font: f })
  const plainBytes = await plain.save()
  await write('pdf-fill-sign/plain.pdf', Buffer.from(plainBytes))
}

async function generateTextFixtures() {
  await write(
    'drive-link/sample-links.txt',
    `# Paste these one at a time into Drive → CDN

https://drive.google.com/file/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms/view?usp=sharing
https://drive.google.com/open?id=1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms
1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms
https://docs.google.com/document/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms/edit
`,
  )

  await write(
    'base64/plain.txt',
    `Hello Useful Stuff — unicode ✓ café 日本語
Line two for encode/decode round trips.
`,
  )

  await write(
    'base64/encoded.txt',
    // "Useful Stuff base64 fixture" in UTF-8 base64
    'VXNlZnVsIFN0dWZmIGJhc2U2NCBmaXh0dXJlIOKYkyBjYWZlw6kg5pel5pys6Kqe\n',
  )

  await write(
    'json-format/messy.json',
    '{"name":"usefulstuff","tools":["drive-link","pdf-fill-sign","image-format","image-to-favicon","image-compress","speed-test","base64","json-format"],"nested":{"ok":true,"count":8,"tags":["static","offline","client-side"]},"note":"minify me then pretty-print me"}',
  )

  await write(
    'json-format/pretty.json',
    `{
  "invoice": "ZNT-INV-27-0018",
  "total": 1280.5,
  "items": [
    { "sku": "CDN-1", "qty": 2 },
    { "sku": "FAV-9", "qty": 1 }
  ]
}
`,
  )

  await write(
    'json-format/invalid.json',
    `{
  "broken": true,
  "trailing": "comma",
}
`,
  )

  await write(
    'speed-test/README.txt',
    `Speed test has no file fixture — open the tool online and click Start test.
Expect ping / download / upload against Cloudflare, plus optional ISP meta.
`,
  )
}

async function writeChecklist() {
  await write(
    'CHECKLIST.md',
    `# Manual test checklist

Open the app (\`npm run preview\` → http://127.0.0.1:4173/) and run through each tool with the fixtures below.

## 1. Drive → CDN
- File: \`drive-link/sample-links.txt\`
- Paste each URL/ID
- Confirm direct download, CDN, thumbnail, embed, and view links appear
- Copy button works

## 2. PDF fill & sign
- File: \`pdf-fill-sign/form-fixture.pdf\`
- Edit name/email/role/checkbox/notes
- Signature: draw on pad **or** upload \`pdf-fill-sign/signature.png\`
- Place stamp → drag to move → double-click to remove
- Switch to page 2 and stamp again
- Download with flatten on/off
- Also try \`pdf-fill-sign/plain.pdf\` (no form fields)

## 3. Image format
- Inputs in \`image-format/\`:
  - \`sample.png\` / \`sample.jpg\` / \`sample.webp\` / \`sample.svg\` / \`sample.gif\` / \`sample.bmp\`
  - \`transparent.png\` (check JPEG fills white)
  - \`sample.avif\` if generated
- Convert to each available output (PNG/JPEG/WebP/AVIF/SVG)
- Confirm quality slider re-encodes lossy formats

## 4. Image → favicon
- Files: \`image-to-favicon/logo.png\`, \`logo-wide.png\`
- Try Cover vs Contain, transparent vs solid background
- Download \`favicon.ico\` + PNGs + copy HTML snippet

## 5. Image compress
- File: \`image-compress/large-photo.jpg\`
- Move quality slider — size/status should update live
- Change max width and confirm dimensions drop

## 6. Speed test
- No asset — requires live internet
- Click **Start test**
- Confirm ping, download, upload populate

## 7. Base64
- Encode: paste \`base64/plain.txt\`
- Decode: paste \`base64/encoded.txt\`
- Copy result

## 8. JSON format
- Pretty: paste \`json-format/messy.json\` → Pretty
- Minify: paste \`json-format/pretty.json\` → Minify
- Error path: paste \`json-format/invalid.json\`

---

Regenerate binary fixtures anytime:

\`\`\`bash
node test/generate-fixtures.mjs
\`\`\`
`,
  )
}

await generateImages()
await generatePdf()
await generateTextFixtures()
await writeChecklist()
console.log('\nAll fixtures ready under test/')
