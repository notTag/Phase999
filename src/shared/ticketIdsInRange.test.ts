import { describe, expect, it } from 'vitest'
import { ticketIdsInRange } from './projectTypes'

const lane = ['a', 'b', 'c', 'd']

describe('ticketIdsInRange (#362)', () => {
  it.each([
    ['downwards', 'b', 'd', ['b', 'c', 'd']],
    ['upwards', 'c', 'a', ['a', 'b', 'c']],
    ['same card', 'b', 'b', ['b']],
    ['no anchor', null, 'c', ['c']],
    ['anchor missing from the lane', 'elsewhere', 'c', ['c']],
    ['clicked card missing from the lane', 'a', 'gone', ['gone']]
  ])('%s', (_name, anchorId, clickedId, expectedIds) => {
    expect(ticketIdsInRange(lane, anchorId, clickedId)).toEqual(expectedIds)
  })
})
