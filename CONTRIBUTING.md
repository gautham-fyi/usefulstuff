# Contributing

Thanks for helping improve Useful Stuff. This is a static, client-side toolkit — keep that model intact.

## Ground rules

- **Stay local.** Tools must not upload user files or text to an application backend. Intentional third-party calls (e.g. Cloudflare speed test) are OK when the tool’s purpose requires them — document that in the tool blurb.
- **No accounts / no telemetry** unless discussed and agreed first.
- Be respectful. See [CODE_OF_CONDUCT.md](./CODE_OF_CONDUCT.md).
- Report security issues privately — see [SECURITY.md](./SECURITY.md).

## Setup

```bash
npm install
npx playwright install chromium   # first time only, for e2e
npm run dev
```

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Vite dev server |
| `npm run build` | Typecheck + production build |
| `npm test` | Unit (Vitest) + e2e (Playwright) |
| `npm run test:unit` | Vitest only |
| `npm run test:e2e` | Playwright only |
| `npm run test:fixtures` | Regenerate files under `test/` |

## Project layout

```
src/
  main.ts           # shell, path routing, home search, document meta
  lib/              # shared DOM / helpers
  tools/            # one module per tool + registry.ts
public/             # static assets (_headers, _redirects, favicons)
tests/unit/         # Vitest
tests/e2e/          # Playwright
test/               # manual fixtures + CHECKLIST.md
```

Routes are path-based (`/uuid`, `/base64`). Legacy `#/uuid` links are redirected automatically.
## Adding a tool

1. Create `src/tools/<id>.ts` that exports `mountXxx(root: HTMLElement)` and returns an optional cleanup function.
2. Register it in `src/tools/registry.ts` with `id`, `name`, `blurb`, `tag`, and `mount`.
3. Prefer helpers from `src/lib/dom.ts` (`el`, `field`, `panel`, `copyText`, `flash`) so UI stays consistent.
4. Heavy deps (PDF, QR, …) should be loaded with dynamic `import()` so the home shell stays small — see `pdf-fill-sign` / `qr-code` in the registry.
5. Add coverage:
   - Unit tests under `tests/unit/` when logic is pure / fixture-driven
   - E2e smoke under `tests/e2e/` for the main happy path
   - Fixtures / checklist entries under `test/` when useful for manual QA
6. Keep the privacy promise: process in-browser; no silent network I/O.

## Pull requests

- Keep PRs focused (one tool or one fix).
- Run `npm test` before opening the PR.
- Update the README tools list when you add or rename a tool.
- Describe what changed and how you verified it.

## License

By contributing, you agree that your contributions are licensed under the MIT License (see [LICENSE](./LICENSE)).
