import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'

import { describe, expect, it } from 'vitest'

import { cloneTicketOnBoard, UNASSIGNED_LANE_ID, type Phase999State, type ProjectBoard } from '../../src/shared/projectTypes.js'
import { attachmentsRootOf } from '../ticketImages.js'
import { DATABASE_FILE_NAME, StateRepository } from './stateRepository.js'
import { openStorage, queryRows, usesApi } from './testing/backends.js'
import { freshUserDataPath, stateWithBoard } from './testing/boards.js'

const [{ path: projectPath }] = stateWithBoard().snapshot.projects

const EVERY_COLUMN = {
  assignee_id: "'ana'",
  updated_at: "'2026-01-05T00:00:00.000Z'",
  full_auto: '1',
  agent_run_json: `'{"at":"2026-01-02","laneId":"idea","output":"“done” <b>\\n"}'`,
  move_on_complete: '1',
  move_rules: "'when green'",
  move_rules_passed_lane_id: "'idea'",
  next_lane_rules_json: `'[{"rule":"r","laneId":"prd"}]'`,
  ready_lane_id: "'idea'",
  closed_at: "'2020-02-02T00:00:00.000Z'",
  lane_position: '9007199254740',
  lane_position_lane_id: "'idea'",
  machine: "'mini'",
  waits_for_json: "'[2]'",
  hold_lane_id: "'prd'",
  story_points: '5',
  start_request_json: `'{"id":"request","laneId":"idea"}'`,
  start_refusal_json: `'{"id":"earlier","laneId":"idea","reason":"No"}'`,
  restored_at: "'2026-01-04T00:00:00.000Z'"
}

const openBoard = async () => {
  const userDataPath = freshUserDataPath()
  const repository = openStorage(userDataPath)
  await repository.saveState(stateWithBoard())
  const sql = (statement: string) => queryRows(userDataPath, statement)
  const ticketRow = async (id: string) => (await sql(`SELECT * FROM tickets WHERE id = '${id}'`))[0]
  const visitsOf = (id: string) =>
    sql(`SELECT lane_id, entered_at, left_at, backfilled FROM ticket_lane_visits WHERE ticket_id = '${id}' ORDER BY id`)
  const trashedIds = async () => (await repository.listTrash(projectPath)).map(({ id }) => id)
  const create = (id: string, laneId = 'idea') =>
    repository.createTicket(projectPath, { id, laneId, title: id, description: '', createdAt: '2026-01-03T00:00:00.000Z' })
  return { userDataPath, repository, sql, ticketRow, visitsOf, trashedIds, create }
}

const withBoard = (state: Phase999State, change: (board: ProjectBoard) => ProjectBoard): Phase999State => ({
  ...state,
  boards: { ...state.boards, [projectPath]: change(state.boards![projectPath]) }
})

const withoutTicket = (id: string) => (board: ProjectBoard) => ({ ...board, tickets: board.tickets.filter((ticket) => ticket.id !== id) })

const takeNumber = (id: string, number: number) =>
  `INSERT INTO tickets (id, project_path, lane_id, number, title, description, created_at) VALUES ('${id}', '${projectPath}', 'idea', ${number}, 'Taker', '', 'c')`

const ask = (id: string, state = 'open') => {
  const [answer, answeredAt] = state === 'answered' ? ["'yes'", "'b'"] : ['NULL', 'NULL']
  return `INSERT INTO questions (id, project_path, ticket_id, ticket_number, lane_id, asker, question, state, answer, asked_at, answered_at)
    VALUES ('${id}', '${projectPath}', 'ticket-a', 1, 'idea', 'ticket-agent', 'q', '${state}', ${answer}, 'a', ${answeredAt})`
}

const questionsOfTicketA = "SELECT id, ticket_number, state, over_reason, answer FROM questions WHERE ticket_id = 'ticket-a' ORDER BY id"

