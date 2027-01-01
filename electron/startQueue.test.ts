import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { StartQueueEntry, StartQueueEvent } from '../src/shared/startQueue.js'
import { createStartQueue, POSTPONED_TURN_MS, START_TIME_LIMIT_MS, UP_CHECK_INTERVAL_MS } from './startQueue.js'

const entry = (number: number, laneId = 'dev'): StartQueueEntry => ({ ticketId: `t${number}`, laneId, sessionId: `s${number}` })
const entries = (count: number) => Array.from({ length: count }, (_, index) => entry(index + 1))

const setUp = (startLimit = 3) => {
  const settings = { limit: startLimit }
  const upSessions = new Set<string>()
  const queue = createStartQueue({
    limit: () => settings.limit,
    areUp: async (checked) => checked.map(({ sessionId = '' }) => upSessions.has(sessionId))
  })
  const openWindow = () => {
    const events: StartQueueEvent[] = []
    let closeWindow: () => void = () => undefined
    const id = {}
    const owner = {
      id,
      notify: (event: StartQueueEvent) => void events.push(event),
      onGone: (listener: () => void) => {
        closeWindow = listener
        return () => undefined
      }
    }
    const turns = () => [...new Set(events.filter(({ kind }) => kind === 'turn').map(({ ticketId }) => ticketId))]
    const removed = () => events.filter(({ kind }) => kind === 'removed').map(({ ticketId }) => ticketId)
    const report = (number: number, outcome: 'launched' | 'ended' | 'postponed') => queue.report(id, entry(number), outcome)
    const turnCount = () => events.filter(({ kind }) => kind === 'turn').length
    const runByHand = () => events.filter(({ kind }) => kind === 'run-by-hand').map(({ ticketId }) => ticketId)
    return { join: (joining: StartQueueEntry[]) => queue.join(owner, joining), turns, turnCount, removed, runByHand, report, close: () => closeWindow() }
  }
  return { queue, settings, upSessions, openWindow }
}

beforeEach(() => void vi.useFakeTimers())
afterEach(() => void vi.useRealTimers())

const pass = (milliseconds: number) => vi.advanceTimersByTimeAsync(milliseconds)

