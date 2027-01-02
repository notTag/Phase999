import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'

import { toPlainJson } from '@/shared/plainJson'
import {
  compareLaneOrder,
  createSeedState,
  FORCE_LOCAL_MACHINE,
  getBoard,
  type BoardPreferencesUpdate,
  type HeadlessOrchestratorRun,
  type LaneVisit,
  type ProjectRecord,
  type ProjectStatus,
  type Phase999State,
  type ScanProgress,
  type TicketAgentRun
} from '@/shared/projectTypes'
import { failEverySave, LOCKED_MESSAGE, silenceErrorLog } from '@/stores/failingSaves'
import { useMachinesStore } from '@/stores/machines'
import { useProjectsStore } from '@/stores/projects'
import { api } from '@/stores/projectsApiMock'
import {
  flushLaunches,
  mockEntityWrites,
  openedInProject,
  PROJECT_PATH,
  REPO_TICKET_NUMBER,
  stateWithTicketIn, ticketLaunches } from '@/stores/projectsStoreHarness'

vi.mock('@/services/phase999Api', async () => ({
  phase999Api: (await import('@/stores/projectsApiMock')).api
}))

afterEach(flushLaunches)

describe('markAgentRunSeen', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.resetAllMocks()
    api.saveProjectState.mockImplementation(async (state: Phase999State) => state)
    mockEntityWrites()
  })

  const withRun = (at: string): Phase999State => {
    const state = stateWithTicketIn('dev')
    const [ticket] = getBoard(state, PROJECT_PATH).tickets
    ticket.agentRun = { at, laneId: 'dev', output: `run at ${at}`, succeeded: false }
    return state
  }
  const savedTicket = (store: ReturnType<typeof useProjectsStore>) => getBoard(store.state, PROJECT_PATH).tickets[0]

  it('marks the run seen without stamping updatedAt', async () => {
    const store = useProjectsStore()
    store.state = withRun('2026-01-02T00:00:00.000Z')

    vi.useFakeTimers({ now: new Date('2030-01-01T00:00:00.000Z'), toFake: ['Date'] })
    try {
      await store.markAgentRunSeen(PROJECT_PATH, 'ticket-1', '2026-01-02T00:00:00.000Z')
    } finally {
      vi.useRealTimers()
    }

    expect(savedTicket(store).agentRun?.seenAt).toBe('2030-01-01T00:00:00.000Z')
    expect(savedTicket(store).updatedAt).toBeUndefined()
  })

  it('leaves a newer run unseen and intact', async () => {
    const store = useProjectsStore()
    store.state = withRun('2026-01-03T00:00:00.000Z')

    await store.markAgentRunSeen(PROJECT_PATH, 'ticket-1', '2026-01-02T00:00:00.000Z')

    expect(savedTicket(store).agentRun).toStrictEqual({
      at: '2026-01-03T00:00:00.000Z',
      laneId: 'dev',
      output: 'run at 2026-01-03T00:00:00.000Z',
      succeeded: false
    })
  })
})

const hideDevLane: BoardPreferencesUpdate = (current) => ({ ...current, hiddenLaneIds: ['dev'] })
const showOnlyBranch: BoardPreferencesUpdate = (current) => ({ ...current, cardFields: ['branch'] })

describe('saveBoardPreferences (#377)', () => {
  const orchestratorRun = { status: 'running', at: '2027-01-01T00:00:00.000Z' } as HeadlessOrchestratorRun

  const storeWithTicket = () => {
    const store = useProjectsStore()
    store.state = stateWithTicketIn('dev')
    return store
  }

  beforeEach(() => {
    setActivePinia(createPinia())
    vi.resetAllMocks()
    api.saveProjectState.mockImplementation(async (state: Phase999State) => state)
    mockEntityWrites()
  })

  it('keeps both of two overlapping changes', async () => {
    const store = storeWithTicket()

    await Promise.all([
      store.saveBoardPreferences(PROJECT_PATH, hideDevLane),
      store.saveBoardPreferences(PROJECT_PATH, showOnlyBranch)
    ])

    expect(store.boardPreferences(PROJECT_PATH)).toMatchObject({ hiddenLaneIds: ['dev'], cardFields: ['branch'] })
  })

  it.each(['before', 'after'])('keeps an orchestrator record saved just %s a preference', async (order) => {
    const store = storeWithTicket()
    const saveRecord = () => store.saveHeadlessOrchestratorRun(PROJECT_PATH, 'dev', orchestratorRun)
    const savePreference = () => store.saveBoardPreferences(PROJECT_PATH, hideDevLane)
    const savesInOrder = order === 'before' ? [saveRecord, savePreference] : [savePreference, saveRecord]

    await Promise.all(savesInOrder.map((startSave) => startSave()))

    expect(store.headlessOrchestratorRun(PROJECT_PATH, 'dev')).toEqual(orchestratorRun)
    expect(store.boardPreferences(PROJECT_PATH).hiddenLaneIds).toEqual(['dev'])
  })

  it('returns false and shows the error when the save fails', async () => {
    const store = storeWithTicket()
    const { expectTriedThriceAndLoggedOnce } = failEverySave()

    expect(await store.saveBoardPreferences(PROJECT_PATH, hideDevLane)).toBe(false)

    expectTriedThriceAndLoggedOnce()
  })

  it('still saves a change queued behind a failed one, without the failed change', async () => {
    const store = storeWithTicket()
    silenceErrorLog()
    const lockedDatabase = new Error(LOCKED_MESSAGE)
    api.saveProjectState
      .mockRejectedValueOnce(lockedDatabase)
      .mockRejectedValueOnce(lockedDatabase)
      .mockRejectedValueOnce(lockedDatabase)

    const saved = await Promise.all([
      store.saveBoardPreferences(PROJECT_PATH, hideDevLane),
      store.saveBoardPreferences(PROJECT_PATH, showOnlyBranch)
    ])

    expect(saved).toEqual([false, true])
    expect(store.boardPreferences(PROJECT_PATH)).toMatchObject({ hiddenLaneIds: ['no-workflow'], cardFields: ['branch'] })
  })
})

describe('saveSessionWindows (#363)', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.resetAllMocks()
    api.saveProjectState.mockImplementation(async (state: Phase999State) => state)
    mockEntityWrites()
  })

  it('keeps a preference that is still being saved', async () => {
    const store = useProjectsStore()
    store.state = stateWithTicketIn('dev')

    const savingHiddenLane = store.saveBoardPreferences(PROJECT_PATH, hideDevLane)
    const savingWindows = store.saveSessionWindows(PROJECT_PATH, { ticketsSeparate: false })
    await Promise.all([savingHiddenLane, savingWindows])

    expect(store.boardPreferences(PROJECT_PATH)).toMatchObject({
      hiddenLaneIds: ['dev'],
      sessionWindows: { ticketsSeparate: false }
    })
  })
})

const PROJECT = '/projects/demo'
const lane = (id: string) => ({ id, name: id, agentPrompt: '', agentFilePath: '' })

const storeWithLanes = (...laneIds: string[]) => {
  const store = useProjectsStore()
  store.state = { ...createSeedState(), boards: { [PROJECT]: { lanes: laneIds.map(lane), tickets: [] } } }
  return store
}

const laneOrder = (store: ReturnType<typeof useProjectsStore>) => store.board(PROJECT).lanes.map((entry) => entry.id)

describe('placeLane', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.resetAllMocks()
    mockEntityWrites()
  })

  it('places the lane before the write resolves, then keeps it there', async () => {
    let finishWrite: () => void = () => undefined
    api.reorderLanes.mockImplementation(() => new Promise<void>((resolve) => (finishWrite = resolve)))
    const store = storeWithLanes('a', 'b', 'c')

    const moving = store.placeLane(PROJECT, 'c', { kind: 'column', beforeLaneId: 'a' })
    expect(laneOrder(store)).toEqual(['c', 'a', 'b'])

    await vi.waitFor(() => expect(api.reorderLanes).toHaveBeenCalledWith(PROJECT, ['c', 'a', 'b']))
    finishWrite()
    await moving
    expect(laneOrder(store)).toEqual(['c', 'a', 'b'])
    expect(store.error).toBeNull()
    expect(api.saveProjectState).not.toHaveBeenCalled()
  })

  it('moves the lane back to its original slot and re-reads when the write fails', async () => {
    api.reorderLanes.mockRejectedValue(new Error('disk full'))
    const store = storeWithLanes('a', 'b', 'c')

    await store.placeLane(PROJECT, 'a', { kind: 'column', beforeLaneId: null })

    expect(laneOrder(store)).toEqual(['a', 'b', 'c'])
    expect(api.getProjectState).toHaveBeenCalledTimes(1)
    expect(store.error).toBe('disk full')
    expect(store.saving).toBe(false)
  })

  it('does not write when the drop moves nothing', async () => {
    const store = storeWithLanes('a', 'b', 'c')
    await store.placeLane(PROJECT, 'b', { kind: 'column', beforeLaneId: 'c' })
    expect(api.reorderLanes).not.toHaveBeenCalled()
  })

  it('writes the stack flag and order together when stacking a lane', async () => {
    const store = storeWithLanes('a', 'b', 'c')

    await store.placeLane(PROJECT, 'c', { kind: 'stack', anchorLaneId: 'a', side: 'below' })

    expect(laneOrder(store)).toEqual(['a', 'c', 'b'])
    expect(api.updateLane).toHaveBeenCalledWith(PROJECT, 'c', { stacksBelowPrevious: true })
    expect(api.reorderLanes).toHaveBeenCalledWith(PROJECT, ['a', 'c', 'b'])
  })

  it('creates the default lanes, stacked, when the board was never saved', async () => {
    const store = useProjectsStore()
    store.state = createSeedState()
    const [first, second] = store.board(PROJECT).lanes

    await store.placeLane(PROJECT, second.id, { kind: 'stack', anchorLaneId: first.id, side: 'below' })

    expect(api.updateLane).not.toHaveBeenCalled()
    expect(api.createLane).toHaveBeenCalledWith(PROJECT, expect.objectContaining({ id: second.id, stacksBelowPrevious: true }))
    expect(store.board(PROJECT).lanes[1]).toMatchObject({ id: second.id, stacksBelowPrevious: true })
  })

  it('un-stacks the lane again when the stacking write fails', async () => {
    api.reorderLanes.mockRejectedValue(new Error('disk full'))
    const store = storeWithLanes('a', 'b', 'c')

    await store.placeLane(PROJECT, 'c', { kind: 'stack', anchorLaneId: 'a', side: 'above' })

    expect(laneOrder(store)).toEqual(['a', 'b', 'c'])
    const stackFlags = store.board(PROJECT).lanes.map((lane) => Boolean(lane.stacksBelowPrevious))
    expect(stackFlags).toEqual([false, false, false])
  })

  it('takes a failed move back before a write queued behind it reads the state', async () => {
    api.reorderLanes.mockRejectedValueOnce(new Error('disk full'))
    const store = storeWithLanes('a', 'b', 'c')

    const moving = store.placeLane(PROJECT, 'a', { kind: 'column', beforeLaneId: null })
    const laterSave = store.updateLane(PROJECT, 'b', { name: 'renamed' })
    await Promise.all([moving, laterSave])

    expect(api.reorderLanes).toHaveBeenCalledTimes(1)
    expect(api.updateLane).toHaveBeenCalledWith(PROJECT, 'b', { name: 'renamed' })
    expect(laneOrder(store)).toEqual(['a', 'b', 'c'])
  })
})

