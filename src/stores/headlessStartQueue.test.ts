import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  buildAutoRunLaunch,
  buildHeadlessAutoRunEntry,
  DEFAULT_AGENT,
  getBoard,
  type LaneScriptLaunch,
  type Phase999State,
  type Ticket
} from '@/shared/projectTypes'
import type { StartQueueEntry, StartQueueEvent } from '@/shared/startQueue'
import { useMachinesStore } from '@/stores/machines'
import { useProjectsStore } from '@/stores/projects'
import { api } from '@/stores/projectsApiMock'
import { mockEntityWrites, openedInProject, PROJECT_PATH, stateWithTicketIn, ticketLaunches } from '@/stores/projectsStoreHarness'
import { failedStartsText } from '@/stores/startFailures'
import { createStartQueue, START_TIME_LIMIT_MS, UP_CHECK_INTERVAL_MS } from '../../electron/startQueue'

vi.mock('@/services/phase999Api', async () => ({
  phase999Api: (await import('@/stores/projectsApiMock')).api
}))

type Store = ReturnType<typeof useProjectsStore>
interface AgentResult {
  succeeded: boolean
  output: string
  killed?: boolean
}
interface SentRun {
  finish: (result: AgentResult) => void
  reject: (error: Error) => void
}

const LIMIT = 3
const HEADLESS_ORCHESTRATOR = { agentId: 'claude-code', prompt: 'Watch.', sessionName: 'AUTORUN-ORCHESTRATOR', machine: 'local' }
const SCRIPTS: LaneScriptLaunch = { laneId: 'dev', runsTickets: true, runsOrchestrator: false, ticketIds: [] }
const upIds = new Set<string>()
const sentRuns = new Map<string, SentRun>()

const connectRealQueue = () => {
  const queue = createStartQueue({
    limit: () => LIMIT,
    areUp: async (entries: StartQueueEntry[]) => entries.map(({ sessionId, scriptRunId }) => upIds.has(sessionId ?? scriptRunId ?? ''))
  })
  const id = {}
  const notify = (event: StartQueueEvent) => queueMicrotask(() => useProjectsStore().handleStartQueueEvent(event))
  const owner = { id, notify, onGone: () => () => undefined }
  api.joinStartQueue.mockImplementation(async (entries) => queue.join(owner, entries))
  api.leaveStartQueue.mockImplementation(async (ticket) => queue.leave(ticket))
  api.reportStart.mockImplementation(async (ticket, outcome) => void queue.report(id, ticket, outcome))
}

const pass = (milliseconds: number) => vi.advanceTimersByTimeAsync(milliseconds)
const settle = () => pass(10)

const holdRun = (runId: string | undefined) =>
  new Promise<AgentResult>((finish, reject) => void sentRuns.set(runId ?? '', { finish, reject }))

const openStore = (count: number) => {
  const state = stateWithTicketIn('dev')
  const board = getBoard(state, PROJECT_PATH)
  const [ticket] = board.tickets
  const tickets = Array.from({ length: count }, (_, index) => ({ ...ticket, id: `ticket-${index + 1}`, number: index + 1, title: `Ticket ${index + 1}` }))
  const store = useProjectsStore()
  store.state = { ...state, boards: { [PROJECT_PATH]: { ...board, tickets } } }
  return store
}
const ticketOf = (store: Store, number: number) => store.board(PROJECT_PATH).tickets.find((ticket) => ticket.number === number)!
const waitingNumbers = (store: Store) => Object.values(store.waitingToStart).map(({ ticketId }) => Number(ticketId.split('-')[1]))
const startedNumbers = (store: Store) => store.board(PROJECT_PATH).tickets.filter(({ agentRun }) => agentRun).map(({ number }) => number)
const runOf = (store: Store, number: number) => sentRuns.get(ticketOf(store, number).agentRun?.sessionId ?? '')!

interface HeadlessOptions {
  agentId?: string
  tickets?: Ticket[]
  machine?: string
  useWorktrees?: boolean
  waitsForTurns?: boolean
  scripts?: LaneScriptLaunch
  orchestrator?: typeof HEADLESS_ORCHESTRATOR
  beforeRebuild?: (ticket: Ticket) => Promise<void>
}

