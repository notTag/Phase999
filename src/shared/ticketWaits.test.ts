import { describe, expect, it } from 'vitest'

import { type ProjectBoard, removeLaneFromBoard } from './board'
import type { SwimLane, Ticket } from './tickets'
import { isHeld, isTicketNumberList, waitChain, waitExplanation, waitLabel, waitOverNotice, waitRefusal, waitSettlements } from './ticketWaits'

const lane = (id: string, extra: Partial<SwimLane> = {}): SwimLane => ({ id, name: id, agentPrompt: 'Work', agentFilePath: '', fullAuto: true, ...extra })
const LANES = [lane('design'), lane('in-development'), lane('review'), lane('done', { closesTicket: true })]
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
const boardOf = (tickets: Ticket[], lanes = LANES): ProjectBoard => ({ lanes, tickets })
const day = (dayOfMonth: number) => `2026-01-0${dayOfMonth}T00:00:00.000Z`
const mergedOn = (dayOfMonth: number): Partial<Ticket> => ({ pullRequestState: 'merged', pullRequestMergedAt: day(dayOfMonth) })
const VISITS = [
  { laneId: 'design', enteredAt: day(1), leftAt: day(3) },
  { laneId: 'in-development', enteredAt: day(3), leftAt: day(5) },
  { laneId: 'review', enteredAt: day(5) }
]
const settledNumbers = (board: ProjectBoard) =>
  waitSettlements(board).map(({ ticket: { number }, finished, remaining }) => ({ number, finished, remaining }))

describe('#392 held tickets', () => {
  it('are held in the hold lane and every later lane, not before it', () => {
    const heldIn = (laneId: string, extra: Partial<Ticket> = {}) =>
      isHeld(ticket(2, laneId, { waitsFor: [1], ...extra }), boardOf([]))
    expect(['unassigned', 'design', 'in-development', 'review'].map((laneId) => heldIn(laneId))).toEqual([false, false, true, true])
    expect(heldIn('in-development', { holdLaneId: 'review' })).toBe(false)
    expect(heldIn('review', { waitsFor: undefined })).toBe(false)
  })

  it('fall back to in-development, then to every lane, when the hold lane is gone', () => {
    const waiting = ticket(2, 'design', { waitsFor: [1], holdLaneId: 'gone' })
    expect(isHeld(waiting, boardOf([]))).toBe(false)
    expect(isHeld(waiting, boardOf([], [lane('design')]))).toBe(true)
  })

  it("use the clone's own default hold lane (#471)", () => {
    const cloneLanes = LANES.map(({ id, ...settings }) => ({ id: `${id}--3f9a1c2e`, ...settings }))
    const otherWorkflow = { id: 'source', name: 'Source', lanes: LANES.map(({ id, name }) => ({ id, name })) }
    const clone = { id: 'clone', name: 'Clone', lanes: [] }
    const waiting = ticket(2, 'review--3f9a1c2e', { waitsFor: [1] })
    const awaited = ticket(1, 'done--3f9a1c2e')
    const board = { ...boardOf([awaited, waiting], cloneLanes), workflows: [otherWorkflow, clone], activeWorkflowId: 'clone' }
    expect(isHeld(waiting, board)).toBe(true)
    expect(isHeld({ ...waiting, laneId: 'design--3f9a1c2e' }, board)).toBe(false)
    expect(settledNumbers(board)).toEqual([{ number: 2, finished: [1], remaining: [] }])
    const change = { ticketNumber: 2, previous: {}, next: { waitsFor: [1] }, tickets: [awaited, waiting], projectPath: '/code/app' }
    expect(waitRefusal({ ...change, lanes: cloneLanes })).toBeUndefined()

    const settledWith = (awaitedInSource: Ticket) => settledNumbers({ ...board, tickets: [awaitedInSource, waiting] })
    const isFinished = [{ number: 2, finished: [1], remaining: [] }]
    expect(settledWith(ticket(1, 'done'))).toEqual(isFinished)
    expect(settledWith(ticket(1, 'review', { laneVisits: VISITS, ...mergedOn(6) }))).toEqual(isFinished)
    expect(settledWith(ticket(1, 'review', { laneVisits: VISITS }))).toEqual([])
  })

  it('are labelled with what they wait for', () => {
    const waiting = ticket(3, 'review', { waitsFor: [1, 2] })
    expect(waitLabel(waiting, true)).toBe('held · waits for #1, #2')
    expect(waitLabel(waiting, false)).toBe('waits for #1, #2')
  })

  it('are announced once the wait is over', () => {
    expect(waitOverNotice([1], 3, true)).toBe('#1 is finished. Starting #3.')
    expect(waitOverNotice([1, 2], 3, false)).toBe('#1, #2 are finished. #3 is ready to run.')
  })

  it('take only a list of positive whole ticket numbers', () => {
    expect(isTicketNumberList([1, 2])).toBe(true)
    for (const value of [undefined, 1, [0], [-1], [1.5], ['1']]) expect(isTicketNumberList(value)).toBe(false)
  })

  it('explain what happens next', () => {
    const explain = (laneId: string, extra: Partial<Ticket> = {}) =>
      waitExplanation(ticket(3, laneId, { waitsFor: [1, 2], ...extra }), boardOf([]))
    expect(explain('design')).toBe('Runs as usual in this lane. From in-development on, its agent waits until #1, #2 are finished.')
    expect(explain('review')).toBe('Held in this lane. Its agent starts by itself when #1, #2 are finished.')
    expect(explain('review', { fullAuto: false })).toContain('start it with Run')
  })
})