describe('Move to on completion', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.resetAllMocks()
    api.autoRunLane.mockImplementation(openedInProject)
    api.saveProjectState.mockImplementation(async (state: Phase999State) => state)
    mockEntityWrites()
  })

  const armedStore = ({ laneFullAuto = true, ticketFullAuto = true } = {}) => {
    const store = useProjectsStore()
    const state = stateWithTicketIn('prd')
    const prdLane = getBoard(state, PROJECT_PATH).lanes.find((lane) => lane.id === 'prd')!
    prdLane.fullAuto = laneFullAuto
    const ticket = getBoard(state, PROJECT_PATH).tickets[0]
    Object.assign(ticket, { moveToLaneId: 'dev', fullAuto: ticketFullAuto, checklist: [{ text: 'a', done: false }] })
    store.state = state
    return { store, ticket }
  }
  const storedTicket = (store: ReturnType<typeof useProjectsStore>) => store.board(PROJECT_PATH).tickets[0]

  it('moves the ticket when ▶ Run succeeds, in one write, keeping Full auto on', async () => {
    const { store, ticket } = armedStore()
    api.runTicketAgent.mockResolvedValue({ output: 'ok', succeeded: true })

    await store.runTicketAgent(PROJECT_PATH, ticket, 'claude', 'prompt')

    expect(storedTicket(store)).toMatchObject({ laneId: 'dev', moveToLaneId: undefined, fullAuto: true })
    // The first write is the running record; the result and move share the second.
    expect(api.updateTicket).toHaveBeenCalledTimes(2)
    expect(api.saveProjectState).not.toHaveBeenCalled()
    expect(store.notice).toBe('Moved #7 to In Development.')
    expect(store.error).toBeNull()
    await flushLaunches()
    expect(ticketLaunches()).toHaveLength(1)
  })

  it('records a blocked ▶ Run as blocked and leaves the ticket in its lane', async () => {
    const { store, ticket } = armedStore()
    api.runTicketAgent.mockResolvedValue({ output: 'RUN STATUS: blocked — need gh', succeeded: false, blocked: true })

    await store.runTicketAgent(PROJECT_PATH, ticket, 'claude', 'prompt')

    expect(storedTicket(store).laneId).toBe('prd')
    expect(storedTicket(store).agentRun).toMatchObject({ status: 'blocked', succeeded: false })
    expect(store.error).toBe("Agent on #7 is blocked — see the ticket's last run.")
  })

  const liveTerminalRun = (laneId: string) => ({
    at: '2026-11-27T07:00:00.000Z',
    startedAt: '2026-11-27T07:00:00.000Z',
    laneId,
    output: '',
    status: 'running' as const,
    mode: 'terminal' as const,
    sessionId: 'session-a',
    tabTitle: '7-PRD',
    cwd: PROJECT_PATH,
    agentId: 'claude'
  })

  it('keeps a live terminal agent in this lane and never starts ▶ Run, even from a stale modal copy', async () => {
    const { store, ticket } = armedStore()
    const staleModalTicket = { ...ticket }
    ticket.agentRun = liveTerminalRun('prd')

    await store.runTicketAgent(PROJECT_PATH, staleModalTicket, 'claude', 'prompt')

    expect(api.runTicketAgent).not.toHaveBeenCalled()
    expect(api.updateTicket).not.toHaveBeenCalled()
    expect(storedTicket(store).agentRun).toMatchObject({ sessionId: 'session-a', mode: 'terminal', status: 'running' })
    expect(store.notice).toBe('Skipped #7: agent already running in PRD')
  })

  it('starts ▶ Run when the running agent belongs to another lane', async () => {
    const { store, ticket } = armedStore()
    ticket.agentRun = liveTerminalRun('dev')
    api.runTicketAgent.mockResolvedValue({ output: 'ok', succeeded: true })

    await store.runTicketAgent(PROJECT_PATH, ticket, 'claude', 'prompt')

    expect(api.runTicketAgent).toHaveBeenCalledTimes(1)
  })

  it('leaves the ticket where it is when ▶ Run fails', async () => {
    const { store, ticket } = armedStore()
    api.runTicketAgent.mockResolvedValue({ output: 'boom', succeeded: false })

    await store.runTicketAgent(PROJECT_PATH, ticket, 'claude', 'prompt')

    expect(storedTicket(store).laneId).toBe('prd')
  })

  describe('remote ▶ Run with Next Lane rules', () => {
    const remote = { machine: 'box', remotePath: '~/app' }
    const routedStore = ({ fullAuto = true } = {}) => {
      const store = useProjectsStore()
      const state = stateWithTicketIn('prd')
      const prdLane = getBoard(state, PROJECT_PATH).lanes.find((lane) => lane.id === 'prd')!
      Object.assign(prdLane, { nextLaneId: 'dev', nextLaneRules: [{ rule: 'needs rethinking', laneId: 'idea' }] })
      const ticket = getBoard(state, PROJECT_PATH).tickets[0]
      ticket.fullAuto = fullAuto
      store.state = state
      return { store, ticket }
    }
    const runRemotely = async (store: ReturnType<typeof useProjectsStore>, output: string, result = { succeeded: true }) => {
      api.runTicketAgent.mockResolvedValue({ output, ...result })
      await store.runTicketAgent(PROJECT_PATH, storedTicket(store), 'claude', 'prompt', { remote })
    }

    it('moves to the reported routed lane instead of the default Next Lane', async () => {
      const { store } = routedStore()
      await runRemotely(store, 'done\nNEXT LANE: idea\nRUN STATUS: done')
      expect(storedTicket(store).laneId).toBe('idea')
      expect(api.updateTicket).toHaveBeenCalledTimes(2)
    })

    it.each([
      ['an unknown id', 'NEXT LANE: shipping'],
      ['a missing line', 'done']
    ])('falls back to the default Next Lane on %s', async (_case, output) => {
      const { store } = routedStore()
      await runRemotely(store, output)
      expect(storedTicket(store).laneId).toBe('dev')
    })

    it.each([
      ['blocked', { succeeded: false, blocked: true }],
      ['failed', { succeeded: false }]
    ])('writes nothing for a %s run', async (_case, result) => {
      const { store } = routedStore()
      await runRemotely(store, 'NEXT LANE: idea', result)
      expect(storedTicket(store).laneId).toBe('prd')
      expect(storedTicket(store).moveToLaneId).toBeUndefined()
    })

    it('writes nothing when the ticket was dragged out of the run lane mid-run', async () => {
      const { store } = routedStore()
      api.runTicketAgent.mockImplementation(async () => {
        storedTicket(store).laneId = 'dev'
        return { output: 'NEXT LANE: idea', succeeded: true }
      })
      await store.runTicketAgent(PROJECT_PATH, storedTicket(store), 'claude', 'prompt', { remote })
      expect(storedTicket(store).laneId).toBe('dev')
      expect(storedTicket(store).moveToLaneId).toBeUndefined()
    })

    it('ignores the line on a local run', async () => {
      const { store } = routedStore()
      api.runTicketAgent.mockResolvedValue({ output: 'NEXT LANE: idea', succeeded: true })
      await store.runTicketAgent(PROJECT_PATH, storedTicket(store), 'claude', 'prompt')
      expect(storedTicket(store).laneId).toBe('dev')
    })

    it('sets the target without moving a ticket or turning Full auto on when Full auto is off', async () => {
      const { store } = routedStore({ fullAuto: false })
      await runRemotely(store, 'NEXT LANE: idea')
      expect(storedTicket(store)).toMatchObject({ laneId: 'prd', moveToLaneId: 'idea' })
      expect(storedTicket(store).fullAuto).toBe(false)
    })
  })

  it('moves on a checklist ticked done in this window, and full auto hands the move off', async () => {
    const { store } = armedStore()

    await store.updateTicket(PROJECT_PATH, 'ticket-1', { checklist: [{ text: 'a', done: true }] })
    await flushLaunches()

    expect(storedTicket(store).laneId).toBe('dev')
    expect(ticketLaunches()).toHaveLength(1)
    expect(api.getProjectState).not.toHaveBeenCalled()
  })

  it('leaves a completed ticket with Full auto off in its Full auto lane', async () => {
    const { store } = armedStore({ laneFullAuto: true, ticketFullAuto: false })

    await store.updateTicket(PROJECT_PATH, 'ticket-1', { checklist: [{ text: 'a', done: true }] })
    await flushLaunches()

    expect(storedTicket(store)).toMatchObject({ laneId: 'prd', readyLaneId: 'prd' })
    expect(api.autoRunLane).not.toHaveBeenCalled()
  })

  it('holds a completed full auto ticket in a lane with Full auto off (#396)', async () => {
    const { store } = armedStore({ laneFullAuto: false })

    await store.updateTicket(PROJECT_PATH, 'ticket-1', { checklist: [{ text: 'a', done: true }] })
    await flushLaunches()

    expect(storedTicket(store)).toMatchObject({ laneId: 'prd', readyLaneId: 'prd', fullAuto: true })
    expect(api.autoRunLane).not.toHaveBeenCalled()
  })

  it('moves on a checklist an agent completed in the DB, picked up by refresh', async () => {
    const { store } = armedStore()
    const fresh: Phase999State = JSON.parse(JSON.stringify(store.state))
    getBoard(fresh, PROJECT_PATH).tickets[0].checklist = [{ text: 'a', done: true }]
    api.refreshProjectState.mockResolvedValue(fresh)

    await store.refresh()

    expect(storedTicket(store)).toMatchObject({ laneId: 'dev', fullAuto: true })
    expect(api.updateTicket).toHaveBeenCalledTimes(1)
    expect(api.updateTicket.mock.calls[0][1]).toMatchObject({ laneId: 'dev' })
    expect(api.saveProjectState).not.toHaveBeenCalled()
  })

  const withChecklistDone = (store: ReturnType<typeof useProjectsStore>): Phase999State => {
    const fresh: Phase999State = JSON.parse(JSON.stringify(store.state))
    getBoard(fresh, PROJECT_PATH).tickets[0].checklist = [{ text: 'a', done: true }]
    return fresh
  }

  it('keeps the edit when the follow-up write for a completed checklist fails three times (#350)', async () => {
    const { store } = armedStore()
    const errorLog = silenceErrorLog()
    const savedWithChecklistDone = withChecklistDone(store)
    savedWithChecklistDone.hiddenPaths = ['/code/hidden']
    api.saveProjectState.mockReset().mockRejectedValue(new Error(LOCKED_MESSAGE)).mockResolvedValueOnce(savedWithChecklistDone)

    expect(await store.save()).toBe(false)

    expect(api.saveProjectState).toHaveBeenCalledTimes(4)
    expect(errorLog).toHaveBeenCalledTimes(1)
    expect(store.error).toBe(LOCKED_MESSAGE)
    expect(store.state.hiddenPaths).toEqual(['/code/hidden'])
  })

  it('moves on a checklist an agent completed in the DB, picked up by a save', async () => {
    const { store } = armedStore()
    api.saveProjectState.mockResolvedValueOnce(withChecklistDone(store))

    await store.saveBoardPreferences(PROJECT_PATH, (current) => current)
    await flushLaunches()

    expect(api.saveProjectState).toHaveBeenCalledTimes(2)
    expect(storedTicket(store).laneId).toBe('dev')
    expect(store.notice).toContain('#7')
    expect(ticketLaunches()).toHaveLength(1)
  })

  it('keeps the ticket in its lane and says why when the move cannot be saved', async () => {
    const { store } = armedStore()
    const fresh = withChecklistDone(store)
    api.refreshProjectState.mockResolvedValue(fresh)
    api.updateTicket.mockRejectedValue(new Error('database is locked'))
    api.getProjectState.mockResolvedValue(structuredClone(fresh))

    await store.refresh()
    await flushLaunches()

    expect(storedTicket(store).laneId).toBe('prd')
    expect(store.error).toBe('database is locked')
    expect(api.autoRunLane).not.toHaveBeenCalled()
  })
})

