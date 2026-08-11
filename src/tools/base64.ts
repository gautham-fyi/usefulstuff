import { copyText, el, field, flash, panel } from '../lib/dom'

export function mountBase64(root: HTMLElement) {
  const mode = el('select', { class: 'input' }, [
    el('option', { value: 'encode', text: 'Text → Base64' }),
    el('option', { value: 'decode', text: 'Base64 → Text' }),
  ]) as HTMLSelectElement

  const input = el('textarea', {
    class: 'input mono',
    rows: '8',
    placeholder: 'Paste text or Base64…',
    spellcheck: 'false',
  }) as HTMLTextAreaElement

  const output = el('textarea', {
    class: 'input mono',
    rows: '8',
    readonly: true,
    placeholder: 'Result appears here',
  }) as HTMLTextAreaElement

  const status = el('p', { class: 'status', text: 'Ready.' })
  const copyBtn = el('button', {
    class: 'btn btn-secondary',
    type: 'button',
    text: 'Copy result',
  }) as HTMLButtonElement

  const run = () => {
    try {
      if (mode.value === 'encode') {
        output.value = btoa(unescape(encodeURIComponent(input.value)))
      } else {
        output.value = decodeURIComponent(escape(atob(input.value.trim())))
      }
      status.textContent = 'Converted locally.'
      status.dataset.state = 'ok'
    } catch {
      output.value = ''
      status.textContent = 'Invalid Base64 input.'
      status.dataset.state = 'error'
    }
  }

  copyBtn.addEventListener('click', async () => {
    if (!output.value) return
    if (await copyText(output.value)) flash(copyBtn)
  })

  input.addEventListener('input', run)
  mode.addEventListener('change', run)

  root.append(
    panel('Base64', [
      el('p', {
        class: 'lede',
        text: 'Encode or decode Base64 strings without a round trip to a server.',
      }),
      field('Mode', mode),
      field('Input', input),
      field('Output', output),
      el('div', { class: 'actions' }, [copyBtn]),
      status,
    ]),
  )
}
