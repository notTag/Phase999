import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import {
  LEAD_ORCHESTRATOR_RUN_KEY,
  LOCAL_MACHINE,
  leadOrchestratorTabTitle,
  orchestratorTabTitle,
  type HeadlessOrchestratorRun
} from '@/shared/projectTypes'
import { TERMINAL_TARGETS } from '@/shared/openInTargets'
import { checkOpenSessions, checkTabsOfProjects } from '@/stores/openSessions'
import { useProjectsStore } from '@/stores/projects'
import { api } from '@/stores/projectsApiMock'
import { mockEntityWrites, openedInProject, PROJECT_PATH, stateWithTicketIn } from '@/stores/projectsStoreHarness'

vi.mock('@/services/phase999Api', async () => ({
  phase999Api: (await import('@/stores/projectsApiMock')).api
}))

const LEAD_TITLE = leadOrchestratorTabTitle(PROJECT_PATH)
const DEV_TITLE = orchestratorTabTitle({ name: 'In Development' }, PROJECT_PATH)

const openTabsIn = (openTerminalId: string, openTitles: string[]) =>
  api.terminalTabsAlive.mockImplementation(async (terminalId: string, titles: string[]) =>
    titles.map((title) => (terminalId === openTerminalId && openTitles.includes(title) ? 'alive' : 'unknown'))
  )

const runOf = (host?: string): HeadlessOrchestratorRun => ({
  agentId: 'claude-code',
  backgroundId: 'abc',
  sessionName: 'x',
  startedAt: 'then',
  at: 'then',
  status: 'running',
  output: '',
  host
})

const headlessLaunch = {
  headless: { agentId: 'claude-code', prompt: 'lead', sessionName: LEAD_TITLE, machine: LOCAL_MACHINE }
}
const tabLaunch = {
  tab: { title: LEAD_TITLE, command: 'lead' },
  terminalId: 'iterm2',
  machine: 'box',
  remotePaths: { box: '~/app' }
}

beforeEach(() => {
  vi.resetAllMocks()
  setActivePinia(createPinia())
  mockEntityWrites()
  api.saveProjectState.mockImplementation(async (state: unknown) => state)
  api.autoRunLane.mockImplementation(openedInProject)
  api.runningBackgroundAgents.mockResolvedValue([])
  openTabsIn('ghostty', [])
  useProjectsStore().state = stateWithTicketIn('dev')
})

describe('checkOpenSessions', () => {
  it('asks each terminal once and keeps the terminal that answered', async () => {
    openTabsIn('iterm2', [LEAD_TITLE, DEV_TITLE])
    const check = checkOpenSessions(useProjectsStore(), PROJECT_PATH)

    expect((await check.lead)?.tab).toEqual({ terminalId: 'iterm2', title: LEAD_TITLE })
    expect((await check.lanes).sessions).toMatchObject([{ name: 'In Development', tab: { terminalId: 'iterm2' } }])
    expect(await check.tickets).toEqual({ sessions: [], isIncomplete: false })
    expect(api.terminalTabsAlive).toHaveBeenCalledTimes(TERMINAL_TARGETS.length)
  })

  it('fails the Lead check and marks the lanes incomplete when a machine does not answer', async () => {
    openTabsIn('ghostty', [DEV_TITLE])
    api.runningBackgroundAgents.mockRejectedValue(new Error('timed out'))
    const store = useProjectsStore()
    await store.saveHeadlessOrchestratorRun(PROJECT_PATH, LEAD_ORCHESTRATOR_RUN_KEY, runOf('box'))
    await store.saveHeadlessOrchestratorRun(PROJECT_PATH, 'prd', runOf('box'))

    const check = checkOpenSessions(store, PROJECT_PATH)

    await expect(check.lead).rejects.toThrow('timed out')
    expect(await check.lanes).toMatchObject({ sessions: [{ name: 'In Development' }], isIncomplete: true })
  })

  it('keeps the lane check complete when only the Lead machine is silent', async () => {
    api.runningBackgroundAgents.mockRejectedValue(new Error('timed out'))
    const store = useProjectsStore()
    await store.saveHeadlessOrchestratorRun(PROJECT_PATH, LEAD_ORCHESTRATOR_RUN_KEY, runOf('box'))

    const check = checkOpenSessions(store, PROJECT_PATH)

    await expect(check.lead).rejects.toThrow('timed out')
    expect(await check.lanes).toEqual({ sessions: [], isIncomplete: false })
  })

  it("reports only the limited lane's failed headless check", async () => {
    api.runningBackgroundAgents.mockRejectedValue(new Error('timed out'))
    const store = useProjectsStore()
    await store.saveHeadlessOrchestratorRun(PROJECT_PATH, 'prd', runOf('box'))
    const lanesOf = (laneId: string) => checkOpenSessions(store, PROJECT_PATH, undefined, laneId).lanes

    expect(await lanesOf('dev')).toEqual({ sessions: [], isIncomplete: false })
    expect(api.runningBackgroundAgents).not.toHaveBeenCalled()
    expect(await lanesOf('prd')).toEqual({ sessions: [], isIncomplete: true })
  })

  it('never reports a stopped Lead or an empty list when a terminal does not list its tabs', async () => {
    api.terminalTabsAlive.mockRejectedValue(new Error('not listed'))
    const store = useProjectsStore()
    const check = checkOpenSessions(store, PROJECT_PATH)

    await expect(check.lead).rejects.toThrow('did not list its tabs')
    expect(await check.lanes).toEqual({ sessions: [], isIncomplete: true })
    expect(await check.tickets).toEqual({ sessions: [], isIncomplete: true })
    await expect(store.startLeadOrchestrator(PROJECT_PATH, tabLaunch)).rejects.toThrow('did not list its tabs')
    expect(api.autoRunLane).not.toHaveBeenCalled()
  })

  it('shows an open Lead tab without asking a silent machine', async () => {
    openTabsIn('ghostty', [LEAD_TITLE])
    api.runningBackgroundAgents.mockRejectedValue(new Error('timed out'))
    const store = useProjectsStore()
    await store.saveHeadlessOrchestratorRun(PROJECT_PATH, LEAD_ORCHESTRATOR_RUN_KEY, runOf('box'))

    expect((await checkOpenSessions(store, PROJECT_PATH).lead)?.tab).toEqual({ terminalId: 'ghostty', title: LEAD_TITLE })
  })
})

