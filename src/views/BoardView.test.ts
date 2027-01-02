// @vitest-environment happy-dom
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useRoute } from 'vue-router'
import AutoRunConfirmModal from '@/components/board/AutoRunConfirmModal.vue'
import LaneContextMenu from '@/components/board/LaneContextMenu.vue'
import NewTicketModal from '@/components/board/NewTicketModal.vue'
import TicketModal from '@/components/board/TicketModal.vue'
import TicketCard from '@/components/TicketCard.vue'
import OpenTabModal from '@/components/board/OpenTabModal.vue'
import QuestionsModal from '@/components/board/QuestionsModal.vue'
import TrashModal from '@/components/board/TrashModal.vue'
import { isHeldEnterIgnored } from '@/heldEnterHarness'
import { phase999Api } from '@/services/phase999Api'
import { HEADLESS_AUTO_RUN_ID } from '@/shared/autoRun'
import { autoRunKey, launchKey } from '@/shared/launchProblem'
import { UNASSIGNED_LANE_ID, type BoardPreferencesUpdate } from '@/shared/projectTypes'
import { failEverySave } from '@/stores/failingSaves'
import { useProjectsStore } from '@/stores/projects'
import { PROJECT_PATH, stateWithTicketIn } from '@/stores/projectsStoreHarness'
import BoardView from './BoardView.vue'

const push = vi.hoisted(() => vi.fn())
vi.mock('vue-router', async () => {
  const { reactive } = await import('vue')
  const route = reactive({ params: { projectPath: encodeURIComponent('/code/app') }, query: {} })
  return { useRoute: () => route, useRouter: () => ({ push, replace: vi.fn() }) }
})

const mountBoard = async (stubs: Record<string, boolean> = {}) => {
  const board = mount(BoardView, {
    attachTo: document.body,
    global: { stubs: { AutoRunConfirmModal: true, OpenTabModal: true, NewTicketModal: true, UiSettingsPanel: true, OpenInPicker: true, WorkflowPicker: true, ...stubs } }
  })
  await flushPromises()
  return board
}
type Board = Awaited<ReturnType<typeof mountBoard>>
const laneButton = (board: Board, laneId: string) => board.get(`[data-lane-id="${laneId}"] .lane-open-tab-button`)
const headerButton = (board: Board) => board.findAll('button').find((button) => button.text().endsWith('Active Sessions'))!

let mounted: Board

beforeEach(() => {
  setActivePinia(createPinia())
  const store = useProjectsStore()
  vi.spyOn(store, 'load').mockResolvedValue(undefined)
  vi.spyOn(store, 'openOnDefaultWorkflow').mockResolvedValue(true)
  store.loaded = true
  store.state = stateWithTicketIn('dev')
  vi.spyOn(phase999Api, 'canFocusTerminalTab').mockReturnValue(true)
})

afterEach(() => {
  mounted.unmount()
  vi.restoreAllMocks()
})