describe('start queue (#403)', () => {
  it('starts 3 of 8 and gives each freed slot to the next in line', async () => {
    const { openWindow } = setUp()
    const window = openWindow()
    expect(window.join(entries(8)).startingCount).toBe(3)
    expect(window.turns()).toEqual(['t1', 't2', 't3'])
    window.report(2, 'ended')
    expect(window.turns()).toEqual(['t1', 't2', 't3', 't4'])
    for (const number of [1, 3, 4, 5, 6, 7, 8]) window.report(number, 'ended')
    expect(window.turns()).toEqual(['t1', 't2', 't3', 't4', 't5', 't6', 't7', 't8'])
  })

  it('shares one limit between windows and lanes', () => {
    const { openWindow } = setUp()
    const [first, second] = [openWindow(), openWindow()]
    first.join([entry(1), entry(2)])
    expect(second.join([entry(3, 'prd'), entry(4, 'prd')]).startingCount).toBe(1)
    expect(second.turns()).toEqual(['t3'])
  })

  it('takes a ticket once per lane, whichever window asks', () => {
    const { openWindow } = setUp(1)
    const [first, second] = [openWindow(), openWindow()]
    first.join(entries(2))
    expect(second.join(entries(2)).joined).toEqual([])
    expect(second.join([entry(2, 'prd')]).joined).toEqual([{ ticketId: 't2', laneId: 'prd' }])
  })

  it('takes a ticket again once its launch went out, and still counts the first slot', async () => {
    const { openWindow } = setUp(2)
    const window = openWindow()
    window.join(entries(1))
    window.report(1, 'launched')
    const secondSession = { ...entry(1), sessionId: 's1-again' }
    expect(window.join([secondSession, entry(2)])).toEqual({
      joined: [{ ticketId: 't1', laneId: 'dev' }, { ticketId: 't2', laneId: 'dev' }],
      startingCount: 1
    })
    window.report(1, 'launched')
    expect(window.turns()).toEqual(['t1'])
    await pass(START_TIME_LIMIT_MS)
    expect(window.turns()).toEqual(['t1', 't2'])
  })

  it('frees a slot once the session was found on two checks in a row', async () => {
    const { openWindow, upSessions } = setUp(1)
    const window = openWindow()
    window.join(entries(2))
    window.report(1, 'launched')
    upSessions.add('s1')
    await pass(UP_CHECK_INTERVAL_MS)
    upSessions.delete('s1')
    await pass(UP_CHECK_INTERVAL_MS)
    upSessions.add('s1')
    await pass(UP_CHECK_INTERVAL_MS)
    expect(window.turns()).toEqual(['t1'])
    await pass(UP_CHECK_INTERVAL_MS)
    expect(window.turns()).toEqual(['t1', 't2'])
  })

  it('frees the slot of an agent that never comes up 60 seconds after its launch', async () => {
    const { openWindow } = setUp(1)
    const window = openWindow()
    window.join(entries(2))
    await pass(2 * START_TIME_LIMIT_MS)
    expect(window.turns()).toEqual(['t1'])
    window.report(1, 'launched')
    await pass(START_TIME_LIMIT_MS - 1)
    expect(window.turns()).toEqual(['t1'])
    await pass(1)
    expect(window.turns()).toEqual(['t1', 't2'])
  })

  it('still frees slots when the process check hangs', async () => {
    const queue = createStartQueue({ limit: () => 1, areUp: () => new Promise(() => undefined) })
    const turns = new Set<string>()
    const owner = { id: {}, notify: ({ ticketId }: StartQueueEvent) => void turns.add(ticketId), onGone: () => () => undefined }
    queue.join(owner, entries(2))
    queue.report(owner.id, entry(1), 'launched')
    await pass(START_TIME_LIMIT_MS)
    expect([...turns]).toEqual(['t1', 't2'])
  })

  it('starts waiting tickets as soon as the limit is raised, and stops none when it is lowered (#435)', () => {
    const { openWindow, queue, settings } = setUp(1)
    const window = openWindow()
    window.join(entries(5))
    settings.limit = 3
    queue.giveTurns()
    expect(window.turns()).toEqual(['t1', 't2', 't3'])
    settings.limit = 1
    queue.giveTurns()
    expect(window.removed()).toEqual([])
    window.report(1, 'ended')
    window.report(2, 'ended')
    expect(window.turns()).toEqual(['t1', 't2', 't3'])
    window.report(3, 'ended')
    expect(window.turns()).toEqual(['t1', 't2', 't3', 't4'])
  })

  it('follows a limit that is raised or lowered while tickets wait', async () => {
    const { openWindow, settings } = setUp(1)
    const window = openWindow()
    window.join(entries(5))
    settings.limit = 3
    await pass(UP_CHECK_INTERVAL_MS)
    expect(window.turns()).toEqual(['t1', 't2', 't3'])
    settings.limit = 2
    window.report(1, 'ended')
    expect(window.turns()).toHaveLength(3)
    window.report(2, 'ended')
    expect(window.turns()).toHaveLength(4)
  })

  it('keeps a postponed ticket first in line, without a slot, and tries it again after 10 seconds', async () => {
    const { openWindow } = setUp(1)
    const window = openWindow()
    window.join(entries(3))
    window.report(1, 'postponed')
    expect(window.turns()).toEqual(['t1', 't2'])
    await pass(POSTPONED_TURN_MS)
    window.report(2, 'ended')
    expect(window.turns()).toEqual(['t1', 't2'])
    window.report(1, 'ended')
    expect(window.turns()).toEqual(['t1', 't2', 't3'])
  })

  it('takes a waiting ticket out for any window and tells the one that queued it', () => {
    const { queue, openWindow } = setUp(1)
    const window = openWindow()
    window.join(entries(3))
    expect(queue.leave(entry(2))).toBe('left')
    expect(window.removed()).toEqual(['t2'])
    window.report(1, 'ended')
    expect(window.turns()).toEqual(['t1', 't3'])
  })

  it('tells the window that queued a ticket when it was run by hand instead', () => {
    const { queue, openWindow } = setUp(1)
    const window = openWindow()
    window.join(entries(2))
    expect(queue.leave({ ...entry(2), isRunByHand: true })).toBe('left')
    expect(window.runByHand()).toEqual(['t2'])
    expect(window.removed()).toEqual([])
  })

  it('repeats a turn on every check until the window answers it', async () => {
    const { openWindow } = setUp(1)
    const window = openWindow()
    window.join(entries(1))
    await pass(2 * UP_CHECK_INTERVAL_MS)
    expect(window.turnCount()).toBe(3)
    window.report(1, 'launched')
    await pass(2 * UP_CHECK_INTERVAL_MS)
    expect(window.turnCount()).toBe(3)
  })

  it('does not take out a ticket whose turn came', () => {
    const { queue, openWindow } = setUp(1)
    const window = openWindow()
    window.join(entries(1))
    expect(queue.leave(entry(1))).toBe('starting')
    window.report(1, 'launched')
    expect(queue.leave(entry(1))).toBe('absent')
    expect(queue.leave(entry(9))).toBe('absent')
  })

  it('drops the tickets of a closed window and frees the slots it had not launched with', async () => {
    const { openWindow } = setUp(2)
    const [closing, staying] = [openWindow(), openWindow()]
    closing.join(entries(4))
    staying.join([entry(5), entry(6), entry(7)])
    closing.report(1, 'launched')
    closing.close()
    expect(closing.turns()).toEqual(['t1', 't2'])
    expect(staying.turns()).toEqual(['t5'])
    await pass(START_TIME_LIMIT_MS)
    expect(staying.turns()).toEqual(['t5', 't6'])
  })

  it('ignores a report from a window that does not own the ticket', () => {
    const { openWindow } = setUp(1)
    const [owner, stranger] = [openWindow(), openWindow()]
    owner.join(entries(2))
    stranger.report(1, 'ended')
    expect(owner.turns()).toEqual(['t1'])
  })

  it('stops its timer once the queue is empty', async () => {
    const { openWindow } = setUp()
    const window = openWindow()
    window.join(entries(1))
    window.report(1, 'ended')
    await pass(UP_CHECK_INTERVAL_MS)
    expect(vi.getTimerCount()).toBe(0)
  })
})

