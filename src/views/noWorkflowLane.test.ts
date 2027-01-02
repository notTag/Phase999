// @vitest-environment happy-dom
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import DisplaySettings from '@/components/board/DisplaySettings.vue'
import LaneContextMenu from '@/components/board/LaneContextMenu.vue'
import NewTicketModal from '@/components/board/NewTicketModal.vue'
import NextLaneRulesTable from '@/components/board/NextLaneRulesTable.vue'
import TicketContextMenu from '@/components/board/TicketContextMenu.vue'
import TicketModal from '@/components/board/TicketModal.vue'
import TicketCard from '@/components/TicketCard.vue'
import TicketGraph from '@/components/TicketGraph.vue'
import { phase999Api } from '@/services/phase999Api'
import { createDefaultBoardPreferences, NO_WORKFLOW_LANE_ID, type Ticket } from '@/shared/projectTypes'
import { useProjectsStore } from '@/stores/projects'
import { PROJECT_PATH, stateWithTicketIn } from '@/stores/projectsStoreHarness'
import BoardView from './BoardView.vue'

vi.mock('vue-router', async () => {
  const { reactive } = await import('vue')
  const route = reactive({ params: { projectPath: encodeURIComponent('/code/app') }, query: {} })
  return { useRoute: () => route, useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }
})

const NO_WORKFLOW_LANE = `[data-lane-id="${NO_WORKFLOW_LANE_ID}"]`
const mountBoard = async () => {
  const board = mount(BoardView, {
    attachTo: document.body,
    global: { stubs: { UiSettingsPanel: true, OpenInPicker: true, WorkflowPicker: true, TicketGraph: true } }
  })
  await flushPromises()
  return board
}
type Board = Awaited<ReturnType<typeof mountBoard>>

let mounted: Board

const openBoard = async ({ laneId = NO_WORKFLOW_LANE_ID, isShown = true, ticket = {} as Partial<Ticket> } = {}) => {
  const store = useProjectsStore()
  const state = stateWithTicketIn(laneId)
  Object.assign(state.boards![PROJECT_PATH].tickets[0], ticket)
  const hiddenLaneIds = isShown ? [] : [NO_WORKFLOW_LANE_ID]
  store.state = { ...state, boardPreferences: { [PROJECT_PATH]: { ...createDefaultBoardPreferences(), hiddenLaneIds } } }
  mounted = await mountBoard()
  return store
}

const openTicketWindow = async () => {
  mounted.getComponent(TicketCard).vm.$emit('open', 'ticket-1')
  await flushPromises()
  return mounted.getComponent(TicketModal)
}
const laneIdsShown = () => mounted.findAll('.lane').map((lane) => lane.attributes('data-lane-id'))
const optionTexts = (select: { findAll: (selector: string) => { text: () => string }[] }) =>
  select.findAll('option').map((option) => option.text())

beforeEach(() => {
  setActivePinia(createPinia())
  const store = useProjectsStore()
  vi.spyOn(store, 'load').mockResolvedValue(undefined)
  vi.spyOn(store, 'openOnDefaultWorkflow').mockResolvedValue(true)
  store.loaded = true
  vi.spyOn(phase999Api, 'canFocusTerminalTab').mockReturnValue(true)
})

afterEach(() => {
  mounted.unmount()
  vi.restoreAllMocks()
})

describe('#482 the No Workflow column', () => {
  it('is hidden on a board that never chose, and first once shown', async () => {
    const store = await openBoard()
    expect(laneIdsShown()).toEqual([NO_WORKFLOW_LANE_ID, 'unassigned', 'idea', 'prd', 'dev'])
    store.state = { ...store.state, boardPreferences: {} }
    await flushPromises()
    expect(laneIdsShown()).toEqual(['unassigned', 'idea', 'prd', 'dev'])
  })

  it('shows its tickets and no run, settings or drag control', async () => {
    await openBoard()
    const lane = mounted.get(NO_WORKFLOW_LANE)
    expect(lane.text()).toContain('Add the thing')
    expect(lane.find('.auto-run-button').exists()).toBe(false)
    expect(lane.find('.lane-settings-button').exists()).toBe(false)
  })

  it('offers only New ticket and Hide on right click', async () => {
    await openBoard()
    await mounted.get(`${NO_WORKFLOW_LANE} .lane-heading`).trigger('contextmenu')
    const items = mounted.getComponent(LaneContextMenu).findAll('[role="menuitem"]').map((item) => item.text())
    expect(items).toEqual(['New ticket', 'Hide No Workflow'])
  })

  it('stays on a locked workflow and on a workflow without lanes', async () => {
    const store = await openBoard()
    const board = store.state.boards![PROJECT_PATH]
    board.workflows = [{ id: 'empty', name: 'Empty', lanes: [], locked: true }]
    board.activeWorkflowId = 'empty'
    board.lanes = []
    await flushPromises()
    expect(laneIdsShown()).toEqual([NO_WORKFLOW_LANE_ID, 'unassigned'])
  })

  it('leaves the graph without the lane', async () => {
    await openBoard()
    await mounted.get('[aria-label="Graph view"]').trigger('click')
    const graph = mounted.getComponent(TicketGraph)
    for (const lanes of [graph.props('lanes'), graph.props('boardLanes')]) {
      expect(lanes!.map(({ id }) => id)).not.toContain(NO_WORKFLOW_LANE_ID)
    }
  })
})

