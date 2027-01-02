// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest'
import { isHeldEnterIgnored } from '@/heldEnterHarness'

const show = (html: string) => {
  document.body.innerHTML = html
  return document.querySelector<HTMLElement>('[data-target]')!
}

describe('#459 a held Enter', () => {
  afterEach(() => {
    document.body.innerHTML = ''
  })

  it.each([
    ['a button', '<button data-target>Open</button>'],
    ['a section heading', '<details><summary data-target>More</summary></details>']
  ])('is ignored on %s', (_name, html) => {
    expect(isHeldEnterIgnored(show(html))).toBe(true)
  })

  it.each([
    ['a text area', '<textarea data-target></textarea>'],
    ['a one-line field', '<input data-target>'],
    ['a link', '<a href="#" data-target>Site</a>'],
    ['a marked button', '<button data-repeats-while-held data-target>+</button>'],
    ['a button in a marked group', '<div data-repeats-while-held><button data-target>+</button></div>']
  ])('still works on %s', (_name, html) => {
    expect(isHeldEnterIgnored(show(html))).toBe(false)
  })

  it.each([
    ['the first press', { repeat: false }],
    ['a held Space', { key: ' ' }],
    ['a held Tab', { key: 'Tab' }]
  ])('leaves %s on a button alone', (_name, options) => {
    expect(isHeldEnterIgnored(show('<button data-target>Open</button>'), options)).toBe(false)
  })

  it.each(['shiftKey', 'metaKey', 'ctrlKey', 'altKey'])('is ignored with %s down', (modifier) => {
    expect(isHeldEnterIgnored(show('<button data-target>Open</button>'), { [modifier]: true })).toBe(true)
  })

  it('is ignored when a component keeps the key to itself', () => {
    const button = show('<section><button data-target>Open</button></section>')
    button.parentElement!.addEventListener('keydown', (event) => event.stopPropagation(), true)
    expect(isHeldEnterIgnored(button)).toBe(true)
  })
})