describe('#392 finished waits', () => {
  const settlementFor = (awaited: Ticket | undefined, waiting: Partial<Ticket> = {}) =>
    settledNumbers(boardOf([...(awaited ? [awaited] : []), ticket(2, 'in-development', { waitsFor: [1], ...waiting })]))
  const finished = [{ number: 2, finished: [1], remaining: [] }]

  it('end when the awaited ticket is in a closed lane or was deleted', () => {
    expect(settlementFor(ticket(1, 'done'))).toEqual(finished)
    expect(settlementFor(undefined)).toEqual(finished)
    expect(settlementFor(ticket(1, 'review'))).toEqual([])
  })

  it('end on a merge after the hold lane was first entered, also once the ticket moved on', () => {
    expect(settlementFor(ticket(1, 'review', { laneVisits: VISITS, ...mergedOn(4) }))).toEqual(finished)
    expect(settlementFor(ticket(1, 'review', { laneVisits: VISITS, ...mergedOn(2) }))).toEqual([])
    expect(settlementFor(ticket(1, 'review', { laneVisits: VISITS, ...mergedOn(4) }), { holdLaneId: 'review' })).toEqual([])
    expect(settlementFor(ticket(1, 'review', mergedOn(4)))).toEqual([])
  })

  it('go on after a PR is closed without merging', () => {
    const closed = { pullRequestState: 'closed' as const, laneVisits: VISITS }
    expect(settlementFor(ticket(1, 'review', closed))).toEqual([])
  })

  it('keep what is still awaited, and clear a waiting ticket that is closed itself', () => {
    const waiting = ticket(3, 'review', { waitsFor: [1, 2] })
    expect(settledNumbers(boardOf([ticket(1, 'done'), ticket(2, 'design'), waiting]))).toEqual([
      { number: 3, finished: [1], remaining: [2] }
    ])
    expect(settledNumbers(boardOf([ticket(1, 'design'), ticket(2, 'done', { waitsFor: [1] })]))).toEqual([
      { number: 2, finished: [], remaining: [] }
    ])
  })

  it('release only the next ticket in a chain', () => {
    const chain = [ticket(338, 'done'), ticket(339, 'in-development', { waitsFor: [338] }), ticket(340, 'in-development', { waitsFor: [339] })]
    expect(settledNumbers(boardOf(chain)).map(({ number }) => number)).toEqual([339])
  })
})

