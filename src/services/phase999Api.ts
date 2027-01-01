import type { ApiKeyProvider } from '@/shared/apiKeys'
import type { TicketTracker } from '@/shared/agents'
import type { LanePromptFolderStatus } from '@/shared/bridgeApi'
import type { ReportRequest } from '@/shared/metricsReport'
import { toPlainJson } from '@/shared/plainJson'
import type { PromptProposalFile } from '@/shared/promptProposals'
import type { ReleaseRun } from '@/shared/release'
import type {
  AgentRetryEvent,
  AutoRunTicketLaunch,
  BackgroundAgentLaunch,
  TicketWorktreeRequest,
  Clearable,
  HeadlessScriptRequest,
  LaneMarkdownKind,
  LaneScriptLaunch,
  LaneSection,
  BoardVariable,
  LeadOrchestratorSettings,
  LaneStoreEntry,
  LaneStoreVersion,
  NewProjectRequest,
  ProjectRecord,
  Phase999State,
  ProjectWritePatch,
  Question,
  QuestionChange,
  RemoteTarget,
  RestoredTicket,
  SavedMachine,
  ScanProgress,
  ScanResult,
  ScriptRunRef,
  SessionWindowChoice,
  StartRefusal,
  SwimLane,
  PublishMode,
  TerminalTab,
  Ticket,
  TrashedTicket,
  WorkflowStoreEntry,
  WorkflowStoreVersion,
  WorkflowSummary
} from '@/shared/projectTypes'
import type { LeavingTicket, QueuedTicket, StartQueueEntry, StartQueueEvent, StartReport } from '@/shared/startQueue'

// JSON drops undefined keys, so a cleared field has to cross IPC as null.
const withNullClears = <T extends object>(patch: T): Clearable<T> => {
  const entries = Object.entries(patch).map(([key, value]) => [key, value === undefined ? null : value])
  return Object.fromEntries(entries) as Clearable<T>
}

type TicketPatch = Partial<Omit<Ticket, 'id' | 'number' | 'createdAt'>>
type LanePatch = Partial<Omit<SwimLane, 'id'>>

const outdatedBridgeError = (method: string) =>
  new Error(`App bridge is out of date (missing "${method}") — restart Phase999.`)

const failOnMissingMethods = <Bridge extends object>(installedBridge: Bridge): Bridge =>
  new Proxy(installedBridge, {
    get(target, key, receiver) {
      const value = Reflect.get(target, key, receiver)
      const isGuardedKey = typeof key === 'string' && key !== 'then'
      if (value === undefined && isGuardedKey) throw outdatedBridgeError(key)
      return value
    }
  })

// Installed by the Electron preload, or by src/main.ts in the web build.
const bridge = () => {
  if (!window.phase999) throw new Error('Phase999 bridge is not installed.')
  return failOnMissingMethods(window.phase999)
}