describe('Trash (#357)', () => {
  const trashButton = () => mounted.get('.board-trash')
  const pressEscape = async () => {
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }))
    await flushPromises()
  }

  it.each(['Graph view', 'Swimlane view', 'Launch queue'])('opens from the header in the %s and takes focus back', async (viewLabel) => {
    vi.spyOn(phase999Api, 'listTrash').mockResolvedValue([])
    mounted = await mountBoard()
    await mounted.get(`[aria-label="${viewLabel}"]`).trigger('click')
    await trashButton().trigger('click')
    await flushPromises()
    expect(mounted.find('.trash-modal').exists()).toBe(true)
    await pressEscape()
    expect(mounted.find('.trash-modal').exists()).toBe(false)
    expect(document.activeElement).toBe(trashButton().element)
  })

  it('opens on a board with no lanes or tickets', async () => {
    vi.spyOn(phase999Api, 'listTrash').mockResolvedValue([])
    const board = useProjectsStore().state.boards![PROJECT_PATH]
    board.lanes = []
    board.tickets = []
    mounted = await mountBoard()
    await trashButton().trigger('click')
    await flushPromises()
    expect(mounted.find('.trash-modal').exists()).toBe(true)
  })

  it('shows only an icon, directly left of Settings', async () => {
    mounted = await mountBoard()
    expect(trashButton().text()).toBe('')
    expect(trashButton().attributes('aria-label')).toBe('Trash')
    expect(trashButton().attributes('title')).toBe('See and restore deleted tickets')
    expect(trashButton().element.nextElementSibling).toBe(mounted.get('.titlebar [aria-label="Settings"]').element)
    expect(mounted.find('.board-filters .board-trash').exists()).toBe(false)
  })

  it('closes the confirm before the dialog on Escape', async () => {
    const trashedTicket = { id: 't3', number: 3, title: 'Gone', laneId: 'dev', laneName: 'In Development', deletedAt: '2026-12-30T10:00:00.000Z' }
    vi.spyOn(phase999Api, 'listTrash').mockResolvedValue([trashedTicket])
    mounted = await mountBoard()
    await trashButton().trigger('click')
    await flushPromises()
    await mounted.get('.trash-footer button').trigger('click')
    expect(mounted.find('[role="alertdialog"]').exists()).toBe(true)
    await pressEscape()
    expect(mounted.find('[role="alertdialog"]').exists()).toBe(false)
    expect(mounted.find('.trash-modal').exists()).toBe(true)
    await pressEscape()
    expect(mounted.find('.trash-modal').exists()).toBe(false)
    expect(document.activeElement).toBe(trashButton().element)
  })

  it('says in the delete confirm that the ticket can be restored', async () => {
    mounted = await mountBoard()
    mounted.getComponent(TicketCard).vm.$emit('open', 'ticket-1')
    await flushPromises()
    await mounted.get('[aria-label="Delete ticket"]').trigger('click')
    expect(mounted.get('[role="alertdialog"]').text()).toContain('It goes to the trash. You can restore it from there.')
  })
})

describe('#470 board menus', () => {
  const createButton = () => mounted.get<HTMLButtonElement>('button[aria-label="Create"]')
  const workflowButton = () => mounted.get<HTMLButtonElement>('.workflow-picker .filter-trigger')
  const menuItem = (label: string) => mounted.findAll<HTMLButtonElement>('[data-menu-item]').find((item) => item.text() === label)!
  const openMenu = async (button: { trigger: (event: string) => Promise<void> }) => {
    await button.trigger('click')
    await flushPromises()
  }
  const lockWorkflow = () => {
    const board = useProjectsStore().state.boards![PROJECT_PATH]
    board.workflows = [{ id: 'default', name: 'Dev Flow', lanes: board.lanes, locked: true }]
    board.activeWorkflowId = 'default'
  }

  it.each([
    ['+', createButton],
    ['workflow', workflowButton]
  ])('closes only the %s menu on Escape and stays on the board', async (_name, button) => {
    push.mockClear()
    mounted = await mountBoard({ WorkflowPicker: false })
    await openMenu(button())
    expect(button().attributes('aria-expanded')).toBe('true')
    document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
    await flushPromises()
    expect(button().attributes('aria-expanded')).toBe('false')
    expect(document.activeElement).toBe(button().element)
    expect(push).not.toHaveBeenCalled()
  })

  it('creates a ticket from the + menu', async () => {
    mounted = await mountBoard()
    await openMenu(createButton())
    await menuItem('Create Ticket').trigger('click')
    expect(mounted.findComponent(NewTicketModal).exists()).toBe(true)
    expect(mounted.find('.add-menu-popover').exists()).toBe(false)
  })

  it('disables only Create Lane on a locked workflow, and says why', async () => {
    lockWorkflow()
    mounted = await mountBoard()
    await openMenu(createButton())
    const createLane = menuItem('Create Lane')
    expect(createLane.element.disabled).toBe(true)
    expect(menuItem('Create Ticket').element.disabled).toBe(false)
    const reason = mounted.get('.add-menu-reason')
    expect(reason.text()).toBe(createLane.attributes('title'))
    expect(reason.attributes('id')).toBe(createLane.attributes('aria-describedby'))
  })
})

describe('lane right-click menu', () => {
  const hideFromMenu = async (laneId: string) => {
    await mounted.get(`[data-lane-id="${laneId}"] .lane-heading`).trigger('contextmenu')
    mounted.getComponent(LaneContextMenu).vm.$emit('hide')
    await flushPromises()
  }

  it('keeps a lane hidden when Hide is chosen twice before the first save lands (#377)', async () => {
    const store = useProjectsStore()
    const queuedUpdates: BoardPreferencesUpdate[] = []
    vi.spyOn(store, 'saveBoardPreferences').mockImplementation(async (_projectPath, update) => {
      queuedUpdates.push(update)
      return true
    })
    mounted = await mountBoard()

    await hideFromMenu('dev')
    await hideFromMenu('dev')

    expect(queuedUpdates).toHaveLength(2)
    const preferencesAfterBoth = queuedUpdates.reduce((current, update) => update(current), store.boardPreferences(PROJECT_PATH))
    expect(preferencesAfterBoth.hiddenLaneIds).toEqual(['no-workflow', 'dev'])
  })
})

