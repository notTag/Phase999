// @vitest-environment happy-dom
import { enableAutoUnmount, flushPromises, mount, shallowMount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { computed, ref } from 'vue'
import { activeWorkflow, UNASSIGNED_LANE_ID, workflowLockedReason, type ProjectBoard, type SwimLane } from '@/shared/projectTypes'
import { isHeldEnterIgnored } from '@/heldEnterHarness'
import { lanePromptView } from '@/modalWidth'
import PromptRulesEditor from '@/components/PromptRulesEditor.vue'
import LaneSettingsModal from './LaneSettingsModal.vue'
import { NO_NEIGHBOURS } from './neighbourIds'
import NextLaneRulesTable from './NextLaneRulesTable.vue'
import PromptProposals from './PromptProposals.vue'
import OrchestratorPollStepper from './OrchestratorPollStepper.vue'

const editLane = vi.fn()
const updateWorkflowLane = vi.fn()
const shownProjectPath = ref('/project')
const saveDefaultOrchestratorPrompt = vi.fn(async () => true)
const publishLane = vi.fn(async () => true)
const getLaneUpdate = vi.fn(async () => true)
const APP_DEFAULT = 'App default {{tickets}} {{ticket_numbers}}'
const emptyBoard = { lanes: [], tickets: [] }
const shownBoard = ref<ProjectBoard>(emptyBoard)
const preferences = ref({ hiddenLaneModalFields: [] as string[], hiddenLaneModalFieldsByLane: {} as Record<string, string[]> })

vi.mock('vue-router', () => ({ useRoute: () => ({ params: { projectPath: '/project' } }) }))
vi.mock('./boardContext', () => ({
  useBoardContext: () => ({
    store: new Proxy({ getLaneUpdate, publishLane, saveDefaultOrchestratorPrompt, updateWorkflowLane }, { get: (target, key) => (key in target ? target[key as keyof typeof target] : async () => undefined) }),
    projectPath: shownProjectPath,
    board: shownBoard,
    globalRulesSavers: computed(() => ({ agent: async () => true, orchestrator: async () => true })),
    activeWorkflowLockedReason: computed(() => workflowLockedReason(activeWorkflow(shownBoard.value))),
    agents: computed(() => []),
    preferences,
    savePreferences: vi.fn(),
    editLane: (lane: SwimLane, patch: Partial<SwimLane>) => {
      if (!workflowLockedReason(activeWorkflow(shownBoard.value))) editLane(lane, patch)
    },
    nextLaneOptionsFor: () => [],
    autoRunTerminal: () => ({ id: 'terminal', label: 'Terminal' }),
    autoRunAgent: () => ({ id: 'claude-code', name: 'Claude Code', command: 'claude' }),
    appDefaultOrchestratorPromptFor: () => APP_DEFAULT
  })
}))

const laneWith = (fullAuto: boolean): SwimLane => ({ id: 'build', name: 'Build', position: 0, agentPrompt: '', agentFilePath: '', fullAuto }) as SwimLane

enableAutoUnmount(afterEach)

const mountLane = (lane: SwimLane, attachTo?: HTMLElement) =>
  shallowMount(LaneSettingsModal, { attachTo, props: { lane, neighbours: NO_NEIGHBOURS }, global: { stubs: { FullAutoToggle: false } } })

describe('LaneSettingsModal Full auto', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    editLane.mockClear()
    preferences.value = { hiddenLaneModalFields: [], hiddenLaneModalFieldsByLane: {} }
  })

  it.each([false, true])('reflects fullAuto=%s in aria-pressed', (fullAuto) => {
    const toggle = mountLane(laneWith(fullAuto)).get('.ticket-modal-header .full-auto-toggle')
    expect(toggle.attributes('aria-pressed')).toBe(String(fullAuto))
  })

  it('flips fullAuto through editLane on click', async () => {
    const lane = laneWith(false)
    await mountLane(lane).get('.full-auto-toggle').trigger('click')
    expect(editLane).toHaveBeenCalledWith(lane, { fullAuto: true })
  })

  it.each([
    [false, 'is OFF', 'Full auto: Off'],
    [true, 'is ON', 'Full auto: On'],
  ])('states fullAuto=%s in label and hover, explains itself to screen readers', (fullAuto, hoverState, label) => {
    const toggle = mountLane(laneWith(fullAuto)).get('.full-auto-toggle')
    const explanation = toggle.get(`#${toggle.attributes('aria-describedby')}`)
    expect(toggle.text()).toContain(label)
    expect(toggle.text()).not.toMatch(/[●○]/)
    expect(toggle.attributes('title')).toContain(hoverState)
    expect(toggle.attributes('title')).toContain('Off overrides them')
    expect(explanation.text()).toBe(
      "Full auto: tickets with Full auto on run unattended in this lane. Off overrides them: no agent starts on its own, and finished tickets wait here. Tickets keep their own setting, and an agent that is already running isn't stopped. New tickets copy this lane's setting. Next Lane rules (and their Otherwise lane) set where a ticket moves when its work in the lane is finished."
    )
  })

  it('is absent when the lane hides the field', () => {
    preferences.value = { hiddenLaneModalFields: [], hiddenLaneModalFieldsByLane: { build: ['fullAuto'] } }
    expect(mountLane(laneWith(true)).find('.full-auto-toggle').exists()).toBe(false)
  })

  it('no longer has the body checkbox', () => {
    expect(mountLane(laneWith(true)).find('#lane-full-auto-label').exists()).toBe(false)
  })
})

