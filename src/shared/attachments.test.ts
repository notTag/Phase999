import { describe, expect, it } from 'vitest'

import { assertSupportedAttachment, attachmentKindOf, attachmentNameFor } from './attachments'

const MEGABYTE = 1024 * 1024

describe('attachmentKindOf', () => {
  it.each([
    ['/shots/Login.PNG', 'image'],
    ['C:\\shots\\login.jpeg', 'image'],
    ['demo.Mp4', 'video'],
    ['report.2026.pdf', 'document']
  ])('reads %s as %s', (filePath, kind) => {
    expect(attachmentKindOf(filePath)).toBe(kind)
  })

  it.each(['README', '.png', '/shots.png/raw', 'archive.zip', 'trailing.'])('supports no file named %s', (filePath) => {
    expect(attachmentKindOf(filePath)).toBeUndefined()
  })
})

describe('assertSupportedAttachment', () => {
  it.each([
    ['shot.png', 20],
    ['demo.mp4', 100],
    ['spec.pdf', 100]
  ])('accepts %s at exactly %i MB and refuses one byte more', (fileName, maxMegabytes) => {
    const maxBytes = maxMegabytes * MEGABYTE
    expect(() => assertSupportedAttachment(`/files/${fileName}`, maxBytes)).not.toThrow()
    expect(() => assertSupportedAttachment(`/files/${fileName}`, maxBytes + 1)).toThrow(`${fileName} is larger than ${maxMegabytes} MB.`)
  })

  it('names the unsupported file without its folder', () => {
    expect(() => assertSupportedAttachment('/files/archive.zip', 1)).toThrow(/^Not a supported file: archive\.zip$/)
  })
})

describe('attachmentNameFor', () => {
  it.each([
    ['image/png', 'pasted.png'],
    ['image/jpeg', 'pasted.jpg'],
    ['image/gif', 'pasted.gif'],
    ['image/webp', 'pasted.webp']
  ])('names a pasted %s with no usable name %s', (mimeType, pastedName) => {
    expect(attachmentNameFor('', mimeType)).toBe(pastedName)
    expect(attachmentNameFor('blob', mimeType)).toBe(pastedName)
  })

  it('keeps a name that already has a supported extension', () => {
    expect(attachmentNameFor('shot.png', 'image/jpeg')).toBe('shot.png')
  })

  it('keeps the name of a file type that is never pasted, so the refusal can show it', () => {
    expect(attachmentNameFor('archive.zip', 'application/zip')).toBe('archive.zip')
  })
})
