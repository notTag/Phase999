// @vitest-environment happy-dom
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { computed, ref } from 'vue'
import { isHeldEnterIgnored } from '@/heldEnterHarness'
import { phase999Api } from '@/services/phase999Api'
import type { BoardAutoRunDefaults } from '@/shared/autoRun'
import type { OpenSession } from '@/shared/openSessions'
import type { LeadOrchestratorSettings } from '@/shared/projectTypes'
import { useMachinesStore } from '@/stores/machines'
import { closeSession, type SessionClose } from '@/stores/closeSession'
import { checkOpenSessions, type SessionList } from '@/stores/openSessions'
import OpenTabModal from './OpenTabModal.vue'

vi.mock('@/stores/openSessions', () => ({ checkOpenSessions: vi.fn() }))
vi.mock('@/stores/closeSession', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/stores/closeSession')>()),
  closeSession: vi.fn()
}))

const autoRunDefaults = ref<BoardAutoRunDefaults>({})
const leadSettings = ref<LeadOrchestratorSettings>({})
const RUNNING_TICKET = {
  id: 't1',
  laneId: 'dev',
  agentRun: {
    status: 'running',
    startedAt: 'then',
    laneId: 'dev',
    agentId: 'claude-code',
    sessionId: '3b241101-e2bb-4255-8caf-4136c566a962'
  }
}
const boardTickets = ref([RUNNING_TICKET])
const startLeadOrchestrator = vi.fn()
const ticketTrackerProblem = vi.fn(async (_notStarted: string): Promise<string | undefined> => undefined)
const store = {
  state: {},
  refresh: async () => undefined,
  board: () => ({ leadOrchestratorSettings: leadSettings.value, tickets: boardTickets.value }),
  headlessOrchestratorRun: () => ({ host: 'mac-mini', status: 'running' }),
  readLeadMarkdownContext: async () => undefined,
  lanesWithAgentFileText: async () => [],
  startLeadOrchestrator,
  ticketTrackerProblem,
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
const PATH = '/code/app'
const ticketSession: OpenSession = {
  key: 't1',
  owner: { kind: 'ticket', projectPath: PATH, ticketId: 't1', ticketNumber: 7, runStartedAt: 'then' },
  name: 'Add it',
  ticketNumber: 7,
  laneName: 'Dev',
  tab: { terminalId: 'ghostty', title: '7-Dev' }
}
const leadTabSession: OpenSession = { key: 'lead', owner: { kind: 'lead', projectPath: PATH }, name: 'Running', tab: { terminalId: 'ghostty', title: 'LEAD' } }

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
    expect(modal.get('h2').text()).toBe('Active Sessions')
    expect(section(modal, 1).get('h3').text()).toBe('Lane orchestrators1')
    expect(vi.mocked(checkOpenSessions).mock.lastCall?.[3]).toBeUndefined()
  })

  it('names the lane it is limited to and asks only for that lane', async () => {
    const modal = await mountModal({ laneId: 'dev', lanes: { sessions: [leadTabSession], isIncomplete: false } })
    expect(modal.get('h2').text()).toBe('Active Sessions: In Development')
    expect(modal.get('h2').attributes('title')).toBe('Active Sessions: In Development')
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
    expect(section(modal, 1).findAll('.open-tab-row')).toHaveLength(1)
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
    expect(section(modal, 2).find('button.open-tab-row').exists()).toBe(false)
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

  it('starts no Lead while the ticket tracker is unknown (#342)', async () => {
    ticketTrackerProblem.mockImplementationOnce(async (notStarted) => `${notStarted} not started: no answer`)
    const modal = await mountModal()
    await runButton(modal).trigger('click')
    await flushPromises()
    expect(section(modal, 0).get('[role="alert"]').text()).toBe('Lead orchestrator not started: no answer')
    expect(startLeadOrchestrator).not.toHaveBeenCalled()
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

  describe('closing an agent', () => {
    const secondTicket: OpenSession = {
      ...ticketSession,
      key: 't2',
      name: 'Next',
      ticketNumber: 8,
      owner: { kind: 'ticket', projectPath: PATH, ticketId: 't2', ticketNumber: 8, runStartedAt: 'then' },
      tab: { terminalId: 'ghostty', title: '8-Dev' }
    }
    const laneSession: OpenSession = {
      key: 'tab:dev',
      name: 'Dev',
      owner: { kind: 'lane', projectPath: PATH, laneId: 'dev', laneName: 'Dev' },
      tab: { terminalId: 'ghostty', title: 'DEV' }
    }
    const listOf = (...sessions: OpenSession[]): SessionList => ({ sessions, isIncomplete: false })
    const closeButtons = (modal: VueWrapper, index: number) => section(modal, index).findAll<HTMLElement>('.open-tab-close')
    const dialog = (modal: VueWrapper) => modal.get('[role="alertdialog"]')
    const press = async (button: { element: HTMLElement; trigger: (event: string) => Promise<void> }) => {
      button.element.focus()
      await button.trigger('click')
    }
    const confirm = (modal: VueWrapper) => dialog(modal).get('.danger').trigger('click')
    const holdClose = () => {
      let settle = (_result: SessionClose) => undefined as void
      vi.mocked(closeSession).mockReturnValueOnce(new Promise((resolve) => (settle = resolve)))
      return (result: SessionClose) => settle(result)
    }

    beforeEach(() => {
      vi.mocked(closeSession).mockReset()
      boardTickets.value = [RUNNING_TICKET]
      store.error = null
    })

    it('asks first, naming the agent, and never goes to the tab', async () => {
      const focusTerminalTab = vi.spyOn(phase999Api, 'focusTerminalTab')
      const modal = await mountModal({ tickets: listOf(ticketSession) })
      const [closeButton] = closeButtons(modal, 2)
      expect(closeButton.attributes('aria-label')).toBe('Close agent on #7')
      await press(closeButton)
      expect(dialog(modal).get('#close-agent-question').text()).toBe('Close the agent on #7?')
      expect(dialog(modal).get('.field-hint').text()).toBe(
        "Ends this ticket's agent session and closes its tab. The run is saved as interrupted; Resume stays available."
      )
      expect(document.activeElement?.textContent).toBe('Cancel')
      expect(focusTerminalTab).not.toHaveBeenCalled()
      expect(closeSession).not.toHaveBeenCalled()
    })

    it('does not promise Resume for a run that has no session id', async () => {
      boardTickets.value = [{ ...RUNNING_TICKET, agentRun: { ...RUNNING_TICKET.agentRun, sessionId: '' } }]
      const modal = await mountModal({ tickets: listOf(ticketSession) })
      await press(closeButtons(modal, 2)[0])
      expect(dialog(modal).get('.field-hint').text()).toContain("it can't be resumed")
    })

    it('asks nothing for a ticket started again since it was listed, and shows why it stays', async () => {
      boardTickets.value = [{ ...RUNNING_TICKET, agentRun: { ...RUNNING_TICKET.agentRun, startedAt: 'later' } }]
      vi.mocked(closeSession).mockResolvedValue({ closed: false, message: 'Started again.' })
      const modal = await mountModal({ tickets: listOf(ticketSession) })
      await press(closeButtons(modal, 2)[0])
      await flushPromises()
      expect(modal.find('[role="alertdialog"]').exists()).toBe(false)
      expect(section(modal, 2).get('[role="alert"]').text()).toBe('Started again.')
    })

    it.each([
      [{ lanes: listOf(laneSession) }, 1, 'Close the Dev orchestrator?', 'Close orchestrator'],
      [{ lead: Promise.resolve(leadTabSession) }, 0, 'Close the Lead orchestrator?', 'Close orchestrator'],
      [{ tickets: listOf(secondTicket) }, 2, 'Close the tab of the agent on #8?', 'Close tab'],
      [{ tickets: listOf({ ...ticketSession, tab: undefined }) }, 2, 'End the agent on #7?', 'End agent'],
      [
        { lanes: listOf({ ...laneSession, tab: undefined, machineRef: 'mac-mini' }) },
        1,
        'End the Dev orchestrator on mac-mini?',
        'End orchestrator'
      ]
    ])('words the question for each kind of row %#', async (lists, index, question, action) => {
      const modal = await mountModal(lists)
      await press(closeButtons(modal, index)[0])
      expect(dialog(modal).get('#close-agent-question').text()).toBe(question)
      expect(dialog(modal).get('.danger').text()).toBe(action)
      const mentionsTab = dialog(modal).get('.field-hint').text().includes('tab')
      if (action.startsWith('End')) expect(mentionsTab).toBe(false)
    })

    it('Escape closes only the confirmation and puts focus back on ×', async () => {
      const modal = await mountModal({ tickets: listOf(ticketSession) })
      await press(closeButtons(modal, 2)[0])
      const { closeConfirmOnEscape } = modal.vm as unknown as { closeConfirmOnEscape: () => boolean }
      expect(closeConfirmOnEscape()).toBe(true)
      await flushPromises()
      expect(modal.find('[role="alertdialog"]').exists()).toBe(false)
      expect(document.activeElement).toBe(closeButtons(modal, 2)[0].element)
      expect(closeConfirmOnEscape()).toBe(false)
      expect(modal.emitted('close')).toBeUndefined()
    })

    it('ignores a held Enter on × after Cancel (#459)', async () => {
      const modal = await mountModal({ tickets: listOf(ticketSession) })
      await press(closeButtons(modal, 2)[0])
      await dialog(modal).get('button').trigger('click')
      expect(modal.find('[role="alertdialog"]').exists()).toBe(false)
      expect(document.activeElement).toBe(closeButtons(modal, 2)[0].element)
      expect(isHeldEnterIgnored(document.activeElement!)).toBe(true)
    })

    it('shows the row closing, keeps others usable, then removes it and moves focus on', async () => {
      const settle = holdClose()
      const modal = await mountModal({ tickets: listOf(ticketSession, secondTicket) })
      await press(closeButtons(modal, 2)[0])
      await confirm(modal)
      const [closingRow, otherRow] = section(modal, 2).findAll('li')
      expect(closingRow.text()).toContain('Closing…')
      expect(closingRow.get('.open-tab-row').attributes('disabled')).toBeDefined()
      expect(closingRow.get('.open-tab-close').attributes()).toMatchObject({ 'aria-disabled': 'true', 'aria-label': 'Closing agent on #7' })
      expect(otherRow.get('.open-tab-row').attributes('disabled')).toBeUndefined()
      await closingRow.get('.open-tab-close').trigger('click')
      expect(modal.find('[role="alertdialog"]').exists()).toBe(false)

      settle({ closed: true })
      await flushPromises()
      expect(section(modal, 2).get('h3').text()).toBe('Ticket tabs1')
      expect(document.activeElement).toBe(closeButtons(modal, 2)[0].element)
      expect(modal.emitted('close')).toBeUndefined()
    })

    it('leaves focus alone when it moved elsewhere meanwhile', async () => {
      const settle = holdClose()
      const modal = await mountModal({ tickets: listOf(ticketSession, secondTicket) })
      await press(closeButtons(modal, 2)[0])
      await confirm(modal)
      const closeModalButton = modal.get<HTMLElement>('.open-tab-header button').element
      closeModalButton.focus()
      settle({ closed: true })
      await flushPromises()
      expect(document.activeElement).toBe(closeModalButton)
    })

    it('shows Not running with focus on Run once the Lead is closed, and None active for the last ticket', async () => {
      vi.mocked(closeSession).mockResolvedValue({ closed: true })
      const modal = await mountModal({ lead: Promise.resolve(leadTabSession), tickets: listOf(ticketSession) })
      await press(closeButtons(modal, 2)[0])
      await confirm(modal)
      await flushPromises()
      expect(section(modal, 2).text()).toContain('None active')
      expect(document.activeElement).toBe(modal.get('.open-tab-header button').element)
      await press(closeButtons(modal, 0)[0])
      await confirm(modal)
      await flushPromises()
      expect(section(modal, 0).text()).toContain('Not running')
      expect(document.activeElement).toBe(runButton(modal).element)
    })

    it('keeps each reason under its own row and out of the app banner', async () => {
      vi.mocked(closeSession).mockResolvedValue({ closed: false, message: 'Nope.' })
      const modal = await mountModal({ lanes: listOf(laneSession), tickets: listOf(ticketSession) })
      for (const index of [1, 2]) {
        await press(closeButtons(modal, index)[0])
        await confirm(modal)
        await flushPromises()
      }
      expect(section(modal, 1).get('[role="alert"]').text()).toBe('Nope.')
      expect(section(modal, 2).get('[role="alert"]').text()).toBe('Nope.')
      expect(document.activeElement).toBe(closeButtons(modal, 2)[0].element)
      expect(store.error).toBeNull()
    })

    it('retries a tab that stayed open without asking again', async () => {
      vi.mocked(closeSession).mockResolvedValueOnce({ closed: false, message: 'Still open.', endedTabReference: 'tab-1' })
      vi.mocked(closeSession).mockResolvedValueOnce({ closed: true })
      const modal = await mountModal({ tickets: listOf(ticketSession) })
      await press(closeButtons(modal, 2)[0])
      await confirm(modal)
      await flushPromises()
      expect(closeButtons(modal, 2)[0].attributes('aria-label')).toBe('Close tab of the agent on #7')
      await press(closeButtons(modal, 2)[0])
      await flushPromises()
      expect(vi.mocked(closeSession).mock.lastCall?.[2]).toBe('tab-1')
      expect(section(modal, 2).text()).toContain('None active')
    })

    it('reports a failed close on the board when the modal was closed meanwhile', async () => {
      const settle = holdClose()
      const modal = await mountModal({ tickets: listOf(ticketSession) })
      await press(closeButtons(modal, 2)[0])
      await confirm(modal)
      modal.unmount()
      settle({ closed: false, message: 'Nope.' })
      await flushPromises()
      expect(store.error).toBe('Close agent on #7: Nope.')
    })
  })
})