describe('dropTickets', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.resetAllMocks()
    mockEntityWrites()
  })

  const stateWithThreeTickets = (): Phase999State => {
    const state = stateWithTicketIn('idea')
    const board = state.boards![PROJECT_PATH]
    const [ideaTicket] = board.tickets
    const secondIdeaTicket = { ...ideaTicket, id: 'ticket-2', number: 8 }
    const prdTicket = { ...ideaTicket, id: 'ticket-3', number: 9, laneId: 'prd' }
    const tickets = [ideaTicket, secondIdeaTicket, prdTicket]
    return { ...state, boards: { [PROJECT_PATH]: { ...board, tickets } } }
  }

  const toBottom = { beforeTicketId: null, afterTicketId: null }
  const laneOrder = (store: ReturnType<typeof useProjectsStore>, laneId: string) =>
    store
      .board(PROJECT_PATH)
      .tickets.filter((ticket) => ticket.laneId === laneId)
      .sort(compareLaneOrder)
      .map((ticket) => ticket.id)

  it('moves every id in one board edit with a shared updatedAt', async () => {
    const store = useProjectsStore()
    store.state = stateWithThreeTickets()
    const updateBoard = vi.spyOn(store, 'updateBoard')

    await store.dropTickets(PROJECT_PATH, ['ticket-1', 'ticket-2', 'ticket-3'], 'dev', toBottom)

    expect(updateBoard).toHaveBeenCalledTimes(1)
    expect(api.updateTicket).toHaveBeenCalledTimes(3)
    const sentPatches = api.updateTicket.mock.calls.map(([, patch]) => patch)
    const sentUpdatedAts = new Set(sentPatches.map((patch) => patch.updatedAt))
    expect(sentPatches.every((patch) => patch.laneId === 'dev')).toBe(true)
    expect(sentUpdatedAts.size).toBe(1)
    expect(laneOrder(store, 'dev')).toEqual(['ticket-1', 'ticket-2', 'ticket-3'])
  })

  it('stamps updatedAt only on tickets that changed lane', async () => {
    const store = useProjectsStore()
    store.state = stateWithThreeTickets()
    const prdUpdatedAtBefore = store.board(PROJECT_PATH).tickets.find((ticket) => ticket.id === 'ticket-3')?.updatedAt

    await store.dropTickets(PROJECT_PATH, ['ticket-1'], 'prd', { beforeTicketId: 'ticket-3', afterTicketId: null })

    const tickets = store.board(PROJECT_PATH).tickets
    const prdTicket = tickets.find((ticket) => ticket.id === 'ticket-3')
    const movedTicket = tickets.find((ticket) => ticket.id === 'ticket-1')
    expect(laneOrder(store, 'prd')).toEqual(['ticket-1', 'ticket-3'])
    expect(prdTicket?.updatedAt).toBe(prdUpdatedAtBefore)
    expect(movedTicket?.updatedAt).not.toBe(prdUpdatedAtBefore)
  })

  it('restarts the time in lane with the move, before the save returns (#465)', async () => {
    const store = useProjectsStore()
    store.state = stateWithThreeTickets()
    const movedTicket = () => store.board(PROJECT_PATH).tickets.find((ticket) => ticket.id === 'ticket-1')!
    const firstLaneId = movedTicket().laneId
    movedTicket().laneVisits = [{ laneId: firstLaneId, enteredAt: '2026-01-01T00:00:00.000Z' }]
    let visitsDuringSave: LaneVisit[] | undefined
    api.updateTicket.mockImplementationOnce(async () => {
      visitsDuringSave = movedTicket().laneVisits
      throw new Error('stop here')
    })

    await store.dropTickets(PROJECT_PATH, ['ticket-1'], 'dev', toBottom).catch(() => undefined)

    expect(visitsDuringSave?.map(({ laneId, leftAt }) => [laneId, Boolean(leftAt)])).toEqual([
      [firstLaneId, true],
      ['dev', false]
    ])
  })

  it('reorders within a lane without stamping updatedAt', async () => {
    const store = useProjectsStore()
    store.state = stateWithThreeTickets()
    const updatedAtBefore = store.board(PROJECT_PATH).tickets.map((ticket) => ticket.updatedAt)

    await store.dropTickets(PROJECT_PATH, ['ticket-2'], 'idea', { beforeTicketId: 'ticket-1', afterTicketId: null })

    const sentPatches = api.updateTicket.mock.calls.map(([, patch]) => patch)
    expect(laneOrder(store, 'idea')).toEqual(['ticket-2', 'ticket-1'])
    expect(sentPatches.map((patch) => patch.lanePosition)).toEqual([2, 1])
    expect(store.board(PROJECT_PATH).tickets.map((ticket) => ticket.updatedAt)).toEqual(updatedAtBefore)
  })

  it('skips the save for a drop that lands where the tickets already are', async () => {
    const store = useProjectsStore()
    store.state = stateWithThreeTickets()
    const updateBoard = vi.spyOn(store, 'updateBoard')

    await store.dropTickets(PROJECT_PATH, ['ticket-1'], 'idea', { beforeTicketId: 'ticket-2', afterTicketId: null })
    await store.dropTickets(PROJECT_PATH, ['ticket-2'], 'idea', toBottom)
    await store.dropTickets(PROJECT_PATH, [], 'dev', toBottom)

    expect(updateBoard).not.toHaveBeenCalled()
    expect(api.updateTicket).not.toHaveBeenCalled()
  })

  it('drops a slot left in another lane, so moving back lands at the bottom', async () => {
    const store = useProjectsStore()
    store.state = stateWithThreeTickets()
    await store.dropTickets(PROJECT_PATH, ['ticket-2'], 'idea', { beforeTicketId: 'ticket-1', afterTicketId: null })

    await store.updateTicket(PROJECT_PATH, 'ticket-2', { laneId: 'prd' })
    const leftTicket = store.board(PROJECT_PATH).tickets.find((ticket) => ticket.id === 'ticket-2')
    expect(leftTicket?.lanePosition).toBeUndefined()
    expect(leftTicket?.lanePositionLaneId).toBeUndefined()

    await store.updateTicket(PROJECT_PATH, 'ticket-2', { laneId: 'idea' })
    expect(laneOrder(store, 'idea')).toEqual(['ticket-1', 'ticket-2'])
  })
})

