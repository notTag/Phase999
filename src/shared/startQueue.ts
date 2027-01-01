export interface QueuedTicket {
  ticketId: string
  laneId: string
}

export interface StartQueueEntry extends QueuedTicket {
  sessionId?: string
  scriptTabTitle?: string
  scriptRunId?: string
}

export interface LeavingTicket extends QueuedTicket {
  isRunByHand?: boolean
}

export interface StartQueueEvent extends QueuedTicket {
  kind: 'turn' | 'removed' | 'run-by-hand'
}

export interface StartQueueJoin {
  joined: QueuedTicket[]
  startingCount: number
}

export interface ListedStart extends QueuedTicket {
  id: number
  isStarting: boolean
}

export interface StartQueueList {
  limit: number
  starts: ListedStart[]
}

export interface PlacedStart extends ListedStart {
  placeInLine?: number
}

export const inStartOrder = (starts: ListedStart[]): PlacedStart[] => {
  const starting = starts.filter(({ isStarting }) => isStarting)
  const waiting = starts.filter(({ isStarting }) => !isStarting)
  return [...starting, ...waiting.map((start, index) => ({ ...start, placeInLine: index + 1 }))]
}

export const startQueueSummary = ({ limit, starts }: StartQueueList): string => {
  const startingCount = starts.filter(({ isStarting }) => isStarting).length
  const waitingCount = starts.length - startingCount
  const starting = startingCount > limit ? `${startingCount} starting, limit ${limit}` : `${startingCount} of ${limit} starting`
  return waitingCount > 0 ? `${starting} · ${waitingCount} waiting` : starting
}

export type StartQueueLeave = 'left' | 'starting' | 'absent'

export const START_REPORTS = ['launched', 'ended', 'postponed'] as const

export type StartReport = (typeof START_REPORTS)[number]
