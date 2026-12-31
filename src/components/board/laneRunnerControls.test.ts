// @vitest-environment happy-dom
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { computed, ref } from 'vue'

import type { AutoRunChoice } from '@/shared/autoRun'
import {
  activeWorkflow,
  workflowLockedReason,
  type LaneRunner,
  type ProjectBoard,
  type SwimLane,
  type Ticket
} from '@/shared/projectTypes'
import { useMachinesStore } from '@/stores/machines'
import AutoRunConfirmModal from './AutoRunConfirmModal.vue'
import LaneSettingsModal from './LaneSettingsModal.vue'
import { NO_NEIGHBOURS } from './neighbourIds'

const emptyBoard: ProjectBoard = { lanes: [], tickets: [] }
const shownBoard = ref<ProjectBoard>(emptyBoard)
const shownLane = ref<SwimLane>({ id: 'dev', name: 'In Dev', agentPrompt: '', agentFilePath: '' })
const savedPatches: Partial<SwimLane>[] = []
const savePatch = (patch: Partial<SwimLane>) => {
  savedPatches.push(patch)
  shownLane.value = { ...shownLane.value, ...patch }
}
const preferences = ref({ hiddenLaneModalFields: [] as string[], hiddenLaneModalFieldsByLane: {} as Record<string, string[]> })
const claude = { id: 'claude-code', name: 'Claude Code', command: 'claude', autoApproveArgs: ['--yolo'] }

vi.mock('vue-router', () => ({ useRoute: () => ({ params: { projectPath: '/project' } }) }))
vi.mock('./boardContext', () => ({
  useBoardContext: () => ({
    store: {
      isLeadOrchestratorRunning: async () => false,
      ensureLaneMarkdownFiles: async () => undefined,
      updateWorkflowLane: async (_path: string, _workflow: string, _lane: string, patch: Partial<SwimLane>) => savePatch(patch)
    },
    projectPath: ref('/project'),
    board: shownBoard,
    activeWorkflowLockedReason: computed(() => workflowLockedReason(activeWorkflow(shownBoard.value))),
    agents: computed(() => [claude]),
    autoRunDefaults: ref({}),
    openInStore: { selectedId: 'ghostty' },
    preferences,
    savePreferences: vi.fn(),
    editLane: (_lane: SwimLane, patch: Partial<SwimLane>) => savePatch(patch),
    nextLaneOptionsFor: () => [],
    autoRunTerminal: () => ({ id: 'ghostty', label: 'Ghostty' }),
    autoRunAgent: () => claude,
    appDefaultOrchestratorPromptFor: () => 'Watch {{tickets}} {{ticket_numbers}}'
  })
}))

beforeEach(() => {
  setActivePinia(createPinia())
  savedPatches.length = 0
  shownBoard.value = emptyBoard
  shownLane.value = { id: 'dev', name: 'In Dev', agentPrompt: 'Build it.', agentFilePath: '/docs/dev.md' }
  preferences.value = { hiddenLaneModalFields: [], hiddenLaneModalFieldsByLane: {} }
})

const openSettings = () => {
  const modal = mount(LaneSettingsModal, { attachTo: document.body, props: { lane: shownLane.value, neighbours: NO_NEIGHBOURS } })
  const press = async (group: string, name: string) => {
    await modal.get(`[role=group][aria-label="${group}"] button[aria-label="${name}"]`).trigger('click')
    await modal.setProps({ lane: shownLane.value })
  }
  return { modal, press }
}
const AGENT_GROUP = 'Agent section runs'
const ORCHESTRATOR_GROUP = 'Orchestrator section runs'

