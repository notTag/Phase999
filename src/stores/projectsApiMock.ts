import { vi } from 'vitest'

import type { TicketTracker } from '@/shared/agents'
import { GITHUB_UNREACHABLE_MESSAGE, type MachineSettings, type ScanProgress, type ScriptOutcome, type ScriptRunRef, type TabLiveness } from '@/shared/projectTypes'
import type { LeavingTicket, QueuedTicket, StartQueueEntry, StartQueueJoin, StartQueueLeave, StartReport } from '@/shared/startQueue'

export const api = {
  getProjectState: vi.fn(),
  refreshProjectState: vi.fn(),
  saveProjectState: vi.fn(),
  scanProjectDirectories: vi.fn(),
  onScanProgress: vi.fn((_callback: (progress: ScanProgress) => void) => () => undefined),
  cancelScan: vi.fn(async () => undefined),
  createTicket: vi.fn(),
  updateTicket: vi.fn(),
  settleTicketWait: vi.fn(),
  claimStartRequest: vi.fn(),
  saveStartRefusal: vi.fn(),
  deleteTicket: vi.fn(),
  listQuestions: vi.fn(),
  answerQuestion: vi.fn(),
  reopenQuestion: vi.fn(),
  createLane: vi.fn(),
  updateLane: vi.fn(),
  reorderLanes: vi.fn(),
  deleteLane: vi.fn(),
  updateProject: vi.fn(),
  createProject: vi.fn(),
  autoRunLane: vi.fn(),
  fetchOrigin: vi.fn(async (): Promise<{ passingFailure?: string }> => ({})),
  joinStartQueue: vi.fn(async (_entries: StartQueueEntry[]): Promise<StartQueueJoin> => ({ joined: [], startingCount: 0 })),
  leaveStartQueue: vi.fn(async (_ticket: LeavingTicket): Promise<StartQueueLeave> => 'absent'),
  reportStart: vi.fn(async (_ticket: QueuedTicket, _outcome: StartReport) => undefined),
  openProjectIn: vi.fn(),
  listMachines: vi.fn(async (): Promise<MachineSettings> => ({ machines: [], sshConfigPath: '', configHosts: [], remoteRepoPaths: {} })),
  testMachine: vi.fn(async () => ({ ok: true, message: 'Connected.' })),
  setRemoteRepoPath: vi.fn(async (): Promise<MachineSettings> => ({ machines: [], sshConfigPath: '', configHosts: [], remoteRepoPaths: {} })),
  runTicketAgent: vi.fn(),
  activeSpaceId: vi.fn(async (): Promise<number | null> => null),
  startBackgroundAgent: vi.fn(),
  stopBackgroundAgent: vi.fn(),
  killTicketAgentRun: vi.fn(),
  agentSessionsAlive: vi.fn(async (sessionIds: string[]): Promise<TabLiveness[]> => sessionIds.map(() => 'unknown')),
  runningBackgroundAgents: vi.fn(async (): Promise<string[]> => []),
  prepareTicketWorktrees: vi.fn(),
  laneScriptRefusal: vi.fn(async (): Promise<string | null> => null),
  runLaneScript: vi.fn(),
  stopLaneScript: vi.fn(),
  scriptOutcomes: vi.fn(async (runs: ScriptRunRef[]): Promise<ScriptOutcome[]> => runs.map(() => 'gone')),
  fetchProjectGithub: vi.fn(),
  fetchProjectGithubIssues: vi.fn(),
  fetchTicketPullRequest: vi.fn(),
  appStartedAt: vi.fn(async () => '2026-01-02T12:00:00.000Z'),
  getTicketTracker: vi.fn(async (): Promise<TicketTracker> => ({ databasePath: '/tmp/x y/phase999.sqlite' })),
  terminalTabsAlive: vi.fn(),
  findTerminalTab: vi.fn(),
  closeTerminalTab: vi.fn(),
  readLaneMarkdownContext: vi.fn(),
  ensureLaneMarkdownFiles: vi.fn(),
  activateWorkflow: vi.fn(),
  addLaneFromStore: vi.fn(),
  listLaneStore: vi.fn(async () => []),
  createEmptyWorkflow: vi.fn(),
  cloneWorkflow: vi.fn(),
  setWorkflowLocked: vi.fn(),
  ensureWorkflow: vi.fn(),
  publishWorkflow: vi.fn(),
  listWorkflowStore: vi.fn(),
  workflowSummaries: vi.fn(),
  updateLeadOrchestratorSettings: vi.fn(),
  readProjectReadme: vi.fn()
}

export const offlineError = new Error(
  `Error invoking remote method 'project:fetch-github-issues': Error: ${GITHUB_UNREACHABLE_MESSAGE}`
)

vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => undefined })
