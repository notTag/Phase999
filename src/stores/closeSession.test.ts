import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { OpenSession } from '@/shared/openSessions'
import { LEAD_ORCHESTRATOR_RUN_KEY, type TicketAgentRun } from '@/shared/projectTypes'
import { canResumeOnceClosed, closeSession } from '@/stores/closeSession'
import { useMachinesStore } from '@/stores/machines'
import { useProjectsStore } from '@/stores/projects'
import { api } from '@/stores/projectsApiMock'
import { mockEntityWrites, PROJECT_PATH, stateWithTicketIn } from '@/stores/projectsStoreHarness'

vi.mock('@/services/phase999Api', async () => ({
  phase999Api: (await import('@/stores/projectsApiMock')).api
}))

const SESSION_ID = '3b241101-e2bb-4255-8caf-4136c566a962'
const STARTED_AT = '2026-01-01T00:00:00.000Z'
const RUN_WITHOUT_SESSION = { mode: 'headless', agentId: 'codex', sessionId: undefined, runId: '5d0c1c1e-3f0e-4f5b-9a65-1f6f1f0f0a01', appStartedAt: Date.parse('2025-12-31T00:00:00.000Z') } as const
const TAB = { terminalId: 'ghostty', title: '7-Dev' }
const TAB_MISSING = "Couldn't find that tab. It may be closed, or the agent renamed it."

const setUp = (run: Partial<TicketAgentRun> = {}) => {
  const store = useProjectsStore()
  const state = stateWithTicketIn('dev')
  state.boards![PROJECT_PATH].tickets[0].agentRun = {
    at: STARTED_AT,
    startedAt: STARTED_AT,
    laneId: 'dev',
    output: '',
    status: 'running',
    mode: 'terminal',
    sessionId: SESSION_ID,
    ...run
  }
  store.state = state
  const ticket = () => store.board(PROJECT_PATH).tickets[0]
  const session: OpenSession = {
    key: 't',
    name: 'Ticket',
    owner: { kind: 'ticket', projectPath: PROJECT_PATH, ticketId: ticket().id, ticketNumber: 7, runStartedAt: STARTED_AT },
    tab: TAB
  }
  return { store, session, ticket }
}
const laneSession: OpenSession = {
  key: 'tab:dev',
  name: 'Dev',
  owner: { kind: 'lane', projectPath: PROJECT_PATH, laneId: 'dev', laneName: 'Dev' },
  tab: TAB
}
const headlessRun = {
  agentId: 'claude-code',
  backgroundId: 'abc',
  sessionName: 'x',
  startedAt: 'then',
  at: 'then',
  status: 'running' as const,
  output: ''
}

beforeEach(() => {
  setActivePinia(createPinia())
  vi.resetAllMocks()
  mockEntityWrites()
  api.saveProjectState.mockImplementation(async (state: unknown) => state)
  useMachinesStore().settings = { machines: [], sshConfigPath: '', configHosts: ['mac-mini'], remoteRepoPaths: {} }
  api.findTerminalTab.mockResolvedValue({ outcome: 'found', reference: 'tab-1' })
  api.closeTerminalTab.mockResolvedValue({ outcome: 'closed' })
  api.killTicketAgentRun.mockResolvedValue({ outcome: 'killed' })
  api.stopBackgroundAgent.mockResolvedValue({ stopped: true, output: '' })
  api.appStartedAt.mockResolvedValue('2025-12-31T00:00:00.000Z')
  api.terminalTabsAlive.mockResolvedValue(['unknown'])
})

