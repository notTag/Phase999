import { computed } from 'vue'
import { HEADLESS_AUTO_RUN_ID, autoRunStartPicks } from '@/shared/autoRun'
import { TERMINAL_TARGETS } from '@/shared/openInTargets'
import {
  buildHeadlessLeadOrchestratorLaunch,
  buildLeadOrchestratorLaunch,
  canRunInBackground,
  findAgent,
  isRemoteMachine,
  knownLeadOrchestratorSettings,
  orchestratorAgentChoice,
  type AgentChoice,
  type OrchestratorPromptContext
} from '@/shared/projectTypes'
import { useMachinesStore } from '@/stores/machines'
import { useBoardContext } from './boardContext'

const NO_LANE_OVERRIDES = {}

export class TicketTrackerError extends Error {}

export const useLeadLaunch = () => {
  const { store, projectPath, agents, autoRunDefaults, openInStore, orchestratorContextFor } = useBoardContext()
  const machines = useMachinesStore()

  const leadChoiceOver = (boardPath: string, orchestratorChoice: AgentChoice): AgentChoice => {
    const savedSettings = store.board(boardPath).leadOrchestratorSettings
    const leadSettings = knownLeadOrchestratorSettings(savedSettings, agents.value)
    return orchestratorAgentChoice(leadSettings, orchestratorChoice, agents.value)
  }

  const leadLaunchInputs = async (
    boardPath: string,
    orchestratorChoice: AgentChoice,
    laneContext: OrchestratorPromptContext
  ) => {
    const additionalContext = await store.readLeadMarkdownContext(boardPath)
    const choice = leadChoiceOver(boardPath, orchestratorChoice)
    return { choice, context: { ...laneContext, additionalContext }, board: store.board(boardPath) }
  }

  const boardPicks = computed(() =>
    autoRunStartPicks(NO_LANE_OVERRIDES, autoRunDefaults.value, agents.value, openInStore.selectedId)
  )

  const boardOrchestratorChoice = computed(() => {
    const { agentId, model, orchestratorAgentId, orchestratorModel } = boardPicks.value
    const ticketChoice = { agent: findAgent(agents.value, agentId), model }
    const orchestratorSettings = { orchestratorAgentId: orchestratorAgentId || undefined, orchestratorModel }
    return orchestratorAgentChoice(orchestratorSettings, ticketChoice, agents.value)
  })

  const leadRunBlocker = computed(() => {
    const { agent } = leadChoiceOver(projectPath.value, boardOrchestratorChoice.value)
    const startsHeadless = boardPicks.value.terminalId === HEADLESS_AUTO_RUN_ID
    if (!startsHeadless || canRunInBackground(agent)) return null
    return `Auto-Run is set to Headless, and ${agent.name} can't be messaged there. Change the agent in Settings → Lead Orchestrator, or the terminal in Settings → Auto-Run.`
  })

  const startLead = async () => {
    const boardPath = projectPath.value
    const { terminalId, orchestratorMachine: machine } = boardPicks.value
    const machineBlocker = machines.launchBlocker(boardPath, machine)
    if (machineBlocker) throw new Error(machineBlocker)
    const trackerProblem = await store.ticketTrackerProblem('Lead orchestrator')
    if (trackerProblem) throw new TicketTrackerError(trackerProblem)
    const terminal = TERMINAL_TARGETS.find((target) => target.id === terminalId)
    const generatedContext = orchestratorContextFor(terminal ?? { id: HEADLESS_AUTO_RUN_ID, label: 'Headless' })
    const lanesWithAgentFileText = await store.lanesWithAgentFileText(boardPath, generatedContext.lanes)
    const placement = { orchestratorHost: isRemoteMachine(machine) ? machines.labelOf(machine) : undefined }
    const laneContext = { ...generatedContext, placement, lanesWithAgentFileText }
    const lead = await leadLaunchInputs(boardPath, boardOrchestratorChoice.value, laneContext)
    if (!terminal) {
      const headless = buildHeadlessLeadOrchestratorLaunch(lead.choice, lead.context, lead.board, machine)
      return store.startLeadOrchestrator(boardPath, { headless })
    }
    const tab = buildLeadOrchestratorLaunch(lead.choice, lead.context, lead.board)
    const remotePaths = machines.remotePathsFor(boardPath, [machine])
    return store.startLeadOrchestrator(boardPath, { tab, terminalId: terminal.id, machine, remotePaths })
  }

  return { leadLaunchInputs, leadRunBlocker, startLead }
}
