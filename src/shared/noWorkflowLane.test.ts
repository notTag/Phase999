import { describe, expect, it } from 'vitest'

import {
  activeWorkflowTickets,
  boardLaneById,
  boardLanesWithUnassigned,
  completionMoves,
  createDefaultBoard,
  createNoWorkflowLane,
  effectiveNextLaneId,
  fullAutoHandoffs,
  isHeld,
  isReadyToMove,
  keepParkedLaneIds,
  laneLaunchPlan,
  laneMayHaveAgentWork,
  laneStartRefusal,
  NO_WORKFLOW_LANE_ID,
  normalizeBoard,
  routedNextLaneRules,
  syncGithubIssuesToBoard,
  ticketAgentPrompt,
  ticketSessions,
  waitSettlements,
  workflowOfTicket,
  type ProjectBoard,
  type SwimLane,
  type Ticket
} from './projectTypes'
import { launchProblemIn } from './launchProblem'

const lane = (id: string, extra: Partial<SwimLane> = {}): SwimLane => ({
  id,
  name: id.toUpperCase(),
  agentPrompt: 'Work.',
  agentFilePath: '',
  fullAuto: true,
  ...extra
})

const note = (extra: Partial<Ticket> = {}): Ticket => ({
  id: 'note',
  number: 1,
  laneId: NO_WORKFLOW_LANE_ID,
  title: 'Note',
  description: '',
  createdAt: '2026-01-01T00:00:00.000Z',
  fullAuto: true,
  ...extra
})

const LEFTOVERS: Partial<Ticket> = {
  moveToLaneId: 'dev',
  nextLaneRules: [{ rule: 'has UI', laneId: 'dev' }],
  waitsFor: [2],
  holdLaneId: 'prd',
  readyLaneId: NO_WORKFLOW_LANE_ID
}

const boardWith = (tickets: Ticket[], lanes = [lane('prd', { nextLaneId: 'dev' }), lane('dev'), lane('done', { closesTicket: true })]): ProjectBoard => ({
  lanes,
  tickets,
  workflows: [
    { id: 'main', name: 'Main', lanes },
    { id: 'ship', name: 'Ship', lanes: [{ id: 'prod', name: 'Prod' }] }
  ],
  activeWorkflowId: 'main'
})

describe('#482 No Workflow on the board', () => {
  it('keeps its tickets on view in every workflow, in no workflow of their own', () => {
    const board = boardWith([note()])
    const switched = { ...board, lanes: [lane('prod')], activeWorkflowId: 'ship' }
    for (const shownBoard of [board, switched, { ...createDefaultBoard(), tickets: [note()] }]) {
      expect(normalizeBoard(shownBoard).tickets[0].laneId).toBe(NO_WORKFLOW_LANE_ID)
      expect(activeWorkflowTickets(shownBoard)).toHaveLength(1)
      expect(workflowOfTicket(shownBoard, note())).toBeUndefined()
    }
  })

  it('lets a ticket leave for No status without parking it again', () => {
    const stored = boardWith([note()])
    const edited = { ...stored, tickets: [note({ laneId: 'unassigned' })] }
    expect(keepParkedLaneIds(stored, edited).tickets[0].laneId).toBe('unassigned')
  })

  it('stays out of the lanes that prompts list', () => {
    expect(boardLanesWithUnassigned(boardWith([])).map(({ id }) => id)).not.toContain(NO_WORKFLOW_LANE_ID)
  })

  it('names the lane of a running agent tab', () => {
    const run = { at: 'x', laneId: 'dev', output: '', status: 'running' as const, mode: 'headless' as const }
    const [session] = ticketSessions(boardWith([note({ agentRun: run })]), '/repo', [])
    expect(session.laneName).toBe('No Workflow')
  })
})

