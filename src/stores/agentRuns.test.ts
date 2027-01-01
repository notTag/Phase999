import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { toPlainJson } from '@/shared/plainJson'
import {
  getBoard,
  type Phase999State,
  type TicketAgentRun
} from '@/shared/projectTypes'
import { endHeadlessOrchestrator, originSpaceId } from '@/stores/agentRuns'
import { failEverySave } from '@/stores/failingSaves'
import { useMachinesStore } from '@/stores/machines'
import { useProjectsStore } from '@/stores/projects'
import { api } from '@/stores/projectsApiMock'
import {
  flushLaunches,
  hideLane,
  mockEntityWrites,
  openedInProject,
  PROJECT_PATH,
  stateWithTicketIn, ticketLaunches } from '@/stores/projectsStoreHarness'

vi.mock('@/services/phase999Api', async () => ({
  phase999Api: (await import('@/stores/projectsApiMock')).api
}))

const autoRunClaimed = (store: ReturnType<typeof useProjectsStore>) =>
  store.withClaimedLane(PROJECT_PATH, 'dev', () => store.autoRunLane(PROJECT_PATH, 'dev', 'iterm2', 'iTerm2', [], false))

describe('full auto handoff', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.resetAllMocks()
    api.autoRunLane.mockImplementation(openedInProject)
    api.saveProjectState.mockImplementation(async (state: Phase999State) => state)
    mockEntityWrites()
  })

  it("launches the destination lane's agent when a refresh shows an outside move", async () => {
    const store = useProjectsStore()
    store.state = stateWithTicketIn('prd')
    api.refreshProjectState.mockResolvedValue(stateWithTicketIn('dev'))

    await store.refresh()
    await flushLaunches()

    expect(ticketLaunches()).toHaveLength(1)
    const [projectPath, terminalId, launches, useWorktrees] = ticketLaunches()[0]
    expect(projectPath).toBe(PROJECT_PATH)
    expect(terminalId).toBe('iterm2')
    expect(useWorktrees).toBe(true)
    expect(launches[0].command).toContain('Build it.')
    expect(store.notice).toBe('Full auto: #7 → In Development')
  })

  it('follows the saved window choice and says it is a handoff', async () => {
    const store = useProjectsStore()
    store.state = stateWithTicketIn('prd')
    const sessionWindows = { ticketsSeparate: false }
    const boardPreferences = { [PROJECT_PATH]: { ...store.boardPreferences(PROJECT_PATH), sessionWindows } }
    store.state = { ...store.state, boardPreferences }
    api.refreshProjectState.mockResolvedValue({ ...stateWithTicketIn('dev'), boardPreferences })

    await store.refresh()
    await flushLaunches()

    const [, , , , , , , , launchedWindows, isHandoff] = api.autoRunLane.mock.calls[0]
    expect(launchedWindows).toEqual(sessionWindows)
    expect(isHandoff).toBe(true)
  })

  it('holds a hidden ticket handoff until its workflow is active again, then launches it', async () => {
    const onWorkflow = (activeWorkflowId: string, ticketLaneId: string): Phase999State => {
      const state = stateWithTicketIn(ticketLaneId)
      const developmentBoard = getBoard(state, PROJECT_PATH)
      const developmentLanes = developmentBoard.lanes.map(({ id, name }) => ({ id, name }))
      const hotfixLane = { id: 'hotfix', name: 'Hotfix', agentPrompt: '', agentFilePath: '' }
      const workflows = [
        { id: 'default', name: 'Development', lanes: developmentLanes },
        { id: 'hotfix', name: 'Hotfix', lanes: [{ id: hotfixLane.id, name: hotfixLane.name }] }
      ]
      const lanes = activeWorkflowId === 'default' ? developmentBoard.lanes : [hotfixLane]
      const board = { ...developmentBoard, lanes, workflows, activeWorkflowId }
      return { ...state, boards: { [PROJECT_PATH]: board } }
    }
    const store = useProjectsStore()
    store.state = onWorkflow('hotfix', 'prd')
    api.refreshProjectState.mockResolvedValue(onWorkflow('hotfix', 'dev'))

    await store.refresh()
    await flushLaunches()
    expect(api.autoRunLane).not.toHaveBeenCalled()
    expect(getBoard(store.state, PROJECT_PATH).tickets[0].laneId).toBe('dev')

    const switchedBack = onWorkflow('default', 'dev')
    api.workflowSummaries.mockResolvedValue(getBoard(switchedBack, PROJECT_PATH).workflows)
    api.activateWorkflow.mockResolvedValue(switchedBack)
    api.refreshProjectState.mockResolvedValue(null)
    await store.switchWorkflow(PROJECT_PATH, 'default')
    await flushLaunches()

    expect(ticketLaunches()).toHaveLength(1)
    const [, , launches] = ticketLaunches()[0]
    expect(launches[0].command).toContain('Build it.')
  })

  it('hands off a hidden ticket whose move first shows up in the workflow switch result', async () => {
    const onWorkflow = (activeWorkflowId: string, ticketLaneId: string): Phase999State => {
      const state = stateWithTicketIn(ticketLaneId)
      const developmentBoard = getBoard(state, PROJECT_PATH)
      const developmentLanes = developmentBoard.lanes.map(({ id, name }) => ({ id, name }))
      const hotfixLane = { id: 'hotfix', name: 'Hotfix', agentPrompt: '', agentFilePath: '' }
      const workflows = [
        { id: 'default', name: 'Development', lanes: developmentLanes },
        { id: 'hotfix', name: 'Hotfix', lanes: [{ id: hotfixLane.id, name: hotfixLane.name }] }
      ]
      const lanes = activeWorkflowId === 'default' ? developmentBoard.lanes : [hotfixLane]
      const board = { ...developmentBoard, lanes, workflows, activeWorkflowId }
      return { ...state, boards: { [PROJECT_PATH]: board } }
    }
    const store = useProjectsStore()
    store.state = onWorkflow('hotfix', 'prd')

    const switchedBack = onWorkflow('default', 'dev')
    api.workflowSummaries.mockResolvedValue(getBoard(store.state, PROJECT_PATH).workflows)
    api.activateWorkflow.mockResolvedValue(switchedBack)
    await store.switchWorkflow(PROJECT_PATH, 'default')
    await flushLaunches()

    expect(ticketLaunches()).toHaveLength(1)
  })

  it('hands off a ticket an agent moved just before a published lane was added', async () => {
    const store = useProjectsStore()
    store.state = stateWithTicketIn('prd')
    api.addLaneFromStore.mockResolvedValue(stateWithTicketIn('dev'))

    await store.addLaneFromStore(PROJECT_PATH, 'entry')
    await flushLaunches()

    expect(ticketLaunches()).toHaveLength(1)
    const [, , launches] = ticketLaunches()[0]
    expect(launches[0].command).toContain('Build it.')
  })

  it('applies the completion move of a checklist finished just before a published lane was added', async () => {
    const withChecklist = (done: boolean): Phase999State => {
      const state = stateWithTicketIn('prd')
      const board = getBoard(state, PROJECT_PATH)
      const tickets = board.tickets.map((ticket) => ({
        ...ticket,
        fullAuto: true,
        moveToLaneId: 'dev',
        checklist: [{ id: 'item', text: 'Write it', done }]
      }))
      return { ...state, boards: { [PROJECT_PATH]: { ...board, tickets } } }
    }
    const store = useProjectsStore()
    store.state = withChecklist(false)
    api.addLaneFromStore.mockResolvedValue(withChecklist(true))

    await store.addLaneFromStore(PROJECT_PATH, 'entry')
    await flushLaunches()

    expect(getBoard(store.state, PROJECT_PATH).tickets[0].laneId).toBe('dev')
    expect(ticketLaunches()).toHaveLength(1)
  })

  it('starts no agent for a parked ticket whose lane comes back with a published lane', async () => {
    const lanesReturned = stateWithTicketIn('dev')
    const board = getBoard(lanesReturned, PROJECT_PATH)
    const tickets = board.tickets.map((ticket) => ({ ...ticket, fullAuto: true }))
    const lanesWithoutDev = board.lanes.filter((lane) => lane.id !== 'dev')
    const store = useProjectsStore()
    store.state = { ...lanesReturned, boards: { [PROJECT_PATH]: { ...board, lanes: lanesWithoutDev, tickets } } }
    api.addLaneFromStore.mockResolvedValue({ ...lanesReturned, boards: { [PROJECT_PATH]: { ...board, tickets } } })

    await store.addLaneFromStore(PROJECT_PATH, 'entry')
    await flushLaunches()

    expect(getBoard(store.state, PROJECT_PATH).tickets[0].laneId).toBe('dev')
    expect(api.autoRunLane).not.toHaveBeenCalled()
  })

  it('leaves a just completed ticket in its lane when the write switches workflow', async () => {
    const onWorkflow = (activeWorkflowId: string, done: boolean): Phase999State => {
      const state = stateWithTicketIn('prd')
      const board = getBoard(state, PROJECT_PATH)
      const workflows = ['default', 'copy'].map((id) => ({ id, name: id, lanes: board.lanes }))
      const checklist = [{ id: 'item', text: 'Write it', done }]
      const tickets = board.tickets.map((ticket) => ({ ...ticket, fullAuto: true, moveToLaneId: 'dev', checklist }))
      return { ...state, boards: { [PROJECT_PATH]: { ...board, tickets, workflows, activeWorkflowId } } }
    }
    const store = useProjectsStore()
    store.state = onWorkflow('default', false)
    api.workflowSummaries.mockResolvedValue(getBoard(store.state, PROJECT_PATH).workflows)
    api.activateWorkflow.mockResolvedValue(onWorkflow('copy', true))

    await store.switchWorkflow(PROJECT_PATH, 'copy')

    expect(getBoard(store.state, PROJECT_PATH).activeWorkflowId).toBe('copy')
    expect(getBoard(store.state, PROJECT_PATH).tickets[0].laneId).toBe('prd')
  })

  it("opens the destination lane's orchestrator, with its additional context, for the handed-off tickets", async () => {
    const store = useProjectsStore()
    store.state = stateWithTicketIn('prd')
    api.refreshProjectState.mockResolvedValue(stateWithTicketIn('dev'))
    api.readLaneMarkdownContext.mockImplementation(async (kind: string) =>
      kind === 'orchestrator' ? { filePath: '/code/orchestrator.md', content: 'Ping me on Slack.' } : null
    )

    await store.refresh()
    await flushLaunches()

    const [, , , , orchestrator] = api.autoRunLane.mock.calls[0]
    expect(orchestrator.title).toBe('AUTORUN-ORCHESTRATOR-IN-DEVELOPMENT · app#1a5e94')
    expect(orchestrator.command).toContain('#7')
    expect(orchestrator.command).toContain('Ping me on Slack.')
  })

  it("hands tickets to the lane's open orchestrator instead of opening another", async () => {
    const store = useProjectsStore()
    store.state = stateWithTicketIn('prd')
    api.refreshProjectState.mockResolvedValue(stateWithTicketIn('dev'))
    api.terminalTabsAlive.mockResolvedValue(['alive'])

    await store.refresh()
    await flushLaunches()

    expect(api.terminalTabsAlive).toHaveBeenCalledWith('iterm2', ['AUTORUN-ORCHESTRATOR-IN-DEVELOPMENT · app#1a5e94'])
    const [, , launches, , orchestrator] = api.autoRunLane.mock.calls[0]
    expect(launches).toHaveLength(1)
    expect(orchestrator).toBeUndefined()
  })

  describe('Lead orchestrator (#254)', () => {
    const laneTab = { title: 'AUTORUN-ORCHESTRATOR-IN-DEVELOPMENT · app#1a5e94', command: 'orchestrate' }
    const leadTab = { title: 'AUTORUN-LEAD-ORCHESTRATOR · app#1a5e94', command: 'lead' }
    const runWithLead = async () => {
      const store = useProjectsStore()
      store.state = stateWithTicketIn('dev')
      await store.autoRunLane(PROJECT_PATH, 'dev', 'iterm2', 'iTerm2', [], false, laneTab, undefined, {}, leadTab)
      const leadOrchestrator = api.autoRunLane.mock.calls[0]?.[7]
      return { store, leadOrchestrator }
    }

    it('opens the Lead beside the lane run when none is open', async () => {
      api.terminalTabsAlive.mockResolvedValue(['gone'])

      const { store, leadOrchestrator } = await runWithLead()

      expect(api.terminalTabsAlive).toHaveBeenCalledWith('iterm2', [leadTab.title], true)
      expect(leadOrchestrator).toEqual(leadTab)
      expect(store.notice).toContain('Opened a Lead orchestrator tab.')
    })

    it('never opens a second Lead while one is open', async () => {
      api.terminalTabsAlive.mockResolvedValue(['alive'])

      const { store, leadOrchestrator } = await runWithLead()

      expect(leadOrchestrator).toBeUndefined()
      expect(store.notice).toContain('The Lead orchestrator was already running.')
    })

    it('finds a Lead open in another shell than the one picked', async () => {
      api.terminalTabsAlive.mockImplementation(async (terminalId: string) => [terminalId === 'ghostty' ? 'alive' : 'gone'])

      const { leadOrchestrator } = await runWithLead()

      expect(leadOrchestrator).toBeUndefined()
      expect(await useProjectsStore().isLeadOrchestratorRunning(PROJECT_PATH)).toBe(true)
    })

    it('opens only the Lead when the lane orchestrator is already open', async () => {
      api.terminalTabsAlive.mockImplementation(async (_terminalId: string, [title]: string[]) => [title === laneTab.title ? 'alive' : 'gone'])

      const { store, leadOrchestrator } = await runWithLead()

      expect(api.autoRunLane.mock.calls[0][4]).toBeUndefined()
      expect(leadOrchestrator).toEqual(leadTab)
      expect(store.notice).toBe('The In Development orchestrator is already open in iTerm2. Opened a Lead orchestrator tab.')
    })

    it('writes no ticket when only orchestrators open', async () => {
      api.terminalTabsAlive.mockResolvedValue(['gone'])

      const { store } = await runWithLead()

      expect(api.autoRunLane.mock.calls[0][2]).toEqual([])
      expect(api.updateTicket).not.toHaveBeenCalled()
      expect(store.board(PROJECT_PATH).tickets[0].agentRun).toBeUndefined()
    })

    it('opens one Lead when two lanes launch at once', async () => {
      api.terminalTabsAlive.mockResolvedValue(['gone'])
      const store = useProjectsStore()
      store.state = stateWithTicketIn('dev')

      await Promise.all([
        store.autoRunLane(PROJECT_PATH, 'dev', 'iterm2', 'iTerm2', [], false, laneTab, undefined, {}, leadTab),
        store.autoRunLane(PROJECT_PATH, 'prd', 'iterm2', 'iTerm2', [], false, laneTab, undefined, {}, leadTab)
      ])

      const leadLaunches = api.autoRunLane.mock.calls.map((call) => call[7]).filter(Boolean)
      expect(leadLaunches).toHaveLength(1)
    })
  })

  describe('in a lane that never polls', () => {
    const orchestratorTab = { title: 'AUTORUN-ORCHESTRATOR-IN-DEVELOPMENT · app#1a5e94', command: 'orchestrate' }

    const runEmptyNeverPollingDev = async () => {
      const neverPolls = stateWithTicketIn('dev')
      const devLane = getBoard(neverPolls, PROJECT_PATH).lanes.find((lane) => lane.id === 'dev')!
      devLane.orchestratorPollActive = false
      const store = useProjectsStore()
      store.state = neverPolls
      await store.autoRunLane(PROJECT_PATH, 'dev', 'iterm2', 'iTerm2', [], false, orchestratorTab)
      const orchestrator = api.autoRunLane.mock.calls[0]?.[4]
      return { store, orchestrator }
    }

    it("launches nothing when the lane's orchestrator is already open", async () => {
      api.terminalTabsAlive.mockResolvedValue(['alive'])

      const { store, orchestrator } = await runEmptyNeverPollingDev()

      expect(api.terminalTabsAlive).toHaveBeenCalledWith('iterm2', [orchestratorTab.title])
      expect(orchestrator).toBeUndefined()
      expect(api.autoRunLane).not.toHaveBeenCalled()
      expect(store.notice).toBe('The In Development orchestrator is already open in iTerm2.')
    })

    it('opens an orchestrator when the lane has none open', async () => {
      api.terminalTabsAlive.mockResolvedValue(['gone'])

      const { store, orchestrator } = await runEmptyNeverPollingDev()

      expect(orchestrator).toEqual(orchestratorTab)
      expect(store.notice).toBe('Auto Run opened the orchestrator in iTerm2.')
    })

    it('opens an orchestrator without a warning when the terminal reports its title missing', async () => {
      api.terminalTabsAlive.mockResolvedValue(['unknown'])

      const { store, orchestrator } = await runEmptyNeverPollingDev()

      expect(orchestrator).toEqual(orchestratorTab)
      expect(store.notice).toBe('Auto Run opened the orchestrator in iTerm2.')
    })

    it('opens an orchestrator and says so when the open-tab check fails', async () => {
      api.terminalTabsAlive.mockRejectedValue(new Error('osascript failed'))

      const { store, orchestrator } = await runEmptyNeverPollingDev()

      expect(orchestrator).toEqual(orchestratorTab)
      expect(store.notice).toBe("Auto Run opened the orchestrator in iTerm2 (couldn't check for an open one).")
    })
  })

  it('launches In Development from ticket data when a ticket skips PRD with no agent run', async () => {
    // Same round trip the preload applies to every IPC result.
    api.refreshProjectState.mockImplementation(async () => toPlainJson(stateWithTicketIn('dev')))
    api.autoRunLane.mockImplementation(async (...args: Parameters<typeof openedInProject>) => toPlainJson(await openedInProject(...args)))
    const store = useProjectsStore()
    store.state = stateWithTicketIn('idea')

    await store.refresh()
    await flushLaunches()

    expect(store.error).toBeNull()
    expect(ticketLaunches()).toHaveLength(1)
    const [, , launches] = ticketLaunches()[0]
    expect(launches[0].command).toContain('Add the thing')
  })

  it('hands off to a lane whose instructions live only in its file, with the file text as context', async () => {
    const fileOnlyDev = (laneId: string) => {
      const state = stateWithTicketIn(laneId)
      const devLane = state.boards![PROJECT_PATH].lanes[2]
      Object.assign(devLane, { agentPrompt: '', agentFilePath: 'docs/dev.txt' })
      return state
    }
    const store = useProjectsStore()
    store.state = fileOnlyDev('prd')
    api.refreshProjectState.mockResolvedValue(fileOnlyDev('dev'))
    api.readLaneMarkdownContext.mockResolvedValue({ filePath: '/code/app/docs/dev.txt', content: 'Build it from the file.' })

    await store.refresh()
    await flushLaunches()

    expect(api.readLaneMarkdownContext).toHaveBeenCalledWith('agent', PROJECT_PATH, 'In Development', 'docs/dev.txt')
    const [, , launches] = ticketLaunches()[0]
    expect(launches[0].command).toContain('Additional context (from /code/app/docs/dev.txt):\nBuild it from the file.')
  })

  it('skips a handoff to a lane with only a path whose file is blank', async () => {
    const pathOnlyDev = (laneId: string) => {
      const state = stateWithTicketIn(laneId)
      Object.assign(state.boards![PROJECT_PATH].lanes[2], { agentPrompt: '', agentFilePath: 'docs/dev.md' })
      return state
    }
    const store = useProjectsStore()
    store.state = pathOnlyDev('prd')
    api.refreshProjectState.mockResolvedValue(pathOnlyDev('dev'))
    api.readLaneMarkdownContext.mockResolvedValue(null)

    await store.refresh()
    await flushLaunches()

    expect(api.autoRunLane).not.toHaveBeenCalled()
  })

  it('catches an outside move that arrives through a save instead of a refresh', async () => {
    const store = useProjectsStore()
    store.state = stateWithTicketIn('prd')
    api.saveProjectState.mockResolvedValue(stateWithTicketIn('dev'))

    await store.saveBoardPreferences(PROJECT_PATH, store.boardPreferences(PROJECT_PATH))
    await flushLaunches()

    expect(ticketLaunches()).toHaveLength(1)
    expect(ticketLaunches()[0][0]).toBe(PROJECT_PATH)
    expect(store.notice).toBe('Full auto: #7 → In Development')
  })

  it('queues a handoff into a lane that is already launching and runs it once the lane frees up', async () => {
    const store = useProjectsStore()
    store.state = stateWithTicketIn('prd')
    let finishFirstLaunch = () => {}
    api.autoRunLane.mockReturnValueOnce(
      new Promise((resolve) => (finishFirstLaunch = () => resolve({ runDirectories: [] })))
    )
    void autoRunClaimed(store)
    api.refreshProjectState.mockResolvedValue(stateWithTicketIn('dev'))

    await store.refresh()
    await flushLaunches()
    expect(ticketLaunches()).toHaveLength(0)
    expect(store.notice).toBe('Full auto queued #7: In Development Auto Run already running')

    finishFirstLaunch()
    await flushLaunches()
    expect(ticketLaunches()).toHaveLength(1)
    expect(store.notice).toBe('Full auto: #7 → In Development')
  })

  const stateWithDevFullAuto = (laneId: string, fullAuto: boolean): Phase999State => {
    const state = stateWithTicketIn(laneId)
    const devLane = getBoard(state, PROJECT_PATH).lanes.find((lane) => lane.id === 'dev')!
    devLane.fullAuto = fullAuto
    return state
  }

  it('drops a queued handoff when its lane is turned off before the lane frees up (#396)', async () => {
    const store = useProjectsStore()
    store.state = stateWithTicketIn('prd')
    let finishFirstLaunch = () => {}
    api.autoRunLane.mockReturnValueOnce(
      new Promise((resolve) => (finishFirstLaunch = () => resolve({ runDirectories: [] })))
    )
    void autoRunClaimed(store)
    api.refreshProjectState.mockResolvedValue(stateWithTicketIn('dev'))
    await store.refresh()
    await flushLaunches()
    expect(store.notice).toBe('Full auto queued #7: In Development Auto Run already running')

    api.refreshProjectState.mockResolvedValue(stateWithDevFullAuto('dev', false))
    await store.refresh()
    finishFirstLaunch()
    await flushLaunches()

    expect(api.autoRunLane).toHaveBeenCalledTimes(1)
  })

  it.each([
    { fullAutoOnReturn: false, launchCount: 0 },
    { fullAutoOnReturn: true, launchCount: 1 }
  ])(
    'holds a queued handoff while a workflow hides its lane, then follows the lane (on: $fullAutoOnReturn) (#396)',
    async ({ fullAutoOnReturn, launchCount }) => {
      const store = useProjectsStore()
      store.state = stateWithTicketIn('prd')
      let finishFirstLaunch = () => {}
      api.autoRunLane.mockReturnValueOnce(
        new Promise((resolve) => (finishFirstLaunch = () => resolve({ runDirectories: [] })))
      )
      void autoRunClaimed(store)
      api.refreshProjectState.mockResolvedValue(stateWithTicketIn('dev'))
      await store.refresh()
      await flushLaunches()

      store.state = hideLane(stateWithTicketIn('dev'), 'dev')
      finishFirstLaunch()
      await flushLaunches()
      expect(ticketLaunches()).toHaveLength(0)

      api.refreshProjectState.mockResolvedValue(stateWithDevFullAuto('dev', fullAutoOnReturn))
      await store.refresh()
      await flushLaunches()
      expect(ticketLaunches()).toHaveLength(launchCount)
    }
  )

  it('starts nothing for a ticket already in a lane that is turned on (#396)', async () => {
    const store = useProjectsStore()
    store.state = stateWithTicketIn('prd')
    api.refreshProjectState.mockResolvedValue(stateWithDevFullAuto('dev', false))
    await store.refresh()
    api.refreshProjectState.mockResolvedValue(stateWithDevFullAuto('dev', true))
    await store.refresh()
    await flushLaunches()

    expect(api.autoRunLane).not.toHaveBeenCalled()
  })

  it('is not blocked by a same-named lane launching in another project', async () => {
    const store = useProjectsStore()
    store.state = stateWithTicketIn('prd')
    store.autoRunning['/code/other\ndev'] = true
    api.refreshProjectState.mockResolvedValue(stateWithTicketIn('dev'))

    await store.refresh()
    await flushLaunches()

    expect(ticketLaunches()).toHaveLength(1)
    expect(ticketLaunches()[0][0]).toBe(PROJECT_PATH)
    expect(store.notice).toBe('Full auto: #7 → In Development')
  })
})

