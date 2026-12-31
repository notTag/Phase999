import { describe, expect, it } from 'vitest'

import { launchProblemIn, NO_AGENT_GRACE_MS } from '@/shared/launchProblem'
import { UNASSIGNED_LANE_ID, type SwimLane, type Ticket, type TicketAgentRun } from '@/shared/projectTypes'

const ENTERED_AT = Date.parse('2026-12-29T10:00:00.000Z')
const at = (offsetMs: number) => new Date(ENTERED_AT + offsetMs).toISOString()
const LATER = ENTERED_AT + NO_AGENT_GRACE_MS + 1

const devLane: SwimLane = { id: 'dev', name: 'Dev', agentPrompt: 'Build it.', agentFilePath: '', fullAuto: true }
const ticketWith = (fields: Partial<Ticket> = {}): Ticket => ({
  id: 't1',
  number: 1,
  laneId: 'dev',
  title: 'T',
  description: '',
  createdAt: at(0),
  fullAuto: true,
  laneVisits: [{ laneId: 'dev', enteredAt: at(0) }],
  ...fields
})
const runWith = (fields: Partial<TicketAgentRun> = {}): TicketAgentRun => ({
  at: at(1000),
  startedAt: at(1000),
  laneId: 'dev',
  output: 'Could not fetch origin',
  mode: 'terminal',
  status: 'failed',
  succeeded: false,
  ...fields
})
const problemOf = (ticket: Ticket, lane: SwimLane | undefined = devLane, agentFileHasText = false, now = LATER) =>
  launchProblemIn(ticket, lane, agentFileHasText, now)

describe('launchProblemIn (#389)', () => {
  it('flags a failed launch at once, also after the ticket was opened', () => {
    expect(problemOf(ticketWith({ agentRun: runWith() }), devLane, false, ENTERED_AT + 1001)).toBe('launch-failed')
    expect(problemOf(ticketWith({ agentRun: runWith({ seenAt: at(2000) }) }))).toBe('launch-failed')
  })

  it.each([
    ['ran and failed in a tab', { sessionId: 'session' }],
    ['ran headless and failed', { mode: 'headless' as const }],
    ['is running', { status: 'running' as const, sessionId: 'session' }],
    ['was interrupted', { status: 'interrupted' as const, sessionId: 'session' }],
    ['succeeded', { status: 'succeeded' as const, succeeded: true }]
  ])('flags nothing for an agent that %s', (_name, fields) => {
    expect(problemOf(ticketWith({ agentRun: runWith(fields) }))).toBeUndefined()
  })

  it('flags a ticket with no run only after the grace period', () => {
    expect(problemOf(ticketWith(), devLane, false, ENTERED_AT + NO_AGENT_GRACE_MS)).toBeUndefined()
    expect(problemOf(ticketWith())).toBe('no-agent-started')
  })

  it('ignores runs from another lane and from an earlier visit to this one', () => {
    const agentRunElsewhere = runWith({ laneId: 'prd', status: 'succeeded', succeeded: true })
    const earlierRun = runWith({ startedAt: at(-60_000), status: 'succeeded', succeeded: true })
    const earlierFailure = runWith({ startedAt: at(-60_000) })
    for (const agentRun of [agentRunElsewhere, earlierRun, earlierFailure]) {
      expect(problemOf(ticketWith({ agentRun }))).toBe('no-agent-started')
    }
  })

  it('does not guess the time in lane without an open visit', () => {
    expect(problemOf(ticketWith({ laneVisits: undefined }))).toBeUndefined()
    expect(problemOf(ticketWith({ laneVisits: [{ laneId: 'dev', enteredAt: at(0), leftAt: at(1) }] }))).toBeUndefined()
  })

  it.each([
    { name: 'no run', agentRun: undefined, problem: 'no-agent-started' },
    { name: 'a failed launch', agentRun: runWith(), problem: 'launch-failed' }
  ])('needs Full auto and an open lane with agent work ($name)', ({ agentRun, problem }) => {
    const emptyFileLane = { ...devLane, agentPrompt: '', agentFilePath: 'agent.md' }
    expect(problemOf(ticketWith({ agentRun, fullAuto: false }))).toBeUndefined()
    expect(problemOf(ticketWith({ agentRun }), { ...devLane, fullAuto: false })).toBeUndefined()
    expect(problemOf(ticketWith({ agentRun }), { ...devLane, closesTicket: true })).toBeUndefined()
    expect(problemOf(ticketWith({ agentRun }), emptyFileLane)).toBeUndefined()
    expect(launchProblemIn(ticketWith({ agentRun }), undefined, false, LATER)).toBeUndefined()
    expect(problemOf(ticketWith({ agentRun }), emptyFileLane, true)).toBe(problem)
  })

  it('never expects an agent in No status, where hand-offs start none', () => {
    const laneVisits = [{ laneId: UNASSIGNED_LANE_ID, enteredAt: at(0) }]
    const ticket = ticketWith({ laneId: UNASSIGNED_LANE_ID, laneVisits })
    expect(problemOf(ticket, { ...devLane, id: UNASSIGNED_LANE_ID })).toBeUndefined()
  })
})
