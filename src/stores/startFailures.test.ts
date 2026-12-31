import { describe, expect, it } from 'vitest'

import { failedStartsText, withFailedStart, type FailedStart, type FailedStartGroup } from '@/stores/startFailures'

const LANE = { laneKey: '/code/app\ndev', laneName: 'Dev', starter: 'full-auto' } as const
const failureOf = (number: number, reason: string, hasRetryButton = true): FailedStart => ({ ticketId: `t${number}`, number, reason, hasRetryButton })
const groupsOf = (...failures: FailedStart[]) =>
  failures.reduce<FailedStartGroup[]>((groups, failure) => withFailedStart(groups, LANE, failure), [])

describe('failed starts', () => {
  it('replaces the earlier failure of the same ticket', () => {
    const groups = groupsOf(failureOf(1, 'No such terminal'), failureOf(2, 'Disk full'), failureOf(1, 'Timed out'))
    expect(groups).toHaveLength(1)
    expect(groups[0].starts.map(({ number, reason }) => [number, reason])).toEqual([[2, 'Disk full'], [1, 'Timed out']])
  })

  it.each([
    ['none', [false, false], ''],
    ['one', [true, false], ' Press Retry on the ticket to try again.'],
    ['several', [true, true], ' Press Retry on each ticket to try again.']
  ])('asks for Retry when %s of the tickets can be retried', (_name, [first, second], instruction) => {
    const groups = groupsOf(failureOf(1, 'Disk full', first), failureOf(2, 'Disk full', second))
    expect(failedStartsText(groups)).toBe(`Full auto couldn't start #1, #2 in Dev.${instruction}\n#1: Disk full\n#2: Disk full`)
  })
})
