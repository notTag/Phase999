import { phase999Api } from '@/services/phase999Api'
import { ipcErrorMessage } from '@/shared/ipcError'
import {
  isScriptRun,
  LOCAL_MACHINE,
  orchestratorTabTitle,
  scriptMachineRefusal,
  scriptSectionsOf,
  STALE_RUN_MS,
  type HeadlessOrchestratorRun,
  type LaneLaunchPlan,
  type ScriptFinish,
  type ScriptOutcome,
  type SwimLane,
  type Ticket,
  type TicketAgentRun
} from '@/shared/projectTypes'
import { useMachinesStore } from '@/stores/machines'
import type { ProjectsStore } from '@/stores/projects'
import { hasLostConnection, killSettled, type HeadlessTurn } from '@/stores/startQueue'

export const SCRIPT_INTERRUPTED_OUTPUT = 'The script ended before it finished. Run starts it again.'

export interface LaneScriptCheck {
  projectPath: string
  lane: SwimLane
  plan: LaneLaunchPlan
  tickets: Ticket[]
  machineOfTicket: (ticket: Ticket) => string
  orchestratorMachine?: string
}

export const laneScriptRefusal = async ({
  projectPath,
  lane,
  plan,
  tickets,
  machineOfTicket,
  orchestratorMachine = LOCAL_MACHINE
}: LaneScriptCheck): Promise<string | undefined> => {
  const sections = scriptSectionsOf(plan)
  if (sections.length === 0) return undefined
  const { labelOf } = useMachinesStore()
  const machineRefusal = scriptMachineRefusal(lane, plan, tickets, { machineOfTicket, orchestratorMachine, labelOf })
  if (machineRefusal) return machineRefusal
  try {
    return (await phase999Api.laneScriptRefusal(projectPath, lane.id, sections)) ?? undefined
  } catch (error) {
    return ipcErrorMessage(error)
  }
}

export const isHeadlessScriptRunning = async (run: Pick<HeadlessOrchestratorRun, 'runId'>): Promise<boolean> => {
  const [outcome] = await phase999Api.scriptOutcomes([{ runId: run.runId }])
  return outcome === 'running'
}

export const isOrchestratorScriptRunning = async (
  lane: SwimLane,
  projectPath: string,
  headlessRun: HeadlessOrchestratorRun | undefined
): Promise<boolean> => {
  const tabRef = { tabTitle: orchestratorTabTitle(lane, projectPath) }
  const isHeadlessScript = isScriptRun(headlessRun) && headlessRun?.status === 'running'
  const runRefs = isHeadlessScript ? [tabRef, { runId: headlessRun.runId }] : [tabRef]
  const outcomes = await phase999Api.scriptOutcomes(runRefs)
  return outcomes.includes('running')
}

export const finishedScriptRun = (run: TicketAgentRun, finish: ScriptFinish, at: string): TicketAgentRun => {
  const succeeded = finish.exitCode === 0 && !finish.stopped
  const finishedStatus = succeeded ? 'succeeded' : 'failed'
  return {
    ...run,
    at,
    output: finish.output,
    exitCode: finish.exitCode,
    succeeded,
    status: finish.stopped ? 'interrupted' : finishedStatus,
    seenAt: undefined
  }
}

const currentRunOf = (store: ProjectsStore, projectPath: string, ticketId: string) =>
  store.board(projectPath).tickets.find((ticket) => ticket.id === ticketId)?.agentRun

const scriptEndNotice = ({ number }: Ticket, { exitCode, stopped }: ScriptFinish) => {
  if (stopped) return `Script on #${number} stopped.`
  return `Script finished #${number} with exit code ${exitCode}.`
}

export interface TicketScriptRunOptions {
  cwd?: string
  spaceId?: number
  runId?: string
  turn?: HeadlessTurn
}

export async function runTicketScript(
  store: ProjectsStore,
  projectPath: string,
  ticket: Ticket,
  laneId: string,
  { cwd, spaceId, runId = crypto.randomUUID(), turn }: TicketScriptRunOptions = {}
): Promise<void> {
  if (store.agentRunning[ticket.id]) return
  store.agentRunning[ticket.id] = true
  const startedAt = new Date().toISOString()
  const saveRun = (agentRun: TicketAgentRun) => store.updateTicket(projectPath, ticket.id, { agentRun })
  const saveRunKeepingError = (agentRun: TicketAgentRun) => store.saveAgentRunKeepingError(projectPath, ticket.id, agentRun)
  const saveStart = turn ? saveRunKeepingError : saveRun
  let runningRecord: TicketAgentRun = {
    at: startedAt,
    startedAt,
    laneId,
    output: '',
    status: 'running',
    mode: 'headless',
    runner: 'script',
    runId,
    cwd: cwd ?? projectPath,
    spaceId
  }
  try {
    await saveStart(runningRecord)
    const directory = turn?.prepareDirectory ? await turn.prepareDirectory(runningRecord) : cwd
    runningRecord = { ...runningRecord, cwd: directory ?? projectPath }
    if (turn) await killSettled(store, ticket.id)
    const hasBeenStopped = currentRunOf(store, projectPath, ticket.id)?.status !== 'running'
    if (turn && hasBeenStopped) return
    const sentRun = phase999Api.runLaneScript(projectPath, { laneId, section: 'agent', runId, ticketIds: [ticket.id], cwd: directory })
    turn?.onSent()
    const finish = await sentRun
    if (currentRunOf(store, projectPath, ticket.id)?.runId !== runId) return
    const agentRun = finishedScriptRun(runningRecord, finish, new Date().toISOString())
    await saveRun(agentRun)
    if (agentRun.status === 'failed') store.error = `Script on #${ticket.number} failed with exit code ${finish.exitCode}. See the ticket's last run.`
    else store.notice = scriptEndNotice(ticket, finish)
  } catch (error) {
    const output = ipcErrorMessage(error)
    const failedRun: TicketAgentRun = { ...runningRecord, at: new Date().toISOString(), status: 'failed', succeeded: false, output }
    await saveStart(failedRun)
    if (turn && !hasLostConnection(error)) turn.onNeverStarted({ reason: output, canPass: false })
    else store.error = output
  } finally {
    store.agentRunning[ticket.id] = false
  }
}