describe('LaneSettingsModal header actions', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    shownBoard.value = emptyBoard
  })

  const headerButtonLabels = (lane: SwimLane) =>
    mountLane(lane).findAll('.ticket-modal-header .lane-modal-actions button').map((button) => button.text())

  const footerButtonLabels = (lane: SwimLane) =>
    mountLane(lane).findAll('.lane-modal-footer button').map((button) => button.attributes('aria-label') ?? button.text())

  it('keeps Publish in the header and puts the trashcan, Cancel and Done in the footer', () => {
    expect(headerButtonLabels(laneWith(false))).toEqual(['Publish'])
    expect(footerButtonLabels(laneWith(false))).toEqual(['Delete Build', 'Cancel', 'Done'])
  })

  it('emits delete from the trashcan, which says where the tickets go', async () => {
    const lane = laneWith(false)
    const modal = mountLane(lane)
    const trashcan = modal.get('.lane-modal-footer .ticket-delete')
    expect(trashcan.attributes('title')).toBe('Delete Build — its tickets move to No status')
    await trashcan.trigger('click')
    expect(modal.emitted('delete')).toEqual([[lane]])
  })

  it('shows the hint, Cancel and Done but no trashcan on the No status lane', () => {
    const unassignedLane = { ...laneWith(false), id: UNASSIGNED_LANE_ID }
    expect(headerButtonLabels(unassignedLane)).toEqual([])
    expect(footerButtonLabels(unassignedLane)).toEqual(['Cancel', 'Done'])
    expect(mountLane(unassignedLane).get('.ticket-modal-header .lane-modal-status').text()).toContain('This column always exists')
  })

  it('focuses the ✓ so Escape cancels Get update without reaching the modal', async () => {
    const pendingLink = { storeEntryId: 'entry', publishedAt: '', updatePending: true }
    shownBoard.value = { ...emptyBoard, laneStoreLinks: { build: pendingLink } }
    const modal = mountLane(laneWith(false), document.body)
    await modal.get('[aria-label="Get update for Build"]').trigger('click')
    const confirm = modal.get('[aria-label="Confirm get update for Build"]')
    expect(document.activeElement).toBe(confirm.element)
    await confirm.trigger('keydown', { key: 'Escape' })
    expect(modal.find('[aria-label="Get update for Build"]').exists()).toBe(true)
    modal.unmount()
  })

  it('confirms Get update only on a deliberate click', async () => {
    const pendingLink = { storeEntryId: 'entry', publishedAt: '', updatePending: true }
    shownBoard.value = { ...emptyBoard, laneStoreLinks: { build: pendingLink } }
    const modal = mountLane(laneWith(false), document.body)
    await modal.get('[aria-label="Get update for Build"]').trigger('click')
    const confirm = modal.get('[aria-label="Confirm get update for Build"]')
    expect(isHeldEnterIgnored(confirm.element)).toBe(true)
    await confirm.trigger('click', { detail: 2 })
    expect(getLaneUpdate).not.toHaveBeenCalled()
    await confirm.trigger('click', { detail: 1 })
    expect(getLaneUpdate).toHaveBeenCalledOnce()
  })

  it('shows the status line only once there is a store message', async () => {
    const modal = mountLane(laneWith(false))
    expect(modal.find('.lane-modal-status').exists()).toBe(false)
    await modal.get('[aria-label="Publish Build"]').trigger('click')
    await flushPromises()
    expect(modal.find('.ticket-modal-header .lane-modal-status').exists()).toBe(true)
  })
})

describe('LaneSettingsModal Next Lane routing', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    editLane.mockClear()
    preferences.value = { hiddenLaneModalFields: [], hiddenLaneModalFieldsByLane: {} }
  })

  const laneWithNextLane = (): SwimLane => ({ ...laneWith(false), nextLaneId: 'review' })
  const rulesTable = (wrapper: ReturnType<typeof mountLane>) => wrapper.findComponent(NextLaneRulesTable)

  it('has no standalone Next Lane select', () => {
    const wrapper = mountLane(laneWithNextLane())
    expect(wrapper.findAll('label').some((label) => label.text().startsWith('Next Lane'))).toBe(false)
    expect(wrapper.find('hr').exists()).toBe(false)
  })

  it("shows the lane's Next Lane as the rules table's Otherwise lane", () => {
    const table = rulesTable(mountLane(laneWithNextLane()))
    expect(table.props('hasOtherwise')).toBe(true)
    expect(table.props('otherwiseLaneId')).toBe('review')
  })

  it.each([['qa'], [undefined]])('saves Otherwise=%s as the lane Next Lane', (laneId) => {
    const lane = laneWithNextLane()
    rulesTable(mountLane(lane)).vm.$emit('update:otherwiseLaneId', laneId)
    expect(editLane).toHaveBeenCalledWith(lane, { nextLaneId: laneId })
  })

  it('hides the rules table with the Next Lane field', () => {
    preferences.value = { hiddenLaneModalFields: [], hiddenLaneModalFieldsByLane: { build: ['nextLane'] } }
    expect(rulesTable(mountLane(laneWithNextLane())).exists()).toBe(false)
  })
})