describe('#482 nothing next in No Workflow', () => {
  it('ignores a next lane, rules, a wait and a ready mark left on the ticket', () => {
    const ticket = note(LEFTOVERS)
    const board = boardWith([ticket, note({ id: 'done', number: 2, laneId: 'done' })])
    const noWorkflow = boardLaneById(board, NO_WORKFLOW_LANE_ID)
    expect(effectiveNextLaneId(ticket, noWorkflow)).toBeUndefined()
    expect(routedNextLaneRules(ticket, noWorkflow, board)).toEqual([])
    expect(isReadyToMove(ticket, board)).toBeUndefined()
    expect(isHeld(ticket, board)).toBe(false)
    expect(waitSettlements(board)).toEqual([])
  })

  it('is never a next lane, by pick, rule or lane setting', () => {
    const intoNoWorkflow = [{ rule: '', laneId: NO_WORKFLOW_LANE_ID }]
    const ticket = note({ laneId: 'prd', moveToLaneId: NO_WORKFLOW_LANE_ID, nextLaneRules: intoNoWorkflow })
    const prd = lane('prd', { nextLaneId: NO_WORKFLOW_LANE_ID, nextLaneRules: [{ rule: 'is a note', laneId: NO_WORKFLOW_LANE_ID }] })
    const board = boardWith([ticket], [prd, lane('dev')])
    expect(effectiveNextLaneId(ticket, lane('prd', { nextLaneId: 'dev' }))).toBe('dev')
    expect(effectiveNextLaneId(ticket, prd)).toBeUndefined()
    expect(routedNextLaneRules(ticket, prd, board)).toEqual([])
    expect(ticketAgentPrompt(ticket, prd, { lanes: boardLanesWithUnassigned(board) })).not.toContain(NO_WORKFLOW_LANE_ID)
    expect(completionMoves(board, board, [ticket.id]).moves).toEqual([])
  })

  it('leaves the ticket alone when its checklist is completed or its PR is merged', () => {
    const before = boardWith([note({ ...LEFTOVERS, readyLaneId: undefined, checklist: [{ text: 'a', done: false }] })])
    const visit = { laneId: NO_WORKFLOW_LANE_ID, enteredAt: '2026-01-01T00:00:00.000Z' }
    const finished: Partial<Ticket> = {
      checklist: [{ text: 'a', done: true }],
      pullRequestState: 'merged',
      pullRequestMergedAt: '2026-01-02T00:00:00.000Z',
      laneVisits: [visit]
    }
    const after = { ...before, tickets: [{ ...before.tickets[0], ...finished }] }
    const settled = completionMoves(before, after, ['note'])
    expect(settled.moves).toEqual([])
    expect(settled.board).toBe(after)
  })

  it.each(['completed', 'not_planned'])('stays when its GitHub issue is closed as %s', (stateReason) => {
    const ticket = note({ externalId: 'github:7' })
    const issue = { number: 7, title: '', body: '', htmlUrl: '', stateReason }
    const synced = syncGithubIssuesToBoard(boardWith([ticket]), { open: [], closed: [issue] })
    expect(synced.board.tickets).toEqual([ticket])
    expect([synced.moved, synced.removed]).toEqual([0, 0])
  })

  it('keeps a ticket waiting for one that sits in the lane', () => {
    const waiting = note({ id: 'waiting', number: 2, laneId: 'dev', waitsFor: [1], holdLaneId: 'dev' })
    const board = boardWith([note(), waiting])
    expect(isHeld(waiting, board)).toBe(true)
    expect(waitSettlements(board)).toEqual([])
  })
})

describe('#482 nothing starts in No Workflow', () => {
  const noWorkflow = createNoWorkflowLane()

  it('refuses a start request by naming the lane, also with a prompt file', () => {
    expect(laneStartRefusal(noWorkflow, false)).toBe('No Workflow has no agent work.')
    expect(laneStartRefusal(noWorkflow, true)).toBe('No Workflow has no agent work.')
  })

  it('plans no agent, script or orchestrator', () => {
    expect(laneLaunchPlan(noWorkflow, 3)).toMatchObject({ tickets: 'none', orchestrator: 'none', blockedReason: expect.any(String) })
    expect(laneMayHaveAgentWork(noWorkflow)).toBe(false)
  })

  it('hands nothing to an agent on a full auto move in, and does on a move out', () => {
    const inDev = boardWith([note({ laneId: 'dev' })])
    const inNoWorkflow = boardWith([note()])
    expect(fullAutoHandoffs(inDev, inNoWorkflow)).toEqual([])
    expect(fullAutoHandoffs(inNoWorkflow, inDev)).toHaveLength(1)
  })

  it('reports no missing agent', () => {
    const visit = { laneId: NO_WORKFLOW_LANE_ID, enteredAt: '2026-01-01T00:00:00.000Z' }
    expect(launchProblemIn(note({ laneVisits: [visit] }), noWorkflow, true, Date.now())).toBeUndefined()
  })
})