describe('#449 the ticket trash', () => {
  it('restores every column, the closed date and the lane visits', async () => {
    const { repository, sql, ticketRow, visitsOf, trashedIds } = await openBoard()
    await sql("UPDATE swim_lanes SET closes_ticket = 1 WHERE id = 'idea'")
    await sql("INSERT INTO users (id, name, created_at) VALUES ('ana', 'Ana', 'c')")
    await sql("UPDATE ticket_lane_visits SET entered_at = '2020-02-01', left_at = '2020-02-02', backfilled = 1 WHERE ticket_id = 'ticket-a'")
    await sql("INSERT INTO ticket_lane_visits (ticket_id, lane_id, entered_at) VALUES ('ticket-a', 'idea', '2020-02-02')")
    const assignments = Object.entries(EVERY_COLUMN).map(([column, value]) => `${column} = ${value}`)
    await sql(`UPDATE tickets SET ${assignments.join(', ')} WHERE id = 'ticket-a'`)
    const rowBefore = await ticketRow('ticket-a')
    const visitsBefore = await visitsOf('ticket-a')
    const emptyColumns = Object.keys(rowBefore).filter((column) => rowBefore[column] === null || rowBefore[column] === '')
    expect(emptyColumns).toEqual([])
    expect(visitsBefore).toHaveLength(2)

    await repository.deleteTicket('ticket-a')
    expect(await ticketRow('ticket-a')).toBeUndefined()
    await sql("DELETE FROM users WHERE id = 'ana'")
    const restored = await repository.restoreTicket(projectPath, 'ticket-a')

    const rowAfter = await ticketRow('ticket-a')
    const restoredAt = expect.stringMatching(/^20\d\d-.*Z$/)
    expect(rowAfter).toEqual({ ...rowBefore, start_request_json: null, start_refusal_json: null, restored_at: restoredAt })
    expect(rowAfter.restored_at).not.toBe(rowBefore.restored_at)
    expect(await visitsOf('ticket-a')).toEqual(visitsBefore)
    expect(restored).toEqual({ ticket: expect.objectContaining({ id: 'ticket-a', number: 1, restoredAt: rowAfter.restored_at }) })
    expect(restored!.ticket.laneVisits).toHaveLength(2)
    expect(await trashedIds()).toEqual([])
    const { boards } = await repository.getState()
    expect(boards![projectPath].tickets.find(({ id }) => id === 'ticket-a')).toEqual(restored!.ticket)
  })

  it('takes a ticket that a whole-state save drops, and lists newest first for one project after a restart', async () => {
    const { userDataPath, repository, sql, trashedIds } = await openBoard()
    await repository.deleteTicket('ticket-b')
    await repository.deleteTicket('ticket-b')
    await repository.deleteTicket('nowhere')
    await sql("UPDATE trashed_tickets SET deleted_at = '2020-01-01T00:00:00.000Z'")
    await repository.saveState(withBoard(await repository.getState(), withoutTicket('ticket-a')))
    const otherProject = { ...(await repository.getState()).snapshot.projects[0], path: '/other' }
    const state = await repository.getState()
    await repository.saveState({ ...state, snapshot: { ...state.snapshot, projects: [...state.snapshot.projects, otherProject] } })

    const reopened = openStorage(userDataPath)
    expect(await reopened.listTrash(projectPath)).toEqual([
      { id: 'ticket-a', number: 1, title: 'A', laneId: 'idea', laneName: 'Idea', deletedAt: expect.stringMatching(/Z$/) },
      { id: 'ticket-b', number: 2, title: 'B', laneId: UNASSIGNED_LANE_ID, laneName: 'No status', deletedAt: '2020-01-01T00:00:00.000Z' }
    ])
    expect(await reopened.listTrash('/other')).toEqual([])
    await expect(reopened.listTrash('/unknown')).rejects.toThrow('does not exist')
    expect(await reopened.restoreTicket('/other', 'ticket-a')).toBeNull()
    expect(await trashedIds()).toEqual(['ticket-a', 'ticket-b'])
  })

  it('keeps a trashed ticket out of the state and the metrics', async () => {
    const { repository, sql } = await openBoard()
    await sql("UPDATE swim_lanes SET closes_ticket = 1 WHERE id = 'idea'")
    const longAgo = '2000-01-01T00:00:00.000Z'
    const windows = { today: longAgo, week: longAgo, month: longAgo, year: longAgo }
    expect((await repository.closedTicketMetrics([projectPath], windows))[0].closed.year).toBe(1)
    await repository.deleteTicket('ticket-a')
    expect((await repository.closedTicketMetrics([projectPath], windows))[0].closed.year).toBe(0)
    expect((await repository.completedWorkOf(projectPath))!.items).toEqual([])
    expect(JSON.stringify(await repository.getState())).not.toContain('ticket-a')
  })

  it('parks a ticket in No status when its lane is gone', async () => {
    const { repository, sql, ticketRow, visitsOf } = await openBoard()
    await sql("UPDATE swim_lanes SET closes_ticket = 1 WHERE id = 'idea'")
    const { updated_at: updatedAt } = await ticketRow('ticket-a')
    await repository.deleteTicket('ticket-a')
    await repository.deleteSwimLane(projectPath, 'idea')
    const restored = await repository.restoreTicket(projectPath, 'ticket-a')

    expect(restored).toMatchObject({ goneLaneName: 'Idea', ticket: { laneId: UNASSIGNED_LANE_ID } })
    expect(restored).not.toHaveProperty('previousNumber', expect.anything())
    const [ideaVisit, parkedVisit, ...others] = await visitsOf('ticket-a')
    expect(others).toEqual([])
    expect(ideaVisit).toMatchObject({ lane_id: 'idea', left_at: expect.any(String) })
    expect(parkedVisit).toMatchObject({ lane_id: UNASSIGNED_LANE_ID, entered_at: restored!.ticket.restoredAt, left_at: null })
    expect(await ticketRow('ticket-a')).toMatchObject({ closed_at: null, updated_at: updatedAt, restored_at: restored!.ticket.restoredAt })
  })

  it('does not name a lane that was already gone at the delete', async () => {
    const { repository, sql } = await openBoard()
    await sql("UPDATE tickets SET lane_id = 'vanished' WHERE id = 'ticket-a'")
    await repository.deleteTicket('ticket-a')
    expect((await repository.listTrash(projectPath))[0]).toMatchObject({ laneId: 'vanished', laneName: 'No status' })
    const restored = await repository.restoreTicket(projectPath, 'ticket-a')
    expect(restored!.ticket.laneId).toBe(UNASSIGNED_LANE_ID)
    expect(restored!.goneLaneName).toBeUndefined()
  })

  it('keeps a lane that is only in another workflow, with its closed date', async () => {
    const { repository, sql, ticketRow } = await openBoard()
    await sql("UPDATE tickets SET closed_at = '2020-01-01' WHERE id = 'ticket-a'")
    const created = await repository.createEmptyWorkflow(projectPath, 'Empty')
    const emptyId = created.boards![projectPath].workflows!.find(({ name }) => name === 'Empty')!.id
    await repository.activateWorkflow(projectPath, emptyId)
    await repository.deleteTicket('ticket-a')
    expect((await repository.listTrash(projectPath))[0].laneName).toBe('Idea')
    const restored = await repository.restoreTicket(projectPath, 'ticket-a')
    expect(restored!.goneLaneName).toBeUndefined()
    expect(await ticketRow('ticket-a')).toMatchObject({ lane_id: 'idea', closed_at: '2020-01-01' })
  })

  it('closes or opens a restored ticket as its lane does now', async () => {
    const { repository, sql, ticketRow, create } = await openBoard()
    await create('dated')
    await sql("UPDATE tickets SET updated_at = '2020-01-01' WHERE id = 'dated'")
    await repository.deleteTicket('dated')
    await repository.deleteTicket('ticket-a')
    await sql("UPDATE swim_lanes SET closes_ticket = 1 WHERE id = 'idea'")
    await repository.restoreTicket(projectPath, 'dated')
    await repository.restoreTicket(projectPath, 'ticket-a')
    expect((await ticketRow('dated')).closed_at).toBe('2020-01-01')
    expect((await ticketRow('ticket-a')).closed_at).toBe('2026-01-01T00:00:00.000Z')

    await repository.deleteTicket('dated')
    await sql("UPDATE swim_lanes SET closes_ticket = 0 WHERE id = 'idea'")
    await repository.restoreTicket(projectPath, 'dated')
    expect((await ticketRow('dated')).closed_at).toBeNull()
  })

  it('takes the next free number when the old one is taken, and renumbers its questions', async () => {
    const { repository, sql, create } = await openBoard()
    await sql(ask('answered', 'answered'))
    await sql(ask('open'))
    await create('highest')
    await repository.deleteTicket('highest')
    await repository.deleteTicket('ticket-a')
    await sql(takeNumber('taker', 1))
    const restored = await repository.restoreTicket(projectPath, 'ticket-a')
    expect(restored).toMatchObject({ previousNumber: 1, ticket: { number: 4 } })
    expect(await sql(questionsOfTicketA)).toEqual([
      { id: 'answered', ticket_number: 4, state: 'answered', over_reason: null, answer: 'yes' },
      { id: 'open', ticket_number: 4, state: 'over', over_reason: 'deleted', answer: null }
    ])
    expect(await repository.reopenQuestion('open')).toMatchObject({ changed: true, question: { ticketNumber: 4, state: 'open' } })
  })

  it("leaves a restored ticket's questions as they were in the trash", async () => {
    const { repository, sql } = await openBoard()
    await sql(ask('answered', 'answered'))
    await sql(ask('open'))
    await repository.deleteTicket('ticket-a')
    const inTrash = await sql(questionsOfTicketA)
    expect(inTrash).toMatchObject([{ state: 'answered' }, { state: 'over', over_reason: 'deleted' }])
    await repository.restoreTicket(projectPath, 'ticket-a')
    expect(await sql(questionsOfTicketA)).toEqual(inTrash)
    expect(await repository.reopenQuestion('open')).toMatchObject({ changed: true, question: { ticketNumber: 1 } })
  })

  it('gives no new ticket a number that is in the trash', async () => {
    const { repository, create } = await openBoard()
    await create('third')
    await repository.deleteTicket('third')
    expect((await create('fourth')).number).toBe(4)
    await repository.deleteTicket('fourth')
    const saved = await repository.saveState(withBoard(await repository.getState(), (board) => cloneTicketOnBoard(board, 'ticket-a', 'clone')))
    const clone = saved.boards![projectPath].tickets.find(({ id }) => id === 'clone')
    expect(clone).toMatchObject({ number: 5 })
    expect(await repository.restoreTicket(projectPath, 'third')).toMatchObject({ ticket: { number: 3 } })
  })

  it('refuses to create a ticket whose id is in the trash', async () => {
    const { repository, create, trashedIds } = await openBoard()
    await repository.deleteTicket('ticket-a')
    await expect(create('ticket-a')).rejects.toThrow('in the trash')
    expect(await trashedIds()).toEqual(['ticket-a'])
  })

  it('leaves a trashed ticket in the trash when a stale window saves it', async () => {
    const { userDataPath, repository, ticketRow, trashedIds } = await openBoard()
    const staleWindow = openStorage(userDataPath)
    const staleState = await staleWindow.getState()
    await repository.deleteTicket('ticket-a')
    const edited = withBoard(staleState, (board) => ({
      ...board,
      tickets: board.tickets.map((ticket) => ({ ...ticket, title: 'Stale edit' }))
    }))
    await staleWindow.saveState(edited)
    expect(await ticketRow('ticket-a')).toBeUndefined()
    expect(await ticketRow('ticket-b')).toMatchObject({ title: 'Stale edit' })
    expect(await trashedIds()).toEqual(['ticket-a'])
  })

  it('gives a ticket to one of two restores, and keeps it on the next save of either window', async () => {
    const { userDataPath, repository, ticketRow } = await openBoard()
    const otherWindow = openStorage(userDataPath)
    await repository.deleteTicket('ticket-a')
    const stateBeforeRestore = await repository.getState()
    await otherWindow.getState()
    const restores = await Promise.all([repository, otherWindow].map((window) => window.restoreTicket(projectPath, 'ticket-a')))
    const winners = restores.filter((restored) => restored !== null)
    expect(winners).toHaveLength(1)
    await otherWindow.saveState(await otherWindow.getState())
    const [winner] = winners
    const adopted = withBoard(stateBeforeRestore, (board) => ({ ...board, tickets: [...board.tickets, winner.ticket] }))
    await repository.saveState(adopted)
    expect(await ticketRow('ticket-a')).toMatchObject({ restored_at: winner.ticket.restoredAt })
  })

  it('keeps a restored ticket when a save from before the restore follows it', async () => {
    const { repository, ticketRow, trashedIds } = await openBoard()
    await repository.deleteTicket('ticket-a')
    const stateBeforeRestore = await repository.getState()
    const restoring = repository.restoreTicket(projectPath, 'ticket-a')
    const saved = await repository.saveState(stateBeforeRestore)
    await restoring
    expect(await ticketRow('ticket-a')).toBeDefined()
    expect(await trashedIds()).toEqual([])
    expect(saved.boards![projectPath].tickets.map(({ id }) => id)).toContain('ticket-a')
  })

  it('leaves the ticket in the trash when a restore fails', async () => {
    const { repository, sql, ticketRow, trashedIds } = await openBoard()
    await repository.deleteTicket('ticket-a')
    for (const brokenVisits of ['[{"lane_id":null}]', '[{"lane_id"', 'null']) {
      await sql(`UPDATE trashed_tickets SET lane_visits_json = '${brokenVisits}'`)
      await expect(repository.restoreTicket(projectPath, 'ticket-a')).rejects.toThrow()
      expect(await ticketRow('ticket-a')).toBeUndefined()
      expect(await trashedIds()).toEqual(['ticket-a'])
    }
  })

  it('fills a column added since the delete with its default and ignores a dropped one', async () => {
    const { repository, sql, ticketRow } = await openBoard()
    await repository.deleteTicket('ticket-a')
    const [{ ticket_json: ticketJson }] = await sql('SELECT ticket_json FROM trashed_tickets')
    const savedTicket = JSON.parse(String(ticketJson)) as Record<string, unknown>
    delete savedTicket.machine
    savedTicket.dropped_column = 'x'
    await sql(`UPDATE trashed_tickets SET ticket_json = '${JSON.stringify(savedTicket)}'`)
    expect(await repository.restoreTicket(projectPath, 'ticket-a')).toMatchObject({ ticket: { title: 'A' } })
    expect(await ticketRow('ticket-a')).toMatchObject({ machine: '' })
  })

  it('deletes forever only the trashed tickets it is given', async () => {
    const { repository, ticketRow, trashedIds, create } = await openBoard()
    await create('later')
    await repository.deleteTicket('ticket-a')
    await repository.deleteTicket('later')
    expect(await repository.deleteTrashedTickets(['ticket-a', 'ticket-b', 'nowhere'])).toEqual(['ticket-a'])
    expect(await trashedIds()).toEqual(['later'])
    expect(await ticketRow('ticket-b')).toBeDefined()
    expect(await repository.restoreTicket(projectPath, 'ticket-a')).toBeNull()

    await repository.restoreTicket(projectPath, 'later')
    expect(await repository.deleteTrashedTickets(['later'])).toEqual([])
    expect(await repository.deleteTrashedTickets([])).toEqual([])
    expect(await ticketRow('later')).toBeDefined()
  })

  it('goes with its project', async () => {
    const { repository, sql } = await openBoard()
    await repository.deleteTicket('ticket-a')
    const state = await repository.getState()
    await repository.saveState({ ...state, snapshot: { ...state.snapshot, projects: [] } })
    expect(await sql('SELECT id FROM trashed_tickets')).toEqual([])
  })

  it('refuses a write to restoredAt', async () => {
    const { repository, ticketRow } = await openBoard()
    const state = await repository.getState()
    const forged = withBoard(state, (board) => ({
      ...board,
      tickets: board.tickets.map((ticket) => ({ ...ticket, title: 'Edited', restoredAt: '2020-01-01' }))
    }))
    await repository.saveState(forged)
    expect(await ticketRow('ticket-a')).toMatchObject({ title: 'Edited', restored_at: null })
  })
})