describe('#437 one claim on a lane', () => {
  const DEV_RUN_KEY = `${PROJECT_PATH}\ndev`

  beforeEach(() => {
    setActivePinia(createPinia())
    vi.resetAllMocks()
    api.autoRunLane.mockImplementation(openedInProject)
    mockEntityWrites()
  })

  const openStore = () => {
    const store = useProjectsStore()
    store.state = stateWithTicketIn('prd')
    return store
  }

  const handOffToDev = async (store: ReturnType<typeof useProjectsStore>) => {
    api.refreshProjectState.mockResolvedValue(stateWithTicketIn('dev'))
    await store.refresh()
    await flushLaunches()
  }

  it('refuses a busy lane with a message and leaves it to the launch that has it', async () => {
    const store = openStore()
    store.autoRunning[DEV_RUN_KEY] = true
    const launch = vi.fn()
    expect(await store.withClaimedLane(PROJECT_PATH, 'dev', launch)).toBe(false)
    expect(launch).not.toHaveBeenCalled()
    expect(store.notice).toBe('In Development is still starting other agents, so nothing was started. Run it again in a moment.')
    expect(store.autoRunning[DEV_RUN_KEY]).toBe(true)
  })

  it.each([
    ['a launch', async () => true, true],
    ['a stopped launch', async () => false, false],
    ['an error', () => Promise.reject(new Error('unreadable')), 'unreadable']
  ])('frees the lane and starts the queued handoff after %s', async (_ending, finish, outcome) => {
    const store = openStore()
    let endLaunch = () => {}
    const ending = new Promise<void>((resolve) => (endLaunch = resolve))
    const claimed = store.withClaimedLane(PROJECT_PATH, 'dev', () => ending.then(finish)).catch((error: Error) => error.message)
    await handOffToDev(store)
    expect(ticketLaunches()).toHaveLength(0)
    endLaunch()
    expect(await claimed).toBe(outcome)
    await flushLaunches()
    expect(ticketLaunches()).toHaveLength(1)
    expect(store.autoRunning[DEV_RUN_KEY]).toBe(false)
  })

  it('leaves the lane claimed by the handoff that starts as it is freed', async () => {
    const store = openStore()
    let endLaunch = () => {}
    const claimed = store.withClaimedLane(PROJECT_PATH, 'dev', () => new Promise((resolve) => (endLaunch = () => resolve(true))))
    await handOffToDev(store)
    api.autoRunLane.mockReturnValue(new Promise(() => {}))
    endLaunch()
    await claimed
    await flushLaunches()
    expect(api.autoRunLane).toHaveBeenCalledTimes(1)
    expect(store.autoRunning[DEV_RUN_KEY]).toBe(true)
  })
})