describe('#392 refused waits', () => {
  const tickets = [ticket(1, 'design', { waitsFor: [3] }), ticket(2, 'design'), ticket(3, 'design', { waitsFor: [2] })]
  const refusal = (waitsFor: number[], { holdLaneId, previous = {}, lanes = LANES }: { holdLaneId?: string; previous?: Partial<Ticket>; lanes?: SwimLane[] } = {}) =>
    waitRefusal({ ticketNumber: 2, previous, next: { waitsFor, holdLaneId }, tickets, lanes, projectPath: '/repo' })

  it('are the ticket itself, unknown tickets and loops of any length', () => {
    expect(refusal([2])).toBe("A ticket can't wait for itself.")
    expect(refusal([999])).toBe('No ticket #999 in project /repo')
    expect(refusal([3])).toBe('That makes a loop: #2 waits for #3, #3 waits for #2. Clear one of those waits first.')
    expect(refusal([1])).toBe('That makes a loop: #2 waits for #1, #1 waits for #3, #3 waits for #2. Clear one of those waits first.')
  })

  it('are unknown hold lanes and boards without a default', () => {
    expect(refusal([], { holdLaneId: 'qa' })).toBe('Lane qa does not exist.')
    const lanes = [lane('todo')]
    const free = { ticketNumber: 9, previous: {}, tickets, lanes, projectPath: '/repo' }
    expect(waitRefusal({ ...free, next: { waitsFor: [1] } })).toBe('This board has no default hold lane. Add --hold-lane <lane>.')
    expect(waitRefusal({ ...free, next: { waitsFor: [1], holdLaneId: 'todo' } })).toBeUndefined()
  })

  it('never stop someone from taking a wait away', () => {
    expect(refusal([3], { previous: { waitsFor: [3, 1] } })).toBeUndefined()
    expect(refusal([], { previous: { waitsFor: [3] } })).toBeUndefined()
  })

  it('survive a loop already in the data', () => {
    const looped = [ticket(1, 'design', { waitsFor: [2] }), ticket(2, 'design', { waitsFor: [1] })]
    expect(waitChain(looped, 1, 5)).toBeUndefined()
  })
})

describe('#392 hold lanes and workflows', () => {
  const lanesOf = (lanes: SwimLane[]) => lanes.map(({ id, name }) => ({ id, name }))
  const withOtherWorkflow = (board: ProjectBoard, otherLanes: SwimLane[]): ProjectBoard => ({
    ...board,
    activeWorkflowId: 'shown',
    workflows: [
      { id: 'shown', name: 'Shown', lanes: lanesOf(board.lanes) },
      { id: 'hidden', name: 'Hidden', lanes: lanesOf(otherLanes) }
    ]
  })
  const holdLanesAfterDeleting = (board: ProjectBoard) => removeLaneFromBoard(board, 'review').tickets.map(({ holdLaneId }) => holdLaneId)

  it('a deleted lane is no longer a hold lane, unless another workflow may still have it', () => {
    const board = boardOf([ticket(1, 'design', { holdLaneId: 'review' }), ticket(2, 'design', { holdLaneId: 'design' })])
    expect(holdLanesAfterDeleting(board)).toEqual([undefined, 'design'])
    expect(holdLanesAfterDeleting(withOtherWorkflow(board, LANES))).toEqual(['review', 'design'])
  })

  it('a wait stays while its lane or hold lane is hidden', () => {
    const lanes = [lane('design'), lane('done', { closesTicket: true })]
    const settledWith = (waiting: Ticket) => settledNumbers(withOtherWorkflow(boardOf([ticket(1, 'done'), waiting], lanes), LANES))
    expect(settledWith(ticket(2, 'in-development', { waitsFor: [1] }))).toEqual([])
    expect(settledWith(ticket(2, 'design', { waitsFor: [1] }))).toEqual([])
    expect(settledWith(ticket(2, 'design', { waitsFor: [1], holdLaneId: 'design' }))).toHaveLength(1)
  })
})