describe('Lane Active Sessions button', () => {
  it('sits directly left of Auto Run on every lane and names the lane', async () => {
    mounted = await mountBoard()
    const laneIds = mounted.findAll('.lane').map((lane) => lane.attributes('data-lane-id'))
    expect(laneIds).toEqual([UNASSIGNED_LANE_ID, 'idea', 'prd', 'dev'])
    for (const autoRunButton of mounted.findAll('.auto-run-button')) {
      expect(autoRunButton.element.previousElementSibling?.classList).toContain('lane-open-tab-button')
    }
    expect(laneButton(mounted, 'dev').attributes('aria-label')).toBe('Active sessions in In Development')
    expect(laneButton(mounted, 'dev').attributes('title')).toBe("See and jump to this lane's running agent tabs")
  })

  it('is hidden where terminal tabs cannot be focused', async () => {
    vi.mocked(phase999Api.canFocusTerminalTab).mockReturnValue(false)
    mounted = await mountBoard()
    expect(mounted.findAll('.auto-run-button')).toHaveLength(4)
    expect(mounted.find('.lane-open-tab-button').exists()).toBe(false)
  })

  it('opens the modal for its lane and takes focus back on close', async () => {
    mounted = await mountBoard()
    await laneButton(mounted, 'prd').trigger('click')
    const modal = mounted.getComponent(OpenTabModal)
    expect(modal.props('laneId')).toBe('prd')
    modal.vm.$emit('close')
    await flushPromises()
    expect(mounted.findComponent(OpenTabModal).exists()).toBe(false)
    expect(document.activeElement).toBe(laneButton(mounted, 'prd').element)
  })

  it('leaves the header button on the whole project, even after a lane was opened', async () => {
    mounted = await mountBoard()
    await laneButton(mounted, 'prd').trigger('click')
    mounted.getComponent(OpenTabModal).vm.$emit('close')
    await flushPromises()
    await headerButton(mounted).trigger('click')
    const modal = mounted.getComponent(OpenTabModal)
    expect(modal.props('laneId')).toBeUndefined()
    modal.vm.$emit('close')
    await flushPromises()
    expect(document.activeElement).toBe(headerButton(mounted).element)
  })

  it('gives focus to the header button when the lane is gone on close', async () => {
    mounted = await mountBoard()
    await laneButton(mounted, 'prd').trigger('click')
    const { lanes } = useProjectsStore().state.boards![PROJECT_PATH]
    lanes.splice(1, 1)
    await flushPromises()
    mounted.getComponent(OpenTabModal).vm.$emit('close')
    await flushPromises()
    expect(document.activeElement).toBe(headerButton(mounted).element)
  })

  it('does not start a new ticket on a double click', async () => {
    mounted = await mountBoard()
    await laneButton(mounted, 'dev').trigger('dblclick')
    expect(mounted.findComponent(NewTicketModal).exists()).toBe(false)
    await mounted.get('[data-lane-id="dev"] .lane-heading').trigger('dblclick')
    expect(mounted.findComponent(NewTicketModal).exists()).toBe(true)
  })
})