describe('per-entity writes', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.resetAllMocks()
    mockEntityWrites()
  })

  const ticketIds = (store: ReturnType<typeof useProjectsStore>) => store.board(PROJECT_PATH).tickets.map((ticket) => ticket.id)

  it('board and project edits never send the whole state', async () => {
    const store = useProjectsStore()
    const state = stateWithTicketIn('idea')
    const project: ProjectRecord = {
      path: PROJECT_PATH, name: 'app', status: 'active', priority: 'none', notes: '', source: 'first-party',
      hasGit: true, hasPackageJson: true, hasReadme: false, lastScannedAt: '2026-01-01T00:00:00.000Z'
    }
    store.state = { ...state, snapshot: { ...state.snapshot, projects: [project] } }

    await store.updateTicket(PROJECT_PATH, 'ticket-1', { title: 'Retitled' })
    const newTicketId = await store.addTicket(PROJECT_PATH, 'idea', 'New one')
    await store.removeTicket(PROJECT_PATH, 'ticket-1')
    await store.addLane(PROJECT_PATH, 'QA')
    await store.updateLane(PROJECT_PATH, 'prd', { name: 'Spec' })
    await store.placeLane(PROJECT_PATH, 'dev', { kind: 'column', beforeLaneId: 'idea' })
    await store.removeLane(PROJECT_PATH, 'prd')
    await store.updateProject(PROJECT_PATH, { notes: 'hello' })

    expect(api.saveProjectState).not.toHaveBeenCalled()
    expect(store.error).toBeNull()
    expect(api.updateTicket).toHaveBeenCalledWith('ticket-1', expect.objectContaining({ title: 'Retitled' }))
    expect(api.createTicket).toHaveBeenCalledTimes(1)
    expect(api.createTicket).toHaveBeenCalledWith(PROJECT_PATH, expect.objectContaining({ id: newTicketId, title: 'New one' }))
    expect(api.deleteTicket).toHaveBeenCalledWith('ticket-1')
    expect(api.createLane).toHaveBeenCalledWith(PROJECT_PATH, expect.objectContaining({ name: 'QA' }))
    expect(api.updateLane).toHaveBeenCalledWith(PROJECT_PATH, 'prd', { name: 'Spec' })
    expect(api.reorderLanes).toHaveBeenCalledTimes(1)
    expect(api.deleteLane).toHaveBeenCalledWith(PROJECT_PATH, 'prd')
    expect(api.updateProject).toHaveBeenCalledWith(PROJECT_PATH, { notes: 'hello' })
    expect(store.state.snapshot.projects[0].notes).toBe('hello')
  })

  it("reads each kind's lane file, and launches without it when the read fails", async () => {
    const store = useProjectsStore()
    store.state = stateWithTicketIn('idea')
    const prd = { ...store.board(PROJECT_PATH).lanes[1], agentFilePath: 'docs/agent.txt', orchestratorFilePath: 'docs/orchestrator.md' }
    const additionalContext = { filePath: '/code/app/docs/orchestrator.md', content: 'Ping me on Slack.' }
    api.readLaneMarkdownContext.mockResolvedValueOnce(additionalContext)

    await expect(store.readLaneMarkdownContext(PROJECT_PATH, prd, 'orchestrator')).resolves.toEqual(additionalContext)
    expect(api.readLaneMarkdownContext).toHaveBeenCalledWith('orchestrator', PROJECT_PATH, 'PRD', 'docs/orchestrator.md')

    api.readLaneMarkdownContext.mockResolvedValueOnce(null)
    await expect(store.readLaneMarkdownContext(PROJECT_PATH, prd, 'agent')).resolves.toBeUndefined()
    expect(api.readLaneMarkdownContext).toHaveBeenLastCalledWith('agent', PROJECT_PATH, 'PRD', 'docs/agent.txt')
    api.readLaneMarkdownContext.mockRejectedValueOnce(new Error('Invalid read request.'))
    await expect(store.readLaneMarkdownContext(PROJECT_PATH, prd, 'agent')).resolves.toBeUndefined()
  })

  it('stores the default file paths main filled in for a lane', async () => {
    const store = useProjectsStore()
    store.state = stateWithTicketIn('idea')
    const prd = store.board(PROJECT_PATH).lanes[1]
    const agentFilePath = '/code/app/SwimlaneAgentPrompt/PRD/AgentPrompt.md'
    api.ensureLaneMarkdownFiles.mockResolvedValueOnce({ ...prd, agentFilePath })

    await store.ensureLaneMarkdownFiles(PROJECT_PATH, prd.id)

    expect(api.ensureLaneMarkdownFiles).toHaveBeenCalledWith(PROJECT_PATH, 'prd')
    expect(store.board(PROJECT_PATH).lanes[1].agentFilePath).toBe(agentFilePath)
  })

  it('keeps a lane edit made while the default file paths were being filled in', async () => {
    const store = useProjectsStore()
    store.state = stateWithTicketIn('idea')
    const prd = store.board(PROJECT_PATH).lanes[1]
    const agentFilePath = '/code/app/SwimlaneAgentPrompt/PRD/AgentPrompt.md'
    let respond: (lane: typeof prd) => void = () => {}
    api.ensureLaneMarkdownFiles.mockReturnValueOnce(new Promise((resolve) => (respond = resolve)))

    const ensuring = store.ensureLaneMarkdownFiles(PROJECT_PATH, prd.id)
    store.state.boards![PROJECT_PATH].lanes[1] = { ...prd, agentPrompt: 'Typed meanwhile' }
    respond({ ...prd, agentFilePath })
    await ensuring

    const lane = store.board(PROJECT_PATH).lanes[1]
    expect(lane.agentFilePath).toBe(agentFilePath)
    expect(lane.agentPrompt).toBe('Typed meanwhile')
  })

  it('skips filling in default file paths when the lane already has both', async () => {
    const store = useProjectsStore()
    store.state = stateWithTicketIn('idea')
    const lanes = store.state.boards![PROJECT_PATH].lanes
    lanes[1] = { ...lanes[1], agentFilePath: 'a.md', orchestratorFilePath: 'b.md' }

    await store.ensureLaneMarkdownFiles(PROJECT_PATH, lanes[1].id)

    expect(api.ensureLaneMarkdownFiles).not.toHaveBeenCalled()
  })

  it('a created ticket takes the number the repository returns', async () => {
    const store = useProjectsStore()
    store.state = stateWithTicketIn('idea')

    await store.addTicket(PROJECT_PATH, 'idea', 'New one')

    const created = store.board(PROJECT_PATH).tickets.find((ticket) => ticket.title === 'New one')
    expect(created?.number).toBe(REPO_TICKET_NUMBER)
    expect(ticketIds(store)).toHaveLength(2)
  })

  it('writes the default lanes of a board that was never saved', async () => {
    const store = useProjectsStore()
    store.state = createSeedState()

    await store.addTicket('/code/fresh', 'idea', 'First')

    expect(api.createLane.mock.calls.map(([, lane]) => lane.id)).toEqual(getBoard(createSeedState(), '/code/fresh').lanes.map((lane) => lane.id))
    expect(api.createTicket).toHaveBeenCalledTimes(1)
  })

  it('re-reads after a failed write', async () => {
    const store = useProjectsStore()
    store.state = stateWithTicketIn('idea')
    const fresh = stateWithTicketIn('prd')
    api.updateTicket.mockRejectedValue(new Error('locked'))
    api.getProjectState.mockResolvedValue(fresh)

    await store.updateTicket(PROJECT_PATH, 'ticket-1', { title: 'Retitled' })

    expect(store.error).toBe('locked')
    expect(store.board(PROJECT_PATH).tickets[0].laneId).toBe('prd')
  })

  it('shows a refused write without the IPC prefix', async () => {
    const store = useProjectsStore()
    store.state = stateWithTicketIn('idea')
    api.updateTicket.mockRejectedValue(new Error('Restore is unavailable.'))

    await store.updateTicket(PROJECT_PATH, 'ticket-1', { title: 'Retitled' })

    expect(store.error).toBe('Restore is unavailable.')
  })

  it('scans and board preferences still save the whole state', async () => {
    const store = useProjectsStore()
    store.state = stateWithTicketIn('idea')
    api.saveProjectState.mockImplementation(async (state: Phase999State) => state)
    api.scanProjectDirectories.mockResolvedValue({ snapshot: { projects: [] }, failures: [] })
    const expectedPreferences = toPlainJson({ ...store.boardPreferences(PROJECT_PATH), hiddenLaneIds: ['idea'] })

    await store.saveBoardPreferences(PROJECT_PATH, (current) => ({ ...current, hiddenLaneIds: ['idea'] }))
    await store.scan('/code')

    expect(api.saveProjectState).toHaveBeenCalledTimes(2)
    const [[preferencesSave], [scanSave]] = api.saveProjectState.mock.calls
    expect(preferencesSave.boardPreferences[PROJECT_PATH]).toEqual(expectedPreferences)
    expect(scanSave.scanDirectories).toContain('/code')
  })
})

