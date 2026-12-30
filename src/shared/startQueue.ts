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

export type StartQueueLeave = 'left' | 'starting' | 'absent'

export const START_REPORTS = ['launched', 'ended', 'postponed'] as const

export type StartReport = (typeof START_REPORTS)[number]
