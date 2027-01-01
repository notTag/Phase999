import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { buildAutoRunLaunch, DEFAULT_AGENT, getBoard, launchOnMachine, type LaneScriptLaunch, type Phase999State, type Question, type Ticket } from '@/shared/projectTypes'
import { withRebuildAtTurn } from '@/stores/agentRuns'
import { useProjectsStore } from '@/stores/projects'
import { api } from '@/stores/projectsApiMock'
import {
  flushLaunches,
  mockEntityWrites,
  mockStartQueueWithFreeSlots,
  openedInProject,
  orchestratorLaunches,
  PROJECT_PATH,
  stateWithTicketIn,
  ticketLaunches
} from '@/stores/projectsStoreHarness'
import { departedWaitingTickets, rejoinStartQueue } from '@/stores/startQueue'
import { failedStartsText } from '@/stores/startFailures'

vi.mock('@/services/phase999Api', async () => ({
  phase999Api: (await import('@/stores/projectsApiMock')).api
}))

const ORCHESTRATOR_TAB = { title: 'AUTORUN-ORCHESTRATOR-IN-DEVELOPMENT · app#1a5e94', command: 'orchestrate' }

const stateWithTickets = (count: number, laneId = 'dev', patch: Partial<Ticket> = {}): Phase999State => {
  const state = stateWithTicketIn(laneId)
  const board = getBoard(state, PROJECT_PATH)
  const [ticket] = board.tickets
  const tickets = Array.from({ length: count }, (_, index) => ({ ...ticket, id: `ticket-${index + 1}`, number: index + 1, ...patch }))
  return { ...state, boards: { [PROJECT_PATH]: { ...board, tickets } } }
}

const openStore = (count: number) => {
  const store = useProjectsStore()
  store.state = stateWithTickets(count)
  return store
}
type Store = ReturnType<typeof useProjectsStore>

const settle = async () => {
  for (let round = 0; round < 4; round += 1) await flushLaunches()
}
const ticketOf = (store: Store, number: number) => store.board(PROJECT_PATH).tickets.find((ticket) => ticket.number === number)!
const waitingNumbers = (store: Store) => Object.values(store.waitingToStart).map(({ ticketId }) => Number(ticketId.split('-')[1]))
const launchedNumbers = () => ticketLaunches().map(([, , [launch]]) => launch.number)
const giveTurn = async (store: Store, number: number, laneId = 'dev') => {
  store.handleStartQueueEvent({ kind: 'turn', ticketId: `ticket-${number}`, laneId })
  await settle()
}
const reportsOf = (number: number) =>
  api.reportStart.mock.calls.filter(([{ ticketId }]) => ticketId === `ticket-${number}`).map(([, outcome]) => outcome)

const autoRun = async (store: Store, { machine = '', scripts }: { machine?: string; scripts?: LaneScriptLaunch } = {}) => {
  const board = store.board(PROJECT_PATH)
  const lane = board.lanes.find(({ id }) => id === 'dev')!
  const launches = board.tickets.map((ticket, index) => {
    const launchFor = (current: Ticket, undeliveredAnswers: Question[], queuedEntry?: Parameters<typeof buildAutoRunLaunch>[7]) =>
      buildAutoRunLaunch(current, lane, DEFAULT_AGENT, { undeliveredAnswers }, true, undefined, undefined, queuedEntry)
    const entry = withRebuildAtTurn(PROJECT_PATH, launchFor(ticket, []), launchFor)
    return index === 0 ? launchOnMachine(entry, machine) : entry
  })
  const hasLaunched = await store.withClaimedLane(PROJECT_PATH, 'dev', () => store.autoRunLane(
    PROJECT_PATH, 'dev', 'ghostty', 'Ghostty', launches, true, ORCHESTRATOR_TAB,
    undefined, undefined, undefined, undefined, false, undefined, scripts, {}
  ))
  await settle()
  return { hasLaunched, launches }
}

const handOff = async (count: number) => {
  const store = useProjectsStore()
  store.state = stateWithTickets(count, 'prd')
  api.refreshProjectState.mockResolvedValueOnce(stateWithTickets(count))
  await store.refresh()
  await settle()
  return store
}