describe('start queue list (#463)', () => {
  it('lists starts in join order with their state and the limit, without session details', () => {
    const { queue, openWindow } = setUp(1)
    openWindow().join(entries(2))
    expect(queue.list()).toEqual({
      limit: 1,
      starts: [
        { id: 1, ticketId: 't1', laneId: 'dev', isStarting: true },
        { id: 2, ticketId: 't2', laneId: 'dev', isStarting: false }
      ]
    })
  })

  it('gives a ticket queued again after its launch an id of its own', () => {
    const { queue, openWindow } = setUp(1)
    const window = openWindow()
    window.join(entries(1))
    window.report(1, 'launched')
    window.join(entries(1))
    expect(queue.list().starts.map(({ id, isStarting }) => [id, isStarting])).toEqual([[1, true], [2, false]])
  })

  it('keeps the place of a postponed start', () => {
    const { queue, openWindow } = setUp(1)
    const window = openWindow()
    window.join(entries(3))
    window.report(1, 'postponed')
    expect(queue.list().starts.map(({ ticketId, isStarting }) => [ticketId, isStarting])).toEqual([['t1', false], ['t2', true], ['t3', false]])
  })

  it('gives no turns, even when a slot is free', () => {
    const { queue, settings, openWindow } = setUp(1)
    const window = openWindow()
    window.join(entries(2))
    settings.limit = 2
    expect(queue.list().limit).toBe(2)
    expect(window.turns()).toEqual(['t1'])
  })
})
