import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import {
  NOTHING_RUNS_REASON,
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
  vi.clearAllMocks()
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
    expect(orchestratorLaunches()[0][4].command).toContain('script')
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
  })

  it('does not start a second orchestrator script while one runs', async () => {
    api.scriptOutcomes.mockResolvedValue(['running'])
    await handOff({ orchestratorRunner: 'script', orchestratorScriptPath: '~/o.sh' })
    expect(api.autoRunLane.mock.calls[0][10]).toBeUndefined()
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
  const lane = (fields: Partial<SwimLane>): SwimLane => ({ id: 'dev', name: 'Dev', agentPrompt: '', agentFilePath: '', ...fields })

  it('sends nothing for a lane without scripts', () => {
    expect(scriptLaunchOf('dev', laneLaunchPlan(lane({}), 1), [])).toBeUndefined()
  })

  it('blocks a lane where nothing runs', () => {
    expect(laneLaunchPlan(lane({ agentRunner: 'none', orchestratorRunner: 'none' }), 1).blockedReason).toBe(NOTHING_RUNS_REASON)
  })
})
