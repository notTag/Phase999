// @vitest-environment happy-dom
import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import type { SwimLane } from '@/shared/projectTypes'
import LaneContextMenu from './LaneContextMenu.vue'

const lane = { id: 'todo', name: 'Todo' } as SwimLane

const mountMenu = () =>
  mount(LaneContextMenu, { props: { lane, position: { x: 10, y: 10 } }, attachTo: document.body })

const itemLabels = (wrapper: ReturnType<typeof mountMenu>) => wrapper.findAll('[role="menuitem"]').map((item) => item.text())

describe('LaneContextMenu', () => {
  afterEach(() => {
    document.body.innerHTML = ''
  })

  it('offers New ticket, Swimlane settings and Hide under the lane name', () => {
    const wrapper = mountMenu()
    expect(wrapper.find('.context-menu-header').text()).toBe('Todo')
    expect(itemLabels(wrapper)).toEqual(['New ticket', 'Swimlane settings', 'Hide Todo'])
    wrapper.unmount()
  })

  it('focuses the first item and wraps arrow focus', async () => {
    const wrapper = mountMenu()
    const [newTicket, settings, hide] = wrapper.findAll('[role="menuitem"]').map((item) => item.element)
    expect(document.activeElement).toBe(newTicket)
    await wrapper.trigger('keydown', { key: 'ArrowDown' })
    expect(document.activeElement).toBe(settings)
    await wrapper.trigger('keydown', { key: 'ArrowDown' })
    expect(document.activeElement).toBe(hide)
    await wrapper.trigger('keydown', { key: 'ArrowDown' })
    expect(document.activeElement).toBe(newTicket)
    await wrapper.trigger('keydown', { key: 'ArrowUp' })
    expect(document.activeElement).toBe(hide)
    wrapper.unmount()
  })

  it('emits the picked item', async () => {
    const wrapper = mountMenu()
    const [newTicket, settings, hide] = wrapper.findAll('[role="menuitem"]')
    await newTicket.trigger('click')
    await settings.trigger('click')
    await hide.trigger('click')
    expect(wrapper.emitted('newTicket')).toHaveLength(1)
    expect(wrapper.emitted('openSettings')).toHaveLength(1)
    expect(wrapper.emitted('hide')).toHaveLength(1)
    wrapper.unmount()
  })

  it('closes on Tab', async () => {
    const wrapper = mountMenu()
    await wrapper.trigger('keydown', { key: 'Tab' })
    expect(wrapper.emitted('close')).toHaveLength(1)
    wrapper.unmount()
  })

  it('closes on a pointer press outside', () => {
    const wrapper = mountMenu()
    document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
    expect(wrapper.emitted('close')).toHaveLength(1)
    wrapper.unmount()
  })
})