describe('Auto Run while the ticket tracker is unknown (#342)', () => {
  const REASON = 'not started: could not check where this app stores its tickets: no handler'

  const confirmAutoRun = async (laneId: string, terminalId: string) => {
    const store = useProjectsStore()
    vi.spyOn(phase999Api, 'getTicketTracker').mockRejectedValue(new Error('no handler'))
    const terminalLaunch = vi.spyOn(store, 'autoRunLane').mockResolvedValue(true)
    const headlessLaunch = vi.spyOn(store, 'autoRunLaneHeadless').mockResolvedValue(true)
    mounted = await mountBoard()
    await mounted.get(`[data-lane-id="${laneId}"] .auto-run-button`).trigger('click')
    const picks = { agentId: 'claude-code', model: '', terminalId, machine: '', orchestratorMachine: '', changedSessionWindows: {} }
    mounted.getComponent(AutoRunConfirmModal).vm.$emit('confirm', picks as never)
    await flushPromises()
    return { store, launches: [...terminalLaunch.mock.calls, ...headlessLaunch.mock.calls] }
  }

  it('starts no ticket agent and says why', async () => {
    const { store, launches } = await confirmAutoRun('dev', 'ghostty')
    expect(store.error).toBe(`Agent ${REASON}`)
    expect(launches).toEqual([])
  })

  it.each([
    ['ghostty', 'Orchestrator'],
    [HEADLESS_AUTO_RUN_ID, 'Headless orchestrator']
  ])('starts no lone orchestrator in %s', async (terminalId, label) => {
    useProjectsStore().state.boards![PROJECT_PATH].tickets = []
    const { store, launches } = await confirmAutoRun('dev', terminalId)
    expect(store.error).toBe(`${label} ${REASON}`)
    expect(launches).toEqual([])
  })
})

