import { describe, expect, it } from 'vitest'

import { NO_WORKFLOW_LANE_ID, type Ticket } from '../../src/shared/projectTypes.js'
import { openStorage, queryRows } from './testing/backends.js'
import { freshUserDataPath, stateWithBoard } from './testing/boards.js'

const [{ path: projectPath }] = stateWithBoard().snapshot.projects

const NEXT_STEPS: Partial<Ticket> = {
  moveToLaneId: 'prd',
  nextLaneRules: [{ rule: 'has UI', laneId: 'prd' }],
  waitsFor: [2],
  holdLaneId: 'prd'
}
const NO_NEXT_STEPS = {
  move_to_lane_id: null,
  next_lane_rules_json: null,
  waits_for_json: null,
  hold_lane_id: null,
  ready_lane_id: null
}

const openBoard = async () => {
  const userDataPath = freshUserDataPath()
  const repository = openStorage(userDataPath)
  await repository.saveState(stateWithBoard())
  const sql = (statement: string) => queryRows(userDataPath, statement)
  const ticketRow = async (id: string) => (await sql(`SELECT * FROM tickets WHERE id = '${id}'`))[0]
  return { repository, sql, ticketRow }
}

describe('#482 storing tickets in No Workflow', () => {
  it('clears every next step when a ticket is moved in, and keeps its Full auto', async () => {
    const { repository, ticketRow } = await openBoard()
    await repository.updateTicket('ticket-a', { ...NEXT_STEPS, readyLaneId: 'idea' })
    const moved = await repository.updateTicket('ticket-a', { laneId: NO_WORKFLOW_LANE_ID })
    expect(moved).toMatchObject({ laneId: NO_WORKFLOW_LANE_ID, fullAuto: true })
    expect(await ticketRow('ticket-a')).toMatchObject(NO_NEXT_STEPS)
  })

  it('takes the next steps back when the app undoes the move', async () => {
    const { repository } = await openBoard()
    await repository.updateTicket('ticket-a', { laneId: NO_WORKFLOW_LANE_ID })
    const restored = await repository.updateTicket('ticket-a', { laneId: 'idea', ...NEXT_STEPS })
    expect(restored).toMatchObject({ laneId: 'idea', ...NEXT_STEPS })
  })

  it('creates a ticket in the lane without the next steps it was sent', async () => {
    const { repository, ticketRow } = await openBoard()
    const fields = { id: 'note', laneId: NO_WORKFLOW_LANE_ID, title: 'Note', description: '', createdAt: '2026-01-03T00:00:00.000Z' }
    const created = await repository.createTicket(projectPath, { ...fields, ...NEXT_STEPS })
    expect(created).toMatchObject({ laneId: NO_WORKFLOW_LANE_ID, number: 3 })
    expect(await ticketRow('note')).toMatchObject(NO_NEXT_STEPS)
  })

  it.each([
    [{ moveToLaneId: 'prd' }, "Tickets in No Workflow can't have a Next Lane."],
    [{ nextLaneRules: [{ rule: 'has UI', laneId: 'prd' }] }, "Tickets in No Workflow can't have a Next Lane."],
    [{ waitsFor: [2] }, "Tickets in No Workflow can't wait for other tickets."]
  ])('refuses %o on a ticket in the lane', async (patch, refusal) => {
    const { repository, ticketRow } = await openBoard()
    await repository.updateTicket('ticket-a', { laneId: NO_WORKFLOW_LANE_ID })
    await expect(async () => repository.updateTicket('ticket-a', patch)).rejects.toThrow(refusal)
    expect(await ticketRow('ticket-a')).toMatchObject(NO_NEXT_STEPS)
  })

  it.each([{ moveToLaneId: NO_WORKFLOW_LANE_ID }, { nextLaneRules: [{ rule: 'is a note', laneId: NO_WORKFLOW_LANE_ID }] }])(
    'refuses %o as a next lane',
    async (patch) => {
      const { repository } = await openBoard()
      await expect(async () => repository.updateTicket('ticket-a', patch)).rejects.toThrow("No Workflow can't be a Next Lane.")
    }
  )

  it('restores a ticket to the lane, also after a workflow switch', async () => {
    const { repository, sql } = await openBoard()
    await repository.updateTicket('ticket-a', { laneId: NO_WORKFLOW_LANE_ID })
    await repository.deleteTicket('ticket-a')
    expect(await repository.listTrash(projectPath)).toMatchObject([{ laneId: NO_WORKFLOW_LANE_ID, laneName: 'No Workflow' }])
    await repository.createEmptyWorkflow(projectPath, 'Empty')
    const [{ id: emptyId }] = await sql("SELECT id FROM workflows WHERE name = 'Empty'")
    await repository.activateWorkflow(projectPath, String(emptyId))
    const restored = await repository.restoreTicket(projectPath, 'ticket-a')
    expect(restored).toMatchObject({ ticket: { laneId: NO_WORKFLOW_LANE_ID } })
    expect(restored?.goneLaneName).toBeUndefined()
  })

  it('leaves the ticket unchanged when workflows are cloned, switched and deleted', async () => {
    const { repository, sql, ticketRow } = await openBoard()
    await repository.updateTicket('ticket-a', { laneId: NO_WORKFLOW_LANE_ID })
    const before = await ticketRow('ticket-a')
    await repository.cloneWorkflow(projectPath, 'Copy')
    const workflows = await sql("SELECT id, name FROM workflows ORDER BY position")
    const copy = workflows.find(({ name }) => name === 'Copy')!
    const original = workflows.find(({ name }) => name !== 'Copy')!
    await repository.activateWorkflow(projectPath, String(copy.id))
    await repository.deleteWorkflow(projectPath, String(original.id))
    expect(await ticketRow('ticket-a')).toEqual(before)
  })

  it('clears the next steps when the whole board is saved with the ticket moved in', async () => {
    const { repository, ticketRow } = await openBoard()
    const stored = await repository.getState()
    const board = stored.boards![projectPath]
    const note = { ...board.tickets[0], laneId: NO_WORKFLOW_LANE_ID, ...NEXT_STEPS }
    const created = { ...note, id: 'note', number: 9 }
    const tickets = [note, ...board.tickets.slice(1), created]
    await repository.saveState({ ...stored, boards: { ...stored.boards, [projectPath]: { ...board, tickets } } })
    expect(await ticketRow('ticket-a')).toMatchObject({ lane_id: NO_WORKFLOW_LANE_ID, ...NO_NEXT_STEPS })
    expect(await ticketRow('note')).toMatchObject({ lane_id: NO_WORKFLOW_LANE_ID, ...NO_NEXT_STEPS })
  })

  it.each([{ nextLaneId: NO_WORKFLOW_LANE_ID }, { nextLaneRules: [{ rule: 'is a note', laneId: NO_WORKFLOW_LANE_ID }] }])(
    'refuses %o on a lane',
    async (patch) => {
      const { repository } = await openBoard()
      const refusal = "No Workflow can't be a Next Lane."
      const newLane = { id: 'new', name: 'New', agentPrompt: '', agentFilePath: '', ...patch }
      await expect(async () => repository.updateSwimLane(projectPath, 'idea', patch)).rejects.toThrow(refusal)
      await expect(async () => repository.createSwimLane(projectPath, newLane)).rejects.toThrow(refusal)
    }
  )

  it('refuses to edit the lane itself', async () => {
    const { repository, sql } = await openBoard()
    await expect(async () => repository.updateSwimLane(projectPath, NO_WORKFLOW_LANE_ID, { name: 'Notes' })).rejects.toThrow()
    expect(await sql(`SELECT id FROM swim_lanes WHERE id = '${NO_WORKFLOW_LANE_ID}'`)).toEqual([])
  })
})
