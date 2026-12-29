// @vitest-environment happy-dom
import { mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { nextTick } from 'vue'
import { describe, expect, it } from 'vitest'
import type { Ticket } from '@/shared/projectTypes'
import TicketCard from './TicketCard.vue'

const ticket = {
  id: 't1',
  number: 1,
  title: 'Card',
  laneId: 'todo',
  pullRequestUrl: 'https://github.com/a/b/pull/1'
} as Ticket

const mountCard = (selected = false, fullAutoProps: { fullAuto?: boolean; overridingLaneName?: string } = {}) =>
  mount(TicketCard, {
    props: {
      ticket,
      cardFields: ['pullRequest'],
      selected,
      carried: false,
      agentRunning: false,
      fullAuto: false,
      assigneeName: '',
      ...fullAutoProps
    },
    global: { plugins: [createPinia()] }
  })

const SELECTION_EVENTS = ['open', 'toggle-select', 'select-range', 'context-menu']
const sentEvents = (card: ReturnType<typeof mountCard>) =>
  SELECTION_EVENTS.filter((eventName) => card.emitted(eventName))

describe('TicketCard Full auto badge (#396)', () => {
  it('shows auto when the ticket runs on Full auto, and nothing when it is off', () => {
    expect(mountCard(false, { fullAuto: true }).get('.full-auto-badge').text()).toBe('auto')
    expect(mountCard().find('.full-auto-badge').exists()).toBe(false)
  })

  it('says the lane is off and names it', () => {
    const badge = mountCard(false, { overridingLaneName: 'Release' }).get('.full-auto-badge.is-overridden')
    expect(badge.text()).toBe('auto · lane off')
    expect(badge.attributes('title')).toContain('Release has Full auto off')
  })
})

describe('TicketCard clicks (#362)', () => {
  it.each([
    ['plain', {}, 'open'],
    ['Command', { metaKey: true }, 'toggle-select'],
    ['Shift', { shiftKey: true }, 'select-range'],
    ['Command-Shift', { metaKey: true, shiftKey: true }, 'select-range']
  ])('%s click on the card sends only its own event', async (_name, modifiers, expectedEvent) => {
    const card = mountCard()
    await card.trigger('click', modifiers)
    expect(sentEvents(card)).toEqual([expectedEvent])
    expect(card.emitted(expectedEvent)).toEqual([['t1']])
  })

  it.each([
    ['plain', {}, 'toggle-select'],
    ['Shift', { shiftKey: true }, 'select-range']
  ])('%s click on the checkbox sends only its own event', async (_name, modifiers, expectedEvent) => {
    const card = mountCard()
    await card.get('.ticket-select').trigger('click', modifiers)
    expect(sentEvents(card)).toEqual([expectedEvent])
    expect(card.emitted(expectedEvent)).toHaveLength(1)
  })

  it('keeps a checked checkbox checked after a Shift-click', async () => {
    const card = mountCard(true)
    const checkbox = card.get<HTMLInputElement>('.ticket-select')
    await checkbox.trigger('click', { shiftKey: true })
    await nextTick()
    expect(checkbox.element.checked).toBe(true)
  })

  it.each([{}, { metaKey: true }, { shiftKey: true }])('leaves pull request link clicks alone', async (modifiers) => {
    const card = mountCard()
    await card.get('a').trigger('click', modifiers)
    expect(sentEvents(card)).toEqual([])
  })

  it('opens only the ticket menu on Control-click', async () => {
    const card = mountCard()
    await card.trigger('contextmenu', { ctrlKey: true })
    expect(sentEvents(card)).toEqual(['context-menu'])
  })

  it('marks a checked card', () => {
    expect(mountCard(true).classes()).toContain('ticket-selected')
    expect(mountCard(false).classes()).not.toContain('ticket-selected')
  })
})
