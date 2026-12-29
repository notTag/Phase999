// @vitest-environment happy-dom
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import DashboardOpenTabModal from '@/components/DashboardOpenTabModal.vue'
import { TERMINAL_TARGETS } from '@/shared/openInTargets'
import {
  LEAD_ORCHESTRATOR_RUN_KEY,
  leadOrchestratorTabTitle,
  orchestratorTabTitle,
  type HeadlessOrchestratorRun
} from '@/shared/projectTypes'
import { useProjectsStore } from '@/stores/projects'
import { api } from '@/stores/projectsApiMock'
import { mockEntityWrites, PROJECT_PATH, stateWithTicketIn } from '@/stores/projectsStoreHarness'

const focusTerminalTab = vi.hoisted(() => vi.fn())
vi.mock('@/services/phase999Api', async () => {
  const { api: apiMock } = await import('@/stores/projectsApiMock')
  return { phase999Api: Object.assign(apiMock, { focusTerminalTab }) }
})

const WEB_PATH = '/code/web'
const APP = { path: PROJECT_PATH, name: 'app' }
const WEB = { path: WEB_PATH, name: 'clients/web' }
const CHECK_FAILED = "Couldn't check. Reopen this window to try again."

const devTitleOf = (path: string) => orchestratorTabTitle({ name: 'In Development' }, path)

const openTabs = (openTitles: string[]) =>
  api.terminalTabsAlive.mockImplementation(async (terminalId: string, titles: string[]) =>
    titles.map((title) => (terminalId === 'ghostty' && openTitles.includes(title) ? 'alive' : 'unknown'))
  )

const headlessRun: HeadlessOrchestratorRun = {
  agentId: 'claude-code',
  backgroundId: 'abc',
  sessionName: 'x',
  startedAt: 'then',
  at: 'then',
  status: 'running',
  output: '',
  host: 'box'
}

const mountModal = async (projects = [APP, WEB]) => {
  const modal = mount(DashboardOpenTabModal, { props: { projects }, attachTo: document.body })
  await flushPromises()
  return modal
}
type Modal = Awaited<ReturnType<typeof mountModal>>
const headings = (modal: Modal) => modal.findAll('.open-tab-project').map((heading) => heading.text())
const group = (modal: Modal, name: string) => modal.get(`.open-tab-list[aria-label="${name}"]`)

beforeEach(() => {
  vi.clearAllMocks()
  document.body.innerHTML = ''
  setActivePinia(createPinia())
  mockEntityWrites()
  api.refreshProjectState.mockResolvedValue(null)
  api.saveProjectState.mockImplementation(async (state: unknown) => state)
  api.runningBackgroundAgents.mockResolvedValue([])
  openTabs([])
  const state = stateWithTicketIn('dev')
  const webBoard = structuredClone(state.boards![PROJECT_PATH])
  webBoard.tickets[0].id = 'ticket-web'
  useProjectsStore().state = { ...state, boards: { ...state.boards, [WEB_PATH]: webBoard } }
})

