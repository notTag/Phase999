import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import {
  laneLaunchPlan,
  type HeadlessOrchestratorRun,
  type Phase999State,
  type ScriptOutcome,
  type ScriptRunRef,
  type SwimLane,
  type TicketAgentRun
} from '@/shared/projectTypes'
import { scriptLaunchOf } from '@/stores/agentRuns'
import { useProjectsStore } from '@/stores/projects'
import { api } from '@/stores/projectsApiMock'
import { flushLaunches, mockEntityWrites, openedInProject, PROJECT_PATH, stateWithTicketIn, orchestratorLaunches, ticketLaunches } from '@/stores/projectsStoreHarness'

vi.mock('@/services/phase999Api', async () => ({
  phase999Api: (await import('@/stores/projectsApiMock')).api
}))

const RUN_ID = '3b241101-e2bb-4255-8caf-4136c566a962'

const stateWithDevLane = (ticketLaneId: string, devFields: Partial<SwimLane>, agentRun?: TicketAgentRun): Phase999State => {
  const state = stateWithTicketIn(ticketLaneId)
  const board = state.boards![PROJECT_PATH]
  board.lanes = board.lanes.map((lane) => (lane.id === 'dev' ? { ...lane, ...devFields } : lane))
  board.tickets = board.tickets.map((ticket) => ({ ...ticket, agentRun }))
  return state
}

const handOff = async (devFields: Partial<SwimLane>) => {
  const store = useProjectsStore()
  store.state = stateWithDevLane('prd', devFields)
  api.refreshProjectState.mockResolvedValue(stateWithDevLane('dev', devFields))
  await store.refresh()
  await flushLaunches()
  await flushLaunches()
  return store
}

const storedTicket = (store: ReturnType<typeof useProjectsStore>) => store.board(PROJECT_PATH).tickets[0]

beforeEach(() => {
  setActivePinia(createPinia())
  vi.resetAllMocks()
  api.autoRunLane.mockImplementation(openedInProject)
  api.saveProjectState.mockImplementation(async (state: Phase999State) => state)
  api.laneScriptRefusal.mockResolvedValue(null)
  api.scriptOutcomes.mockResolvedValue([])
  mockEntityWrites()
})

describe('#380 Full auto handoffs', () => {
  it('starts the ticket script with an orchestrator agent that polls', async () => {
    const store = await handOff({ agentRunner: 'script', agentScriptPath: '~/t.sh', orchestratorPollActive: false })

    expect(ticketLaunches()).toHaveLength(1)
    expect(ticketLaunches()[0][10]).toEqual({ laneId: 'dev', runsTickets: true, runsOrchestrator: false, ticketIds: ['ticket-1'] })
    expect(orchestratorLaunches()).toHaveLength(1)
    expect(orchestratorLaunches()[0][4].command).toContain('tickets are run by scripts, not agents.')
    expect(orchestratorLaunches()[0][4].command).toContain('sleep 120')
    expect(storedTicket(store).agentRun).toMatchObject({ runner: 'script', status: 'running', mode: 'terminal' })
    expect(storedTicket(store).agentRun?.sessionId).toBeUndefined()
  })

  it('starts nothing for tickets in a lane set to None', async () => {
    await handOff({ agentRunner: 'none' })
    expect(api.autoRunLane).not.toHaveBeenCalled()
  })

  it('starts no orchestrator when that section is None', async () => {
    await handOff({ orchestratorRunner: 'none' })
    const callArguments = api.autoRunLane.mock.calls[0]
    expect(callArguments[4]).toBeUndefined()
    expect(callArguments[2][0].command).not.toContain('AUTORUN-ORCHESTRATOR')
  })

  it('launches nothing at all when a script is refused', async () => {
    api.laneScriptRefusal.mockResolvedValue('In Development: script not found: ~/t.sh')
    const store = await handOff({ orchestratorRunner: 'script', orchestratorScriptPath: '~/t.sh' })
    expect(api.autoRunLane).not.toHaveBeenCalled()
    expect(storedTicket(store).agentRun).toBeUndefined()
    expect(store.error).toBe("Full auto couldn't start #7 in In Development.\nIn Development: script not found: ~/t.sh")
  })

  it.each<[ScriptOutcome, object | undefined]>([
    ['gone', { laneId: 'dev', runsTickets: false, runsOrchestrator: true, ticketIds: ['ticket-1'] }],
    ['running', undefined]
  ])('starts the orchestrator script only when none runs: the last one is %s', async (outcome, scripts) => {
    api.scriptOutcomes.mockResolvedValue([outcome])
    await handOff({ orchestratorRunner: 'script', orchestratorScriptPath: '~/o.sh' })
    expect(api.autoRunLane.mock.calls[0][10]).toEqual(scripts)
  })
})

