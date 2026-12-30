import type { LaneMarkdownKind } from './agents.js'
import { isRemoteMachine } from './machines.js'
import type { LaneRunner, SwimLane, Ticket } from './tickets.js'

export type LaneSection = LaneMarkdownKind

type LaneRunnerSettings = Pick<SwimLane, 'agentRunner' | 'orchestratorRunner'>
type LaneScriptSettings = Pick<SwimLane, 'agentScriptPath' | 'orchestratorScriptPath'>

export const LANE_RUNNER_FIELDS = { agent: 'agentRunner', orchestrator: 'orchestratorRunner' } as const
export const LANE_SCRIPT_PATH_FIELDS = { agent: 'agentScriptPath', orchestrator: 'orchestratorScriptPath' } as const

const SCRIPT_LABELS: Record<LaneSection, string> = { agent: 'ticket script', orchestrator: 'orchestrator script' }

export const laneRunner = (lane: LaneRunnerSettings, section: LaneSection): LaneRunner =>
  lane[LANE_RUNNER_FIELDS[section]] ?? 'agent'

export const laneScriptPath = (lane: LaneScriptSettings, section: LaneSection): string =>
  lane[LANE_SCRIPT_PATH_FIELDS[section]]?.trim() ?? ''

export const scriptFileName = (scriptPath: string): string => scriptPath.split('/').pop() || scriptPath

export const isScriptPathRooted = (scriptPath: string): boolean => /^(\/|~\/)/.test(scriptPath.trim())

export const NOTHING_RUNS_REASON = 'Nothing runs in this lane. Change it in lane settings.'
export const NO_TICKETS_REASON = 'No tickets to run.'
export const NOTHING_RUNS_FOR_TICKETS_REASON = 'No agent or script runs for tickets in this lane. Change it in lane settings.'

export interface LaneLaunchPlan {
  tickets: LaneRunner
  orchestrator: LaneRunner
  blockedReason?: string
}

export const laneLaunchPlan = (lane: LaneRunnerSettings, ticketCount: number): LaneLaunchPlan => {
  const ticketRunner = laneRunner(lane, 'agent')
  const orchestrator = laneRunner(lane, 'orchestrator')
  const tickets = ticketCount > 0 ? ticketRunner : 'none'
  if (tickets !== 'none' || orchestrator !== 'none') return { tickets, orchestrator }
  const blockedReason = ticketRunner === 'none' ? NOTHING_RUNS_REASON : NO_TICKETS_REASON
  return { tickets, orchestrator, blockedReason }
}

export const scriptSectionsOf = (plan: LaneLaunchPlan): LaneSection[] => [
  ...(plan.tickets === 'script' ? (['agent'] as const) : []),
  ...(plan.orchestrator === 'script' ? (['orchestrator'] as const) : [])
]

export const scriptPathRefusal = (
  lane: LaneScriptSettings & Pick<SwimLane, 'name'>,
  section: LaneSection
): string | undefined => {
  const scriptPath = laneScriptPath(lane, section)
  if (!scriptPath) return `${lane.name}: no script path set for the ${SCRIPT_LABELS[section]}.`
  return isScriptPathRooted(scriptPath) ? undefined : `${lane.name}: script path must start with / or ~: ${scriptPath}`
}

export interface ScriptMachines {
  machineOfTicket: (ticket: Ticket) => string
  orchestratorMachine: string
  labelOf: (machineRef: string) => string
}

const machineSettingPlace = (lane: Pick<SwimLane, 'autoRunHost'>, ticket: Ticket): string => {
  if (ticket.machine) return 'on the ticket'
  return lane.autoRunHost ? 'in lane settings' : 'in Settings → Auto Run'
}

export const scriptMachineRefusal = (
  lane: Pick<SwimLane, 'name' | 'autoRunHost'>,
  plan: LaneLaunchPlan,
  tickets: Ticket[],
  { machineOfTicket, orchestratorMachine, labelOf }: ScriptMachines
): string | undefined => {
  const localOnly = `${lane.name}: scripts run only on this Mac, and`
  const remoteTicket = plan.tickets === 'script' ? tickets.find((ticket) => isRemoteMachine(machineOfTicket(ticket))) : undefined
  if (remoteTicket) {
    const machineLabel = labelOf(machineOfTicket(remoteTicket))
    return `${localOnly} #${remoteTicket.number} is set to run on ${machineLabel}. Change its machine ${machineSettingPlace(lane, remoteTicket)}.`
  }
  const isOrchestratorRemote = plan.orchestrator === 'script' && isRemoteMachine(orchestratorMachine)
  if (!isOrchestratorRemote) return undefined
  return `${localOnly} the orchestrator is set to run on ${labelOf(orchestratorMachine)}. Choose Local as its machine in the Auto Run dialog.`
}

export type ScriptOutcome = 'running' | 'gone' | ScriptFinish

export interface ScriptFinish {
  exitCode: number
  output: string
  stopped: boolean
}

export interface ScriptRunRef {
  runId?: string
  tabTitle?: string
}

export interface LaneScriptLaunch {
  laneId: string
  runsTickets: boolean
  runsOrchestrator: boolean
  ticketIds: string[]
}

export interface HeadlessScriptRequest {
  laneId: string
  section: LaneSection
  runId: string
  ticketIds: string[]
  cwd?: string
}
