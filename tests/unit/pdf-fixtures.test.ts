import { PDFDocument, StandardFonts } from 'pdf-lib'
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const fixtures = join(fileURLToPath(new URL('.', import.meta.url)), '../../test')

describe('pdf fixtures', () => {
  it('form-fixture.pdf has fillable fields', async () => {
    const bytes = readFileSync(join(fixtures, 'pdf-fill-sign/form-fixture.pdf'))
    const pdf = await PDFDocument.load(bytes)
    const fields = pdf.getForm().getFields().map((f) => f.getName())
    expect(fields).toEqual(
      expect.arrayContaining(['full_name', 'email', 'role', 'agree_terms', 'notes']),
    )
    expect(pdf.getPageCount()).toBe(2)
  })

  it('plain.pdf has no form fields', async () => {
    const bytes = readFileSync(join(fixtures, 'pdf-fill-sign/plain.pdf'))
    const pdf = await PDFDocument.load(bytes)
    expect(pdf.getForm().getFields()).toHaveLength(0)
  })

  it('can fill and save a form fixture', async () => {
    const bytes = readFileSync(join(fixtures, 'pdf-fill-sign/form-fixture.pdf'))
    const pdf = await PDFDocument.load(bytes)
    const form = pdf.getForm()
    form.getTextField('full_name').setText('Test Runner')
    form.getTextField('email').setText('test@example.com')
    const font = await pdf.embedFont(StandardFonts.Helvetica)
    void font
    const out = await pdf.save()
    const reloaded = await PDFDocument.load(out)
    expect(reloaded.getForm().getTextField('full_name').getText()).toBe('Test Runner')
  })
})
