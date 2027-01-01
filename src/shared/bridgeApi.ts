import type {
  AgentRetryEvent,
  AgentSessionKill,
  AutoRunTicketLaunch,
  BackgroundAgentLaunch,
  BackgroundAgentStart,
  TicketWorktreeRequest,
  GithubIssueLists,
  HeadlessScriptRequest,
  LaneStoreEntry,
  LaneStoreVersion,
  LaneWritePatch,
  LaneMarkdownContext,
  LaneMarkdownKind,
  LaneScriptLaunch,
  LaneSection,
  BoardVariable,
  LeadOrchestratorSettings,
  MachineSettings,
  NewProjectRequest,
  MachineTestResult,
  ProjectGithubData,
  ProjectMetrics,
  ProjectRecord,
  Phase999State,
  ProjectWritePatch,
  Question,
  QuestionChange,
  PullRequestStatus,
  RemoteTarget,
  SavedMachine,
  ScanProgress,
  StartRefusal,
  ScanResult,
  ScriptFinish,
  ScriptOutcome,
  ScriptRunRef,
  SessionWindowChoice,
  SwimLane,
  TabClose,
  TabFind,
  TabFocusResult,
  TabLiveness,
  TerminalTab,
  PublishMode,
  RestoredTicket,
  Ticket,
  TicketWritePatch,
  TrashedTicket,
  WorkflowStoreEntry,
  WorkflowStoreVersion,
  WorkflowSummary
} from './projectTypes.js'
import type { LeavingTicket, QueuedTicket, StartQueueEntry, StartQueueEvent, StartQueueJoin, StartQueueLeave, StartQueueList, StartReport } from './startQueue.js'
import type { ReportRequest, ReportResult } from './metricsReport.js'
import type { ApiKeyProvider, ApiKeyStatus } from './apiKeys.js'
import type { HardwareAccelerationStatus } from './launchSettings.js'
import type { ModelDetection, TicketTracker } from './agents.js'
import type { PromptProposalFile } from './promptProposals.js'
import type { ReleaseCheck, ReleaseRun, ReleaseStatus } from './release.js'

// Channels both transports carry: Electron IPC (preload.cts) and the local web
// server (electron/web/server.ts). The handlers for them live in
// electron/ipcHandlers.ts, typed as a Record over this list, so a channel added
// here without a handler (or the reverse) fails typecheck.
export const IPC_CHANNELS = [
  'project-state:get',
  'project-state:refresh',
  'project-state:save',
  'ticket:create',
  'ticket:update',
  'ticket:settle-wait',
  'ticket:claim-start-request',
  'ticket:save-start-refusal',
  'ticket:delete',
  'trash:list',
  'trash:restore',
  'trash:delete',
  'question:list',
  'question:answer',
  'question:reopen',
  'ticket-images:save-bytes',
  'ticket-images:remove',
  'ticket-images:copy',
  'ticket-images:open',
  'lane:create',
  'lane:update',
  'lane:reorder',
  'lane:delete',
  'lane:prompt-folder-status',
  'lane:prompt-proposals',
  'lane:trash-prompt-folder',
  'workflow:activate',
  'workflow:createEmpty',
  'workflow:clone',
  'workflow:delete',
  'workflow:ensure',
  'workflow:setDefault',
  'workflow:setLocked',
  'project:set-global-rules',
  'project:set-standing-answers',
  'project:set-variables',
  'project:set-lead-orchestrator-prompt',
  'project:update-lead-orchestrator-settings',
  'workflow:rename',
  'workflow:summaries',
  'lane-store:list',
  'lane-store:publish',
  'lane-store:delete',
  'lane-store:add',
  'lane-store:history',
  'lane-store:restore',
  'lane-store:get-update',
  'workflow-store:list',
  'workflow-store:publish',
  'workflow-store:delete',
  'workflow-store:add',
  'workflow-store:get-update',
  'workflow-store:history',
  'workflow-store:restore',
  'project:update',
  'projects:scan',
  'projects:scan-cancel',
  'dialog:pick-scan-directory',
  'project:create',
  'project:open-in',
  'lane:auto-run',
  'lane:prepare-worktrees',
  'lane:fetch-origin',
  'start-queue:join',
  'start-queue:leave',
  'start-queue:report',
  'start-queue:list',
  'lane:script-refusal',
  'script:run',
  'script:stop',
  'script:outcomes',
  'machines:list',
  'machines:save',
  'machines:remove',
  'machines:set-config',
  'machines:set-remote-path',
  'machines:test',
  'ticket:run-agent',
  'agent:start-background',
  'agent:stop-background',
  'agent:kill-ticket-run',
  'agent:stop-headless-run',
  'agent:sessions-alive',
  'agent:orchestrator-alive',
  'agent:running-background',
  'app:started-at',
  'app:ticket-tracker',
  'terminal:tabs-alive',
  'terminal:focus-tab',
  'terminal:find-tab',
  'terminal:close-tab',
  'metrics:get',
  'metrics:report',
  'project:fetch-github',
  'ticket:fetch-pull-request',
  'project:fetch-github-issues',
  'project:read-readme',
  'lane:read-markdown-context',
  'lane:ensure-markdown-files'
] as const

