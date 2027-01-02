import type { StartRequest, SwimLane, Ticket } from './tickets.js'
import type { LaneMarkdownKind } from './agents.js'
import { laneRunner } from './laneRunner.js'
import { type ProjectBoard, boardLaneById, effectiveNextLaneId, isInNoWorkflow, unconditionalNextLaneId, UNASSIGNED_LANE_ID } from './board.js'

type FullAutoSetting = Pick<SwimLane, 'fullAuto'>

export const isFullAuto = (ticket: Ticket, lane: FullAutoSetting): boolean => Boolean(ticket.fullAuto && lane.fullAuto)

const startedAfter = (at: string | undefined, earlier: string): boolean =>
  at !== undefined && Date.parse(at) > Date.parse(earlier)

export const isParkedAfterRestore = ({ restoredAt, laneId, laneVisits, agentRun }: Ticket): boolean => {
  if (!restoredAt) return false
  const openVisit = laneVisits?.find((visit) => visit.leftAt === undefined)
  const hasMovedSince = openVisit !== undefined && (openVisit.laneId !== laneId || startedAfter(openVisit.enteredAt, restoredAt))
  const hasRunSince = startedAfter(agentRun?.startedAt, restoredAt)
  return !hasMovedSince && !hasRunSince
}

export const fullAutoMayStart = (ticket: Ticket, lane: FullAutoSetting): boolean =>
  isFullAuto(ticket, lane) && !isParkedAfterRestore(ticket)

export const laneOverridesFullAuto = (ticket: Ticket, lane: FullAutoSetting): boolean =>
  Boolean(ticket.fullAuto) && !lane.fullAuto

// Only unindented markers start a rule: indented sub-bullets and sub-steps stay
// inside their parent rule, indentation intact.
const BULLET_RULE = /^[-*]\s+(.*)$/

// Numbered rules keep their number in the text: prompts refer back to "steps 1-5".
const NUMBERED_RULE = /^\d+[.)]\s/

// A lane prompt read as a list of rules: a bullet or numbered line starts a rule,
// other lines continue the one before. Text above the first bullet is a rule too.
export const promptRules = (prompt: string): string[] => {
  const rules: string[] = []
  for (const rawLine of prompt.split('\n')) {
    const line = rawLine.trimEnd()
    if (!line.trim()) continue
    const bulletText = BULLET_RULE.exec(line)?.[1]
    const startsRule = bulletText !== undefined || NUMBERED_RULE.test(line) || rules.length === 0
    if (startsRule) rules.push(bulletText ?? line.trim())
    else rules[rules.length - 1] += `\n${line}`
  }
  return rules
}

export const rulesToPrompt = (rules: string[]): string =>
  rules.map((rule) => (NUMBERED_RULE.test(rule) ? rule : `- ${rule}`)).join('\n')

export const withGlobalRules = (globalRules: string[] | undefined, prompt: string): string => {
  const globalPrompt = rulesToPrompt(globalRules ?? [])
  return [globalPrompt, prompt.trim()].filter(Boolean).join('\n')
}

const LINE_BREAKS = /\s*[\r\n\u2028\u2029]+\s*/g

export const onOneLine = (text: string): string => text.trim().replace(LINE_BREAKS, ' ')

export const keptStandingAnswers = (answers: string[]): string[] => answers.map(onOneLine).filter(Boolean)

export const standingAnswersSection = (answers: string[] = []): string => {
  if (answers.length === 0) return ''
  const answerLines = answers.map((answer) => `- ${answer}`)
  return [
    'Standing answers (the user already decided these for this board):',
    ...answerLines,
    "Act on them without asking again, and don't list them as open questions. Each one covers only what it says: anything beyond it is still a question for the user. Other rules from the app, and newer instructions from the user, win over a standing answer."
  ].join('\n')
}

export const GLOBAL_RULES_FIELD = { agent: 'globalAgentRules', orchestrator: 'globalOrchestratorRules' } as const

const NO_GLOBAL_RULES: string[] = []
export const boardGlobalRules = (board: ProjectBoard, kind: LaneMarkdownKind): string[] => board[GLOBAL_RULES_FIELD[kind]] ?? NO_GLOBAL_RULES

export interface ScopedRules {
  globalRules: string[]
  laneRules: string[]
}

const withoutIndex = (rules: string[], index: number) => rules.filter((_, ruleIndex) => ruleIndex !== index)

export const makeRuleGlobal = ({ globalRules, laneRules }: ScopedRules, laneIndex: number): ScopedRules => ({
  globalRules: [...globalRules, laneRules[laneIndex]],
  laneRules: withoutIndex(laneRules, laneIndex)
})

export const makeRuleLaneOnly = ({ globalRules, laneRules }: ScopedRules, globalIndex: number): ScopedRules => ({
  globalRules: withoutIndex(globalRules, globalIndex),
  laneRules: [globalRules[globalIndex], ...laneRules]
})

export const rulesEditRewritesPrompt = (prompt: string): boolean => {
  const rewrittenPrompt = rulesToPrompt(promptRules(prompt))
  const lines = prompt.split(/\r?\n/)
  const normalizedPrompt = lines.map((line) => line.trimEnd()).join('\n').trim()
  return rewrittenPrompt !== normalizedPrompt
}