describe('DashboardOpenTabModal', () => {
  it('groups tabs by project in the given order and asks each terminal once', async () => {
    openTabs([devTitleOf(PROJECT_PATH), leadOrchestratorTabTitle(PROJECT_PATH), devTitleOf(WEB_PATH)])
    const modal = await mountModal([WEB, APP])

    expect(headings(modal)).toEqual(['clients/web1', 'app2'])
    const appRows = group(modal, 'app').findAll('.open-tab-row')
    expect(appRows.map((row) => row.get('.open-tab-name').text())).toEqual(['Lead orchestrator', 'In Development'])
    expect(appRows[1].get('.open-tab-lane').text()).toBe('Lane orchestrator')
    expect(api.terminalTabsAlive).toHaveBeenCalledTimes(TERMINAL_TARGETS.length)
  })

  it('leaves out projects without sessions', async () => {
    openTabs([devTitleOf(WEB_PATH)])
    expect(headings(await mountModal())).toEqual(['clients/web1'])
  })

  it('shows one Checking line until the terminals answer', async () => {
    api.terminalTabsAlive.mockReturnValue(new Promise(() => undefined))
    const modal = await mountModal()
    expect(modal.get('.open-tab-lists').text()).toBe('Checking…')
  })

  it('says None active when nothing is open', async () => {
    expect((await mountModal()).get('.open-tab-lists').text()).toBe('None active')
  })

  it('says None active without asking a terminal when no project is shown', async () => {
    expect((await mountModal([])).get('.open-tab-lists').text()).toBe('None active')
    expect(api.terminalTabsAlive).not.toHaveBeenCalled()
  })

  it('shows a terminal failure once and keeps the rows it found', async () => {
    const foundTitle = devTitleOf(PROJECT_PATH)
    api.terminalTabsAlive.mockImplementation(async (terminalId: string, titles: string[]) => {
      if (terminalId !== 'ghostty') throw new Error('not listed')
      return titles.map((title) => (title === foundTitle ? 'alive' : 'unknown'))
    })
    const modal = await mountModal()
    expect(modal.findAll('[role="alert"]').map((alert) => alert.text())).toEqual([CHECK_FAILED])
    expect(headings(modal)).toEqual(['app1'])
  })

  it('never says None active when a terminal failed and nothing was found', async () => {
    api.terminalTabsAlive.mockRejectedValue(new Error('not listed'))
    const modal = await mountModal()
    expect(modal.get('.open-tab-failure').text()).toBe(CHECK_FAILED)
    expect(modal.get('.open-tab-lists').text()).toBe('')
  })

  it('holds the place of a project whose machine is slow, then shows its failure', async () => {
    let failCheck = (_error: Error) => undefined as void
    api.runningBackgroundAgents.mockReturnValue(new Promise((_resolve, reject) => (failCheck = reject)))
    openTabs([devTitleOf(PROJECT_PATH), devTitleOf(WEB_PATH)])
    await useProjectsStore().saveHeadlessOrchestratorRun(PROJECT_PATH, 'prd', headlessRun)
    const modal = await mountModal()

    expect(group(modal, 'app').get('[role="status"]').text()).toBe('Checking…')
    expect(group(modal, 'app').findAll('.open-tab-row')).toHaveLength(1)
    expect(group(modal, 'clients/web').find('[role="status"]').exists()).toBe(false)

    failCheck(new Error('timed out'))
    await flushPromises()
    expect(group(modal, 'app').get('[role="alert"]').text()).toBe(CHECK_FAILED)
    expect(group(modal, 'app').findAll('.open-tab-row')).toHaveLength(1)
    expect(group(modal, 'clients/web').find('[role="alert"]').exists()).toBe(false)
  })

  it('shows a silent machine even when its project has no rows', async () => {
    api.runningBackgroundAgents.mockRejectedValue(new Error('timed out'))
    await useProjectsStore().saveHeadlessOrchestratorRun(PROJECT_PATH, LEAD_ORCHESTRATOR_RUN_KEY, headlessRun)
    const modal = await mountModal()
    expect(headings(modal)).toEqual(['app'])
    expect(group(modal, 'app').text()).toContain(CHECK_FAILED)
  })

  it('labels a headless Lead and gives it no action', async () => {
    api.runningBackgroundAgents.mockResolvedValue(['abc'])
    await useProjectsStore().saveHeadlessOrchestratorRun(PROJECT_PATH, LEAD_ORCHESTRATOR_RUN_KEY, headlessRun)
    const app = group(await mountModal(), 'app')
    expect(app.find('button.open-tab-row').exists()).toBe(false)
    expect(app.get('.open-tab-name').text()).toBe('Lead orchestrator')
    expect(app.get('.open-tab-pill').text()).toBe('headless')
  })

  it('checks a remote machine at its saved repo path, before any board has loaded the machines', async () => {
    api.listMachines.mockResolvedValueOnce({
      machines: [],
      sshConfigPath: '',
      configHosts: ['box'],
      remoteRepoPaths: { [PROJECT_PATH]: { box: '~/repo' } }
    })
    api.runningBackgroundAgents.mockResolvedValue(['abc'])
    await useProjectsStore().saveHeadlessOrchestratorRun(PROJECT_PATH, LEAD_ORCHESTRATOR_RUN_KEY, headlessRun)
    const app = group(await mountModal(), 'app')
    expect(api.runningBackgroundAgents).toHaveBeenCalledWith(PROJECT_PATH, 'claude-code', { machine: 'box', remotePath: '~/repo' })
    expect(app.findAll('.open-tab-pill').map((pill) => pill.text())).toEqual(['headless', 'box'])
  })

  it('shows a missing tab only under the clicked row when projects share a lane', async () => {
    focusTerminalTab.mockResolvedValue('not-found')
    openTabs([devTitleOf(PROJECT_PATH), devTitleOf(WEB_PATH)])
    const modal = await mountModal()
    await group(modal, 'clients/web').get('button').trigger('click')
    await flushPromises()
    expect(group(modal, 'clients/web').get('[role="alert"]').text()).toBe('That tab is no longer open.')
    expect(group(modal, 'app').find('[role="alert"]').exists()).toBe(false)
    expect(modal.emitted('close')).toBeUndefined()
  })

  it('focuses the tab and closes', async () => {
    focusTerminalTab.mockResolvedValue('focused')
    openTabs([devTitleOf(WEB_PATH)])
    const modal = await mountModal()
    await group(modal, 'clients/web').get('button').trigger('click')
    await flushPromises()
    expect(focusTerminalTab).toHaveBeenCalledWith('ghostty', devTitleOf(WEB_PATH))
    expect(modal.emitted('close')).toHaveLength(1)
  })

  it('closes only the row of its own project when two projects share a lane, and names that project', async () => {
    api.findTerminalTab.mockResolvedValue({ outcome: 'found', reference: 'tab-1' })
    api.closeTerminalTab.mockResolvedValue({ outcome: 'closed' })
    openTabs([devTitleOf(PROJECT_PATH), devTitleOf(WEB_PATH)])
    const modal = await mountModal()
    await group(modal, 'clients/web').get('.open-tab-close').trigger('click')
    expect(modal.get('#close-agent-question').text()).toBe('Close the In Development orchestrator in clients/web?')
    await modal.get('[role="alertdialog"] .danger').trigger('click')
    await flushPromises()
    expect(api.closeTerminalTab).toHaveBeenCalledWith('ghostty', devTitleOf(WEB_PATH), 'tab-1', false)
    expect(headings(modal)).toEqual(['app1'])
    expect(modal.emitted('close')).toBeUndefined()
  })

  const closeOnlyRow = async (modal: Modal) => {
    const closeButton = group(modal, 'app').get<HTMLElement>('.open-tab-close')
    closeButton.element.focus()
    await closeButton.trigger('click')
    await modal.get('[role="alertdialog"] .danger').trigger('click')
    await flushPromises()
  }

  it('moves focus to the modal Close button when the last row of a project goes away', async () => {
    api.findTerminalTab.mockResolvedValue({ outcome: 'found', reference: 'tab-1' })
    api.closeTerminalTab.mockResolvedValue({ outcome: 'closed' })
    openTabs([devTitleOf(PROJECT_PATH)])
    const modal = await mountModal([APP])
    await closeOnlyRow(modal)
    expect(headings(modal)).toEqual([])
    expect(document.activeElement).toBe(modal.get('.open-tab-header button').element)
  })

  it('shows the headless Lead that is still running once the Lead tab is closed', async () => {
    api.findTerminalTab.mockResolvedValue({ outcome: 'found', reference: 'tab-1' })
    api.closeTerminalTab.mockResolvedValue({ outcome: 'closed' })
    api.runningBackgroundAgents.mockResolvedValue(['abc'])
    openTabs([leadOrchestratorTabTitle(PROJECT_PATH)])
    await useProjectsStore().saveHeadlessOrchestratorRun(PROJECT_PATH, LEAD_ORCHESTRATOR_RUN_KEY, headlessRun)
    const modal = await mountModal([APP])
    await closeOnlyRow(modal)
    expect(group(modal, 'app').get('.open-tab-name').text()).toBe('Lead orchestrator')
    expect(group(modal, 'app').get('.open-tab-pill').text()).toBe('headless')
  })
})
