import { formatClockTime } from '@/components/board/boardFormat'
import type { PendingLaunchRetry } from '@/shared/launchProblem'
import { plural } from '@/shared/projectTypes'

export type FailedStarter = 'agent' | 'script' | 'full-auto'

export interface FailedStart {
  ticketId: string
  number: number
  reason: string
  hasRetryButton: boolean
}

export interface FailedStartGroup {
  laneKey: string
  laneName: string
  starter: FailedStarter
  starts: FailedStart[]
}

export type FailedStartLane = Omit<FailedStartGroup, 'starts'>

const withoutPrefix = (text: string, prefix: string) => (text.startsWith(prefix) ? text.slice(prefix.length) : text)

export const withFailedStart = (groups: FailedStartGroup[], lane: FailedStartLane, failedStart: FailedStart): FailedStartGroup[] => {
  const isSameLane = (group: FailedStartGroup) => group.laneKey === lane.laneKey && group.starter === lane.starter
  const start = { ...failedStart, reason: withoutPrefix(failedStart.reason, `#${failedStart.number}: `) }
  if (!groups.some(isSameLane)) return [...groups, { ...lane, starts: [start] }]
  return groups.map((group) => {
    if (!isSameLane(group)) return group
    const otherStarts = group.starts.filter(({ ticketId }) => ticketId !== start.ticketId)
    return { ...group, starts: [...otherStarts, start] }
  })
}

const ticketNumbers = (starts: Pick<FailedStart, 'number'>[]) => starts.map(({ number }) => `#${number}`).join(', ')

export const fullAutoFailureHeadline = (starts: Pick<FailedStart, 'number'>[], laneName: string) =>
  `Full auto couldn't start ${ticketNumbers(starts)} in ${laneName}.`

export const retryInstruction = (retryableCount: number) => {
  if (retryableCount === 0) return ''
  return ` Press Retry on ${retryableCount === 1 ? 'the ticket' : 'each ticket'} to try again.`
}

const headlineOf = ({ starter, starts, laneName }: FailedStartGroup) => {
  if (starter !== 'full-auto') return `Couldn't start ${plural(starts.length, starter)} in ${laneName}.`
  const retryableCount = starts.filter(({ hasRetryButton }) => hasRetryButton).length
  return `${fullAutoFailureHeadline(starts, laneName)}${retryInstruction(retryableCount)}`
}

export const failedStartsText = (groups: FailedStartGroup[]): string =>
  groups
    .flatMap((group) => [headlineOf(group), ...group.starts.map(({ number, reason }) => `#${number}: ${reason}`)])
    .join('\n')

export const pendingRetriesText = (launchRetries: Record<string, PendingLaunchRetry>): string => {
  const failures = Object.values(launchRetries).flatMap(({ retryAt, failedStart }) => (failedStart ? [{ ...failedStart, retryAt }] : []))
  const laneKeys = [...new Set(failures.map(({ laneKey }) => laneKey))]
  return laneKeys
    .flatMap((laneKey) => {
      const laneFailures = failures.filter((failure) => failure.laneKey === laneKey)
      const lines = laneFailures.map(({ number, retryAt, reason }) => `#${number}: next try at ${formatClockTime(retryAt)}. ${reason}`)
      return [fullAutoFailureHeadline(laneFailures, laneFailures[0].laneName), ...lines]
    })
    .join('\n')
}
