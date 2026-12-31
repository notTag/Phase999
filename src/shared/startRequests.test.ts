import { describe, expect, it } from 'vitest'

import type { ProjectBoard } from './board'
import { withoutRefusalsOfStartedRuns } from './startRequests'
import type { Ticket, TicketAgentRun } from './tickets'

const FIRST_START = '2026-12-30T10:00:00.000Z'
const SECOND_START = '2026-12-30T11:00:00.000Z'

const runStartedAt = (startedAt: string, status: TicketAgentRun['status'] = 'running'): TicketAgentRun => ({
  at: startedAt,
  startedAt,
  laneId: 'dev',
  output: '',
  status
})

const refusedTicket = (id: string, agentRun?: TicketAgentRun): Ticket => ({
  id,
  number: 1,
  laneId: 'dev',
  title: id,
  description: '',
  createdAt: FIRST_START,
  startRefusal: { id: `refusal-${id}`, laneId: 'dev', reason: 'Already running' },
  agentRun
})

const boardOf = (...tickets: Ticket[]): ProjectBoard => ({ lanes: [], tickets })

describe('withoutRefusalsOfStartedRuns', () => {
  it('keeps the refusal of a ticket that was already running before the edit', () => {
    const running = refusedTicket('a', runStartedAt(FIRST_START))
    const edited = boardOf({ ...running, title: 'Renamed' })
    expect(withoutRefusalsOfStartedRuns(boardOf(running), edited)).toBe(edited)
  })

  it('drops the refusal when a second run replaces the first', () => {
    const before = boardOf(refusedTicket('a', runStartedAt(FIRST_START)))
    const after = boardOf(refusedTicket('a', runStartedAt(SECOND_START)))
    expect(withoutRefusalsOfStartedRuns(before, after).tickets[0].startRefusal).toBeUndefined()
  })

  it('drops only the refusal of the ticket whose run started', () => {
    const before = boardOf(refusedTicket('started'), refusedTicket('waiting'))
    const waiting = before.tickets[1]
    const after = boardOf(refusedTicket('started', runStartedAt(FIRST_START)), waiting)
    const [started, stillWaiting] = withoutRefusalsOfStartedRuns(before, after).tickets
    expect(started).toMatchObject({ id: 'started', startRefusal: undefined })
    expect(stillWaiting).toBe(waiting)
  })

  it('keeps the refusal when the new run is not running', () => {
    const before = boardOf(refusedTicket('a'))
    const after = boardOf(refusedTicket('a', runStartedAt(FIRST_START, 'failed')))
    expect(withoutRefusalsOfStartedRuns(before, after)).toBe(after)
  })
})
