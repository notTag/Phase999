// @vitest-environment happy-dom
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { phase999Api } from '@/services/phase999Api'
import type { ListedStart, StartQueueList } from '@/shared/startQueue'
import { useModelsStore } from '@/stores/models'
import { useProjectsStore } from '@/stores/projects'
import { PROJECT_PATH, stateWithTicketIn } from '@/stores/projectsStoreHarness'
import LaunchQueue from './LaunchQueue.vue'

vi.mock('vue-router', () => ({ useRoute: () => ({ params: { projectPath: encodeURIComponent('/code/app') } }) }))

const OTHER_PROJECT_PATH = '/code/other-api'
const REFRESH_MS = 1_000

const listed = (id: number, ticketId: string, isStarting = false, laneId = 'dev'): ListedStart => ({ id, ticketId, laneId, isStarting })

let queue: StartQueueList
let mounted: ReturnType<typeof mountQueue>

const mountQueue = () => mount(LaunchQueue, { attachTo: document.body })
const openQueue = async (starts: ListedStart[], limit = 3) => {
  queue = { limit, starts }
  mounted = mountQueue()
  await flushPromises()
}
const showNext = async (starts: ListedStart[], limit = 3) => {
  queue = { limit, starts }
  await vi.advanceTimersByTimeAsync(REFRESH_MS)
}
const rowTexts = () => mounted.findAll('.launch-queue-row').map((row) => row.findAll('span, button').map((cell) => cell.text()))
const summary = () => mounted.get('.launch-queue-summary').text()
const leaveButton = (number: number) => mounted.get<HTMLButtonElement>(`[aria-label="Don't start #${number}"]`)

beforeEach(() => {
  vi.useFakeTimers()
  setActivePinia(createPinia())
  vi.spyOn(useModelsStore(), 'loadOnce').mockResolvedValue(undefined)
  const store = useProjectsStore()
  store.state = stateWithTicketIn('dev')
  const board = store.state.boards![PROJECT_PATH]
  const [ticket] = board.tickets
  board.tickets.push({ ...ticket, id: 'ticket-2', number: 8 }, { ...ticket, id: 'ticket-3', number: 9 })
  store.state.boards![OTHER_PROJECT_PATH] = { ...board, tickets: [{ ...ticket, id: 'other-1', number: 42, title: 'Elsewhere' }] }
  vi.spyOn(phase999Api, 'listStartQueue').mockImplementation(async () => queue)
  vi.spyOn(store, 'leaveStartQueue').mockResolvedValue(true)
})

