import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { launchKey } from '@/shared/launchProblem'
import type { Phase999State, SwimLane, Ticket, TicketAgentRun } from '@/shared/projectTypes'
import { useProjectsStore } from '@/stores/projects'
import { api } from '@/stores/projectsApiMock'
import {
  flushLaunches,
  hideLane,
  mockEntityWrites,
  mockStartQueueWithFreeSlots,
  openedInProject,
  orchestratorLaunches,
  PROJECT_PATH,
  stateWithTicketIn,
  ticketLaunches
} from '@/stores/projectsStoreHarness'

vi.mock('@/services/phase999Api', async () => ({ phase999Api: (await import('@/stores/projectsApiMock')).api }))

const DEV: SwimLane = { id: 'dev', name: 'In Development', agentPrompt: 'Build it.', agentFilePath: '', autoRunTerminalId: 'iterm2' }
const REQUEST = { id: 'request-1', laneId: 'dev' }

const ticket = (number: number, extra: Partial<Ticket> = {}): Ticket => ({
  id: `t${number}`,
  number,
  laneId: 'dev',
  title: `Ticket ${number}`,
  description: '',
  createdAt: '2026-01-01T00:00:00.000Z',
  ...extra
})
const requested = (number: number, extra: Partial<Ticket> = {}) => ticket(number, { startRequest: { id: `request-${number}`, laneId: 'dev' }, ...extra })

const runIn = (laneId: string, extra: Partial<TicketAgentRun> = {}): TicketAgentRun => ({
  at: '2026-01-02T11:00:00.000Z',
  startedAt: '2026-01-02T11:00:00.000Z',
  laneId,
  output: '',
  status: 'running',
  mode: 'terminal',
  terminalId: 'iterm2',
  tabTitle: 'old tab',
  ...extra
})

const stateWith = (tickets: Ticket[], lanePatch: Partial<SwimLane> = {}): Phase999State => {
  const state = stateWithTicketIn('prd')
  const [idea, prd] = state.boards![PROJECT_PATH].lanes
  const lanes = [idea, prd, { ...DEV, ...lanePatch }]
  return { ...state, boards: { [PROJECT_PATH]: { lanes, tickets: structuredClone(tickets) } } }
}

const settle = async () => {
  for (let round = 0; round < 10; round += 1) await flushLaunches()
}
const refreshTo = async (state: Phase999State) => {
  api.refreshProjectState.mockResolvedValueOnce(state)
  await useProjectsStore().refresh()
  await settle()
}
const request = async (tickets: Ticket[], lanePatch: Partial<SwimLane> = {}) => {
  const store = useProjectsStore()
  store.state = stateWith(tickets.map((entry) => ({ ...entry, startRequest: undefined })), lanePatch)
  await refreshTo(stateWith(tickets, lanePatch))
  return store
}
const stored = (number: number) => useProjectsStore().state.boards![PROJECT_PATH].tickets.find((entry) => entry.number === number)!
const launchedNumbers = () => ticketLaunches().flatMap(([, , launches]) => launches.map((launch: { number: number }) => launch.number))
const requestStateOf = (number: number) => [stored(number).startRequest, stored(number).startRefusal]
const reasonOf = (number: number) => stored(number).startRefusal?.reason
const tabsAlive = (...aliveTitles: string[]) =>
  api.terminalTabsAlive.mockImplementation(async (_terminal: string, titles: string[]) =>
    titles.map((title) => (aliveTitles.some((alive) => title.startsWith(alive)) ? 'alive' : 'gone'))
  )
const changeStored = (number: number, patch: Partial<Ticket>, lanePatch: Partial<SwimLane> = {}) => {
  const tickets = JSON.parse(JSON.stringify(useProjectsStore().state.boards![PROJECT_PATH].tickets)) as Ticket[]
  api.refreshProjectState.mockResolvedValueOnce(
    stateWith(tickets.map((entry) => (entry.number === number ? { ...entry, ...patch } : entry)), lanePatch)
  )
}
const giveTurn = async (number: number) => {
  useProjectsStore().handleStartQueueEvent({ kind: 'turn', ticketId: `t${number}`, laneId: 'dev' })
  await settle()
}