describe('Auto Run and the start queue (#403)', () => {
  const picks = { agentId: 'claude-code', model: '', terminalId: 'ghostty', machine: '', orchestratorMachine: '', changedSessionWindows: {} }
  const waitingTicket = { id: 'ticket-2', number: 8 }

  const openBoard = async () => {
    const store = useProjectsStore()
    const board = store.state.boards![PROJECT_PATH]
    board.tickets.push({ ...board.tickets[0], ...waitingTicket })
    store.waitingToStart = {
      [launchKey(waitingTicket.id, 'dev')]: { ticketId: waitingTicket.id, laneId: 'dev', projectPath: PROJECT_PATH }
    }
    vi.spyOn(phase999Api, 'getTicketTracker').mockResolvedValue({} as never)
    const launch = vi.spyOn(store, 'autoRunLane').mockResolvedValue(true)
    const headlessLaunch = vi.spyOn(store, 'autoRunLaneHeadless').mockResolvedValue(true)
    const leaveToRun = vi.spyOn(store, 'leaveStartQueueToRun').mockResolvedValue(true)
    mounted = await mountBoard()
    return { store, launch, headlessLaunch, leaveToRun }
  }
  const confirm = async (terminalId = picks.terminalId) => {
    mounted.getComponent(AutoRunConfirmModal).vm.$emit('confirm', { ...picks, terminalId } as never)
    await flushPromises()
  }

  const runWaitingTicket = async () => {
    const waitingCard = mounted.findAllComponents(TicketCard).find((card) => card.props('ticket').id === waitingTicket.id)!
    waitingCard.vm.$emit('open', waitingTicket.id)
    await flushPromises()
    mounted.getComponent(TicketModal).vm.$emit('autoRun', waitingCard.props('ticket'))
    await flushPromises()
  }

  it('queues a lane run and leaves waiting tickets out', async () => {
    const { launch, leaveToRun } = await openBoard()
    await mounted.get('[data-lane-id="dev"] .auto-run-button').trigger('click')
    expect(mounted.getComponent(AutoRunConfirmModal).props('startsNow')).toBe(false)
    await confirm()
    const [launchArguments] = launch.mock.calls
    expect(launchArguments[4].map(({ ticket }) => ticket.number)).toEqual([7])
    expect(launchArguments[4][0].rebuiltFor).toBeTypeOf('function')
    expect(launchArguments.at(-1)).toEqual({})
    expect(leaveToRun).not.toHaveBeenCalled()
  })

  it.each(['ghostty', HEADLESS_AUTO_RUN_ID])('#451: puts answers nobody picked up in the prompt, read again at its turn, in %s', async (terminalId) => {
    const { launch, headlessLaunch } = await openBoard()
    const answered = {
      id: 'question', projectPath: PROJECT_PATH, ticketId: 'ticket-1', ticketNumber: 7, asker: 'ticket-agent', question: 'Which one?',
      outlivesLane: true, state: 'answered', answer: 'At launch', askedAt: '', answeredAt: ''
    } as const
    const listQuestions = vi.spyOn(phase999Api, 'listQuestions').mockResolvedValue([answered])
    await mounted.get('[data-lane-id="dev"] .auto-run-button').trigger('click')
    await confirm(terminalId)
    const [entry] = terminalId === HEADLESS_AUTO_RUN_ID ? headlessLaunch.mock.calls[0][4] : launch.mock.calls[0][4]
    expect(entry.ticket.id).toBe(answered.ticketId)
    expect(JSON.stringify(entry)).toContain('> At launch')
    listQuestions.mockResolvedValue([{ ...answered, answer: 'At its turn' }])
    const rebuilt = JSON.stringify(await entry.rebuiltFor!(entry.ticket))
    expect(rebuilt).toContain('> At its turn')
    expect(rebuilt).not.toContain('> At launch')
  })

  it('queues a headless lane run, but not ▶ Run on one ticket (#436)', async () => {
    const { headlessLaunch } = await openBoard()
    await mounted.get('[data-lane-id="dev"] .auto-run-button').trigger('click')
    await confirm(HEADLESS_AUTO_RUN_ID)
    const [laneLaunch] = headlessLaunch.mock.calls
    expect(laneLaunch[4].map(({ ticket }) => ticket.number)).toEqual([7])
    expect(laneLaunch[4][0].rebuiltFor).toBeTypeOf('function')
    expect(laneLaunch.at(-1)).toBe(true)
    await runWaitingTicket()
    await confirm(HEADLESS_AUTO_RUN_ID)
    expect(headlessLaunch.mock.calls[1].at(-1)).toBe(false)
  })

  describe.each(['ghostty', HEADLESS_AUTO_RUN_ID])('#437 the claim on the lane, in %s', (terminalId) => {
    const BUSY = 'In Development is still starting other agents, so nothing was started. Run it again in a moment.'
    const runKey = autoRunKey(PROJECT_PATH, 'dev')
    const clickLaneRun = () => mounted.get('[data-lane-id="dev"] .auto-run-button').trigger('click')
    const checkTicket = (ticketId: string) =>
      mounted.get(`[data-ticket-id="${ticketId}"]`).trigger('click', { metaKey: true })
    const isChecked = (ticketId: string) =>
      mounted.findAllComponents(TicketCard).find((card) => card.props('ticket').id === ticketId)!.props('selected')
    const openClaimBoard = async () => {
      const opened = await openBoard()
      const endWait = vi.spyOn(opened.store, 'endWaitForRun').mockResolvedValue(true)
      const startDeferred = vi.spyOn(opened.store, 'startDeferredHandoffs')
      const launches = () => [...opened.launch.mock.calls, ...opened.headlessLaunch.mock.calls]
      return { ...opened, endWait, startDeferred, launches }
    }
    const holdAgentFile = (store: ReturnType<typeof useProjectsStore>) => {
      let release = () => {}
      const held = new Promise<undefined>((resolve) => (release = () => resolve(undefined)))
      vi.spyOn(store, 'readLaneMarkdownContext').mockReturnValue(held)
      return release
    }

    it('refuses one ticket and keeps its wait, queue place and checkmark', async () => {
      const { store, launches, leaveToRun, endWait } = await openClaimBoard()
      const boardTickets = store.state.boards![PROJECT_PATH].tickets
      boardTickets.push({ ...boardTickets[0], id: 'awaited', number: 9, laneId: 'prd' })
      boardTickets.find(({ id }) => id === waitingTicket.id)!.waitsFor = [9]
      await checkTicket(waitingTicket.id)
      await runWaitingTicket()
      store.autoRunning[runKey] = true
      await confirm(terminalId)
      expect(store.notice).toBe(BUSY)
      expect([leaveToRun.mock.calls, endWait.mock.calls, launches()]).toEqual([[], [], []])
      expect(isChecked(waitingTicket.id)).toBe(true)
    })

    it('refuses a whole lane, keeps the checkmark and still names skipped tickets', async () => {
      const { store, launches } = await openClaimBoard()
      await checkTicket('ticket-1')
      await checkTicket(waitingTicket.id)
      await clickLaneRun()
      store.autoRunning[runKey] = true
      await confirm(terminalId)
      expect(store.notice?.startsWith(BUSY)).toBe(true)
      expect(store.notice).toContain('#8')
      expect(launches()).toEqual([])
      expect(isChecked('ticket-1')).toBe(true)
    })

    it('refuses the orchestrator alone', async () => {
      const { store, launches } = await openClaimBoard()
      store.state.boards![PROJECT_PATH].tickets = []
      await flushPromises()
      await clickLaneRun()
      store.autoRunning[runKey] = true
      await confirm(terminalId)
      expect(store.notice).toBe(BUSY)
      expect(launches()).toEqual([])
    })

    it('refuses a second Run while the first reads prompt files, and launches the first', async () => {
      const { store, launches } = await openClaimBoard()
      const release = holdAgentFile(store)
      await clickLaneRun()
      await confirm(terminalId)
      await runWaitingTicket()
      await confirm(terminalId)
      expect(store.notice).toBe(BUSY)
      expect(launches()).toEqual([])
      release()
      await flushPromises()
      expect(launches().map(([, , , , entries]) => entries.map(({ ticket }) => ticket.number))).toEqual([[7]])
      expect(store.autoRunning[runKey]).toBe(false)
    })

    it('launches for the board it was pressed on when the user leaves it meanwhile', async () => {
      const { store, launches } = await openClaimBoard()
      const release = holdAgentFile(store)
      await clickLaneRun()
      await confirm(terminalId)
      const { params } = useRoute()
      params.projectPath = encodeURIComponent('/code/other')
      await flushPromises()
      release()
      await flushPromises()
      params.projectPath = encodeURIComponent(PROJECT_PATH)
      expect(launches().map(([path, , , , entries]) => [path, entries[0].ticket.number])).toEqual([[PROJECT_PATH, 7]])
      expect(store.autoRunning).toEqual({ [runKey]: false })
    })

    it('queues a Full auto handoff that arrives while Run reads prompt files, then starts it', async () => {
      const { store, launch, headlessLaunch } = await openClaimBoard()
      const release = holdAgentFile(store)
      await clickLaneRun()
      await confirm(terminalId)
      vi.mocked(store.readLaneMarkdownContext).mockResolvedValue(undefined)
      const toLane = store.board(PROJECT_PATH).lanes.find(({ id }) => id === 'dev')!
      const boardTickets = store.state.boards![PROJECT_PATH].tickets
      const ticket = { ...boardTickets[0], id: 'ticket-3', number: 9, fullAuto: true }
      boardTickets.push(ticket)
      await store.startFullAutoHandoffs([{ projectPath: PROJECT_PATH, handoffs: [{ ticket, toLane }] }])
      expect(store.notice).toBe('Full auto queued #9: In Development Auto Run already running')
      expect(launch).not.toHaveBeenCalled()
      release()
      await vi.waitFor(() => expect(launch.mock.calls.at(-1)?.[4][0].ticket.number).toBe(9))
      const runLaunch = terminalId === HEADLESS_AUTO_RUN_ID ? headlessLaunch : launch
      expect(runLaunch.mock.calls[0][4][0].ticket.number).toBe(7)
    })

    it.each(['queue', 'wait', 'prompt file'])('frees the lane when Run stops at the %s', async (stop) => {
      const { store, launches, leaveToRun, endWait, startDeferred } = await openClaimBoard()
      const boardTickets = store.state.boards![PROJECT_PATH].tickets
      boardTickets.push({ ...boardTickets[0], id: 'awaited', number: 9, laneId: 'prd' })
      boardTickets.find(({ id }) => id === waitingTicket.id)!.waitsFor = [9]
      if (stop === 'queue') leaveToRun.mockResolvedValue(false)
      if (stop === 'wait') endWait.mockResolvedValue(false)
      if (stop === 'prompt file') vi.spyOn(store, 'readLaneMarkdownContext').mockRejectedValue(new Error('unreadable'))
      await runWaitingTicket()
      await confirm(terminalId)
      expect(launches()).toEqual([])
      expect(endWait).toHaveBeenCalledTimes(stop === 'queue' ? 0 : 1)
      expect(store.autoRunning[runKey]).toBe(false)
      expect(startDeferred).toHaveBeenCalledWith(runKey)
      expect(store.error).toBe(stop === 'prompt file' ? 'unreadable' : null)
    })
  })

  it('takes a single ticket out of the queue and runs it at once, only after the dialog is confirmed', async () => {
    const { launch, leaveToRun } = await openBoard()
    await runWaitingTicket()
    expect(mounted.getComponent(AutoRunConfirmModal).props('startsNow')).toBe(true)
    expect(leaveToRun).not.toHaveBeenCalled()
    await confirm()
    expect(leaveToRun).toHaveBeenCalledTimes(1)
    expect(launch.mock.calls[0].at(-1)).toBeUndefined()
  })

  it('starts nothing when the ticket is already starting', async () => {
    const { launch, leaveToRun } = await openBoard()
    leaveToRun.mockResolvedValue(false)
    await runWaitingTicket()
    await confirm()
    expect(launch).not.toHaveBeenCalled()
  })
})