describe('#380 headless orchestrator scripts', () => {
  const orchestratorFields: Partial<SwimLane> = { orchestratorRunner: 'script', orchestratorScriptPath: '~/o.sh' }
  const runStartedAt = (startedAt: string): HeadlessOrchestratorRun => ({
    agentId: '', sessionName: 'orchestrator', startedAt, at: startedAt, status: 'running', output: '', runner: 'script', runId: RUN_ID
  })
  const withRun = (state: Phase999State, run: HeadlessOrchestratorRun): Phase999State => {
    const preferences = { ...useProjectsStore().boardPreferences(PROJECT_PATH), headlessOrchestrators: { dev: run } }
    return { ...state, boardPreferences: { [PROJECT_PATH]: preferences } }
  }
  const headlessOutcome = (outcome: ScriptOutcome) =>
    api.scriptOutcomes.mockImplementation(async (runs: ScriptRunRef[]) => runs.map(({ runId }) => (runId ? outcome : 'gone')))

  it('keeps a Full auto launch from opening a second copy in a tab', async () => {
    const run = runStartedAt(new Date().toISOString())
    headlessOutcome('running')
    const store = useProjectsStore()
    store.state = withRun(stateWithDevLane('prd', orchestratorFields), run)
    api.refreshProjectState.mockResolvedValue(withRun(stateWithDevLane('dev', orchestratorFields), run))
    await store.refresh()
    await flushLaunches()
    await flushLaunches()
    expect(api.autoRunLane).toHaveBeenCalledTimes(1)
    expect(api.autoRunLane.mock.calls[0][10]).toBeUndefined()
  })

  it.each([
    ['a script the main process has not registered yet', new Date().toISOString(), 'running'],
    ['a script from before the app started', '2020-01-01T00:00:00.000Z', 'ended']
  ])('reconciles %s', async (_case, startedAt, status) => {
    headlessOutcome('gone')
    const store = useProjectsStore()
    store.state = withRun(stateWithDevLane('prd', orchestratorFields), runStartedAt(startedAt))
    await store.reconcileAgentRuns()
    expect(store.headlessOrchestratorRun(PROJECT_PATH, 'dev')?.status).toBe(status)
  })

  const startWithoutTickets = async () => {
    const store = useProjectsStore()
    store.state = stateWithDevLane('prd', orchestratorFields)
    const scripts = { laneId: 'dev', runsTickets: false, runsOrchestrator: true, ticketIds: [] }
    await store.autoRunLaneHeadless(PROJECT_PATH, 'dev', 'claude-code', '', [], false, undefined, undefined, scripts)
    await flushLaunches()
    return store
  }

  it.each([
    ['ends well', async () => ({ exitCode: 0, output: 'ok', stopped: false }), { status: 'ended', output: 'ok' }, null],
    ['fails', async () => ({ exitCode: 3, output: 'bad', stopped: false }), { status: 'failed', output: 'bad' }, 'In Development orchestrator script failed.\nbad'],
    ['is stopped', async () => ({ exitCode: 143, output: '', stopped: true }), { status: 'stopped' }, null],
    ['cannot start', async () => Promise.reject(new Error('script not found')), { status: 'failed', output: 'script not found' }, 'In Development orchestrator script failed.\nscript not found']
  ])('records a script that %s', async (_case, runScript, run, error) => {
    api.runLaneScript.mockImplementation(runScript)
    const store = await startWithoutTickets()
    expect(store.headlessOrchestratorRun(PROJECT_PATH, 'dev')).toMatchObject(run)
    expect(store.error).toBe(error)
    expect(store.notice).toBe('Auto Run started the headless orchestrator script.')
  })

  it.each([
    [{ outcome: 'killed' }, 'stopped', null],
    [{ outcome: 'failed', error: 'process 1 still running' }, 'running', 'Headless orchestrator did not stop: process 1 still running']
  ])('stops a running script by its run id: %j', async (stop, status, error) => {
    api.runLaneScript.mockReturnValue(new Promise(() => undefined))
    api.stopLaneScript.mockResolvedValue(stop)
    const store = await startWithoutTickets()
    await store.stopHeadlessOrchestrator(PROJECT_PATH, 'dev')
    expect(api.stopLaneScript).toHaveBeenCalledWith(store.headlessOrchestratorRun(PROJECT_PATH, 'dev')?.runId)
    expect(store.headlessOrchestratorRun(PROJECT_PATH, 'dev')?.status).toBe(status)
    expect(store.error).toBe(error)
  })
})

