import { phase999Api } from '@/services/phase999Api'
import { ipcErrorMessage } from '@/shared/ipcError'
import { findOpenInTarget } from '@/shared/openInTargets'
import type { OpenSession, OpenTab } from '@/shared/openSessions'
import {
  availableAgents,
  canEndRunProcess,
  canResume,
  findAgent,
  hasKillableAgentRun,
  LEAD_ORCHESTRATOR_RUN_KEY,
  type TabClose,
  type TabFind,
  type Ticket
} from '@/shared/projectTypes'
import {
  endHeadlessOrchestrator,
  endTicketAgentRun,
  leadLeftAfterTabClosed,
  saveRunAsKilled,
  type AgentEnd
} from '@/stores/agentRuns'
import { useMachinesStore } from '@/stores/machines'
import type { ProjectsStore } from '@/stores/projects'

export type SessionClose =
  | { closed: true; leadStillRunning?: OpenSession }
  | { closed: false; message: string; endedTabReference?: string }

const CLOSED: SessionClose = { closed: true }
const TAB_LEFT_OPEN = 'Its tab was left open. '
const TAB_MISSING = "Couldn't find that tab. It may be closed, or the agent renamed it."
const TAB_STILL_OPEN =
  'The agent has ended, but its tab is still open. Press × to close the tab, or close it by hand.'
const TAB_NEEDS_ACCESSIBILITY =
  'The agent has ended, but its tab is still open. Allow Phase999 in System Settings > Privacy & Security > Accessibility, then press × again.'
const TAB_IN_USE =
  'The agent has ended, but something else is running in its tab, so the tab was left open. Close it by hand.'
const RUN_RESTARTED =
  "This ticket's agent was started again after this window opened, so nothing was closed. Reopen this window to see it."
const NO_SESSION_ID =
  "Phase999 can't end this agent: it runs in the background without a session id. It ends by itself when its work is done."
const TAB_HAS_SPLIT_PANES =
  "This tab has split panes that Phase999 didn't open, so nothing was closed. Close it by hand."

const notClosed = (message: string): SessionClose => ({ closed: false, message })

export const runningTicketOf = (store: ProjectsStore, { owner }: OpenSession): Ticket | undefined => {
  if (owner.kind !== 'ticket') return undefined
  const ticket = store.board(owner.projectPath).tickets.find(({ id }) => id === owner.ticketId)
  return ticket?.agentRun?.status === 'running' ? ticket : undefined
}

export const closeRefusal = (store: ProjectsStore, session: OpenSession): string | undefined => {
  const { owner, tab } = session
  const run = runningTicketOf(store, session)?.agentRun
  if (owner.kind !== 'ticket' || !run) return undefined
  if (run.startedAt !== owner.runStartedAt) return RUN_RESTARTED
  return tab || canEndRunProcess(run) ? undefined : NO_SESSION_ID
}

export const canResumeOnceClosed = (store: ProjectsStore, session: OpenSession): boolean => {
  const ticket = runningTicketOf(store, session)
  if (!ticket?.agentRun) return false
  const runAgent = findAgent(availableAgents(store.state), ticket.agentRun.agentId ?? ticket.agentId)
  return canResume({ ...ticket, agentRun: { ...ticket.agentRun, status: 'interrupted' } }, runAgent)
}

const notEndedMessage = (
  end: Extract<AgentEnd, { ended: false }>,
  machineRef: string | undefined,
  leavesTabOpen: boolean
): string => {
  const tabNote = leavesTabOpen ? TAB_LEFT_OPEN : ''
  if (end.cause === 'machine-silent' && machineRef) {
    const machineLabel = useMachinesStore().labelOf(machineRef)
    return `${machineLabel} didn't answer, so the agent wasn't ended. ${tabNote}Check that machine, then press × to try again.`
  }
  const reason = end.cause === 'still-running' ? "it's still running" : end.reason.trim().replace(/\.$/, '')
  return `Couldn't end this agent: ${reason}. ${tabNote}Press × to try again.`
}