beforeEach(() => {
  vi.resetAllMocks()
  setActivePinia(createPinia())
  mockEntityWrites()
  api.activeSpaceId.mockResolvedValue(null)
  api.appStartedAt.mockResolvedValue('2026-01-02T12:00:00.000Z')
  api.agentSessionsAlive.mockImplementation(async (ids: string[]) => ids.map(() => 'unknown'))
  api.listMachines.mockResolvedValue({ machines: [], sshConfigPath: '', configHosts: [], remoteRepoPaths: {} })
  api.testMachine.mockResolvedValue({ ok: true, message: 'Connected.' })
  api.getTicketTracker.mockResolvedValue({ databasePath: '/tmp/phase999.sqlite' })
  api.autoRunLane.mockImplementation(openedInProject)
  tabsAlive('AUTORUN-ORCHESTRATOR')
})

describe('#418 a start request', () => {
  it('#482 starts nothing in No Workflow and says why', async () => {
    const inNoWorkflow = { laneId: 'no-workflow', startRequest: { id: 'request-1', laneId: 'no-workflow' } }
    await request([ticket(1, inNoWorkflow)])
    expect(launchedNumbers()).toEqual([])
    expect(orchestratorLaunches()).toEqual([])
    expect(requestStateOf(1)).toEqual([undefined, expect.objectContaining({ laneId: 'no-workflow', reason: 'No Workflow has no agent work.' })])
  })

  it.each([
    ['off on both', false, false],
    ['on for the ticket only', true, false],
    ['on for both', true, true]
  ])('starts the lane agent once, with Full auto %s', async (_name, ticketFullAuto, laneFullAuto) => {
    const store = await request([requested(1, { fullAuto: ticketFullAuto })], { fullAuto: laneFullAuto })
    await refreshTo(JSON.parse(JSON.stringify(store.state)))
    expect(launchedNumbers()).toEqual([1])
    expect(ticketLaunches()[0][1]).toBe('iterm2')
    expect(orchestratorLaunches()).toEqual([])
    expect(requestStateOf(1)).toEqual([undefined, undefined])
    expect(stored(1).agentRun?.status).toBe('running')
    expect(store.notice).toContain('Auto Run is starting 1 agent (handed to the lane orchestrator already open)')
    expect(store.launching).toEqual({})
  })

  it('reports to the open orchestrator from another machine', async () => {
    api.listMachines.mockResolvedValue({
      machines: [],
      sshConfigPath: '',
      configHosts: ['box'],
      remoteRepoPaths: { [PROJECT_PATH]: { box: '~/repo' } }
    })
    const store = await request([requested(1)], { autoRunHost: 'box' })
    expect(launchedNumbers()).toEqual([1])
    expect(ticketLaunches()[0][2][0].machine).toBe('box')
    expect(orchestratorLaunches()).toEqual([])
    expect(store.notice).toContain('Auto Run opened 1 tab (handed to the lane orchestrator already open)')
  })

  it('is handled when the app opens', async () => {
    api.getProjectState.mockResolvedValue(stateWith([requested(1)]))
    await useProjectsStore().load()
    await settle()
    expect(launchedNumbers()).toEqual([1])
  })

  it('starts nothing and saves nothing in a window that lost the claim', async () => {
    api.claimStartRequest.mockResolvedValue(null)
    await request([requested(1)])
    expect(launchedNumbers()).toEqual([])
    expect(api.saveStartRefusal).not.toHaveBeenCalled()
  })

  it('is tried again when the claim fails', async () => {
    api.claimStartRequest.mockRejectedValueOnce(new Error('database is locked'))
    const store = await request([requested(1)])
    expect(store.error).toBe("Couldn't pick up the start request of #1: database is locked")
    expect(launchedNumbers()).toEqual([])
    await store.refresh()
    await settle()
    expect(launchedNumbers()).toEqual([1])
  })

  it('is dropped without a refusal when it names another lane', async () => {
    await request([requested(1, { laneId: 'prd' })])
    expect(launchedNumbers()).toEqual([])
    expect(requestStateOf(1)).toEqual([undefined, undefined])
    expect(api.saveStartRefusal).not.toHaveBeenCalled()
  })

  it('checks the lane of the ticket the claim returned', async () => {
    api.claimStartRequest.mockResolvedValueOnce({ ...ticket(1), laneId: 'idea' })
    await request([requested(1)])
    expect(launchedNumbers()).toEqual([])
    expect(api.saveStartRefusal).not.toHaveBeenCalled()
  })

  it('cancels the pending automatic retry', async () => {
    const store = useProjectsStore()
    store.launchRetries.t1 = { retryNumber: 1, retryAt: 0, failedRunStartedAt: 'x' }
    await request([requested(1)])
    expect(store.launchRetries).toEqual({})
  })

  it('launches apart from a Full auto handoff into the same lane', async () => {
    const store = useProjectsStore()
    store.state = stateWith([ticket(1, { laneId: 'prd', fullAuto: true }), ticket(2)], { fullAuto: true })
    await refreshTo(stateWith([ticket(1, { fullAuto: true }), requested(2)], { fullAuto: true }))
    expect(launchedNumbers().sort()).toEqual([1, 2])
    expect(reasonOf(1) ?? reasonOf(2)).toBeUndefined()
  })
})

