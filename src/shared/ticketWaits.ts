import { isFullAuto, isParkedAfterRestore } from './moveRules.js'
import type { SwimLane, Ticket } from './tickets.js'
import { type ProjectBoard, boardLaneById, isInNoWorkflow, lanesOnlyInInactiveWorkflows, UNASSIGNED_LANE_ID } from './board.js'
import { baseLaneId, laneWithBaseId } from './laneIds.js'

export const DEFAULT_HOLD_LANE_ID = 'in-development'

type Wait = Pick<Ticket, 'waitsFor' | 'holdLaneId'>
type LaneList = Pick<SwimLane, 'id'>[]

export const defaultHoldLaneId = (lanes: LaneList): string | undefined => laneWithBaseId(lanes, DEFAULT_HOLD_LANE_ID)?.id

export const isTicketNumberList = (value: unknown): value is number[] =>
  Array.isArray(value) && value.every((entry) => Number.isSafeInteger(entry) && entry > 0)

export const isWaiting = ({ waitsFor }: Wait): boolean => Boolean(waitsFor?.length)

export const effectiveHoldLaneId = ({ holdLaneId }: Wait, lanes: LaneList): string | undefined => {
  const isOnBoard = (laneId: string) => laneId === UNASSIGNED_LANE_ID || lanes.some((lane) => lane.id === laneId)
  return [holdLaneId, defaultHoldLaneId(lanes)].find((laneId) => laneId !== undefined && isOnBoard(laneId))
}

const heldLaneIds = (wait: Wait, lanes: LaneList): Set<string> => {
  const laneIdsInOrder = [UNASSIGNED_LANE_ID, ...lanes.map((lane) => lane.id)]
  const holdLaneId = effectiveHoldLaneId(wait, lanes)
  const firstHeldIndex = holdLaneId === undefined ? 0 : laneIdsInOrder.indexOf(holdLaneId)
  return new Set(laneIdsInOrder.slice(firstHeldIndex))
}

export const isHeld = (ticket: Ticket, board: ProjectBoard): boolean =>
  isWaiting(ticket) && heldLaneIds(ticket, board.lanes).has(ticket.laneId)

const laneMatchingOtherWorkflow = (board: ProjectBoard, laneId: string): SwimLane | undefined =>
  lanesOnlyInInactiveWorkflows(board).has(laneId) ? laneWithBaseId(board.lanes, baseLaneId(laneId)) : undefined

const isInClosedLane = ({ laneId }: Ticket, board: ProjectBoard): boolean => {
  const lane = boardLaneById(board, laneId) ?? laneMatchingOtherWorkflow(board, laneId)
  return Boolean(lane?.closesTicket)
}

const isMergedAfterEntering = (ticket: Ticket, laneIds: Set<string>): boolean => {
  if (ticket.pullRequestState !== 'merged' || !ticket.pullRequestMergedAt) return false
  const baseLaneIds = new Set([...laneIds].map(baseLaneId))
  const visits = (ticket.laneVisits ?? []).filter((visit) => baseLaneIds.has(baseLaneId(visit.laneId)))
  if (visits.length === 0) return false
  const firstEnteredAt = Math.min(...visits.map((visit) => Date.parse(visit.enteredAt)))
  return Date.parse(ticket.pullRequestMergedAt) > firstEnteredAt
}

export const isFinishedFor = (awaitedTicket: Ticket, wait: Wait, board: ProjectBoard): boolean =>
  isInClosedLane(awaitedTicket, board) || isMergedAfterEntering(awaitedTicket, heldLaneIds(wait, board.lanes))

export interface WaitSettlement {
  ticket: Ticket
  awaited: number[]
  finished: number[]
  remaining: number[]
}

const waitingTicketsOnView = (board: ProjectBoard): Ticket[] => {
  const waitingTickets = board.tickets.filter((ticket) => isWaiting(ticket) && !isInNoWorkflow(ticket))
  if (waitingTickets.length === 0) return []
  const hiddenLaneIds = lanesOnlyInInactiveWorkflows(board)
  const isHiddenDefault = (laneId: string) => baseLaneId(laneId) === DEFAULT_HOLD_LANE_ID
  const defaultLaneId = defaultHoldLaneId(board.lanes) ?? [...hiddenLaneIds].find(isHiddenDefault) ?? DEFAULT_HOLD_LANE_ID
  return waitingTickets.filter(
    ({ laneId, holdLaneId = defaultLaneId }) => !hiddenLaneIds.has(laneId) && !hiddenLaneIds.has(holdLaneId)
  )
}

