import type { PullRequestState } from './github.js'
import { baseLaneId } from './laneIds.js'

export const RELEASE_LANE_ID = 'in-dev'
export const RELEASED_LANE_ID = 'in-production'

export const isReleaseLane = (laneId: string): boolean => baseLaneId(laneId) === RELEASE_LANE_ID

export type ReleasePosition = 'new-batch' | 'resume' | 'stamp-only' | 'needs-person'
export type ReleaseStepId = 'preflight' | 'feature-map' | 'build' | 'publish' | 'move-tickets' | 'confirm'

export const RELEASE_STEP_IDS: ReleaseStepId[] = [
  'preflight',
  'feature-map',
  'build',
  'publish',
  'move-tickets',
  'confirm'
]

export interface ReleaseTicket {
  id: string
  number: number
  title: string
  pullRequest?: { url: string; number: number; state: PullRequestState }
  mergeCommit?: string
  shippedVersion?: string
  ready: boolean
  reason?: string
  hasOpenQuestions: boolean
}

export interface ReleaseProblem {
  title: string
  detail?: string
  fix?: string
}

export interface ReleasePlan {
  position: ReleasePosition
  version: string
  movesTag: boolean
  tickets: ReleaseTicket[]
  releasedLaneName: string
  stepsAlreadyDone: ReleaseStepId[]
}

export interface ReleaseCheck extends ReleasePlan {
  id: string
  blockers: ReleaseProblem[]
}

export interface ReleaseStepProgress {
  id: ReleaseStepId
  state: 'todo' | 'current' | 'done' | 'failed'
  startedAt?: number
  endedAt?: number
}

export type ReleaseReached = 'nothing' | 'tagged' | 'published' | 'moved'

export interface ReleaseRun extends ReleasePlan {
  projectPath: string
  status: 'running' | 'failed' | 'released'
  steps: ReleaseStepProgress[]
  reached: ReleaseReached
  output: string[]
  failure?: ReleaseProblem
  releaseUrl?: string
}

export interface ReleaseStatus {
  available: boolean
  run: ReleaseRun | null
}

export const shippingTickets = (plan: ReleasePlan) => plan.tickets.filter((ticket) => ticket.ready)
export const stayingTickets = (plan: ReleasePlan) => plan.tickets.filter((ticket) => !ticket.ready)
export const unreleasedTickets = (plan: ReleasePlan) => shippingTickets(plan).filter((ticket) => !ticket.shippedVersion)
export const alreadyShippedTickets = (plan: ReleasePlan) => shippingTickets(plan).filter((ticket) => ticket.shippedVersion)

export const stampedVersion = (ticket: ReleaseTicket, plan: ReleasePlan) => ticket.shippedVersion ?? plan.version
export const hasMixedVersions = (plan: ReleasePlan) =>
  shippingTickets(plan).some((ticket) => stampedVersion(ticket, plan) !== plan.version)

const countOf = (count: number, noun: string) => `${count} ${noun}${count === 1 ? '' : 's'}`

export const releaseStepName = (stepId: ReleaseStepId, plan: ReleasePlan): string => {
  const names: Record<ReleaseStepId, string> = {
    preflight: 'Check the repo and credentials',
    'feature-map': 'Check the feature map',
    build: `Build and tag v${plan.version}`,
    publish: 'Publish on GitHub',
    'move-tickets': `Move tickets to ${plan.releasedLaneName}`,
    confirm: 'Confirm the result'
  }
  return names[stepId]
}

const buildStepDetail = (plan: ReleasePlan) => {
  if (plan.position === 'new-batch') return 'mise run release:minor'
  if (plan.movesTag) return 'Moves the tag to main, then builds'
  const isAlreadyBuilt = plan.stepsAlreadyDone.includes('build')
  return isAlreadyBuilt ? 'Already built and tagged. Not built again' : 'Already tagged. Builds again, not bumped again'
}