describe('LaneSettingsModal orchestrator prompt source', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    editLane.mockClear()
    updateWorkflowLane.mockClear()
    saveDefaultOrchestratorPrompt.mockClear()
    preferences.value = { hiddenLaneModalFields: [], hiddenLaneModalFieldsByLane: {} }
  })

  const ownPromptLane = (): SwimLane => ({ ...laneWith(false), currentAgentOrchestratorPrompt: 'Mine {{tickets}} {{ticket_numbers}}' })
  const buttonLabels = (wrapper: ReturnType<typeof mountLane>) => wrapper.findAll('.lane-prompt-actions button').map((button) => button.text())

  it('says a lane without its own prompt uses the app default, and shows it', () => {
    const wrapper = mountLane(laneWith(false))
    expect(wrapper.get('.lane-prompt-source').text()).toBe('Uses the app default')
    expect((wrapper.get('#lane-orchestrator-prompt').element as HTMLTextAreaElement).value).toBe(APP_DEFAULT)
    expect(wrapper.find('.lane-prompt-actions').exists()).toBe(false)
  })

  it('shows older lane instructions on top of the app default without offering to make them app-wide', () => {
    const wrapper = mountLane({ ...laneWith(false), orchestratorPrompt: '- Always ping QA' })
    expect((wrapper.get('#lane-orchestrator-prompt').element as HTMLTextAreaElement).value).toContain('- Always ping QA')
    expect(wrapper.find('.lane-prompt-actions').exists()).toBe(false)
  })

  it("says a lane with its own prompt runs it, and offers only Restore app default", () => {
    const wrapper = mountLane(ownPromptLane())
    expect(wrapper.get('.lane-prompt-source').text()).toBe("This lane's own prompt")
    expect(buttonLabels(wrapper)).toEqual(['Save as app default', 'Restore app default'])
    expect(wrapper.text()).not.toContain('Reset to default')
  })

  it('Restore app default clears only the lane prompt', async () => {
    const lane = ownPromptLane()
    await mountLane(lane).get('.lane-prompt-restore-app-default').trigger('click')
    expect(updateWorkflowLane).toHaveBeenCalledWith('/project', 'default', lane.id, { currentAgentOrchestratorPrompt: '' })
    expect(saveDefaultOrchestratorPrompt).not.toHaveBeenCalled()
  })

  it('Save as app default writes the typed text app-wide and clears the lane prompt', async () => {
    const lane = laneWith(false)
    const wrapper = mountLane(lane)
    const typedPrompt = 'New default {{tickets}} {{ticket_numbers}}'
    await wrapper.get('#lane-orchestrator-prompt').setValue(typedPrompt)
    await wrapper.get('.lane-prompt-save-default').trigger('click')
    await Promise.resolve()
    expect(saveDefaultOrchestratorPrompt).toHaveBeenCalledWith(typedPrompt)
    expect(updateWorkflowLane).toHaveBeenCalledWith('/project', 'default', lane.id, { currentAgentOrchestratorPrompt: '' })
  })

  it('Save as app default keeps the lane prompt when the save fails', async () => {
    saveDefaultOrchestratorPrompt.mockResolvedValueOnce(false)
    const lane = ownPromptLane()
    await mountLane(lane).get('.lane-prompt-save-default').trigger('click')
    await Promise.resolve()
    expect(updateWorkflowLane).not.toHaveBeenCalled()
  })
})