const changeOutside = (store: Store, number: number, patch: Partial<Ticket>) => {
  const state = JSON.parse(JSON.stringify(store.state)) as Phase999State
  Object.assign(getBoard(state, PROJECT_PATH).tickets[number - 1], patch)
  api.refreshProjectState.mockResolvedValueOnce(state)
}

beforeEach(() => {
  setActivePinia(createPinia())
  vi.resetAllMocks()
  mockEntityWrites()
  mockStartQueueWithFreeSlots(3)
  api.autoRunLane.mockImplementation(openedInProject)
  api.terminalTabsAlive.mockResolvedValue(['gone'])
})

describe('Auto Run on a lane (#403)', () => {
  it('fetches once, opens the orchestrator first, starts 3 of 8 and says so', async () => {
    const store = openStore(8)
    await autoRun(store)
    expect(api.fetchOrigin).toHaveBeenCalledTimes(1)
    expect(api.autoRunLane.mock.calls[0]).toBe(orchestratorLaunches()[0])
    expect(launchedNumbers()).toEqual([1, 2, 3])
    expect(ticketLaunches().every((call) => call[9] === true && call[11] === true)).toBe(true)
    expect(waitingNumbers(store)).toEqual([4, 5, 6, 7, 8])
    expect(ticketOf(store, 1).agentRun).toMatchObject({ status: 'running', launchedAt: expect.any(String) })
    expect(ticketOf(store, 4).agentRun).toBeUndefined()
    expect(store.notice).toBe('Auto Run is starting 3 of 8 agents plus an orchestrator tab in Ghostty, one worktree each. 5 are waiting to start.')
    expect(Object.values(store.autoRunning)).toEqual([false])
    expect(store.launching).toEqual({})
    for (const number of [4, 5, 6, 7, 8]) await giveTurn(store, number)
    expect(launchedNumbers()).toEqual([1, 2, 3, 4, 5, 6, 7, 8])
    expect(orchestratorLaunches()).toHaveLength(1)
    expect(waitingNumbers(store)).toEqual([])
  })

  it('leaves the waiting sentence out when every ticket starts', async () => {
    const store = openStore(3)
    await autoRun(store)
    expect(store.notice).toBe('Auto Run is starting 3 agents plus an orchestrator tab in Ghostty, one worktree each.')
  })

  it('launches remote tickets with the orchestrator and queues only the local ones', async () => {
    const store = openStore(2)
    await autoRun(store, { machine: 'pc' })
    const [[, , directTabs]] = api.autoRunLane.mock.calls
    expect(directTabs.map(({ number }: { number: number }) => number)).toEqual([1])
    expect(api.joinStartQueue.mock.calls[0][0].map(({ ticketId }) => ticketId)).toEqual(['ticket-2'])
  })

  it('fails the whole batch and its orchestrator when the fetch fails', async () => {
    const store = openStore(8)
    api.fetchOrigin.mockResolvedValueOnce({ passingFailure: 'Could not fetch origin' })
    expect((await autoRun(store)).hasLaunched).toBe(false)
    expect(api.autoRunLane).not.toHaveBeenCalled()
    expect(api.joinStartQueue).not.toHaveBeenCalled()
    expect(store.board(PROJECT_PATH).tickets.every(({ agentRun }) => agentRun?.status === 'failed')).toBe(true)
    expect(store.launching).toEqual({})
  })

  it('names the tickets another window already queued', async () => {
    const store = openStore(2)
    api.joinStartQueue.mockResolvedValueOnce({ joined: [{ ticketId: 'ticket-1', laneId: 'dev' }], startingCount: 0 })
    await autoRun(store)
    expect(waitingNumbers(store)).toEqual([1])
    expect(store.notice).toContain('starting 0 of 1 agent plus')
    expect(store.notice).toContain('1 is waiting to start. Skipped #2: already waiting to start in In Development')
  })

  it('keeps the listed session, title and branch, and builds the prompt from the text at its turn', async () => {
    const store = openStore(4)
    const { launches } = await autoRun(store)
    const listed = launches[3]
    changeOutside(store, 4, { title: 'Renamed', description: 'Newer text' })
    await giveTurn(store, 4)
    const [, , [launch]] = ticketLaunches().at(-1)!
    expect(launch).toMatchObject({ title: listed.launch.title, branchName: listed.launch.branchName })
    expect(launch.command).toContain('Newer text')
    expect(ticketOf(store, 4).agentRun).toMatchObject({ sessionId: listed.sessionId, tabTitle: listed.launch.title })
  })

  it('fails only its own ticket after the queue, with every failure in one banner', async () => {
    const store = openStore(4)
    api.autoRunLane
      .mockImplementationOnce(openedInProject)
      .mockRejectedValueOnce(new Error('Could not create the worktree'))
      .mockImplementationOnce(openedInProject)
      .mockRejectedValueOnce(new Error("Ghostty didn't answer"))
    await autoRun(store)
    expect(failedStartsText(store.startFailures)).toBe(
      "Couldn't start 2 agents in In Development.\n#1: Could not create the worktree\n#3: Ghostty didn't answer"
    )
    expect(ticketOf(store, 1).agentRun).toMatchObject({ status: 'failed', output: 'Could not create the worktree' })
    expect(ticketOf(store, 2).agentRun?.status).toBe('running')
    expect([reportsOf(1), reportsOf(2), reportsOf(3)]).toEqual([['ended'], ['launched'], ['ended']])
    await store.updateTicket(PROJECT_PATH, 'ticket-2', { description: 'Edited' })
    expect(store.startFailures[0].starts).toHaveLength(2)
  })
})