export type IpcChannel = (typeof IPC_CHANNELS)[number]

export interface LanePromptFolderUser {
  kind: 'workflow' | 'lane'
  name: string
}

export interface LanePromptFolderStatus {
  folder: string
  exists: boolean
  sharedWith?: LanePromptFolderUser
}

export type PageFindResult = { activeMatchOrdinal: number; matches: number; finalUpdate: boolean }

// window.phase999. The preload and src/services/webBridge.ts both
// `satisfies` this, so neither can drift from what the renderer calls.
export interface AutoRunLaunchResult {
  runDirectories: string[]
  passingFailure?: string
}

export interface Phase999Bridge {
  // Electron-only: the web build leaves them out and the browser's own find and
  // theme handling take over.
  findInPage?(text: string, forward?: boolean, newSession?: boolean): Promise<void>
  stopFindInPage?(): Promise<void>
  onFindResult?(callback: (result: PageFindResult) => void): () => void
  setNativeTheme?(type: 'light' | 'dark'): Promise<void>
  focusTerminalTab?(targetId: string, title: string): Promise<TabFocusResult>
  findTerminalTab?(targetId: string, title: string): Promise<TabFind>
  closeTerminalTab?(targetId: string, title: string, reference: string, isAgentEnded: boolean): Promise<TabClose>
  activeSpaceId?(): Promise<number | null>
  generateMetricsReport?(request: ReportRequest): Promise<ReportResult>
  detectedModels?(): Promise<ModelDetection>
  refreshModels?(): Promise<ModelDetection>
  apiKeyStatuses?(): Promise<ApiKeyStatus[]>
  setApiKey?(provider: ApiKeyProvider, key: string): Promise<ApiKeyStatus[]>
  clearApiKey?(provider: ApiKeyProvider): Promise<ApiKeyStatus[]>
  hardwareAccelerationStatus?(): Promise<HardwareAccelerationStatus>
  setHardwareAcceleration?(enabled: boolean): Promise<HardwareAccelerationStatus>
  agentStartLimit?(): Promise<number>
  setAgentStartLimit?(limit: number): Promise<number>
  relaunchApp?(): Promise<void>
  releaseStatus?(projectPath: string): Promise<ReleaseStatus>
  checkRelease?(projectPath: string): Promise<ReleaseCheck>
  runRelease?(projectPath: string, checkId: string): Promise<void>
  onReleaseProgress?(callback: (run: ReleaseRun) => void): () => void

