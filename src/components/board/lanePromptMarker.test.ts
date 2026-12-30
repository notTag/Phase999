// @vitest-environment happy-dom
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { reactive } from 'vue'
import LaneSettingsModal from '@/components/board/LaneSettingsModal.vue'
import NewTicketModal from '@/components/board/NewTicketModal.vue'
import { phase999Api } from '@/services/phase999Api'
import { UNASSIGNED_LANE_ID } from '@/shared/projectTypes'
import type { PromptProposalFile } from '@/shared/promptProposals'
import { useProjectsStore } from '@/stores/projects'
import { PROJECT_PATH, stateWithTicketIn } from '@/stores/projectsStoreHarness'
import BoardView from '@/views/BoardView.vue'

const OTHER_PROJECT_PATH = '/code/other'
const route = reactive({ params: { projectPath: '' }, query: {} })
vi.mock('vue-router', () => ({
  useRoute: () => route,
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() })
}))

const DEV_CHANGE = '@@\n-Build it.\n+Build it well.'
const proposalFor = (lane: string, diff: string, prompt = 'agent'): PromptProposalFile => ({
  path: `docs/prompt-proposals/${lane}-${prompt}.md`,
  blobId: 'blob',
  text: `---\nticket: 440\nlane: ${lane}\nprompt: ${prompt}\n---\n\`\`\`diff\n${diff}\n\`\`\`\n`
})
const DEV_KEY = 'docs/prompt-proposals/dev-agent.md@blob'

let mounted: Awaited<ReturnType<typeof mountBoard>>
const readFiles = vi.fn<typeof phase999Api.promptProposals>()

const mountBoard = async () => {
  const board = mount(BoardView, {
    attachTo: document.body,
    global: { stubs: { LaneSettingsModal: true, NewTicketModal: true, UiSettingsPanel: true, OpenInPicker: true, WorkflowPicker: true } }
  })
  await flushPromises()
  return board
}
const openBoardWith = async (...files: PromptProposalFile[]) => {
  readFiles.mockResolvedValue(files)
  mounted = await mountBoard()
}
const markedLaneIds = () =>
  mounted
    .findAll('.lane')
    .filter((lane) => lane.find('.lane-prompt-marker').exists())
    .map((lane) => lane.attributes('data-lane-id'))
const settingsButton = (laneId: string) => mounted.get(`[data-lane-id="${laneId}"] .lane-settings-button`)
const devLane = () => useProjectsStore().state.boards![PROJECT_PATH].lanes.find((lane) => lane.id === 'dev')!
const closeSettings = async () => {
  mounted.getComponent(LaneSettingsModal).vm.$emit('close')
  await flushPromises()
}
const setDismissedKeys = async (dismissedPromptProposals: string[]) => {
  const store = useProjectsStore()
  const preferences = { ...store.boardPreferences(PROJECT_PATH), dismissedPromptProposals }
  store.state.boardPreferences = { ...store.state.boardPreferences, [PROJECT_PATH]: preferences }
  await flushPromises()
}
const focusWindow = async () => {
  window.dispatchEvent(new Event('focus'))
  await flushPromises()
}
beforeEach(() => {
  setActivePinia(createPinia())
  route.params.projectPath = encodeURIComponent(PROJECT_PATH)
  const store = useProjectsStore()
  vi.spyOn(store, 'load').mockResolvedValue(undefined)
  vi.spyOn(store, 'openOnDefaultWorkflow').mockResolvedValue(true)
  store.loaded = true
  store.state = stateWithTicketIn('dev')
  store.state.boards![OTHER_PROJECT_PATH] = structuredClone(stateWithTicketIn('dev').boards![PROJECT_PATH])
  readFiles.mockReset()
  vi.spyOn(phase999Api, 'promptProposals').mockImplementation(readFiles)
})

afterEach(() => {
  mounted.unmount()
  vi.restoreAllMocks()
})

