import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { DatabaseSync, type SQLInputValue } from 'node:sqlite'

import { describe, expect, it } from 'vitest'

import type { NewQuestion, SwimLane } from '../../src/shared/projectTypes.js'
import { DATABASE_FILE_NAME, StateRepository } from './stateRepository.js'
import { freshUserDataPath, stateWithBoard } from './testing/boards.js'

const ISO_TIME = expect.stringMatching(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/)
const EXACT_TEXT = '  "Quotes" and \'quotes\'\r\n\t$(whoami) `id` \\n Ünï ✓\n\n'
const BLANK_TEXTS = ['', ' ', ' \t\r\n']

const lane = (id: string): SwimLane => ({ id, name: id, agentPrompt: '', agentFilePath: '' })

const boardWithTickets = () => {
  const userDataPath = freshUserDataPath()
  const databasePath = path.join(userDataPath, DATABASE_FILE_NAME)
  const repository = new StateRepository(userDataPath)
  const state = stateWithBoard()
  const [template] = state.snapshot.projects
  const projectPath = template.path
  const otherProjectPath = '/other-board'
  const lanes = ['dev', 'qa', 'done'].map(lane)
  repository.saveState({
    ...state,
    snapshot: { ...state.snapshot, projects: [template, { ...template, path: otherProjectPath }] },
    boards: { [projectPath]: { lanes, tickets: [] }, [otherProjectPath]: { lanes, tickets: [] } }
  })
  const addTicket = (id: string, owner = projectPath) =>
    repository.createTicket(owner, { id, laneId: 'dev', title: id, description: '', createdAt: '2026-01-01T00:00:00.000Z' })
  addTicket('ticket')
  addTicket('neighbour')
  addTicket('elsewhere', otherProjectPath)

  const ask = (fields: Partial<NewQuestion> = {}) =>
    repository.askQuestion({ projectPath, ticketId: 'ticket', asker: 'ticket-agent', question: 'Which one?', ...fields })
  const askBoard = (fields: Partial<NewQuestion> = {}) =>
    ask({ ticketId: undefined, asker: 'lane-orchestrator', laneId: 'dev', ...fields })
  const outside = (sql: string, ...params: SQLInputValue[]) => {
    const database = new DatabaseSync(databasePath, { enableForeignKeyConstraints: false })
    try {
      database.function('readfile', (filePath) => (filePath === '/missing' ? null : readFileSync(String(filePath))))
      return database.prepare(sql).all(...params)
    } finally {
      database.close()
    }
  }
  const textFile = (text: string) => {
    const filePath = path.join(userDataPath, 'question.md')
    writeFileSync(filePath, text)
    return filePath
  }
  const move = (laneId: string) => outside('UPDATE tickets SET lane_id = ? WHERE id = ?', laneId, 'ticket')
  const stored = (id: string) => repository.question(id)!
  return { userDataPath, databasePath, repository, projectPath, otherProjectPath, ask, askBoard, outside, textFile, move, stored }
}