const autoRunHeadless = async (store: Store, options: HeadlessOptions = {}) => {
  const { agentId = 'claude-code', tickets, machine, useWorktrees = true, waitsForTurns = true, scripts, orchestrator, beforeRebuild } = options
  const board = store.board(PROJECT_PATH)
  const lane = board.lanes.find(({ id }) => id === 'dev')!
  const entries = (tickets ?? board.tickets).map((ticket, index) => {
    const entry = buildHeadlessAutoRunEntry(ticket, lane, {}, useWorktrees)
    const rebuiltFor = async (current: Ticket) => {
      await beforeRebuild?.(current)
      return buildHeadlessAutoRunEntry(current, lane, {}, useWorktrees, entry)
    }
    return { ...entry, rebuiltFor, machine: index === 0 ? machine : undefined }
  })
  const launch = store.withClaimedLane(PROJECT_PATH, 'dev', () => store.autoRunLaneHeadless(
    PROJECT_PATH, 'dev', agentId, 'opus', entries, useWorktrees, orchestrator, undefined, scripts, waitsForTurns
  ))
  await settle()
  return launch
}

const changeOutside = (store: Store, number: number, patch: Partial<Ticket>) => {
  const state = JSON.parse(JSON.stringify(store.state)) as Phase999State
  Object.assign(getBoard(state, PROJECT_PATH).tickets[number - 1], patch)
  api.refreshProjectState.mockResolvedValueOnce(state)
}

beforeEach(() => {
  vi.useFakeTimers()
  setActivePinia(createPinia())
  vi.resetAllMocks()
  upIds.clear()
  sentRuns.clear()
  mockEntityWrites()
  connectRealQueue()
  api.autoRunLane.mockImplementation(openedInProject)
  api.terminalTabsAlive.mockResolvedValue(['gone'])
  api.prepareTicketWorktrees.mockImplementation(async (_path: string, [{ number }]: { number: number }[]) => ({
    worktreePaths: [`${PROJECT_PATH}/.worktrees/t${number}`]
  }))
  api.runTicketAgent.mockImplementation((_path: string, _agentId: string, _prompt: string, _model: string, sessionId: string) => holdRun(sessionId))
})
afterEach(async () => {
  await pass(10 * START_TIME_LIMIT_MS)
  vi.useRealTimers()
})