describe.skipIf(usesApi)('#449 the trash of a SQLite file', () => {
  const openDatabase = (userDataPath: string) => new DatabaseSync(path.join(userDataPath, DATABASE_FILE_NAME))

  it('is added to a version 15 board, which keeps its data', async () => {
    const userDataPath = freshUserDataPath()
    const original = new StateRepository(userDataPath)
    original.saveState(stateWithBoard())
    const boardsBefore = original.getState().boards
    original.close()
    const database = openDatabase(userDataPath)
    database.exec('DROP TABLE trashed_tickets; ALTER TABLE tickets DROP COLUMN restored_at; UPDATE schema_meta SET version = 15')
    database.close()

    const upgraded = new StateRepository(userDataPath)
    expect(upgraded.getState().boards).toEqual(boardsBefore)
    upgraded.deleteTicket('ticket-a')
    expect(upgraded.restoreTicket(projectPath, 'ticket-a')).toMatchObject({ ticket: { number: 1 } })
    upgraded.close()
  })

  it('follows a renamed attachments folder without touching the description', () => {
    const parentFolder = freshUserDataPath()
    const userDataPath = path.join(parentFolder, 'Phase999')
    const oldPath = path.join(attachmentsRootOf(path.join(parentFolder, 'Project999')), 'ticket-a', 'a "b".png')
    const newPath = path.join(attachmentsRootOf(userDataPath), 'ticket-a', 'a "b".png')
    const before = new StateRepository(userDataPath)
    before.saveState(stateWithBoard())
    before.updateTicket('ticket-a', { images: [oldPath], description: oldPath })
    before.deleteTicket('ticket-a')
    before.deleteTicket('ticket-b')
    before.close()
    const database = openDatabase(userDataPath)
    database.exec("UPDATE trashed_tickets SET ticket_json = '{broken' WHERE id = 'ticket-b'")
    database.close()

    const after = new StateRepository(userDataPath)
    expect(after.restoreTicket(projectPath, 'ticket-a')!.ticket).toMatchObject({ images: [newPath], description: oldPath })
    after.close()
  })
})
