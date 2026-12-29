// @vitest-environment happy-dom
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import AutoRunConfirmModal from '@/components/board/AutoRunConfirmModal.vue'
import NewTicketModal from '@/components/board/NewTicketModal.vue'
import OpenTabModal from '@/components/board/OpenTabModal.vue'
import { phase999Api } from '@/services/phase999Api'
import { HEADLESS_AUTO_RUN_ID } from '@/shared/autoRun'
import { UNASSIGNED_LANE_ID } from '@/shared/projectTypes'
import { useProjectsStore } from '@/stores/projects'
import { PROJECT_PATH, stateWithTicketIn } from '@/stores/projectsStoreHarness'
import BoardView from './BoardView.vue'

vi.mock('vue-router', () => ({
  useRoute: () => ({ params: { projectPath: encodeURIComponent('/code/app') }, query: {} }),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() })
}))

const mountBoard = async () => {
  const board = mount(BoardView, {
    attachTo: document.body,
    global: { stubs: { AutoRunConfirmModal: true, OpenTabModal: true, NewTicketModal: true, UiSettingsPanel: true, OpenInPicker: true, WorkflowPicker: true } }
  })
  await flushPromises()
  return board
}
type Board = Awaited<ReturnType<typeof mountBoard>>
const laneButton = (board: Board, laneId: string) => board.get(`[data-lane-id="${laneId}"] .lane-open-tab-button`)
const headerButton = (board: Board) => board.findAll('button').find((button) => button.text().endsWith('Open Tab'))!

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

describe('Lane Open Tab button', () => {
  it('sits directly left of Auto Run on every lane and names the lane', async () => {
    mounted = await mountBoard()
    const laneIds = mounted.findAll('.lane').map((lane) => lane.attributes('data-lane-id'))
    expect(laneIds).toEqual([UNASSIGNED_LANE_ID, 'idea', 'prd', 'dev'])
    for (const autoRunButton of mounted.findAll('.auto-run-button')) {
      expect(autoRunButton.element.previousElementSibling?.classList).toContain('lane-open-tab-button')
    }
    expect(laneButton(mounted, 'dev').attributes('aria-label')).toBe('Open tabs in In Development')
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