describe('scan progress and cancel', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.resetAllMocks()
    api.saveProjectState.mockImplementation(async (state: Phase999State) => state)
  })

  const emptyScan = { snapshot: { projects: [] }, failures: [] }

  it('shows progress while scanning and clears it after', async () => {
    const store = useProjectsStore()
    let emitProgress: (progress: ScanProgress) => void = () => undefined
    const unsubscribe = vi.fn()
    api.onScanProgress.mockImplementation((callback) => {
      emitProgress = callback
      return unsubscribe
    })
    let progressDuringScan: unknown
    api.scanProjectDirectories.mockImplementation(async () => {
      emitProgress({ directoriesSeen: 7, currentPath: '/code/app' })
      progressDuringScan = store.scanProgress
      return emptyScan
    })

    expect(await store.scan('/code')).toBe(true)

    expect(progressDuringScan).toEqual({ directoriesSeen: 7, currentPath: '/code/app' })
    expect(store.scanProgress).toBeNull()
    expect(unsubscribe).toHaveBeenCalledOnce()
    expect(api.saveProjectState).toHaveBeenCalledOnce()
  })

  it.each([
    ['the scan rejects with AbortError', 'reject'],
    ['the scan resolves anyway', 'resolve']
  ])('cancel skips the save when %s', async (_label, outcome) => {
    const store = useProjectsStore()
    const before = toPlainJson(store.state)
    api.scanProjectDirectories.mockImplementation(async () => {
      await store.cancelScan()
      if (outcome === 'reject') throw new Error('AbortError')
      return { snapshot: { projects: [{ path: '/code/new' }] }, failures: [] }
    })

    expect(await store.scan('/code')).toBe(false)

    expect(api.cancelScan).toHaveBeenCalledOnce()
    expect(api.saveProjectState).not.toHaveBeenCalled()
    expect(store.state).toEqual(before)
    expect(store.notice).toBe('Scan cancelled.')
    expect(store.error).toBeNull()
    expect(store.scanning).toBe(false)
  })

  it('a second scan while one runs is ignored and leaves the first one scanning', async () => {
    const store = useProjectsStore()
    let finishFirstScan: (result: typeof emptyScan) => void = () => undefined
    api.scanProjectDirectories.mockImplementation(() => new Promise((resolve) => (finishFirstScan = resolve)))

    const firstScan = store.scan('/code')
    expect(await store.scan('/code')).toBe(false)
    expect(store.scanning).toBe(true)

    finishFirstScan(emptyScan)
    expect(await firstScan).toBe(true)
    expect(api.scanProjectDirectories).toHaveBeenCalledOnce()
  })

  it('saves nothing when the first folder cannot be scanned', async () => {
    const store = useProjectsStore()
    api.scanProjectDirectories.mockResolvedValue({ snapshot: { projects: [] }, failures: [{ path: '/code', message: 'permission denied' }] })

    expect(await store.scan('/code', { requireProjects: true })).toBe(false)

    expect(store.error).toBe('Scan failed for /code: permission denied')
    expect(api.saveProjectState).not.toHaveBeenCalled()
  })

  it('cancel does nothing when no scan is running', async () => {
    await useProjectsStore().cancelScan()
    expect(api.cancelScan).not.toHaveBeenCalled()
  })
})

describe('#358 restoreProject', () => {
  const WEB_PATH = '/code/web'
  const projectAt = (path: string): ProjectRecord => ({
    ...createSeedState().snapshot.projects[0],
    path,
    name: path.split('/').pop()!,
    archived: true
  })
  const scanFinding = (...paths: string[]) => ({
    snapshot: { projects: paths.map((path) => ({ ...projectAt(path), archived: undefined })), failures: [] },
    failures: []
  })
  const storeWithArchived = () => {
    const store = useProjectsStore()
    const seed = createSeedState()
    const projects = [projectAt(WEB_PATH), projectAt('/code/api')]
    const boards = { [WEB_PATH]: getBoard(stateWithTicketIn('idea'), PROJECT_PATH) }
    store.state = { ...seed, scanDirectories: ['/other'], snapshot: { ...seed.snapshot, projects }, boards }
    return store
  }

  beforeEach(() => {
    setActivePinia(createPinia())
    vi.resetAllMocks()
    api.saveProjectState.mockImplementation(async (state: Phase999State) => state)
    api.onScanProgress.mockReturnValue(() => undefined)
  })

  it('brings back only the chosen project, with its tickets in their lanes', async () => {
    const store = storeWithArchived()
    api.scanProjectDirectories.mockResolvedValue(scanFinding(WEB_PATH))
    expect(store.archivedProjects.map((project) => project.name)).toEqual(['api', 'web'])

    expect(await store.restoreProject(WEB_PATH)).toBe(true)

    expect(api.scanProjectDirectories).toHaveBeenCalledWith([WEB_PATH], [], [])
    expect(store.projects.map((project) => project.path)).toEqual([WEB_PATH])
    expect(store.archivedProjects.map((project) => project.path)).toEqual(['/code/api'])
    expect(store.state.scanDirectories).toEqual(['/other', WEB_PATH])
    expect(store.board(WEB_PATH).tickets.map((ticket) => ticket.laneId)).toEqual(['idea'])
    expect(store.notice).toBe("Restored web. If you don't see it, clear the filters.")
  })

  it('restores a hidden project as hidden and says so', async () => {
    const store = storeWithArchived()
    store.state.hiddenPaths = [WEB_PATH]
    api.scanProjectDirectories.mockResolvedValue(scanFinding(WEB_PATH))

    await store.restoreProject(WEB_PATH)

    expect(api.scanProjectDirectories).toHaveBeenCalledWith([WEB_PATH], [], [])
    expect(store.state.hiddenPaths).toEqual([WEB_PATH])
    expect(store.notice).toBe("Restored web. It's still hidden: use the Hidden filter to see it.")
  })

  const unreadable = {
    snapshot: { projects: [], failures: [] },
    failures: [{ path: '/code/web/below', message: 'not this one' }, { path: WEB_PATH, message: 'ENOENT: no such file' }]
  }
  const noProjectFile =
    "Couldn't restore web. /code/web has no .git, package.json or other project file, so the next scan would remove it. Add one, then restore it again."
  it.each([
    ['the folder is unreadable', unreadable, "Couldn't restore web. It stays archived with its tickets, because its folder can't be read: ENOENT: no such file"],
    ['the folder has no project file', scanFinding(), noProjectFile],
    ['only folders below it are projects', scanFinding('/code/web/app'), noProjectFile]
  ])('keeps the project archived when %s', async (_label, result, message) => {
    const store = storeWithArchived()
    const before = toPlainJson(store.state)
    api.scanProjectDirectories.mockResolvedValue(result)

    expect(await store.restoreProject(WEB_PATH)).toBe(false)

    expect(store.error).toBe(message)
    expect(api.saveProjectState).not.toHaveBeenCalled()
    expect(store.state).toEqual(before)
  })

  it('does nothing while a scan is running', async () => {
    const store = storeWithArchived()
    store.scanning = true
    expect(await store.restoreProject(WEB_PATH)).toBe(false)
    expect(api.scanProjectDirectories).not.toHaveBeenCalled()
  })

  it('refuses a scan until the restore is saved', async () => {
    const store = storeWithArchived()
    api.scanProjectDirectories.mockResolvedValue(scanFinding(WEB_PATH))
    let scannedDuringSave: boolean | undefined
    api.saveProjectState.mockImplementation(async (state: Phase999State) => {
      scannedDuringSave = await store.scan()
      return state
    })

    expect(await store.restoreProject(WEB_PATH)).toBe(true)

    expect(scannedDuringSave).toBe(false)
    expect(api.scanProjectDirectories).toHaveBeenCalledOnce()
    expect(store.scanning).toBe(false)
  })

  it('changes nothing when cancelled during the check', async () => {
    const store = storeWithArchived()
    const before = toPlainJson(store.state)
    api.scanProjectDirectories.mockImplementation(async () => {
      await store.cancelScan()
      return scanFinding(WEB_PATH)
    })

    expect(await store.restoreProject(WEB_PATH)).toBe(false)

    expect(api.saveProjectState).not.toHaveBeenCalled()
    expect(store.state).toEqual(before)
    expect(store.notice).toBe('Restore cancelled. web is still archived.')
  })

  it('finishes the restore when cancelled during the save', async () => {
    const store = storeWithArchived()
    api.scanProjectDirectories.mockResolvedValue(scanFinding(WEB_PATH))
    api.saveProjectState.mockImplementation(async (state: Phase999State) => {
      await store.cancelScan()
      return state
    })

    expect(await store.restoreProject(WEB_PATH)).toBe(true)
    expect(store.projects.map((project) => project.path)).toEqual([WEB_PATH])
  })

  it('keeps the project in the list when the save fails', async () => {
    const store = storeWithArchived()
    const before = toPlainJson(store.state)
    api.scanProjectDirectories.mockResolvedValue(scanFinding(WEB_PATH))
    api.saveProjectState.mockRejectedValue(new Error('disk full'))

    expect(await store.restoreProject(WEB_PATH)).toBe(false)

    expect(store.error).toBe('disk full')
    expect(store.notice).toBeNull()
    expect(store.state).toEqual(before)
  })
})