describe('mid-session failure recovery', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.resetAllMocks()
    mockEntityWrites()
    api.autoRunLane.mockImplementation(openedInProject)
  })
  const storedRun = (store: ReturnType<typeof useProjectsStore>) => store.board(PROJECT_PATH).tickets[0].agentRun

  it('records a running headless run with its session id before the agent starts', async () => {
    const store = useProjectsStore()
    store.state = stateWithTicketIn('dev')
    const ticket = store.board(PROJECT_PATH).tickets[0]
    let runDuringAgent: ReturnType<typeof storedRun>
    api.runTicketAgent.mockImplementation(async () => {
      runDuringAgent = storedRun(store)
      return { output: 'ok', succeeded: true, attempts: 2 }
    })

    await store.runTicketAgent(PROJECT_PATH, ticket, 'claude-code', 'prompt')

    expect(runDuringAgent!).toMatchObject({ status: 'running', mode: 'headless', laneId: 'dev', cwd: PROJECT_PATH })
    const sessionId = api.runTicketAgent.mock.calls[0][4]
    expect(runDuringAgent!.sessionId).toBe(sessionId)
    expect(storedRun(store)).toMatchObject({ status: 'succeeded', succeeded: true, attempts: 2, sessionId })
  })

  it('records each Auto Run tab as running before it opens, then points it at its worktree', async () => {
    const store = useProjectsStore()
    store.state = stateWithTicketIn('dev')
    const ticket = store.board(PROJECT_PATH).tickets[0]
    let runDuringLaunch: ReturnType<typeof storedRun>
    api.autoRunLane.mockImplementation(async () => {
      runDuringLaunch = storedRun(store)
      return { runDirectories: ['/code/app/.worktrees/t7'] }
    })
    const launch = { number: 7, branchName: 't7-add', command: 'claude' }

    await store.autoRunLane(PROJECT_PATH, 'dev', 'ghostty', 'Ghostty', [
      { ticket, launch, agentId: 'claude-code', sessionId: '3b241101-e2bb-4255-8caf-4136c566a962' }
    ], true)

    expect(runDuringLaunch!).toMatchObject({ status: 'running', mode: 'terminal', terminalId: 'ghostty' })
    expect(runDuringLaunch!.launchedAt).toBeUndefined()
    expect(storedRun(store)).toMatchObject({ status: 'running', cwd: '/code/app/.worktrees/t7', launchedAt: expect.any(String) })
  })

  it('#383 shows a failed Auto Run without the IPC prefix', async () => {
    const reason = 'Auto Run needs the project to be a git repository.'
    const store = useProjectsStore()
    store.state = stateWithTicketIn('dev')
    const ticket = store.board(PROJECT_PATH).tickets[0]
    const launch = { number: 7, branchName: 't7-add', command: 'claude' }
    api.autoRunLane.mockRejectedValue(new Error(reason))

    await store.autoRunLane(PROJECT_PATH, 'dev', 'ghostty', 'Ghostty', [
      { ticket, launch, agentId: 'claude-code', sessionId: '3b241101-e2bb-4255-8caf-4136c566a962' }
    ], true)

    expect(store.error).toBe(reason)
    expect(storedRun(store)).toMatchObject({ status: 'failed', output: reason })
  })

  it.each([
    [36, 36],
    [null, undefined]
  ])('records the Space the Auto Run started on (%j → %j)', async (activeSpace, recordedSpace) => {
    api.activeSpaceId.mockResolvedValue(activeSpace)
    const store = useProjectsStore()
    store.state = stateWithTicketIn('dev')
    const ticket = store.board(PROJECT_PATH).tickets[0]
    api.autoRunLane.mockResolvedValue({ runDirectories: [] })
    const launch = { number: 7, branchName: 't7-add', command: 'claude' }

    await store.autoRunLane(PROJECT_PATH, 'dev', 'ghostty', 'Ghostty', [
      { ticket, launch, agentId: 'claude-code', sessionId: '3b241101-e2bb-4255-8caf-4136c566a962' }
    ], false)

    expect(storedRun(store)?.spaceId).toBe(recordedSpace)
  })

  it('records the Space a headless run started on', async () => {
    api.activeSpaceId.mockResolvedValue(36)
    api.runTicketAgent.mockResolvedValue({ output: 'done', succeeded: true, attempts: 1 })
    const store = useProjectsStore()
    store.state = stateWithTicketIn('dev')
    const ticket = store.board(PROJECT_PATH).tickets[0]

    await store.runTicketAgent(PROJECT_PATH, ticket, 'claude-code', 'prompt', { spaceId: await originSpaceId() })

    expect(storedRun(store)?.spaceId).toBe(36)
  })

  it("keeps the previous lane's notice up while the next lane launches, then replaces it", async () => {
    const store = useProjectsStore()
    store.state = stateWithTicketIn('dev')
    store.notice = 'Auto Run opened 1 tab in Ghostty.'
    let noticeDuringLaunch: string | null = null
    api.autoRunLane.mockImplementation(async () => {
      noticeDuringLaunch = store.notice
      return { runDirectories: [] }
    })

    await store.autoRunLane(PROJECT_PATH, 'prd', 'warp', 'Warp', [], false)

    expect(noticeDuringLaunch).toBe('Auto Run opened 1 tab in Ghostty.')
    expect(store.notice).toBe('Auto Run opened 0 tabs in Warp.')
  })

  it("drops the previous lane's notice when the next lane's launch fails", async () => {
    const store = useProjectsStore()
    store.state = stateWithTicketIn('dev')
    store.notice = 'Auto Run opened 1 tab in Ghostty.'
    api.autoRunLane.mockRejectedValue(new Error('Warp is not installed.'))

    await store.autoRunLane(PROJECT_PATH, 'prd', 'warp', 'Warp', [], false)

    expect(store.notice).toBeNull()
  })

  it('marks a run whose tab is gone after a restart as interrupted, and says full auto paused', async () => {
    const store = useProjectsStore()
    const state = stateWithTicketIn('prd')
    const ticket = getBoard(state, PROJECT_PATH).tickets[0]
    ticket.agentRun = {
      at: '2026-01-02T11:00:00.000Z',
      startedAt: '2026-01-02T11:00:00.000Z',
      laneId: 'prd',
      output: '',
      status: 'running',
      mode: 'terminal',
      terminalId: 'ghostty',
      seenAt: '2026-01-02T11:01:00.000Z'
    }
    store.state = state
    api.terminalTabsAlive.mockResolvedValue(['gone'])

    await store.reconcileAgentRuns()

    expect(api.terminalTabsAlive).toHaveBeenCalledWith('ghostty', ['7-PRD-Add the thing'])
    expect(storedRun(store)).toMatchObject({ status: 'interrupted', succeeded: false, seenAt: undefined })
    expect(store.notice).toBe('Full auto paused on #7: agent interrupted')
    expect(api.autoRunLane).not.toHaveBeenCalled()
  })

  it('says full auto paused when the active workflow hides the lane (#396)', async () => {
    const store = useProjectsStore()
    const state = stateWithTicketIn('prd')
    getBoard(state, PROJECT_PATH).tickets[0].agentRun = {
      at: '2026-01-02T11:00:00.000Z',
      laneId: 'prd',
      output: '',
      status: 'running',
      mode: 'terminal',
      terminalId: 'ghostty',
      tabTitle: '7-PRD-Add the thing'
    }
    store.state = hideLane(state, 'prd')
    api.terminalTabsAlive.mockResolvedValue(['gone'])

    await store.reconcileAgentRuns()

    expect(store.notice).toBe('Full auto paused on #7: agent interrupted')
  })

  describe('a run that ends after its PR merged (#372)', () => {
    const storeWithMergedRun = () => {
      const store = useProjectsStore()
      const state = stateWithTicketIn('prd')
      const board = getBoard(state, PROJECT_PATH)
      board.lanes = board.lanes.map((lane) => (lane.id === 'prd' ? { ...lane, nextLaneId: 'idea' } : lane))
      Object.assign(board.tickets[0], {
        pullRequestState: 'merged',
        pullRequestMergedAt: '2026-01-02T12:00:00Z',
        laneVisits: [{ laneId: 'prd', enteredAt: '2026-01-02T10:00:00.000Z' }],
        agentRun: {
          at: '2026-01-02T11:00:00.000Z',
          startedAt: '2026-01-02T11:00:00.000Z',
          laneId: 'prd',
          output: '',
          status: 'running',
          mode: 'terminal',
          terminalId: 'ghostty',
          sessionId: 'merged-session'
        }
      })
      store.state = state
      return store
    }

    it('moves the interrupted ticket and does not say full auto paused', async () => {
      const store = storeWithMergedRun()
      api.terminalTabsAlive.mockResolvedValue(['gone'])

      await store.reconcileAgentRuns()

      expect(store.board(PROJECT_PATH).tickets[0].laneId).toBe('idea')
      expect(storedRun(store)?.status).toBe('interrupted')
      expect(store.notice).toBe('Moved #7 to Idea.')
    })

    it('moves the killed ticket and says both', async () => {
      const store = storeWithMergedRun()
      api.killTicketAgentRun.mockResolvedValue({ outcome: 'killed' })

      await store.killTicketAgentRun(PROJECT_PATH, store.board(PROJECT_PATH).tickets[0])

      expect(store.board(PROJECT_PATH).tickets[0].laneId).toBe('idea')
      expect(store.notice).toBe('Agent on #7 killed. Moved #7 to Idea.')
    })
  })

  it('looks for the title the tab opened with, not the ticket\'s current title', async () => {
    const store = useProjectsStore()
    const state = stateWithTicketIn('dev')
    getBoard(state, PROJECT_PATH).tickets[0].agentRun = {
      at: '2026-01-02T11:00:00.000Z',
      startedAt: '2026-01-02T11:00:00.000Z',
      laneId: 'dev',
      output: '',
      status: 'running',
      mode: 'terminal',
      terminalId: 'terminal',
      tabTitle: '#7 Old title'
    }
    store.state = state
    api.terminalTabsAlive.mockResolvedValue(['alive'])

    await store.reconcileAgentRuns()

    expect(api.terminalTabsAlive).toHaveBeenCalledWith('terminal', ['#7 Old title'])
  })

  it('offers no Resume for a headless run whose call never reached the agent', async () => {
    const store = useProjectsStore()
    store.state = stateWithTicketIn('dev')
    api.runTicketAgent.mockRejectedValue(new Error('Unknown agent'))

    await store.runTicketAgent(PROJECT_PATH, store.board(PROJECT_PATH).tickets[0], 'claude-code', 'prompt')

    expect(storedRun(store)).toMatchObject({ status: 'failed', sessionId: undefined })
  })

  it('leaves a run whose tab is still open', async () => {
    const store = useProjectsStore()
    const state = stateWithTicketIn('dev')
    getBoard(state, PROJECT_PATH).tickets[0].agentRun = {
      at: '2026-01-02T11:00:00.000Z',
      startedAt: '2026-01-02T11:00:00.000Z',
      laneId: 'dev',
      output: '',
      status: 'running',
      mode: 'terminal',
      terminalId: 'ghostty'
    }
    store.state = state
    api.terminalTabsAlive.mockResolvedValue(['alive'])

    await store.reconcileAgentRuns()

    expect(storedRun(store)?.status).toBe('running')
    expect(api.updateTicket).not.toHaveBeenCalled()
  })
})