const endHeadlessSession = async (store: ProjectsStore, session: OpenSession): Promise<AgentEnd> => {
  const { owner } = session
  if (owner.kind === 'ticket') {
    const ticket = runningTicketOf(store, session)
    return ticket ? endTicketAgentRun(store, owner.projectPath, ticket) : { ended: true }
  }
  const runKey = owner.kind === 'lead' ? LEAD_ORCHESTRATOR_RUN_KEY : owner.laneId
  return endHeadlessOrchestrator(store, owner.projectPath, runKey)
}

const isTabGone = async ({ terminalId, title }: OpenTab): Promise<boolean> => {
  const [liveness] = await phase999Api.terminalTabsAlive(terminalId, [title])
  const agentCanRenameTab = terminalId === 'iterm2'
  return agentCanRenameTab ? liveness === 'gone' : liveness !== 'alive'
}

const untouchableTabMessage = (find: TabFind, tab: OpenTab): string | undefined => {
  if (find.outcome === 'split-panes') return TAB_HAS_SPLIT_PANES
  if (find.outcome !== 'ambiguous') return undefined
  const terminalLabel = findOpenInTarget(tab.terminalId)?.label ?? tab.terminalId
  return `More than one ${terminalLabel} tab has this name, so nothing was closed. Close the right one by hand.`
}

const openTabMessage = (close: TabClose): string => {
  if (close.outcome === 'in-use') return TAB_IN_USE
  return close.outcome === 'needs-accessibility' ? TAB_NEEDS_ACCESSIBILITY : TAB_STILL_OPEN
}

const closeTabSession = async (
  store: ProjectsStore,
  session: OpenSession,
  tab: OpenTab,
  endedTabReference: string | undefined
): Promise<SessionClose> => {
  const { projectPath } = session.owner
  const find: TabFind = endedTabReference
    ? { outcome: 'found', reference: endedTabReference }
    : await phase999Api.findTerminalTab(tab.terminalId, tab.title)
  const untouchableMessage = untouchableTabMessage(find, tab)
  if (untouchableMessage) return notClosed(untouchableMessage)

  const isTabFound = find.outcome === 'found'
  const runningTicket = runningTicketOf(store, session)
  const endsBySession = runningTicket !== undefined && hasKillableAgentRun(runningTicket)
  if (!isTabFound && !endsBySession && !(await isTabGone(tab))) return notClosed(TAB_MISSING)

  if (runningTicket && endsBySession) {
    const end = await endTicketAgentRun(store, projectPath, runningTicket)
    if (!end.ended) return notClosed(notEndedMessage(end, session.machineRef, isTabFound))
  }
  const close: TabClose = isTabFound
    ? await phase999Api.closeTerminalTab(tab.terminalId, tab.title, find.reference, endedTabReference !== undefined)
    : { outcome: 'closed' }
  if (close.outcome === 'not-ended') {
    const cause = close.isStillRunning ? 'still-running' : 'other'
    return notClosed(notEndedMessage({ ended: false, cause, reason: close.error ?? 'unknown error' }, undefined, true))
  }
  if (runningTicket && !endsBySession) await saveRunAsKilled(store, projectPath, runningTicket)
  if (close.outcome === 'closed' || !isTabFound) return CLOSED
  return { closed: false, message: openTabMessage(close), endedTabReference: find.reference }
}

export const closeSession = async (
  store: ProjectsStore,
  session: OpenSession,
  endedTabReference?: string
): Promise<SessionClose> => {
  try {
    const refusal = closeRefusal(store, session)
    if (refusal) return notClosed(refusal)
    if (session.tab) {
      const close = await closeTabSession(store, session, session.tab, endedTabReference)
      if (!close.closed || session.owner.kind !== 'lead') return close
      return { closed: true, leadStillRunning: await leadLeftAfterTabClosed(store, session.owner.projectPath) }
    }
    const end = await endHeadlessSession(store, session)
    return end.ended ? CLOSED : notClosed(notEndedMessage(end, session.machineRef, false))
  } catch (error) {
    return notClosed(`Couldn't close this agent: ${ipcErrorMessage(error)}`)
  }
}