const moveStepDetail = (plan: ReleasePlan) => {
  const shipping = shippingTickets(plan)
  const ticketCount = countOf(shipping.length, 'ticket')
  const versions = new Set(shipping.map((ticket) => stampedVersion(ticket, plan)))
  if (versions.size > 1) return `${ticketCount}, each stamped with its own version`
  const [onlyVersion = plan.version] = versions
  return `${ticketCount}, stamped ${onlyVersion}`
}

export const releaseStepDetail = (stepId: ReleaseStepId, plan: ReleasePlan): string => {
  const details: Record<ReleaseStepId, string> = {
    preflight: 'Clean, current main. GitHub and Apple keys',
    'feature-map': 'Every ticket has its entry on main',
    build: buildStepDetail(plan),
    publish: 'Becomes the latest release',
    'move-tickets': moveStepDetail(plan),
    confirm: 'Version, lanes and pull requests'
  }
  return details[stepId]
}

const stepNumber = (stepId: ReleaseStepId) => RELEASE_STEP_IDS.indexOf(stepId) + 1

export const activeReleaseStep = (run: ReleaseRun): ReleaseStepId =>
  run.steps.find((step) => step.state === 'current' || step.state === 'failed')?.id ?? 'preflight'

const stepOfTotal = (run: ReleaseRun) => `${stepNumber(activeReleaseStep(run))} of ${RELEASE_STEP_IDS.length}`

export const laneReleaseLabel = (run: ReleaseRun | null): string => {
  if (run?.status === 'running') return `Releasing v${run.version} · ${stepOfTotal(run)}`
  if (run?.status === 'failed') return `✕ Release stopped · ${stepOfTotal(run)}`
  return 'Release…'
}

export const releaseProgressFraction = (run: ReleaseRun): number => {
  const doneSteps = run.steps.filter((step) => step.state === 'done').length
  const hasStartedStep = run.steps.some((step) => step.state === 'current' || step.state === 'failed')
  const startedStepCredit = hasStartedStep ? 0.5 : 0
  return (doneSteps + startedStepCredit) / RELEASE_STEP_IDS.length
}

export const releaseCheckTitle = ({ position, version }: ReleaseCheck): string => {
  if (position === 'needs-person') return `v${version} can't be resumed`
  return position === 'new-batch' ? `Release v${version}` : `Resume v${version}`
}

const openQuestionsNote = (shipping: ReleaseTicket[]) => {
  const withQuestions = shipping.filter((ticket) => ticket.hasOpenQuestions).length
  if (withQuestions === 0) return ''
  return withQuestions === 1 ? ' 1 has open questions and still ships.' : ` ${withQuestions} have open questions and still ship.`
}

const shippingCount = (check: ReleaseCheck, shipping: ReleaseTicket[]) => {
  const shipVerb = shipping.length === 1 ? 'ships' : 'ship'
  return `${shipping.length} of ${countOf(check.tickets.length, 'ticket')} ${shipVerb}.`
}

const alreadyShippedNote = (check: ReleaseCheck) => {
  if (!hasMixedVersions(check)) return ''
  const shippedCount = alreadyShippedTickets(check).length
  const shippedPart = shippedCount === 1 ? 'in an earlier version and only moves' : 'in earlier versions and only move'
  return ` ${shippedCount} already shipped ${shippedPart} to ${check.releasedLaneName}.`
}

const publishedMixedSummary = (check: ReleaseCheck, firstStepLeft: number) => {
  const shipping = shippingTickets(check)
  const unmovedVerb = shipping.length === 1 ? 'has' : 'have'
  const unmoved = `v${check.version} is published, but ${countOf(shipping.length, 'shipped ticket')} ${unmovedVerb} not moved.`
  const questions = openQuestionsNote(shipping)
  return `${unmoved} Continues at step ${firstStepLeft}.${questions} Tickets are stamped with the version they shipped in.`
}

const reachedBefore = ({ position, stepsAlreadyDone }: ReleaseCheck) => {
  if (position === 'stamp-only') return 'is published, but its tickets have not moved'
  return stepsAlreadyDone.includes('build') ? 'is built but not published' : 'is tagged but not published'
}