describe('LaneSettingsModal text held across a workflow switch (#308)', () => {
  const workflows = ['default', 'copy'].map((id) => ({ id, name: id, lanes: [] }))
  const showWorkflow = (activeWorkflowId: string) => {
    shownBoard.value = { ...emptyBoard, workflows, activeWorkflowId }
  }
  const PROMPT_VIEWS = { agent: 'text', orchestrator: 'text' } as const

  beforeEach(() => {
    setActivePinia(createPinia())
    updateWorkflowLane.mockClear()
    preferences.value = { hiddenLaneModalFields: [], hiddenLaneModalFieldsByLane: {} }
    Object.assign(lanePromptView, PROMPT_VIEWS)
    showWorkflow('default')
  })
  afterEach(() => {
    Object.assign(lanePromptView, PROMPT_VIEWS)
    shownBoard.value = emptyBoard
  })

  const textFields = [
    ['#lane-agent-prompt', { agentPrompt: 'typed' }],
    ['#lane-orchestrator-prompt', { currentAgentOrchestratorPrompt: 'typed', orchestratorPrompt: '' }],
    ['#lane-agent-file', { agentFilePath: 'typed' }],
    ['#lane-orchestrator-file', { orchestratorFilePath: 'typed' }]
  ] as const
  const typeWithoutBlur = async (wrapper: ReturnType<typeof mountLane>, selector: string) => {
    const field = wrapper.get(selector)
    const element = field.element as HTMLTextAreaElement
    element.value = 'typed'
    await field.trigger('input')
    return element
  }

  it.each(textFields)('saves %s to its own workflow and shows the other one\'s text', async (selector, patch) => {
    const lane = laneWith(false)
    const wrapper = mountLane(lane)
    const element = wrapper.get(selector).element as HTMLTextAreaElement
    const savedText = element.value
    await typeWithoutBlur(wrapper, selector)
    expect(updateWorkflowLane).not.toHaveBeenCalled()

    showWorkflow('copy')
    await wrapper.vm.$nextTick()

    expect(updateWorkflowLane.mock.calls).toEqual([['/project', 'default', lane.id, patch]])
    expect(element.value).toBe(savedText)
  })

  it.each(textFields)('saves %s to its own workflow when the switch closes the modal', async (selector, patch) => {
    const lane = laneWith(false)
    const wrapper = mountLane(lane)
    await typeWithoutBlur(wrapper, selector)
    showWorkflow('copy')
    wrapper.unmount()
    expect(updateWorkflowLane.mock.calls).toEqual([['/project', 'default', lane.id, patch]])
  })

  it('saves a Rules draft to its own workflow', async () => {
    lanePromptView.agent = 'rules'
    const lane = laneWith(false)
    const wrapper = mountLane(lane)
    wrapper.getComponent(PromptRulesEditor).vm.$emit('draft', '- typed')
    showWorkflow('copy')
    await wrapper.vm.$nextTick()
    expect(updateWorkflowLane.mock.calls).toEqual([['/project', 'default', lane.id, { agentPrompt: '- typed' }]])
  })

  it('ignores what a replaced Rules editor emits while it is removed', async () => {
    lanePromptView.agent = 'rules'
    const lane = laneWith(false)
    const wrapper = mountLane(lane)
    const replacedEditor = wrapper.getComponent(PromptRulesEditor)
    const { onSave, onDraft } = replacedEditor.vm.$.vnode.props as Record<string, (text: string) => void>
    replacedEditor.vm.$emit('draft', '- typed')
    showWorkflow('copy')
    await wrapper.vm.$nextTick()
    onDraft('- typed')
    onSave('- typed')
    wrapper.unmount()
    expect(updateWorkflowLane.mock.calls).toEqual([['/project', 'default', lane.id, { agentPrompt: '- typed' }]])
  })

  it('keeps Save as app default on the workflow it was clicked in', async () => {
    let finishSave = (_saved: boolean) => undefined as void
    saveDefaultOrchestratorPrompt.mockImplementationOnce(() => new Promise<boolean>((resolve) => (finishSave = resolve)))
    const lane = laneWith(false)
    const wrapper = mountLane(lane)
    await typeWithoutBlur(wrapper, '#lane-orchestrator-prompt')
    await wrapper.get('.lane-prompt-save-default').trigger('click')
    showWorkflow('copy')
    finishSave(true)
    await wrapper.vm.$nextTick()
    expect(updateWorkflowLane.mock.calls).toEqual([['/project', 'default', lane.id, { currentAgentOrchestratorPrompt: '' }]])
  })

  it('keeps typed text on screen when the saved text changes underneath it', async () => {
    const lane = laneWith(false)
    const wrapper = mountLane(lane)
    const element = await typeWithoutBlur(wrapper, '#lane-agent-file')
    await wrapper.setProps({ lane: { ...lane, agentFilePath: '/generated/AgentPrompt.md' } })
    expect(element.value).toBe('typed')
    wrapper.unmount()
    expect(updateWorkflowLane.mock.calls).toEqual([['/project', 'default', lane.id, { agentFilePath: 'typed' }]])
  })

  it('names the active workflow even when its row is missing from the list', async () => {
    showWorkflow('removed elsewhere')
    const lane = laneWith(false)
    const wrapper = mountLane(lane)
    await typeWithoutBlur(wrapper, '#lane-agent-prompt')
    wrapper.unmount()
    expect(updateWorkflowLane.mock.calls).toEqual([['/project', 'removed elsewhere', lane.id, { agentPrompt: 'typed' }]])
  })

  it('saves to the project it was typed in when the route changes first', async () => {
    const lane = laneWith(false)
    const wrapper = mountLane(lane)
    await typeWithoutBlur(wrapper, '#lane-agent-file')
    shownProjectPath.value = '/other-project'
    await wrapper.vm.$nextTick()
    shownProjectPath.value = '/project'
    expect(updateWorkflowLane.mock.calls).toEqual([['/project', 'default', lane.id, { agentFilePath: 'typed' }]])
  })

  it('drops typing that was undone and shows what was saved meanwhile', async () => {
    const lane = laneWith(false)
    const wrapper = mountLane(lane)
    const element = await typeWithoutBlur(wrapper, '#lane-agent-file')
    await wrapper.setProps({ lane: { ...lane, agentFilePath: '/generated/AgentPrompt.md' } })
    element.value = ''
    await wrapper.get('#lane-agent-file').trigger('input')
    expect(element.value).toBe('/generated/AgentPrompt.md')
    wrapper.unmount()
    expect(updateWorkflowLane).not.toHaveBeenCalled()
  })

  it('keeps a revert typed while the earlier save is still in flight', async () => {
    let finishSave = () => undefined as void
    updateWorkflowLane.mockImplementationOnce(() => new Promise<void>((resolve) => (finishSave = resolve)))
    const lane = laneWith(false)
    const wrapper = mountLane(lane)
    const element = await typeWithoutBlur(wrapper, '#lane-agent-file')
    const field = wrapper.get('#lane-agent-file')
    await field.trigger('change')
    element.value = ''
    await field.trigger('input')
    finishSave()
    await wrapper.setProps({ lane: { ...lane, agentFilePath: 'typed' } })
    await field.trigger('input')
    await field.trigger('change')
    expect(updateWorkflowLane.mock.calls.map((call) => call[3])).toEqual([{ agentFilePath: 'typed' }, { agentFilePath: '' }])
  })

  it('drops a Rules draft that was undone', async () => {
    lanePromptView.agent = 'rules'
    const lane = { ...laneWith(false), agentPrompt: 'Free text prompt.' }
    const wrapper = mountLane(lane)
    const editor = wrapper.getComponent(PromptRulesEditor)
    editor.vm.$emit('draft', '- Free text prompt.\n- x')
    editor.vm.$emit('draft', '- Free text prompt.')
    wrapper.unmount()
    expect(updateWorkflowLane).not.toHaveBeenCalled()
  })

  it('saves once on blur', async () => {
    const lane = laneWith(false)
    const wrapper = mountLane(lane)
    await typeWithoutBlur(wrapper, '#lane-agent-file')
    await wrapper.get('#lane-agent-file').trigger('change')
    wrapper.unmount()
    expect(updateWorkflowLane.mock.calls).toEqual([['/project', 'default', lane.id, { agentFilePath: 'typed' }]])
  })
})