describe('#380 ticket scripts in terminal tabs', () => {
  it.each<[string, ScriptOutcome, Partial<TicketAgentRun>, string | null]>([
    ['still runs', 'running', { status: 'running' }, null],
    ['finished', { exitCode: 0, output: 'ok', stopped: false }, { status: 'succeeded', exitCode: 0, output: 'ok' }, null],
    ['failed', { exitCode: 3, output: 'bad', stopped: false }, { status: 'failed', exitCode: 3, output: 'bad' }, null],
    [
      'lost its tab',
      'gone',
      { status: 'interrupted', output: 'The script ended before it finished. Run starts it again.' },
      'Full auto paused on #7: script interrupted'
    ]
  ])('reconciles a script that %s', async (_case, outcome, run, notice) => {
    const startedAt = new Date().toISOString()
    const store = useProjectsStore()
    store.state = stateWithDevLane('dev', { agentRunner: 'script' }, {
      at: startedAt, startedAt, launchedAt: startedAt, laneId: 'dev', output: '', status: 'running',
      mode: 'terminal', runner: 'script', runId: RUN_ID, terminalId: 'iterm2', tabTitle: '7-Dev'
    })
    api.terminalTabsAlive.mockResolvedValue(['unknown'])
    api.scriptOutcomes.mockResolvedValue([outcome])
    await store.reconcileAgentRuns()
    expect(api.scriptOutcomes).toHaveBeenCalledWith([{ tabTitle: '7-Dev' }])
    expect(storedTicket(store).agentRun).toMatchObject(run)
    expect(store.notice).toBe(notice)
  })
})

describe('#380 headless ticket scripts', () => {
  const runHeadless = async (finish: { exitCode: number; output: string; stopped: boolean }) => {
    const store = useProjectsStore()
    store.state = stateWithDevLane('dev', { agentRunner: 'script', agentScriptPath: '~/t.sh', nextLaneId: 'prd' })
    api.runLaneScript.mockResolvedValue(finish)
    await store.runTicketScript(PROJECT_PATH, storedTicket(store), 'dev')
    return store
  }

  it.each([
    [{ exitCode: 0, output: 'ok', stopped: false }, 'succeeded'],
    [{ exitCode: 3, output: 'bad', stopped: false }, 'failed'],
    [{ exitCode: 143, output: '', stopped: true }, 'interrupted']
  ])('records %j as %s and never moves the ticket', async (finish, status) => {
    const store = await runHeadless(finish)
    expect(storedTicket(store).agentRun).toMatchObject({ status, exitCode: finish.exitCode, output: finish.output })
    expect(storedTicket(store).laneId).toBe('dev')
  })

  it('records why a script could not start', async () => {
    const store = useProjectsStore()
    store.state = stateWithDevLane('dev', { agentRunner: 'script' })
    api.runLaneScript.mockRejectedValue(new Error('script not found'))
    await store.runTicketScript(PROJECT_PATH, storedTicket(store), 'dev')
    expect(storedTicket(store).agentRun).toMatchObject({ status: 'failed', output: 'script not found' })
    expect(store.error).toBe('script not found')
    expect(store.agentRunning['ticket-1']).toBe(false)
  })

  it('stops a running script by its run id', async () => {
    const store = useProjectsStore()
    const run: TicketAgentRun = { at: '2026-01-01T00:00:00.000Z', laneId: 'dev', output: '', status: 'running', mode: 'headless', runner: 'script', runId: RUN_ID }
    store.state = stateWithDevLane('dev', { agentRunner: 'script' }, run)
    api.stopLaneScript.mockResolvedValue({ outcome: 'killed' })
    await store.killTicketAgentRun(PROJECT_PATH, storedTicket(store))
    expect(api.stopLaneScript).toHaveBeenCalledWith(RUN_ID)
    expect(api.killTicketAgentRun).not.toHaveBeenCalled()
    expect(storedTicket(store).agentRun?.status).toBe('interrupted')
  })
})

describe('#380 what a launch hands to the main process', () => {
  const lane: SwimLane = { id: 'dev', name: 'Dev', agentPrompt: '', agentFilePath: '' }

  it('sends nothing for a lane without scripts', () => {
    expect(scriptLaunchOf('dev', laneLaunchPlan(lane, 1), [])).toBeUndefined()
  })
})