describe('#418 a refused request', () => {
  it.each<[string, string, Partial<Ticket>, Partial<SwimLane>]>([
    ['the lane closes tickets', 'In Development closes tickets, so no agent runs there.', {}, { closesTicket: true }],
    ['the lane runs a script', 'In Development runs a script for its tickets, not an agent.', {}, { agentRunner: 'script', agentScriptPath: '/x.sh' }],
    ['the lane runs nothing', 'In Development has no agent work.', {}, { agentRunner: 'none' }],
    ['the lane has no prompt', 'In Development has no agent work.', {}, { agentPrompt: '' }],
    ['the ticket is held', '#1 (waits for #2)', { waitsFor: [2], holdLaneId: 'dev' }, {}],
    ['an agent runs', 'An agent is already running for #1 in In Development.', { agentRun: runIn('dev') }, {}],
    ['the last tab is open', "The last agent's tab for #1 is still open in iTerm2.", { agentRun: runIn('dev', { status: 'succeeded' }) }, {}]
  ])('says why when %s', async (_name, reason, ticketPatch, lanePatch) => {
    tabsAlive('old tab')
    const store = await request([requested(1, ticketPatch), ticket(2, { laneId: 'idea' })], lanePatch)
    expect(launchedNumbers()).toEqual([])
    expect(stored(1).startRequest).toBeUndefined()
    expect(stored(1).startRefusal).toEqual({ ...REQUEST, reason })
    expect(store.launching).toEqual({})
  })

  it('says the lane is not in the open workflow', async () => {
    const store = useProjectsStore()
    store.state = hideLane(stateWith([ticket(1)]), 'dev')
    await refreshTo(hideLane(stateWith([requested(1)]), 'dev'))
    expect(reasonOf(1)).toBe("The ticket's lane isn't in the board's open workflow.")
  })

  it.each(['launching', 'waitingToStart'] as const)('says an agent is already starting (%s)', async (map) => {
    const store = useProjectsStore()
    const waiting = { projectPath: PROJECT_PATH, ticketId: 't1', laneId: 'dev' }
    Object.assign(store[map], { [launchKey('t1', 'dev')]: map === 'launching' ? true : waiting })
    await request([requested(1)])
    expect(reasonOf(1)).toBe('An agent for #1 is already starting or waiting to start in In Development.')
    expect(Object.keys(store[map])).toHaveLength(1)
  })

  it('says a headless agent is running', async () => {
    useProjectsStore().agentRunning.t1 = true
    await request([requested(1)])
    expect(reasonOf(1)).toBe('An agent is already running for #1 in In Development.')
  })

  it.each(['gone', 'unknown'])('does not count a run from before the app started whose tab is %s', async (liveness) => {
    api.terminalTabsAlive.mockImplementation(async (_terminal: string, titles: string[]) => titles.map(() => liveness))
    await request([requested(1, { agentRun: runIn('dev') })])
    expect(launchedNumbers()).toEqual([1])
  })

  it('starts when the terminal cannot list its tabs', async () => {
    api.terminalTabsAlive.mockRejectedValue(new Error('no answer'))
    await request([requested(1, { agentRun: runIn('dev', { status: 'succeeded' }) })])
    expect(launchedNumbers()).toEqual([1])
    expect(orchestratorLaunches()).toEqual([])
  })

  it.each([
    ['cannot say whether its orchestrator is open', 'unknown', 0],
    ['says its orchestrator is gone', 'gone', 1]
  ] as const)('opens an orchestrator only when needed: the terminal %s', async (_name, liveness, openedOrchestrators) => {
    api.terminalTabsAlive.mockImplementation(async (_terminal: string, titles: string[]) => titles.map(() => liveness))
    await request([requested(1)])
    expect(launchedNumbers()).toEqual([1])
    expect(orchestratorLaunches()).toHaveLength(openedOrchestrators)
  })

  it('is cleared when any agent run starts, and not by other edits', async () => {
    const store = useProjectsStore()
    store.state = stateWith([ticket(1, { startRefusal: { ...REQUEST, reason: 'x' } })])
    await store.updateTicket(PROJECT_PATH, 't1', { description: 'Edited' })
    expect(reasonOf(1)).toBe('x')
    await store.updateTicket(PROJECT_PATH, 't1', { agentRun: runIn('dev') })
    expect(reasonOf(1)).toBeUndefined()
    expect(api.updateTicket.mock.calls.at(-1)![1]).toHaveProperty('startRefusal', undefined)
  })
})