export const releaseCheckSummary = (check: ReleaseCheck): string => {
  if (check.position === 'needs-person') return 'Nothing was changed.'
  const isMixed = hasMixedVersions(check)
  const shipping = isMixed ? unreleasedTickets(check) : shippingTickets(check)
  const notes = `${openQuestionsNote(shipping)}${alreadyShippedNote(check)}`
  if (check.position === 'new-batch') return `${shippingCount(check, shipping)}${notes}`
  const version = `v${check.version}`
  if (check.movesTag) {
    const tagMove = `main has newer commits, so the tag moves to main and ${version} builds from there.`
    return `${version} is tagged but not fully built. ${tagMove} ${shippingCount(check, shipping)}${notes}`
  }
  const firstStepLeft = RELEASE_STEP_IDS.findIndex((stepId) => !check.stepsAlreadyDone.includes(stepId)) + 1
  if (isMixed && check.position === 'stamp-only') return publishedMixedSummary(check, firstStepLeft)
  const isOnlyMoving = isMixed && shipping.length === 0
  const batch = isOnlyMoving ? '' : ` with the ${countOf(shipping.length, 'ticket')} already in it`
  const isBuiltDraft = check.position === 'resume' && check.stepsAlreadyDone.includes('build')
  const laterMerges = isBuiltDraft ? ' Anything merged later waits for the next version.' : ''
  return `${version} ${reachedBefore(check)}. Continues at step ${firstStepLeft}${batch}.${notes}${laterMerges}`
}

export const releaseRunTitle = (run: ReleaseRun): string => {
  if (run.status === 'running') return `Releasing v${run.version}`
  if (run.status === 'released') return `v${run.version} is released`
  return `v${run.version} stopped at ${releaseStepName(activeReleaseStep(run), run)}`
}

const failedRunSummary = (run: ReleaseRun): string => {
  const unmovedNote = hasMixedVersions(run) ? 'Some tickets may not have moved.' : 'No tickets moved.'
  const summaries: Record<ReleaseReached, string> = {
    nothing: 'Nothing was built or published. No tickets moved.',
    tagged: `v${run.version} is tagged, but not published. No tickets moved.`,
    published: `v${run.version} is published. ${unmovedNote}`,
    moved: `v${run.version} is published and its tickets moved.`
  }
  return summaries[run.reached]
}

export const releaseRunSummary = (run: ReleaseRun, laneName: string): string => {
  if (run.status === 'failed') return failedRunSummary(run)
  if (run.status === 'running') {
    return `Step ${stepOfTotal(run)}. Keeps running if you close this. Quitting the app stops it.`
  }
  const moved = `${countOf(shippingTickets(run).length, 'ticket')} moved to ${run.releasedLaneName}.`
  const stayingCount = stayingTickets(run).length
  if (stayingCount === 0) return moved
  return `${moved} ${stayingCount} ${stayingCount === 1 ? 'stays' : 'stay'} in ${laneName}.`
}

export const canRunAgain = (run: ReleaseRun) => run.status === 'failed' && run.reached !== 'moved'

export const runAgainHint = (run: ReleaseRun): string => {
  if (run.reached === 'moved') return `Look at v${run.version} on GitHub to confirm it. Check again looks for the next release.`
  if (run.reached === 'nothing') return 'Run again to start from step 1.'
  return "Run again to resume from this step. The version won't be bumped twice."
}

export const formatElapsed = (milliseconds: number): string => {
  const totalSeconds = Math.max(0, Math.floor(milliseconds / 1000))
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = String(totalSeconds % 60).padStart(2, '0')
  return `${minutes}:${seconds}`
}

export const isSameRelease = (previous: ReleasePlan, next: ReleasePlan): boolean => {
  const batchOf = (plan: ReleasePlan) =>
    shippingTickets(plan)
      .map((ticket) => `${ticket.id} ${stampedVersion(ticket, plan)}`)
      .sort()
      .join()
  const isSamePlan = previous.version === next.version && previous.movesTag === next.movesTag
  return isSamePlan && batchOf(previous) === batchOf(next)
}