describe('#450 asking', () => {
  it('stores everything it was given, with the text untouched', () => {
    const { ask, stored, projectPath } = boardWithTickets()
    const asked = ask({ question: EXACT_TEXT, recommendation: EXACT_TEXT, sessionId: 'session', outlivesLane: true })
    expect(asked).toEqual({
      id: expect.stringMatching(/\S/),
      projectPath,
      ticketId: 'ticket',
      ticketNumber: 1,
      laneId: 'dev',
      asker: 'ticket-agent',
      sessionId: 'session',
      question: EXACT_TEXT,
      recommendation: EXACT_TEXT,
      outlivesLane: true,
      state: 'open',
      askedAt: ISO_TIME
    })
    expect(stored(asked.id)).toEqual(asked)
  })

  it('refuses a lane the ticket is not in, unless the question outlives the lane', () => {
    const { ask, repository, projectPath } = boardWithTickets()
    expect(() => ask({ laneId: 'qa' })).toThrow('Ticket #1 is in lane "dev", not "qa"')
    expect(repository.listQuestions(projectPath)).toEqual([])
    expect(ask({ laneId: 'qa', outlivesLane: true })).toMatchObject({ laneId: 'qa', state: 'open' })
  })

  it('gives the Lead the lane the ticket is in', () => {
    expect(boardWithTickets().ask({ asker: 'lead' }).laneId).toBe('dev')
  })

  it('ties board questions to a lane for an orchestrator and to none for the Lead', () => {
    const { askBoard } = boardWithTickets()
    expect(askBoard()).toMatchObject({ laneId: 'dev', ticketId: undefined, ticketNumber: undefined })
    expect(askBoard({ asker: 'lead', laneId: undefined }).laneId).toBeUndefined()
    expect(() => askBoard({ laneId: undefined })).toThrow('needs a lane')
    expect(() => askBoard({ asker: 'lead' })).toThrow("can't have a lane")
    expect(() => askBoard({ asker: 'ticket-agent' })).toThrow('needs a ticket')
  })

  it('refuses an unknown board, ticket or asker, a ticket of another board and blank text', () => {
    const { ask, repository, projectPath } = boardWithTickets()
    expect(() => ask({ projectPath: '/none' })).toThrow('Project /none does not exist.')
    expect(() => ask({ ticketId: 'none' })).toThrow('Ticket none does not exist.')
    expect(() => ask({ ticketId: 'elsewhere' })).toThrow('Ticket elsewhere does not exist.')
    expect(() => ask({ asker: 'user' as 'lead' })).toThrow('asker must be one of ticket-agent, lane-orchestrator, lead')
    for (const question of BLANK_TEXTS) expect(() => ask({ question })).toThrow("question must be text that isn't blank")
    expect(repository.listQuestions(projectPath)).toEqual([])
  })

  it('lists one board only, oldest first, in every state', () => {
    const { ask, repository, projectPath, otherProjectPath, outside } = boardWithTickets()
    const [second, first] = [ask({ question: 'second' }), ask({ question: 'first' })]
    const other = ask({ projectPath: otherProjectPath, ticketId: 'elsewhere' })
    outside("UPDATE questions SET asked_at = '2020-01-01T00:00:00.000Z' WHERE id = ?", first.id)
    repository.withdrawQuestion(second.id)
    expect(repository.listQuestions(projectPath).map(({ id }) => id)).toEqual([first.id, second.id])
    expect(repository.listQuestions(otherProjectPath)).toEqual([other])
    expect(() => repository.listQuestions('/none')).toThrow('Project /none does not exist.')
  })
})

describe('#450 changing a question', () => {
  it('keeps the first of two answers and gives it to the second caller', () => {
    const { ask, repository, userDataPath } = boardWithTickets()
    const otherWindow = new StateRepository(userDataPath)
    const { id } = ask()
    const first = repository.answerQuestion(id, EXACT_TEXT)
    expect(first).toMatchObject({ changed: true, question: { state: 'answered', answer: EXACT_TEXT, answeredAt: ISO_TIME } })
    expect(otherWindow.answerQuestion(id, 'Mine')).toEqual({ changed: false, question: first!.question })
    otherWindow.close()
  })

  it('confirms an answer once', () => {
    const { ask, repository } = boardWithTickets()
    const { id } = ask()
    expect(repository.confirmAnswer(id)).toMatchObject({ changed: false, question: { state: 'open', deliveredAt: undefined } })
    repository.answerQuestion(id, 'Yes')
    const confirmed = repository.confirmAnswer(id)
    expect(confirmed).toMatchObject({ changed: true, question: { state: 'answered', deliveredAt: ISO_TIME } })
    expect(repository.confirmAnswer(id)).toEqual({ changed: false, question: confirmed!.question })
  })

  it('withdraws only an open question', () => {
    const { ask, repository } = boardWithTickets()
    const { id } = ask()
    const withdrawn = repository.withdrawQuestion(id)
    expect(withdrawn).toMatchObject({ changed: true, question: { state: 'withdrawn', endedAt: ISO_TIME } })
    for (const change of [
      repository.withdrawQuestion(id),
      repository.answerQuestion(id, 'Late'),
      repository.confirmAnswer(id),
      repository.reopenQuestion(id)
    ]) {
      expect(change).toEqual({ changed: false, question: withdrawn!.question })
    }
    const answered = ask()
    repository.answerQuestion(answered.id, 'Yes')
    expect(repository.withdrawQuestion(answered.id)).toMatchObject({ changed: false, question: { state: 'answered' } })
    expect(repository.reopenQuestion(answered.id)).toMatchObject({ changed: false, question: { state: 'answered', answer: 'Yes' } })
  })

  it('reopens a question that is over as it was asked', () => {
    const { ask, repository, move, stored } = boardWithTickets()
    const asked = ask()
    expect(repository.reopenQuestion(asked.id)).toEqual({ changed: false, question: asked })
    move('qa')
    const over = stored(asked.id)
    expect(repository.answerQuestion(asked.id, 'Late')).toEqual({ changed: false, question: over })
    expect(repository.reopenQuestion(asked.id)).toEqual({ changed: true, question: asked })
    expect(repository.answerQuestion(asked.id, 'In time')).toMatchObject({ changed: true })
  })

  it('refuses a blank answer and returns null for a question that is gone', () => {
    const { ask, repository, stored } = boardWithTickets()
    const asked = ask()
    for (const answer of BLANK_TEXTS) expect(() => repository.answerQuestion(asked.id, answer)).toThrow("answer must be text that isn't blank")
    expect(stored(asked.id)).toEqual(asked)
    expect(repository.question('none')).toBeNull()
    expect(repository.answerQuestion('none', 'x')).toBeNull()
    expect(repository.confirmAnswer('none')).toBeNull()
    expect(repository.withdrawQuestion('none')).toBeNull()
    expect(repository.reopenQuestion('none')).toBeNull()
  })
})