export const phase999Api = {
  getProjectState() {
    return bridge().getProjectState()
  },

  saveProjectState(state: Phase999State) {
    return bridge().saveProjectState(toPlainJson(state))
  },

  createTicket(projectPath: string, ticket: Ticket): Promise<Ticket> {
    const { number: _provisionalNumber, ...unnumbered } = ticket
    return bridge().createTicket(projectPath, toPlainJson(unnumbered))
  },

  // The repository stamps updatedAt unless the patch names it.
  updateTicket(id: string, patch: TicketPatch): Promise<Ticket> {
    return bridge().updateTicket(id, toPlainJson(withNullClears(patch)))
  },

  settleTicketWait(id: string, awaited: number[], remaining: number[]): Promise<Ticket | null> {
    return bridge().settleTicketWait(id, toPlainJson(awaited), toPlainJson(remaining))
  },

  claimStartRequest(id: string, requestId: string): Promise<Ticket | null> {
    return bridge().claimStartRequest(id, requestId)
  },

  saveStartRefusal(id: string, refusal: StartRefusal): Promise<Ticket | null> {
    return bridge().saveStartRefusal(id, toPlainJson(refusal))
  },

  deleteTicket(id: string): Promise<void> {
    return bridge().deleteTicket(id)
  },

  listTrash(projectPath: string): Promise<TrashedTicket[]> {
    return bridge().listTrash(projectPath)
  },

  restoreTicket(projectPath: string, id: string): Promise<RestoredTicket | null> {
    return bridge().restoreTicket(projectPath, id)
  },

  deleteTrashedTickets(ids: string[]): Promise<string[]> {
    return bridge().deleteTrashedTickets(toPlainJson(ids))
  },

  listQuestions(projectPath: string): Promise<Question[]> {
    return bridge().listQuestions(projectPath)
  },

  answerQuestion(id: string, answer: string): Promise<QuestionChange | null> {
    return bridge().answerQuestion(id, answer)
  },

  reopenQuestion(id: string): Promise<QuestionChange | null> {
    return bridge().reopenQuestion(id)
  },

  createLane(projectPath: string, lane: SwimLane): Promise<SwimLane> {
    return bridge().createLane(projectPath, toPlainJson(lane))
  },

  updateLane(projectPath: string, laneId: string, patch: LanePatch, workflowId?: string): Promise<SwimLane | null> {
    return bridge().updateLane(projectPath, laneId, toPlainJson(withNullClears(patch)), workflowId)
  },

  reorderLanes(projectPath: string, laneIds: string[]): Promise<void> {
    return bridge().reorderLanes(projectPath, [...laneIds])
  },

  deleteLane(projectPath: string, laneId: string): Promise<void> {
    return bridge().deleteLane(projectPath, laneId)
  },

  lanePromptFolderStatus(projectPath: string, laneId: string): Promise<LanePromptFolderStatus | null> {
    return bridge().lanePromptFolderStatus(projectPath, laneId)
  },

  promptProposals(projectPath: string): Promise<PromptProposalFile[]> {
    return bridge().promptProposals(projectPath)
  },

  trashLanePromptFolder(projectPath: string, laneName: string): Promise<void> {
    return bridge().trashLanePromptFolder(projectPath, laneName)
  },

  activateWorkflow(projectPath: string, workflowId: string): Promise<Phase999State> {
    return bridge().activateWorkflow(projectPath, workflowId)
  },

  createEmptyWorkflow(projectPath: string, name: string): Promise<Phase999State> {
    return bridge().createEmptyWorkflow(projectPath, name)
  },

  cloneWorkflow(projectPath: string, name: string): Promise<Phase999State> {
    return bridge().cloneWorkflow(projectPath, name)
  },

  workflowSummaries(projectPath: string): Promise<WorkflowSummary[]> {
    return bridge().workflowSummaries(projectPath)
  },

  listLaneStore(): Promise<LaneStoreEntry[]> {
    return bridge().listLaneStore()
  },

  publishLane(projectPath: string, laneId: string): Promise<Phase999State> {
    return bridge().publishLane(projectPath, laneId)
  },

  deleteLaneStoreEntry(entryId: string): Promise<Phase999State> {
    return bridge().deleteLaneStoreEntry(entryId)
  },

  laneStoreHistory(entryId: string): Promise<LaneStoreVersion[]> {
    return bridge().laneStoreHistory(entryId)
  },

  restoreLaneStoreVersion(projectPath: string, entryId: string, versionId: string): Promise<Phase999State> {
    return bridge().restoreLaneStoreVersion(projectPath, entryId, versionId)
  },

  getLaneUpdate(projectPath: string, laneId: string): Promise<Phase999State> {
    return bridge().getLaneUpdate(projectPath, laneId)
  },

  addLaneFromStore(projectPath: string, entryId: string, versionId?: string): Promise<Phase999State> {
    return bridge().addLaneFromStore(projectPath, entryId, versionId)
  },

  listWorkflowStore(): Promise<WorkflowStoreEntry[]> {
    return bridge().listWorkflowStore()
  },

  publishWorkflow(projectPath: string, workflowId: string, mode: PublishMode): Promise<Phase999State> {
    return bridge().publishWorkflow(projectPath, workflowId, mode)
  },

  deleteWorkflowStoreEntry(entryId: string): Promise<Phase999State> {
    return bridge().deleteWorkflowStoreEntry(entryId)
  },

  addWorkflowFromStore(projectPath: string, entryId: string, versionId?: string): Promise<Phase999State> {
    return bridge().addWorkflowFromStore(projectPath, entryId, versionId)
  },

  listWorkflowStoreHistory(entryId: string): Promise<WorkflowStoreVersion[]> {
    return bridge().listWorkflowStoreHistory(entryId)
  },

  restoreWorkflowStoreVersion(projectPath: string, workflowId: string, versionId: string): Promise<Phase999State> {
    return bridge().restoreWorkflowStoreVersion(projectPath, workflowId, versionId)
  },

  getWorkflowUpdate(projectPath: string, workflowId: string): Promise<Phase999State> {
    return bridge().getWorkflowUpdate(projectPath, workflowId)
  },

  deleteWorkflow(projectPath: string, workflowId: string): Promise<Phase999State> {
    return bridge().deleteWorkflow(projectPath, workflowId)
  },

  ensureWorkflow(projectPath: string): Promise<Phase999State> {
    return bridge().ensureWorkflow(projectPath)
  },

  setDefaultWorkflow(projectPath: string, workflowId: string | null): Promise<Phase999State> {
    return bridge().setDefaultWorkflow(projectPath, workflowId)
  },

  setWorkflowLocked(projectPath: string, workflowId: string, locked: boolean): Promise<Phase999State> {
    return bridge().setWorkflowLocked(projectPath, workflowId, locked)
  },

  setGlobalRules(projectPath: string, kind: LaneMarkdownKind, rules: string[]): Promise<Phase999State> {
    return bridge().setGlobalRules(projectPath, kind, rules)
  },

  setVariables(projectPath: string, variables: BoardVariable[]): Promise<Phase999State> {
    return bridge().setVariables(projectPath, variables)
  },

  setStandingAnswers(projectPath: string, answers: string[]): Promise<Phase999State> {
    return bridge().setStandingAnswers(projectPath, answers)
  },

  setLeadOrchestratorPrompt(projectPath: string, prompt: string): Promise<Phase999State> {
    return bridge().setLeadOrchestratorPrompt(projectPath, prompt)
  },

  updateLeadOrchestratorSettings(projectPath: string, patch: LeadOrchestratorSettings): Promise<Phase999State> {
    return bridge().updateLeadOrchestratorSettings(projectPath, patch)
  },

  renameWorkflow(projectPath: string, workflowId: string, name: string): Promise<Phase999State> {
    return bridge().renameWorkflow(projectPath, workflowId, name)
  },

  updateProject(path: string, patch: ProjectWritePatch): Promise<ProjectRecord> {
    return bridge().updateProject(path, toPlainJson(patch))
  },

  refreshProjectState(): Promise<Phase999State | null> {
    return bridge().refreshProjectState()
  },

  onExternalChange(callback: () => void): () => void {
    return bridge().onExternalChange(callback)
  },

  scanProjectDirectories(scanDirectories: string[], hiddenPaths: string[], thirdPartyPaths: string[]): Promise<ScanResult> {
    return bridge().scanProjectDirectories([...scanDirectories], [...hiddenPaths], [...thirdPartyPaths])
  },

  onScanProgress(callback: (progress: ScanProgress) => void): () => void {
    return bridge().onScanProgress(callback)
  },

  cancelScan(): Promise<void> {
    return bridge().cancelScan()
  },

  pickScanDirectory() {
    return bridge().pickScanDirectory()
  },

  createProject(request: NewProjectRequest) {
    return bridge().createProject(toPlainJson(request))
  },

  pickTicketImages(ticketId: string) {
    return bridge().pickTicketImages(ticketId)
  },

  saveTicketImageBytes(ticketId: string, bytes: Uint8Array, fileName: string, mimeType: string) {
    return bridge().saveTicketImageBytes(ticketId, bytes, fileName, mimeType)
  },

  removeTicketImage(ticketId: string, imagePath: string) {
    return bridge().removeTicketImage(ticketId, imagePath)
  },

  copyTicketImages(ticketId: string, imagePaths: string[]) {
    return bridge().copyTicketImages(ticketId, toPlainJson(imagePaths))
  },

  openTicketImage(imagePath: string) {
    return bridge().openTicketImage(imagePath)
  },

  ticketImageUrl(imagePath: string) {
    return bridge().ticketImageUrl(imagePath)
  },

  openProjectIn(path: string, targetId: string, command?: string, title?: string, remote?: RemoteTarget) {
    return bridge().openProjectIn(path, targetId, command, title, remote)
  },

  listMachines() {
    return bridge().listMachines()
  },

  saveMachine(machine: Omit<SavedMachine, 'id'> & { id?: string }) {
    return bridge().saveMachine(toPlainJson(machine))
  },

  removeMachine(machineId: string) {
    return bridge().removeMachine(machineId)
  },

  setSshConfigPath(configPath: string) {
    return bridge().setSshConfigPath(configPath)
  },

  setRemoteRepoPath(projectPath: string, machineRef: string, remotePath: string) {
    return bridge().setRemoteRepoPath(projectPath, machineRef, remotePath)
  },

  testMachine(machineRef: string) {
    return bridge().testMachine(machineRef)
  },

  autoRunLane(
    path: string,
    targetId: string,
    tickets: AutoRunTicketLaunch[],
    useWorktrees: boolean,
    orchestrator?: TerminalTab,
    orchestratorMachine?: string,
    remotePaths?: Record<string, string>,
    leadOrchestrator?: TerminalTab,
    sessionWindows?: SessionWindowChoice,
    isHandoff?: boolean,
    scripts?: LaneScriptLaunch,
    isFetched?: boolean
  ) {
    return bridge().autoRunLane(
      path,
      targetId,
      tickets,
      useWorktrees,
      orchestrator,
      orchestratorMachine,
      remotePaths,
      leadOrchestrator,
      sessionWindows,
      isHandoff,
      scripts,
      isFetched
    )
  },

  fetchOrigin(path: string) {
    return bridge().fetchOrigin(path)
  },

  joinStartQueue(entries: StartQueueEntry[]) {
    return bridge().joinStartQueue(entries)
  },

  leaveStartQueue(ticket: LeavingTicket) {
    return bridge().leaveStartQueue(ticket)
  },

  reportStart(ticket: QueuedTicket, outcome: StartReport) {
    return bridge().reportStart(ticket, outcome)
  },

  listStartQueue() {
    return bridge().listStartQueue()
  },

  onStartQueueEvent(callback: (event: StartQueueEvent) => void): () => void {
    return bridge().onStartQueueEvent(callback)
  },

  laneScriptRefusal(path: string, laneId: string, sections: LaneSection[]) {
    return bridge().laneScriptRefusal(path, laneId, sections)
  },

  runLaneScript(path: string, request: HeadlessScriptRequest) {
    return bridge().runLaneScript(path, request)
  },

  stopLaneScript(runId: string) {
    return bridge().stopLaneScript(runId)
  },

  scriptOutcomes(runs: ScriptRunRef[]) {
    return bridge().scriptOutcomes(runs)
  },

  prepareTicketWorktrees(path: string, tickets: TicketWorktreeRequest[], remote?: RemoteTarget, isFetched?: boolean) {
    return bridge().prepareTicketWorktrees(path, tickets, remote, isFetched)
  },

  runTicketAgent(
    path: string,
    agentId: string,
    prompt: string,
    model?: string,
    sessionId?: string,
    cwd?: string,
    remote?: RemoteTarget,
    sessionName?: string,
    runId?: string
  ) {
    return bridge().runTicketAgent(path, agentId, prompt, model, sessionId, cwd, remote, sessionName, runId)
  },

  startBackgroundAgent(path: string, launch: BackgroundAgentLaunch, remote?: RemoteTarget) {
    return bridge().startBackgroundAgent(path, launch, remote)
  },

  stopBackgroundAgent(path: string, agentId: string, backgroundId: string, remote?: RemoteTarget) {
    return bridge().stopBackgroundAgent(path, agentId, backgroundId, remote)
  },

  killTicketAgentRun(path: string, sessionId: string, remote?: RemoteTarget) {
    return bridge().killTicketAgentRun(path, sessionId, remote)
  },

  stopHeadlessAgentRun(runId: string) {
    return bridge().stopHeadlessAgentRun(runId)
  },

  agentSessionsAlive(sessionIds: string[]) {
    return bridge().agentSessionsAlive(sessionIds)
  },

  orchestratorAlive(title: string, agentId: string, isOnOtherMachine: boolean) {
    return bridge().orchestratorAlive(title, agentId, isOnOtherMachine)
  },

  runningBackgroundAgents(path: string, agentId: string, remote?: RemoteTarget) {
    return bridge().runningBackgroundAgents(path, agentId, remote)
  },

  onAgentRetry(callback: (notice: AgentRetryEvent) => void): () => void {
    return bridge().onAgentRetry(callback)
  },

  appStartedAt(): Promise<string> {
    return bridge().appStartedAt()
  },
  getTicketTracker(): Promise<TicketTracker> {
    return bridge().getTicketTracker()
  },

  terminalTabsAlive(targetId: string, titles: string[], requiresListing = false) {
    return bridge().terminalTabsAlive(targetId, titles, requiresListing)
  },
  canFocusTerminalTab(): boolean {
    return Boolean(window.phase999?.focusTerminalTab)
  },
  focusTerminalTab(targetId: string, title: string) {
    return bridge().focusTerminalTab!(targetId, title)
  },
  findTerminalTab(targetId: string, title: string) {
    return bridge().findTerminalTab!(targetId, title)
  },
  closeTerminalTab(targetId: string, title: string, reference: string, isAgentEnded: boolean) {
    return bridge().closeTerminalTab!(targetId, title, reference, isAgentEnded)
  },

  readProjectReadme(path: string) {
    return bridge().readProjectReadme(path)
  },

  readLaneMarkdownContext(kind: LaneMarkdownKind, projectPath: string, laneName: string, filePath: string) {
    return bridge().readLaneMarkdownContext(kind, projectPath, laneName, filePath)
  },

  ensureLaneMarkdownFiles(projectPath: string, laneId: string) {
    return bridge().ensureLaneMarkdownFiles(projectPath, laneId)
  },

  fetchProjectGithub(githubUrl: string) {
    return bridge().fetchProjectGithub(githubUrl)
  },

  getMetrics(projectPaths: string[]) {
    return bridge().getMetrics(projectPaths)
  },

  async activeSpaceId(): Promise<number | null> {
    return (await window.phase999?.activeSpaceId?.()) ?? null
  },

  canGenerateMetricsReport() {
    return Boolean(window.phase999?.generateMetricsReport)
  },

  generateMetricsReport(request: ReportRequest) {
    return bridge().generateMetricsReport!(toPlainJson(request))
  },

  fetchProjectGithubIssues(githubUrl: string, since?: string) {
    return bridge().fetchProjectGithubIssues(githubUrl, since)
  },

  fetchTicketPullRequest(githubUrl: string, branchName: string, pullRequestUrl?: string) {
    return bridge().fetchTicketPullRequest(githubUrl, branchName, pullRequestUrl)
  },

  canRelease() {
    return Boolean(window.phase999?.releaseStatus)
  },

  releaseStatus(projectPath: string) {
    return bridge().releaseStatus!(projectPath)
  },

  checkRelease(projectPath: string) {
    return bridge().checkRelease!(projectPath)
  },

  runRelease(projectPath: string, checkId: string) {
    return bridge().runRelease!(projectPath, checkId)
  },

  onReleaseProgress(callback: (run: ReleaseRun) => void) {
    return bridge().onReleaseProgress!(callback)
  },

  canManageApiKeys() {
    return Boolean(window.phase999?.apiKeyStatuses)
  },

  canSetHardwareAcceleration() {
    return Boolean(window.phase999?.hardwareAccelerationStatus)
  },

  hardwareAccelerationStatus() {
    return bridge().hardwareAccelerationStatus!()
  },

  setHardwareAcceleration(enabled: boolean) {
    return bridge().setHardwareAcceleration!(enabled)
  },

  canSetAgentStartLimit() {
    return Boolean(window.phase999?.agentStartLimit)
  },

  agentStartLimit() {
    return bridge().agentStartLimit!()
  },

  setAgentStartLimit(limit: number) {
    return bridge().setAgentStartLimit!(limit)
  },

  relaunchApp() {
    return bridge().relaunchApp!()
  },

  detectedModels() {
    return window.phase999?.detectedModels?.()
  },

  refreshModels() {
    return bridge().refreshModels!()
  },

  apiKeyStatuses() {
    return bridge().apiKeyStatuses!()
  },

  setApiKey(provider: ApiKeyProvider, key: string) {
    return bridge().setApiKey!(provider, key)
  },

  clearApiKey(provider: ApiKeyProvider) {
    return bridge().clearApiKey!(provider)
  }
}
