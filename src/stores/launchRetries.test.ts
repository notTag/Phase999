import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { launchKey } from '@/shared/launchProblem'
import { getBoard, type Phase999State, type Ticket } from '@/shared/projectTypes'
import { useProjectsStore } from '@/stores/projects'
import { api } from '@/stores/projectsApiMock'
import { hideLane, mockEntityWrites, openedInProject, PROJECT_PATH, stateWithTicketIn } from '@/stores/projectsStoreHarness'

vi.mock('@/services/phase999Api', async () => ({
  phase999Api: (await import('@/stores/projectsApiMock')).api
}))

const MINUTE = 60_000
const REASON = 'Could not fetch origin — Connection refused'
const failsForNow = async () => ({ runDirectories: [], passingFailure: REASON })

const stateWithTicketsIn = (laneId: string, count = 1): Phase999State => {
  const state = stateWithTicketIn(laneId)
  const board = getBoard(state, PROJECT_PATH)
  const [ticket] = board.tickets
  const tickets = Array.from({ length: count }, (_, index) => ({ ...ticket, id: `ticket-${index + 1}`, number: 7 + index }))
  return { ...state, boards: { [PROJECT_PATH]: { ...board, tickets } } }
}

const settle = () => vi.advanceTimersByTimeAsync(0)
const ticketsOf = (store: ReturnType<typeof useProjectsStore>) => getBoard(store.state, PROJECT_PATH).tickets
const launchedNumbers = (call: number) => api.autoRunLane.mock.calls[call][2].map(({ title }: { title: string }) => Number.parseInt(title))

const moveOutside = async (count = 1) => {
  const store = useProjectsStore()
  store.state = stateWithTicketsIn('prd', count)
  api.refreshProjectState.mockResolvedValueOnce(stateWithTicketsIn('dev', count))
  await store.refresh()
  await settle()
  return store
}

const changeOutside = (store: ReturnType<typeof useProjectsStore>, ticketId: string, patch: Partial<Ticket>) => {
  const state = structuredClone(JSON.parse(JSON.stringify(store.state))) as Phase999State
  const board = getBoard(state, PROJECT_PATH)
  const tickets = board.tickets.map((ticket) => (ticket.id === ticketId ? { ...ticket, ...patch } : ticket))
  api.refreshProjectState.mockResolvedValueOnce({ ...state, boards: { [PROJECT_PATH]: { ...board, tickets } } })
}

beforeEach(() => {
  vi.useFakeTimers()
  setActivePinia(createPinia())
  vi.resetAllMocks()
  api.activeSpaceId.mockResolvedValue(null)
  api.listMachines.mockResolvedValue({ machines: [], sshConfigPath: '', configHosts: [], remoteRepoPaths: {} })
  api.getTicketTracker.mockResolvedValue({ databasePath: '/tmp/phase999.sqlite' })
  api.refreshProjectState.mockResolvedValue(null)
  api.terminalTabsAlive.mockResolvedValue(['gone'])
  api.autoRunLane.mockImplementation(openedInProject)
  mockEntityWrites()
})
afterEach(() => vi.useRealTimers())

describe('moves that arrive with a save (#389)', () => {
  const storedMove = (laneId: string) => async (id: string, patch: Partial<Ticket>) => ({
    ...ticketsOf(useProjectsStore()).find((ticket) => ticket.id === id),
    ...patch,
    laneId
  })

  it('starts the next agent once', async () => {
    const store = useProjectsStore()
    store.state = stateWithTicketsIn('prd')
    api.updateTicket.mockImplementationOnce(storedMove('dev'))

    await store.updateTicket(PROJECT_PATH, 'ticket-1', { description: 'Edited' })
    await settle()
    await store.refresh()
    await settle()

    expect(api.autoRunLane).toHaveBeenCalledTimes(1)
    expect(api.autoRunLane.mock.calls[0][2][0].command).toContain('Build it.')
  })

  it('starts nothing for a ticket the user dragged', async () => {
    const store = useProjectsStore()
    store.state = stateWithTicketsIn('prd')
    await store.updateTicket(PROJECT_PATH, 'ticket-1', { laneId: 'dev' })
    await settle()
    expect(api.autoRunLane).not.toHaveBeenCalled()
  })

  it('starts the next agent once when the save fails and the board reloads', async () => {
    const store = useProjectsStore()
    store.state = stateWithTicketsIn('prd')
    api.updateTicket.mockRejectedValueOnce(new Error('disk full'))
    api.getProjectState.mockResolvedValue(stateWithTicketsIn('dev'))

    await store.updateTicket(PROJECT_PATH, 'ticket-1', { description: 'Edited' })
    await settle()

    expect(api.autoRunLane).toHaveBeenCalledTimes(1)
    expect(store.error).toBe('disk full')
  })

  it('starts nothing when a failed drag of two tickets lands for one of them', async () => {
    const store = useProjectsStore()
    store.state = stateWithTicketsIn('prd', 2)
    const afterFailure = stateWithTicketsIn('prd', 2)
    getBoard(afterFailure, PROJECT_PATH).tickets[0].laneId = 'dev'
    api.updateTicket.mockImplementationOnce(storedMove('dev')).mockRejectedValueOnce(new Error('disk full'))
    api.getProjectState.mockResolvedValue(afterFailure)

    await store.dropTickets(PROJECT_PATH, ['ticket-1', 'ticket-2'], 'dev', { beforeTicketId: null, afterTicketId: null })
    await settle()

    expect(ticketsOf(store).map(({ laneId }) => laneId)).toEqual(['dev', 'prd'])
    expect(api.autoRunLane).not.toHaveBeenCalled()
  })
})