const finishedOrchestratorStatus = ({ exitCode, stopped }: ScriptFinish): HeadlessOrchestratorRun['status'] => {
  if (stopped) return 'stopped'
  return exitCode === 0 ? 'ended' : 'failed'
}

const finishedOrchestratorScriptRun = (run: HeadlessOrchestratorRun, finish: ScriptFinish): HeadlessOrchestratorRun => ({
  ...run,
  at: new Date().toISOString(),
  status: finishedOrchestratorStatus(finish),
  output: finish.output
})

export async function startHeadlessOrchestratorScript(
  store: ProjectsStore,
  projectPath: string,
  lane: SwimLane,
  ticketIds: string[]
): Promise<void> {
  const runId = crypto.randomUUID()
  const startedAt = new Date().toISOString()
  const run: HeadlessOrchestratorRun = {
    agentId: '',
    sessionName: orchestratorTabTitle(lane, projectPath),
    startedAt,
    at: startedAt,
    status: 'running',
    output: '',
    runner: 'script',
    runId
  }
  await store.saveHeadlessOrchestratorRun(projectPath, lane.id, run)
  const saveFinishedRun = async (finishedRun: HeadlessOrchestratorRun) => {
    const isStillThisRun = store.headlessOrchestratorRun(projectPath, lane.id)?.runId === runId
    if (isStillThisRun) await store.saveHeadlessOrchestratorRun(projectPath, lane.id, finishedRun)
    if (finishedRun.status === 'failed') store.error = `${lane.name} orchestrator script failed.\n${finishedRun.output}`.trim()
  }
  void phase999Api
    .runLaneScript(projectPath, { laneId: lane.id, section: 'orchestrator', runId, ticketIds })
    .then((finish) => saveFinishedRun(finishedOrchestratorScriptRun(run, finish)))
    .catch((error: unknown) =>
      saveFinishedRun({ ...run, at: new Date().toISOString(), status: 'failed', output: ipcErrorMessage(error) })
    )
}

const interruptedScriptRun = (run: TicketAgentRun, at: string): TicketAgentRun => ({
  ...run,
  at,
  status: 'interrupted',
  succeeded: false,
  seenAt: undefined,
  output: run.output || SCRIPT_INTERRUPTED_OUTPUT
})

const isPastLaunch = (startedAt: string, checkedAt: number, appStartedAt: number): boolean => {
  const startedAtMs = Date.parse(startedAt)
  return startedAtMs < appStartedAt || checkedAt - startedAtMs > STALE_RUN_MS
}

const isGoneScriptOver = (run: TicketAgentRun, checkedAt: number, appStartedAt: number): boolean => {
  if (run.mode === 'terminal' && run.launchedAt !== undefined) return true
  return isPastLaunch(run.startedAt ?? run.at, checkedAt, appStartedAt)
}

export const endedOrchestratorScriptRun = async (
  run: HeadlessOrchestratorRun,
  checkedAt: number,
  appStartedAt: number
): Promise<HeadlessOrchestratorRun | undefined> => {
  const [outcome] = await phase999Api.scriptOutcomes([{ runId: run.runId }]).catch((): ScriptOutcome[] => [])
  if (outcome === undefined || outcome === 'running') return undefined
  if (outcome !== 'gone') return finishedOrchestratorScriptRun(run, outcome)
  const isOver = isPastLaunch(run.startedAt, checkedAt, appStartedAt)
  return isOver ? { ...run, status: 'ended', at: new Date(checkedAt).toISOString() } : undefined
}

const endedScriptRun = (run: TicketAgentRun, outcome: ScriptOutcome, checkedAt: number, appStartedAt: number) => {
  if (outcome === 'running') return undefined
  const at = new Date(checkedAt).toISOString()
  if (outcome !== 'gone') return finishedScriptRun(run, outcome, at)
  return isGoneScriptOver(run, checkedAt, appStartedAt) ? interruptedScriptRun(run, at) : undefined
}

export const endedScriptRuns = async (
  tickets: Ticket[],
  checkedAt: number,
  appStartedAt: number
): Promise<Map<string, TicketAgentRun>> => {
  const scriptRuns = tickets.flatMap(({ id, agentRun }) => (agentRun && isScriptRun(agentRun) ? [{ ticketId: id, run: agentRun }] : []))
  if (scriptRuns.length === 0) return new Map()
  const runRefs = scriptRuns.map(({ run }) => (run.mode === 'terminal' ? { tabTitle: run.tabTitle ?? '' } : { runId: run.runId }))
  const outcomes = await phase999Api.scriptOutcomes(runRefs).catch((): ScriptOutcome[] => [])
  const endedRuns = scriptRuns.flatMap(({ ticketId, run }, index): [string, TicketAgentRun][] => {
    const endedRun = endedScriptRun(run, outcomes[index] ?? 'running', checkedAt, appStartedAt)
    return endedRun ? [[ticketId, endedRun]] : []
  })
  return new Map(endedRuns)
}