describe('#380 the Agent / Script / None control', () => {
  it('starts on Agent in both sections and names every button', () => {
    const { modal } = openSettings()
    for (const group of [AGENT_GROUP, ORCHESTRATOR_GROUP]) {
      const buttons = modal.findAll(`[aria-label="${group}"] button`)
      expect(buttons.map((button) => button.attributes('aria-label'))).toEqual(['Agent', 'Script', 'None'])
      expect(buttons.map((button) => button.attributes('aria-pressed'))).toEqual(['true', 'false', 'false'])
      expect(buttons.every((button) => button.attributes('title') && button.element.tagName === 'BUTTON')).toBe(true)
    }
    modal.unmount()
  })

  it('swaps the fields, keeps the hidden values and leaves the section as it was', async () => {
    const { modal, press } = openSettings()
    const section = modal.get<HTMLDetailsElement>('.runner-section details').element
    const wasOpen = section.open

    await press(AGENT_GROUP, 'Script')
    expect(section.open).toBe(wasOpen)
    expect(modal.find('#lane-agent-prompt').exists()).toBe(false)
    expect(modal.find('#lane-agent-script').exists()).toBe(true)
    expect(modal.get('#lane-agent-script-hint').text()).toBe("Auto Run won't start until you set a path.")

    await press(AGENT_GROUP, 'None')
    expect(modal.text()).toContain('No agent or script runs for tickets in this lane.')
    await press(ORCHESTRATOR_GROUP, 'None')
    expect(modal.text()).toContain('No orchestrator or script runs for this lane.')

    await press(AGENT_GROUP, 'Agent')
    expect(modal.get<HTMLTextAreaElement>('#lane-agent-prompt').element.value).toBe('Build it.')
    expect(savedPatches).toEqual([
      { agentRunner: 'script' },
      { agentRunner: 'none' },
      { orchestratorRunner: 'none' },
      { agentRunner: 'agent' }
    ])
    modal.unmount()
  })

  it('sits outside the heading, so its keys cannot toggle the section', () => {
    const { modal } = openSettings()
    expect(modal.findAll('summary [role=group]')).toHaveLength(0)
    expect(modal.findAll('.runner-section > .runner-switch')).toHaveLength(2)
    modal.unmount()
  })

  it('saves text being typed before it switches', async () => {
    const { modal, press } = openSettings()
    const prompt = modal.get<HTMLTextAreaElement>('#lane-agent-prompt')
    prompt.element.value = 'Typed.'
    await prompt.trigger('input')
    await press(AGENT_GROUP, 'Script')
    expect(savedPatches).toEqual([{ agentPrompt: 'Typed.' }, { agentRunner: 'script' }])
    modal.unmount()
  })

  it.each([
    ['bin/run.sh', 'Must start with / or ~.', true],
    ['~/bin/run.sh', "Runs on this Mac once per ticket, in the ticket's worktree or the project folder.", false]
  ])('explains the path %s', (agentScriptPath, hint, isError) => {
    shownLane.value = { ...shownLane.value, agentRunner: 'script', agentScriptPath }
    const { modal } = openSettings()
    const shownHint = modal.get('#lane-agent-script-hint')
    expect(shownHint.text()).toBe(hint)
    expect(shownHint.classes('field-error')).toBe(isError)
    modal.unmount()
  })

  it('stays reachable on Script when the lane hides every agent field', () => {
    shownLane.value = { ...shownLane.value, agentRunner: 'script' }
    preferences.value = { hiddenLaneModalFields: ['agentPrompt', 'agentFile'], hiddenLaneModalFieldsByLane: {} }
    const { modal } = openSettings()
    expect(modal.find('#lane-agent-script').exists()).toBe(true)
    modal.unmount()
  })

  it('locks with the workflow', () => {
    shownLane.value = { ...shownLane.value, agentRunner: 'script', agentScriptPath: '/run.sh' }
    shownBoard.value = { ...emptyBoard, workflows: [{ id: 'default', name: 'Dev', lanes: [], locked: true }], activeWorkflowId: 'default' }
    const { modal } = openSettings()
    const buttons = modal.findAll<HTMLButtonElement>('.runner-switch button')
    expect(buttons.every(({ element }) => element.disabled)).toBe(true)
    expect(modal.get<HTMLInputElement>('#lane-agent-script').element.readOnly).toBe(true)
    modal.unmount()
  })

  it('gives the choice and the path back on Cancel', async () => {
    const { modal, press } = openSettings()
    await press(AGENT_GROUP, 'Script')
    const path = modal.get<HTMLInputElement>('#lane-agent-script')
    path.element.value = '/run.sh'
    await path.trigger('input')
    await path.trigger('change')
    await modal.setProps({ lane: shownLane.value })
    const cancel = modal.findAll('button').find((button) => button.text() === 'Cancel')
    await cancel!.trigger('click')
    expect(shownLane.value.agentRunner ?? 'agent').toBe('agent')
    expect(shownLane.value.agentScriptPath ?? '').toBe('')
    modal.unmount()
  })
})

