import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { LAUNCH_RETRY_DELAYS_MS, launchKey } from '@/shared/launchProblem'
import { getBoard, type Phase999State, type Ticket } from '@/shared/projectTypes'
import { useProjectsStore } from '@/stores/projects'
import { api } from '@/stores/projectsApiMock'
import { mockEntityWrites, mockStartQueueWithFreeSlots, openedInProject, PROJECT_PATH, stateWithTicketIn, ticketLaunches } from '@/stores/projectsStoreHarness'

vi.mock('@/services/phase999Api', async () => ({
  phase999Api: (await import('@/stores/projectsApiMock')).api
}))

const ENTERED_AT = '2026-01-01T09:00:00.000Z'
const MERGED_AT = '2026-01-01T10:00:00.000Z'
const RESTORED_AT = '2026-01-01T11:00:00.000Z'
const NOW = '2026-01-01T12:00:00.000Z'

const stateWith = (...tickets: Ticket[]): Phase999State => {
  const state = stateWithTicketIn('dev')
  return { ...state, boards: { [PROJECT_PATH]: { ...getBoard(state, PROJECT_PATH), tickets: JSON.parse(JSON.stringify(tickets)) } } }
}
const devTicket = (extra: Partial<Ticket> = {}): Ticket => ({
  ...getBoard(stateWithTicketIn('dev'), PROJECT_PATH).tickets[0],
  laneVisits: [{ laneId: 'dev', enteredAt: ENTERED_AT }],
  ...extra
})
const restoredTicket = (extra: Partial<Ticket> = {}) => devTicket({ restoredAt: RESTORED_AT, ...extra })

const settle = async () => {
  for (let round = 0; round < 8; round += 1) await vi.advanceTimersByTimeAsync(0)
}
const storedTicket = () => getBoard(useProjectsStore().state, PROJECT_PATH).tickets.find(({ id }) => id === 'ticket-1')
const openStore = (...tickets: Ticket[]) => {
  const store = useProjectsStore()
  store.state = stateWith(...tickets)
  store.loaded = true
  return store
}
const refreshTo = async (...tickets: Ticket[]) => {
  api.refreshProjectState.mockResolvedValueOnce(stateWith(...tickets))
  await useProjectsStore().refresh()
  await settle()
}

beforeEach(() => {
  vi.useFakeTimers({ now: new Date(NOW) })
  setActivePinia(createPinia())
  vi.resetAllMocks()
  api.activeSpaceId.mockResolvedValue(null)
  api.listMachines.mockResolvedValue({ machines: [], sshConfigPath: '', configHosts: [], remoteRepoPaths: {} })
  api.getTicketTracker.mockResolvedValue({ databasePath: '/tmp/phase999.sqlite' })
  api.terminalTabsAlive.mockResolvedValue(['gone'])
  api.listQuestions.mockResolvedValue([])
  api.autoRunLane.mockImplementation(openedInProject)
  mockEntityWrites()
})
afterEach(() => vi.useRealTimers())

describe('#357 restoring from the trash', () => {
  it('shows the ticket at once with its new number, and a whole-state save keeps it', async () => {
    const store = openStore()
    const restored = { ticket: restoredTicket({ number: 43 }), previousNumber: 7 }
    api.restoreTicket.mockResolvedValueOnce(restored)
    expect(await store.restoreTrashedTicket(PROJECT_PATH, 'ticket-1')).toEqual(restored)
    expect(storedTicket()?.number).toBe(43)

    api.saveProjectState.mockImplementation(async (state: Phase999State) => state)
    await store.save((state) => ({ ...state }))
    const savedBoards = api.saveProjectState.mock.calls.map(([state]) => getBoard(state, PROJECT_PATH))
    expect(savedBoards.map(({ tickets }) => tickets.map(({ id }) => id))).toEqual([['ticket-1']])
    expect(storedTicket()?.number).toBe(43)
    expect(ticketLaunches()).toEqual([])
  })

  it('waits for a save that is under way before it restores', async () => {
    const store = openStore()
    let finishSave = () => {}
    api.saveProjectState.mockImplementation((state: Phase999State) => new Promise((resolve) => (finishSave = () => resolve(state))))
    api.restoreTicket.mockResolvedValueOnce({ ticket: restoredTicket() })
    const saving = store.save((state) => ({ ...state }))
    await settle()
    const restoring = store.restoreTrashedTicket(PROJECT_PATH, 'ticket-1')
    await settle()
    expect(api.restoreTicket).not.toHaveBeenCalled()
    finishSave()
    await Promise.all([saving, restoring])
    expect(storedTicket()?.id).toBe('ticket-1')
  })

  it('returns null for a ticket that already left the trash', async () => {
    const store = openStore()
    api.restoreTicket.mockResolvedValueOnce(null)
    expect(await store.restoreTrashedTicket(PROJECT_PATH, 'ticket-1')).toBeNull()
    expect(storedTicket()).toBeUndefined()
  })
})