describe('reconcileAgentRuns session check (#378)', () => {
  const SESSION = '3b241101-e2bb-4255-8caf-4136c566a962'
  const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString()

  beforeEach(() => {
    setActivePinia(createPinia())
    vi.resetAllMocks()
    api.appStartedAt.mockResolvedValue(minutesAgo(600))
    api.terminalTabsAlive.mockResolvedValue(['unknown'])
    api.agentSessionsAlive.mockResolvedValue(['gone'])
    api.saveProjectState.mockImplementation(async (state: Phase999State) => state)
  })

  const reconciledRun = async (run: Partial<TicketAgentRun> = {}, isBeingKilled = false) => {
    const store = useProjectsStore()
    const state = stateWithTicketIn('dev')
    const startedAt = run.startedAt ?? minutesAgo(10)
    const ticket = getBoard(state, PROJECT_PATH).tickets[0]
    ticket.agentRun = {
      at: startedAt,
      startedAt,
      launchedAt: startedAt,
      laneId: 'dev',
      output: '',
      status: 'running',
      mode: 'terminal',
      terminalId: 'ghostty',
      agentId: 'claude-code',
      sessionId: SESSION,
      ...run
    }
    store.state = state
    store.agentKilling[ticket.id] = isBeingKilled
    await store.reconcileAgentRuns()
    return getBoard(store.state, PROJECT_PATH).tickets[0].agentRun
  }

  it('interrupts a run in its lane, and closes out one whose ticket moved on', async () => {
    expect(await reconciledRun()).toMatchObject({ status: 'interrupted', succeeded: false, sessionId: SESSION })
    expect(await reconciledRun({ laneId: 'prd' })).toMatchObject({ status: 'succeeded', succeeded: true })
    expect(api.agentSessionsAlive).toHaveBeenCalledWith([SESSION])
  })

  it('keeps a live run past the stale age, and one still inside the grace period', async () => {
    expect(await reconciledRun({ startedAt: minutesAgo(2) })).toMatchObject({ status: 'running' })
    api.agentSessionsAlive.mockResolvedValue(['alive'])
    expect(await reconciledRun({ startedAt: minutesAgo(90) })).toMatchObject({ status: 'running' })
  })

  it('counts the grace period from the end of a slow launch', async () => {
    expect(await reconciledRun({ launchedAt: minutesAgo(1) })).toMatchObject({ status: 'running' })
    expect(await reconciledRun({ launchedAt: minutesAgo(4) })).toMatchObject({ status: 'interrupted' })
  })

  it('falls back to the tab title when the process check fails', async () => {
    api.agentSessionsAlive.mockRejectedValue(new Error('ps failed'))
    expect(await reconciledRun()).toMatchObject({ status: 'running' })
    expect(await reconciledRun({ startedAt: minutesAgo(46) })).toMatchObject({ status: 'interrupted' })
  })

  it.each([
    ['a remote run', { host: 'box' }],
    ['a run without a session id', { sessionId: undefined }],
    ['a custom agent', { agentId: 'my-agent' }],
    ['a run whose tabs are still opening', { launchedAt: undefined }]
  ])('never checks processes for %s', async (_name, run) => {
    expect(await reconciledRun(run)).toMatchObject({ status: 'running' })
    expect(api.agentSessionsAlive).not.toHaveBeenCalled()
  })

  it('leaves a run being killed to the kill', async () => {
    expect(await reconciledRun({}, true)).toMatchObject({ status: 'running' })
    expect(api.agentSessionsAlive).not.toHaveBeenCalled()
  })

  it('leaves a run restarted during the check alone', async () => {
    api.agentSessionsAlive.mockImplementation(async () => {
      const ticket = getBoard(useProjectsStore().state, PROJECT_PATH).tickets[0]
      ticket.agentRun = { ...ticket.agentRun!, startedAt: minutesAgo(0), launchedAt: undefined }
      return ['gone']
    })
    expect(await reconciledRun()).toMatchObject({ status: 'running' })
  })
})