describe('checkTabsOfProjects', () => {
  it('asks each terminal once for every project and gives each project its own tabs', async () => {
    const otherPath = '/code/web'
    const otherDevTitle = orchestratorTabTitle({ name: 'In Development' }, otherPath)
    const store = useProjectsStore()
    store.state.boards = { ...store.state.boards, [otherPath]: structuredClone(stateWithTicketIn('dev').boards![PROJECT_PATH]) }
    openTabsIn('ghostty', [DEV_TITLE, otherDevTitle])

    const tabCheck = checkTabsOfProjects(store, [PROJECT_PATH, otherPath])
    const lanes = await checkOpenSessions(store, PROJECT_PATH, tabCheck).lanes
    const otherLanes = await checkOpenSessions(store, otherPath, tabCheck).lanes

    expect(lanes.sessions.map(({ tab }) => tab?.title)).toEqual([DEV_TITLE])
    expect(otherLanes.sessions.map(({ tab }) => tab?.title)).toEqual([otherDevTitle])
    expect(api.terminalTabsAlive).toHaveBeenCalledTimes(TERMINAL_TARGETS.length)
  })
})

describe('startLeadOrchestrator', () => {
  it('opens only the Lead tab, on the chosen machine', async () => {
    const store = useProjectsStore()
    const session = await store.startLeadOrchestrator(PROJECT_PATH, tabLaunch)

    expect(api.autoRunLane).toHaveBeenCalledExactlyOnceWith(
      PROJECT_PATH, 'iterm2', [], false, undefined, 'box', { box: '~/app' }, tabLaunch.tab, {}
    )
    expect(session.tab).toEqual({ terminalId: 'iterm2', title: LEAD_TITLE })
    expect(store.notice).toBe('Lead orchestrator started.')
  })

  it('follows the saved Lead window choice', async () => {
    const store = useProjectsStore()
    await store.saveBoardPreferences(PROJECT_PATH, { ...store.boardPreferences(PROJECT_PATH), sessionWindows: { leadSeparate: true } })
    await store.startLeadOrchestrator(PROJECT_PATH, tabLaunch)
    expect(api.autoRunLane.mock.calls[0][8]).toEqual({ leadSeparate: true })
  })

  it('starts a headless Lead and records its run', async () => {
    api.startBackgroundAgent.mockResolvedValue({ started: true, backgroundId: 'abc', output: '' })
    const store = useProjectsStore()
    const session = await store.startLeadOrchestrator(PROJECT_PATH, headlessLaunch)

    expect(session.tab).toBeUndefined()
    expect(store.headlessOrchestratorRun(PROJECT_PATH, LEAD_ORCHESTRATOR_RUN_KEY)?.status).toBe('running')
  })

  it('launches nothing when one is already running', async () => {
    openTabsIn('ghostty', [LEAD_TITLE])
    const store = useProjectsStore()
    const session = await store.startLeadOrchestrator(PROJECT_PATH, tabLaunch)

    expect(api.autoRunLane).not.toHaveBeenCalled()
    expect(session.tab?.terminalId).toBe('ghostty')
  })

  it('starts one Lead when asked twice at once, and can start again after a failure', async () => {
    const store = useProjectsStore()
    api.autoRunLane.mockRejectedValueOnce(new Error('no terminal'))
    const both = await Promise.allSettled([
      store.startLeadOrchestrator(PROJECT_PATH, tabLaunch),
      store.startLeadOrchestrator(PROJECT_PATH, tabLaunch)
    ])
    expect(both.map(({ status }) => status)).toEqual(['rejected', 'rejected'])
    expect(api.autoRunLane).toHaveBeenCalledTimes(1)

    await store.startLeadOrchestrator(PROJECT_PATH, tabLaunch)
    expect(api.autoRunLane).toHaveBeenCalledTimes(2)
  })

  it('launches nothing when the running check fails', async () => {
    api.runningBackgroundAgents.mockRejectedValue(new Error('timed out'))
    const store = useProjectsStore()
    await store.saveHeadlessOrchestratorRun(PROJECT_PATH, LEAD_ORCHESTRATOR_RUN_KEY, runOf('box'))

    await expect(store.startLeadOrchestrator(PROJECT_PATH, tabLaunch)).rejects.toThrow('timed out')
    expect(api.autoRunLane).not.toHaveBeenCalled()
  })
})
