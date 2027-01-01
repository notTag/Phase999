// @vitest-environment happy-dom
import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { computed, ref } from 'vue'
import type { ProjectBoard, SwimLane } from '@/shared/projectTypes'
import TicketGraph from './TicketGraph.vue'

const emptyBoard = { lanes: [], tickets: [] }
const openBoard = ref<Partial<ProjectBoard>>(emptyBoard)
const openBoardPath = ref('/code/app')
const setGlobalRules = vi.fn(async (_projectPath: string, _rules: string[]) => {})
const appDefaultPrompt = '- Watch {{tickets}}'
const lockedReason = ref('')

vi.mock('@/components/board/boardContext', () => ({
  useBoardContext: () => ({
    board: openBoard,
    projectPath: openBoardPath,
    globalRulesSavers: computed(() => {
      const savedBoardPath = openBoardPath.value
      const save = (rules: string[]) => setGlobalRules(savedBoardPath, rules)
      return { agent: save, orchestrator: save }
    }),
    activeWorkflowLockedReason: lockedReason,
    appDefaultOrchestratorPromptFor: () => appDefaultPrompt
  })
}))

const laneWith = (orchestratorFields: Partial<SwimLane>): SwimLane =>
  ({ id: 'build', name: 'Build', position: 0, agentPrompt: '', agentFilePath: '', orchestratorPrompt: '', ...orchestratorFields }) as SwimLane

const mountWithLaneSelected = async (lane: SwimLane) => {
  const wrapper = mount(TicketGraph, {
    props: { projectName: 'Project', lanes: [lane], boardLanes: [lane], tickets: [], ticketOpen: false }
  })
  await wrapper.get('.graph-list-item').trigger('click')
  return wrapper
}

type GraphWrapper = Awaited<ReturnType<typeof mountWithLaneSelected>>

const orchestratorSection = (wrapper: GraphWrapper) => wrapper.get('section[aria-label="Orchestrator prompt"]')
const saveOrchestratorRules = (wrapper: GraphWrapper, prompt: string) =>
  wrapper.findAllComponents({ name: 'PromptRulesEditor' })[1].vm.$emit('save', prompt)

describe('TicketGraph orchestrator prompt', () => {
  it('shows the prompt Lane Settings shows: the lane prompt, else the app default', async () => {
    const ownPrompt = await mountWithLaneSelected(laneWith({ currentAgentOrchestratorPrompt: '- Mine {{tickets}}' }))
    expect(orchestratorSection(ownPrompt).findAll('textarea').map((rule) => rule.element.value)).toEqual(['Mine {{tickets}}'])
    const appDefault = await mountWithLaneSelected(laneWith({}))
    expect(orchestratorSection(appDefault).findAll('textarea').map((rule) => rule.element.value)).toEqual(['Watch {{tickets}}'])
  })

  it('shows rules saved by older graph versions so they can be edited', async () => {
    const wrapper = await mountWithLaneSelected(laneWith({ orchestratorPrompt: '- Never merge on Fridays' }))
    const ruleTexts = orchestratorSection(wrapper).findAll('textarea').map((rule) => rule.element.value)
    expect(ruleTexts).toContain('Never merge on Fridays')
  })

  it('saves an added rule as the lane prompt', async () => {
    const lane = laneWith({})
    const wrapper = await mountWithLaneSelected(lane)
    saveOrchestratorRules(wrapper, '- Watch {{tickets}}\n- Never merge on Fridays')
    expect(wrapper.emitted('editLane')).toEqual([
      [lane, { currentAgentOrchestratorPrompt: '- Watch {{tickets}}\n- Never merge on Fridays', orchestratorPrompt: '' }]
    ])
  })

  it('drops the lane prompt when the rules match the app default', async () => {
    const lane = laneWith({ currentAgentOrchestratorPrompt: '- Old' })
    const wrapper = await mountWithLaneSelected(lane)
    saveOrchestratorRules(wrapper, appDefaultPrompt)
    expect(wrapper.emitted('editLane')).toEqual([[lane, { currentAgentOrchestratorPrompt: '', orchestratorPrompt: '' }]])
  })

  it('warns when the prompt has no ticket token, like Lane Settings', async () => {
    const wrapper = await mountWithLaneSelected(laneWith({ currentAgentOrchestratorPrompt: '- Just vibes' }))
    expect(orchestratorSection(wrapper).text()).toContain("Missing {{tickets}}, {{ticket_numbers}}: the orchestrator won't know which tickets to watch.")
  })
})