describe('headless Auto Run in the start queue (#436)', () => {
  it('starts 3 of 8 after one fetch, returns at once, and runs all 8 as slots time out', async () => {
    const store = openStore(8)
    expect(await autoRunHeadless(store)).toBe(true)
    expect(api.fetchOrigin).toHaveBeenCalledTimes(1)
    expect(api.prepareTicketWorktrees.mock.calls.every(([, tickets, , isFetched]) => tickets.length === 1 && isFetched === true)).toBe(true)
    expect(Object.values(store.autoRunning)).toEqual([false])
    expect(store.launching).toEqual({})
    expect(startedNumbers(store)).toEqual([1, 2, 3])
    expect(waitingNumbers(store)).toEqual([4, 5, 6, 7, 8])
    expect(store.notice).toBe('Auto Run is starting 3 of 8 headless runs, one worktree each. 5 are waiting to start.')
    expect(ticketOf(store, 1)).toMatchObject({
      worktreePath: `${PROJECT_PATH}/.worktrees/t1`,
      agentRun: { status: 'running', mode: 'headless', cwd: `${PROJECT_PATH}/.worktrees/t1` }
    })
    await pass(START_TIME_LIMIT_MS + UP_CHECK_INTERVAL_MS)
    expect(startedNumbers(store)).toEqual([1, 2, 3, 4, 5, 6])
    await pass(START_TIME_LIMIT_MS + UP_CHECK_INTERVAL_MS)
    expect(startedNumbers(store)).toEqual([1, 2, 3, 4, 5, 6, 7, 8])
    expect(api.fetchOrigin).toHaveBeenCalledTimes(1)
  })

  it('shares the limit with a terminal lane', async () => {
    const store = openStore(4)
    const board = store.board(PROJECT_PATH)
    await autoRunHeadless(store, { tickets: board.tickets.slice(0, 2), useWorktrees: false })
    const prdLane = board.lanes.find(({ id }) => id === 'prd')!
    for (const id of ['ticket-3', 'ticket-4']) await store.updateTicket(PROJECT_PATH, id, { laneId: 'prd' })
    const prdTickets = store.board(PROJECT_PATH).tickets.slice(2)
    const launches = prdTickets.map((ticket) => buildAutoRunLaunch(ticket, prdLane, DEFAULT_AGENT, {}, false))
    void store.autoRunLane(
      PROJECT_PATH, 'prd', 'ghostty', 'Ghostty', launches, false,
      undefined, undefined, undefined, undefined, undefined, false, undefined, undefined, {}
    )
    await settle()
    expect(ticketLaunches().map(([, , [launch]]) => launch.number)).toEqual([3])
    expect(waitingNumbers(store)).toEqual([4])
    runOf(store, 1).finish({ succeeded: true, output: 'done' })
    await settle()
    expect(ticketLaunches().map(([, , [launch]]) => launch.number)).toEqual([3, 4])
  })

  it('frees a slot once per run: found twice, then ended', async () => {
    const store = openStore(8)
    await autoRunHeadless(store)
    upIds.add(ticketOf(store, 1).agentRun!.sessionId!)
    await pass(UP_CHECK_INTERVAL_MS)
    expect(startedNumbers(store)).toEqual([1, 2, 3])
    await pass(UP_CHECK_INTERVAL_MS)
    expect(startedNumbers(store)).toEqual([1, 2, 3, 4])
    runOf(store, 1).finish({ succeeded: true, output: 'done' })
    await settle()
    expect(startedNumbers(store)).toEqual([1, 2, 3, 4])
  })

  it.each([
    ['finished', { succeeded: true, output: 'done' }],
    ['failed', { succeeded: false, output: 'broke' }],
    ['killed', { succeeded: false, output: '', killed: true }]
  ])('frees the slot of a run that %s before it was found', async (_name, result) => {
    const store = openStore(5)
    await autoRunHeadless(store)
    runOf(store, 2).finish(result)
    await settle()
    expect(startedNumbers(store)).toEqual([1, 2, 3, 4])
  })

  it('fails only the tickets that never started, in one banner', async () => {
    api.prepareTicketWorktrees.mockRejectedValueOnce(new Error('#1: could not create worktree'))
    const store = openStore(5)
    store.error = 'An earlier error'
    await autoRunHeadless(store)
    expect(startedNumbers(store)).toEqual([1, 2, 3, 4])
    runOf(store, 2).reject(new Error('Unknown agent'))
    await settle()
    expect(startedNumbers(store)).toEqual([1, 2, 3, 4, 5])
    expect(failedStartsText(store.startFailures)).toBe(
      "Couldn't start 2 agents in In Development.\n#1: could not create worktree\n#2: Unknown agent"
    )
    expect(ticketOf(store, 1).agentRun).toMatchObject({ status: 'failed', output: '#1: could not create worktree', sessionId: undefined })
    expect(store.error).toBe('An earlier error')
  })

  it('starts nothing when the fetch fails', async () => {
    api.fetchOrigin.mockResolvedValueOnce({ passingFailure: 'Could not fetch origin' })
    const store = openStore(4)
    expect(await autoRunHeadless(store, { orchestrator: HEADLESS_ORCHESTRATOR })).toBe(false)
    expect(store.error).toBe('Could not fetch origin')
    expect(api.startBackgroundAgent).not.toHaveBeenCalled()
    expect(startedNumbers(store)).toEqual([])
    expect([store.waitingToStart, store.launching]).toEqual([{}, {}])
  })

  it('starts the orchestrator before the queue, which does not count it', async () => {
    api.startBackgroundAgent.mockResolvedValue({ started: true, backgroundId: '8ac806af', output: '' })
    const store = openStore(4)
    await autoRunHeadless(store, { orchestrator: HEADLESS_ORCHESTRATOR, useWorktrees: false })
    const [orchestratorOrder] = api.startBackgroundAgent.mock.invocationCallOrder
    const [joinOrder] = api.joinStartQueue.mock.invocationCallOrder
    expect(orchestratorOrder).toBeLessThan(joinOrder)
    expect(store.notice).toBe('Auto Run is starting 3 of 4 headless runs plus a headless orchestrator. 1 is waiting to start.')
  })

  it('never starts a ticket that moves while its undelivered answers are read (#451)', async () => {
    const store = openStore(2)
    const beforeRebuild = async ({ id, number }: Ticket) => {
      if (number === 1) await store.updateTicket(PROJECT_PATH, id, { laneId: 'idea' })
    }
    await autoRunHeadless(store, { beforeRebuild, useWorktrees: false })
    expect(startedNumbers(store)).toEqual([2])
    expect([store.waitingToStart, store.launching]).toEqual([{}, {}])
  })

  it.each<[string, Partial<Ticket>]>([
    ['moved', { laneId: 'idea' }],
    ['got a newer run', { agentRun: { at: '2030-01-01T00:00:00.000Z', startedAt: '2030-01-01T00:00:00.000Z', laneId: 'dev', output: '', status: 'succeeded' } }]
  ])('never starts a waiting ticket that %s', async (_name, patch) => {
    const store = openStore(4)
    await autoRunHeadless(store)
    changeOutside(store, 4, patch)
    runOf(store, 1).finish({ succeeded: true, output: 'done' })
    await settle()
    expect(api.runTicketAgent).toHaveBeenCalledTimes(3)
    expect(waitingNumbers(store)).toEqual([])
  })

  it("never starts a ticket taken out with Don't start", async () => {
    const store = openStore(4)
    await autoRunHeadless(store)
    await store.leaveStartQueue(ticketOf(store, 4))
    expect(ticketOf(store, 4).startRefusal).toEqual({
      id: expect.stringMatching(/./), laneId: 'dev', reason: 'The user took #4 out of the start queue.'
    })
    runOf(store, 1).finish({ succeeded: true, output: 'done' })
    await settle()
    expect(api.runTicketAgent).toHaveBeenCalledTimes(3)
  })

  it.each([
    ['claude-code', api.killTicketAgentRun],
    ['codex', api.stopHeadlessAgentRun]
  ])('does not send a %s run that was killed while its worktree was made', async (agentId, killCall) => {
    let finishWorktree: () => void = () => undefined
    api.prepareTicketWorktrees.mockImplementationOnce(
      () => new Promise((resolve) => (finishWorktree = () => resolve({ worktreePaths: ['/w/t1'] })))
    )
    killCall.mockResolvedValue({ outcome: 'not-found' })
    const store = openStore(4)
    await autoRunHeadless(store, { agentId })
    await store.killTicketAgentRun(PROJECT_PATH, ticketOf(store, 1))
    expect(killCall).toHaveBeenCalledTimes(1)
    finishWorktree()
    await settle()
    expect(ticketOf(store, 1).agentRun).toMatchObject({ status: 'interrupted', sessionId: undefined })
    expect(ticketOf(store, 1).agentRun?.output).not.toContain('Resume')
    expect(startedNumbers(store)).toEqual([1, 2, 3, 4])
    expect(api.runTicketAgent).toHaveBeenCalledTimes(3)
  })

  it.each([
    ['agents', undefined, api.killTicketAgentRun, api.runTicketAgent],
    ['scripts', SCRIPTS, api.stopLaneScript, api.runLaneScript]
  ])('waits for a kill that is still going before sending %s', async (_name, scripts, killCall, sendCall) => {
    let finishWorktree: () => void = () => undefined
    let finishKill: () => void = () => undefined
    sendCall.mockImplementation(() => new Promise(() => undefined))
    api.prepareTicketWorktrees.mockImplementationOnce(
      () => new Promise((resolve) => (finishWorktree = () => resolve({ worktreePaths: ['/w/t1'] })))
    )
    killCall.mockImplementationOnce(() => new Promise((resolve) => (finishKill = () => resolve({ outcome: 'not-found' }))))
    const store = openStore(1)
    await autoRunHeadless(store, { scripts })
    const kill = store.killTicketAgentRun(PROJECT_PATH, ticketOf(store, 1))
    finishWorktree()
    await settle()
    finishKill()
    await kill
    await settle()
    expect(ticketOf(store, 1).agentRun?.status).toBe('interrupted')
    expect(sendCall).not.toHaveBeenCalled()
  })

  it('does not call a run that lost its connection one that never started', async () => {
    const store = openStore(1)
    await autoRunHeadless(store)
    const sessionId = ticketOf(store, 1).agentRun?.sessionId
    runOf(store, 1).reject(new TypeError('Failed to fetch'))
    await settle()
    expect(failedStartsText(store.startFailures)).toBe('')
    expect(store.error).toBe("Agent run on #1 failed — see the ticket's last run.")
    expect(ticketOf(store, 1).agentRun).toMatchObject({ status: 'failed', sessionId })
  })

  it.each([
    [true, true],
    [false, false]
  ])('names the branch in a waiting ticket\'s prompt only with worktrees (%s)', async (useWorktrees, namesBranch) => {
    const store = openStore(4)
    await autoRunHeadless(store, { useWorktrees })
    runOf(store, 1).finish({ succeeded: true, output: 'done' })
    await settle()
    expect(api.runTicketAgent.mock.calls[3][2].includes('t4-ticket-4')).toBe(namesBranch)
  })

  it('keeps the queued session, branch and name, and uses the text at its turn', async () => {
    const store = openStore(4)
    await autoRunHeadless(store)
    const queuedSessionId = api.joinStartQueue.mock.calls[0][0][3].sessionId
    changeOutside(store, 4, { title: 'Renamed', description: 'Newer text' })
    runOf(store, 1).finish({ succeeded: true, output: 'done' })
    await settle()
    const [, , prompt, , sessionId, , , sessionName] = api.runTicketAgent.mock.calls[3]
    expect(prompt).toContain('Newer text')
    expect([sessionId, sessionName]).toEqual([queuedSessionId, '4-In-Development'])
    expect(ticketOf(store, 4).branchName).toBe('t4-ticket-4')
  })

  it('starts a ticket on another machine at once, without a slot', async () => {
    api.listMachines.mockResolvedValue({ machines: [], sshConfigPath: '', configHosts: ['box'], remoteRepoPaths: {} })
    const store = openStore(5)
    await useMachinesStore().load()
    await autoRunHeadless(store, { machine: 'box', useWorktrees: false })
    expect(startedNumbers(store)).toEqual([1, 2, 3, 4])
    expect(store.notice).toBe('Auto Run is starting 4 of 5 headless runs on box. 1 is waiting to start.')
  })

  it('does not queue ▶ Run on one ticket', async () => {
    const store = openStore(1)
    await autoRunHeadless(store, { waitsForTurns: false, useWorktrees: false })
    expect(api.joinStartQueue).not.toHaveBeenCalled()
    expect(startedNumbers(store)).toEqual([1])
  })

  it('names the tickets another window already queued', async () => {
    api.joinStartQueue.mockResolvedValueOnce({ joined: [{ ticketId: 'ticket-1', laneId: 'dev' }], startingCount: 0 })
    const store = openStore(2)
    await autoRunHeadless(store, { useWorktrees: false })
    expect(store.notice).toBe(
      'Auto Run is starting 0 of 1 headless run. 1 is waiting to start. Skipped #2: already waiting to start in In Development'
    )
  })
})

