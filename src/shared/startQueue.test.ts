import { describe, expect, it } from 'vitest'

import { inStartOrder, startQueueSummary } from './startQueue'

const start = (id: number, isStarting: boolean) => ({ id, ticketId: `t${id}`, laneId: 'dev', isStarting })

describe('start queue list helpers (#463)', () => {
  it('puts starting tickets first and counts places among the waiting ones', () => {
    const ordered = inStartOrder([start(1, false), start(2, true), start(3, false), start(4, true)])
    expect(ordered.map(({ id, placeInLine }) => [id, placeInLine])).toEqual([[2, undefined], [4, undefined], [1, 1], [3, 2]])
  })

  it.each([
    [3, [], '0 of 3 starting'],
    [3, [start(1, true), start(2, true), start(3, false)], '2 of 3 starting · 1 waiting'],
    [1, [start(1, true), start(2, true), start(3, false)], '2 starting, limit 1 · 1 waiting']
  ])('sums up with limit %i', (limit, starts, expected) => {
    expect(startQueueSummary({ limit, starts })).toBe(expected)
  })
})
