// @vitest-environment happy-dom
import { mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { nextTick } from 'vue'
import { afterEach, describe, expect, it } from 'vitest'
import type { Ticket } from '@/shared/projectTypes'
import { defaultUiDemoValues, uiDemoValues } from '@/uiDemo'
import TicketCard from './TicketCard.vue'
import type { TicketLaunchProblem } from './board/useLaunchProblems'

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
    expect(card.emitted(expectedEvent)).toEqual([['t1']])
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

describe('TicketCard keys', () => {
  const CARD_EVENTS = [...SELECTION_EVENTS, 'move']
  const emittedByCard = (card: ReturnType<typeof mountCard>) =>
    CARD_EVENTS.flatMap((eventName) => (card.emitted(eventName) ?? []).map((payload) => [eventName, payload]))

  it.each([
    ['Enter', {}, 'open', ['t1']],
    [' ', {}, 'open', ['t1']],
    ['ArrowUp', { altKey: true }, 'move', ['up']],
    ['ArrowDown', { altKey: true }, 'move', ['down']],
    ['F10', { shiftKey: true }, 'context-menu', [{ x: 16, y: 16 }, 't1']],
    ['ContextMenu', {}, 'context-menu', [{ x: 16, y: 16 }, 't1']]
  ])('"%s" with %j sends only %s', async (key, modifiers, eventName, payload) => {
    const card = mountCard()
    await card.trigger('keydown', { key, ...modifiers })
    expect(emittedByCard(card)).toEqual([[eventName, payload]])
  })

  it.each(['ArrowUp', 'F10', 'a'])('ignores a plain "%s"', async (key) => {
    const card = mountCard()
    await card.trigger('keydown', { key })
    expect(emittedByCard(card)).toEqual([])
  })

  it.each(['.ticket-select', 'a'])('leaves keys pressed in %s to it', async (innerControl) => {
    const card = mountCard()
    await card.get(innerControl).trigger('keydown', { key: 'Enter' })
    expect(emittedByCard(card)).toEqual([])
  })
})

describe('TicketCard launch problems (#389)', () => {
  const agentRun = { at: 'x', startedAt: 'x', laneId: 'todo', output: 'No network', mode: 'terminal', status: 'failed', succeeded: false } as const
  const mountProblem = (launchProblem?: TicketLaunchProblem, launching = false) =>
    mount(TicketCard, {
      attachTo: document.body,
      props: {
        ticket: { ...ticket, agentRun },
        cardFields: [],
        selected: false,
        carried: false,
        agentRunning: false,
        fullAuto: true,
        assigneeName: '',
        launching,
        launchProblem
      },
      global: { plugins: [createPinia()] }
    })
  const retry = { retryNumber: 2, retryAt: Date.parse('2026-12-29T15:42:00'), failedRunStartedAt: 'x' }

  it('shows the reason and next try, with one ✕, whatever fields are hidden', () => {
    const card = mountProblem({ problem: 'launch-failed', reason: 'No network', retry })
    expect(card.text()).toContain('Launch failed')
    expect(card.get('.launch-problem-reason').attributes('title')).toBe('No network')
    expect(card.get('.launch-problem-next').text()).toMatch(/^Next try at 3:42\sPM$/)
    expect(card.findAll('.agent-status-failed')).toHaveLength(1)
    card.unmount()
  })

  it('keeps "Agent failed" with no launch problem, and hides it while launching', () => {
    expect(mountProblem().get('.agent-status').attributes('aria-label')).toBe('Agent failed')
    expect(mountProblem(undefined, true).find('.agent-status').exists()).toBe(false)
  })

  it('starts the agent without opening, selecting or dragging the card', async () => {
    const card = mountProblem({ problem: 'no-agent-started' })
    const button = card.get('button')
    expect(button.attributes('aria-label')).toBe('Start #1')
    await button.trigger('click', { metaKey: true })
    await button.trigger('dragstart')
    expect(card.emitted('start-agent')).toEqual([['t1']])
    expect(sentEvents(card)).toEqual([])
    expect(card.emitted('drag-start')).toBeUndefined()
    card.unmount()
  })

  it('moves keyboard focus to the card when the button goes away', async () => {
    const card = mountProblem({ problem: 'launch-failed', reason: 'No network' })
    card.get('button').element.focus()
    await card.setProps({ launchProblem: undefined, launching: true })
    expect(document.activeElement).toBe(card.element)
    card.unmount()
  })
})

describe('TicketCard waiting to start (#403)', () => {
  const waiting: TicketLaunchProblem = { problem: 'waiting-to-start' }

  it("shows the waiting state instead of the last run's status", async () => {
    const failedRun = { at: '2026-01-01T00:00:00.000Z', laneId: 'todo', output: '', status: 'blocked', mode: 'terminal' }
    const card = mountCard()
    await card.setProps({ ticket: { ...ticket, agentRun: failedRun } as Ticket })
    expect(card.find('.agent-status-blocked').exists()).toBe(true)
    await card.setProps({ launchProblem: waiting })
    expect(card.get('.launch-problem').text()).toContain('Waiting to start')
    expect(card.get('.launch-problem-waiting').text()).toBe('⋯')
    expect(card.find('.agent-status-blocked').exists()).toBe(false)
  })

  it("leaves the queue with Don't start, without opening or selecting the card", async () => {
    const card = mountCard()
    await card.setProps({ launchProblem: waiting })
    const button = card.get('.launch-problem button')
    expect(button.attributes()).toMatchObject({ 'aria-label': "Don't start #1", title: 'Take this ticket out of the start queue' })
    await button.trigger('click')
    expect(card.emitted('leave-queue')).toHaveLength(1)
    expect(card.emitted('start-agent')).toBeUndefined()
    expect(sentEvents(card)).toEqual([])
  })
})

describe('TicketCard active session look (#466)', () => {
  afterEach(() => {
    Object.assign(uiDemoValues, defaultUiDemoValues())
  })

  const mountWithRun = async (status: string, run: Record<string, unknown> = {}) => {
    const card = mountCard()
    const agentRun = { at: '2026-01-01T00:00:00.000Z', laneId: 'todo', output: '', mode: 'terminal', status, ...run }
    await card.setProps({ ticket: { ...ticket, agentRun } as Ticket, agentRunning: status === 'running' })
    return card
  }

  it.each([
    ['Agent running', {}],
    ['Script running', { runner: 'script' }]
  ])('glows for "%s" and keeps its label, and stops when the dot is chosen', async (label, run) => {
    uiDemoValues.activeSession = 'glow'
    const card = await mountWithRun('running', run)
    expect(card.classes()).toContain('ticket-agent-glow')
    expect(card.get('.agent-status-running').attributes()).toMatchObject({ role: 'img', 'aria-label': label })
    uiDemoValues.activeSession = 'dot'
    await nextTick()
    expect(card.classes()).not.toContain('ticket-agent-glow')
    expect(card.find('.agent-status-running').exists()).toBe(true)
  })

  it.each([
    ['succeeded', { succeeded: true }],
    ['failed', { succeeded: false }],
    ['blocked', {}],
    ['interrupted', {}]
  ])('does not glow for a %s run', async (status, run) => {
    uiDemoValues.activeSession = 'glow'
    const card = await mountWithRun(status, run)
    expect(card.find('.agent-status').exists()).toBe(true)
    expect(card.classes()).not.toContain('ticket-agent-glow')
  })

  it('does not glow without a run or while waiting to start', async () => {
    uiDemoValues.activeSession = 'glow'
    expect(mountCard().classes()).not.toContain('ticket-agent-glow')
    const card = await mountWithRun('running')
    await card.setProps({ launchProblem: { problem: 'waiting-to-start' } })
    expect(card.classes()).not.toContain('ticket-agent-glow')
  })
})