describe('project cards', () => {
  const path = '/code/demo'
  const project: ProjectRecord = {
    path, name: 'demo', status: 'active', priority: 'none', notes: '', source: 'first-party',
    hasGit: true, hasPackageJson: true, hasReadme: true, lastScannedAt: '2026-01-01T00:00:00.000Z'
  }

  beforeEach(() => {
    setActivePinia(createPinia())
    vi.resetAllMocks()
    api.saveProjectState.mockImplementation(async (state: Phase999State) => state)
    const seed = createSeedState()
    useProjectsStore().state = { ...seed, snapshot: { ...seed.snapshot, projects: [project] } }
  })

  it('keeps the hidden list and the status in step, whichever control hides the project', async () => {
    const store = useProjectsStore()
    const hiddenAndStatus = () => [store.state.hiddenPaths, store.projects[0].status]

    await store.setStatus(path, 'hidden')
    expect(hiddenAndStatus()).toEqual([[path], 'hidden'])
    await store.setStatus(path, 'hidden')
    expect(hiddenAndStatus()).toEqual([[path], 'hidden'])
    await store.setStatus(path, 'paused')
    expect(hiddenAndStatus()).toEqual([[], 'paused'])
    await store.toggleHidden(path)
    expect(hiddenAndStatus()).toEqual([[path], 'hidden'])
    await store.toggleHidden(path)
    expect(hiddenAndStatus()).toEqual([[], 'paused'])
  })

  const visibleStatuses: ProjectStatus[] = ['active', 'ongoing', 'paused', 'completed', 'archived', 'unknown']
  const hidingControls = [
    { control: 'the Hidden checkbox', hide: () => useProjectsStore().toggleHidden(path) },
    { control: 'the Status select', hide: () => useProjectsStore().setStatus(path, 'hidden') }
  ]
  const hiddenWays = visibleStatuses.flatMap((status) => hidingControls.map((way) => ({ status, ...way })))

  it.each(hiddenWays)('#374: un-hiding restores $status after $control hid the project', async ({ status, hide }) => {
    const store = useProjectsStore()
    await store.setStatus(path, status)
    await hide()
    await store.setStatus(path, 'hidden')
    expect(store.projects[0]).toMatchObject({ status: 'hidden', statusBeforeHidden: status })

    await store.toggleHidden(path)

    expect(store.projects[0]).toEqual({ ...project, status, statusBeforeHidden: undefined })
    expect(store.state.hiddenPaths).toEqual([])
  })

  it('#374: choosing another status on a hidden project drops the saved one', async () => {
    const store = useProjectsStore()
    await store.toggleHidden(path)
    await store.setStatus(path, 'paused')
    expect(store.projects[0]).toEqual({ ...project, status: 'paused', statusBeforeHidden: undefined })
    await store.toggleHidden(path)
    await store.toggleHidden(path)
    expect(store.projects[0].status).toBe('paused')
  })

  it.each([
    { from: 'hidden', to: 'unknown', case: 'a project hidden before statuses were saved' },
    { from: 'active', to: 'active', case: 'a project that is only on the hidden list' },
    { from: 'paused', saved: 'active', to: 'paused', case: 'a hidden project whose status was changed through the API' }
  ] as { from: ProjectStatus; saved?: ProjectStatus; to: ProjectStatus; case: string }[])('#374: un-hides $case as $to', async ({ from, saved, to }) => {
    const store = useProjectsStore()
    store.state.snapshot.projects = [{ ...project, status: from, statusBeforeHidden: saved }]
    store.state.hiddenPaths = [path]
    await store.toggleHidden(path)
    expect(store.projects[0].status).toBe(to)
    expect(store.state.hiddenPaths).toEqual([])
  })

  it('#374: puts the status and the hidden list back when the save fails', async () => {
    const store = useProjectsStore()
    const { expectTriedThriceAndLoggedOnce } = failEverySave()
    await store.toggleHidden(path)
    expect(store.projects[0]).toEqual(project)
    expect(store.state.hiddenPaths).toEqual([])
    expectTriedThriceAndLoggedOnce()
  })

  it('#374: is a first launch until Skip is saved', async () => {
    const store = useProjectsStore()
    expect(store.isFirstLaunch).toBe(true)
    await store.skipOnboarding()
    expect(api.saveProjectState.mock.lastCall![0].onboardingSkipped).toBe(true)
    expect(store.isFirstLaunch).toBe(false)
  })

  it('marks a project third-party and back', async () => {
    const store = useProjectsStore()
    await store.toggleThirdParty(path)
    expect(store.state.thirdPartyPaths).toEqual([path])
    await store.toggleThirdParty(path)
    expect(store.state.thirdPartyPaths).toEqual([])
  })

  it('reads a README once, and again only after a failed read', async () => {
    const store = useProjectsStore()
    api.readProjectReadme.mockRejectedValueOnce(new Error('permission denied')).mockResolvedValue({ content: '# Demo', fileName: 'README.md' })

    await store.loadReadme(path)
    expect(store.readmes[path]).toEqual({ loading: false, content: null, fileName: null, error: 'permission denied' })
    await store.loadReadme(path)
    await store.loadReadme(path)

    expect(store.readmes[path]).toEqual({ loading: false, content: '# Demo', fileName: 'README.md', error: null })
    expect(api.readProjectReadme).toHaveBeenCalledTimes(2)
  })

  it.each([
    [{ appLabel: 'Zed' }, false, 'Opening in Zed.'],
    [{ appLabel: 'Zed', copiedCommand: 'claude' }, false, 'Opening in Zed. The agent command is on your clipboard — paste it to run.'],
    [{ appLabel: 'Warp', ranCommand: 'claude' }, true, 'Running the agent command in Warp.'],
    [{ appLabel: 'Zed', fallbackCommand: "cd '/code/demo'" }, false, "Zed could not be opened. Copied cd '/code/demo' to the clipboard."]
  ])('says what Open In did: %j', async (result, hasRun, notice) => {
    const store = useProjectsStore()
    api.openProjectIn.mockResolvedValue({ ok: true, ...result })
    expect(await store.openIn(path, 'zed')).toBe(hasRun)
    expect(store.notice).toBe(notice)
  })

  it('shows why Open In failed', async () => {
    const store = useProjectsStore()
    api.openProjectIn.mockRejectedValue(new Error('Unknown target.'))
    expect(await store.openIn(path, 'zed')).toBe(false)
    expect([store.error, store.notice]).toEqual(['Unknown target.', null])
  })
})

describe('createProject', () => {
  const path = '/code/demo'
  const request = { name: 'demo', parentDirectory: '/code' }
  const chosen = { status: 'paused', priority: 'high' } as const
  const scannedProject = { path, name: 'demo', status: 'unknown', priority: 'none', notes: '' }
  const notSaved = `Created ${path}, but its status (Paused) and priority (High) weren't saved.`
  const notListed = `${notSaved} Run Scan, then set them on its card.`

  beforeEach(() => {
    setActivePinia(createPinia())
    vi.resetAllMocks()
    mockEntityWrites()
    api.onScanProgress.mockReturnValue(() => undefined)
    api.createProject.mockResolvedValue({ path })
    api.saveProjectState.mockImplementation(async (state: Phase999State) => state)
    api.scanProjectDirectories.mockResolvedValue({ snapshot: { projects: [scannedProject] }, failures: [] })
  })

  it('saves the chosen status and priority on the new project in one write', async () => {
    const store = useProjectsStore()
    await store.createProject(request, chosen)
    expect(api.createProject).toHaveBeenCalledExactlyOnceWith(request)
    expect(api.updateProject).toHaveBeenCalledExactlyOnceWith(path, chosen)
    expect(store.state.snapshot.projects).toEqual([expect.objectContaining({ path, ...chosen })])
    expect(store.error).toBeNull()
  })

  it.each([
    {
      failure: 'the rescan fails',
      arrange: () => api.scanProjectDirectories.mockRejectedValue(new Error('disk gone')),
      message: `${notListed}\n\nReason: disk gone`
    },
    {
      failure: 'the rescan is cancelled',
      arrange: () =>
        api.scanProjectDirectories.mockImplementation(async () => {
          await useProjectsStore().cancelScan()
          throw new Error('AbortError')
        }),
      message: `${notListed}\n\nReason: Scan cancelled.`
    },
    {
      failure: 'the scan result is not saved',
      arrange: () => api.saveProjectState.mockRejectedValue(new Error('database is locked')),
      message: `${notListed}\n\nReason: database is locked`
    },
    {
      failure: 'the rescan misses the project',
      arrange: () => api.scanProjectDirectories.mockResolvedValue({ snapshot: { projects: [] }, failures: [] }),
      message: notListed
    },
    {
      failure: 'saving the values fails',
      arrange: () => api.updateProject.mockRejectedValue(new Error('database is locked')),
      message: `${notSaved} Set them on its card.\n\nReason: database is locked`
    }
  ])('names the project and both values when $failure', async ({ arrange, message }) => {
    arrange()
    const store = useProjectsStore()
    await store.createProject(request, chosen)
    expect(store.error).toBe(message)
    expect(store.notice).not.toBe('Scan cancelled.')
  })

  it('keeps an unrelated notice when the rescan fails', async () => {
    const store = useProjectsStore()
    api.scanProjectDirectories.mockImplementation(async () => {
      store.notice = 'Moved #1 to Done.'
      throw new Error('disk gone')
    })
    await store.createProject(request, chosen)
    expect(store.error).toBe(`${notListed}\n\nReason: disk gone`)
    expect(store.notice).toBe('Moved #1 to Done.')
  })

  it('keeps the rescan error when the project was already listed and its values were saved', async () => {
    const store = useProjectsStore()
    await store.scan()
    api.scanProjectDirectories.mockRejectedValue(new Error('disk gone'))
    await store.createProject(request, chosen)
    expect(store.state.snapshot.projects).toEqual([expect.objectContaining({ path, ...chosen })])
    expect(store.error).toBe('disk gone')
  })

  it('waits for a scan that started during the create, then rescans', async () => {
    const store = useProjectsStore()
    let finishRunningScan = () => {}
    const scanWithoutProject = { snapshot: { projects: [] }, failures: [] }
    api.scanProjectDirectories.mockImplementationOnce(
      () => new Promise((resolve) => { finishRunningScan = () => resolve(scanWithoutProject) })
    )
    const runningScan = store.scan()
    const creation = store.createProject(request, chosen)
    await vi.waitFor(() => expect(api.createProject).toHaveBeenCalled())
    finishRunningScan()
    await Promise.all([runningScan, creation])
    expect(api.scanProjectDirectories).toHaveBeenCalledTimes(2)
    expect(store.state.snapshot.projects).toEqual([expect.objectContaining({ path, ...chosen })])
    expect(store.error).toBeNull()
  })

  it('creates nothing and rethrows when the folder is refused', async () => {
    api.createProject.mockRejectedValue(new Error('already exists'))
    await expect(useProjectsStore().createProject(request, chosen)).rejects.toThrow('already exists')
    expect(api.scanProjectDirectories).not.toHaveBeenCalled()
  })
})

