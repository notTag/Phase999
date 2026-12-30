import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'

import { describe, expect, it } from 'vitest'

import type { SwimLane } from '../../src/shared/projectTypes.js'
import { DATABASE_FILE_NAME, StateRepository } from './stateRepository.js'
import { freshUserDataPath, stateWithBoard } from './testing/boards.js'

const lane = (id: string): SwimLane => ({ id, name: id, agentPrompt: '', agentFilePath: '' })
const firstRequest = { id: 'request-1', laneId: 'dev' }
const secondRequest = { id: 'request-2', laneId: 'dev' }
const refusal = { ...firstRequest, reason: 'The branch is in use' }

const boardWithTicket = () => {
  const userDataPath = freshUserDataPath()
  const repository = new StateRepository(userDataPath)
  const state = stateWithBoard()
  const projectPath = state.snapshot.projects[0].path
  repository.saveState({ ...state, boards: { [projectPath]: { lanes: [lane('dev'), lane('qa')], tickets: [] } } })
  repository.createTicket(projectPath, {
    id: 'ticket',
    laneId: 'dev',
    title: 'Ticket',
    description: '',
    createdAt: '2026-01-01T00:00:00.000Z'
  })
  const otherWindow = new StateRepository(userDataPath)
  const storedTicket = () => otherWindow.ticketNumbered(projectPath, 1)!
  const runOutsideApp = (sql: string) => {
    const database = new DatabaseSync(path.join(userDataPath, DATABASE_FILE_NAME))
    try {
      return database.prepare(sql).all()
    } finally {
      database.close()
    }
  }
  return { repository, otherWindow, projectPath, storedTicket, runOutsideApp }
}

