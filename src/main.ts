import '@fontsource/syne/500.css'
import '@fontsource/syne/600.css'
import '@fontsource/syne/700.css'
import '@fontsource/syne/800.css'
import '@fontsource/ibm-plex-mono/400.css'
import '@fontsource/ibm-plex-mono/500.css'
import { registerSW } from 'virtual:pwa-register'
import './style.css'
import { el } from './lib/dom'
import { getTool, tools } from './tools/registry'
import type { Tool } from './tools/types'

registerSW({ immediate: true })

const SITE_NAME = 'Useful Stuff'
const GITHUB_URL = 'https://github.com/gautham-fyi/usefulstuff'
const DEFAULT_DESCRIPTION =
  'Client-side utility tools. No accounts, no uploads to a server — works offline after first visit.'

const appEl = document.querySelector<HTMLDivElement>('#app')
if (!appEl) throw new Error('#app missing')
const app = appEl

/** Migrate legacy hash routes (`#/uuid`) to path routes (`/uuid`). */
function migrateHashRoute() {
  const raw = location.hash.replace(/^#\/?/, '').trim()
  if (!raw) return
  const id = raw.split(/[/?#]/)[0] || ''
  if (!id) {
    history.replaceState(null, '', `${location.pathname}${location.search}`)
    return
  }
  history.replaceState(null, '', `/${id}${location.search}`)
}

function currentRoute(): string | null {
  const path = location.pathname.replace(/^\/+|\/+$/g, '')
  if (!path) return null
  return path.split('/')[0] || null
}

function navigate(id: string | null) {
  const next = id ? `/${id}` : '/'
  const current = `${location.pathname}${location.search}` || '/'
  if (current !== next) {
    history.pushState(null, '', next)
  }
  rerender()
}

function upsertMeta(attr: 'name' | 'property', key: string, content: string) {
  let node = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${CSS.escape(key)}"]`)
  if (!node) {
    node = document.createElement('meta')
    node.setAttribute(attr, key)
    document.head.append(node)
  }
  node.content = content
}

function absoluteUrl(path: string) {
  return new URL(path, location.origin).href
}

function syncPageMeta(tool: Tool | undefined) {
  const title = tool ? `${tool.name} · ${SITE_NAME}` : SITE_NAME
  const description = tool?.blurb ?? DEFAULT_DESCRIPTION
  const path = tool ? `/${tool.id}` : '/'
  const pageUrl = absoluteUrl(path)
  const imageUrl = absoluteUrl('/android-chrome-512x512.png')

  document.title = title

  upsertMeta('name', 'description', description)
  upsertMeta('property', 'og:site_name', SITE_NAME)
  upsertMeta('property', 'og:type', 'website')
  upsertMeta('property', 'og:title', title)
  upsertMeta('property', 'og:description', description)
  upsertMeta('property', 'og:url', pageUrl)
  upsertMeta('property', 'og:image', imageUrl)
  upsertMeta('name', 'twitter:card', 'summary')
  upsertMeta('name', 'twitter:title', title)
  upsertMeta('name', 'twitter:description', description)
  upsertMeta('name', 'twitter:image', imageUrl)

  let canonical = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]')
  if (!canonical) {
    canonical = document.createElement('link')
    canonical.rel = 'canonical'
    document.head.append(canonical)
  }
  canonical.href = pageUrl
}

let homeQuery = ''

function matchesTool(query: string, tool: (typeof tools)[number]) {
  const q = query.trim().toLowerCase()
  if (!q) return true
  return [tool.name, tool.tag, tool.blurb, tool.id].join(' ').toLowerCase().includes(q)
}

function renderHome(outlet: HTMLElement) {
  const search = el('input', {
    class: 'input tool-search',
    type: 'search',
    placeholder: 'Search tools…',
    value: homeQuery,
    autocomplete: 'off',
    spellcheck: 'false',
    'aria-label': 'Search tools',
  }) as HTMLInputElement

  const grid = el('div', { class: 'tool-grid', role: 'list' })
  const empty = el('p', {
    class: 'search-empty',
    text: 'No tools match that search.',
    hidden: true,
  })

  const paint = () => {
    const filtered = tools.filter((tool) => matchesTool(homeQuery, tool))
    grid.replaceChildren(
      ...filtered.map((tool) => {
        const card = el(
          'button',
          {
            class: 'tool-card',
            type: 'button',
            role: 'listitem',
          },
          [
            el('span', { class: 'tool-tag', text: tool.tag }),
            el('span', { class: 'tool-name', text: tool.name }),
            el('span', { class: 'tool-blurb', text: tool.blurb }),
          ],
        ) as HTMLButtonElement
        card.addEventListener('click', () => navigate(tool.id))
        return card
      }),
    )
    empty.hidden = filtered.length > 0
  }

  search.addEventListener('input', () => {
    homeQuery = search.value
    paint()
  })

  paint()

  outlet.append(
    el('section', { class: 'hero' }, [
      el('p', { class: 'eyebrow', text: 'Browser-only utilities' }),
      el('h1', { text: 'Useful Stuff' }),
    ]),
    el('div', { class: 'tool-search-wrap' }, [search]),
    grid,
    empty,
  )

  queueMicrotask(() => {
    if (homeQuery) search.focus()
  })
}

function brandMark() {
  return el('span', {
    class: 'brand-mark',
    'aria-hidden': 'true',
    html: `<svg viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect class="mark-tile" width="32" height="32" rx="8"/>
      <path class="mark-u" d="M8.25 7.25h4.25v11.35c0 1.95 1.25 3.15 3.15 3.15s3.15-1.2 3.15-3.15V7.25H23v11.5c0 4.2-2.95 7-7.05 7s-7.7-2.8-7.7-7V7.25Z"/>
      <rect class="mark-chip" x="20.75" y="7.25" width="4.25" height="4.25" rx="1.15"/>
    </svg>`,
  })
}

function render() {
  const route = currentRoute()
  const tool = getTool(route)
  let cleanup: void | (() => void) = undefined

  // Unknown paths fall back to home with a clean URL.
  if (route && !tool && location.pathname !== '/') {
    history.replaceState(null, '', '/')
  }

  syncPageMeta(tool)

  app.replaceChildren()

  const brand = el('a', { class: 'brand', href: '/' }, [
    brandMark(),
    el('span', { class: 'brand-name', text: 'Useful Stuff' }),
  ]) as HTMLAnchorElement
  brand.addEventListener('click', (event) => {
    event.preventDefault()
    navigate(null)
  })

  const github = el(
    'a',
    {
      class: 'header-github',
      href: GITHUB_URL,
      target: '_blank',
      rel: 'noopener noreferrer',
    },
    [
      el('span', {
        class: 'header-github-icon',
        'aria-hidden': 'true',
        html: `<svg viewBox="0 0 16 16" width="16" height="16" fill="currentColor" xmlns="http://www.w3.org/2000/svg"><path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27s1.36.09 2 .27c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8Z"/></svg>`,
      }),
      el('span', { text: 'GitHub' }),
    ],
  )

  const header = el('header', { class: 'site-header' }, [brand, github])

  const main = el('main', { class: 'site-main' })

  if (tool) {
    const back = el('button', {
      class: 'back',
      type: 'button',
      text: '← All tools',
    }) as HTMLButtonElement
    back.addEventListener('click', () => navigate(null))
    main.append(back)
    cleanup = tool.mount(main)
  } else {
    renderHome(main)
  }

  app.append(header, main)

  return cleanup
}

let activeCleanup: void | (() => void)
const rerender = () => {
  if (typeof activeCleanup === 'function') activeCleanup()
  activeCleanup = render()
}

migrateHashRoute()
window.addEventListener('popstate', rerender)
rerender()