  getProjectState(): Promise<Phase999State>
  saveProjectState(state: Phase999State): Promise<Phase999State>
  // Null when nothing outside this app has written since the last read.
  refreshProjectState(): Promise<Phase999State | null>
  createTicket(projectPath: string, ticket: Omit<Ticket, 'number'>): Promise<Ticket>
  updateTicket(id: string, patch: TicketWritePatch): Promise<Ticket>
  settleTicketWait(id: string, awaited: number[], remaining: number[]): Promise<Ticket | null>
  claimStartRequest(id: string, requestId: string): Promise<Ticket | null>
  saveStartRefusal(id: string, refusal: StartRefusal): Promise<Ticket | null>
  deleteTicket(id: string): Promise<void>
  listTrash(projectPath: string): Promise<TrashedTicket[]>
  restoreTicket(projectPath: string, id: string): Promise<RestoredTicket | null>
  deleteTrashedTickets(ids: string[]): Promise<string[]>
  listQuestions(projectPath: string): Promise<Question[]>
  answerQuestion(id: string, answer: string): Promise<QuestionChange | null>
  reopenQuestion(id: string): Promise<QuestionChange | null>
  // Each returns/accepts absolute paths of the copies under <userData>/attachments.
  pickTicketImages(ticketId: string): Promise<string[]>
  saveTicketImageBytes(ticketId: string, bytes: Uint8Array, fileName: string, mimeType: string): Promise<string>
  removeTicketImage(ticketId: string, imagePath: string): Promise<void>
  copyTicketImages(ticketId: string, imagePaths: string[]): Promise<string[]>
  openTicketImage(imagePath: string): Promise<void>
  // Where an <img> loads an attachment: a custom scheme in Electron, a server route on the web.
  ticketImageUrl(imagePath: string): string
  createLane(projectPath: string, lane: SwimLane): Promise<SwimLane>
  updateLane(projectPath: string, laneId: string, patch: LaneWritePatch, workflowId?: string): Promise<SwimLane | null>
  reorderLanes(projectPath: string, laneIds: string[]): Promise<void>
  deleteLane(projectPath: string, laneId: string): Promise<void>
  lanePromptFolderStatus(projectPath: string, laneId: string): Promise<LanePromptFolderStatus | null>
  promptProposals(projectPath: string): Promise<PromptProposalFile[]>
  trashLanePromptFolder(projectPath: string, laneName: string): Promise<void>
  // Both return a fresh read: the board's lanes are replaced wholesale.
  activateWorkflow(projectPath: string, workflowId: string): Promise<Phase999State>
  createEmptyWorkflow(projectPath: string, name: string): Promise<Phase999State>
  cloneWorkflow(projectPath: string, name: string): Promise<Phase999State>
  workflowSummaries(projectPath: string): Promise<WorkflowSummary[]>
  listLaneStore(): Promise<LaneStoreEntry[]>
  publishLane(projectPath: string, laneId: string): Promise<Phase999State>
  deleteLaneStoreEntry(entryId: string): Promise<Phase999State>
  laneStoreHistory(entryId: string): Promise<LaneStoreVersion[]>
  restoreLaneStoreVersion(projectPath: string, entryId: string, versionId: string): Promise<Phase999State>
  getLaneUpdate(projectPath: string, laneId: string): Promise<Phase999State>
  listWorkflowStore(): Promise<WorkflowStoreEntry[]>
  publishWorkflow(projectPath: string, workflowId: string, mode: PublishMode): Promise<Phase999State>
  deleteWorkflowStoreEntry(entryId: string): Promise<Phase999State>
  addWorkflowFromStore(projectPath: string, entryId: string, versionId?: string): Promise<Phase999State>
  listWorkflowStoreHistory(entryId: string): Promise<WorkflowStoreVersion[]>
  restoreWorkflowStoreVersion(projectPath: string, workflowId: string, versionId: string): Promise<Phase999State>
  getWorkflowUpdate(projectPath: string, workflowId: string): Promise<Phase999State>
  deleteWorkflow(projectPath: string, workflowId: string): Promise<Phase999State>
  ensureWorkflow(projectPath: string): Promise<Phase999State>
  setDefaultWorkflow(projectPath: string, workflowId: string | null): Promise<Phase999State>
  setWorkflowLocked(projectPath: string, workflowId: string, locked: boolean): Promise<Phase999State>
  setGlobalRules(projectPath: string, kind: LaneMarkdownKind, rules: string[]): Promise<Phase999State>
  setStandingAnswers(projectPath: string, answers: string[]): Promise<Phase999State>
  setVariables(projectPath: string, variables: BoardVariable[]): Promise<Phase999State>
  setLeadOrchestratorPrompt(projectPath: string, prompt: string): Promise<Phase999State>
  updateLeadOrchestratorSettings(projectPath: string, patch: LeadOrchestratorSettings): Promise<Phase999State>
  renameWorkflow(projectPath: string, workflowId: string, name: string): Promise<Phase999State>
  addLaneFromStore(projectPath: string, entryId: string, versionId?: string): Promise<Phase999State>
  updateProject(path: string, patch: ProjectWritePatch): Promise<ProjectRecord>
  onExternalChange(callback: () => void): () => void
  scanProjectDirectories(scanDirectories: string[], hiddenPaths: string[], thirdPartyPaths: string[]): Promise<ScanResult>
  onScanProgress(callback: (progress: ScanProgress) => void): () => void
  cancelScan(): Promise<void>
  pickScanDirectory(): Promise<string | null>
  createProject(request: NewProjectRequest): Promise<{ path: string }>
  openProjectIn(
    path: string,
    targetId: string,
    command?: string,
    title?: string,
    remote?: RemoteTarget
  ): Promise<{
    ok: true
    appLabel: string
    fallbackCommand?: string
    copiedCommand?: string
    ranCommand?: string
  }>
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
  ): Promise<AutoRunLaunchResult>
  fetchOrigin(path: string): Promise<{ passingFailure?: string }>
  joinStartQueue(entries: StartQueueEntry[]): Promise<StartQueueJoin>
  leaveStartQueue(ticket: LeavingTicket): Promise<StartQueueLeave>
  reportStart(ticket: QueuedTicket, outcome: StartReport): Promise<void>
  listStartQueue(): Promise<StartQueueList>
  onStartQueueEvent(callback: (event: StartQueueEvent) => void): () => void
  onReconnect?(callback: () => void): () => void
  laneScriptRefusal(path: string, laneId: string, sections: LaneSection[]): Promise<string | null>
  runLaneScript(path: string, request: HeadlessScriptRequest): Promise<ScriptFinish>
  stopLaneScript(runId: string): Promise<AgentSessionKill>
  scriptOutcomes(runs: ScriptRunRef[]): Promise<ScriptOutcome[]>
  listMachines(): Promise<MachineSettings>
  saveMachine(machine: Omit<SavedMachine, 'id'> & { id?: string }): Promise<MachineSettings>
  removeMachine(machineId: string): Promise<MachineSettings>
  setSshConfigPath(configPath: string): Promise<MachineSettings>
  setRemoteRepoPath(projectPath: string, machineRef: string, remotePath: string): Promise<MachineSettings>
  testMachine(machineRef: string): Promise<MachineTestResult>
  prepareTicketWorktrees(
    path: string,
    tickets: TicketWorktreeRequest[],
    remote?: RemoteTarget,
    isFetched?: boolean
  ): Promise<{ worktreePaths: string[] }>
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
  ): Promise<{ succeeded: boolean; blocked?: boolean; output: string; attempts?: number; killed?: boolean }>
  startBackgroundAgent(path: string, launch: BackgroundAgentLaunch, remote?: RemoteTarget): Promise<BackgroundAgentStart>
  stopBackgroundAgent(path: string, agentId: string, backgroundId: string, remote?: RemoteTarget): Promise<{ stopped: boolean; output: string }>
  killTicketAgentRun(path: string, sessionId: string, remote?: RemoteTarget): Promise<AgentSessionKill>
  stopHeadlessAgentRun(runId: string): Promise<AgentSessionKill>
  agentSessionsAlive(sessionIds: string[]): Promise<TabLiveness[]>
  orchestratorAlive(title: string, agentId: string, isOnOtherMachine: boolean): Promise<TabLiveness>
  runningBackgroundAgents(path: string, agentId: string, remote?: RemoteTarget): Promise<string[]>
  onAgentRetry(callback: (notice: AgentRetryEvent) => void): () => void
  appStartedAt(): Promise<string>
  getTicketTracker(): Promise<TicketTracker>
  terminalTabsAlive(targetId: string, titles: string[], requiresListing?: boolean): Promise<TabLiveness[]>
  readProjectReadme(path: string): Promise<{ content: string | null; fileName: string | null }>
  readLaneMarkdownContext(
    kind: LaneMarkdownKind,
    projectPath: string,
    laneName: string,
    filePath: string
  ): Promise<LaneMarkdownContext | null>
  ensureLaneMarkdownFiles(projectPath: string, laneId: string): Promise<SwimLane>
  fetchProjectGithub(githubUrl: string): Promise<ProjectGithubData>
  fetchProjectGithubIssues(githubUrl: string, since?: string): Promise<GithubIssueLists>
  getMetrics(projectPaths: string[]): Promise<ProjectMetrics[]>
  fetchTicketPullRequest(githubUrl: string, branchName: string, pullRequestUrl?: string): Promise<PullRequestStatus | null>
}
