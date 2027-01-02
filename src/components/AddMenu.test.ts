// @vitest-environment happy-dom
import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import AddMenu from '@/components/AddMenu.vue'

const runFirst = vi.fn()
const runSecond = vi.fn()

const mountMenu = (secondItem = {}) =>
  mount(AddMenu, {
    attachTo: document.body,
    props: {
      name: 'Add',
      items: [
        { label: 'First', run: runFirst },
        { label: 'Second', info: 'What it does', run: runSecond, ...secondItem }
      ]
    }
  })

let menu: ReturnType<typeof mountMenu>
const trigger = () => menu.get<HTMLButtonElement>('button[aria-label="Add"]')
const item = (label: string) => menu.findAll('[data-menu-item]').find((button) => button.text() === label)!
const isOpen = () => menu.find('.add-menu-popover').exists()
const open = async () => {
  await trigger().trigger('click')
  await flushPromises()
}
const press = async (key: string, init: KeyboardEventInit = {}) => {
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init })
  document.activeElement!.dispatchEvent(event)
  await flushPromises()
  return event
}

beforeEach(() => {
  runFirst.mockReset()
  runSecond.mockReset()
  menu = mountMenu()
})
afterEach(() => menu.unmount())

describe('#470 AddMenu', () => {
  it('has a tooltip and an accessible name', () => {
    expect(trigger().attributes()).toMatchObject({ title: 'Add', 'aria-label': 'Add', 'aria-expanded': 'false' })
  })

  it('focuses the first item and moves between items with the arrow keys', async () => {
    await open()
    expect(document.activeElement).toBe(item('First').element)
    await press('ArrowDown')
    expect(document.activeElement).toBe(item('Second').element)
    await press('ArrowDown')
    expect(document.activeElement).toBe(item('First').element)
    await press('ArrowUp')
    expect(document.activeElement).toBe(item('Second').element)
  })

  it('runs the choice once, closed and with focus already back on the button', async () => {
    await open()
    runSecond.mockImplementation(() => expect(document.activeElement).toBe(trigger().element))
    await item('Second').trigger('click')
    expect(runSecond).toHaveBeenCalledTimes(1)
    expect(runFirst).not.toHaveBeenCalled()
    expect(isOpen()).toBe(false)
  })

  it('keeps Escape from the page and returns focus to the button', async () => {
    const pageListener = vi.fn()
    window.addEventListener('keydown', pageListener)
    await open()
    await press('Escape')
    expect(isOpen()).toBe(false)
    expect(document.activeElement).toBe(trigger().element)
    expect(pageListener).not.toHaveBeenCalled()
    await press('Escape')
    expect(pageListener).toHaveBeenCalledTimes(1)
    window.removeEventListener('keydown', pageListener)
  })

  it('closes on a second click, a press outside and when focus leaves', async () => {
    await open()
    await trigger().trigger('click')
    expect(isOpen()).toBe(false)

    await open()
    document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }))
    await flushPromises()
    expect(isOpen()).toBe(false)

    await open()
    await menu.trigger('focusout', { relatedTarget: document.body })
    expect(isOpen()).toBe(false)
  })

  it('shows the info without running the action or closing', async () => {
    await open()
    await menu.get('.info-tip-button').trigger('click')
    expect(runSecond).not.toHaveBeenCalled()
    expect(isOpen()).toBe(true)
  })

  it('ignores a held Enter on the button and the items', async () => {
    trigger().element.focus()
    expect((await press('Enter', { repeat: true })).defaultPrevented).toBe(true)
    await open()
    expect((await press('Enter', { repeat: true })).defaultPrevented).toBe(true)
  })

  it('skips an item that gets disabled while open, and Escape still closes', async () => {
    await open()
    await menu.setProps({
      items: [
        { label: 'First', disabledReason: 'Busy', run: runFirst },
        { label: 'Second', disabledReason: 'Busy', run: runSecond }
      ]
    })
    expect(menu.findAll('.add-menu-reason').map((reason) => reason.text())).toEqual(['Busy', 'Busy'])
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await flushPromises()
    expect(isOpen()).toBe(false)
  })
})