describe('Lane prompt change marker (#440)', () => {
  it('marks only the lane with a waiting change, and says so in words', async () => {
    await openBoardWith(proposalFor('dev', DEV_CHANGE), proposalFor('prd', '@@\n-Old text\n+Write a PRD.'))
    expect(markedLaneIds()).toEqual(['dev'])
    expect(settingsButton('dev').attributes('aria-label')).toBe('Lane settings for In Development, a prompt change is waiting')
    expect(settingsButton('dev').attributes('title')).toBe('Lane settings: a prompt change is waiting')
    expect(settingsButton('prd').attributes('aria-label')).toBe('Lane settings for PRD')
    expect(settingsButton('prd').attributes('title')).toBe('Lane settings')
  })

  it('marks No status and an outdated change, but nothing for files that cannot be used', async () => {
    await openBoardWith(proposalFor(UNASSIGNED_LANE_ID, DEV_CHANGE), proposalFor('gone', DEV_CHANGE), {
      path: 'docs/prompt-proposals/broken.md',
      blobId: 'blob',
      text: 'broken'
    })
    expect(markedLaneIds()).toEqual([UNASSIGNED_LANE_ID])
  })

  it('compares the orchestrator prompt with the app default on a lane that follows it', async () => {
    useProjectsStore().state.defaultAgentOrchestratorPrompt = 'Watch.'
    await openBoardWith(proposalFor('dev', '@@\n-Watch.\n+Watch closely.', 'orchestrator'))
    expect(markedLaneIds()).toEqual(['dev'])
    useProjectsStore().state.defaultAgentOrchestratorPrompt = 'Watch closely.'
    await flushPromises()
    expect(markedLaneIds()).toEqual([])
  })

  it('goes away once applied, comes back when undone, and stays the same button', async () => {
    await openBoardWith(proposalFor('dev', DEV_CHANGE))
    const button = settingsButton('dev').element
    devLane().agentPrompt = 'Build it well.'
    await flushPromises()
    expect(markedLaneIds()).toEqual([])
    devLane().agentPrompt = 'Build it.'
    await flushPromises()
    expect(markedLaneIds()).toEqual(['dev'])
    expect(settingsButton('dev').element).toBe(button)
  })

  it('stays while an outdated change is left, until the proposal is dismissed, and comes back when restored', async () => {
    await openBoardWith(proposalFor('dev', `${DEV_CHANGE}\n@@\n-gone\n+never`))
    devLane().agentPrompt = 'Build it well.'
    await flushPromises()
    expect(markedLaneIds()).toEqual(['dev'])
    await setDismissedKeys([DEV_KEY])
    expect(markedLaneIds()).toEqual([])
    await setDismissedKeys([])
    expect(markedLaneIds()).toEqual(['dev'])
  })

  it('opens the lane settings, never a new ticket, and takes focus back on close', async () => {
    await openBoardWith(proposalFor('dev', DEV_CHANGE))
    await settingsButton('dev').trigger('dblclick')
    expect(mounted.findComponent(NewTicketModal).exists()).toBe(false)
    await settingsButton('dev').trigger('click')
    expect(mounted.getComponent(LaneSettingsModal).props('lane').id).toBe('dev')
    devLane().agentPrompt = 'Build it well.'
    await closeSettings()
    expect(markedLaneIds()).toEqual([])
    expect(document.activeElement).toBe(settingsButton('dev').element)
  })

  it('ignores a held key on the settings button, so closing with Enter does not open them again', async () => {
    await openBoardWith()
    const pressEnter = (repeat: boolean) => {
      const keydown = new KeyboardEvent('keydown', { key: 'Enter', repeat, cancelable: true })
      settingsButton('dev').element.dispatchEvent(keydown)
      return keydown
    }
    expect(pressEnter(true).defaultPrevented).toBe(true)
    expect(pressEnter(false).defaultPrevented).toBe(false)
  })

  it('reads once per open, step and close, and on focus only with no settings open', async () => {
    await openBoardWith()
    expect(readFiles).toHaveBeenCalledTimes(1)
    await settingsButton('dev').trigger('click')
    expect(readFiles).toHaveBeenCalledTimes(2)
    await focusWindow()
    expect(readFiles).toHaveBeenCalledTimes(2)
    mounted.getComponent(LaneSettingsModal).vm.$emit('step', 'prd')
    await flushPromises()
    expect(readFiles).toHaveBeenCalledTimes(3)
    await closeSettings()
    expect(readFiles).toHaveBeenCalledTimes(4)
    readFiles.mockResolvedValue([proposalFor('dev', DEV_CHANGE)])
    await focusWindow()
    expect(readFiles).toHaveBeenCalledTimes(5)
    expect(markedLaneIds()).toEqual(['dev'])
  })

  it("never shows the previous project's markers, even when its read ends late", async () => {
    let finishSlowRead = (_files: PromptProposalFile[]) => {}
    const slowRead = new Promise<PromptProposalFile[]>((resolve) => (finishSlowRead = resolve))
    readFiles.mockImplementation((path) => (path === PROJECT_PATH ? slowRead : Promise.resolve([])))
    mounted = await mountBoard()
    route.params.projectPath = encodeURIComponent(OTHER_PROJECT_PATH)
    await flushPromises()
    finishSlowRead([proposalFor('dev', DEV_CHANGE)])
    await flushPromises()
    expect(markedLaneIds()).toEqual([])
    route.params.projectPath = encodeURIComponent(PROJECT_PATH)
    await flushPromises()
    expect(markedLaneIds()).toEqual(['dev'])
  })

  it('stops reading once the board is left', async () => {
    await openBoardWith()
    mounted.unmount()
    await focusWindow()
    expect(readFiles).toHaveBeenCalledTimes(1)
    mounted = await mountBoard()
  })
})