describe('#450 marking over', () => {
  type Board = ReturnType<typeof boardWithTickets>
  const moves: [string, (board: Board) => void][] = [
    ['sqlite3', ({ move }) => move('qa')],
    ['a move', ({ repository }) => void repository.moveTicket('ticket', { toLaneId: 'qa' })],
    ['a ticket edit', ({ repository }) => void repository.updateTicket('ticket', { laneId: 'qa' })],
    [
      'saving the board',
      ({ repository, projectPath }) => {
        const state = repository.getState()
        const board = state.boards![projectPath]
        const tickets = board.tickets.map((ticket) => (ticket.id === 'ticket' ? { ...ticket, laneId: 'qa' } : ticket))
        repository.saveState({ ...state, boards: { ...state.boards, [projectPath]: { ...board, tickets } } })
      }
    ]
  ]

  it.each(moves)('by %s ends only the open questions of that ticket and lane', (_name, moveToQa) => {
    const board = boardWithTickets()
    const { ask, askBoard, repository, stored } = board
    const open = ask()
    const answered = ask()
    repository.answerQuestion(answered.id, 'Yes')
    const withdrawn = ask()
    repository.withdrawQuestion(withdrawn.id)
    const kept = [answered, withdrawn, ask({ outlivesLane: true }), ask({ ticketId: 'neighbour' }), askBoard()].map(({ id }) => stored(id))
    moveToQa(board)
    expect(stored(open.id)).toEqual({ ...open, state: 'over', overReason: 'moved', endedAt: ISO_TIME })
    expect(kept.map(({ id }) => stored(id))).toEqual(kept)
  })

  it('leaves questions open when a ticket is saved in the same lane', () => {
    const { ask, repository, move, stored } = boardWithTickets()
    const asked = ask()
    repository.updateTicket('ticket', { title: 'Renamed' })
    move('dev')
    expect(stored(asked.id)).toEqual(asked)
  })

  it('leaves a reopened question open until the ticket leaves that lane again', () => {
    const { ask, repository, move, stored } = boardWithTickets()
    const { id } = ask()
    move('qa')
    repository.reopenQuestion(id)
    move('done')
    move('dev')
    expect(stored(id).state).toBe('open')
    move('qa')
    expect(stored(id)).toMatchObject({ state: 'over', overReason: 'moved' })
  })

  it.each(['the app', 'sqlite3'])('keeps the questions of a ticket deleted by %s', (deleter) => {
    const { ask, repository, projectPath, outside, stored } = boardWithTickets()
    const open = ask()
    const outliving = ask({ outlivesLane: true })
    const answered = ask()
    repository.answerQuestion(answered.id, 'Yes')
    const answer = stored(answered.id)
    if (deleter === 'the app') repository.deleteTicket('ticket')
    else outside("DELETE FROM tickets WHERE id = 'ticket'")
    const ended = { state: 'over', overReason: 'deleted', endedAt: ISO_TIME, ticketNumber: 1 }
    expect(stored(open.id)).toEqual({ ...open, ...ended })
    expect(stored(outliving.id)).toEqual({ ...outliving, ...ended })
    expect(stored(answered.id)).toEqual(answer)
    expect(repository.getState().boards![projectPath].tickets.map(({ id }) => id)).toEqual(['neighbour'])
  })

  it('removes the questions of a deleted board, also when it was deleted without foreign keys', () => {
    const { ask, askBoard, repository, projectPath, otherProjectPath, outside, userDataPath } = boardWithTickets()
    const kept = ask()
    ask({ projectPath: otherProjectPath, ticketId: 'elsewhere' })
    askBoard({ projectPath: otherProjectPath })
    outside('DELETE FROM projects WHERE path = ?', otherProjectPath)
    expect(outside('SELECT id FROM questions')).toHaveLength(3)
    repository.close()
    const reopened = new StateRepository(userDataPath)
    expect(outside('SELECT id FROM questions')).toEqual([{ id: kept.id }])
    expect(Object.keys(reopened.getState().boards!)).toContain(projectPath)
    const state = reopened.getState()
    reopened.saveState({ ...state, snapshot: { ...state.snapshot, projects: [] }, boards: {} })
    expect(outside('SELECT id FROM questions')).toEqual([])
    reopened.close()
  })
})