afterEach(() => {
  mounted.unmount()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('LaunchQueue (#463)', () => {
  it('lists the starts of every board, starting ones first', async () => {
    await openQueue([listed(1, 'ticket-1'), listed(2, 'other-1', true), listed(3, 'ticket-2', false, 'gone-lane')])
    expect(rowTexts()).toEqual([
      ['▶\uFE0E', 'Starting', '#42 Elsewhere', 'In Development', 'other-api'],
      ['1', 'Waiting', '#7 Add the thing', 'In Development', 'app', "Don't start"],
      ['2', 'Waiting', '#8 Add the thing', 'Unknown lane', 'app', "Don't start"]
    ])
    expect(summary()).toBe('1 of 3 starting · 2 waiting')
  })

  it("opens a ticket of this board only", async () => {
    await openQueue([listed(1, 'other-1'), listed(2, 'ticket-1')])
    const openers = mounted.findAll('button.launch-queue-ticket')
    expect(openers.map((opener) => opener.text())).toEqual(['#7 Add the thing'])
    await openers[0].trigger('click')
    expect(mounted.emitted('openTicket')).toEqual([['ticket-1']])
  })

  it('keeps the row of a ticket it cannot find, without actions', async () => {
    await openQueue([listed(1, 'deleted'), listed(2, 'ticket-1')])
    expect(rowTexts()[0]).toEqual(['1', 'Waiting', 'Ticket not found', 'Unknown lane', ''])
    expect(rowTexts()[1][0]).toBe('2')
  })

  it('says when nothing waits, with the current limit', async () => {
    await openQueue([], 5)
    expect(summary()).toBe('0 of 5 starting')
    expect(mounted.text()).toContain('No tickets are waiting to start.')
    expect(mounted.text()).toContain('Starts over the limit of 5 wait here for their turn.')
  })

  it('shows only the heading until the first answer, and the error if that fails', async () => {
    let failRequest: (error: Error) => void = () => undefined
    vi.mocked(phase999Api.listStartQueue).mockImplementationOnce(() => new Promise((_resolve, reject) => (failRequest = reject)))
    await openQueue([])
    expect(mounted.text()).toBe('Launch queue')
    failRequest(new Error('offline'))
    await flushPromises()
    expect(mounted.get('[role="status"]').text()).toBe("Couldn't load the launch queue. Trying again.")
    expect(mounted.find('.launch-queue-summary').exists()).toBe(false)
    expect(mounted.text()).not.toContain('No tickets')
  })

  it('keeps the last list when a request fails and clears the message on the next answer', async () => {
    await openQueue([listed(1, 'ticket-1')])
    vi.mocked(phase999Api.listStartQueue).mockRejectedValueOnce(new Error('offline'))
    await showNext([listed(1, 'ticket-1')])
    expect(mounted.find('[role="status"]').exists()).toBe(true)
    expect(rowTexts()).toHaveLength(1)
    await showNext([listed(1, 'ticket-1')])
    expect(mounted.find('[role="status"]').exists()).toBe(false)
  })

  it('follows turns and a lowered limit by itself', async () => {
    await openQueue([listed(1, 'ticket-1', true), listed(2, 'ticket-2'), listed(3, 'ticket-3')])
    await showNext([listed(1, 'ticket-1', true), listed(2, 'ticket-2', true), listed(3, 'ticket-3')], 1)
    expect(summary()).toBe('2 starting, limit 1 · 1 waiting')
    expect(rowTexts()[1]).toEqual(['▶\uFE0E', 'Starting', '#8 Add the thing', 'In Development', 'app'])
    expect(rowTexts()[2][0]).toBe('1')
  })

  it('takes a ticket out of the lane it was queued for, once per click', async () => {
    await openQueue([listed(1, 'ticket-1', false, 'prd')])
    let answer: (hasLeft: boolean) => void = () => undefined
    const leave = vi.mocked(useProjectsStore().leaveStartQueue).mockImplementation(() => new Promise((resolve) => (answer = resolve)))
    await leaveButton(7).trigger('click')
    await leaveButton(7).trigger('click')
    expect(leaveButton(7).attributes('aria-disabled')).toBe('true')
    expect(leave).toHaveBeenCalledOnce()
    expect(leave).toHaveBeenCalledWith(expect.objectContaining({ id: 'ticket-1', laneId: 'prd' }))
    queue = { limit: 3, starts: [] }
    answer(true)
    await flushPromises()
    expect(rowTexts()).toEqual([])
  })

  it('takes out one ticket when a double-click or a held Enter lands on the next row', async () => {
    await openQueue([listed(1, 'ticket-1'), listed(2, 'ticket-2')])
    const nextButton = leaveButton(8).element
    nextButton.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 2 }))
    const heldEnter = new KeyboardEvent('keydown', { key: 'Enter', repeat: true, bubbles: true, cancelable: true })
    nextButton.dispatchEvent(heldEnter)
    expect(heldEnter.defaultPrevented).toBe(true)
    expect(useProjectsStore().leaveStartQueue).not.toHaveBeenCalled()
  })

  it('asks again after leaving when an older request was still under way', async () => {
    await openQueue([listed(1, 'ticket-1')])
    let answerOld: (list: StartQueueList) => void = () => undefined
    const staleQueue = queue
    vi.mocked(phase999Api.listStartQueue).mockImplementationOnce(() => new Promise((resolve) => (answerOld = resolve)))
    await vi.advanceTimersByTimeAsync(REFRESH_MS)
    await leaveButton(7).trigger('click')
    queue = { limit: 3, starts: [] }
    answerOld(staleQueue)
    await flushPromises()
    expect(rowTexts()).toEqual([])
  })

  it('shows why leaving failed and enables the button again', async () => {
    await openQueue([listed(1, 'ticket-1')])
    vi.mocked(useProjectsStore().leaveStartQueue).mockRejectedValue(new Error('no answer'))
    await leaveButton(7).trigger('click')
    await flushPromises()
    expect(useProjectsStore().error).toBe('no answer')
    expect(leaveButton(7).attributes('aria-disabled')).toBeUndefined()
  })

  it("moves focus from a removed Don't start to the next, the previous, then the heading", async () => {
    await openQueue([listed(1, 'ticket-1'), listed(2, 'ticket-2'), listed(3, 'ticket-3')])
    leaveButton(8).element.focus()
    await showNext([listed(1, 'ticket-1'), listed(3, 'ticket-3')])
    expect(document.activeElement).toBe(leaveButton(9).element)
    await showNext([listed(1, 'ticket-1')])
    expect(document.activeElement).toBe(leaveButton(7).element)
    await showNext([listed(1, 'ticket-1', true)])
    expect(document.activeElement).toBe(mounted.get('h2').element)
  })

  it('never overlaps requests and stops asking once closed', async () => {
    await openQueue([])
    const request = vi.mocked(phase999Api.listStartQueue)
    let answer: (list: StartQueueList) => void = () => undefined
    request.mockClear()
    request.mockImplementationOnce(() => new Promise((resolve) => (answer = resolve)))
    await vi.advanceTimersByTimeAsync(REFRESH_MS * 3)
    expect(request).toHaveBeenCalledOnce()
    answer(queue)
    await vi.advanceTimersByTimeAsync(REFRESH_MS)
    expect(request).toHaveBeenCalledTimes(2)
    mounted.unmount()
    await vi.advanceTimersByTimeAsync(REFRESH_MS * 3)
    expect(request).toHaveBeenCalledTimes(2)
  })
})