describe('autoRunLaneHeadless', () => {
  const WORKTREE_PATH = `${PROJECT_PATH}/.worktrees/t7`
  const entry = () => {
    const ticket = getBoard(useProjectsStore().state, PROJECT_PATH).tickets[0]
    return { ticket, prompt: 'Build it.', branchName: 't7-add-the-thing' }
  }
  const storedTicket = () => getBoard(useProjectsStore().state, PROJECT_PATH).tickets[0]

  let finishRun: (result: { succeeded: boolean; output: string }) => void = () => undefined

  beforeEach(() => {
    setActivePinia(createPinia())
    vi.resetAllMocks()
    api.saveProjectState.mockImplementation(async (state: Phase999State) => state)
    mockEntityWrites()
    api.prepareTicketWorktrees.mockResolvedValue({ worktreePaths: [WORKTREE_PATH] })
    api.runTicketAgent.mockImplementation(
      () => new Promise((resolve) => {
        finishRun = resolve
      })
    )
  })

  it("prepares a remote ticket's worktree on its machine and runs it there", async () => {
    const remoteWorktree = '/home/me/repo/.worktrees/t7'
    api.listMachines.mockResolvedValue({
      machines: [],
      sshConfigPath: '',
      configHosts: ['box'],
      remoteRepoPaths: { [PROJECT_PATH]: { box: '~/repo' } }
    })
    api.prepareTicketWorktrees.mockResolvedValue({ worktreePaths: [remoteWorktree] })
    const store = useProjectsStore()
    store.state = stateWithTicketIn('dev')
    await useMachinesStore().load()

    await store.autoRunLaneHeadless(PROJECT_PATH, 'dev', 'claude-code', 'opus', [{ ...entry(), machine: 'box' }], true)
    await flushLaunches()

    const remote = { machine: 'box', remotePath: '~/repo' }
    expect(api.prepareTicketWorktrees).toHaveBeenCalledWith(PROJECT_PATH, [{ number: 7, branchName: 't7-add-the-thing' }], remote)
    const [, , , , , cwd, sentRemote] = api.runTicketAgent.mock.calls[0]
    expect([cwd, sentRemote]).toStrictEqual([remoteWorktree, remote])
    expect(storedTicket().worktreePath).toBeUndefined()
    expect(storedTicket().agentRun).toMatchObject({ host: 'box', cwd: remoteWorktree })
    expect(store.notice).toBe('Auto Run started 1 headless run on box, one worktree each.')
  })

  describe('with a headless orchestrator', () => {
    const orchestratorLaunch = {
      agentId: 'claude-code',
      model: 'opus',
      prompt: 'Watch the lane.',
      sessionName: 'AUTORUN-ORCHESTRATOR-IN-DEVELOPMENT · app#1a5e94',
      machine: 'local'
    }
    const headlessEntry = () => ({ ...entry(), sessionName: '7-In-Development' })

    it('starts the orchestrator in the background, records it on the lane, and names each ticket run', async () => {
      api.startBackgroundAgent.mockResolvedValue({ started: true, backgroundId: '8ac806af', output: 'backgrounded · 8ac806af' })
      const store = useProjectsStore()
      store.state = stateWithTicketIn('dev')

      await store.autoRunLaneHeadless(PROJECT_PATH, 'dev', 'claude-code', 'opus', [headlessEntry()], false, orchestratorLaunch)
      await flushLaunches()

      const { machine: _machine, ...backgroundLaunch } = orchestratorLaunch
      expect(api.startBackgroundAgent).toHaveBeenCalledWith(PROJECT_PATH, backgroundLaunch, undefined)
      expect(store.headlessOrchestratorRun(PROJECT_PATH, 'dev')).toMatchObject({
        status: 'running',
        backgroundId: '8ac806af',
        sessionName: orchestratorLaunch.sessionName
      })
      const sessionName = api.runTicketAgent.mock.calls[0][7]
      expect(sessionName).toBe('7-In-Development')
      expect(store.notice).toBe('Auto Run started 1 headless run plus a headless orchestrator.')
    })

    it("hands tickets to the lane's headless orchestrator still running instead of starting another", async () => {
      api.runningBackgroundAgents.mockResolvedValue(['8ac806af'])
      const store = useProjectsStore()
      store.state = stateWithTicketIn('dev')
      const runningRecord = { ...orchestratorLaunch, backgroundId: '8ac806af', startedAt: 'then', at: 'then', status: 'running' as const, output: '' }
      await store.saveHeadlessOrchestratorRun(PROJECT_PATH, 'dev', runningRecord)

      await store.autoRunLaneHeadless(PROJECT_PATH, 'dev', 'claude-code', 'opus', [headlessEntry()], false, orchestratorLaunch)
      await flushLaunches()

      expect(api.startBackgroundAgent).not.toHaveBeenCalled()
      expect(store.notice).toBe('Auto Run started 1 headless run (handed to the headless orchestrator already running).')
    })

    it('starts no second orchestrator when the running check fails, and runs tickets with the orchestrator-failed prompt', async () => {
      api.runningBackgroundAgents.mockRejectedValueOnce(new Error('ssh timed out'))
      const store = useProjectsStore()
      store.state = stateWithTicketIn('dev')
      const runningRecord = { ...orchestratorLaunch, backgroundId: '8ac806af', startedAt: 'then', at: 'then', status: 'running' as const, output: '' }
      await store.saveHeadlessOrchestratorRun(PROJECT_PATH, 'dev', runningRecord)
      const entryWithFallback = { ...headlessEntry(), orchestratorFailedPrompt: 'Build it without waiting.' }

      await store.autoRunLaneHeadless(PROJECT_PATH, 'dev', 'claude-code', 'opus', [entryWithFallback], false, orchestratorLaunch)
      await flushLaunches()

      expect(api.startBackgroundAgent).not.toHaveBeenCalled()
      expect(store.error).toContain('could not check the one already on this lane: ssh timed out')
      const ticketPrompt = api.runTicketAgent.mock.calls[0][2]
      expect(ticketPrompt).toBe('Build it without waiting.')
    })

    describe('and no tickets', () => {
      const runEmptyLane = async (leadLaunch?: typeof orchestratorLaunch) => {
        const store = useProjectsStore()
        await store.autoRunLaneHeadless(PROJECT_PATH, 'dev', 'claude-code', 'opus', [], true, orchestratorLaunch, leadLaunch)
        await flushLaunches()
        return store
      }

      beforeEach(() => {
        useProjectsStore().state = stateWithTicketIn('dev')
        api.terminalTabsAlive.mockResolvedValue(['gone'])
      })

      it('starts the orchestrator alone', async () => {
        api.startBackgroundAgent.mockResolvedValue({ started: true, backgroundId: '8ac806af', output: '' })

        const store = await runEmptyLane()

        expect(api.startBackgroundAgent).toHaveBeenCalledTimes(1)
        expect(api.prepareTicketWorktrees).not.toHaveBeenCalled()
        expect(api.runTicketAgent).not.toHaveBeenCalled()
        expect(api.updateTicket).not.toHaveBeenCalled()
        expect(store.notice).toBe('Auto Run started the headless orchestrator.')
      })

      it('reuses a running orchestrator and still starts the Lead', async () => {
        api.runningBackgroundAgents.mockResolvedValue(['8ac806af'])
        api.startBackgroundAgent.mockResolvedValue({ started: true, backgroundId: '1ead1ead', output: '' })
        const runningRecord = { ...orchestratorLaunch, backgroundId: '8ac806af', startedAt: 'then', at: 'then', status: 'running' as const, output: '' }
        await useProjectsStore().saveHeadlessOrchestratorRun(PROJECT_PATH, 'dev', runningRecord)

        const reusedAlone = await runEmptyLane()
        expect(api.startBackgroundAgent).not.toHaveBeenCalled()
        expect(reusedAlone.notice).toBe('The In Development headless orchestrator is already running.')

        const reusedWithLead = await runEmptyLane({ ...orchestratorLaunch, sessionName: 'AUTORUN-LEAD-ORCHESTRATOR' })
        expect(api.startBackgroundAgent).toHaveBeenCalledTimes(1)
        expect(reusedWithLead.notice).toBe(
          'The In Development headless orchestrator is already running. Started a headless Lead orchestrator.'
        )
      })

      it('reports a failed start without a success notice', async () => {
        api.startBackgroundAgent.mockResolvedValue({ started: false, output: 'Workspace not trusted.' })

        const store = await runEmptyLane()

        expect(store.error).toBe('Headless orchestrator did not start: Workspace not trusted.')
        expect(store.notice).toBeNull()
      })
    })

    it('stops a running orchestrator by its background id and marks it stopped', async () => {
      api.stopBackgroundAgent.mockResolvedValue({ stopped: true, output: 'stopped 8ac806af' })
      const store = useProjectsStore()
      store.state = stateWithTicketIn('dev')
      const runningRecord = { ...orchestratorLaunch, backgroundId: '8ac806af', startedAt: 'then', at: 'then', status: 'running' as const, output: '' }
      await store.saveHeadlessOrchestratorRun(PROJECT_PATH, 'dev', runningRecord)

      await store.stopHeadlessOrchestrator(PROJECT_PATH, 'dev')

      expect(api.stopBackgroundAgent).toHaveBeenCalledWith(PROJECT_PATH, 'claude-code', '8ac806af', undefined)
      expect(store.headlessOrchestratorRun(PROJECT_PATH, 'dev')?.status).toBe('stopped')
    })

    it.each([
      ['agent', { backgroundId: '8ac806af' }],
      ['script', { runId: 'run-1' }]
    ])('reports a stopped orchestrator %s as ended when every save fails (#350)', async (_runner, runIds) => {
      api.stopBackgroundAgent.mockResolvedValue({ stopped: true, output: '' })
      api.stopLaneScript.mockResolvedValue({ outcome: 'stopped' })
      const store = useProjectsStore()
      store.state = stateWithTicketIn('dev')
      const runningRecord = { ...orchestratorLaunch, ...runIds, startedAt: 'then', at: 'then', status: 'running' as const, output: '' }
      await store.saveHeadlessOrchestratorRun(PROJECT_PATH, 'dev', runningRecord)
      const { expectTriedThriceAndLoggedOnce } = failEverySave()

      expect(await endHeadlessOrchestrator(store, PROJECT_PATH, 'dev')).toEqual({ ended: true })
      expectTriedThriceAndLoggedOnce()
    })

    it('records a failed orchestrator start and runs the tickets with the orchestrator-failed prompt', async () => {
      api.startBackgroundAgent.mockResolvedValue({ started: false, output: 'Workspace not trusted.' })
      const store = useProjectsStore()
      store.state = stateWithTicketIn('dev')
      const entryWithFallback = { ...headlessEntry(), orchestratorFailedPrompt: 'Build it without waiting.' }

      await store.autoRunLaneHeadless(PROJECT_PATH, 'dev', 'claude-code', 'opus', [entryWithFallback], false, orchestratorLaunch)
      await flushLaunches()

      expect(store.headlessOrchestratorRun(PROJECT_PATH, 'dev')?.status).toBe('failed')
      expect(store.error).toBe('Headless orchestrator did not start: Workspace not trusted.')
      expect(api.runTicketAgent).toHaveBeenCalledTimes(1)
      const ticketPrompt = api.runTicketAgent.mock.calls[0][2]
      expect(ticketPrompt).toBe('Build it without waiting.')
    })
  })

  it('starts no headless run when one of its machines cannot be reached', async () => {
    api.listMachines.mockResolvedValue({ machines: [], sshConfigPath: '', configHosts: ['box'], remoteRepoPaths: {} })
    api.testMachine.mockResolvedValueOnce({ ok: false, message: 'Cannot reach box over SSH: timed out' })
    const store = useProjectsStore()
    store.state = stateWithTicketIn('dev')
    await useMachinesStore().load()

    await store.autoRunLaneHeadless(PROJECT_PATH, 'dev', 'claude-code', 'opus', [{ ...entry(), machine: 'box' }], false)
    await flushLaunches()

    expect(api.runTicketAgent).not.toHaveBeenCalled()
    expect(store.error).toBe('Cannot reach box over SSH: timed out')
  })

  it('runs each ticket headless in its worktree with the picked model and opens no tabs', async () => {
    const store = useProjectsStore()
    store.state = stateWithTicketIn('dev')

    const started = await store.autoRunLaneHeadless(PROJECT_PATH, 'dev', 'claude-code', 'opus', [entry()], true)

    expect(started).toBe(true)
    expect(api.autoRunLane).not.toHaveBeenCalled()
    expect(api.prepareTicketWorktrees).toHaveBeenCalledWith(PROJECT_PATH, [{ number: 7, branchName: 't7-add-the-thing' }], undefined)
    await flushLaunches()
    const [projectPath, agentId, prompt, model, sessionId, cwd] = api.runTicketAgent.mock.calls[0]
    expect([projectPath, agentId, prompt, model, cwd]).toStrictEqual([PROJECT_PATH, 'claude-code', 'Build it.', 'opus', WORKTREE_PATH])
    expect(storedTicket()).toMatchObject({ branchName: 't7-add-the-thing', worktreePath: WORKTREE_PATH })
    expect(storedTicket().agentRun).toMatchObject({ status: 'running', mode: 'headless', cwd: WORKTREE_PATH, sessionId })
    expect(store.notice).toBe('Auto Run started 1 headless run, one worktree each.')

    finishRun({ succeeded: true, output: 'done' })
    await flushLaunches()

    expect(storedTicket().agentRun).toMatchObject({ status: 'succeeded', output: 'done' })
  })

  it('frees the lane once runs start and skips a ticket whose agent is still running', async () => {
    const store = useProjectsStore()
    store.state = stateWithTicketIn('dev')

    await store.withClaimedLane(PROJECT_PATH, 'dev', () =>
      store.autoRunLaneHeadless(PROJECT_PATH, 'dev', 'claude-code', '', [entry()], false)
    )
    await flushLaunches()
    expect(Object.values(store.autoRunning)).toStrictEqual([false])

    const secondWhileRunning = await store.autoRunLaneHeadless(PROJECT_PATH, 'dev', 'claude-code', '', [entry()], true)
    expect(secondWhileRunning).toBe(false)
    expect(store.notice).toBe('Skipped #7: agent already running in In Development')
    expect(api.prepareTicketWorktrees).not.toHaveBeenCalled()
    expect(api.runTicketAgent).toHaveBeenCalledTimes(1)

    finishRun({ succeeded: false, output: 'broke' })
    await flushLaunches()
    expect(api.runTicketAgent.mock.calls[0][5]).toBeUndefined()
    expect(storedTicket().agentRun).toMatchObject({ status: 'failed', cwd: PROJECT_PATH })
  })

  it('starts no run when worktree prep fails, and says why without the IPC prefix (#383)', async () => {
    api.prepareTicketWorktrees.mockRejectedValue(
      new Error('Could not fetch origin')
    )
    const store = useProjectsStore()
    store.state = stateWithTicketIn('dev')

    const started = await store.autoRunLaneHeadless(PROJECT_PATH, 'dev', 'claude-code', '', [entry()], true)

    expect(started).toBe(false)
    expect(api.runTicketAgent).not.toHaveBeenCalled()
    expect(store.error).toBe('Could not fetch origin')
  })
})