describe('#418 a request whose launch goes wrong', () => {
  it('saves why the ticket tracker stops it', async () => {
    api.getTicketTracker.mockRejectedValue(new Error('no handler'))
    const store = await request([requested(1, { agentRun: runIn('prd') })])
    expect(reasonOf(1)).toContain('could not check where this app stores its tickets: no handler')
    expect(store.startFailures[0].starts).toMatchObject([{ number: 1, hasRetryButton: false }])
    expect(store.launchRetries).toEqual({})
  })

  it('saves why the machine cannot be used', async () => {
    await request([requested(1, { machine: 'pc' } as Partial<Ticket>)], { autoRunHost: 'pc' })
    expect(launchedNumbers()).toEqual([])
    expect(reasonOf(1)).toBe('Unknown machine: pc')
    expect(stored(1).agentRun).toMatchObject({ status: 'failed', output: 'Unknown machine: pc' })
  })

  it('saves why the whole launch failed, and does not retry', async () => {
    api.fetchOrigin.mockResolvedValue({ passingFailure: 'Could not fetch origin' })
    const store = await request([requested(1)], { autoRunWorktrees: true } as Partial<SwimLane>)
    expect([reasonOf(1), store.launchRetries]).toEqual(['Could not fetch origin', {}])
  })

  it('saves why its own tab failed', async () => {
    api.autoRunLane.mockRejectedValue(new Error('No such terminal'))
    await request([requested(1)])
    expect(reasonOf(1)).toBe('No such terminal')
    expect(stored(1).agentRun?.status).toBe('failed')
  })

  it('is refused when another window has the ticket waiting', async () => {
    api.joinStartQueue.mockResolvedValue({ joined: [], startingCount: 0 })
    await request([requested(1)])
    expect(reasonOf(1)).toBe('An agent for #1 is already starting or waiting to start in In Development.')
  })
})