export const moveRule = (rules: string[], fromIndex: number, toIndex: number): string[] => {
  const movedRules = [...rules]
  const isInRange = (index: number) => index >= 0 && index < rules.length
  if (!isInRange(fromIndex) || !isInRange(toIndex)) return movedRules
  const [rule] = movedRules.splice(fromIndex, 1)
  movedRules.splice(toIndex, 0, rule)
  return movedRules
}

const runsAgentWork = (lane: SwimLane, hasAgentInstructions: boolean): boolean => {
  const runner = laneRunner(lane, 'agent')
  return runner === 'script' || (runner === 'agent' && hasAgentInstructions)
}

export const laneHasAgentWork = (lane: SwimLane, agentFileHasText = false): boolean =>
  runsAgentWork(lane, Boolean(lane.agentPrompt.trim()) || agentFileHasText)

export const laneMayHaveAgentWork = (lane: SwimLane): boolean =>
  runsAgentWork(lane, Boolean(lane.agentPrompt.trim() || lane.agentFilePath.trim()))

export interface LaneHandoff {
  ticket: Ticket
  toLane: SwimLane
  fromLane?: SwimLane
  retriesUsed?: number
  startRequest?: StartRequest
}

export interface FullAutoHandoff extends LaneHandoff {
  fromLane: SwimLane
}

// Tickets new in nextBoard have no previous lane, so they never hand off.
export const fullAutoHandoffs = (previousBoard: ProjectBoard, nextBoard: ProjectBoard): FullAutoHandoff[] => {
  const previousLaneIdByTicketId = new Map(previousBoard.tickets.map((ticket) => [ticket.id, ticket.laneId]))
  const handoffs: FullAutoHandoff[] = []
  for (const ticket of nextBoard.tickets) {
    const previousLaneId = previousLaneIdByTicketId.get(ticket.id)
    if (previousLaneId === undefined || previousLaneId === ticket.laneId) continue
    if (ticket.laneId === UNASSIGNED_LANE_ID) continue
    const fromLane = boardLaneById(previousBoard, previousLaneId)
    const toLane = boardLaneById(nextBoard, ticket.laneId)
    if (!fromLane || !toLane) continue
    if (!fullAutoMayStart(ticket, toLane) || !laneMayHaveAgentWork(toLane)) continue
    handoffs.push({ ticket, fromLane, toLane })
  }
  return handoffs
}

export interface OffViewMove {
  ticketId: string
  fromLaneId: string
  toLaneId: string
}

const isLaneLive = (board: ProjectBoard, laneId: string) => boardLaneById(board, laneId) !== undefined

export const offViewMoves = (previousBoard: ProjectBoard, nextBoard: ProjectBoard): OffViewMove[] => {
  const previousLaneIdByTicketId = new Map(previousBoard.tickets.map((ticket) => [ticket.id, ticket.laneId]))
  return nextBoard.tickets.flatMap((ticket) => {
    const fromLaneId = previousLaneIdByTicketId.get(ticket.id)
    if (fromLaneId === undefined || fromLaneId === ticket.laneId) return []
    if (ticket.laneId === UNASSIGNED_LANE_ID) return []
    const bothLanesLive = isLaneLive(previousBoard, fromLaneId) && isLaneLive(nextBoard, ticket.laneId)
    return bothLanesLive ? [] : [{ ticketId: ticket.id, fromLaneId, toLaneId: ticket.laneId }]
  })
}

export const resumeOffViewMoves = (
  board: ProjectBoard,
  parkedMoves: OffViewMove[]
): { handoffs: FullAutoHandoff[]; stillParked: OffViewMove[] } => {
  const handoffs: FullAutoHandoff[] = []
  const stillParked: OffViewMove[] = []
  for (const move of parkedMoves) {
    const ticket = board.tickets.find((candidate) => candidate.id === move.ticketId)
    if (ticket?.laneId !== move.toLaneId) continue
    const fromLane = boardLaneById(board, move.fromLaneId)
    const toLane = boardLaneById(board, move.toLaneId)
    if (!fromLane || !toLane) stillParked.push(move)
    else if (fullAutoMayStart(ticket, toLane) && laneMayHaveAgentWork(toLane)) handoffs.push({ ticket, fromLane, toLane })
  }
  return { handoffs, stillParked }
}

export const moveGatePasses = (ticket: Ticket | undefined): boolean => {
  const checklist = ticket?.checklist ?? []
  return checklist.length > 0 && checklist.every((item) => item.done)
}

const reachableNextLane = (ticket: Ticket, board: ProjectBoard): SwimLane | undefined => {
  const currentLane = boardLaneById(board, ticket.laneId)
  const nextLaneId = effectiveNextLaneId(ticket, currentLane)
  if (!nextLaneId || nextLaneId === ticket.laneId) return undefined
  return boardLaneById(board, nextLaneId)
}

