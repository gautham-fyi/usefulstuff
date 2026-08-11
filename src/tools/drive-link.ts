import { copyText, el, field, flash, panel } from '../lib/dom'
import { DRIVE_LINK_KINDS, extractDriveId } from '../lib/drive-links'

export function mountDriveLink(root: HTMLElement) {
  const input = el('input', {
    class: 'input',
    type: 'text',
    placeholder: 'Paste a Drive share link or file ID',
    autocomplete: 'off',
    spellcheck: 'false',
  }) as HTMLInputElement

  const status = el('p', { class: 'status', text: 'Waiting for a link…' })
  const results = el('div', { class: 'result-list' })

  const render = () => {
    const id = extractDriveId(input.value)
    results.replaceChildren()

    if (!id) {
      status.textContent = input.value.trim()
        ? 'Couldn’t find a file ID in that input.'
        : 'Waiting for a link…'
      status.dataset.state = input.value.trim() ? 'error' : 'idle'
      return
    }

    status.textContent = `File ID: ${id}`
    status.dataset.state = 'ok'

    for (const kind of DRIVE_LINK_KINDS) {
      const url = kind.build(id)
      const urlInput = el('input', {
        class: 'input mono',
        type: 'text',
        readonly: true,
        value: url,
      }) as HTMLInputElement

      const copyBtn = el('button', {
        class: 'btn btn-secondary',
        type: 'button',
        text: 'Copy',
      }) as HTMLButtonElement

      copyBtn.addEventListener('click', async () => {
        if (await copyText(url)) flash(copyBtn)
      })

      results.append(
        el('article', { class: 'result-card' }, [
          el('div', { class: 'result-meta' }, [
            el('h3', { text: kind.label }),
            el('p', { text: kind.note }),
          ]),
          el('div', { class: 'result-row' }, [urlInput, copyBtn]),
        ]),
      )
    }
  }

  input.addEventListener('input', render)
  input.addEventListener('paste', () => queueMicrotask(render))

  root.append(
    panel('Google Drive → CDN links', [
      el('p', {
        class: 'lede',
        text: 'Turn a share link into direct, embed, and CDN-style URLs. Files must be shared as “Anyone with the link”. Nothing leaves your browser.',
      }),
      field('Drive URL or file ID', input),
      status,
      results,
    ]),
  )

  render()
}