describe('load', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.resetAllMocks()
    api.terminalTabsAlive.mockResolvedValue([])
  })

  it('hands the database the app opened to every ticket prompt', async () => {
    api.getProjectState.mockResolvedValue(stateWithTicketIn('dev'))
    const store = useProjectsStore()

    await store.load()

    const [ticket] = getBoard(store.state, PROJECT_PATH).tickets
    expect(store.promptContextFor(ticket, PROJECT_PATH).databasePath).toBe('/tmp/x y/phase999.sqlite')
  })

  it("hands a board's standing answers to its full auto handoff prompts (#356)", async () => {
    const state = stateWithTicketIn('dev')
    getBoard(state, PROJECT_PATH).standingAnswers = ['Delete merged branches: yes']
    api.getProjectState.mockResolvedValue(state)
    const store = useProjectsStore()

    await store.load()

    const [ticket] = getBoard(store.state, PROJECT_PATH).tickets
    expect(store.promptContextFor(ticket, PROJECT_PATH).standingAnswers).toEqual(['Delete merged branches: yes'])
    expect(store.promptContextFor(ticket, '/another/board').standingAnswers).toBeUndefined()
  })

  it("hands a board's variables to its full auto handoff prompts (#397)", async () => {
    const state = stateWithTicketIn('dev')
    getBoard(state, PROJECT_PATH).variables = [{ key: 'A', value: 'Apple' }]
    api.getProjectState.mockResolvedValue(state)
    const store = useProjectsStore()

    await store.load()

    const [ticket] = getBoard(store.state, PROJECT_PATH).tickets
    expect(store.promptContextFor(ticket, PROJECT_PATH).variables).toEqual([{ key: 'A', value: 'Apple' }])
  })

  it('learns the database from a refresh that lands before load', async () => {
    api.refreshProjectState.mockResolvedValue(stateWithTicketIn('dev'))
    const store = useProjectsStore()

    await store.refresh()

    expect(store.ticketTracker).toEqual({ databasePath: '/tmp/x y/phase999.sqlite' })
  })

  it('still loads the boards when the database path is unavailable', async () => {
    api.getProjectState.mockResolvedValue(stateWithTicketIn('dev'))
    api.getTicketTracker.mockRejectedValueOnce(new Error('no handler'))
    const store = useProjectsStore()

    await store.load()

    expect(store.loaded).toBe(true)
    expect(store.ticketTracker).toBeUndefined()
  })
})

describe('Auto Run on a remote machine', () => {
  const SESSION_ID = '0b9c3f9e-7d1a-4c2b-9e5f-1a2b3c4d5e6f'
  const MACHINE = 'saved:vps-1'
  const REMOTE_PATHS = { [MACHINE]: '~/repo' }
  const MACHINE_SETTINGS = {
    machines: [{ id: 'vps-1', name: 'Hetzner box', host: '203.0.113.7' }],
    sshConfigPath: '',
    configHosts: ['box'],
    remoteRepoPaths: { [PROJECT_PATH]: { [MACHINE]: '~/repo' } }
  }

  beforeEach(() => {
    setActivePinia(createPinia())
    vi.resetAllMocks()
    api.saveProjectState.mockImplementation(async (state: Phase999State) => state)
    api.listMachines.mockResolvedValue(MACHINE_SETTINGS)
    mockEntityWrites()
  })

  const storeWithDevTicket = () => {
    const store = useProjectsStore()
    store.state = stateWithTicketIn('dev')
    const ticket = getBoard(store.state, PROJECT_PATH).tickets[0]
    const launch = { number: ticket.number, branchName: 't7-add', command: 'claude', title: '7-In-Development', machine: MACHINE }
    const entry = { ticket, launch, agentId: 'claude', sessionId: SESSION_ID }
    return { store, entry }
  }
  const storedRun = (store: ReturnType<typeof useProjectsStore>) => getBoard(store.state, PROJECT_PATH).tickets[0].agentRun

  it('records the remote worktree on the run, never as a local ticket worktree', async () => {
    const { store, entry } = storeWithDevTicket()
    const worktreePath = '/home/me/repo/.worktrees/t7'
    api.autoRunLane.mockResolvedValue({ runDirectories: [worktreePath] })

    await store.autoRunLane(PROJECT_PATH, 'dev', 'iterm2', 'iTerm2', [entry], true, undefined, '', REMOTE_PATHS)

    expect(api.autoRunLane).toHaveBeenCalledWith(PROJECT_PATH, 'iterm2', [entry.launch], true, undefined, '', REMOTE_PATHS, undefined, undefined, undefined, undefined)
    expect(storedRun(store)).toMatchObject({ host: MACHINE, cwd: worktreePath, status: 'running' })
    const ticket = getBoard(store.state, PROJECT_PATH).tickets[0]
    expect(ticket.worktreePath).toBeUndefined()
    expect(ticket.branchName).toBe('t7-add')
  })

  it('sends the orchestrator machine to main and names it in the notice (#165)', async () => {
    const { store, entry } = storeWithDevTicket()
    await useMachinesStore().load()
    const orchestrator = { command: 'claude watch', title: 'AUTORUN-ORCHESTRATOR-DEV' }
    api.autoRunLane.mockResolvedValue({ runDirectories: [PROJECT_PATH] })

    await store.autoRunLane(PROJECT_PATH, 'dev', 'iterm2', 'iTerm2', [entry], false, orchestrator, MACHINE, REMOTE_PATHS)

    expect(api.autoRunLane).toHaveBeenCalledWith(PROJECT_PATH, 'iterm2', [entry.launch], false, orchestrator, MACHINE, REMOTE_PATHS, undefined, undefined, undefined, undefined)
    expect(store.notice).toContain('plus an orchestrator tab on Hetzner box')
  })

  it('runs in the remote repository root when worktrees are off', async () => {
    const { store, entry } = storeWithDevTicket()
    api.autoRunLane.mockResolvedValue({ runDirectories: ['/home/me/repo'] })

    await store.autoRunLane(PROJECT_PATH, 'dev', 'iterm2', 'iTerm2', [entry], false, undefined, '', REMOTE_PATHS)

    expect(storedRun(store)).toMatchObject({ host: MACHINE, cwd: '/home/me/repo' })
    expect(getBoard(store.state, PROJECT_PATH).tickets[0].worktreePath).toBeUndefined()
  })

  it('leaves no ticket running when the machine cannot be reached', async () => {
    const { store, entry } = storeWithDevTicket()
    api.autoRunLane.mockRejectedValue(new Error('Cannot reach Hetzner box over SSH: timed out'))

    await store.autoRunLane(PROJECT_PATH, 'dev', 'iterm2', 'iTerm2', [entry], true, undefined, '', REMOTE_PATHS)

    expect(storedRun(store)).toMatchObject({ status: 'failed', output: 'Cannot reach Hetzner box over SSH: timed out' })
    expect(store.error).toBe('Cannot reach Hetzner box over SSH: timed out')
  })

  it('resumes a remote run on the machine it ran on', async () => {
    const { store } = storeWithDevTicket()
    const ticket = getBoard(store.state, PROJECT_PATH).tickets[0]
    ticket.agentRun = {
      at: '2026-01-01T00:00:00.000Z',
      laneId: 'dev',
      output: '',
      status: 'interrupted',
      mode: 'terminal',
      sessionId: SESSION_ID,
      cwd: '/home/me/repo',
      agentId: 'claude',
      terminalId: 'iterm2',
      host: MACHINE
    }
    api.openProjectIn.mockResolvedValue({ ok: true, appLabel: 'iTerm2', ranCommand: 'ssh' })

    await store.resumeTicketAgent(PROJECT_PATH, ticket)

    const resumeCommand = expect.stringContaining("cd '/home/me/repo' && ")
    const remote = { machine: MACHINE }
    expect(api.openProjectIn).toHaveBeenCalledWith(PROJECT_PATH, 'iterm2', resumeCommand, expect.any(String), remote)
    expect(storedRun(store)).toMatchObject({ status: 'running', host: MACHINE })
  })

  it.each([
    { host: undefined, isTold: true },
    { host: MACHINE, isTold: false }
  ])('tells a session resumed on $host about the ticket CLI: $isTold (#342)', async ({ host, isTold }) => {
    const { store } = storeWithDevTicket()
    const ticket = getBoard(store.state, PROJECT_PATH).tickets[0]
    const at = '2026-01-01T00:00:00.000Z'
    ticket.agentRun = { at, laneId: 'dev', output: '', status: 'interrupted', mode: 'terminal', sessionId: SESSION_ID, agentId: 'claude-code', host }
    api.openProjectIn.mockResolvedValue(undefined)
    api.getTicketTracker.mockResolvedValueOnce({ cliPath: '/opt/cli' })

    await store.resumeTicketAgent(PROJECT_PATH, ticket)

    const [, , command] = api.openProjectIn.mock.calls[0]
    expect(command.includes('/opt/cli')).toBe(isTold)
  })

  it('#482 resumes nothing in No Workflow, also when the caller holds an older copy', async () => {
    const { store } = storeWithDevTicket()
    const ticket = getBoard(store.state, PROJECT_PATH).tickets[0]
    const at = '2026-01-01T00:00:00.000Z'
    ticket.agentRun = { at, laneId: 'dev', output: '', status: 'interrupted', mode: 'terminal', sessionId: SESSION_ID, agentId: 'claude-code' }
    const staleCopy = { ...ticket }
    ticket.laneId = 'no-workflow'

    await store.resumeTicketAgent(PROJECT_PATH, staleCopy)

    expect(api.openProjectIn).not.toHaveBeenCalled()
    expect(store.agentRunning[ticket.id]).toBeFalsy()
  })

  it('resumes nothing while the ticket tracker is unknown (#342)', async () => {
    const { store } = storeWithDevTicket()
    const ticket = getBoard(store.state, PROJECT_PATH).tickets[0]
    const at = '2026-01-01T00:00:00.000Z'
    ticket.agentRun = { at, laneId: 'dev', output: '', status: 'interrupted', mode: 'terminal', sessionId: SESSION_ID, agentId: 'claude-code' }
    api.getTicketTracker.mockRejectedValueOnce(new Error('no handler'))

    await store.resumeTicketAgent(PROJECT_PATH, ticket)

    expect(api.openProjectIn).not.toHaveBeenCalled()
    expect(store.error).toBe('Agent not started: could not check where this app stores its tickets: no handler')
    expect(store.agentRunning[ticket.id]).toBe(false)
  })

  it('records a remote headless run against its machine and remote repo', async () => {
    const { store } = storeWithDevTicket()
    const ticket = getBoard(store.state, PROJECT_PATH).tickets[0]
    api.runTicketAgent.mockResolvedValue({ succeeded: true, output: 'done', attempts: 1 })
    const remote = { machine: MACHINE, remotePath: '~/repo' }

    await store.runTicketAgent(PROJECT_PATH, ticket, 'claude-code', 'prompt', { remote })

    const [, , , , , cwd, sentRemote] = api.runTicketAgent.mock.calls[0]
    expect(cwd).toBeUndefined()
    expect(sentRemote).toEqual(remote)
    expect(storedRun(store)).toMatchObject({ status: 'succeeded', host: MACHINE, cwd: 'repo', mode: 'headless' })
  })

  const handOffToRemoteLane = async (laneMachine: string, lastRunMachine?: string) => {
    const withRemoteDevLane = (laneId: string) => {
      const state = stateWithTicketIn(laneId)
      Object.assign(state.boards![PROJECT_PATH].lanes[2], { autoRunHost: laneMachine })
      const lastRun = { at: '2026-12-04T00:00:00.000Z', laneId: 'prd', output: '', status: 'succeeded', host: lastRunMachine }
      if (lastRunMachine) getBoard(state, PROJECT_PATH).tickets[0].agentRun = lastRun as TicketAgentRun
      return state
    }
    const store = useProjectsStore()
    store.state = withRemoteDevLane('prd')
    api.refreshProjectState.mockResolvedValue(withRemoteDevLane('dev'))
    api.autoRunLane.mockImplementation(openedInProject)
    await store.refresh()
    await flushLaunches()
    return store
  }

  it("hands off to a remote lane on the lane's machine, with its remembered path", async () => {
    const store = await handOffToRemoteLane(MACHINE)

    expect(api.autoRunLane).toHaveBeenCalledTimes(1)
    const [, , launches, , orchestrator, orchestratorMachine, remotePaths] = api.autoRunLane.mock.calls[0]
    expect(orchestratorMachine).toBe('')
    expect(launches[0].machine).toBe(MACHINE)
    expect(launches[0].command).toContain('Running on Hetzner box')
    expect(remotePaths).toEqual(REMOTE_PATHS)
    expect(orchestrator.title).toBe('AUTORUN-ORCHESTRATOR-IN-DEVELOPMENT · app#1a5e94')
    expect(orchestrator.command).toContain('#7')
    expect(store.notice).toBe('Full auto: #7 → In Development')
  })

  it('keeps a ticket on the machine it last ran on when the next lane has no machine', async () => {
    await handOffToRemoteLane('', MACHINE)

    const [, , launches, , , , remotePaths] = api.autoRunLane.mock.calls[0]
    expect(launches[0].machine).toBe(MACHINE)
    expect(remotePaths).toEqual(REMOTE_PATHS)
  })

  it("runs locally when the next lane forces Local, wherever the ticket last ran", async () => {
    await handOffToRemoteLane(FORCE_LOCAL_MACHINE, MACHINE)

    const [, , launches] = ticketLaunches()[0]
    expect(launches[0].machine).toBeUndefined()
  })

  it('runs locally when the machine the ticket last ran on is gone', async () => {
    await handOffToRemoteLane('', 'saved:removed')

    const [, , launches] = ticketLaunches()[0]
    expect(launches[0].machine).toBeUndefined()
  })

  it('starts nothing anywhere when the handoff machine is missing', async () => {
    const store = await handOffToRemoteLane('saved:removed')

    expect(api.autoRunLane).not.toHaveBeenCalled()
    expect(store.error).toBe(
      "Full auto couldn't start #7 in In Development. Press Retry on the ticket to try again.\nUnknown machine: saved:removed"
    )
    expect(getBoard(store.state, PROJECT_PATH).tickets[0].agentRun).toMatchObject({
      laneId: 'dev',
      status: 'failed',
      mode: 'terminal',
      output: 'Unknown machine: saved:removed'
    })
    expect(store.launchRetries).toEqual({})
  })
})