describe('#418 a request that has to wait', () => {
  it('starts after the lane is done launching, with Full auto off', async () => {
    const store = useProjectsStore()
    const runKey = `${PROJECT_PATH}\ndev`
    store.autoRunning[runKey] = true
    await request([requested(1)])
    expect(store.notice).toBe('Auto Run queued #1: In Development Auto Run already running')
    store.autoRunning[runKey] = false
    store.startDeferredHandoffs(runKey)
    await settle()
    expect(launchedNumbers()).toEqual([1])
  })

  it('is refused when the open workflow changes before the lane is free', async () => {
    const store = useProjectsStore()
    const runKey = `${PROJECT_PATH}\ndev`
    store.autoRunning[runKey] = true
    await request([requested(1)])
    store.state = hideLane(store.state, 'dev')
    store.startDeferredHandoffs(runKey)
    await settle()
    expect(reasonOf(1)).toBe("The ticket's lane isn't in the board's open workflow.")
    expect(store.launching).toEqual({})
  })

  it('starts at its turn with Full auto off', async () => {
    mockStartQueueWithFreeSlots(0)
    await request([requested(1)])
    expect(launchedNumbers()).toEqual([])
    expect(requestStateOf(1)).toEqual([undefined, undefined])
    await giveTurn(1)
    expect(launchedNumbers()).toEqual([1])
  })

  it.each<[string, string, Partial<Ticket>, Partial<SwimLane>]>([
    ['runs', 'An agent is already running for #1 in In Development.', { agentRun: runIn('dev') }, {}],
    ['had another run', '#1 got another run while it waited to start in In Development.', { agentRun: runIn('dev', { status: 'succeeded' }) }, {}],
    ['is held', '#1 (waits for #2)', { waitsFor: [2], holdLaneId: 'dev' }, {}],
    ['is in a lane that now runs nothing', 'In Development has no agent work.', {}, { agentRunner: 'none' }]
  ])('is refused at its turn when it %s', async (_name, reason, patch, lanePatch) => {
    mockStartQueueWithFreeSlots(0)
    await request([requested(1), ticket(2, { laneId: 'idea' })])
    changeStored(1, patch, lanePatch)
    await giveTurn(1)
    expect(launchedNumbers()).toEqual([])
    expect(reasonOf(1)).toBe(reason)
  })

  it('is refused when the user takes it out, here or in another window', async () => {
    mockStartQueueWithFreeSlots(0)
    const store = await request([requested(1), requested(2)])
    api.leaveStartQueue.mockResolvedValue('left')
    await store.leaveStartQueue(stored(1))
    store.handleStartQueueEvent({ kind: 'removed', ticketId: 't2', laneId: 'dev' })
    await settle()
    expect([reasonOf(1), reasonOf(2)]).toEqual(['The user took #1 out of the start queue.', 'The user took #2 out of the start queue.'])
    expect([stored(1).startRefusal?.id, stored(2).startRefusal?.id]).toEqual(['request-1', 'request-2'])
    expect(api.saveStartRefusal).toHaveBeenCalledTimes(2)
  })

  it('is not refused when another window runs the ticket by hand', async () => {
    mockStartQueueWithFreeSlots(0)
    const store = await request([requested(1)])
    store.handleStartQueueEvent({ kind: 'run-by-hand', ticketId: 't1', laneId: 'dev' })
    await settle()
    expect(store.waitingToStart).toEqual({})
    expect(api.saveStartRefusal).not.toHaveBeenCalled()
  })

  it('waits for the startup checks before it is picked up', async () => {
    const store = useProjectsStore()
    let finishChecks = () => {}
    vi.spyOn(store, 'reconcileAgentRuns').mockImplementationOnce(() => new Promise((resolve) => { finishChecks = resolve }))
    api.getProjectState.mockResolvedValue(stateWith([requested(1)]))
    await store.load()
    await refreshTo(stateWith([requested(1)]))
    expect(api.claimStartRequest).not.toHaveBeenCalled()
    finishChecks()
    await settle()
    expect(launchedNumbers()).toEqual([1])
  })

  it('starts nothing for a ticket that moved while another request was checked', async () => {
    const store = useProjectsStore()
    api.terminalTabsAlive.mockImplementation(async (_terminal: string, titles: string[]) => {
      const isCheckingSecond = titles.some((title) => title.startsWith('2-'))
      if (isCheckingSecond) stored(1).laneId = 'idea'
      return titles.map(() => 'unknown')
    })
    api.listMachines.mockResolvedValue({ machines: [], sshConfigPath: '', configHosts: ['box'], remoteRepoPaths: { [PROJECT_PATH]: { box: '~/repo' } } })
    const succeededRun = runIn('dev', { status: 'succeeded', tabTitle: '2-Dev' })
    await request([requested(1), requested(2, { agentRun: succeededRun })], { autoRunHost: 'box' })
    expect(launchedNumbers()).toEqual([2])
    expect(store.launching).toEqual({})
  })

  it('is forgotten when the ticket leaves the lane', async () => {
    mockStartQueueWithFreeSlots(0)
    await request([requested(1)])
    changeStored(1, { laneId: 'idea' })
    await giveTurn(1)
    expect(launchedNumbers()).toEqual([])
    expect(api.saveStartRefusal).not.toHaveBeenCalled()
  })
})