describe('#441 start requests in SQLite', () => {
  it('store, read and clear a request and a refusal', () => {
    const { repository, storedTicket } = boardWithTicket()
    repository.updateTicket('ticket', { startRequest: firstRequest })
    expect(storedTicket().startRequest).toEqual(firstRequest)
    repository.updateTicket('ticket', { startRequest: null })
    repository.updateTicket('ticket', { startRefusal: refusal })
    expect(storedTicket()).toMatchObject({ startRequest: undefined, startRefusal: refusal })
    repository.updateTicket('ticket', { startRefusal: null })
    expect(storedTicket().startRefusal).toBeUndefined()
  })

  it('give a request to one of two windows and clear any refusal with it', () => {
    const { repository, otherWindow, storedTicket } = boardWithTicket()
    repository.updateTicket('ticket', { startRequest: firstRequest })
    repository.updateTicket('ticket', { startRefusal: refusal })
    expect(otherWindow.claimStartRequest('ticket', firstRequest.id)).toMatchObject({ startRequest: undefined, startRefusal: undefined })
    const claimed = storedTicket()
    expect(repository.claimStartRequest('ticket', firstRequest.id)).toBeNull()
    expect(storedTicket()).toEqual(claimed)
  })

  it('keep a second request for the same lane when the first is claimed', () => {
    const { repository, storedTicket } = boardWithTicket()
    repository.updateTicket('ticket', { startRequest: firstRequest })
    repository.updateTicket('ticket', { startRequest: secondRequest })
    expect(repository.claimStartRequest('ticket', firstRequest.id)).toBeNull()
    expect(storedTicket().startRequest).toEqual(secondRequest)
    expect(repository.claimStartRequest('ticket', secondRequest.id)).not.toBeNull()
  })

  it('clear the earlier refusal, also when written with a move', () => {
    const { repository, storedTicket } = boardWithTicket()
    repository.saveStartRefusal('ticket', refusal)
    repository.updateTicket('ticket', { startRequest: secondRequest })
    expect(storedTicket()).toMatchObject({ startRequest: secondRequest, startRefusal: undefined })
    repository.claimStartRequest('ticket', secondRequest.id)
    repository.saveStartRefusal('ticket', refusal)
    repository.moveTicket('ticket', { toLaneId: 'qa', patch: { startRequest: firstRequest } })
    expect(storedTicket()).toMatchObject({ laneId: 'qa', startRequest: firstRequest, startRefusal: undefined })
  })

  it('drop a late refusal while a newer request waits', () => {
    const { repository, storedTicket } = boardWithTicket()
    repository.updateTicket('ticket', { startRequest: secondRequest })
    const waiting = storedTicket()
    expect(repository.saveStartRefusal('ticket', refusal)).toBeNull()
    expect(storedTicket()).toEqual(waiting)
  })

  it('return null for a deleted ticket', () => {
    const { repository } = boardWithTicket()
    repository.deleteTicket('ticket')
    expect(repository.claimStartRequest('ticket', firstRequest.id)).toBeNull()
    expect(repository.saveStartRefusal('ticket', refusal)).toBeNull()
  })

  it.each(['{broken', '[]', '"text"', '{"id":"x"}', '{"laneId":"dev"}', '{"id":" ","laneId":"dev"}', '{"id":1,"laneId":"dev"}'])(
    'read %s as nothing and still load the board',
    (malformed) => {
      const { repository, projectPath, runOutsideApp } = boardWithTicket()
      runOutsideApp(`UPDATE tickets SET start_request_json = '${malformed}', start_refusal_json = '${malformed}'`)
      const [ticket] = repository.getState().boards![projectPath].tickets
      expect(ticket).toMatchObject({ title: 'Ticket', startRequest: undefined, startRefusal: undefined })
    }
  )

  it('read a refusal without a reason as nothing, and drop extra keys', () => {
    const { storedTicket, runOutsideApp } = boardWithTicket()
    const requestWithExtra = JSON.stringify({ ...firstRequest, extra: 1 })
    runOutsideApp(`UPDATE tickets SET start_request_json = '${requestWithExtra}', start_refusal_json = '${requestWithExtra}'`)
    expect(storedTicket().startRequest).toEqual(firstRequest)
    expect(storedTicket().startRefusal).toBeUndefined()
  })

  it('reach an open window on its next refresh, and survive its saves', () => {
    const { repository, otherWindow, projectPath, storedTicket } = boardWithTicket()
    const staleState = repository.getState()
    otherWindow.updateTicket('ticket', { startRequest: firstRequest })
    expect(repository.hasExternalChanges()).toBe(true)

    const board = staleState.boards![projectPath]
    const tickets = board.tickets.map((ticket) => ({ ...ticket, title: 'Renamed' }))
    repository.saveState({ ...staleState, boards: { [projectPath]: { ...board, tickets } } })
    expect(storedTicket()).toMatchObject({ title: 'Renamed', startRequest: firstRequest })
    repository.updateTicket('ticket', { description: 'Edited' })
    expect(repository.getState().boards![projectPath].tickets[0]).toMatchObject({ description: 'Edited', startRequest: firstRequest })
  })

  it('accept the sqlite3 statement an orchestrator runs', () => {
    const { repository, storedTicket, runOutsideApp } = boardWithTicket()
    const requestStart = (laneId: string) => runOutsideApp(`UPDATE tickets
      SET start_request_json = json_object('id', lower(hex(randomblob(16))), 'laneId', lane_id),
          start_refusal_json = NULL,
          updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
      WHERE id = 'ticket' AND lane_id = '${laneId}'
      RETURNING number, start_request_json`)
    repository.saveStartRefusal('ticket', refusal)
    expect(requestStart('qa')).toEqual([])
    expect(storedTicket().startRefusal).toEqual(refusal)

    expect(requestStart('dev')).toHaveLength(1)
    const { startRequest: earlierRequest, startRefusal } = storedTicket()
    expect(earlierRequest).toEqual({ id: expect.stringMatching(/^[0-9a-f]{32}$/), laneId: 'dev' })
    expect(startRefusal).toBeUndefined()
    requestStart('dev')
    expect(repository.claimStartRequest('ticket', earlierRequest!.id)).toBeNull()
    expect(repository.claimStartRequest('ticket', storedTicket().startRequest!.id)).not.toBeNull()
  })

  it('are added to a version 13 board without losing its tickets', () => {
    const userDataPath = freshUserDataPath()
    const repository = new StateRepository(userDataPath)
    const state = repository.saveState(stateWithBoard())
    repository.close()
    const database = new DatabaseSync(path.join(userDataPath, DATABASE_FILE_NAME))
    database.exec(`ALTER TABLE tickets DROP COLUMN start_request_json;
      ALTER TABLE tickets DROP COLUMN start_refusal_json;
      UPDATE schema_meta SET version = 13`)
    database.close()

    const upgraded = new StateRepository(userDataPath)
    expect(upgraded.getState().boards).toEqual(state.boards)
    const [ticket] = Object.values(state.boards!)[0].tickets
    expect(upgraded.updateTicket(ticket.id, { startRequest: firstRequest }).startRequest).toEqual(firstRequest)
  })
})