describe('closeSession', () => {
  it('finds the tab, ends the session, then closes that tab and saves the run as interrupted', async () => {
    const { store, session, ticket } = setUp({ host: 'mac-mini' })
    const laneId = ticket().laneId
    expect(await closeSession(store, session)).toEqual({ closed: true })
    expect(api.killTicketAgentRun).toHaveBeenCalledWith(PROJECT_PATH, SESSION_ID, { machine: 'mac-mini' })
    expect(api.closeTerminalTab).toHaveBeenCalledWith('ghostty', '7-Dev', 'tab-1', false)
    const order = [api.findTerminalTab, api.killTicketAgentRun, api.closeTerminalTab].map((call) => call.mock.invocationCallOrder[0])
    expect(order).toEqual([...order].sort((first, second) => first - second))
    expect(ticket()).toMatchObject({ laneId, agentRun: { status: 'interrupted', sessionId: SESSION_ID } })
  })

  it('ends a run without a session id through its tab', async () => {
    const { store, session, ticket } = setUp({ sessionId: undefined })
    expect(await closeSession(store, session)).toEqual({ closed: true })
    expect(api.killTicketAgentRun).not.toHaveBeenCalled()
    expect(ticket().agentRun?.status).toBe('interrupted')
  })

  it('only closes the tab when the listed run is over', async () => {
    const { store, session, ticket } = setUp({ status: 'succeeded', output: 'done' })
    const runBefore = JSON.parse(JSON.stringify(ticket().agentRun))
    expect(await closeSession(store, session)).toEqual({ closed: true })
    expect(api.killTicketAgentRun).not.toHaveBeenCalled()
    expect(ticket().agentRun).toEqual(runBefore)
  })

  it.each([TAB, undefined])('touches nothing when the ticket was started again since it was listed (tab %j)', async (tab) => {
    const { store, session, ticket } = setUp({ startedAt: '2026-02-02T00:00:00.000Z' })
    expect(await closeSession(store, { ...session, tab })).toMatchObject({
      closed: false,
      message: expect.stringContaining('started again')
    })
    expect(api.killTicketAgentRun).not.toHaveBeenCalled()
    expect(api.closeTerminalTab).not.toHaveBeenCalled()
    expect(ticket().agentRun?.status).toBe('running')
  })

  it('says a headless run without a session id cannot be ended, without offering a retry', async () => {
    const { store, session, ticket } = setUp({ mode: 'headless', sessionId: undefined })
    const result = await closeSession(store, { ...session, tab: undefined })
    expect(result).toMatchObject({ closed: false, message: expect.stringContaining('without a session id') })
    expect(result).toMatchObject({ message: expect.not.stringContaining('Press ×') })
    expect(ticket().agentRun?.status).toBe('running')
  })

  it('ends a headless run that has only a run id', async () => {
    api.stopHeadlessAgentRun.mockResolvedValue({ outcome: 'killed' })
    const { store, session, ticket } = setUp(RUN_WITHOUT_SESSION)
    expect(await closeSession(store, { ...session, tab: undefined })).toEqual({ closed: true })
    expect(ticket().agentRun?.status).toBe('interrupted')
  })

  it('gives the real reason when a run with only a run id is on a remote machine', async () => {
    api.stopHeadlessAgentRun.mockResolvedValue({ outcome: 'failed', error: "Phase999 can't end Codex runs on mac-mini yet" })
    const { store, session, ticket } = setUp({ ...RUN_WITHOUT_SESSION, host: 'mac-mini' })
    const result = await closeSession(store, { ...session, tab: undefined, machineRef: 'mac-mini' })
    const message = "Couldn't end this agent: Phase999 can't end Codex runs on mac-mini yet. Press × to try again."
    expect(result).toEqual({ closed: false, message })
    expect(ticket().agentRun?.status).toBe('running')
  })

  it.each([
    [{ agentId: 'claude-code' }, true],
    [{ agentId: 'claude-code', sessionId: undefined }, false],
    [{ agentId: 'claude-code', laneId: 'review' }, false],
    [{ agentId: 'claude-code', status: 'succeeded' as const }, false]
  ])('knows whether a run can be resumed once closed: %j', (run, isResumable) => {
    const { store, session } = setUp(run)
    expect(canResumeOnceClosed(store, session)).toBe(isResumable)
  })

  it.each([
    ['ambiguous', 'More than one Ghostty tab has this name, so nothing was closed. Close the right one by hand.'],
    ['split-panes', "This tab has split panes that Phase999 didn't open, so nothing was closed. Close it by hand."]
  ])('touches nothing when the tab is %s', async (outcome, message) => {
    api.findTerminalTab.mockResolvedValue({ outcome })
    const { store, session, ticket } = setUp()
    expect(await closeSession(store, session)).toEqual({ closed: false, message })
    expect(api.killTicketAgentRun).not.toHaveBeenCalled()
    expect(api.closeTerminalTab).not.toHaveBeenCalled()
    expect(ticket().agentRun?.status).toBe('running')
  })

  it.each([
    [
      { outcome: 'failed', isStillRunning: true, error: 'process 1 still running' },
      "Couldn't end this agent: it's still running. Its tab was left open. Press × to try again."
    ],
    [
      { outcome: 'failed', error: 'ssh timed out' },
      "mac-mini didn't answer, so the agent wasn't ended. Its tab was left open. Check that machine, then press × to try again."
    ]
  ])('leaves the tab open and the app banner empty when the kill says %j', async (kill, message) => {
    api.killTicketAgentRun.mockResolvedValue(kill)
    const { store, session, ticket } = setUp({ host: 'mac-mini' })
    expect(await closeSession(store, { ...session, machineRef: 'mac-mini' })).toEqual({ closed: false, message })
    expect(api.closeTerminalTab).not.toHaveBeenCalled()
    expect(ticket().agentRun?.status).toBe('running')
    expect(store.error).toBeNull()
  })

  it('still ends the session when the tab is already gone', async () => {
    api.findTerminalTab.mockResolvedValue({ outcome: 'not-found' })
    const { store, session } = setUp()
    expect(await closeSession(store, session)).toEqual({ closed: true })
    expect(api.killTicketAgentRun).toHaveBeenCalled()
  })

  it('does not claim a renamed iTerm2 tab is closed', async () => {
    api.findTerminalTab.mockResolvedValue({ outcome: 'not-found' })
    const { store } = setUp()
    const itermSession = { ...laneSession, tab: { ...TAB, terminalId: 'iterm2' } }
    expect(await closeSession(store, itermSession)).toEqual({ closed: false, message: TAB_MISSING })
    api.terminalTabsAlive.mockResolvedValue(['gone'])
    expect(await closeSession(store, itermSession)).toEqual({ closed: true })
  })

  it('keeps the row of a Ghostty tab that is still listed by name but was not found by its title override', async () => {
    api.findTerminalTab.mockResolvedValue({ outcome: 'not-found' })
    const { store } = setUp()
    api.terminalTabsAlive.mockResolvedValue(['alive'])
    expect(await closeSession(store, laneSession)).toEqual({ closed: false, message: TAB_MISSING })
    api.terminalTabsAlive.mockResolvedValue(['unknown'])
    expect(await closeSession(store, laneSession)).toEqual({ closed: true })
  })

  it.each([
    ['alive', async () => ['abc'], true],
    ['stopped', async () => [], false],
    ['unknown because its machine is silent', async () => Promise.reject(new Error('timed out')), true]
  ])('after closing the Lead tab, reports a headless Lead that is %s', async (_state, runningIds, isLeft) => {
    api.runningBackgroundAgents.mockImplementation(runningIds)
    const { store } = setUp()
    await store.saveHeadlessOrchestratorRun(PROJECT_PATH, LEAD_ORCHESTRATOR_RUN_KEY, headlessRun)
    const leadSession: OpenSession = { key: 'lead', name: 'Running', owner: { kind: 'lead', projectPath: PROJECT_PATH }, tab: TAB }
    const result = await closeSession(store, leadSession)
    expect(result).toMatchObject({ closed: true })
    expect('leadStillRunning' in result && result.leadStillRunning !== undefined).toBe(isLeft)
  })

  it('hands back the tab so a retry skips the search', async () => {
    api.closeTerminalTab.mockResolvedValue({ outcome: 'needs-accessibility' })
    const { store, session, ticket } = setUp()
    const result = await closeSession(store, session)
    expect(result).toMatchObject({ closed: false, endedTabReference: 'tab-1', message: expect.stringContaining('Accessibility') })
    expect(ticket().agentRun?.status).toBe('interrupted')
    api.closeTerminalTab.mockResolvedValue({ outcome: 'closed' })
    expect(await closeSession(store, session, 'tab-1')).toEqual({ closed: true })
    expect(api.closeTerminalTab).toHaveBeenLastCalledWith('ghostty', '7-Dev', 'tab-1', true)
    expect(api.findTerminalTab).toHaveBeenCalledOnce()
    expect(api.killTicketAgentRun).toHaveBeenCalledOnce()
  })

  it.each([
    ['in-use', 'The agent has ended, but something else is running in its tab, so the tab was left open. Close it by hand.'],
    ['still-open', 'The agent has ended, but its tab is still open. Press × to close the tab, or close it by hand.']
  ])('says the agent ended when its tab is %s', async (outcome, message) => {
    api.closeTerminalTab.mockResolvedValue({ outcome })
    const { store, session, ticket } = setUp()
    expect(await closeSession(store, session)).toEqual({ closed: false, message, endedTabReference: 'tab-1' })
    expect(ticket().agentRun?.status).toBe('interrupted')
  })

  it.each([
    [{ isStillRunning: true }, "it's still running"],
    [{ error: 'kill: not permitted.' }, 'kill: not permitted']
  ])('keeps the run when the tab could not end its agent: %j', async (close, reason) => {
    api.closeTerminalTab.mockResolvedValue({ outcome: 'not-ended', ...close })
    const { store, session, ticket } = setUp({ sessionId: undefined })
    expect(await closeSession(store, session)).toEqual({
      closed: false,
      message: `Couldn't end this agent: ${reason}. Its tab was left open. Press × to try again.`
    })
    expect(ticket().agentRun?.status).toBe('running')
  })

  it('says why when the terminal cannot be asked', async () => {
    api.findTerminalTab.mockRejectedValue(new Error("Error invoking remote method 'terminal:find-tab': Error: osascript timed out"))
    const { store, session, ticket } = setUp()
    expect(await closeSession(store, session)).toEqual({ closed: false, message: "Couldn't close this agent: osascript timed out" })
    expect(ticket().agentRun?.status).toBe('running')
  })

  it('closes a lane tab without stopping the headless orchestrator of that lane, and the reverse', async () => {
    const { store } = setUp()
    await store.saveHeadlessOrchestratorRun(PROJECT_PATH, 'dev', headlessRun)
    expect(await closeSession(store, laneSession)).toEqual({ closed: true })
    expect(api.stopBackgroundAgent).not.toHaveBeenCalled()
    expect(store.headlessOrchestratorRun(PROJECT_PATH, 'dev')?.status).toBe('running')
    api.closeTerminalTab.mockClear()
    expect(await closeSession(store, { ...laneSession, tab: undefined })).toEqual({ closed: true })
    expect(api.closeTerminalTab).not.toHaveBeenCalled()
    expect(store.headlessOrchestratorRun(PROJECT_PATH, 'dev')?.status).toBe('stopped')
  })

  it('names a silent machine for a headless orchestrator, without mentioning a tab', async () => {
    api.stopBackgroundAgent.mockRejectedValue(new Error('timed out'))
    const { store } = setUp()
    await store.saveHeadlessOrchestratorRun(PROJECT_PATH, 'dev', { ...headlessRun, host: 'mac-mini' })
    expect(await closeSession(store, { ...laneSession, tab: undefined, machineRef: 'mac-mini' })).toEqual({
      closed: false,
      message: "mac-mini didn't answer, so the agent wasn't ended. Check that machine, then press × to try again."
    })
    expect(store.error).toBeNull()
  })

  it('ends a headless ticket run without looking for a tab', async () => {
    const { store, session, ticket } = setUp({ mode: 'headless' })
    expect(await closeSession(store, { ...session, tab: undefined })).toEqual({ closed: true })
    expect(api.findTerminalTab).not.toHaveBeenCalled()
    expect(ticket().agentRun?.status).toBe('interrupted')
  })
})
