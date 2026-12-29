import { describe, expect, it } from 'vitest'

import type { SwimLane, Ticket } from '../../src/shared/projectTypes.js'
import { StateRepository } from './stateRepository.js'
import { freshUserDataPath, stateWithBoard } from './testing/boards.js'

const lane = (id: string): SwimLane => ({ id, name: id, agentPrompt: '', agentFilePath: '' })
const newTicket = (id: string, extra: Partial<Ticket> = {}): Omit<Ticket, 'number'> => ({
  id,
  laneId: 'in-development',
  title: id,
  description: '',
  createdAt: '2026-01-01T00:00:00.000Z',
  ...extra
})

const boardWithTwoTickets = () => {
  const userDataPath = freshUserDataPath()
  const repository = new StateRepository(userDataPath)
  const state = stateWithBoard()
  const projectPath = state.snapshot.projects[0].path
  repository.saveState({ ...state, boards: { [projectPath]: { lanes: [lane('in-development'), lane('qa')], tickets: [] } } })
  repository.createTicket(projectPath, newTicket('first'))
  repository.createTicket(projectPath, newTicket('second', { waitsFor: [1], holdLaneId: 'qa' }))
  const otherWindow = new StateRepository(userDataPath)
  return { repository, otherWindow, projectPath }
}

describe('#392 ticket waits in SQLite', () => {
  it('round trip through create, update and a fresh read', () => {
    const { repository, otherWindow, projectPath } = boardWithTwoTickets()
    expect(otherWindow.ticketNumbered(projectPath, 2)).toMatchObject({ waitsFor: [1], holdLaneId: 'qa' })
    repository.updateTicket('second', { waitsFor: null, holdLaneId: null })
    const cleared = otherWindow.ticketNumbered(projectPath, 2)
    expect([cleared?.waitsFor, cleared?.holdLaneId]).toEqual([undefined, undefined])
  })

  it('give the claim to one of two windows', () => {
    const { repository, otherWindow } = boardWithTwoTickets()
    expect(otherWindow.settleTicketWait('second', [1], [])?.waitsFor).toBeUndefined()
    expect(repository.settleTicketWait('second', [1], [])).toBeNull()
    expect(repository.settleTicketWait('gone', [1], [])).toBeNull()
  })

  it('keep the hold lane while something is still awaited', () => {
    const { repository, projectPath } = boardWithTwoTickets()
    repository.createTicket(projectPath, newTicket('third', { waitsFor: [1, 2], holdLaneId: 'qa' }))
    expect(repository.settleTicketWait('third', [1, 2], [2])).toMatchObject({ waitsFor: [2], holdLaneId: 'qa' })
  })

  it('let their hold lane be deleted on a board without a default one', () => {
    const { repository, projectPath } = boardWithTwoTickets()
    repository.deleteSwimLane(projectPath, 'in-development')
    repository.updateTicket('second', { holdLaneId: null })
    repository.deleteSwimLane(projectPath, 'qa')
    expect(repository.ticketNumbered(projectPath, 2)).toMatchObject({ waitsFor: [1], holdLaneId: undefined })
  })

  it('refuse a loop and write nothing', () => {
    const { repository, projectPath } = boardWithTwoTickets()
    expect(() => repository.updateTicket('first', { title: 'Changed', waitsFor: [2] })).toThrow('That makes a loop: #1 waits for #2')
    expect(repository.ticketNumbered(projectPath, 1)?.title).toBe('first')
  })

  it('stay saved when another field of the ticket is edited', () => {
    const { repository, projectPath } = boardWithTwoTickets()
    repository.updateTicket('second', { title: 'Changed' })
    repository.moveTicket('second', { toLaneId: 'qa' })
    expect(repository.ticketNumbered(projectPath, 2)).toMatchObject({ waitsFor: [1], holdLaneId: 'qa', laneId: 'qa' })
  })
})
