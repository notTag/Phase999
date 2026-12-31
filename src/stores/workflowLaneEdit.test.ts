import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { Phase999State } from '@/shared/projectTypes'
import { useProjectsStore } from '@/stores/projects'
import { api } from '@/stores/projectsApiMock'
import { flushLaunches, mockEntityWrites, PROJECT_PATH, stateWithTicketIn } from '@/stores/projectsStoreHarness'

vi.mock('@/services/phase999Api', async () => ({
  phase999Api: (await import('@/stores/projectsApiMock')).api
}))

const showing = (activeWorkflowId: string): Phase999State => {
  const state = stateWithTicketIn('idea')
  const workflows = ['default', 'copy'].map((id) => ({ id, name: id, lanes: [] }))
  const board = { ...state.boards![PROJECT_PATH], workflows, activeWorkflowId }
  return { ...state, boards: { [PROJECT_PATH]: board } }
}

describe('updateWorkflowLane (#308)', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.resetAllMocks()
    api.saveProjectState.mockImplementation(async (state: Phase999State) => state)
    mockEntityWrites()
  })

  const promptOf = (store: ReturnType<typeof useProjectsStore>) =>
    store.board(PROJECT_PATH).lanes.find((lane) => lane.id === 'prd')?.agentPrompt

  it('names the workflow in the write and shows the result while that workflow is on the board', async () => {
    const store = useProjectsStore()
    store.state = showing('default')
    expect(await store.updateWorkflowLane(PROJECT_PATH, 'default', 'prd', { agentPrompt: 'typed' })).toBe(true)
    expect(api.updateLane).toHaveBeenCalledWith(PROJECT_PATH, 'prd', { agentPrompt: 'typed' }, 'default')
    expect(promptOf(store)).toBe('typed')
  })

  it('leaves the board alone when a switch queued first took the workflow off it', async () => {
    const store = useProjectsStore()
    store.state = showing('default')
    let finishSwitch: (state: Phase999State) => void = () => undefined
    api.activateWorkflow.mockReturnValueOnce(new Promise((resolve) => (finishSwitch = resolve)))
    api.updateLane.mockResolvedValueOnce(null)
    const switching = store.switchWorkflow(PROJECT_PATH, 'copy')
    await flushLaunches()
    expect(api.activateWorkflow).toHaveBeenCalledOnce()
    const saving = store.updateWorkflowLane(PROJECT_PATH, 'default', 'prd', { agentPrompt: 'typed' })
    await flushLaunches()
    expect(api.updateLane).not.toHaveBeenCalled()
    finishSwitch(showing('copy'))
    await Promise.all([switching, saving])
    expect(api.updateLane).toHaveBeenCalledWith(PROJECT_PATH, 'prd', { agentPrompt: 'typed' }, 'default')
    expect(store.board(PROJECT_PATH).activeWorkflowId).toBe('copy')
    expect(promptOf(store)).toBe('Write a PRD.')
  })

  it.each([
    ['stored off the board while this window still shows its workflow', 'default', 'copy', null],
    ['written to the live board while this window shows another workflow', 'copy', 'default', { id: 'prd', agentPrompt: 'typed' }]
  ])('reloads when the text was %s', async (_case, shownId, liveId, written) => {
    const store = useProjectsStore()
    store.state = showing(shownId)
    api.updateLane.mockResolvedValueOnce(written)
    api.getProjectState.mockResolvedValueOnce(showing(liveId))
    expect(await store.updateWorkflowLane(PROJECT_PATH, 'default', 'prd', { agentPrompt: 'typed' })).toBe(true)
    expect(store.board(PROJECT_PATH).activeWorkflowId).toBe(liveId)
    expect(promptOf(store)).toBe('Write a PRD.')
  })

  it('starts Full auto for a ticket an agent moved on another board before the reload', async () => {
    const otherPath = '/code/other'
    const withOtherBoard = (state: Phase999State, laneId: string): Phase999State => {
      const otherBoard = stateWithTicketIn(laneId).boards![PROJECT_PATH]
      return { ...state, boards: { ...state.boards, [otherPath]: otherBoard } }
    }
    const store = useProjectsStore()
    store.state = withOtherBoard(showing('default'), 'idea')
    const startHandoffs = vi.spyOn(store, 'startFullAutoHandoffs').mockResolvedValue()
    api.updateLane.mockResolvedValueOnce(null)
    api.getProjectState.mockResolvedValueOnce(withOtherBoard(showing('copy'), 'prd'))
    await store.updateWorkflowLane(PROJECT_PATH, 'default', 'prd', { agentPrompt: 'typed' })
    const startedHandoffs = startHandoffs.mock.calls.flatMap(([projectHandoffs]) => projectHandoffs)
    expect(startedHandoffs.map((entry) => entry.projectPath)).toEqual([otherPath])
  })

  it('shows the error when the workflow is gone', async () => {
    const store = useProjectsStore()
    store.state = showing('copy')
    api.getProjectState.mockResolvedValue(showing('copy'))
    api.updateLane.mockRejectedValue(new Error('Workflow gone does not exist.'))
    expect(await store.updateWorkflowLane(PROJECT_PATH, 'gone', 'prd', { agentPrompt: 'typed' })).toBe(false)
    expect(store.error).toBe('Workflow gone does not exist.')
    expect(promptOf(store)).toBe('Write a PRD.')
  })
})