describe('handoffs while the ticket tracker is unknown (#342)', () => {
  const REASON = 'Agent not started: could not check where this app stores its tickets: no handler'

  it('starts no agent, says why, and starts once the tracker is known', async () => {
    api.getTicketTracker.mockRejectedValue(new Error('no handler'))
    const store = await moveOutside()
    expect(api.autoRunLane).not.toHaveBeenCalled()
    expect(store.error).toBe(`Full auto couldn't start #7 in In Development.\n${REASON}`)

    api.getTicketTracker.mockResolvedValue({ cliPath: '/opt/cli' })
    const [ticket] = ticketsOf(store)
    const toLane = getBoard(store.state, PROJECT_PATH).lanes.find(({ id }) => id === 'dev')!
    await store.startFullAutoHandoffs([{ projectPath: PROJECT_PATH, handoffs: [{ ticket, toLane }] }])
    await settle()
    const [, , [ticketTab], , orchestratorTab] = api.autoRunLane.mock.calls[0]
    for (const { command } of [ticketTab, orchestratorTab]) expect(command).toContain('/opt/cli')
  })
})

describe('a backend switched while the board is open (#342)', () => {
  it('starts the next agent on the new tracker', async () => {
    const store = useProjectsStore()
    await store.ticketTrackerProblem('Agent')
    api.getTicketTracker.mockResolvedValue({ cliPath: '/opt/cli' })
    await moveOutside()
    expect(api.autoRunLane.mock.calls[0][2][0].command).toContain('/opt/cli')
  })
})