describe('#380 the Auto Run dialog', () => {
  const tickets = [1, 2, 3].map((number) => ({ id: `t${number}`, number, laneId: 'dev', title: 'T' }) as Ticket)
  const openDialog = (agentRunner: LaneRunner, orchestratorRunner: LaneRunner, fields: Partial<SwimLane> = {}) => {
    const scriptPaths = { agentScriptPath: '~/ticket.sh', orchestratorScriptPath: '~/lane.sh' }
    const lane: SwimLane = { ...shownLane.value, ...scriptPaths, autoRunModel: 'opus', agentRunner, orchestratorRunner, ...fields }
    const props = { lane, tickets, startsOrchestratorOnly: agentRunner === 'none' }
    const dialog = mount(AutoRunConfirmModal, { props })
    const run = dialog.findAll<HTMLButtonElement>('button').find((button) => button.text() === 'Run')!
    return { dialog, run }
  }

  it.each([
    ['agent', 'agent', 'Run 3 ticket agents, one per ticket', 2],
    ['agent', 'script', 'Run 3 ticket agents, one per ticket', 2],
    ['agent', 'none', 'Run 3 ticket agents, one per ticket', 1],
    ['script', 'agent', 'Run 3 ticket scripts, one per ticket', 2],
    ['script', 'script', 'Run 3 ticket scripts, one per ticket', 2],
    ['script', 'none', 'Run 3 ticket scripts, one per ticket', 1],
    ['none', 'agent', 'Start In Dev orchestrator', 1],
    ['none', 'script', 'Run In Dev orchestrator script', 1]
  ] as const)('Agent=%s and Orchestrator=%s: %s', async (agentRunner, orchestratorRunner, title, columns) => {
    const { dialog, run } = openDialog(agentRunner, orchestratorRunner)
    expect(dialog.text()).toContain(title)
    expect(dialog.findAll('.auto-run-column')).toHaveLength(columns)
    expect(dialog.text().includes('~/ticket.sh')).toBe(agentRunner === 'script')
    expect(dialog.text().includes('~/lane.sh')).toBe(orchestratorRunner === 'script')
    await run.trigger('click')
    const localRunOnTheOnlyAgent: AutoRunChoice = {
      agentId: 'claude-code',
      model: 'opus',
      orchestratorAgentId: '',
      orchestratorModel: '',
      terminalId: 'ghostty',
      machine: '',
      orchestratorMachine: '',
      autoApprove: false,
      startsLeadOrchestrator: false,
      changedSessionWindows: {}
    }
    expect(dialog.emitted('confirm')).toEqual([[localRunOnTheOnlyAgent]])
  })

  it('refuses a blank path above the buttons', () => {
    const { dialog, run } = openDialog('script', 'none', { agentScriptPath: '' })
    expect(dialog.get('[role=alert]').text()).toBe('In Dev: no script path set for the ticket script.')
    expect(run.element.disabled).toBe(true)
  })

  it('refuses a script lane set to a remote machine', () => {
    useMachinesStore().loaded = true
    const { dialog, run } = openDialog('script', 'none', { autoRunHost: 'studio' })
    expect(dialog.get('[role=alert]').text()).toContain('scripts run only on this Mac')
    expect(run.element.disabled).toBe(true)
  })

  it('says why the Lead cannot start without an orchestrator agent', () => {
    const { dialog } = openDialog('agent', 'none')
    expect(dialog.text()).toContain("Needs an orchestrator agent, and this lane's Orchestrator is set to None. Change it in lane settings.")
  })
})
