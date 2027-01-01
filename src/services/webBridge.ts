import { ATTACHMENT_INPUT_ACCEPT, assertSupportedAttachment, attachmentNameFor } from '@/shared/attachments'
import type { IpcChannel, Phase999Bridge } from '@/shared/bridgeApi'
import type { AgentRetryEvent, ScanProgress } from '@/shared/projectTypes'
import type { StartQueueEvent } from '@/shared/startQueue'

// window.phase999 for the web build: each method posts the same payload
// electron/preload.cts sends over IPC to the local server (electron/web/server.ts),
// which runs it through the same handlers. Keep the two files line for line.

// One id per page load: the server keeps a repository (and diff baseline) per
// id. Not kept across reloads on purpose: a reload re-reads state anyway, and a
// duplicated tab would share sessionStorage and so share one baseline.
const clientId = crypto.randomUUID()

const invoke = async <T>(channel: IpcChannel, payload?: unknown): Promise<T> => {
  const response = await fetch(`/api/invoke/${channel}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Client-Id': clientId },
    body: payload === undefined ? '' : JSON.stringify(payload)
  })
  // A non-JSON reply (a crash page) must still surface its status, not a SyntaxError.
  const body = (await response.json().catch(() => ({}))) as { result?: T; error?: string }
  // Same message the IPC path carries, so substring checks like
  // isGithubUnreachableError keep matching.
  if (!response.ok) throw new Error(body.error ?? `Request failed: ${response.status}`)
  return body.result as T
}

type ServerEvent = 'external-change' | 'agent-retry' | 'scan-progress' | 'start-queue'
const listeners: Record<ServerEvent, Set<(data: unknown) => void>> = {
  'external-change': new Set(),
  'agent-retry': new Set(),
  'scan-progress': new Set(),
  'start-queue': new Set()
}
const reconnectListeners = new Set<() => void>()
let events: EventSource | undefined

// Opened on first subscribe, shared by every listener. EventSource reconnects
// on its own after a server restart.
const subscribe = (event: ServerEvent, listener: (data: unknown) => void) => {
  if (!events) {
    events = new EventSource(`/api/events?client=${clientId}`)
    let hasConnected = false
    events.addEventListener('open', () => {
      if (hasConnected) for (const callback of reconnectListeners) callback()
      hasConnected = true
    })
    for (const name of Object.keys(listeners) as ServerEvent[]) {
      events.addEventListener(name, (message) => {
        const data: unknown = JSON.parse((message as MessageEvent<string>).data)
        for (const callback of listeners[name]) callback(data)
      })
    }
  }
  listeners[event].add(listener)
  return () => {
    listeners[event].delete(listener)
  }
}

// btoa takes a binary string; built in chunks so a 20 MB image doesn't overflow
// String.fromCharCode's argument limit.
const toBase64 = (bytes: Uint8Array) => {
  const CHUNK_SIZE = 0x8000
  let binary = ''
  for (let offset = 0; offset < bytes.length; offset += CHUNK_SIZE) {
    const chunk = bytes.subarray(offset, offset + CHUNK_SIZE)
    binary += String.fromCharCode(...chunk)
  }
  return btoa(binary)
}

const saveTicketImageBytes = (ticketId: string, bytes: Uint8Array, fileName: string, mimeType: string) =>
  invoke<string>('ticket-images:save-bytes', { ticketId, bytes: toBase64(bytes), fileName, mimeType })

// The browser's own file picker: it can't return paths, so files go up as bytes.
const chooseImageFiles = () =>
  new Promise<File[]>((resolve) => {
    const input = document.createElement('input')
    input.type = 'file'
    input.multiple = true
    input.accept = ATTACHMENT_INPUT_ACCEPT
    input.addEventListener('change', () => resolve([...(input.files ?? [])]))
    input.addEventListener('cancel', () => resolve([]))
    input.click()
  })

const pickTicketImages = async (ticketId: string) => {
  const files = await chooseImageFiles()
  const saves = files.map(async (file) => {
    const attachmentName = attachmentNameFor(file.name, file.type)
    assertSupportedAttachment(attachmentName, file.size)
    const bytes = new Uint8Array(await file.arrayBuffer())
    return saveTicketImageBytes(ticketId, bytes, file.name, file.type)
  })
  return Promise.all(saves)
}

export const webBridge = {
  getProjectState: () => invoke('project-state:get'),
  saveProjectState: (state) => invoke('project-state:save', state),
  refreshProjectState: () => invoke('project-state:refresh'),
  createTicket: (projectPath, ticket) => invoke('ticket:create', { projectPath, ticket }),
  updateTicket: (id, patch) => invoke('ticket:update', { id, patch }),
  settleTicketWait: (id, awaited, remaining) => invoke('ticket:settle-wait', { id, awaited, remaining }),
  claimStartRequest: (id, requestId) => invoke('ticket:claim-start-request', { id, requestId }),
  saveStartRefusal: (id, refusal) => invoke('ticket:save-start-refusal', { id, refusal }),
  deleteTicket: (id) => invoke('ticket:delete', { id }),
  listTrash: (projectPath) => invoke('trash:list', { projectPath }),
  restoreTicket: (projectPath, id) => invoke('trash:restore', { projectPath, id }),
  deleteTrashedTickets: (ids) => invoke('trash:delete', { ids }),
  listQuestions: (projectPath) => invoke('question:list', { projectPath }),
  answerQuestion: (id, answer) => invoke('question:answer', { id, answer }),
  reopenQuestion: (id) => invoke('question:reopen', { id }),
  pickTicketImages,
  saveTicketImageBytes,
  removeTicketImage: (ticketId, imagePath) => invoke('ticket-images:remove', { ticketId, imagePath }),
  copyTicketImages: (ticketId, imagePaths) => invoke('ticket-images:copy', { ticketId, imagePaths }),
  openTicketImage: (imagePath) => invoke('ticket-images:open', imagePath),
  ticketImageUrl: (imagePath) => `/api/ticket-image/${encodeURIComponent(imagePath)}`,
  createLane: (projectPath, lane) => invoke('lane:create', { projectPath, lane }),
  updateLane: (projectPath, laneId, patch, workflowId) => invoke('lane:update', { projectPath, laneId, patch, workflowId }),
  reorderLanes: (projectPath, laneIds) => invoke('lane:reorder', { projectPath, laneIds }),
  deleteLane: (projectPath, laneId) => invoke('lane:delete', { projectPath, laneId }),
  promptProposals: (projectPath) => invoke('lane:prompt-proposals', { projectPath }),
  lanePromptFolderStatus: (projectPath, laneId) => invoke('lane:prompt-folder-status', { projectPath, laneId }),
  trashLanePromptFolder: (projectPath, laneName) => invoke('lane:trash-prompt-folder', { projectPath, laneName }),
  activateWorkflow: (projectPath, workflowId) => invoke('workflow:activate', { projectPath, workflowId }),
  createEmptyWorkflow: (projectPath, name) => invoke('workflow:createEmpty', { projectPath, name }),
  cloneWorkflow: (projectPath, name) => invoke('workflow:clone', { projectPath, name }),
  workflowSummaries: (projectPath) => invoke('workflow:summaries', { projectPath }),
  listLaneStore: () => invoke('lane-store:list'),
  publishLane: (projectPath, laneId) => invoke('lane-store:publish', { projectPath, laneId }),
  deleteLaneStoreEntry: (entryId) => invoke('lane-store:delete', { entryId }),
  laneStoreHistory: (entryId) => invoke('lane-store:history', { entryId }),
  restoreLaneStoreVersion: (projectPath, entryId, versionId) => invoke('lane-store:restore', { projectPath, entryId, versionId }),
  getLaneUpdate: (projectPath, laneId) => invoke('lane-store:get-update', { projectPath, laneId }),
  addLaneFromStore: (projectPath, entryId, versionId) => invoke('lane-store:add', { projectPath, entryId, versionId }),
  listWorkflowStore: () => invoke('workflow-store:list'),
  publishWorkflow: (projectPath, workflowId, mode) => invoke('workflow-store:publish', { projectPath, workflowId, mode }),
  deleteWorkflowStoreEntry: (entryId) => invoke('workflow-store:delete', { entryId }),
  addWorkflowFromStore: (projectPath, entryId, versionId) => invoke('workflow-store:add', { projectPath, entryId, versionId }),
  listWorkflowStoreHistory: (entryId) => invoke('workflow-store:history', { entryId }),
  restoreWorkflowStoreVersion: (projectPath, workflowId, versionId) =>
    invoke('workflow-store:restore', { projectPath, workflowId, versionId }),
  getWorkflowUpdate: (projectPath, workflowId) => invoke('workflow-store:get-update', { projectPath, workflowId }),
  deleteWorkflow: (projectPath, workflowId) => invoke('workflow:delete', { projectPath, workflowId }),
  ensureWorkflow: (projectPath) => invoke('workflow:ensure', { projectPath }),
  setDefaultWorkflow: (projectPath, workflowId) => invoke('workflow:setDefault', { projectPath, workflowId }),
  setWorkflowLocked: (projectPath, workflowId, locked) => invoke('workflow:setLocked', { projectPath, workflowId, locked }),
  setGlobalRules: (projectPath, kind, rules) => invoke('project:set-global-rules', { projectPath, kind, rules }),
  setStandingAnswers: (projectPath, answers) => invoke('project:set-standing-answers', { projectPath, answers }),
  setVariables: (projectPath, variables) => invoke('project:set-variables', { projectPath, variables }),
  setLeadOrchestratorPrompt: (projectPath, prompt) => invoke('project:set-lead-orchestrator-prompt', { projectPath, prompt }),
  updateLeadOrchestratorSettings: (projectPath, patch) =>
    invoke('project:update-lead-orchestrator-settings', { projectPath, patch }),
  renameWorkflow: (projectPath, workflowId, name) => invoke('workflow:rename', { projectPath, workflowId, name }),
  updateProject: (path, patch) => invoke('project:update', { path, patch }),
  onExternalChange: (callback) => subscribe('external-change', () => callback()),
  scanProjectDirectories: (scanDirectories, hiddenPaths, thirdPartyPaths) =>
    invoke('projects:scan', { scanDirectories, hiddenPaths, thirdPartyPaths }),
  onScanProgress: (callback) => subscribe('scan-progress', (progress) => callback(progress as ScanProgress)),
  cancelScan: () => invoke('projects:scan-cancel'),
  pickScanDirectory: () => invoke('dialog:pick-scan-directory'),
  createProject: (request) => invoke('project:create', request),
  openProjectIn: (projectPath, targetId, command, title, remote) =>
    invoke('project:open-in', { projectPath, targetId, command, title, ...remote }),
  autoRunLane: (
    projectPath,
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
  ) =>
    invoke('lane:auto-run', {
      projectPath,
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
    }),
  fetchOrigin: (projectPath) => invoke('lane:fetch-origin', { projectPath }),
  joinStartQueue: (entries) => invoke('start-queue:join', { entries }),
  leaveStartQueue: (ticket) => invoke('start-queue:leave', ticket),
  reportStart: (ticket, outcome) => invoke('start-queue:report', { ...ticket, outcome }),
  onReconnect: (callback) => {
    reconnectListeners.add(callback)
    return () => {
      reconnectListeners.delete(callback)
    }
  },
  listStartQueue: () => invoke('start-queue:list'),
  onStartQueueEvent: (callback) => subscribe('start-queue', (event) => callback(event as StartQueueEvent)),
  laneScriptRefusal: (projectPath, laneId, sections) => invoke('lane:script-refusal', { projectPath, laneId, sections }),
  runLaneScript: (projectPath, request) => invoke('script:run', { projectPath, ...request }),
  stopLaneScript: (runId) => invoke('script:stop', { runId }),
  scriptOutcomes: (runs) => invoke('script:outcomes', { runs }),
  listMachines: () => invoke('machines:list'),
  saveMachine: (machine) => invoke('machines:save', machine),
  removeMachine: (machineId) => invoke('machines:remove', machineId),
  setSshConfigPath: (configPath) => invoke('machines:set-config', configPath),
  setRemoteRepoPath: (projectPath, machineRef, remotePath) =>
    invoke('machines:set-remote-path', { projectPath, machineRef, remotePath }),
  testMachine: (machineRef) => invoke('machines:test', machineRef),
  prepareTicketWorktrees: (projectPath, tickets, remote, isFetched) =>
    invoke('lane:prepare-worktrees', { projectPath, tickets, ...remote, isFetched }),
  runTicketAgent: (projectPath, agentId, prompt, model, sessionId, cwd, remote, sessionName, runId) =>
    invoke('ticket:run-agent', { projectPath, agentId, prompt, model, sessionId, runId, sessionName, cwd, ...remote }),
  startBackgroundAgent: (projectPath, launch, remote) => invoke('agent:start-background', { projectPath, ...launch, ...remote }),
  stopBackgroundAgent: (projectPath, agentId, backgroundId, remote) =>
    invoke('agent:stop-background', { projectPath, agentId, backgroundId, ...remote }),
  killTicketAgentRun: (projectPath, sessionId, remote) => invoke('agent:kill-ticket-run', { projectPath, sessionId, ...remote }),
  stopHeadlessAgentRun: (runId) => invoke('agent:stop-headless-run', { runId }),
  agentSessionsAlive: (sessionIds) => invoke('agent:sessions-alive', { sessionIds }),
  orchestratorAlive: (title, agentId, isOnOtherMachine) => invoke('agent:orchestrator-alive', { title, agentId, isOnOtherMachine }),
  runningBackgroundAgents: (projectPath, agentId, remote) => invoke('agent:running-background', { projectPath, agentId, ...remote }),
  onAgentRetry: (callback) => subscribe('agent-retry', (notice) => callback(notice as AgentRetryEvent)),
  appStartedAt: () => invoke('app:started-at'),
  getTicketTracker: () => invoke('app:ticket-tracker'),
  terminalTabsAlive: (targetId, titles, requiresListing) => invoke('terminal:tabs-alive', { targetId, titles, requiresListing }),
  readProjectReadme: (projectPath) => invoke('project:read-readme', projectPath),
  readLaneMarkdownContext: (kind, projectPath, laneName, filePath) =>
    invoke('lane:read-markdown-context', { kind, projectPath, laneName, filePath }),
  ensureLaneMarkdownFiles: (projectPath, laneId) => invoke('lane:ensure-markdown-files', { projectPath, laneId }),
  fetchProjectGithub: (githubUrl) => invoke('project:fetch-github', githubUrl),
  getMetrics: (projectPaths) => invoke('metrics:get', { projectPaths }),
  fetchProjectGithubIssues: (githubUrl, since) => invoke('project:fetch-github-issues', { githubUrl, since }),
  fetchTicketPullRequest: (githubUrl, branchName, pullRequestUrl) =>
    invoke('ticket:fetch-pull-request', { githubUrl, branchName, pullRequestUrl })
} satisfies Phase999Bridge