describe('headless ticket scripts in the start queue (#436)', () => {
  beforeEach(() => {
    api.runLaneScript.mockImplementation(
      (_path: string, { runId }: { runId: string }) =>
        holdRun(runId).then(({ output, succeeded }) => ({ output, exitCode: succeeded ? 0 : 1, stopped: false }))
    )
  })
  const runIdOf = (store: Store, number: number) => ticketOf(store, number).agentRun!.runId!

  it('wait for a slot, freed when found by run id or finished', async () => {
    const store = openStore(5)
    await autoRunHeadless(store, { scripts: SCRIPTS })
    expect(store.notice).toBe('Auto Run is starting 3 of 5 headless scripts, one worktree each. 2 are waiting to start.')
    expect(api.runLaneScript.mock.calls[0][1]).toMatchObject({ runId: runIdOf(store, 1), cwd: `${PROJECT_PATH}/.worktrees/t1` })
    upIds.add(runIdOf(store, 1))
    await pass(2 * UP_CHECK_INTERVAL_MS)
    expect(startedNumbers(store)).toEqual([1, 2, 3, 4])
    sentRuns.get(runIdOf(store, 2))!.finish({ succeeded: true, output: 'ok' })
    await settle()
    expect(startedNumbers(store)).toEqual([1, 2, 3, 4, 5])
    expect(ticketOf(store, 2).agentRun).toMatchObject({ status: 'succeeded', cwd: `${PROJECT_PATH}/.worktrees/t2` })
  })

  it("save no start refusal when taken out with Don't start (#458)", async () => {
    const store = openStore(4)
    await autoRunHeadless(store, { scripts: SCRIPTS })
    await store.leaveStartQueue(ticketOf(store, 4))
    await settle()
    expect(waitingNumbers(store)).toEqual([])
    expect(api.saveStartRefusal).not.toHaveBeenCalled()
  })

  it('name a script that never started in the banner', async () => {
    const store = openStore(1)
    api.runLaneScript.mockRejectedValueOnce(new Error('script not found'))
    await autoRunHeadless(store, { scripts: SCRIPTS, useWorktrees: false })
    expect(failedStartsText(store.startFailures)).toBe("Couldn't start 1 script in In Development.\n#1: script not found")
    expect(store.error).toBeNull()
  })
})