describe('the check before a start (#403)', () => {
  const newerRun = { at: '2030-01-01T00:00:00.000Z', startedAt: '2030-01-01T00:00:00.000Z', laneId: 'dev', output: '', status: 'running', mode: 'terminal' } as const

  it.each<[string, Partial<Ticket>]>([
    ['moved', { laneId: 'idea' }],
    ['got a newer run', { agentRun: newerRun }],
    ['waits for another ticket', { waitsFor: [1], holdLaneId: 'idea' }]
  ])('never starts a ticket that %s', async (_name, patch) => {
    const store = openStore(4)
    await autoRun(store)
    changeOutside(store, 4, patch)
    await giveTurn(store, 4)
    expect(launchedNumbers()).toEqual([1, 2, 3])
    expect(reportsOf(4)).toEqual(['ended'])
    expect(waitingNumbers(store)).toEqual([])
    expect(store.startFailures).toEqual([])
  })

  it('needs Full auto for a handoff only', async () => {
    const handedOff = await handOff(4)
    changeOutside(handedOff, 4, { fullAuto: false })
    await giveTurn(handedOff, 4)
    expect(launchedNumbers()).toEqual([1, 2, 3])

    setActivePinia(createPinia())
    api.autoRunLane.mockClear()
    const store = openStore(4)
    await autoRun(store)
    changeOutside(store, 4, { fullAuto: false })
    await giveTurn(store, 4)
    expect(launchedNumbers()).toEqual([1, 2, 3, 4])
  })

  it('keeps waiting when the board cannot be read', async () => {
    const store = openStore(4)
    await autoRun(store)
    api.refreshProjectState.mockRejectedValueOnce(new Error('database is locked'))
    await giveTurn(store, 4)
    expect(reportsOf(4)).toEqual(['postponed'])
    expect(store.error).toBe('database is locked')
    expect(waitingNumbers(store)).toEqual([4])
    await giveTurn(store, 4)
    expect(launchedNumbers()).toEqual([1, 2, 3, 4])
  })

  it('launches once when a turn is repeated', async () => {
    const store = openStore(4)
    await autoRun(store)
    store.handleStartQueueEvent({ kind: 'turn', ticketId: 'ticket-4', laneId: 'dev' })
    await giveTurn(store, 4)
    expect(launchedNumbers()).toEqual([1, 2, 3, 4])
  })

  it('gives back a turn for a ticket it does not hold', async () => {
    await giveTurn(openStore(1), 9)
    expect(reportsOf(9)).toEqual(['ended'])
  })
})