export const waitSettlements = (board: ProjectBoard): WaitSettlement[] => {
  const waitingTickets = waitingTicketsOnView(board)
  if (waitingTickets.length === 0) return []
  const ticketByNumber = new Map(board.tickets.map((ticket) => [ticket.number, ticket]))
  return waitingTickets.flatMap((ticket) => {
    const awaited = [...(ticket.waitsFor ?? [])]
    if (isInClosedLane(ticket, board)) return [{ ticket, awaited, finished: [], remaining: [] }]
    const isStillAwaited = (number: number) => {
      const awaitedTicket = ticketByNumber.get(number)
      return awaitedTicket !== undefined && !isFinishedFor(awaitedTicket, ticket, board)
    }
    const remaining = awaited.filter(isStillAwaited)
    const finished = awaited.filter((number) => !remaining.includes(number))
    return finished.length > 0 ? [{ ticket, awaited, finished, remaining }] : []
  })
}

type WaitLink = Pick<Ticket, 'number' | 'waitsFor'>

export const waitChain = (tickets: WaitLink[], fromNumber: number, toNumber: number): number[] | undefined => {
  const waitsByNumber = new Map(tickets.map((ticket) => [ticket.number, ticket.waitsFor ?? []]))
  const visitedNumbers = new Set<number>()
  const chainFrom = (number: number): number[] | undefined => {
    if (number === toNumber) return [number]
    if (visitedNumbers.has(number)) return undefined
    visitedNumbers.add(number)
    for (const awaitedNumber of waitsByNumber.get(number) ?? []) {
      const restOfChain = chainFrom(awaitedNumber)
      if (restOfChain) return [number, ...restOfChain]
    }
    return undefined
  }
  return chainFrom(fromNumber)
}

const loopRefusal = (chain: number[]): string => {
  const links = chain.slice(1).map((number, index) => `#${chain[index]} waits for #${number}`)
  return `That makes a loop: ${links.join(', ')}. Clear one of those waits first.`
}

export interface WaitChange {
  ticketNumber: number
  previous: Wait
  next: Wait
  tickets: WaitLink[]
  lanes: LaneList
  projectPath: string
}

export const waitRefusal = ({ ticketNumber, previous, next, tickets, lanes, projectPath }: WaitChange): string | undefined => {
  const knownNumbers = new Set(tickets.map((ticket) => ticket.number))
  const addedNumbers = (next.waitsFor ?? []).filter((number) => !previous.waitsFor?.includes(number))
  for (const number of addedNumbers) {
    if (number === ticketNumber) return "A ticket can't wait for itself."
    if (!knownNumbers.has(number)) return `No ticket #${number} in project ${projectPath}`
    const chain = waitChain(tickets, number, ticketNumber)
    if (chain) return loopRefusal([ticketNumber, ...chain])
  }
  const holdLaneChanged = (next.holdLaneId ?? undefined) !== (previous.holdLaneId ?? undefined)
  const isPickedLaneMissing = Boolean(next.holdLaneId) && effectiveHoldLaneId(next, lanes) !== next.holdLaneId
  if (holdLaneChanged && isPickedLaneMissing) return `Lane ${next.holdLaneId} does not exist.`
  if (addedNumbers.length > 0 && effectiveHoldLaneId(next, lanes) === undefined) {
    return 'This board has no default hold lane. Add --hold-lane <lane>.'
  }
  return undefined
}

export const ticketNumbersText = (numbers: number[]): string => numbers.map((number) => `#${number}`).join(', ')

const areFinishedText = (numbers: number[]): string =>
  `${ticketNumbersText(numbers)} ${numbers.length === 1 ? 'is' : 'are'} finished`

export const waitLabel = (ticket: Ticket, held: boolean): string =>
  `${held ? 'held · ' : ''}waits for ${ticketNumbersText(ticket.waitsFor ?? [])}`

export const waitExplanation = (ticket: Ticket, board: ProjectBoard): string => {
  const whenFinished = areFinishedText(ticket.waitsFor ?? [])
  if (!isHeld(ticket, board)) {
    const holdLaneId = effectiveHoldLaneId(ticket, board.lanes)
    const holdLaneName = board.lanes.find((lane) => lane.id === holdLaneId)?.name ?? holdLaneId
    return `Runs as usual in this lane. From ${holdLaneName} on, its agent waits until ${whenFinished}.`
  }
  const currentLane = boardLaneById(board, ticket.laneId)
  const isOnFullAuto = currentLane !== undefined && isFullAuto(ticket, currentLane)
  const isParked = isParkedAfterRestore(ticket)
  if (isOnFullAuto && !isParked) return `Held in this lane. Its agent starts by itself when ${whenFinished}.`
  const reasonForRun = isOnFullAuto ? 'It was restored from the trash' : 'Full auto is off'
  return `Held in this lane until ${whenFinished}. ${reasonForRun}, so start it with Run.`
}

export const heldTicketsText = (tickets: Ticket[]): string =>
  tickets.map((ticket) => `#${ticket.number} (waits for ${ticketNumbersText(ticket.waitsFor ?? [])})`).join(', ')

export const waitOverNotice = (finished: number[], ticketNumber: number, starts: boolean): string =>
  `${areFinishedText(finished)}. ${starts ? `Starting #${ticketNumber}` : `#${ticketNumber} is ready to run`}.`

export const waitRemovedNotice = (ticketNumber: number): string => `#${ticketNumber} no longer waits. Start it with Run.`
