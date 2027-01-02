// @vitest-environment happy-dom
import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { computed, reactive, ref } from 'vue'

import type { ProjectBoard, SwimLane, Ticket } from '@/shared/projectTypes'
import TicketWaitFields from './TicketWaitFields.vue'

const lane = (id: string, name: string, extra: Partial<SwimLane> = {}): SwimLane => ({ id, name, agentPrompt: '', agentFilePath: '', fullAuto: true, ...extra })
const ticket = (number: number, laneId: string, extra: Partial<Ticket> = {}): Ticket => ({
  id: `t${number}`,
  number,
  laneId,
  title: `Ticket ${number}`,
  description: '',
  createdAt: '2026-01-01T00:00:00.000Z',
  fullAuto: true,
  ...extra
})
const LANES = [lane('design', 'Design'), lane('in-development', 'Building'), lane('done', 'Done', { closesTicket: true })]

const board = ref<ProjectBoard>({ lanes: LANES, tickets: [] })
const store = reactive<{ error: string | null; notice: string | null }>({ error: null, notice: null })
vi.mock('./boardContext', () => ({
  useBoardContext: () => ({
    store,
    board: computed(() => board.value),
    pickableLanes: () => board.value.lanes,
    laneName: (laneId: string) => board.value.lanes.find((boardLane) => boardLane.id === laneId)?.name ?? laneId
  })
}))

const save = vi.fn(async () => true)
const mountFields = (waiting: Ticket, otherTickets: Ticket[], lanes = LANES) => {
  board.value = { lanes, tickets: [waiting, ...otherTickets] }
  return mount(TicketWaitFields, { props: { ticket: waiting, save } })
}

beforeEach(() => {
  save.mockReset().mockResolvedValue(true)
  store.error = null
  store.notice = null
})

describe('#392 TicketWaitFields', () => {
  it('lists open tickets by lane and turns off the ones that would loop', () => {
    const others = [ticket(1, 'design'), ticket(3, 'in-development', { waitsFor: [2] }), ticket(4, 'done')]
    const picker = mountFields(ticket(2, 'design'), others).get('[data-field="waits-for"]')
    expect(picker.findAll('optgroup').map((group) => group.attributes('label'))).toEqual(['Design', 'Building'])
    const options = picker.findAll('option').map((option) => [option.text(), option.attributes('disabled') !== undefined])
    expect(options).toEqual([
      ['Add a ticket…', false],
      ['#1 Ticket 1', false],
      ['#3 Ticket 3 (already waits for #2)', true]
    ])
  })

  it('adds the picked ticket and shows no hold lane before that', async () => {
    const fields = mountFields(ticket(2, 'design'), [ticket(1, 'design')])
    expect(fields.find('[data-field="hold-lane"]').exists()).toBe(false)
    await fields.get('[data-field="waits-for"]').setValue('1')
    expect(save).toHaveBeenCalledWith({ waitsFor: [1] })
  })

  it('shows what is awaited, the default lane by its real name, and what happens next', () => {
    const text = mountFields(ticket(2, 'in-development', { waitsFor: [1] }), [ticket(1, 'design')]).text()
    expect(text).toContain('#1 Ticket 1 · Design')
    expect(text).toContain('Building (default)')
    expect(text).toContain('Held in this lane. Its agent starts by itself when #1 is finished.')
  })

  it('tells the user to start a held ticket once its last wait is removed', async () => {
    const fields = mountFields(ticket(2, 'in-development', { waitsFor: [1] }), [ticket(1, 'design')])
    await fields.get('[aria-label="Stop waiting for #1"]').trigger('click')
    await flushPromises()
    expect(save).toHaveBeenCalledWith({ waitsFor: undefined })
    expect(store.notice).toBe('#2 no longer waits. Start it with Run.')
  })

  it('asks for a hold lane first on a board with no default, then saves both together', async () => {
    const lanes = [lane('todo', 'To do'), lane('build', 'Build')]
    const fields = mountFields(ticket(2, 'todo'), [ticket(1, 'todo')], lanes)
    expect(fields.get('[data-field="waits-for"]').attributes('disabled')).toBeDefined()
    expect(fields.text()).toContain('Pick a hold lane first. This board has no default one.')
    await fields.get('[data-field="hold-lane"]').setValue('build')
    expect(save).not.toHaveBeenCalled()
    await fields.get('[data-field="waits-for"]').setValue('1')
    expect(save).toHaveBeenCalledWith({ waitsFor: [1], holdLaneId: 'build' })
    await flushPromises()
    const movedHoldLane = ticket(2, 'todo', { waitsFor: [1], holdLaneId: 'todo' })
    board.value = { lanes, tickets: [movedHoldLane, ticket(1, 'todo'), ticket(3, 'todo')] }
    await fields.setProps({ ticket: movedHoldLane })
    await fields.get('[data-field="waits-for"]').setValue('3')
    expect(save).toHaveBeenLastCalledWith({ waitsFor: [1, 3] })
  })

  it.each([
    ['another lane', undefined, 'design', 'design'],
    ['the default lane', 'design', 'in-development', undefined]
  ])('saves %s picked as the hold lane of a waiting ticket', async (_case, holdLaneId, pickedLaneId, savedLaneId) => {
    const fields = mountFields(ticket(2, 'design', { waitsFor: [1], holdLaneId }), [ticket(1, 'design')])
    await fields.get('[data-field="hold-lane"]').setValue(pickedLaneId)
    expect(save.mock.calls).toStrictEqual([[{ holdLaneId: savedLaneId }]])
  })

  it('shows a refused save under the list instead of in the banner', async () => {
    save.mockImplementation(async () => {
      store.error = 'That makes a loop.'
      return false
    })
    const fields = mountFields(ticket(2, 'design'), [ticket(1, 'design')])
    await fields.get('[data-field="waits-for"]').setValue('1')
    await flushPromises()
    expect(fields.get('[role="alert"]').text()).toBe('That makes a loop.')
    expect(store.error).toBeNull()
  })
})