describe('leaving the queue (#403)', () => {
  it('drops a ticket that moves or is deleted, and does not put it back', async () => {
    const store = openStore(6)
    await autoRun(store)
    await store.updateTicket(PROJECT_PATH, 'ticket-4', { laneId: 'idea' })
    await store.removeTicket(PROJECT_PATH, 'ticket-5')
    expect(departedWaitingTickets(store)).toHaveLength(2)
    await store.dropDepartedStarts()
    expect(waitingNumbers(store)).toEqual([6])
    expect(api.leaveStartQueue).toHaveBeenCalledWith({ ticketId: 'ticket-4', laneId: 'dev' })
    await store.updateTicket(PROJECT_PATH, 'ticket-4', { laneId: 'dev' })
    await giveTurn(store, 4)
    expect(launchedNumbers()).toEqual([1, 2, 3])
  })

  it("takes a ticket out with Don't start, unless its turn came", async () => {
    const store = openStore(5)
    await autoRun(store)
    api.leaveStartQueue.mockResolvedValueOnce('left').mockResolvedValueOnce('starting')
    await store.leaveStartQueue(ticketOf(store, 4))
    expect(waitingNumbers(store)).toEqual([5])
    await store.leaveStartQueue(ticketOf(store, 5))
    expect(waitingNumbers(store)).toEqual([5])
    expect(store.notice).toBe('#5 is already starting.')
  })

  it('puts its waiting tickets back in line after a lost connection', async () => {
    const store = openStore(5)
    await autoRun(store)
    api.joinStartQueue.mockClear()
    await rejoinStartQueue(store)
    expect(api.joinStartQueue.mock.calls[0][0].map(({ ticketId }) => ticketId)).toEqual(['ticket-4', 'ticket-5'])
    await settle()
    expect(launchedNumbers()).toEqual([1, 2, 3, 4, 5])
  })

  it('stops showing a ticket another window took out', async () => {
    const store = openStore(4)
    await autoRun(store)
    store.handleStartQueueEvent({ kind: 'removed', ticketId: 'ticket-4', laneId: 'dev' })
    expect(waitingNumbers(store)).toEqual([])
  })

  it('lets ▶ Run go ahead once the ticket left, but not while it starts or runs elsewhere', async () => {
    const store = openStore(4)
    await autoRun(store)
    api.leaveStartQueue.mockResolvedValueOnce('left')
    expect(await store.leaveStartQueueToRun(PROJECT_PATH, ticketOf(store, 4))).toBe(true)
    expect(waitingNumbers(store)).toEqual([])
    api.leaveStartQueue.mockResolvedValueOnce('starting')
    expect(await store.leaveStartQueueToRun(PROJECT_PATH, ticketOf(store, 4))).toBe(false)
    expect(await store.leaveStartQueueToRun(PROJECT_PATH, ticketOf(store, 1))).toBe(false)
    expect(store.notice).toBe('Skipped #1: agent already running in In Development')
  })

  it('counts waiting tickets as running items', async () => {
    const store = openStore(4)
    await autoRun(store)
    expect(store.boardRunningItems(PROJECT_PATH)).toContain('#4 (waiting to start)')
  })
})

