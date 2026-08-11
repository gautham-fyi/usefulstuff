export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Record<string, string | boolean | number | undefined> = {},
  children: (Node | string)[] = [],
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag)
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === false) continue
    if (key === 'class') {
      node.className = String(value)
      continue
    }
    if (key === 'text') {
      node.textContent = String(value)
      continue
    }
    if (key === 'html') {
      node.innerHTML = String(value)
      continue
    }
    if (value === true) {
      node.setAttribute(key, '')
      continue
    }
    node.setAttribute(key, String(value))
  }
  for (const child of children) {
    node.append(typeof child === 'string' ? document.createTextNode(child) : child)
  }
  return node
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    const area = document.createElement('textarea')
    area.value = text
    area.style.position = 'fixed'
    area.style.left = '-9999px'
    document.body.append(area)
    area.select()
    const ok = document.execCommand('copy')
    area.remove()
    return ok
  }
}

export function flash(button: HTMLButtonElement, label = 'Copied') {
  const previous = button.textContent
  button.textContent = label
  button.disabled = true
  window.setTimeout(() => {
    button.textContent = previous
    button.disabled = false
  }, 1200)
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const a = el('a', { href: url, download: filename })
  a.click()
  URL.revokeObjectURL(url)
}

export function field(label: string, control: HTMLElement, hint?: string) {
  return el('label', { class: 'field' }, [
    el('span', { class: 'field-label', text: label }),
    control,
    ...(hint ? [el('span', { class: 'field-hint', text: hint })] : []),
  ])
}

export function panel(title: string, children: Node[]) {
  return el('section', { class: 'panel' }, [
    el('h2', { class: 'panel-title', text: title }),
    ...children,
  ])
}