describe('boardRunningItems', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('names nothing while the board is idle', () => {
    const store = useProjectsStore()
    store.state = stateWithTicketIn('dev')
    expect(store.boardRunningItems(PROJECT_PATH)).toStrictEqual([])
    expect(store.boardAgentsRunning(PROJECT_PATH)).toBe(false)
  })

  it('names a ticket whose agent is running', () => {
    const store = useProjectsStore()
    store.state = stateWithTicketIn('dev')
    store.agentRunning = { 'ticket-1': true }
    expect(store.boardRunningItems(PROJECT_PATH)).toStrictEqual(['#7 Add the thing'])
    expect(store.boardAgentsRunning(PROJECT_PATH)).toBe(true)
  })

  it('drops a trailing period from a ticket title so the list reads cleanly', () => {
    const store = useProjectsStore()
    const state = stateWithTicketIn('dev')
    getBoard(state, PROJECT_PATH).tickets[0].title = 'Add the thing.'
    store.state = state
    store.agentRunning = { 'ticket-1': true }
    expect(store.boardRunningItems(PROJECT_PATH)).toStrictEqual(['#7 Add the thing'])
  })

  it('names a ticket once when both run sources report it', () => {
    const store = useProjectsStore()
    const state = stateWithTicketIn('dev')
    const [ticket] = getBoard(state, PROJECT_PATH).tickets
    ticket.agentRun = { at: '2026-01-01T00:00:00.000Z', laneId: 'dev', output: '', succeeded: false, status: 'running' }
    store.state = state
    store.agentRunning = { 'ticket-1': true }
    expect(store.boardRunningItems(PROJECT_PATH)).toStrictEqual(['#7 Add the thing'])
  })

  it('names a lane that is launching on this board only', () => {
    const store = useProjectsStore()
    store.state = stateWithTicketIn('idea')
    store.autoRunning = { [`${PROJECT_PATH}\nprd`]: true, '/code/other\ndev': true, [`${PROJECT_PATH}\ndev`]: false }
    expect(store.boardRunningItems(PROJECT_PATH)).toStrictEqual(['PRD lane (starting)'])
  })

  it('names launching lanes before running tickets', () => {
    const store = useProjectsStore()
    store.state = stateWithTicketIn('dev')
    store.agentRunning = { 'ticket-1': true }
    store.autoRunning = { [`${PROJECT_PATH}\nprd`]: true }
    expect(store.boardRunningItems(PROJECT_PATH)).toStrictEqual(['PRD lane (starting)', '#7 Add the thing'])
  })
})

describe('retrying a failed save (#350)', () => {
  const path = '/code/app'

  beforeEach(() => {
    setActivePinia(createPinia())
    vi.resetAllMocks()
    api.saveProjectState.mockImplementation(async (state: Phase999State) => state)
  })

  it.each([1, 2])('saves without an error or a log after %i failed tries, flipping a toggle once', async (failures) => {
    const store = useProjectsStore()
    const errorLog = silenceErrorLog()
    for (let failure = 0; failure < failures; failure++) api.saveProjectState.mockRejectedValueOnce(new Error(LOCKED_MESSAGE))

    await store.toggleHidden(path)

    expect(api.saveProjectState).toHaveBeenCalledTimes(failures + 1)
    expect(store.state.hiddenPaths).toEqual([path])
    expect(store.error).toBeNull()
    expect(errorLog).not.toHaveBeenCalled()
  })

  it('gives up after three tries, undoes once and reports it', async () => {
    const store = useProjectsStore()
    const undo = vi.fn((state: Phase999State) => state)
    const { expectTriedThriceAndLoggedOnce } = failEverySave()

    const saved = await store.save((state) => ({ ...state, hiddenPaths: [path] }), undo)

    expect(saved).toBe(false)
    expect(undo).toHaveBeenCalledTimes(1)
    expect(store.state.hiddenPaths).toEqual([])
    expectTriedThriceAndLoggedOnce()
  })

  it('does not send a save again once its tries have taken 15 seconds', async () => {
    const store = useProjectsStore()
    const errorLog = silenceErrorLog()
    const clock = vi.spyOn(performance, 'now').mockReturnValue(0)
    onTestFinished(() => clock.mockRestore())
    api.saveProjectState.mockImplementationOnce(async () => {
      clock.mockReturnValue(30_000)
      throw new Error('The server did not answer within 30 seconds.')
    })

    expect(await store.save()).toBe(false)

    expect(api.saveProjectState).toHaveBeenCalledTimes(1)
    expect(errorLog).toHaveBeenCalledWith('Save failed after 1 attempt:', expect.any(Error))
  })

  it('finishes the retries before a later save starts', async () => {
    const store = useProjectsStore()
    api.saveProjectState.mockRejectedValueOnce(new Error(LOCKED_MESSAGE))

    await Promise.all([store.toggleHidden('/code/first'), store.toggleHidden('/code/second')])

    const savedHiddenPaths = api.saveProjectState.mock.calls.map(([state]) => state.hiddenPaths)
    expect(savedHiddenPaths).toEqual([['/code/first'], ['/code/first'], ['/code/first', '/code/second']])
  })
})