export const isReadyToMove = (ticket: Ticket, board: ProjectBoard): string | undefined => {
  const nextLane = reachableNextLane(ticket, board)
  return ticket.readyLaneId === ticket.laneId ? nextLane?.id : undefined
}

const currentLaneEnteredAt = (ticket: Ticket): string | undefined => {
  const currentVisit = ticket.laneVisits?.find((visit) => visit.laneId === ticket.laneId && visit.leftAt === undefined)
  return currentVisit?.enteredAt
}

const mergedInCurrentLane = (ticket: Ticket): boolean => {
  const mergedAt = ticket.pullRequestMergedAt
  const enteredAt = currentLaneEnteredAt(ticket)
  if (ticket.pullRequestState !== 'merged' || !mergedAt || !enteredAt) return false
  return Date.parse(mergedAt) > Date.parse(enteredAt)
}

const isFinishedByMerge = (ticket: Ticket, board: ProjectBoard): boolean => {
  const currentLane = boardLaneById(board, ticket.laneId)
  const isInOpenLane = currentLane !== undefined && !currentLane.closesTicket
  const agentIsRunning = ticket.agentRun?.status === 'running'
  const hasNextLane = reachableNextLane(ticket, board) !== undefined
  return isInOpenLane && !agentIsRunning && hasNextLane && mergedInCurrentLane(ticket)
}

const withoutStaleConfirmations = (ticket: Ticket, previousTicket: Ticket | undefined): Ticket => {
  const laneChanged = previousTicket !== undefined && previousTicket.laneId !== ticket.laneId
  if (!laneChanged || ticket.readyLaneId === undefined) return ticket
  return { ...ticket, readyLaneId: undefined }
}

export const conditionalNextLaneRules = (ticket: Ticket) =>
  unconditionalNextLaneId(ticket.nextLaneRules) ? undefined : ticket.nextLaneRules

export const ticketLandedInLane = (ticket: Ticket, laneId: string, at: string): Ticket => ({
  ...ticket,
  updatedAt: at,
  laneId,
  moveToLaneId: undefined,
  nextLaneRules: conditionalNextLaneRules(ticket),
  readyLaneId: undefined
})

export interface CompletionMove {
  ticket: Ticket
  toLane: SwimLane
}

export const completionMoves = (
  previousBoard: ProjectBoard,
  nextBoard: ProjectBoard,
  alsoCompletedIds: string[] = [],
  at = new Date().toISOString()
): { board: ProjectBoard; moves: CompletionMove[] } => {
  const previousTicketById = new Map(previousBoard.tickets.map((ticket) => [ticket.id, ticket]))
  const isJustCompleted = (ticket: Ticket) => {
    const previousTicket = previousTicketById.get(ticket.id)
    const gatePassesNow = moveGatePasses(ticket)
    const stayedInLane = previousTicket === undefined || previousTicket.laneId === ticket.laneId
    const isBackFromTrash = previousTicket === undefined && ticket.restoredAt !== undefined
    const gateJustPassed = stayedInLane && !isBackFromTrash && gatePassesNow && !moveGatePasses(previousTicket)
    const runLaneId = ticket.agentRun?.laneId ?? ticket.laneId
    const runCompleted = alsoCompletedIds.includes(ticket.id) && runLaneId === ticket.laneId
    const alreadyReady = ticket.readyLaneId === ticket.laneId
    const newlyFinishedByMerge = !alreadyReady && isFinishedByMerge(ticket, nextBoard)
    return gateJustPassed || runCompleted || newlyFinishedByMerge
  }
  const gateJustFailed = (ticket: Ticket) =>
    !moveGatePasses(ticket) && moveGatePasses(previousTicketById.get(ticket.id))
  const isNoLongerReady = (ticket: Ticket) => gateJustFailed(ticket) && !isFinishedByMerge(ticket, nextBoard)

  const moves: CompletionMove[] = []
  const tickets = nextBoard.tickets.map((incomingTicket) => {
    const previousTicket = previousTicketById.get(incomingTicket.id)
    let ticket = withoutStaleConfirmations(incomingTicket, previousTicket)
    if (ticket.readyLaneId && isNoLongerReady(ticket)) ticket = { ...ticket, readyLaneId: undefined }
    if (ticket !== incomingTicket) ticket = { ...ticket, updatedAt: at }
    const currentLane = boardLaneById(nextBoard, ticket.laneId)
    const hiddenByWorkflow = currentLane === undefined
    if (hiddenByWorkflow || isInNoWorkflow(ticket) || !isJustCompleted(ticket)) return ticket
    if (!fullAutoMayStart(ticket, currentLane)) {
      if (ticket.readyLaneId === ticket.laneId) return ticket
      return { ...ticket, readyLaneId: ticket.laneId, updatedAt: at }
    }
    const toLane = reachableNextLane(ticket, nextBoard)
    if (!toLane) return ticket
    const moved = ticketLandedInLane(ticket, toLane.id, at)
    moves.push({ ticket: moved, toLane })
    return moved
  })
  const anyChanged = tickets.some((ticket, index) => ticket !== nextBoard.tickets[index])
  return { board: anyChanged ? { ...nextBoard, tickets } : nextBoard, moves }
}
