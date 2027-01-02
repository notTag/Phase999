// @vitest-environment happy-dom
import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import type { ProjectBoard, SwimLane, Ticket } from '@/shared/projectTypes'
import TicketContextMenu from './TicketContextMenu.vue'

const emptyBoard: ProjectBoard = { lanes: [], tickets: [], workflows: [] }
const board = ref(emptyBoard)
const laneColumns = ref<SwimLane[]>([])
const store = { agentRunning: {} as Record<string, boolean>, agentKilling: {} as Record<string, boolean> }

vi.mock('./boardContext', () => ({ useBoardContext: () => ({ store, board, pickableLanes: () => laneColumns.value }) }))

const ticket = { id: 't1', number: 1, title: 'Card', laneId: 'todo' } as Ticket

const mountMenu = (tickets = [ticket]) => {
  const laneBody = document.createElement('div')
  document.body.appendChild(laneBody)
  const wrapper = mount(TicketContextMenu, {
    props: { tickets, position: { x: 10, y: 10 } },
    attachTo: document.body
  })
  return { wrapper, laneBody }
}

const closeCount = (wrapper: ReturnType<typeof mountMenu>['wrapper']) => wrapper.emitted('close')?.length ?? 0

describe('TicketContextMenu outside scrolling', () => {
  afterEach(() => {
    document.body.innerHTML = ''
  })

  it('stays open when a lane scrolls from a layout change', () => {
    const { wrapper, laneBody } = mountMenu()
    laneBody.dispatchEvent(new Event('scroll'))
    expect(closeCount(wrapper)).toBe(0)
    wrapper.unmount()
  })

  it('closes on a wheel outside the menu', () => {
    const { wrapper, laneBody } = mountMenu()
    laneBody.dispatchEvent(new WheelEvent('wheel', { bubbles: true }))
    expect(closeCount(wrapper)).toBe(1)
    wrapper.unmount()
  })

  it('stays open on a wheel inside the menu', () => {
    const { wrapper } = mountMenu()
    wrapper.element.dispatchEvent(new WheelEvent('wheel', { bubbles: true }))
    expect(closeCount(wrapper)).toBe(0)
    wrapper.unmount()
  })
})

describe('TicketContextMenu items', () => {
  const laneNamed = (id: string, name: string) => ({ id, name, agentPrompt: '', agentFilePath: '' }) as SwimLane
  const todo = laneNamed('todo', 'To do')
  const done = laneNamed('done', 'Done')
  const devFlow = { id: 'dev', name: 'Dev', lanes: [todo, done] }
  const shipFlow = { id: 'ship', name: 'Ship', lanes: [{ id: 'prod', name: 'Prod' }] }
  const emptyFlow = { id: 'empty', name: 'Empty', lanes: [] }
  const itemsIn = (wrapper: ReturnType<typeof mountMenu>['wrapper'], menuName: string) =>
    wrapper.findAll<HTMLButtonElement>(`[data-menu="${menuName}"]`)
  const textAndDisabled = (wrapper: ReturnType<typeof mountMenu>['wrapper'], menuName: string) =>
    itemsIn(wrapper, menuName).map((item) => [item.text(), item.element.disabled])

  beforeEach(() => {
    laneColumns.value = [todo, done]
    board.value = { lanes: [todo, done], tickets: [ticket], workflows: [devFlow, shipFlow, emptyFlow], activeWorkflowId: 'dev' }
    store.agentRunning = {}
  })

  afterEach(() => {
    laneColumns.value = []
    board.value = emptyBoard
    document.body.innerHTML = ''
  })

  it('moves to a picked lane, with the current one turned off', async () => {
    const { wrapper } = mountMenu()
    await wrapper.get('[data-submenu="lanes"]').trigger('click')
    expect(textAndDisabled(wrapper, 'lanes')).toEqual([['To do (current)', true], ['Done', false]])
    await itemsIn(wrapper, 'lanes')[1].trigger('click')
    expect(wrapper.emitted('moveToLane')).toEqual([['done']])
    wrapper.unmount()
  })

  it('offers every lane when the picked tickets sit in different ones', async () => {
    const { wrapper } = mountMenu([ticket, { ...ticket, id: 't2', number: 2, laneId: 'done' }])
    await wrapper.get('[data-submenu="lanes"]').trigger('click')
    expect(textAndDisabled(wrapper, 'lanes')).toEqual([['To do', false], ['Done', false]])
    wrapper.unmount()
  })

  it('moves to a picked workflow and says why another cannot be picked', async () => {
    const { wrapper } = mountMenu()
    await wrapper.get('[data-submenu="workflows"]').trigger('click')
    expect(textAndDisabled(wrapper, 'workflows')).toEqual([
      ['Dev (Already in this workflow)', true],
      ['Ship', false],
      ['Empty (Has no lanes)', true]
    ])
    await itemsIn(wrapper, 'workflows')[1].trigger('click')
    expect(wrapper.emitted('pickWorkflow')).toEqual([[shipFlow]])
    wrapper.unmount()
  })

  it('keeps a ticket in its workflow while its agent runs', async () => {
    store.agentRunning = { t1: true }
    const { wrapper } = mountMenu()
    await wrapper.get('[data-submenu="workflows"]').trigger('click')
    expect(textAndDisabled(wrapper, 'workflows')[1]).toEqual(['Ship (Agent running)', true])
    wrapper.unmount()
  })

  it('offers Kill agent only for one ticket with a running agent', async () => {
    const agentRun = { laneId: 'todo', at: 'x', status: 'running', output: '', mode: 'headless', sessionId: 'session' }
    const runningTicket = { ...ticket, agentRun } as Ticket
    const { wrapper } = mountMenu([runningTicket])
    await wrapper.get('.kill-agent-item').trigger('click')
    expect(wrapper.emitted('killAgent')).toHaveLength(1)
    wrapper.unmount()

    for (const tickets of [[ticket], [runningTicket, ticket]]) {
      const { wrapper: menuWithoutKill } = mountMenu(tickets)
      expect(menuWithoutKill.find('.kill-agent-item').exists()).toBe(false)
      menuWithoutKill.unmount()
    }
  })
})