describe('#482 No Workflow in Display settings', () => {
  it('is listed first with its count, unchecked until picked', async () => {
    const store = await openBoard({ isShown: false })
    const save = vi.spyOn(store, 'saveBoardPreferences').mockResolvedValue(true)
    const settings = mount(DisplaySettings)
    const row = settings.findAll('label').find((label) => label.text().startsWith('No Workflow'))!
    const checkbox = row.get('input')
    expect(row.text()).toBe('No Workflow (1)')
    expect(checkbox.element.checked).toBe(false)
    expect(settings.get(`#${checkbox.attributes('aria-describedby')}`).text()).toContain('nothing runs there')
    await checkbox.trigger('change')
    const [[, update]] = save.mock.calls
    expect(update(store.boardPreferences(PROJECT_PATH)).hiddenLaneIds).toEqual([])
    settings.unmount()
  })
})

describe('#482 No Workflow in the lane pickers', () => {
  const ticketMenuLanes = async () => {
    await mounted.get('.ticket').trigger('contextmenu')
    const menu = mounted.getComponent(TicketContextMenu)
    await menu.get('[data-submenu="lanes"]').trigger('click')
    return menu.findAll('[data-menu="lanes"]').map((item) => item.text())
  }

  it.each([true, false])('offers the lane to a ticket outside it only while shown: %s', async (isShown) => {
    await openBoard({ laneId: 'dev', isShown })
    expect((await ticketMenuLanes()).includes('No Workflow')).toBe(isShown)
    const ticketWindow = await openTicketWindow()
    const status = ticketWindow.findAll('select').find((select) => (select.element as HTMLSelectElement).value === 'dev')!
    expect(optionTexts(status).includes('No Workflow')).toBe(isShown)
  })

  it.each([true, false])('offers it on a new ticket only while shown, and never as a next lane: %s', async (isShown) => {
    await openBoard({ laneId: 'dev', isShown })
    await mounted.get('[data-lane-id="dev"] .lane-heading').trigger('dblclick')
    const [status, nextLane] = mounted.getComponent(NewTicketModal).findAll('select')
    expect(optionTexts(status).includes('No Workflow')).toBe(isShown)
    expect(optionTexts(nextLane)).not.toContain('No Workflow')
  })

  it('opens a new ticket in the lane with a hint in place of Next Lane', async () => {
    await openBoard()
    await mounted.get(`${NO_WORKFLOW_LANE} .lane-heading`).trigger('dblclick')
    const newTicket = mounted.getComponent(NewTicketModal)
    expect(newTicket.findAll('select')).toHaveLength(1)
    expect((newTicket.get('select').element as HTMLSelectElement).value).toBe(NO_WORKFLOW_LANE_ID)
    expect(newTicket.get('.field-hint').text()).toBe('Nothing runs in this lane, and tickets here have no Next Lane.')
  })
})

describe('#482 a ticket in No Workflow', () => {
  const RUN = { at: 'x', laneId: 'dev', output: 'Done here', status: 'interrupted', mode: 'terminal', sessionId: 's', agentId: 'claude-code', terminalId: 'iterm2' }

  it.each([true, false])('shows its lane and no next step or run control, with the column shown: %s', async (isShown) => {
    const store = await openBoard({ ticket: { moveToLaneId: 'dev', waitsFor: [3] } })
    const ticketWindow = await openTicketWindow()
    store.state.boardPreferences![PROJECT_PATH].hiddenLaneIds = isShown ? [] : [NO_WORKFLOW_LANE_ID]
    await flushPromises()
    const status = ticketWindow.findAll('select').find((select) => (select.element as HTMLSelectElement).value === NO_WORKFLOW_LANE_ID)!
    expect(optionTexts(status)).toContain('No Workflow')
    expect(ticketWindow.text()).toContain('Nothing runs in this lane')
    expect(ticketWindow.find('.full-auto-toggle').exists()).toBe(false)
    expect(ticketWindow.find('[data-field="waits-for"]').exists()).toBe(false)
    expect(ticketWindow.text()).not.toContain('Next Lane rules')
    const buttons = ticketWindow.findAll('button').map((button) => button.text())
    expect(buttons.filter((text) => /Run|Resume/.test(text))).toEqual([])
  })

  it('keeps the last run readable, without Resume', async () => {
    await openBoard({ ticket: { agentRun: RUN as never } })
    const ticketWindow = await openTicketWindow()
    expect(ticketWindow.find('.ticket-agent-run').exists()).toBe(true)
    expect(ticketWindow.findAll('button').map((button) => button.text())).not.toContain('Resume')
  })

  it('cancels the other edits of a ticket that was moved in from outside', async () => {
    const store = await openBoard({ laneId: 'dev', ticket: { nextLaneRules: [{ rule: '', laneId: 'prd' }] } })
    const update = vi.spyOn(store, 'updateTicket').mockResolvedValue(true as never)
    const ticketWindow = await openTicketWindow()
    await ticketWindow.get('.ticket-title-input').setValue('Changed')
    ticketWindow.getComponent(NextLaneRulesTable).vm.$emit('update:rules', [])
    const ticket = store.state.boards![PROJECT_PATH].tickets[0]
    ticket.laneId = NO_WORKFLOW_LANE_ID
    await flushPromises()
    await ticketWindow.findAll('button').find((button) => button.text() === 'Cancel')!.trigger('click')
    expect(update).toHaveBeenLastCalledWith(PROJECT_PATH, 'ticket-1', { title: 'Add the thing' })
  })

  it('goes back out with the same controls as before', async () => {
    const store = await openBoard()
    const update = vi.spyOn(store, 'updateTicket').mockResolvedValue(true as never)
    const ticketWindow = await openTicketWindow()
    const status = ticketWindow.findAll('select').find((select) => (select.element as HTMLSelectElement).value === NO_WORKFLOW_LANE_ID)!
    await status.setValue('dev')
    expect(update).toHaveBeenCalledWith(PROJECT_PATH, 'ticket-1', { laneId: 'dev' })
  })
})
