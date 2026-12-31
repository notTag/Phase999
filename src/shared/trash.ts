import type { Ticket } from './tickets.js'

export interface TrashedTicket {
  id: string
  number: number
  title: string
  laneId: string
  laneName: string
  deletedAt: string
}

export interface RestoredTicket {
  ticket: Ticket
  goneLaneName?: string
  previousNumber?: number
}