describe('Launch queue view (#463)', () => {
  const showView = (label: string) => mounted.get(`[aria-label="${label}"]`).trigger('click').then(flushPromises)

  beforeEach(() => {
    const starts = [{ id: 1, ticketId: 'ticket-1', laneId: 'dev', isStarting: false }]
    vi.spyOn(phase999Api, 'listStartQueue').mockResolvedValue({ limit: 3, starts })
  })

  it('replaces the lanes, opens a ticket as the normal modal and closes it on switching', async () => {
    mounted = await mountBoard()
    await showView('Launch queue')
    expect(mounted.find('.lane').exists()).toBe(false)
    await mounted.get('button.launch-queue-ticket').trigger('click')
    expect(mounted.getComponent(TicketModal).props('boardView')).toBe('lanes')
    await showView('Swimlane view')
    expect(mounted.findComponent(TicketModal).exists()).toBe(false)
    expect(mounted.find('.launch-queue').exists()).toBe(false)
    expect(mounted.find('.lane').exists()).toBe(true)
    await showView('Graph view')
    expect(mounted.find('.ticket-graph').exists()).toBe(true)
  })

  it('opens on a board without lanes', async () => {
    useProjectsStore().state.boards![PROJECT_PATH].lanes = []
    mounted = await mountBoard()
    expect(mounted.text()).toContain('No swim lanes yet.')
    await showView('Launch queue')
    expect(mounted.find('.launch-queue').exists()).toBe(true)
    expect(mounted.text()).not.toContain('No swim lanes yet.')
  })
})