describe('LaneSettingsModal on a locked workflow', () => {
  const lockBoard = (locked: boolean) => {
    const workflows = [{ id: 'default', name: 'Dev', lanes: [], locked }]
    shownBoard.value = { ...emptyBoard, workflows, activeWorkflowId: 'default' }
  }
  const PROMPT_VIEWS = { agent: 'text', orchestrator: 'text' } as const

  beforeEach(() => {
    setActivePinia(createPinia())
    updateWorkflowLane.mockClear()
    preferences.value = { hiddenLaneModalFields: [], hiddenLaneModalFieldsByLane: {} }
    Object.assign(lanePromptView, PROMPT_VIEWS)
  })
  afterEach(() => {
    shownBoard.value = emptyBoard
  })

  it('makes every text field read-only, disables every lane control and says why', () => {
    lockBoard(true)
    const modal = mount(LaneSettingsModal, { props: { lane: laneWith(false), neighbours: NO_NEIGHBOURS } })
    expect(modal.get('.lane-modal-locked').text()).toBe('Dev is locked')

    const editableFields = modal.findAll('.lane-modal :is(input:not([type=checkbox]), textarea)').filter((field) => {
      const element = field.element as HTMLInputElement
      return !element.readOnly && !element.disabled
    })
    const enabledChoices = modal
      .findAll('.lane-modal :is(select, input[type=checkbox])')
      .filter((field) => !(field.element as HTMLSelectElement).disabled)
    expect(editableFields.map((field) => field.html())).toEqual([])
    expect(enabledChoices.map((field) => field.html())).toEqual([])
    expect(modal.get('.ticket-delete').attributes()).toMatchObject({ disabled: '', title: 'Dev is locked' })
    expect(modal.get('.full-auto-toggle').attributes()).toMatchObject({ disabled: '', title: 'Dev is locked' })
  })

  it('drops text being typed when the workflow locks from another window', async () => {
    lockBoard(false)
    const modal = mountLane(laneWith(false))
    const field = modal.get<HTMLTextAreaElement>('#lane-agent-prompt')
    field.element.value = 'typed'
    await field.trigger('input')
    const savedName = modal.props('lane').name
    modal.get<HTMLInputElement>('.ticket-title-input').element.value = 'typed name'

    lockBoard(true)
    await modal.vm.$nextTick()

    expect(modal.get<HTMLTextAreaElement>('#lane-agent-prompt').element.value).toBe('')
    expect(modal.get<HTMLInputElement>('.ticket-title-input').element.value).toBe(savedName)
    modal.unmount()
    expect(updateWorkflowLane).not.toHaveBeenCalled()
  })
})

