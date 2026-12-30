// @vitest-environment happy-dom
import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, ref } from 'vue'
import { hideThenFocusNeighbour, useFloatingMenu, type MenuPoint } from './useFloatingMenu'

const heading = (id: string, focusable: boolean) => {
  const element = document.createElement('header')
  element.dataset.id = id
  if (focusable) element.tabIndex = 0
  document.body.append(element)
  return element
}

const headings = () => [...document.querySelectorAll<HTMLElement>('header')]
const isHeading = (id: string) => (element: HTMLElement) => element.dataset.id === id
const removeHeading = (id: string) => () => headings().find(isHeading(id))?.remove()

describe('hideThenFocusNeighbour', () => {
  afterEach(() => {
    document.body.innerHTML = ''
  })

  it('skips an unfocusable neighbour and focuses the next focusable one', async () => {
    heading('todo', true)
    heading('no-status', false)
    const done = heading('done', true)

    await hideThenFocusNeighbour(headings, isHeading('todo'), removeHeading('todo'))

    expect(document.activeElement).toBe(done)
  })

  it('falls back to the previous focusable item when none follows', async () => {
    const todo = heading('todo', true)
    heading('no-status', false)
    heading('done', true)

    await hideThenFocusNeighbour(headings, isHeading('done'), removeHeading('done'))

    expect(document.activeElement).toBe(todo)
  })
})

describe('useFloatingMenu', () => {
  const MENU_WIDTH = 200
  const MENU_HEIGHT = 100

  afterEach(() => {
    vi.restoreAllMocks()
  })

  const openMenuAt = (position: MenuPoint) => {
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(MENU_WIDTH)
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(MENU_HEIGHT)
    const close = vi.fn()
    let placement = ref(position)
    const Menu = defineComponent({
      setup() {
        const menuElement = ref<HTMLElement | null>(null)
        placement = useFloatingMenu(menuElement, position, close)
        return () => h('div', { ref: menuElement })
      }
    })
    const menu = mount(Menu)
    return { menu, close, placement }
  }

  it.each([
    ['stays where it was opened when it fits', () => ({ x: 50, y: 60 }), () => ({ x: 50, y: 60 })],
    [
      'moves inside from the bottom right corner',
      () => ({ x: window.innerWidth - 1, y: window.innerHeight - 1 }),
      () => ({ x: window.innerWidth - 208, y: window.innerHeight - 108 })
    ],
    ['moves inside from the top left corner', () => ({ x: 0, y: 0 }), () => ({ x: 8, y: 8 })]
  ])('%s', (_case, openedAt, shownAt) => {
    const { menu, placement } = openMenuAt(openedAt())
    expect(placement.value).toEqual(shownAt())
    menu.unmount()
  })

  it('closes when the window is resized, until the menu is gone', () => {
    const { menu, close } = openMenuAt({ x: 50, y: 60 })
    window.dispatchEvent(new Event('resize'))
    expect(close).toHaveBeenCalledTimes(1)
    menu.unmount()
    window.dispatchEvent(new Event('resize'))
    expect(close).toHaveBeenCalledTimes(1)
  })
})
