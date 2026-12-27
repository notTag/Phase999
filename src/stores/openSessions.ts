import { laneSessions, sessionTabTitles, ticketSessions, type OpenSession } from '@/shared/openSessions'
import { LEAD_ORCHESTRATOR_RUN_KEY, leadOrchestratorTabTitle, type HeadlessOrchestratorRun } from '@/shared/projectTypes'
import { checkTabsAmong, isOrchestratorAlive, runningLeadSession } from '@/stores/agentRuns'
import { useMachinesStore } from '@/stores/machines'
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
  const laneRuns = Object.entries(runsByLaneId).filter(([laneId]) => laneId !== LEAD_ORCHESTRATOR_RUN_KEY)
  const checks = laneRuns.map(async ([laneId, run]) => {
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

const defaultOrchestratorMachine = (store: ProjectsStore, path: string): string | undefined => {
  const machineRef = store.boardPreferences(path).autoRunDefaults?.orchestratorMachine
  return machineRef && useMachinesStore().isKnown(machineRef) ? machineRef : undefined
}

export const checkOpenSessions = (store: ProjectsStore, path: string): OpenSessionsCheck => {
  const board = store.board(path)
  const titles = [leadOrchestratorTabTitle(path), ...sessionTabTitles(board, path)]
  const tabCheck = checkTabsAmong(titles)
  const lanes = async (): Promise<SessionList> => {
    const [tabs, headless] = await Promise.all([tabCheck, aliveHeadlessLaneRuns(store, path)])
    const defaultMachineRef = defaultOrchestratorMachine(store, path)
    return {
      sessions: laneSessions(board, path, tabs.openTabs, headless.aliveRunByLaneId, defaultMachineRef),
      isIncomplete: tabs.hasFailedCheck || headless.hasFailedCheck
    }
  }
  const tickets = async (): Promise<SessionList> => {
    const { openTabs, hasFailedCheck } = await tabCheck
    return { sessions: ticketSessions(board, openTabs), isIncomplete: hasFailedCheck }
  }
  return { lead: runningLeadSession(store, path, tabCheck), lanes: lanes(), tickets: tickets() }
}