describe('LaneSettingsModal Cancel', () => {
  const PROMPT_VIEWS = { agent: 'text', orchestrator: 'text' } as const
  const showWorkflow = (locked: boolean, activeWorkflowId = 'default') => {
    const workflows = ['default', 'copy'].map((id) => ({ id, name: id, lanes: [], locked }))
    shownBoard.value = { ...emptyBoard, workflows, activeWorkflowId }
  }
  const savedLane: SwimLane = {
    ...laneWith(false),
    agentPrompt: 'Saved prompt',
    agentFilePath: '/saved.md',
    autoRunTerminalId: 'iterm2',
    orchestratorPollMinutes: 5,
    orchestratorPollActive: true,
    currentAgentOrchestratorPrompt: 'Mine {{tickets}} {{ticket_numbers}}',
    orchestratorPrompt: 'Old extras'
  }
  type LaneModal = ReturnType<typeof mountLane>
  const clickFooterButton = async (modal: LaneModal, label: string) => {
    const button = modal.findAll('.lane-modal-footer button').find((candidate) => candidate.text() === label)
    await button!.trigger('click')
  }
  const typeWithoutBlur = async (modal: LaneModal, selector: string, text: string) => {
    const field = modal.get(selector)
    ;(field.element as HTMLTextAreaElement).value = text
    await field.trigger('input')
  }
  const pollStepper = (modal: LaneModal) => modal.getComponent(OrchestratorPollStepper)

  beforeEach(() => {
    setActivePinia(createPinia())
    editLane.mockReset()
    updateWorkflowLane.mockReset()
    preferences.value = { hiddenLaneModalFields: [], hiddenLaneModalFieldsByLane: {} }
    Object.assign(lanePromptView, PROMPT_VIEWS)
    showWorkflow(false)
  })
  afterEach(() => {
    shownBoard.value = emptyBoard
  })

  const editRoutes: [string, (modal: LaneModal) => unknown, Partial<SwimLane>][] = [
    ['a select', (modal) => modal.findAll('select').at(-1)!.setValue('warp'), { autoRunTerminalId: 'iterm2' }],
    ['a field that was unset', (modal) => modal.getComponent(NextLaneRulesTable).vm.$emit('update:otherwiseLaneId', 'qa'), { nextLaneId: undefined }],
    ['a typed prompt', (modal) => modal.get('#lane-agent-prompt').setValue('typed'), { agentPrompt: 'Saved prompt' }],
    [
      'a typed orchestrator prompt',
      (modal) => modal.get('#lane-orchestrator-prompt').setValue('typed'),
      { currentAgentOrchestratorPrompt: savedLane.currentAgentOrchestratorPrompt, orchestratorPrompt: 'Old extras' }
    ],
    ['a poll step', (modal) => pollStepper(modal).vm.$emit('step', 1), { orchestratorPollMinutes: 5, orchestratorPollActive: true }],
    [
      'a followed app default',
      (modal) => modal.get('.lane-prompt-restore-app-default').trigger('click'),
      { currentAgentOrchestratorPrompt: savedLane.currentAgentOrchestratorPrompt }
    ],
    [
      'a prompt saved as app default',
      (modal) => modal.get('.lane-prompt-save-default').trigger('click'),
      { currentAgentOrchestratorPrompt: savedLane.currentAgentOrchestratorPrompt }
    ]
  ]

  it.each(editRoutes)('restores %s and closes', async (_route, edit, savedFields) => {
    const modal = mountLane(savedLane)
    await edit(modal)
    await flushPromises()
    editLane.mockClear()
    await clickFooterButton(modal, 'Cancel')
    expect(modal.emitted('close')).toHaveLength(1)
    expect(editLane.mock.calls).toEqual([[savedLane, savedFields]])
  })

  it('keeps stepping the poll while Enter is held (#459)', () => {
    const stepper = mount(OrchestratorPollStepper, {
      attachTo: document.body,
      props: { settings: {}, idPrefix: 'lane', poller: 'orchestrator', tooltip: '' }
    })
    const ignoredSteps = stepper.findAll('button').map((button) => isHeldEnterIgnored(button.element))
    expect(ignoredSteps).toEqual([false, false])
  })

  it('restores the value from before the first of several edits', async () => {
    const modal = mountLane(savedLane)
    await modal.get('.ticket-title-input').setValue('First')
    await modal.setProps({ lane: { ...savedLane, name: 'First' } })
    await modal.get('.ticket-title-input').setValue('Second')
    await clickFooterButton(modal, 'Cancel')
    expect(editLane.mock.lastCall?.[1]).toEqual({ name: 'Build' })
  })

  it('drops text still being typed', async () => {
    const modal = mountLane(savedLane)
    await typeWithoutBlur(modal, '#lane-agent-prompt', 'typed')
    await clickFooterButton(modal, 'Cancel')
    modal.unmount()
    expect(updateWorkflowLane).not.toHaveBeenCalled()
    expect(editLane).not.toHaveBeenCalled()
  })

  it('writes nothing without edits', async () => {
    const modal = mountLane(savedLane)
    await clickFooterButton(modal, 'Cancel')
    expect(modal.emitted('close')).toHaveLength(1)
    modal.unmount()
    expect(editLane).not.toHaveBeenCalled()
    expect(updateWorkflowLane).not.toHaveBeenCalled()
  })

  it('only closes when the workflow was locked after an edit', async () => {
    const modal = mountLane(savedLane)
    await modal.get('.ticket-title-input').setValue('Edited')
    editLane.mockClear()
    showWorkflow(true)
    await modal.vm.$nextTick()
    await clickFooterButton(modal, 'Cancel')
    expect(modal.emitted('close')).toHaveLength(1)
    expect(editLane).not.toHaveBeenCalled()
  })

  it.each([
    ['another lane', (modal: LaneModal) => modal.setProps({ lane: { ...savedLane, id: 'review' } })],
    ['another workflow', (modal: LaneModal) => {
      showWorkflow(false, 'copy')
      return modal.vm.$nextTick()
    }]
  ])('covers only edits made after moving to %s', async (_target, move) => {
    const modal = mountLane(savedLane)
    await modal.get('.ticket-title-input').setValue('Edited')
    await typeWithoutBlur(modal, '#lane-agent-prompt', 'typed')
    await move(modal)
    editLane.mockClear()
    await clickFooterButton(modal, 'Cancel')
    expect(updateWorkflowLane).toHaveBeenCalledOnce()
    expect(editLane).not.toHaveBeenCalled()
  })

  it.each([[true, 0], [false, 1]])('after Get update succeeded=%s restores %i time(s)', async (succeeded, restoreCount) => {
    const pendingLink = { storeEntryId: 'entry', publishedAt: '', updatePending: true }
    shownBoard.value = { ...shownBoard.value, laneStoreLinks: { build: pendingLink } }
    getLaneUpdate.mockResolvedValueOnce(succeeded)
    const modal = mountLane(savedLane)
    await modal.get('.ticket-title-input').setValue('Edited')
    await modal.get('[aria-label="Get update for Build"]').trigger('click')
    await modal.get('[aria-label="Confirm get update for Build"]').trigger('click', { detail: 1 })
    await flushPromises()
    editLane.mockClear()
    await clickFooterButton(modal, 'Cancel')
    expect(editLane).toHaveBeenCalledTimes(restoreCount)
  })

  it('stops a pending Save as app default from clearing the restored prompt', async () => {
    let finishSave = (_saved: boolean) => undefined as void
    saveDefaultOrchestratorPrompt.mockImplementationOnce(() => new Promise<boolean>((resolve) => (finishSave = resolve)))
    const modal = mountLane(savedLane)
    await modal.get('.lane-prompt-save-default').trigger('click')
    await clickFooterButton(modal, 'Cancel')
    finishSave(true)
    await flushPromises()
    expect(updateWorkflowLane).not.toHaveBeenCalled()
  })

  it('still follows a new app default after another lane is cancelled', async () => {
    let finishSave = (_saved: boolean) => undefined as void
    saveDefaultOrchestratorPrompt.mockImplementationOnce(() => new Promise<boolean>((resolve) => (finishSave = resolve)))
    const modal = mountLane(savedLane)
    await modal.get('.lane-prompt-save-default').trigger('click')
    await modal.setProps({ lane: { ...savedLane, id: 'review' } })
    await clickFooterButton(modal, 'Cancel')
    finishSave(true)
    await flushPromises()
    expect(updateWorkflowLane.mock.lastCall?.slice(2)).toEqual(['build', { currentAgentOrchestratorPrompt: '' }])
  })

  it.each([
    ['global rule made lane-only', '- Global rule\n- Lane rule'],
    ['lane rule made global', '']
  ])('keeps a %s, so the rule is neither lost nor doubled', async (_move, promptAfterMove) => {
    lanePromptView.agent = 'rules'
    const modal = mountLane({ ...savedLane, agentPrompt: '- Lane rule' })
    const rulesEditor = modal.getComponent(PromptRulesEditor)
    rulesEditor.vm.$emit('save', promptAfterMove)
    rulesEditor.vm.$emit('ruleScopeMoved')
    rulesEditor.vm.$emit('save', 'edited after the move')
    await flushPromises()
    await clickFooterButton(modal, 'Cancel')
    expect(editLane.mock.lastCall?.[1]).toEqual({ agentPrompt: promptAfterMove })
  })

  it('Done keeps edits', async () => {
    const modal = mountLane(savedLane)
    await modal.get('.ticket-title-input').setValue('Edited')
    await clickFooterButton(modal, 'Done')
    expect(modal.emitted('close')).toHaveLength(1)
    expect(editLane.mock.calls).toEqual([[savedLane, { name: 'Edited' }]])
  })
})

