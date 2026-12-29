// @vitest-environment happy-dom
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { computed, ref } from 'vue'
import { phase999Api } from '@/services/phase999Api'
import type { BoardAutoRunDefaults } from '@/shared/autoRun'
import type { OpenSession } from '@/shared/openSessions'
import type { LeadOrchestratorSettings } from '@/shared/projectTypes'
import { useMachinesStore } from '@/stores/machines'
import { checkOpenSessions, type SessionList } from '@/stores/openSessions'
import OpenTabModal from './OpenTabModal.vue'

vi.mock('@/stores/openSessions', () => ({ checkOpenSessions: vi.fn() }))

const autoRunDefaults = ref<BoardAutoRunDefaults>({})
const leadSettings = ref<LeadOrchestratorSettings>({})
const startLeadOrchestrator = vi.fn()
const store = {
  refresh: async () => undefined,
  board: () => ({ leadOrchestratorSettings: leadSettings.value }),
  headlessOrchestratorRun: () => ({ host: 'mac-mini', status: 'running' }),
  readLeadMarkdownContext: async () => undefined,
  lanesWithAgentFileText: async () => [],
  startLeadOrchestrator,
  error: null as string | null
}

vi.mock('./boardContext', () => ({
  useBoardContext: () => ({
    store,
    projectPath: computed(() => '/code/app'),
    laneName: (laneId: string) => (laneId === 'dev' ? 'In Development' : laneId),
    agents: computed(() => [
      { id: 'claude-code', name: 'Claude Code', command: 'claude', modelArgs: ['--model'], sessionNameArgs: ['--name'], backgroundArgs: ['--bg'], backgroundStopArgs: ['stop'], backgroundListArgs: ['agents'] },
      { id: 'codex', name: 'Codex', command: 'codex' }
    ]),
    autoRunDefaults,
    openInStore: { selectedId: 'ghostty' },
    orchestratorContextFor: (terminal: { id: string; label: string }) => ({
      projectPath: '/code/app',
      lanes: [],
      terminalId: terminal.id,
      terminalLabel: terminal.label,
      appDefaultPrompt: ''
    })
  })
}))

const NOTHING: SessionList = { sessions: [], isIncomplete: false }
const ticketSession: OpenSession = {
  key: 't1',
  name: 'Add it',
  ticketNumber: 7,
  laneName: 'Dev',
  tab: { terminalId: 'ghostty', title: '7-Dev' }
}
const leadTabSession: OpenSession = { key: 'lead', name: 'Running', tab: { terminalId: 'ghostty', title: 'LEAD' } }

const mountModal = async ({ lead = Promise.resolve(undefined), lanes = NOTHING, tickets = NOTHING, laneId }: {
  lead?: Promise<OpenSession | undefined>
  lanes?: SessionList
  tickets?: SessionList
  laneId?: string
} = {}) => {
  vi.mocked(checkOpenSessions).mockReturnValue({ lead, lanes: Promise.resolve(lanes), tickets: Promise.resolve(tickets) })
  const modal = mount(OpenTabModal, { props: { laneId }, attachTo: document.body })
  await flushPromises()
  return modal
}
const section = (modal: VueWrapper, index: number) => modal.findAll('.open-tab-list')[index]
const runButton = (modal: VueWrapper) => section(modal, 0).get('button')

