// @vitest-environment happy-dom
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { phase999Api } from '@/services/phase999Api'
import { getBoard, UNASSIGNED_LANE_ID, type RestoredTicket, type Ticket, type TrashedTicket } from '@/shared/projectTypes'
import { useProjectsStore } from '@/stores/projects'
import { hideLane, PROJECT_PATH, stateWithTicketIn } from '@/stores/projectsStoreHarness'
import { restoredText } from './trashText'
import TrashModal from './TrashModal.vue'

vi.mock('vue-router', () => ({
  useRoute: () => ({ params: { projectPath: encodeURIComponent('/code/app') }, query: {} })
}))

const trashed = (number: number): TrashedTicket => ({
  id: `t${number}`,
  number,
  title: `Ticket ${number}`,
  laneId: 'dev',
  laneName: 'In Development',
  deletedAt: `2026-12-30T10:00:0${number}.000Z`
})
const ticketOf = ({ id, number, title, laneId }: TrashedTicket, extra: Partial<Ticket> = {}): Ticket => ({
  id, number, title, laneId, description: '', createdAt: '2026-01-01T00:00:00.000Z', restoredAt: '2026-12-31T00:00:00.000Z', ...extra
})

let modal: VueWrapper
let inTrash: TrashedTicket[]
const show = async () => {
  modal = mount(TrashModal, { attachTo: document.body })
  await flushPromises()
}
const button = (label: string) => modal.findAll('button').find((candidate) => candidate.text() === label)!
const rowButton = (number: number, label: string) =>
  modal.get(`[data-trashed-id="t${number}"]`).findAll('button').find((candidate) => candidate.text() === label)!
const shownNumbers = () => modal.findAll('.trash-row-number').map((number) => number.text())
const resultText = () => modal.find('.trash-result').text()
const press = async (target: ReturnType<typeof button>) => {
  ;(target.element as HTMLElement).focus()
  await target.trigger('click')
  await flushPromises()
}
const confirm = (label: string) => press(modal.get('[role="alertdialog"]').findAll('button').find((candidate) => candidate.text() === label)!)
const focusedRow = () => (document.activeElement as HTMLElement).dataset.trashedId

beforeEach(() => {
  setActivePinia(createPinia())
  const store = useProjectsStore()
  store.loaded = true
  store.state = stateWithTicketIn('dev')
  inTrash = [trashed(3), trashed(2), trashed(1)]
  vi.spyOn(phase999Api, 'listTrash').mockImplementation(async () => [...inTrash])
  vi.spyOn(phase999Api, 'restoreTicket').mockImplementation(async (_path, id) => {
    const found = inTrash.find((ticket) => ticket.id === id)
    inTrash = inTrash.filter((ticket) => ticket.id !== id)
    return found ? { ticket: ticketOf(found) } : null
  })
  vi.spyOn(phase999Api, 'deleteTrashedTickets').mockImplementation(async (ids) => {
    const deletedIds = inTrash.filter(({ id }) => ids.includes(id)).map(({ id }) => id)
    inTrash = inTrash.filter(({ id }) => !ids.includes(id))
    return deletedIds
  })
})
afterEach(() => {
  modal?.unmount()
  vi.restoreAllMocks()
})

