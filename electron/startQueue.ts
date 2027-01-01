import { launchKey } from '../src/shared/launchProblem.js'
import type {
  LeavingTicket,
  QueuedTicket,
  StartQueueEntry,
  StartQueueEvent,
  StartQueueJoin,
  StartQueueLeave,
  StartQueueList,
  StartReport
} from '../src/shared/startQueue.js'

export const UP_CHECK_INTERVAL_MS = 5_000
export const START_TIME_LIMIT_MS = 60_000
export const POSTPONED_TURN_MS = 10_000
const SIGHTINGS_WHEN_UP = 2

export interface StartQueueOwner {
  id: object
  notify: (event: StartQueueEvent) => void
  onGone: (listener: () => void) => () => void
}

interface QueuedStart {
  id: number
  entry: StartQueueEntry
  owner: StartQueueOwner
  isStarting: boolean
  waitsUntil: number
  sightings: number
  launchedAt?: number
}

interface StartQueueDependencies {
  limit: () => number
  areUp: (entries: StartQueueEntry[]) => Promise<boolean[]>
}

const keyOf = ({ ticketId, laneId }: QueuedTicket) => launchKey(ticketId, laneId)

const ticketOf = ({ ticketId, laneId }: QueuedTicket): QueuedTicket => ({ ticketId, laneId })

const notifyOwner = ({ entry, owner }: QueuedStart, kind: StartQueueEvent['kind']) =>
  owner.notify({ kind, ...ticketOf(entry) })

export const createStartQueue = ({ limit, areUp }: StartQueueDependencies) => {
  const starts = new Set<QueuedStart>()
  const stopWatchingOwner = new Map<object, () => void>()
  let timer: ReturnType<typeof setInterval> | undefined
  let isCheckingUp = false
  let lastStartId = 0

  const startsOf = (ticket: QueuedTicket) => [...starts].filter(({ entry }) => keyOf(entry) === keyOf(ticket))

  const unlaunchedStartOf = (ticket: QueuedTicket) => startsOf(ticket).find(({ launchedAt }) => launchedAt === undefined)

  const startingCount = () => [...starts].filter(({ isStarting }) => isStarting).length

  const giveTurns = () => {
    const startLimit = limit()
    for (const start of starts) {
      if (startingCount() >= startLimit) return
      if (start.isStarting || start.waitsUntil > Date.now()) continue
      start.isStarting = true
      notifyOwner(start, 'turn')
    }
  }

  const repeatUnansweredTurns = () => {
    for (const start of starts) {
      if (start.isStarting && start.launchedAt === undefined) notifyOwner(start, 'turn')
    }
  }

  const removeTimedOut = () => {
    for (const start of starts) {
      const isTimedOut = start.launchedAt !== undefined && Date.now() - start.launchedAt >= START_TIME_LIMIT_MS
      if (isTimedOut) starts.delete(start)
    }
  }

  const removeUp = async () => {
    const launched = [...starts].filter(({ launchedAt }) => launchedAt !== undefined)
    if (isCheckingUp || launched.length === 0) return
    isCheckingUp = true
    try {
      const upChecks = await areUp(launched.map(({ entry }) => entry)).catch((): boolean[] => [])
      launched.forEach((start, index) => {
        start.sightings = upChecks[index] ? start.sightings + 1 : 0
        if (start.sightings >= SIGHTINGS_WHEN_UP) starts.delete(start)
      })
    } finally {
      isCheckingUp = false
    }
  }

  const stopWhenEmpty = () => {
    if (starts.size > 0) return
    clearInterval(timer)
    timer = undefined
  }

  const check = async () => {
    repeatUnansweredTurns()
    removeTimedOut()
    giveTurns()
    await removeUp()
    giveTurns()
    stopWhenEmpty()
  }

  const keepChecking = () => {
    if (timer) return
    timer = setInterval(() => void check(), UP_CHECK_INTERVAL_MS)
    timer.unref()
  }

  const dropOwner = (ownerId: object) => {
    stopWatchingOwner.get(ownerId)?.()
    stopWatchingOwner.delete(ownerId)
    for (const start of starts) {
      if (start.owner.id === ownerId && start.launchedAt === undefined) starts.delete(start)
    }
    giveTurns()
  }

  const watchOwner = (owner: StartQueueOwner) => {
    if (stopWatchingOwner.has(owner.id)) return
    stopWatchingOwner.set(owner.id, () => undefined)
    const stopWatching = owner.onGone(() => dropOwner(owner.id))
    if (stopWatchingOwner.has(owner.id)) stopWatchingOwner.set(owner.id, stopWatching)
  }

  const join = (owner: StartQueueOwner, entries: StartQueueEntry[]): StartQueueJoin => {
    const joined: QueuedStart[] = []
    for (const entry of entries) {
      if (unlaunchedStartOf(entry)) continue
      lastStartId += 1
      const start = { id: lastStartId, entry, owner, isStarting: false, waitsUntil: 0, sightings: 0 }
      starts.add(start)
      joined.push(start)
    }
    watchOwner(owner)
    giveTurns()
    keepChecking()
    return {
      joined: joined.map(({ entry }) => ticketOf(entry)),
      startingCount: joined.filter(({ isStarting }) => isStarting).length
    }
  }

  const leave = (ticket: LeavingTicket): StartQueueLeave => {
    const start = unlaunchedStartOf(ticket)
    if (!start) return 'absent'
    if (start.isStarting) return 'starting'
    starts.delete(start)
    notifyOwner(start, ticket.isRunByHand ? 'run-by-hand' : 'removed')
    return 'left'
  }

  const report = (ownerId: object, ticket: QueuedTicket, outcome: StartReport) => {
    const start = unlaunchedStartOf(ticket) ?? startsOf(ticket).at(-1)
    if (!start?.isStarting || start.owner.id !== ownerId) return
    if (outcome === 'launched') {
      start.launchedAt = Date.now()
      return
    }
    if (outcome === 'ended') starts.delete(start)
    if (outcome === 'postponed') {
      start.isStarting = false
      start.waitsUntil = Date.now() + POSTPONED_TURN_MS
    }
    giveTurns()
  }

  const list = (): StartQueueList => ({
    limit: limit(),
    starts: [...starts].map(({ id, entry, isStarting }) => ({ id, ...ticketOf(entry), isStarting }))
  })

  return { join, leave, report, giveTurns, list }
}
