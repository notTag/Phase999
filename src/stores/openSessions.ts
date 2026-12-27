import { laneSessions, sessionTabTitles, ticketSessions, type OpenSession } from '@/shared/openSessions'
import { leadOrchestratorTabTitle, type HeadlessOrchestratorRun } from '@/shared/projectTypes'
import { isOrchestratorAlive, openTabsAmong, runningLeadSession } from '@/stores/agentRuns'
import type { ProjectsStore } from '@/stores/projects'

export interface SessionList {
  sessions: OpenSession[]
  isIncomplete: boolean
}

export interface OpenSessionsCheck {
  lead: Promise<OpenSession | undefined>
  lanes: Promise<SessionList>
  tickets: Promise<SessionList>
}

const aliveHeadlessLaneRuns = async (store: ProjectsStore, path: string) => {
  const runsByLaneId = store.boardPreferences(path).headlessOrchestrators ?? {}
  const aliveRunByLaneId = new Map<string, HeadlessOrchestratorRun>()
  let hasFailedCheck = false
  const checks = Object.entries(runsByLaneId).map(async ([laneId, run]) => {
    try {
      const isAlive = await isOrchestratorAlive(path, run)
      if (isAlive) aliveRunByLaneId.set(laneId, run)
    } catch {
      hasFailedCheck = true
    }
  })
  await Promise.all(checks)
  return { aliveRunByLaneId, hasFailedCheck }
}

export const checkOpenSessions = (store: ProjectsStore, path: string): OpenSessionsCheck => {
  const board = store.board(path)
  const titles = [leadOrchestratorTabTitle(path), ...sessionTabTitles(board, path)]
  const openTabs = openTabsAmong(titles)
  const lanes = async (): Promise<SessionList> => {
    const [tabs, { aliveRunByLaneId, hasFailedCheck }] = await Promise.all([openTabs, aliveHeadlessLaneRuns(store, path)])
    return { sessions: laneSessions(board, path, tabs, aliveRunByLaneId), isIncomplete: hasFailedCheck }
  }
  const tickets = async (): Promise<SessionList> => {
    const tabs = await openTabs
    return { sessions: ticketSessions(board, tabs), isIncomplete: false }
  }
  return { lead: runningLeadSession(store, path, openTabs), lanes: lanes(), tickets: tickets() }
}