describe('TrashModal (#357)', () => {
  it("lists this project's trash as the store orders it, with focus on Close", async () => {
    await show()
    expect(phase999Api.listTrash).toHaveBeenCalledWith(PROJECT_PATH)
    expect(shownNumbers()).toEqual(['#3', '#2', '#1'])
    expect(modal.get('.trash-row').text()).toContain('In Development')
    expect(modal.get('.trash-footer').text()).toContain('3 tickets')
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Close')
  })

  it('says when it is empty, without a footer', async () => {
    inTrash = []
    await show()
    expect(modal.text()).toContain('The trash is empty.')
    expect(modal.find('.trash-footer').exists()).toBe(false)
  })

  it('says why it could not load, never that it is empty, and tries again', async () => {
    vi.mocked(phase999Api.listTrash).mockRejectedValueOnce(new Error('no answer'))
    await show()
    expect(modal.get('[role="alert"]').text()).toBe("Couldn't load the trash: no answer")
    expect(modal.text()).not.toContain('empty')
    await press(button('Try again'))
    expect(shownNumbers()).toHaveLength(3)
  })

  it('restores a ticket onto the board, says where it went and focuses the next row', async () => {
    await show()
    await press(rowButton(3, 'Restore'))
    expect(resultText()).toContain('Restored #3 to In Development.')
    expect(shownNumbers()).toEqual(['#2', '#1'])
    expect(focusedRow()).toBe('t2')
    expect(getBoard(useProjectsStore().state, PROJECT_PATH).tickets.map(({ id }) => id)).toContain('t3')
    await press(rowButton(1, 'Restore'))
    expect(focusedRow()).toBe('t2')
  })

  it('ignores a second press while a row is busy, and blocks Empty trash', async () => {
    let finish = (_restored: RestoredTicket) => {}
    vi.mocked(phase999Api.restoreTicket).mockImplementationOnce(() => new Promise((resolve) => (finish = resolve)))
    await show()
    const restoreButton = rowButton(3, 'Restore')
    await press(restoreButton)
    expect(restoreButton.text()).toBe('Restoring…')
    await press(restoreButton)
    await press(rowButton(3, 'Delete forever'))
    await press(button('Empty trash'))
    expect(modal.find('[role="alertdialog"]').exists()).toBe(false)
    expect(phase999Api.restoreTicket).toHaveBeenCalledTimes(1)
    finish({ ticket: ticketOf(trashed(3)) })
    await flushPromises()
    expect(shownNumbers()).toEqual(['#2', '#1'])
  })

  it('keeps the ticket and gives the reason when restoring fails', async () => {
    vi.mocked(phase999Api.restoreTicket).mockRejectedValueOnce(new Error('the database is locked'))
    await show()
    await press(rowButton(3, 'Restore'))
    expect(modal.get('[role="alert"]').text()).toBe("Couldn't restore #3: the database is locked")
    expect(shownNumbers()).toHaveLength(3)
    expect(document.activeElement).toBe(rowButton(3, 'Restore').element)
  })

  it('reloads when another window was faster', async () => {
    await show()
    inTrash = [trashed(1)]
    await press(rowButton(3, 'Restore'))
    expect(resultText()).toBe('#3 is no longer in the trash. The list was reloaded.')
    expect(shownNumbers()).toEqual(['#1'])
    expect(focusedRow()).toBe('t1')
  })

  it('does not claim a reload that failed', async () => {
    await show()
    inTrash = [trashed(1)]
    vi.mocked(phase999Api.listTrash).mockRejectedValueOnce(new Error('no answer'))
    await press(rowButton(3, 'Restore'))
    expect(resultText()).toBe('#3 is no longer in the trash.')
    expect(modal.get('[role="alert"]').text()).toBe("Couldn't load the trash: no answer")
  })

  it('keeps a restored ticket out of a list that was read before the restore', async () => {
    await show()
    inTrash = [trashed(2), trashed(1)]
    const listBeforeRestore = [...inTrash]
    let finishLoad = () => {}
    vi.mocked(phase999Api.listTrash).mockImplementationOnce(
      () => new Promise((resolve) => (finishLoad = () => resolve(listBeforeRestore)))
    )
    await press(rowButton(3, 'Restore'))
    await press(rowButton(2, 'Restore'))
    finishLoad()
    await flushPromises()
    expect(shownNumbers()).toEqual(['#1'])
  })

  it('drops the row when a restore was saved but its answer got lost', async () => {
    await show()
    vi.mocked(phase999Api.restoreTicket).mockImplementationOnce(async () => {
      inTrash = [trashed(2), trashed(1)]
      throw new Error('timed out')
    })
    await press(rowButton(3, 'Restore'))
    expect(resultText()).toBe('#3 is no longer in the trash. The list was reloaded.')
    expect(modal.find('[role="alert"]').exists()).toBe(false)
    expect(shownNumbers()).toEqual(['#2', '#1'])
    expect(focusedRow()).toBe('t2')
  })

  it('deletes one ticket forever only after the confirm', async () => {
    await show()
    await press(rowButton(1, 'Delete forever'))
    expect(modal.get('[role="alertdialog"]').text()).toContain('Delete ticket #1 forever?')
    expect(document.activeElement?.textContent).toBe('Cancel')
    await confirm('Cancel')
    expect(phase999Api.deleteTrashedTickets).not.toHaveBeenCalled()
    expect(document.activeElement).toBe(rowButton(1, 'Delete forever').element)
    await press(rowButton(1, 'Delete forever'))
    await confirm('Delete forever')
    expect(phase999Api.deleteTrashedTickets).toHaveBeenCalledWith(['t1'])
    expect(resultText()).toBe('Deleted #1 forever.')
    expect(focusedRow()).toBe('t2')
  })

  it('empties only the tickets that were listed', async () => {
    await show()
    inTrash = [trashed(4), ...inTrash]
    await press(button('Empty trash'))
    expect(modal.get('[role="alertdialog"]').text()).toContain('Delete 3 tickets forever?')
    await confirm('Empty trash')
    expect(inTrash.map(({ id }) => id)).toEqual(['t4'])
    expect(resultText()).toBe('Deleted 3 tickets forever.')
    expect(shownNumbers()).toEqual(['#4'])
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Close')
  })

  it('counts what stayed when emptying fails part way', async () => {
    vi.mocked(phase999Api.deleteTrashedTickets).mockImplementationOnce(async () => {
      inTrash = [trashed(1)]
      throw new Error('disk full')
    })
    await show()
    await press(button('Empty trash'))
    await confirm('Empty trash')
    expect(modal.get('[role="alert"]').text()).toBe("Couldn't delete 1 ticket: disk full")
    expect(shownNumbers()).toEqual(['#1'])
  })

  it('shows the result as a notice when the dialog closed first', async () => {
    let finish = (_restored: RestoredTicket) => {}
    vi.mocked(phase999Api.restoreTicket).mockImplementationOnce(() => new Promise((resolve) => (finish = resolve)))
    await show()
    await press(rowButton(3, 'Restore'))
    modal.unmount()
    finish({ ticket: ticketOf(trashed(3)) })
    await flushPromises()
    expect(useProjectsStore().notice).toContain('Restored #3 to In Development.')
  })
})