describe('a ticket taken out of the queue (#458)', () => {
  const refusalOf = (number: number) => ({
    id: expect.stringMatching(/./), laneId: 'dev', reason: `The user took #${number} out of the start queue.`
  })
  const pressDontStart = async (store: Store, number: number) => {
    api.leaveStartQueue.mockResolvedValueOnce('left')
    await store.leaveStartQueue(ticketOf(store, number))
    await settle()
  }
  const sendRemoved = async (store: Store, number: number) => {
    store.handleStartQueueEvent({ kind: 'removed', ticketId: `ticket-${number}`, laneId: 'dev' })
    await settle()
  }
  const queuedByAutoRun = async (scripts?: LaneScriptLaunch) => {
    const store = openStore(4)
    await autoRun(store, { scripts })
    expect(waitingNumbers(store)).toEqual([4])
    return store
  }

  it.each([
    ['Full auto', "Don't start", () => handOff(4), pressDontStart],
    ['Full auto', 'the removed event', () => handOff(4), sendRemoved],
    ['Auto Run', "Don't start", () => queuedByAutoRun(), pressDontStart],
    ['Auto Run', 'the removed event', () => queuedByAutoRun(), sendRemoved]
  ])('queued by %s saves a start refusal on %s', async (_queuedBy, _wayOut, queueTickets, takeOut) => {
    const store = await queueTickets()
    await takeOut(store, 4)
    expect(waitingNumbers(store)).toEqual([])
    expect(ticketOf(store, 4).startRefusal).toEqual(refusalOf(4))
    expect(api.saveStartRefusal).toHaveBeenCalledTimes(1)
    expect(store.error).toBeNull()
  })

  it('saves it once when the event and the answer to the button both arrive', async () => {
    const store = await handOff(4)
    await sendRemoved(store, 4)
    await pressDontStart(store, 4)
    expect(api.saveStartRefusal).toHaveBeenCalledTimes(1)
  })

  it('loses the refusal once its agent runs', async () => {
    const store = await handOff(4)
    await pressDontStart(store, 4)
    expect(ticketOf(store, 4).startRefusal).toBeDefined()
    await autoRun(store)
    await giveTurn(store, 4)
    expect(ticketOf(store, 4).agentRun?.status).toBe('running')
    expect(ticketOf(store, 4).startRefusal).toBeUndefined()
  })

  it('says so when the refusal cannot be saved', async () => {
    const store = await handOff(4)
    api.saveStartRefusal.mockRejectedValueOnce(new Error('database is locked'))
    await pressDontStart(store, 4)
    expect(waitingNumbers(store)).toEqual([])
    expect(store.error).toBe("Couldn't save why no agent started for #4: database is locked")
  })

  it('saves nothing when its turn already came', async () => {
    const store = await handOff(4)
    api.leaveStartQueue.mockResolvedValueOnce('starting')
    await store.leaveStartQueue(ticketOf(store, 4))
    await settle()
    expect(api.saveStartRefusal).not.toHaveBeenCalled()
  })

  it('saves nothing when the user runs it by hand, here or in another window', async () => {
    const store = await handOff(5)
    api.leaveStartQueue.mockResolvedValueOnce('left')
    await store.leaveStartQueueToRun(PROJECT_PATH, ticketOf(store, 4))
    store.handleStartQueueEvent({ kind: 'run-by-hand', ticketId: 'ticket-5', laneId: 'dev' })
    await settle()
    expect(waitingNumbers(store)).toEqual([])
    expect(api.saveStartRefusal).not.toHaveBeenCalled()
  })

  it('saves nothing for a script run', async () => {
    const store = await queuedByAutoRun({ laneId: 'dev', runsTickets: true, runsOrchestrator: false, ticketIds: [] })
    await pressDontStart(store, 4)
    expect(waitingNumbers(store)).toEqual([])
    expect(api.saveStartRefusal).not.toHaveBeenCalled()
  })

  it('saves nothing for a ticket that already left the lane', async () => {
    const store = await handOff(4)
    await store.updateTicket(PROJECT_PATH, 'ticket-4', { laneId: 'idea' })
    await sendRemoved(store, 4)
    expect(api.saveStartRefusal).not.toHaveBeenCalled()
  })

  it.each<[string, Partial<Ticket>]>([
    ['is held', { waitsFor: [1], holdLaneId: 'idea' }],
    ['lost Full auto', { fullAuto: false }],
    ['got a newer run', { agentRun: { at: '2030-01-01T00:00:00.000Z', startedAt: '2030-01-01T00:00:00.000Z', laneId: 'dev', output: '', status: 'running' } }]
  ])('saves nothing when its start is dropped because it %s', async (_name, patch) => {
    const store = await handOff(4)
    changeOutside(store, 4, patch)
    await giveTurn(store, 4)
    expect(launchedNumbers()).toEqual([1, 2, 3])
    expect(api.saveStartRefusal).not.toHaveBeenCalled()
  })
})