describe('LaneSettingsModal accepting a proposed prompt change (#425)', () => {
  const PROMPT_VIEWS = { agent: 'text', orchestrator: 'text' } as const
  const lane = { ...laneWith(false), agentPrompt: 'saved' }

  beforeEach(() => {
    setActivePinia(createPinia())
    editLane.mockClear()
    updateWorkflowLane.mockReset().mockResolvedValue(true)
    shownBoard.value = emptyBoard
    preferences.value = { hiddenLaneModalFields: [], hiddenLaneModalFieldsByLane: {} }
    Object.assign(lanePromptView, PROMPT_VIEWS)
  })
  afterEach(() => {
    shownBoard.value = emptyBoard
  })

  const proposalsOf = (modal: ReturnType<typeof mountLane>) => modal.getComponent(PromptProposals)
  const agentText = (modal: ReturnType<typeof mountLane>) => (modal.get('#lane-agent-prompt').element as HTMLTextAreaElement).value

  it('matches against unsaved typing, saves the result, and Cancel restores the saved text', async () => {
    const modal = mountLane(lane)
    const promptBox = modal.get('#lane-agent-prompt')
    ;(promptBox.element as HTMLTextAreaElement).value = 'saved\ntyped'
    await promptBox.trigger('input')
    expect(proposalsOf(modal).props('prompts').agent).toBe('saved\ntyped')

    void proposalsOf(modal).props('savePrompt')('agent', 'accepted\ntyped')
    await flushPromises()
    expect(updateWorkflowLane.mock.calls).toEqual([['/project', 'default', 'build', { agentPrompt: 'accepted\ntyped' }]])

    await modal.findAll('.lane-modal-footer button').find((button) => button.text() === 'Cancel')?.trigger('click')
    expect(editLane.mock.lastCall?.[1]).toEqual({ agentPrompt: 'saved' })
  })

  it('gives a lane on the app default its own prompt, and leaves the default alone', async () => {
    const modal = mountLane(lane)
    expect(proposalsOf(modal).props('prompts').orchestrator).toBe(APP_DEFAULT)
    void proposalsOf(modal).props('savePrompt')('orchestrator', `${APP_DEFAULT}\nadded`)
    await flushPromises()
    expect(updateWorkflowLane.mock.lastCall?.[3]).toEqual({ currentAgentOrchestratorPrompt: `${APP_DEFAULT}\nadded`, orchestratorPrompt: '' })
  })

  it('saves nothing while the workflow is locked', async () => {
    shownBoard.value = { ...emptyBoard, workflows: [{ id: 'default', name: 'default', lanes: [], locked: true }], activeWorkflowId: 'default' }
    const modal = mountLane(lane)
    void proposalsOf(modal).props('savePrompt')('agent', 'accepted')
    await flushPromises()
    expect(updateWorkflowLane).not.toHaveBeenCalled()
    expect(agentText(modal)).toBe('saved')
  })

  it('keeps the second accept in view while the first one lands', async () => {
    const finishSave: ((saved: boolean) => void)[] = []
    updateWorkflowLane.mockImplementation(() => new Promise<boolean>((resolve) => finishSave.push(resolve)))
    const modal = mountLane(lane)
    void proposalsOf(modal).props('savePrompt')('agent', 'first')
    void proposalsOf(modal).props('savePrompt')('agent', 'first and second')

    await modal.setProps({ lane: { ...lane, agentPrompt: 'first' } })
    finishSave[0](true)
    await flushPromises()
    expect(agentText(modal)).toBe('first and second')

    await modal.setProps({ lane: { ...lane, agentPrompt: 'first and second' } })
    finishSave[1](true)
    await flushPromises()
    expect(agentText(modal)).toBe('first and second')
    await modal.setProps({ lane: { ...lane, agentPrompt: 'edited elsewhere' } })
    expect(agentText(modal)).toBe('edited elsewhere')
  })

  it('goes back to the saved text when the second accept fails to save', async () => {
    const settleSave: ((saved: boolean) => void)[] = []
    updateWorkflowLane.mockImplementation(() => new Promise<boolean>((resolve) => settleSave.push(resolve)))
    const modal = mountLane(lane)
    void proposalsOf(modal).props('savePrompt')('agent', 'first')
    void proposalsOf(modal).props('savePrompt')('agent', 'first and second')
    await modal.setProps({ lane: { ...lane, agentPrompt: 'first' } })
    settleSave[0](true)
    settleSave[1](false)
    await flushPromises()
    expect(agentText(modal)).toBe('first')
  })

  it('goes back to the typed text, still unsaved, when the accept fails', async () => {
    updateWorkflowLane.mockResolvedValue(false)
    const modal = mountLane(lane)
    const promptBox = modal.get('#lane-agent-prompt')
    ;(promptBox.element as HTMLTextAreaElement).value = 'saved\ntyped'
    await promptBox.trigger('input')
    expect(await proposalsOf(modal).props('savePrompt')('agent', 'accepted\ntyped')).toBe(false)
    await flushPromises()
    expect(agentText(modal)).toBe('saved\ntyped')
    modal.unmount()
    expect(updateWorkflowLane.mock.lastCall?.[3]).toEqual({ agentPrompt: 'saved\ntyped' })
  })
})