describe('#357 a restored ticket starts nothing by itself', () => {
  const nextLane = { nextLaneRules: [{ rule: '', laneId: 'prd' }] }

  it('changes nothing on a ticket that comes back with a finished checklist', async () => {
    openStore()
    await refreshTo(restoredTicket({ ...nextLane, checklist: [{ text: 'Done', done: true }] }))
    expect(storedTicket()).toMatchObject({ laneId: 'dev' })
    expect(storedTicket()?.readyLaneId).toBeUndefined()
    expect(ticketLaunches()).toEqual([])
  })

  it('marks it ready instead of moving it when its pull request merged meanwhile', async () => {
    openStore(restoredTicket(nextLane))
    await refreshTo(restoredTicket({ ...nextLane, pullRequestState: 'merged', pullRequestMergedAt: MERGED_AT }))
    expect(storedTicket()).toMatchObject({ laneId: 'dev', readyLaneId: 'dev' })
    expect(ticketLaunches()).toEqual([])
  })

  it('ends its wait without starting the agent', async () => {
    const waiting = { waitsFor: [99], holdLaneId: 'dev' }
    const store = openStore()
    await refreshTo(restoredTicket(waiting))
    await settle()
    expect(storedTicket()?.waitsFor).toBeUndefined()
    expect(store.notice).toContain('#7 is ready to run')
    expect(ticketLaunches()).toEqual([])
  })

  it('does not hand off when another window sees it in a lane it entered before the delete', async () => {
    openStore({ ...restoredTicket(), restoredAt: undefined, laneId: 'prd' })
    await refreshTo(restoredTicket())
    expect(ticketLaunches()).toEqual([])
  })

  it('hands off again once an agent moves it', async () => {
    const prdVisit = { laneId: 'prd', enteredAt: ENTERED_AT }
    openStore(restoredTicket({ laneId: 'prd', laneVisits: [prdVisit] }))
    await refreshTo(restoredTicket({ laneVisits: [{ ...prdVisit, leftAt: NOW }, { laneId: 'dev', enteredAt: NOW }] }))
    expect(ticketLaunches()).toHaveLength(1)
  })

  it('drops a launch retry that was due before the delete', async () => {
    const store = openStore(devTicket({ laneId: 'prd', laneVisits: [{ laneId: 'prd', enteredAt: ENTERED_AT }] }))
    api.fetchOrigin.mockResolvedValueOnce({ passingFailure: 'Connection refused' })
    await refreshTo(devTicket())
    const failedRun = storedTicket()?.agentRun
    expect(failedRun?.status).toBe('failed')
    expect(store.launchRetries['ticket-1']).toBeDefined()
    const restoredAfterFailure = new Date(Date.now() + 1000).toISOString()
    await refreshTo(devTicket({ agentRun: failedRun, restoredAt: restoredAfterFailure }))
    await vi.advanceTimersByTimeAsync(LAUNCH_RETRY_DELAYS_MS[0])
    expect(ticketLaunches()).toEqual([])
    expect(store.launchRetries['ticket-1']).toBeUndefined()
  })

  it('forgets the launch retry of a ticket deleted here', async () => {
    const store = openStore(devTicket())
    store.launchRetries['ticket-1'] = { retryNumber: 1, retryAt: 0, failedRunStartedAt: ENTERED_AT }
    await store.removeTicket(PROJECT_PATH, 'ticket-1')
    expect(store.launchRetries).toEqual({})
  })

  it.each([
    ['a Full auto start', 'prd', {}],
    ['a requested start', 'dev', { startRequest: { id: 'request-1', laneId: 'dev' } }]
  ])('drops %s that was queued before the delete, without a refusal', async (_kind, laneIdBefore, request) => {
    mockStartQueueWithFreeSlots(0)
    const store = openStore(devTicket({ laneId: laneIdBefore, laneVisits: [{ laneId: laneIdBefore, enteredAt: ENTERED_AT }] }))
    await refreshTo(devTicket(request))
    await settle()
    expect(Object.keys(store.waitingToStart)).toEqual([launchKey('ticket-1', 'dev')])
    api.refreshProjectState.mockResolvedValueOnce(stateWith(restoredTicket()))
    store.handleStartQueueEvent({ kind: 'turn', ticketId: 'ticket-1', laneId: 'dev' })
    await settle()
    expect(ticketLaunches()).toEqual([])
    expect(api.saveStartRefusal).not.toHaveBeenCalled()
    expect(store.waitingToStart).toEqual({})
  })

  it('still starts by hand', async () => {
    const store = openStore(restoredTicket())
    api.refreshProjectState.mockResolvedValue(stateWith(restoredTicket()))
    await store.startLaneAgent(PROJECT_PATH, 'ticket-1')
    await settle()
    expect(ticketLaunches()).toHaveLength(1)
  })

  it('still starts on a new start request', async () => {
    openStore(restoredTicket())
    await refreshTo(restoredTicket({ startRequest: { id: 'request-2', laneId: 'dev' } }))
    await settle()
    expect(ticketLaunches()).toHaveLength(1)
  })
})