describe('#457 the orchestrator of a requested start', () => {
  const ORCHESTRATOR_TITLE = 'AUTORUN-ORCHESTRATOR-IN-DEVELOPMENT · app#1a5e94'
  const OPENED = 'plus an orchestrator tab in'
  const HANDED_OVER = '(handed to the lane orchestrator already open)'
  const UNCHECKED = "(no orchestrator tab opened: couldn't check for an open one)"

  it.each([
    ['unknown', 'gone', 1, OPENED],
    ['unknown', 'alive', 0, HANDED_OVER],
    ['unknown', 'unknown', 0, UNCHECKED],
    ['gone', 'gone', 1, OPENED],
    ['gone', 'alive', 0, HANDED_OVER],
    ['gone', 'unknown', 1, OPENED]
  ] as const)('with its title %s and its process %s opens %i', async (titleLiveness, processLiveness, openedCount, note) => {
    api.terminalTabsAlive.mockResolvedValue([titleLiveness])
    api.orchestratorAlive.mockResolvedValue(processLiveness)
    const store = await request([requested(1)])
    expect(orchestratorLaunches()).toHaveLength(openedCount)
    expect(launchedNumbers()).toEqual([1])
    expect(store.notice).toContain(note)
    expect(api.orchestratorAlive).toHaveBeenCalledWith(ORCHESTRATOR_TITLE, 'claude-code', false)
  })

  it('keeps the answer of the titles when the process check fails', async () => {
    api.terminalTabsAlive.mockResolvedValue(['unknown'])
    api.orchestratorAlive.mockRejectedValue(new Error('bridge closed'))
    const store = await request([requested(1)])
    expect(orchestratorLaunches()).toEqual([])
    expect(store.notice).toContain(UNCHECKED)
  })

  it('skips the process check when the title is open', async () => {
    await request([requested(1)])
    expect(api.orchestratorAlive).not.toHaveBeenCalled()
  })

  it('says when the lane orchestrator belongs on another machine', async () => {
    api.terminalTabsAlive.mockResolvedValue(['unknown'])
    await request([requested(1)], { orchestratorHost: 'box', orchestratorAgentId: 'codex' })
    expect(api.orchestratorAlive).toHaveBeenCalledWith(ORCHESTRATOR_TITLE, 'codex', true)
  })

  it.each([
    ['runs', async () => ['8ac806af'], 0, HANDED_OVER],
    ['cannot be checked', async () => Promise.reject(new Error('claude missing')), 0, UNCHECKED],
    ['has ended', async () => [], 1, OPENED]
  ] as const)('with a headless orchestrator that %s', async (_name, runningBackgroundAgents, openedCount, note) => {
    api.terminalTabsAlive.mockResolvedValue(['unknown'])
    api.orchestratorAlive.mockResolvedValue('gone')
    api.runningBackgroundAgents.mockImplementation(runningBackgroundAgents as () => Promise<string[]>)
    const store = useProjectsStore()
    const headlessRun = { agentId: 'claude-code', sessionName: ORCHESTRATOR_TITLE, backgroundId: '8ac806af', startedAt: 'then', at: 'then', status: 'running' as const, output: '' }
    const boardPreferences = { [PROJECT_PATH]: { ...store.boardPreferences(PROJECT_PATH), headlessOrchestrators: { dev: headlessRun } } }
    store.state = { ...stateWith([ticket(1)]), boardPreferences }
    await refreshTo({ ...stateWith([requested(1)]), boardPreferences })
    expect(orchestratorLaunches()).toHaveLength(openedCount)
    expect(store.notice).toContain(note)
  })

  it('does not take a headless script for the orchestrator', async () => {
    api.terminalTabsAlive.mockResolvedValue(['unknown'])
    api.orchestratorAlive.mockResolvedValue('gone')
    api.scriptOutcomes.mockResolvedValue(['running'])
    const startedAt = new Date().toISOString()
    const scriptRun = { agentId: '', sessionName: 'script', startedAt, at: startedAt, status: 'running' as const, output: '', runner: 'script' as const, runId: '9f1c2d3e-4b5a-4c6d-8e7f-0a1b2c3d4e5f' }
    const store = useProjectsStore()
    const boardPreferences = { [PROJECT_PATH]: { ...store.boardPreferences(PROJECT_PATH), headlessOrchestrators: { dev: scriptRun } } }
    store.state = { ...stateWith([ticket(1)]), boardPreferences }
    await refreshTo({ ...stateWith([requested(1)]), boardPreferences })
    expect(orchestratorLaunches()).toHaveLength(1)
  })

  it('leaves a Full auto move to the title check', async () => {
    api.terminalTabsAlive.mockResolvedValue(['unknown'])
    const store = useProjectsStore()
    store.state = stateWith([ticket(1, { laneId: 'prd', fullAuto: true })], { fullAuto: true })
    await refreshTo(stateWith([ticket(1, { fullAuto: true })], { fullAuto: true }))
    expect(orchestratorLaunches()).toHaveLength(1)
    expect(api.orchestratorAlive).not.toHaveBeenCalled()
  })
})