describe('restoredText (#357)', () => {
  const state = stateWithTicketIn('dev')
  const board = getBoard(state, PROJECT_PATH)
  const back = (extra: Partial<Ticket> = {}) => ticketOf(trashed(3), extra)

  it('names each thing that changed, in order', () => {
    expect(restoredText({ ticket: back() }, board)).toBe('Restored #3 to In Development.')
    expect(restoredText({ ticket: back({ number: 9 }), previousNumber: 3 }, board)).toBe(
      'Restored #3 as #9 to In Development. The number #3 was taken.'
    )
    expect(restoredText({ ticket: back({ laneId: UNASSIGNED_LANE_ID, number: 9 }), previousNumber: 3, goneLaneName: 'QA' }, board)).toBe(
      'Restored #3 as #9 to No status. The number #3 was taken. Its lane, QA, is gone.'
    )
  })

  it('names the workflow that has the lane', () => {
    const otherWorkflow = getBoard(hideLane(state, 'dev'), PROJECT_PATH)
    expect(restoredText({ ticket: back({ fullAuto: true }) }, otherWorkflow)).toBe(
      'Restored #3 to In Development. That lane is in the Development workflow: switch to it to see the ticket.'
    )
  })

  it('says the agent stays off only where Full auto would have started it', () => {
    expect(restoredText({ ticket: back({ fullAuto: true }) }, board)).toContain("Its agent doesn't start by itself: use Run.")
    expect(restoredText({ ticket: back({ fullAuto: true, laneId: 'idea' }) }, board)).toBe('Restored #3 to Idea.')
    const agentRun = { at: '2026-12-30T09:00:00.000Z', laneId: 'dev', output: '', status: 'running' as const }
    expect(restoredText({ ticket: back({ fullAuto: true, agentRun }) }, board)).toBe('Restored #3 to In Development.')
  })
})