describe('#450 questions next to the board', () => {
  it('reach an open window from outside and survive a stale save', () => {
    const { repository, projectPath, userDataPath } = boardWithTickets()
    const staleState = repository.getState()
    expect(repository.hasExternalChanges()).toBe(false)
    const otherWindow = new StateRepository(userDataPath)
    const asked = otherWindow.askQuestion({ projectPath, ticketId: 'ticket', asker: 'ticket-agent', question: 'Still here?' })
    otherWindow.close()
    expect(repository.hasExternalChanges()).toBe(true)
    const board = staleState.boards![projectPath]
    const tickets = board.tickets.map((ticket) => ({ ...ticket, title: 'Renamed' }))
    repository.saveState({ ...staleState, boards: { ...staleState.boards, [projectPath]: { ...board, tickets } } })
    expect(repository.listQuestions(projectPath)).toEqual([asked])
  })

  it('are added to a version 14 database without losing its board', () => {
    const { repository, projectPath, userDataPath, databasePath } = boardWithTickets()
    const { boards } = repository.getState()
    repository.close()
    const database = new DatabaseSync(databasePath)
    database.exec(`DROP TRIGGER tickets_questions_over_on_move;
      DROP TRIGGER tickets_questions_over_on_delete;
      DROP TABLE questions;
      UPDATE schema_meta SET version = 14`)
    database.close()
    const upgraded = new StateRepository(userDataPath)
    expect(upgraded.getState().boards).toEqual(boards)
    const { id } = upgraded.askQuestion({ projectPath, ticketId: 'ticket', asker: 'lead', question: 'Upgraded?' })
    upgraded.moveTicket('ticket', { toLaneId: 'qa' })
    expect(upgraded.question(id)).toMatchObject({ state: 'over', overReason: 'moved' })
    upgraded.close()
  })
})