describe('TicketGraph rule typing and global rule saves (#369)', () => {
  const agentRules = (graph: GraphWrapper) =>
    graph.findAll<HTMLTextAreaElement>('section[aria-label="Agent prompt"] textarea').map((field) => field.element.value)
  const typeFirstAgentRule = async (graph: GraphWrapper, text: string) => {
    const field = graph.get<HTMLTextAreaElement>('section[aria-label="Agent prompt"] textarea')
    field.element.value = text
    await field.trigger('input')
  }

  afterEach(() => {
    openBoard.value = emptyBoard
    openBoardPath.value = '/code/app'
    setGlobalRules.mockReset()
  })

  it.each([
    ['without global rules', undefined, ['Typed']],
    ['with global rules', ['Global'], ['Typed', 'Lane rule']]
  ])('keeps a rule being typed when the graph updates, %s', async (_case, globalAgentRules, expectedRules) => {
    openBoard.value = { ...emptyBoard, globalAgentRules }
    const graph = await mountWithLaneSelected(laneWith({ agentPrompt: '- Lane rule' }))
    await typeFirstAgentRule(graph, 'Typed')
    await graph.setProps({ projectName: 'Renamed' })
    expect(agentRules(graph)).toEqual(expectedRules)
  })

  it("keeps one board's rules out of another that has the same lane id", async () => {
    openBoard.value = { ...emptyBoard, globalAgentRules: ['A1', 'A2'] }
    setGlobalRules.mockReturnValue(new Promise(() => {}))
    const graph = await mountWithLaneSelected(laneWith({}))
    await graph.get('[aria-label="Delete rule 1"]').trigger('click')
    await typeFirstAgentRule(graph, 'A2 typed')

    openBoard.value = { ...emptyBoard, globalAgentRules: ['B1'] }
    openBoardPath.value = '/code/other'
    await flushPromises()

    expect(agentRules(graph)).toEqual(['B1'])
    expect(setGlobalRules.mock.calls).toEqual([['/code/app', ['A2']], ['/code/app', ['A2 typed']]])
  })
})

describe('TicketGraph on a locked workflow', () => {
  afterEach(() => {
    lockedReason.value = ''
  })
  const lanes = [laneWith({ nextLaneId: 'qa' }), laneWith({ id: 'qa', name: 'QA' })]
  const mountGraph = () =>
    mount(TicketGraph, { props: { projectName: 'Project', lanes, boardLanes: lanes, tickets: [], ticketOpen: false } })
  const removeArrowByKey = async (graph: ReturnType<typeof mountGraph>) => {
    await graph.get('.graph-edge-hit').trigger('click')
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true }))
  }

  it('removes an arrow only while unlocked', async () => {
    const graph = mountGraph()
    await removeArrowByKey(graph)
    expect(graph.emitted('editLane')).toStrictEqual([[lanes[0], { nextLaneId: undefined }]])
    graph.unmount()

    lockedReason.value = 'Dev is locked'
    const lockedGraph = mountGraph()
    await removeArrowByKey(lockedGraph)
    expect(lockedGraph.emitted('editLane')).toBeUndefined()
    expect(lockedGraph.get('.graph-edge-delete').attributes()).toMatchObject({ disabled: '', title: 'Dev is locked' })
    expect(lockedGraph.get('.graph-add-lane').attributes('disabled')).toBeDefined()
    expect(lockedGraph.get('.graph-dot').attributes('title')).toBe('Dev is locked')
  })
})

describe('TicketGraph pointer and keyboard edits', () => {
  const build = laneWith({ nextLaneId: 'qa', graphPosition: { x: 100, y: 100 } })
  const qa = laneWith({ id: 'qa', name: 'QA', graphPosition: { x: 400, y: 100 } })
  const lanes = [build, qa]
  const mountGraph = () =>
    mount(TicketGraph, {
      attachTo: document.body,
      props: { projectName: 'Project', lanes, boardLanes: lanes, tickets: [], ticketOpen: false }
    })
  const firePointer = (type: string, clientX: number, clientY: number) =>
    window.dispatchEvent(new PointerEvent(type, { clientX, clientY }))

  afterEach(() => {
    vi.restoreAllMocks()
    document.body.innerHTML = ''
  })

  it('leaves the picked arrow alone when Delete is pressed in a text field', async () => {
    const graph = mountGraph()
    await graph.get('.graph-edge-hit').trigger('click')
    const field = document.createElement('textarea')
    document.body.append(field)
    field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true }))
    expect(graph.emitted('editLane')).toBeUndefined()
    graph.unmount()
  })

  it.each([
    ["another lane's dot", 'build', 'qa', [[build, { nextLaneId: 'qa' }]]],
    ['its own dot', 'build', 'build', undefined],
    ['empty canvas', 'build', undefined, undefined]
  ])('sets the Next Lane by dragging a dot onto %s', async (_target, fromLaneId, toLaneId, edits) => {
    const graph = mountGraph()
    const dropTarget = toLaneId ? graph.get(`[data-dot-lane-id="${toLaneId}"]`).element : document.body
    document.elementFromPoint = () => dropTarget
    await graph.get(`.graph-dot-right[data-dot-lane-id="${fromLaneId}"]`).trigger('pointerdown', { button: 0 })
    firePointer('pointerup', 400, 100)
    expect(graph.emitted('editLane')).toEqual(edits)
    graph.unmount()
  })

  it.each([
    ['saves where a lane is dropped', [130, 145], [[build, { graphPosition: { x: 130, y: 145 } }]]],
    ['keeps a dropped lane on the canvas', [-900, -900], [[build, { graphPosition: { x: 0, y: 29 } }]]],
    ['treats a tiny move as a click', [102, 101], undefined]
  ])('%s', async (_case, [clientX, clientY], edits) => {
    document.elementFromPoint = () => null
    const graph = mountGraph()
    await graph.get('.graph-node').trigger('pointerdown', { button: 0, clientX: 100, clientY: 100 })
    firePointer('pointermove', clientX, clientY)
    firePointer('pointerup', clientX, clientY)
    expect(graph.emitted('editLane')).toEqual(edits)
    graph.unmount()
  })
})
