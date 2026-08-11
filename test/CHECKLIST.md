# Manual test checklist

Open the app (`npm run preview` → http://127.0.0.1:4173/) and run through each tool with the fixtures below.

## 1. Drive → CDN
- File: `drive-link/sample-links.txt`
- Paste each URL/ID
- Confirm direct download, CDN, thumbnail, embed, and view links appear
- Copy button works

## 2. PDF fill & sign
- File: `pdf-fill-sign/form-fixture.pdf`
- Edit name/email/role/checkbox/notes
- Signature: draw on pad **or** upload `pdf-fill-sign/signature.png`
- Place stamp → drag to move → double-click to remove
- Switch to page 2 and stamp again
- Download with flatten on/off
- Also try `pdf-fill-sign/plain.pdf` (no form fields)

## 3. Image format
- Inputs in `image-format/`:
  - `sample.png` / `sample.jpg` / `sample.webp` / `sample.svg` / `sample.gif` / `sample.bmp`
  - `transparent.png` (check JPEG fills white)
  - `sample.avif` if generated
- Convert to each available output (PNG/JPEG/WebP/AVIF/SVG)
- Confirm quality slider re-encodes lossy formats

## 4. Image → favicon
- Files: `image-to-favicon/logo.png`, `logo-wide.png`
- Try Cover vs Contain, transparent vs solid background
- Download `favicon.ico` + PNGs + copy HTML snippet

## 5. Image compress
- File: `image-compress/large-photo.jpg`
- Move quality slider — size/status should update live
- Change max width and confirm dimensions drop

## 6. Color from image
- File: `image-format/sample.png` or paste from clipboard
- Click canvas to sample · Copy HEX/RGB/HSL
- Recent chips re-select + copy

## 7. Speed test
- No asset — requires live internet
- Click **Start test**
- Confirm ping, download, upload populate

## 8. Base64
- Encode: paste `base64/plain.txt`
- Decode: paste `base64/encoded.txt`
- Copy result

## 9. JSON format
- Pretty: paste `json-format/messy.json` → Pretty
- Minify: paste `json-format/pretty.json` → Minify
- Error path: paste `json-format/invalid.json`

## 10. UUID / ID
- Switch type UUID v4 / v7 / Nano ID / ULID
- Change count, Generate, Copy all

## 11. OpenSSL keygen
- Preset 32 bytes + hex → 64 hex chars
- Switch to Base64, copy openssl equivalent command

## 12. Hash
- Text source: type `hello` → SHA-256 matches known digest
- File source: drop any small file

## 13. QR code
- Paste a URL → preview appears
- Download PNG and SVG

## 14. Timestamp
- Paste `1710000000` → ISO UTC around 2024-03-09
- Use now / live clock ticks

---

Regenerate binary fixtures anytime:

```bash
node test/generate-fixtures.mjs
```
