// @vitest-environment happy-dom
import { flushPromises, shallowMount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { computed, ref } from 'vue'
import { phase999Api } from '@/services/phase999Api'
import type { TabFind, TabFocusResult, Ticket, TicketAgentRun } from '@/shared/projectTypes'
import TicketModal from './TicketModal.vue'
import { NO_NEIGHBOURS } from './neighbourIds'

const buildLane = { id: 'build', name: 'Build', position: 0, agentPrompt: '' }
const board = { lanes: [buildLane], tickets: [] }
const storeStub = new Proxy({} as Record<string, unknown>, {
  get: (target, key: string) => target[key] ?? (async () => undefined)
})

vi.mock('vue-router', () => ({ useRoute: () => ({ params: { projectPath: '/project' } }) }))
vi.mock('./boardContext', () => ({
  useBoardContext: () => ({
    store: storeStub,
    openInStore: { selectedId: 'terminal', selectedTarget: { id: 'terminal', label: 'Terminal' } },
    projectPath: computed(() => '/project'),
    project: computed(() => undefined),
    board: computed(() => board),
    users: computed(() => []),
    agents: computed(() => []),
    preferences: ref({ hiddenModalFields: [] }),
    savePreferences: vi.fn(),
    laneName: () => 'Build',
    laneNextLaneId: () => undefined,
    nextLaneOptionsFor: () => [],
    pickableLanes: () => [],
    laneOfTicket: () => buildLane,
    promptContext: () => ({ lanes: board.lanes })
  })
}))

const GONE = 'That tab is no longer open.'
const GONE_OR_RENAMED = "Couldn't find that tab. It may be closed, or the agent renamed it."
const ACTIVE = "Bring this ticket's agent tab to the front"
const FOUND: TabFind = { outcome: 'found', reference: 'tab-1' }
const NOT_FOUND: TabFind = { outcome: 'not-found' }
const STARTED_AT = '2026-12-04T00:00:00.000Z'

interface Deferred<T> {
  promise: Promise<T>
  resolve: (value: T) => void
  reject: (error: Error) => void
}

const deferred = <T>(): Deferred<T> => {
  const settlers = {} as Omit<Deferred<T>, 'promise'>
  const promise = new Promise<T>((resolve, reject) => Object.assign(settlers, { resolve, reject }))
  return { promise, ...settlers }
}

const ticketWithRun = (run: Partial<TicketAgentRun> = {}, id = 't1') =>
  ({
    id,
    number: 1,
    title: 'Ticket',
    description: '',
    laneId: 'build',
    createdAt: '2026-12-04T00:00:00.000Z',
    agentRun: { laneId: 'build', at: STARTED_AT, startedAt: STARTED_AT, launchedAt: '2026-12-04T00:00:05.000Z', status: 'running', output: '', mode: 'terminal', terminalId: 'ghostty', tabTitle: '1-Build', ...run }
  }) as Ticket

describe('TicketModal Go to tab check (#410)', () => {
  const mountedModals: VueWrapper[] = []
  const findTab = vi.spyOn(phase999Api, 'findTerminalTab')
  const focusTab = vi.spyOn(phase999Api, 'focusTerminalTab')

  beforeEach(() => {
    setActivePinia(createPinia())
    vi.spyOn(phase999Api, 'canFocusTerminalTab').mockReturnValue(true)
    findTab.mockReset().mockResolvedValue(FOUND)
    focusTab.mockReset().mockResolvedValue('focused')
  })

  afterEach(() => mountedModals.splice(0).forEach((modal) => modal.unmount()))

  const openTicket = async (ticket = ticketWithRun()) => {
    const modal = shallowMount(TicketModal, { props: { ticket, boardView: 'lanes', neighbours: NO_NEIGHBOURS } })
    mountedModals.push(modal)
    await flushPromises()
    return modal
  }
  const goToTabButton = (modal: VueWrapper) => modal.findAll('button').find((button) => button.text() === '↗ Go to tab')!
  const announcement = (modal: VueWrapper) => modal.get('.go-to-tab-announcement').text()
  const clickGoToTab = async (modal: VueWrapper) => {
    await goToTabButton(modal).trigger('click')
    await flushPromises()
  }
  const refocusWindow = async () => {
    window.dispatchEvent(new Event('focus'))
    await flushPromises()
  }
  const expectButton = (modal: VueWrapper, { inactive, tooltip }: { inactive: boolean; tooltip: string }) => {
    const { 'aria-disabled': ariaDisabled, disabled, title } = goToTabButton(modal).attributes()
    expect({ ariaDisabled, disabled, title }).toEqual({ ariaDisabled: String(inactive), disabled: undefined, title: tooltip })
  }

  it.each<TabFind>([FOUND, { outcome: 'ambiguous' }, { outcome: 'split-panes' }])('stays active for an open tab: $outcome', async (tabFind) => {
    findTab.mockResolvedValue(tabFind)
    const modal = await openTicket()
    expect(findTab).toHaveBeenCalledExactlyOnceWith('ghostty', '1-Build')
    expect(focusTab).not.toHaveBeenCalled()
    expectButton(modal, { inactive: false, tooltip: ACTIVE })
  })

  it.each([['ghostty', GONE], ['iterm2', GONE_OR_RENAMED]])('is inactive without a label or announcement when %s has no such tab', async (terminalId, tooltip) => {
    findTab.mockResolvedValue(NOT_FOUND)
    const modal = await openTicket(ticketWithRun({ terminalId }))
    expectButton(modal, { inactive: true, tooltip })
    expect(modal.find('.go-to-tab-error').exists()).toBe(false)
    expect(announcement(modal)).toBe('')
    await clickGoToTab(modal)
    expect(focusTab).not.toHaveBeenCalled()
  })

  it('stays active while the first check runs and when it fails', async () => {
    const check = deferred<TabFind>()
    findTab.mockReturnValue(check.promise)
    const modal = await openTicket()
    expectButton(modal, { inactive: false, tooltip: ACTIVE })
    check.reject(new Error('Ghostty didn\'t list its tabs'))
    await flushPromises()
    expectButton(modal, { inactive: false, tooltip: ACTIVE })
    expect(modal.find('.go-to-tab-error').exists()).toBe(false)
  })

  it('never checks Warp, and turns active again on window focus after a missed click', async () => {
    focusTab.mockResolvedValue('not-found')
    const modal = await openTicket(ticketWithRun({ terminalId: 'warp' }))
    const activeTooltip = "Open Warp — Warp can't focus a specific tab"
    expectButton(modal, { inactive: false, tooltip: activeTooltip })
    await clickGoToTab(modal)
    expectButton(modal, { inactive: true, tooltip: GONE })
    await refocusWindow()
    expectButton(modal, { inactive: false, tooltip: activeTooltip })
    expect(findTab).not.toHaveBeenCalled()
  })

  it('turns inactive and announces it once when a click finds no tab', async () => {
    focusTab.mockResolvedValue('not-found')
    const modal = await openTicket()
    await clickGoToTab(modal)
    expectButton(modal, { inactive: true, tooltip: GONE })
    expect(modal.find('.go-to-tab-error').exists()).toBe(false)
    expect(announcement(modal)).toBe(GONE)
    await refocusWindow()
    expectButton(modal, { inactive: false, tooltip: ACTIVE })
    expect(announcement(modal)).toBe('')
  })

  it('keeps the missed click when its run is then marked ended', async () => {
    focusTab.mockResolvedValue('not-found')
    const modal = await openTicket()
    await clickGoToTab(modal)
    findTab.mockReturnValue(new Promise(() => undefined))
    await modal.setProps({ ticket: ticketWithRun({ status: 'interrupted', at: '2026-12-04T00:10:00.000Z' }) })
    expectButton(modal, { inactive: true, tooltip: GONE })
    expect(announcement(modal)).toBe(GONE)
  })

  it('is dimmed but never disabled while a click is pending, and ignores a second click', async () => {
    const focusing = deferred<TabFocusResult>()
    focusTab.mockReturnValue(focusing.promise)
    const modal = await openTicket()
    await clickGoToTab(modal)
    await clickGoToTab(modal)
    expect(focusTab).toHaveBeenCalledOnce()
    expectButton(modal, { inactive: true, tooltip: ACTIVE })
    focusing.resolve('focused')
    await flushPromises()
    expectButton(modal, { inactive: false, tooltip: ACTIVE })
  })

  it('lets a click overrule a check still in flight', async () => {
    const check = deferred<TabFind>()
    findTab.mockReturnValue(check.promise)
    focusTab.mockResolvedValue('not-found')
    const modal = await openTicket()
    await clickGoToTab(modal)
    check.resolve(FOUND)
    await flushPromises()
    expectButton(modal, { inactive: true, tooltip: GONE })
  })

  it.each([
    ['ticket', ticketWithRun({}, 't2')],
    ['run', ticketWithRun({ startedAt: '2026-12-05T00:00:00.000Z' })]
  ])('ignores a check that answers after the %s changed', async (_changed, nextTicket) => {
    const lateCheck = deferred<TabFind>()
    findTab.mockReturnValueOnce(lateCheck.promise)
    const modal = await openTicket()
    await modal.setProps({ ticket: nextTicket })
    await flushPromises()
    expect(findTab).toHaveBeenCalledTimes(2)
    lateCheck.resolve(NOT_FOUND)
    await flushPromises()
    expectButton(modal, { inactive: false, tooltip: ACTIVE })
  })

  it.each([
    ['miss', (late: Deferred<TabFocusResult>) => late.resolve('not-found')],
    ['failure', (late: Deferred<TabFocusResult>) => late.reject(new Error('refused'))]
  ])('ignores a click %s that answers after the ticket changed', async (_result, settle) => {
    const lateFocus = deferred<TabFocusResult>()
    focusTab.mockReturnValue(lateFocus.promise)
    const modal = await openTicket()
    await clickGoToTab(modal)
    await modal.setProps({ ticket: ticketWithRun({}, 't2') })
    settle(lateFocus)
    await flushPromises()
    expectButton(modal, { inactive: false, tooltip: ACTIVE })
    expect(modal.find('.go-to-tab-error').exists()).toBe(false)
    expect(announcement(modal)).toBe('')
  })

  it('stays active while the tab is still opening, and checks once it has opened', async () => {
    findTab.mockResolvedValue(NOT_FOUND)
    const modal = await openTicket(ticketWithRun({ launchedAt: undefined }))
    await refocusWindow()
    expectButton(modal, { inactive: false, tooltip: ACTIVE })
    expect(findTab).not.toHaveBeenCalled()
    await modal.setProps({ ticket: ticketWithRun() })
    await flushPromises()
    expect(findTab).toHaveBeenCalledOnce()
    expectButton(modal, { inactive: true, tooltip: GONE })
  })

  it('checks again on a status change, but not when the same run is only marked seen', async () => {
    const modal = await openTicket()
    await modal.setProps({ ticket: ticketWithRun({ seenAt: '2026-12-04T00:01:00.000Z' }) })
    expect(findTab).toHaveBeenCalledOnce()
    await modal.setProps({ ticket: ticketWithRun({ status: 'succeeded' }) })
    expect(findTab).toHaveBeenCalledTimes(2)
  })

  it('checks again on window focus, keeping its state until the answer, and stops after closing', async () => {
    findTab.mockResolvedValue(NOT_FOUND)
    const modal = await openTicket()
    const recheck = deferred<TabFind>()
    findTab.mockReturnValue(recheck.promise)
    await refocusWindow()
    expectButton(modal, { inactive: true, tooltip: GONE })
    recheck.resolve(FOUND)
    await flushPromises()
    expectButton(modal, { inactive: false, tooltip: ACTIVE })
    modal.unmount()
    await refocusWindow()
    expect(findTab).toHaveBeenCalledTimes(2)
  })

  it('neither shows nor checks for a headless run', async () => {
    const modal = await openTicket(ticketWithRun({ mode: 'headless' }))
    expect(goToTabButton(modal)).toBeUndefined()
    expect(findTab).not.toHaveBeenCalled()
  })
})