it('keeps a lane width that could not be saved while another view is open (#350)', async () => {
  mounted = await mountBoard()
  const laneColumnStyle = () => mounted.get('.lane-column:has([data-lane-id="dev"])').attributes('style')
  const styleBefore = laneColumnStyle()
  failEverySave()
  const handle = mounted.get('[data-lane-id="dev"] .lane-resize-handle')
  handle.element.setPointerCapture = () => undefined
  await handle.trigger('pointerdown', { button: 0, clientX: 100 })
  await handle.trigger('pointermove', { clientX: 180 })
  await handle.trigger('pointerup')
  await flushPromises()
  const styleAfterResize = laneColumnStyle()
  expect(styleAfterResize).not.toBe(styleBefore)

  await mounted.get('[aria-label="Graph view"]').trigger('click')
  await mounted.get('[aria-label="Swimlane view"]').trigger('click')
  expect(laneColumnStyle()).toBe(styleAfterResize)
})

describe('#459 a held Enter on the button a dialog gives focus back to', () => {
  const overflowButton = (board: Board) => board.get('[aria-label="More actions"]')
  const collapseTitlebar = () => vi.spyOn(Element.prototype, 'scrollWidth', 'get').mockReturnValue(1)

  const openers = [
    { name: '>_ in a lane', dialog: OpenTabModal, press: (board: Board) => laneButton(board, 'prd'), focused: (board: Board) => laneButton(board, 'prd') },
    { name: 'Active Sessions', dialog: OpenTabModal, press: headerButton, focused: headerButton },
    { name: '⋯', dialog: OpenTabModal, press: headerButton, focused: overflowButton, prepare: collapseTitlebar },
    { name: 'Questions', dialog: QuestionsModal, press: (board: Board) => board.get('.questions-button'), focused: (board: Board) => board.get('.questions-button') },
    { name: 'Trash', dialog: TrashModal, press: (board: Board) => board.get('.board-trash'), focused: (board: Board) => board.get('.board-trash') }
  ]

  it.each(openers)('is ignored on $name', async ({ dialog, press, focused, prepare }) => {
    prepare?.()
    mounted = await mountBoard({ QuestionsModal: true, TrashModal: true })
    await press(mounted).trigger('click')
    mounted.getComponent(dialog).vm.$emit('close')
    await flushPromises()
    expect(mounted.findComponent(dialog).exists()).toBe(false)
    expect(document.activeElement).toBe(focused(mounted).element)
    expect(isHeldEnterIgnored(document.activeElement!)).toBe(true)
  })
})