describe('automatic retry (#389)', () => {
  it('starts the agent after a passing failure and leaves no error', async () => {
    api.autoRunLane.mockImplementationOnce(failsForNow)
    const store = await moveOutside()

    expect(store.error).toBeNull()
    expect(store.notice).toMatch(/^Full auto couldn't start #7 in In Development\. Next try at .+\.\nCould not fetch origin/)
    expect(store.launchRetries['ticket-1']).toMatchObject({ retryNumber: 1 })
    expect(store.launching).toEqual({})

    await vi.advanceTimersByTimeAsync(MINUTE - 1)
    expect(api.autoRunLane).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(1)

    expect(api.autoRunLane).toHaveBeenCalledTimes(2)
    expect(ticketsOf(store)[0].agentRun?.status).toBe('running')
    expect(store.launchRetries).toEqual({})
    expect(store.launching).toEqual({})
    expect(store.error).toBeNull()
  })

  it('retries 1, 5 and 15 minutes after each failure, then stops with an error', async () => {
    api.autoRunLane.mockImplementation(failsForNow)
    const store = await moveOutside()
    for (const [index, minutes] of [1, 5, 15].entries()) {
      await vi.advanceTimersByTimeAsync(minutes * MINUTE - 1)
      expect(api.autoRunLane).toHaveBeenCalledTimes(index + 1)
      await vi.advanceTimersByTimeAsync(1)
      expect(api.autoRunLane).toHaveBeenCalledTimes(index + 2)
    }
    expect(store.error).toBe(`Full auto couldn't start #7 in In Development. Press Retry on the ticket to try again.\n${REASON}`)
    expect(store.launchRetries).toEqual({})
    await vi.advanceTimersByTimeAsync(60 * MINUTE)
    expect(api.autoRunLane).toHaveBeenCalledTimes(4)
  })

  it('does not retry a failure the main process throws, and strips the IPC prefix', async () => {
    api.autoRunLane.mockRejectedValue(new Error("Error invoking remote method 'lane:auto-run': Error: Unknown terminal"))
    const store = await moveOutside()
    expect(store.error).toBe("Full auto couldn't start #7 in In Development. Press Retry on the ticket to try again.\nUnknown terminal")
    expect(ticketsOf(store)[0].agentRun).toMatchObject({ status: 'failed', output: 'Unknown terminal' })
    await vi.advanceTimersByTimeAsync(60 * MINUTE)
    expect(api.autoRunLane).toHaveBeenCalledTimes(1)
  })

  it('retries tickets that failed together in one launch, without the one that moved', async () => {
    api.autoRunLane.mockImplementationOnce(failsForNow)
    const store = await moveOutside(3)
    expect(launchedNumbers(0)).toEqual([7, 8, 9])
    changeOutside(store, 'ticket-2', { laneId: 'idea' })

    await vi.advanceTimersByTimeAsync(MINUTE)

    expect(api.autoRunLane).toHaveBeenCalledTimes(2)
    expect(launchedNumbers(1)).toEqual([7, 9])
    expect(api.autoRunLane.mock.calls[1][4]).toBeDefined()
  })

  it.each<[string, Partial<Ticket>]>([
    ['lost Full auto', { fullAuto: false }],
    ['left the lane', { laneId: 'idea' }],
    [
      'got a run from another window',
      { agentRun: { at: '2030-01-01T00:00:00.000Z', startedAt: '2030-01-01T00:00:00.000Z', laneId: 'dev', output: '', status: 'running', mode: 'terminal', sessionId: 's' } }
    ]
  ])('does not retry a ticket that %s', async (_name, patch) => {
    api.autoRunLane.mockImplementationOnce(failsForNow)
    const store = await moveOutside()
    changeOutside(store, 'ticket-1', patch)
    await vi.advanceTimersByTimeAsync(MINUTE)
    expect(api.autoRunLane).toHaveBeenCalledTimes(1)
    expect(store.launchRetries).toEqual({})
  })

  it('does not retry in a lane that now closes tickets', async () => {
    api.autoRunLane.mockImplementationOnce(failsForNow)
    const store = await moveOutside()
    await store.updateLane(PROJECT_PATH, 'dev', { closesTicket: true })
    await vi.advanceTimersByTimeAsync(MINUTE)
    expect(api.autoRunLane).toHaveBeenCalledTimes(1)
  })

  it('does not retry in a lane whose Full auto was turned off', async () => {
    api.autoRunLane.mockImplementationOnce(failsForNow)
    const store = await moveOutside()
    await store.updateLane(PROJECT_PATH, 'dev', { fullAuto: false })
    await vi.advanceTimersByTimeAsync(MINUTE)
    expect(api.autoRunLane).toHaveBeenCalledTimes(1)
    expect(store.launchRetries).toEqual({})
    await store.startLaneAgent(PROJECT_PATH, 'ticket-1')
    expect(api.autoRunLane).toHaveBeenCalledTimes(1)
  })

  it('waits while the active workflow hides the lane, then retries once', async () => {
    api.autoRunLane.mockImplementationOnce(failsForNow)
    const store = await moveOutside()
    const visibleState = store.state
    store.state = hideLane(visibleState, 'dev')
    await vi.advanceTimersByTimeAsync(5 * MINUTE)
    expect(api.autoRunLane).toHaveBeenCalledTimes(1)
    store.state = visibleState
    await vi.advanceTimersByTimeAsync(MINUTE)
    expect(api.autoRunLane).toHaveBeenCalledTimes(2)
    await vi.advanceTimersByTimeAsync(60 * MINUTE)
    expect(api.autoRunLane).toHaveBeenCalledTimes(2)
  })

  it('parks a queued retry when its lane is hidden and starts it once the lane is back', async () => {
    api.autoRunLane.mockImplementationOnce(failsForNow)
    const store = await moveOutside()
    const runKey = `${PROJECT_PATH}\ndev`
    store.autoRunning[runKey] = true
    await vi.advanceTimersByTimeAsync(MINUTE)
    const visibleState = store.state
    store.state = hideLane(visibleState, 'dev')
    store.autoRunning[runKey] = false
    store.startDeferredHandoffs(runKey)
    await settle()
    expect(api.autoRunLane).toHaveBeenCalledTimes(1)
    expect(store.launching).toEqual({})
    store.state = visibleState
    await store.refresh()
    await settle()
    expect(api.autoRunLane).toHaveBeenCalledTimes(2)
  })

  it('waits for a readable board before it retries', async () => {
    api.autoRunLane.mockImplementationOnce(failsForNow)
    const store = await moveOutside()
    api.refreshProjectState.mockRejectedValueOnce(new Error('database is locked'))
    await vi.advanceTimersByTimeAsync(MINUTE)
    expect(api.autoRunLane).toHaveBeenCalledTimes(1)
    expect(store.launchRetries['ticket-1']).toMatchObject({ retryNumber: 1 })
    await vi.advanceTimersByTimeAsync(MINUTE)
    expect(api.autoRunLane).toHaveBeenCalledTimes(2)
  })

  it('names only the tickets that can still be retried', async () => {
    let failLaunch = () => {}
    api.autoRunLane.mockImplementationOnce(() => new Promise((resolve) => {
      failLaunch = () => resolve({ runDirectories: [], passingFailure: REASON })
    }))
    const store = await moveOutside(2)
    await store.updateTicket(PROJECT_PATH, 'ticket-1', { laneId: 'idea' })
    failLaunch()
    await settle()
    expect(store.notice).toContain("couldn't start #8 in")
    expect(Object.keys(store.launchRetries)).toEqual(['ticket-2'])
  })

  it('does not ask for Retry when the ticket left during the launch', async () => {
    let failLaunch = () => {}
    api.autoRunLane.mockImplementationOnce(() => new Promise((resolve) => {
      failLaunch = () => resolve({ runDirectories: [], passingFailure: REASON })
    }))
    const store = await moveOutside()
    await store.updateTicket(PROJECT_PATH, 'ticket-1', { laneId: 'idea' })
    failLaunch()
    await settle()
    expect(store.error).toBe(`Full auto couldn't start #7 in In Development.\n${REASON}`)
  })

  it('keeps a ticket launching in its new lane when the old lane finishes', async () => {
    let finishLaunch = () => {}
    api.autoRunLane.mockImplementationOnce(() => new Promise((resolve) => {
      finishLaunch = () => resolve({ runDirectories: ['/x'] })
    }))
    const store = await moveOutside()
    store.launching[launchKey('ticket-1', 'prd')] = true
    finishLaunch()
    await settle()
    expect(store.launching).toEqual({ [launchKey('ticket-1', 'prd')]: true })
  })

  it('hands over to the lane orchestrator that is already open', async () => {
    api.autoRunLane.mockImplementationOnce(failsForNow)
    await moveOutside()
    api.terminalTabsAlive.mockResolvedValue(['alive'])
    await vi.advanceTimersByTimeAsync(MINUTE)
    expect(api.autoRunLane.mock.calls[0][4]).toBeDefined()
    expect(api.autoRunLane.mock.calls[1][4]).toBeUndefined()
  })

  it('queues a due retry while the lane is launching', async () => {
    api.autoRunLane.mockImplementationOnce(failsForNow)
    const store = await moveOutside()
    const runKey = `${PROJECT_PATH}\ndev`
    store.autoRunning[runKey] = true
    await vi.advanceTimersByTimeAsync(MINUTE)
    expect(api.autoRunLane).toHaveBeenCalledTimes(1)
    expect(store.launching[launchKey('ticket-1', 'dev')]).toBe(true)

    store.autoRunning[runKey] = false
    store.startDeferredHandoffs(runKey)
    await settle()
    expect(api.autoRunLane).toHaveBeenCalledTimes(2)
    expect(store.launching).toEqual({})
  })
})

describe('Retry and Start (#389)', () => {
  it('starts a dragged ticket once on a double click, with the lane settings', async () => {
    const store = useProjectsStore()
    store.state = stateWithTicketsIn('dev')
    const first = store.startLaneAgent(PROJECT_PATH, 'ticket-1')
    const second = store.startLaneAgent(PROJECT_PATH, 'ticket-1')
    expect(store.launching[launchKey('ticket-1', 'dev')]).toBe(true)
    await Promise.all([first, second])
    await settle()

    expect(api.autoRunLane).toHaveBeenCalledTimes(1)
    const [, terminalId, launches, useWorktrees] = api.autoRunLane.mock.calls[0]
    expect(terminalId).toBe('iterm2')
    expect(useWorktrees).toBe(true)
    expect(launches).toHaveLength(1)
    expect(store.launching).toEqual({})
  })

  it.each<[string, Partial<Ticket>]>([
    ['finished elsewhere', { agentRun: { at: '2030-01-01T00:00:00.000Z', startedAt: '2030-01-01T00:00:00.000Z', laneId: 'dev', output: '', status: 'succeeded', mode: 'terminal', sessionId: 's' } }],
    ['lost Full auto', { fullAuto: false }]
  ])('starts nothing for a ticket that %s since the card was drawn', async (_name, patch) => {
    api.autoRunLane.mockRejectedValueOnce(new Error('Unknown terminal'))
    const store = await moveOutside()
    changeOutside(store, 'ticket-1', patch)
    await store.startLaneAgent(PROJECT_PATH, 'ticket-1')
    await settle()
    expect(api.autoRunLane).toHaveBeenCalledTimes(1)
    expect(store.launching).toEqual({})
  })

  it('cancels the pending retry and schedules no other', async () => {
    api.autoRunLane.mockImplementation(failsForNow)
    const store = await moveOutside()
    await store.startLaneAgent(PROJECT_PATH, 'ticket-1')
    await settle()
    expect(api.autoRunLane).toHaveBeenCalledTimes(2)
    expect(store.launchRetries).toEqual({})
    expect(store.error).toContain('Press Retry on the ticket to try again.')
    await vi.advanceTimersByTimeAsync(60 * MINUTE)
    expect(api.autoRunLane).toHaveBeenCalledTimes(2)
  })

  it('launches nothing when the failed run did open its tab', async () => {
    api.autoRunLane.mockRejectedValueOnce(new Error('osascript timed out'))
    const store = await moveOutside()
    const failedTitle = ticketsOf(store)[0].agentRun?.tabTitle
    api.terminalTabsAlive.mockResolvedValue(['alive'])

    await store.startLaneAgent(PROJECT_PATH, 'ticket-1')
    await settle()

    expect(api.terminalTabsAlive).toHaveBeenLastCalledWith('iterm2', [failedTitle])
    expect(api.autoRunLane).toHaveBeenCalledTimes(1)
    expect(store.notice).toBe("Didn't start #7: its agent tab is already open in iTerm2.")
    expect(ticketsOf(store)[0].agentRun?.status).toBe('failed')
    expect(store.launching).toEqual({})
  })

  it('remembers the machine a ticket last ran on when its next lane is blocked', async () => {
    const lastRun = { at: '2026-01-01T00:00:00.000Z', laneId: 'prd', output: '', status: 'succeeded', mode: 'terminal', host: 'last-box' } as const
    const onBlockedLane = (laneId: string) => {
      const state = stateWithTicketsIn(laneId)
      const board = getBoard(state, PROJECT_PATH)
      board.tickets[0].agentRun = { ...lastRun }
      board.lanes[2].autoRunHost = 'blocked-box'
      return state
    }
    api.listMachines.mockResolvedValue({
      machines: [], sshConfigPath: '', configHosts: ['last-box', 'blocked-box'], remoteRepoPaths: { [PROJECT_PATH]: { 'last-box': '~/app' } }
    })
    const store = useProjectsStore()
    store.state = onBlockedLane('prd')
    api.refreshProjectState.mockResolvedValueOnce(onBlockedLane('dev'))
    await store.refresh()
    await settle()
    expect(ticketsOf(store)[0].agentRun).toMatchObject({ status: 'failed', host: 'last-box' })
    expect(store.error).toContain('Set the remote repo path for blocked-box.')

    await store.updateLane(PROJECT_PATH, 'dev', { autoRunHost: '' })
    await store.startLaneAgent(PROJECT_PATH, 'ticket-1')
    await settle()
    expect(api.autoRunLane.mock.calls[0][2][0].machine).toBe('last-box')
  })

  it('launches when the terminal cannot be checked', async () => {
    api.autoRunLane.mockRejectedValueOnce(new Error('osascript timed out'))
    const store = await moveOutside()
    api.terminalTabsAlive.mockRejectedValue(new Error('cannot list tabs'))
    await store.startLaneAgent(PROJECT_PATH, 'ticket-1')
    await settle()
    expect(api.autoRunLane).toHaveBeenCalledTimes(2)
  })
})