describe('OpenTabModal', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    startLeadOrchestrator.mockReset()
    setActivePinia(createPinia())
    useMachinesStore().settings = { machines: [], sshConfigPath: '', configHosts: ['mac-mini'], remoteRepoPaths: {} }
    autoRunDefaults.value = {}
    leadSettings.value = {}
    document.body.innerHTML = ''
  })

  it('opens at once, checking, with focus on Close', () => {
    const pending = new Promise<never>(() => undefined)
    vi.mocked(checkOpenSessions).mockReturnValue({ lead: pending, lanes: pending, tickets: pending })
    const modal = mount(OpenTabModal, { attachTo: document.body })
    expect(modal.findAll('.open-tab-empty').map((message) => message.text())).toEqual(['Checking…', 'Checking…', 'Checking…'])
    expect(document.activeElement).toBe(modal.get('[aria-label="Close"]').element)
  })

  it('covers the whole project when no lane is given', async () => {
    const modal = await mountModal({ lanes: { sessions: [leadTabSession], isIncomplete: false } })
    expect(modal.get('h2').text()).toBe('Open Tab')
    expect(section(modal, 1).get('h3').text()).toBe('Lane orchestrators1')
    expect(vi.mocked(checkOpenSessions).mock.lastCall?.[3]).toBeUndefined()
  })

  it('names the lane it is limited to and asks only for that lane', async () => {
    const modal = await mountModal({ laneId: 'dev', lanes: { sessions: [leadTabSession], isIncomplete: false } })
    expect(modal.get('h2').text()).toBe('Open Tab: In Development')
    expect(modal.get('h2').attributes('title')).toBe('Open Tab: In Development')
    expect(section(modal, 1).get('h3').text()).toBe('Lane orchestrator')
    expect(vi.mocked(checkOpenSessions).mock.lastCall?.[3]).toBe('dev')
  })

  it('says None active for empty lists', async () => {
    const modal = await mountModal()
    expect(modal.findAll('.open-tab-empty').map((message) => message.text())).toEqual(['None active', 'None active'])
  })

  it('never says None active when a check failed', async () => {
    const modal = await mountModal({ lanes: { sessions: [], isIncomplete: true } })
    expect(section(modal, 1).text()).toContain("Couldn't check. Reopen this window to try again.")
  })

  it('keeps the rows it found beside the failed-check message', async () => {
    const modal = await mountModal({ lanes: { sessions: [{ ...leadTabSession, name: 'Dev' }], isIncomplete: true } })
    expect(section(modal, 1).findAll('button')).toHaveLength(1)
    expect(section(modal, 1).text()).toContain("Couldn't check.")
  })

  it('focuses the tab and closes', async () => {
    const focusTerminalTab = vi.spyOn(phase999Api, 'focusTerminalTab').mockResolvedValue('focused')
    const modal = await mountModal({ tickets: { sessions: [ticketSession], isIncomplete: false } })
    const row = section(modal, 2).get('button')
    expect(row.text()).toContain('#7')
    expect(row.text()).toContain('Dev')
    await row.trigger('click')
    await flushPromises()
    expect(focusTerminalTab).toHaveBeenCalledWith('ghostty', '7-Dev')
    expect(modal.emitted('close')).toHaveLength(1)
  })

  it('stays open with the reason on the row when the tab is gone', async () => {
    vi.spyOn(phase999Api, 'focusTerminalTab').mockResolvedValue('not-found')
    const modal = await mountModal({ tickets: { sessions: [ticketSession], isIncomplete: false } })
    await section(modal, 2).get('button').trigger('click')
    await flushPromises()
    expect(section(modal, 2).get('[role="alert"]').text()).toBe('That tab is no longer open.')
    expect(modal.emitted('close')).toBeUndefined()
  })

  it('labels a headless session and gives it no action', async () => {
    const headless = { ...ticketSession, tab: undefined, machineRef: 'mac-mini' }
    const modal = await mountModal({ tickets: { sessions: [headless], isIncomplete: false } })
    expect(section(modal, 2).find('button').exists()).toBe(false)
    expect(section(modal, 2).findAll('.open-tab-pill').map((pill) => pill.text())).toEqual(['headless', 'mac-mini'])
  })

  it('offers no Run when the Lead check failed', async () => {
    const modal = await mountModal({ lead: Promise.reject(new Error('timed out')) })
    expect(section(modal, 0).find('button').exists()).toBe(false)
    expect(section(modal, 0).text()).toContain("mac-mini didn't answer, so the Lead may already be running there.")
  })

  it('runs the Lead with its own settings on the board defaults, then shows it running', async () => {
    autoRunDefaults.value = { agentId: 'codex', terminalId: 'iterm2' }
    leadSettings.value = { orchestratorAgentId: 'claude-code', orchestratorModel: 'opus' }
    startLeadOrchestrator.mockResolvedValue(leadTabSession)
    const modal = await mountModal()
    await runButton(modal).trigger('click')
    expect(runButton(modal).text()).toBe('Starting…')
    expect(runButton(modal).attributes('disabled')).toBeDefined()
    await flushPromises()
    const [, launch] = startLeadOrchestrator.mock.calls[0]
    expect(launch).toMatchObject({ terminalId: 'iterm2' })
    expect(launch.tab.command).toMatch(/^claude .*opus/s)
    expect(section(modal, 0).text()).toContain('Running')
  })

  it('starts once on a double click', async () => {
    startLeadOrchestrator.mockResolvedValue(leadTabSession)
    const modal = await mountModal()
    const button = runButton(modal).element as HTMLButtonElement
    button.click()
    button.click()
    await flushPromises()
    expect(startLeadOrchestrator).toHaveBeenCalledOnce()
    expect(section(modal, 0).find('[role="alert"]').exists()).toBe(false)
  })

  it('shows why a start failed and offers Run again', async () => {
    startLeadOrchestrator.mockRejectedValue(new Error('claude was not found'))
    const modal = await mountModal()
    await runButton(modal).trigger('click')
    await flushPromises()
    expect(section(modal, 0).get('[role="alert"]').text()).toBe("Couldn't start the Lead: claude was not found")
    expect(runButton(modal).attributes('disabled')).toBeUndefined()
  })

  it('reports a failed start on the board when the modal was closed meanwhile', async () => {
    let failStart = (_error: Error) => undefined as void
    startLeadOrchestrator.mockReturnValue(new Promise((_resolve, reject) => (failStart = reject)))
    const modal = await mountModal()
    await runButton(modal).trigger('click')
    await flushPromises()
    modal.unmount()
    failStart(new Error('box did not answer'))
    await flushPromises()
    expect(store.error).toBe("Couldn't start the Lead: box did not answer")
  })

  it('disables Run, with the reason, when a headless agent cannot be messaged', async () => {
    autoRunDefaults.value = { agentId: 'codex', terminalId: 'headless' }
    const modal = await mountModal()
    const button = runButton(modal)
    const reasonId = button.attributes('aria-describedby')
    expect(button.attributes('disabled')).toBeDefined()
    expect(modal.get(`[id="${reasonId}"]`).text()).toContain("Codex can't be messaged there")
  })
})
