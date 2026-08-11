import { copyText, el, field, flash, panel } from '../lib/dom'

export function mountJsonFormat(root: HTMLElement) {
  const input = el('textarea', {
    class: 'input mono',
    rows: '12',
    placeholder: '{"paste":"json"}',
    spellcheck: 'false',
  }) as HTMLTextAreaElement

  const output = el('textarea', {
    class: 'input mono',
    rows: '12',
    readonly: true,
    placeholder: 'Pretty JSON appears here',
  }) as HTMLTextAreaElement

  const status = el('p', { class: 'status', text: 'Paste JSON to format or minify.' })

  const prettyBtn = el('button', { class: 'btn', type: 'button', text: 'Pretty' }) as HTMLButtonElement
  const minifyBtn = el('button', {
    class: 'btn btn-secondary',
    type: 'button',
    text: 'Minify',
  }) as HTMLButtonElement
  const copyBtn = el('button', {
    class: 'btn btn-secondary',
    type: 'button',
    text: 'Copy',
  }) as HTMLButtonElement

  const transform = (space: number | undefined) => {
    try {
      const parsed = JSON.parse(input.value)
      output.value = JSON.stringify(parsed, null, space)
      status.textContent = space ? 'Formatted.' : 'Minified.'
      status.dataset.state = 'ok'
    } catch (error) {
      output.value = ''
      status.textContent = error instanceof Error ? error.message : 'Invalid JSON.'
      status.dataset.state = 'error'
    }
  }

  prettyBtn.addEventListener('click', () => transform(2))
  minifyBtn.addEventListener('click', () => transform(undefined))
  copyBtn.addEventListener('click', async () => {
    if (!output.value) return
    if (await copyText(output.value)) flash(copyBtn)
  })

  root.append(
    panel('JSON format', [
      el('p', {
        class: 'lede',
        text: 'Pretty-print or minify JSON locally. Handy when debugging API payloads.',
      }),
      field('JSON', input),
      el('div', { class: 'actions' }, [prettyBtn, minifyBtn, copyBtn]),
      field('Result', output),
      status,
    ]),
  )
}