describe('noteAgentRetry', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it.each([
    ['session-a', 45_000, 'Agent on #7 interrupted — retrying in 45 s (2/3)'],
    ['session-a', 300_000, 'Agent on #7 interrupted — retrying in 5 min (2/3)'],
    ['another-session', 45_000, 'Agent on a ticket interrupted — retrying in 45 s (2/3)'],
    [undefined, 45_000, 'Agent on a ticket interrupted — retrying in 45 s (2/3)']
  ])('names the ticket and the wait for session %s after %d ms', (sessionId, delayMs, notice) => {
    const store = useProjectsStore()
    const state = stateWithTicketIn('dev')
    getBoard(state, PROJECT_PATH).tickets[0].agentRun = { at: '2026-01-02T11:00:00.000Z', laneId: 'dev', output: '', sessionId: 'session-a' }
    store.state = state

    store.noteAgentRetry({ sessionId, attempt: 2, of: 3, delayMs })

    expect(store.notice).toBe(notice)
  })
})

describe('killTicketAgentRun', () => {
  const SESSION_ID = '3b241101-e2bb-4255-8caf-4136c566a962'
  const runningRun = {
    at: '2026-01-01T00:00:00.000Z',
    startedAt: '2026-01-01T00:00:00.000Z',
    laneId: 'dev',
    output: '',
    status: 'running' as const,
    mode: 'terminal' as const,
    sessionId: SESSION_ID,
    host: 'box'
  }

  beforeEach(() => {
    setActivePinia(createPinia())
    vi.resetAllMocks()
    mockEntityWrites()
  })

  const storeWithRunningAgent = () => {
    const store = useProjectsStore()
    const state = stateWithTicketIn('dev')
    state.boards![PROJECT_PATH].tickets[0].agentRun = runningRun
    store.state = state
    return store
  }
  const storedRun = (store: ReturnType<typeof useProjectsStore>) => store.board(PROJECT_PATH).tickets[0].agentRun

  it.each(['killed', 'not-found'] as const)('saves the run as interrupted when the kill reports %s', async (outcome) => {
    const store = storeWithRunningAgent()
    api.killTicketAgentRun.mockResolvedValue({ outcome })

    await store.killTicketAgentRun(PROJECT_PATH, store.board(PROJECT_PATH).tickets[0])

    expect(api.killTicketAgentRun).toHaveBeenCalledWith(PROJECT_PATH, SESSION_ID, { machine: 'box' })
    expect(storedRun(store)).toMatchObject({ status: 'interrupted', succeeded: false, sessionId: SESSION_ID })
    expect(store.agentKilling['ticket-1']).toBe(false)
    expect(store.error).toBeNull()
  })

  it('keeps the run running and reports why when the kill fails', async () => {
    const store = storeWithRunningAgent()
    api.killTicketAgentRun.mockResolvedValue({ outcome: 'failed', error: 'process 48213 still running' })

    await store.killTicketAgentRun(PROJECT_PATH, store.board(PROJECT_PATH).tickets[0])

    expect(storedRun(store)).toMatchObject({ status: 'running' })
    expect(store.error).toBe("Couldn't kill the agent on #7: process 48213 still running. The run is still marked running.")
  })

  it('keeps the run running when the kill call throws', async () => {
    const store = storeWithRunningAgent()
    api.killTicketAgentRun.mockRejectedValue(new Error('Invalid agent session id.'))

    await store.killTicketAgentRun(PROJECT_PATH, store.board(PROJECT_PATH).tickets[0])

    expect(storedRun(store)).toMatchObject({ status: 'running' })
    expect(store.error).toContain('Invalid agent session id.')
  })

  it('saves a killed headless run as interrupted rather than failed', async () => {
    const store = useProjectsStore()
    store.state = stateWithTicketIn('dev')
    api.runTicketAgent.mockResolvedValue({ output: 'partial work', succeeded: false, blocked: false, attempts: 1, killed: true })

    await store.runTicketAgent(PROJECT_PATH, store.board(PROJECT_PATH).tickets[0], 'claude-code', 'prompt')

    expect(storedRun(store)).toMatchObject({ status: 'interrupted', output: 'partial work' })
    expect(storedRun(store)?.runId).toBeUndefined()
    expect(api.runTicketAgent.mock.calls[0][8]).toBeUndefined()
    expect(store.error).toBeNull()
  })

  describe('a headless run without a session id', () => {
    const RUN_ID = '5d0c1c1e-3f0e-4f5b-9a65-1f6f1f0f0a01'
    const APP_STARTED_AT = Date.parse('2026-01-02T12:00:00.000Z')
    const KILLED_TEXT = 'Killed from Phase999. Run starts it again.'
    const codexRun = {
      ...runningRun,
      startedAt: '2026-01-03T00:00:00.000Z',
      mode: 'headless' as const,
      agentId: 'codex',
      sessionId: undefined,
      runId: RUN_ID,
      appStartedAt: APP_STARTED_AT,
      host: undefined
    }
    const killWith = async (run: Partial<TicketAgentRun>) => {
      const store = useProjectsStore()
      const state = stateWithTicketIn('dev')
      state.boards![PROJECT_PATH].tickets[0].agentRun = { ...codexRun, ...run }
      store.state = state
      await store.killTicketAgentRun(PROJECT_PATH, store.board(PROJECT_PATH).tickets[0])
      return store
    }

    it.each([
      ['', KILLED_TEXT],
      ['partial work', `partial work\n\n${KILLED_TEXT}`]
    ])('gets a run id, and keeps what it printed (%j) when killed', async (printed, savedOutput) => {
      const store = useProjectsStore()
      store.state = stateWithTicketIn('dev')
      let runDuringAgent: TicketAgentRun | undefined
      api.runTicketAgent.mockImplementation(async () => {
        runDuringAgent = storedRun(store)
        return { output: printed, succeeded: false, blocked: false, attempts: 1, killed: true }
      })

      await store.runTicketAgent(PROJECT_PATH, store.board(PROJECT_PATH).tickets[0], 'codex', 'prompt')

      const sentRunId = api.runTicketAgent.mock.calls[0][8]
      expect(sentRunId).toMatch(/^[0-9a-f-]{36}$/)
      expect(runDuringAgent).toMatchObject({ status: 'running', runId: sentRunId, appStartedAt: APP_STARTED_AT, sessionId: undefined })
      expect(storedRun(store)).toMatchObject({ status: 'interrupted', output: savedOutput })
      expect(store.board(PROJECT_PATH).tickets[0].laneId).toBe('dev')
      expect(store.error).toBeNull()
    })

    it('is ended by its run id and saved as interrupted, without offering Resume', async () => {
      api.stopHeadlessAgentRun.mockResolvedValue({ outcome: 'killed' })
      const store = await killWith({})
      expect(api.stopHeadlessAgentRun).toHaveBeenCalledWith(RUN_ID)
      expect(api.killTicketAgentRun).not.toHaveBeenCalled()
      expect(storedRun(store)).toMatchObject({ status: 'interrupted', output: KILLED_TEXT })
      expect(store.notice).toBe('Agent on #7 killed.')
    })

    it('stays running, without asking, when it started before the app last opened', async () => {
      const store = await killWith({ startedAt: '2026-01-01T00:00:00.000Z', appStartedAt: Date.parse('2025-12-31T00:00:00.000Z') })
      expect(api.stopHeadlessAgentRun).not.toHaveBeenCalled()
      expect(storedRun(store)).toMatchObject({ status: 'running' })
      expect(store.error).toBe(
        "Couldn't kill the agent on #7: it started before Phase999 was last opened, so its process is no longer tracked. The run is still marked running."
      )
    })

    it('stays running, without asking, when another running copy of the app started it', async () => {
      const store = await killWith({ appStartedAt: APP_STARTED_AT - 60_000 })
      expect(api.stopHeadlessAgentRun).not.toHaveBeenCalled()
      expect(storedRun(store)).toMatchObject({ status: 'running' })
      expect(store.error).toBe(
        "Couldn't kill the agent on #7: it was started from another running copy of Phase999, so kill it there. The run is still marked running."
      )
    })

    it('does not offer Resume once the run check finds it interrupted', async () => {
      const store = useProjectsStore()
      const state = stateWithTicketIn('dev')
      state.boards![PROJECT_PATH].tickets[0].agentRun = { ...codexRun, startedAt: '2026-01-01T00:00:00.000Z' }
      store.state = state
      await store.reconcileAgentRuns()
      expect(storedRun(store)).toMatchObject({
        status: 'interrupted',
        output: 'The agent ended before the run finished. Run starts it again.'
      })
    })

    it('stays running with the reason when it is on a remote machine', async () => {
      api.stopHeadlessAgentRun.mockResolvedValue({ outcome: 'failed', error: "Phase999 can't end Codex runs on box yet" })
      const store = await killWith({ host: 'box' })
      expect(storedRun(store)).toMatchObject({ status: 'running' })
      expect(store.error).toBe("Couldn't kill the agent on #7: Phase999 can't end Codex runs on box yet. The run is still marked running.")
    })
  })
})