describe('Full auto handoffs (#403)', () => {
  it('wait their turn, and the notice counts them', async () => {
    const store = await handOff(5)
    expect(launchedNumbers()).toEqual([1, 2, 3])
    expect(waitingNumbers(store)).toEqual([4, 5])
    expect(store.notice).toBe('Full auto: #1, #2, #3, #4, #5 → In Development. 2 are waiting to start.')
  })

  it('#451: read the answers nobody picked up again at each turn', async () => {
    const answerTo = (number: number, answer: string, patch: Partial<Question> = {}): Question => ({
      id: `question-${number}`, projectPath: PROJECT_PATH, ticketId: `ticket-${number}`, ticketNumber: number, laneId: 'prd', asker: 'ticket-agent',
      question: 'Which one?', outlivesLane: true, state: 'answered', answer, askedAt: '', answeredAt: '', ...patch
    })
    const promptOf = (number: number) => ticketLaunches().find(([, , [launch]]) => launch.number === number)![2][0].command
    const atLaunch = [answerTo(1, 'First'), answerTo(2, 'For the lane', { asker: 'lane-orchestrator' }), answerTo(4, 'Confirmed meanwhile')]
    api.listQuestions.mockResolvedValue(atLaunch)
    const store = await handOff(6)
    expect(promptOf(1)).toContain('> First')
    expect(promptOf(2)).not.toContain('Answers nobody picked up')
    api.listQuestions.mockResolvedValue([answerTo(4, 'Confirmed meanwhile', { deliveredAt: 'now' }), answerTo(5, 'Given meanwhile')])
    await giveTurn(store, 4)
    await giveTurn(store, 5)
    expect(promptOf(4)).not.toContain('Confirmed meanwhile')
    expect(promptOf(5)).toContain('> Given meanwhile')
    api.listQuestions.mockRejectedValue(new Error('locked'))
    await giveTurn(store, 6)
    expect(promptOf(6)).not.toContain('Answers nobody picked up')
    api.listQuestions.mockReset()
  })

  it('join the queue while earlier tickets of the lane wait, with one orchestrator', async () => {
    const store = await handOff(4)
    api.terminalTabsAlive.mockResolvedValue(['alive'])
    const board = getBoard(store.state, PROJECT_PATH)
    const late = { ...board.tickets[0], id: 'ticket-9', number: 9, agentRun: undefined }
    store.state = { ...store.state, boards: { [PROJECT_PATH]: { ...board, tickets: [...board.tickets, late] } } }
    const toLane = board.lanes.find(({ id }) => id === 'dev')!
    mockStartQueueWithFreeSlots(0)
    await store.startFullAutoHandoffs([{ projectPath: PROJECT_PATH, handoffs: [{ ticket: board.tickets[3], toLane }, { ticket: late, toLane }] }])
    await settle()
    expect(waitingNumbers(store)).toEqual([4, 9])
    expect(orchestratorLaunches()).toHaveLength(1)
    expect(store.notice).toBe('Full auto: #9 → In Development. 1 is waiting to start. Skipped #4: already waiting to start in In Development')
    expect(store.launching).toEqual({})
  })

  it('retry each failed start on its own and keep both reasons readable', async () => {
    api.autoRunLane
      .mockImplementationOnce(openedInProject)
      .mockResolvedValueOnce({ runDirectories: [], passingFailure: 'git timed out' })
      .mockResolvedValueOnce({ runDirectories: [], passingFailure: 'ssh timed out' })
    const store = await handOff(2)
    expect(Object.keys(store.launchRetries)).toEqual(['ticket-1', 'ticket-2'])
    expect(store.notice).toMatch(
      /^Full auto couldn't start #1, #2 in In Development\.\n#1: next try at .+\. git timed out\n#2: next try at .+\. ssh timed out/
    )
  })

  it('ask for Retry when a failure will not pass', async () => {
    api.autoRunLane.mockImplementationOnce(openedInProject).mockRejectedValueOnce(new Error('No such terminal'))
    const store = await handOff(1)
    expect(failedStartsText(store.startFailures)).toBe(
      "Full auto couldn't start #1 in In Development. Press Retry on the ticket to try again.\n#1: No such terminal"
    )
    expect(store.launchRetries).toEqual({})
  })
})
