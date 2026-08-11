# Useful Stuff

[![CI](https://github.com/gautham-fyi/usefulstuff/actions/workflows/ci.yml/badge.svg)](https://github.com/gautham-fyi/usefulstuff/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](./LICENSE)

Static, client-side utility toolkit. Deploy as plain assets on Cloudflare Pages (or any static host).

**No login. No server compute. Files and text stay in the browser.**

> After you publish the GitHub repo, update badge / Security Advisory URLs if the owner or name differs from `gautham-fyi/usefulstuff`.

## Tools

- **Drive → CDN** — Google Drive share link → direct / CDN / embed URLs
- **PDF fill & sign** — fill AcroForm fields + stamp a signature
- **Image format** — convert between PNG / JPEG / WebP / AVIF / SVG
- **Image → favicon** — favicon.ico + PNG pack from any logo
- **Image compress** — resize + recompress to JPEG
- **Color from image** — sample HEX/RGB/HSL; paste from clipboard
- **QR code** — text/URL → PNG/SVG QR
- **Speed test** — ping / download / upload via Cloudflare
- **UUID / ID** — UUID v4/v7, Nano ID, ULID
- **OpenSSL keygen** — `openssl rand`-style hex/Base64 keys
- **Hash** — SHA digests of text or files
- **Timestamp** — Unix ↔ ISO with live clock
- **Base64** — encode / decode locally
- **JSON format** — pretty-print or minify

## Quick start

```bash
npm install
npm run dev
```

Requires Node.js 20+.

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Local Vite server |
| `npm run build` | Typecheck + production build → `dist/` |
| `npm run preview` | Serve the production build |
| `npm run deploy` | Build and deploy with Wrangler Pages |
| `npm test` | Unit + e2e |
| `npm run test:unit` | Vitest |
| `npm run test:e2e` | Playwright (builds + previews the app) |
| `npm run test:fixtures` | Regenerate fixtures under `test/` |

First-time e2e setup:

```bash
npx playwright install chromium
```

## Deploy (Cloudflare Pages)

```bash
npm run build
npx wrangler pages deploy dist
```

Or connect the GitHub repo in the Cloudflare dashboard:

| Setting | Value |
| --- | --- |
| Build command | `npm run build` |
| Build output directory | `dist` |
| Framework preset | Vite |

Free Pages tier is enough — this ships as plain static assets.

## Offline

After the first successful load, a service worker precaches the app shell, fonts, and tool chunks. Reload with no network and everything still works.

## Manual testing

Fixtures for every tool live in `test/`. Generate/refresh them with:

```bash
node test/generate-fixtures.mjs
```

Then follow `test/CHECKLIST.md`.

## Contributing

See [CONTRIBUTING.md](./CONTRIBUTING.md) for setup, how to add a tool, and PR expectations. Please follow the [Code of Conduct](./CODE_OF_CONDUCT.md).

Security reports: [SECURITY.md](./SECURITY.md).

## License

[MIT](./LICENSE)