describe('#450 questions written with sqlite3', () => {
  const NOW = "strftime('%Y-%m-%dT%H:%M:%fZ', 'now')"
  const askAboutTicket = (filePath: string, laneId: string) => `INSERT INTO questions (id, project_path, ticket_id, ticket_number, lane_id, asker, session_id, question, recommendation, outlives_lane, asked_at)
SELECT lower(hex(randomblob(16))), project_path, id, number, lane_id, 'ticket-agent', 'session',
  CAST(readfile('${filePath}') AS TEXT), NULL, 0, ${NOW}
FROM tickets WHERE id = 'ticket' AND lane_id = '${laneId}'
RETURNING id`
  const askOutlivingLane = (filePath: string) => `INSERT INTO questions (id, project_path, ticket_id, ticket_number, lane_id, asker, session_id, question, recommendation, outlives_lane, asked_at)
SELECT lower(hex(randomblob(16))), project_path, id, number, 'qa', 'ticket-agent', 'session',
  CAST(readfile('${filePath}') AS TEXT), CAST(readfile('/missing') AS TEXT), 1, ${NOW}
FROM tickets WHERE id = 'ticket'
RETURNING id`
  const askAboutBoard = (filePath: string, projectPath: string, laneId: string, asker: string) => `INSERT INTO questions (id, project_path, lane_id, asker, question, asked_at)
SELECT lower(hex(randomblob(16))), path, ${laneId}, '${asker}',
  CAST(readfile('${filePath}') AS TEXT), ${NOW}
FROM projects WHERE path = '${projectPath}'
RETURNING id`
  const readOne = "SELECT json_object('state', state, 'answer', answer, 'deliveredAt', delivered_at) AS json FROM questions WHERE id = ?"
  const confirmOne = `UPDATE questions SET delivered_at = ${NOW}
WHERE id = ? AND state = 'answered' AND delivered_at IS NULL RETURNING id`
  const withdrawOne = `UPDATE questions SET state = 'withdrawn', ended_at = ${NOW}
WHERE id = ? AND state = 'open' RETURNING id`

  it('are asked, read and confirmed by the statements in the pull request', () => {
    const { repository, outside, textFile, stored, projectPath } = boardWithTickets()
    const file = textFile(EXACT_TEXT)
    expect(outside(askAboutTicket(file, 'qa'))).toEqual([])
    const id = String(outside(askAboutTicket(file, 'dev'))[0].id)
    expect(stored(id)).toEqual({
      id,
      projectPath,
      ticketId: 'ticket',
      ticketNumber: 1,
      laneId: 'dev',
      asker: 'ticket-agent',
      sessionId: 'session',
      question: EXACT_TEXT,
      outlivesLane: false,
      state: 'open',
      askedAt: ISO_TIME
    })
    const read = () => JSON.parse(String(outside(readOne, id)[0].json))
    expect(read()).toEqual({ state: 'open', answer: null, deliveredAt: null })
    expect(outside(confirmOne, id)).toEqual([])
    repository.answerQuestion(id, EXACT_TEXT)
    expect(read()).toEqual({ state: 'answered', answer: EXACT_TEXT, deliveredAt: null })
    expect(outside(confirmOne, id)).toEqual([{ id }])
    expect(outside(confirmOne, id)).toEqual([])
    expect(read().deliveredAt).toEqual(ISO_TIME)
    expect(outside(withdrawOne, id)).toEqual([])
  })

  it('can outlive the lane, belong to the board and be withdrawn', () => {
    const { outside, textFile, stored, projectPath } = boardWithTickets()
    const file = textFile('Which?')
    const outliving = String(outside(askOutlivingLane(file))[0].id)
    expect(stored(outliving)).toMatchObject({ laneId: 'qa', outlivesLane: true, recommendation: undefined })
    const fromOrchestrator = String(outside(askAboutBoard(file, projectPath, "'dev'", 'lane-orchestrator'))[0].id)
    expect(stored(fromOrchestrator)).toMatchObject({ laneId: 'dev', asker: 'lane-orchestrator', state: 'open' })
    const fromLead = String(outside(askAboutBoard(file, projectPath, 'NULL', 'lead'))[0].id)
    expect(stored(fromLead)).toMatchObject({ laneId: undefined, asker: 'lead' })
    expect(outside(withdrawOne, fromLead)).toEqual([{ id: fromLead }])
    expect(stored(fromLead)).toMatchObject({ state: 'withdrawn', endedAt: ISO_TIME })
    expect(outside(askAboutBoard(file, '/none', 'NULL', 'lead'))).toEqual([])
  })

  it('are refused when blank or when their file is missing', () => {
    const { outside, textFile } = boardWithTickets()
    for (const text of BLANK_TEXTS) expect(() => outside(askAboutTicket(textFile(text), 'dev'))).toThrow('CHECK constraint failed')
    expect(() => outside(askAboutTicket('/missing', 'dev'))).toThrow('NOT NULL constraint failed')
  })

  it('are refused without an id', () => {
    const { outside } = boardWithTickets()
    const askWithoutId = `INSERT INTO questions (project_path, asker, question, asked_at) SELECT path, 'lead', 'Which one?', 'now' FROM projects`
    expect(() => outside(askWithoutId)).toThrow('NOT NULL constraint failed: questions.id')
  })

  it.each([
    "asker = 'user'",
    "state = 'closed'",
    "state = 'answered'",
    "state = 'answered', answer = 'Yes'",
    "state = 'answered', answer = char(10) || ' ', answered_at = 'now'",
    "answer = 'Yes', answered_at = 'now'",
    "answered_at = 'now'",
    "delivered_at = 'now'",
    "state = 'over', ended_at = 'now'",
    "state = 'over', ended_at = 'now', over_reason = 'bored'",
    "state = 'over', over_reason = 'moved'",
    "over_reason = 'moved'",
    "state = 'withdrawn'",
    "ended_at = 'now'",
    'ticket_number = NULL',
    'outlives_lane = 2'
  ])('cannot be set to %s', (assignment) => {
    const { ask, outside, stored } = boardWithTickets()
    const asked = ask()
    expect(() => outside(`UPDATE questions SET ${assignment}`)).toThrow('CHECK constraint failed')
    expect(stored(asked.id)).toEqual(asked)
  })
})
