/**
 * Request handling for every channel in IPC_CHANNELS, shared by the two
 * transports: Electron IPC (main.ts) and the local web server (web/server.ts).
 * Each transport authenticates the caller first (trusted sender frame / origin
 * guard), then hands the payload here. Nothing in this file imports Electron;
 * the few platform pieces arrive through HandlerDependencies.
 */
import { randomUUID } from 'node:crypto'
import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs'
import path from 'node:path'

import {
  defaultLaneFolderPath,
  readLaneMarkdownContext,
  resolveAgentMarkdownPath
} from './agentMarkdown.js'
import { killHeadlessRun, runAgentHeadlessWithRetry, stopHeadlessAgentRun } from './agentRun.js'
import { killAgentSession, localProcessHost, remoteProcessHost, orchestratorLiveness, sessionLiveness, sessionPids } from './agentSessionKill.js'
import { isBackgroundId, runningBackgroundIds, startBackgroundAgent, stopBackgroundAgent } from './backgroundAgent.js'
import { parseGithubRepo, resolveGithubToken } from './github.js'
import {
  checkedLaneScript,
  headlessScriptOutcome,
  laneScriptRefusal,
  orchestratorScriptEnvironment,
  runHeadlessScript,
  scriptShellCommand,
  stopHeadlessScript,
  ticketScriptEnvironment
} from './laneScripts.js'
import { readPromptProposals } from './promptProposals.js'
import { loadFolderLanes, promptFolderStatus, trashPromptFolder, type FolderLanes, type TrashItem } from './lanePromptFolder.js'
import { createGithubRequest } from './githubRequest.js'
import { findTicketPullRequest } from './ticketPullRequest.js'
import {
  LANE_PATCH_KEYS,
  TICKET_PATCH_KEYS,
  invalidPatchError,
  isAutoRunTicketLaunch,
  isHeadlessScriptRequest,
  isLaneScriptLaunch,
  isLaneSectionList,
  isLeadOrchestratorSettingsPatch,
  isNewProjectRequest,
  isProjectPatch,
  isQueuedTicket,
  isScriptRunRefList,
  isStartQueueEntryList,
  isStartReport,
  isPhase999State,
  isStringArray,
  isSwimLane,
  isTicket,
  isTicketWorktreeRequest,
  patchRejection
} from './ipcValidators.js'
import {
  groupTabsByTitle,
  openGhosttyWithCommands,
  openItermWithCommands,
  openTerminalWithCommands,
  openUri,
  openWithApp,
  run
} from './launchers.js'
import { firstCommitDay, metricWindows, prCounts, pullRequestTimestamps, runningAgentsByProject } from './metrics.js'
import { createProject } from './newProject.js'
import { openProjectIn, type CommandRunner } from './openIn.js'
import { DEFAULT_AGENT_START_LIMIT } from '../src/shared/launchSettings.js'
import { TERMINAL_TARGETS } from '../src/shared/openInTargets.js'
import {
  defaultConfigHostLister,
  readMachineSettings,
  removeMachine,
  resolveMachine,
  resolveRemoteRun,
  saveMachine,
  setRemoteRepoPath,
  setSshConfigPath,
  type ConfigHostLister
} from './machines.js'
import {
  assertReachable,
  prepareRemoteRun,
  remoteRunDirectory,
  remoteTab,
  sshCommand,
  sshTabCommand,
  testConnection
} from './sshHosts.js'
import { scanProjectDirectories } from './scanner/projectScanner.js'
import {
  clearExitMarkers,
  commandMarkingExit,
  markedExitCode,
  markerNameOf,
  scriptMarkingExitCode,
  withExitMarkers
} from './tabExitMarkers.js'
import type {
  CopiedPromptPaths,
  CopyLanePrompts,
  LanePrompts,
  WorkflowPromptFiles
} from './storage/stateRepository.js'
import type { StateStorage } from './storage/storage.js'
import { closeEndedTab, endAndCloseTab, findTab } from './terminalTabClose.js'
import {
  WARP_LAUNCH_CONFIG_PREFIX,
  WARP_TAB_CONFIG_PREFIX,
  WARP_WINDOW_COUNT_ARGS,
  appRunningOsascriptArgs,
  focusTabOsascriptArgs,
  orchestratorTab,
  missingTitleMeansGone,
  tabLiveness,
  tabTitlesOsascriptArgs,
  usableTabTitle,
  warpLaunchConfigYaml,
  warpTabConfigToml
} from './terminalLaunch.js'
import { canFailurePass } from './passingFailure.js'
import { createStartQueue } from './startQueue.js'
import { fetchForWorktrees, isWorktreeOf, localRunner, prepareTicketWorktrees, readOriginUrl } from './ticketWorktree.js'
import {
  copyTicketImages,
  removeTicketImage,
  removeTicketImages,
  resolveAttachmentPath,
  saveTicketImageBytes
} from './ticketImages.js'
import type { TicketTracker } from '../src/shared/agents.js'
import type { IpcChannel } from '../src/shared/bridgeApi.js'
import {
  buildReportData,
  isReportDay,
  localDay,
  reportCsv,
  reportFileName,
  reportHtml,
  reportRange,
  type PullRequestTimestamps,
  type ReportFormat,
  type ReportRange,
  type ReportRequest,
  type ReportResult
} from '../src/shared/metricsReport.js'
import { toPlainJson } from '../src/shared/plainJson.js'
import type { StartQueueEntry, StartQueueEvent } from '../src/shared/startQueue.js'
import {
  AGENT_PROMPT_FILE_NAME,
  ORCHESTRATOR_PROMPT_FILE_NAME,
  agentResumeWords,
  agentSessionNameWords,
  agentSessionWords,
  availableAgents,
  canRunInBackground,
  homeRelativeRemotePath,
  isAppWrittenAgentCopy,
  isAppWrittenOrchestratorCopy,
  groupSessionTabs,
  isRemoteMachine,
  isSessionWindowChoice,
  LOCAL_MACHINE,
  isStartRefusal,
  isTicketNumberList,
  isUuid,
  needsOwnWindows,
  orchestratorTabTitle,
  sessionWindowsFor,
  shellQuote,
  toPullRequestStatus,
  type Agent,
  type AgentRetryEvent,
  type AutoRunTicketLaunch,
  type LaneSection,
  type ScriptOutcome,
  type ScriptRunRef,
  type Ticket,
  type SessionWindowGroup,
  type TabClose,
  type TabFind,
  type TabFocusResult,
  type TerminalTab,
  type SwimLane,
  type TicketWritePatch,
  type LaneWritePatch,
  type ScanProgress,
  type LaneMarkdownKind,
  type WorkflowAction,
  type Phase999State,
  isPublishMode,
  laneFolderName,
  workflowBlockedTitle
} from '../src/shared/projectTypes.js'
import { withLaneIdsReplaced, type LaneIdMap } from '../src/shared/laneIds.js'

const realPathOrSelf = (directory: string) => {
  try {
    return realpathSync(directory)
  } catch {
    return directory
  }
}

const realPathOfNewFile = (filePath: string): string => {
  if (existsSync(filePath)) return realpathSync(filePath)
  const isBrokenLink = lstatSync(filePath, { throwIfNoEntry: false }) !== undefined
  if (isBrokenLink) throw new Error(`${filePath} is a broken link.`)
  return path.join(realPathOfNewFile(path.dirname(filePath)), path.basename(filePath))
}

export const APP_NAME = 'Phase999'

// ponytail: slow fixed poll for writes from other processes (a second app
// instance, the sqlite3 CLI, another browser tab). The renderer also refreshes
// on window focus and when a ticket field gains focus, so this only covers the
// idle case.
export const EXTERNAL_CHANGE_POLL_MS = 10_000

export interface HandlerDependencies {
  homeDirectory: string
  attachmentsRoot: string
  // Runs recorded as running before this moment belong to a process that is gone.
  startedAt: string
  ticketTracker: () => TicketTracker
  scriptDatabasePath?: string
  tabExitMarkerDirectory: string
  // Absolute path of the chosen folder, or null when the user cancels.
  pickDirectory: (caller: CallContext) => Promise<string | null>
  writeClipboard: (text: string) => void | Promise<void>
  // Opens a file or folder in its default app: Open In on non-mac, and ticket
  // images. Resolves to an error message, empty on success (shell.openPath's shape).
  openPath: (targetPath: string) => Promise<string>
  trashItem: TrashItem
  listSshConfigHosts?: ConfigHostLister
  commandRunners?: Record<string, TerminalCommandRunner>
  keepCallerWindowInFront?: <T>(caller: CallContext, launch: () => Promise<T>) => Promise<T>
  pickSavePath?: (defaultName: string, format: ReportFormat, caller: CallContext) => Promise<string | null>
  renderPdf?: (html: string) => Promise<Uint8Array>
  agentStartLimit?: () => number
  onAgentStartLimitChange?: (listener: () => void) => void
}

type TerminalCommandRunner = (
  projectPath: string,
  groups: SessionWindowGroup[],
  joinsFocusedWindow: boolean
) => Promise<unknown>

export interface CallContext {
  repository: StateStorage
  onAgentRetry: (notice: AgentRetryEvent) => void
  onScanProgress: (progress: ScanProgress) => void
  onStartQueueEvent: (event: StartQueueEvent) => void
  // Runs the listener when the caller's page reloads or closes; returns an unsubscribe.
  onPageGone: (listener: () => void) => () => void
}

export type IpcHandler = (payload: unknown, context: CallContext) => unknown

export const normalizePath = (value: string) => path.resolve(value).split(path.sep).join(path.posix.sep)

const WARP_CONFIG_LIFETIME_MS = 60_000

const TAB_START_MS = 30_000

const requestGithub = createGithubRequest(fetch, resolveGithubToken, APP_NAME)

const isOptionalReportDay = (value: unknown): value is string | undefined => value === undefined || isReportDay(value)

const parseReportRequest = (payload: unknown): ReportRequest => {
  const { projectPath, format, start, end } = (payload ?? {}) as Record<string, unknown>
  if (typeof projectPath !== 'string') throw new Error('Invalid project path.')
  if (format !== 'csv' && format !== 'pdf') throw new Error('Invalid report format.')
  if (!isOptionalReportDay(start) || !isOptionalReportDay(end)) throw new Error('Invalid report date.')
  if (start && end && start > end) throw new Error('Report start date is after its end date.')
  return { projectPath, format, start, end }
}

type ReportPullRequests = { pullRequests: PullRequestTimestamps } | { pullRequests?: undefined; unavailableReason: string }

const reportPullRequests = async (githubUrl: string | undefined, range: ReportRange): Promise<ReportPullRequests> => {
  if (!githubUrl) return { unavailableReason: 'No GitHub repo' }
  if (!range.start) return { pullRequests: { openedAt: [], mergedAt: [] } }
  try {
    const { owner, repo } = parseGithubRepo(githubUrl)
    const pullRequests = await pullRequestTimestamps(owner, repo, range.start, range.end, requestGithub)
    return { pullRequests }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    return { unavailableReason: message || 'PR fetch failed' }
  }
}

const isInsideAny = (target: string, parents: string[]) =>
  parents.some((parent) => target === parent || target.startsWith(`${parent}/`))

const scanDirectoriesOf = async (repository: StateStorage) => {
  const scanDirectories = await repository.scanDirectories()
  return scanDirectories.map(normalizePath)
}

export const assertScannedProjectPath = async (repository: StateStorage, projectPath: string) => {
  const normalized = normalizePath(projectPath)
  if (!isInsideAny(normalized, await scanDirectoriesOf(repository))) {
    throw new Error('Project path is outside configured scan directories.')
  }
  return normalized
}

const PROMPT_FILE_LABELS: Record<LaneMarkdownKind, string> = { agent: 'Agent', orchestrator: 'Agent Orchestrator' }

const PROMPT_FILE_NAMES: Record<LaneMarkdownKind, string> = {
  agent: AGENT_PROMPT_FILE_NAME,
  orchestrator: ORCHESTRATOR_PROMPT_FILE_NAME
}

const PROMPT_KINDS: LaneMarkdownKind[] = ['agent', 'orchestrator']

const errorCodeOf = (error: unknown) => (error as NodeJS.ErrnoException).code ?? String(error)

const promptFilePathOf = (lane: SwimLane, kind: LaneMarkdownKind) =>
  kind === 'agent' ? lane.agentFilePath : (lane.orchestratorFilePath ?? '')

const readLanePrompt = (
  scanDirectories: string[],
  projectPath: string,
  lane: SwimLane,
  kind: LaneMarkdownKind,
  action: 'publish' | 'clone' = 'publish'
): string => {
  const unshareable = (problem: string) => new Error(`Can't ${action} "${lane.name}": ${problem}`)
  let promptPath: string
  try {
    promptPath = resolveAgentMarkdownPath({ kind, projectPath, laneName: lane.name, filePath: promptFilePathOf(lane, kind) })
  } catch (error) {
    throw unshareable(error instanceof Error ? error.message : String(error))
  }
  if (!isInsideAny(promptPath, scanDirectories)) {
    throw unshareable(`its ${PROMPT_FILE_LABELS[kind]} markdown file is outside the scan directories (${promptPath}).`)
  }
  if (!existsSync(promptPath)) return ''
  const realScanDirectories = scanDirectories.map(realPathOrSelf)
  if (!isInsideAny(realPathOrSelf(promptPath), realScanDirectories)) {
    throw unshareable(`its ${PROMPT_FILE_LABELS[kind]} markdown file links outside the scan directories (${promptPath}).`)
  }
  try {
    return readFileSync(promptPath, 'utf8')
  } catch (error) {
    throw unshareable(`couldn't read ${promptPath} (${errorCodeOf(error)}).`)
  }
}

const readLanePrompts = (scanDirectories: string[], projectPath: string, lane: SwimLane, failWhenUnshareable = false): LanePrompts => {
  const readMarkdown = (kind: LaneMarkdownKind) => {
    try {
      return readLanePrompt(scanDirectories, projectPath, lane, kind)
    } catch (error) {
      if (failWhenUnshareable) throw error
      return ''
    }
  }
  return { agent: readMarkdown('agent'), orchestrator: readMarkdown('orchestrator') }
}

const wasDroppedByPreVerbatimPublish = (kind: LaneMarkdownKind, prompt: string, lane: SwimLane) =>
  kind === 'orchestrator' ? isAppWrittenOrchestratorCopy(prompt) : isAppWrittenAgentCopy(prompt, lane)

const publishPromptFiles = async (repository: StateStorage, projectPath: string): Promise<Pick<WorkflowPromptFiles, 'read'>> => {
  const scanDirectories = await scanDirectoriesOf(repository)
  const readPublishable = (lane: SwimLane): [string, LanePrompts] => [lane.id, readLanePrompts(scanDirectories, projectPath, lane, true)]
  return { read: (lanes) => Object.fromEntries(lanes.map(readPublishable)) }
}

const freePromptCopyFolder = (
  folderLanes: FolderLanes,
  projectPath: string,
  laneName: string,
  workflowName: string,
  reservedFolderNames = new Set<string>()
) => {
  const isTaken = (folderName: string) => {
    if (reservedFolderNames.has(folderName.toLowerCase())) return true
    const { exists, sharedWith } = promptFolderStatus(folderLanes, projectPath, folderName)
    return exists || sharedWith !== undefined
  }
  const baseName = `${laneFolderName(laneName)}-${laneFolderName(workflowName)}`
  let folderName = baseName
  for (let suffix = 2; isTaken(folderName); suffix++) folderName = `${baseName}-${suffix}`
  reservedFolderNames.add(folderName.toLowerCase())
  return defaultLaneFolderPath(projectPath, folderName)
}

type SharedPrompts = 'overwrite-shared' | 'keep-shared' | 'separate-shared'

const workflowPromptFiles = async (repository: StateStorage, projectPath: string, sharedPrompts: SharedPrompts) => {
  const scanDirectories = await scanDirectoriesOf(repository)
  const realScanDirectories = scanDirectories.map(realPathOrSelf)
  const folderLanes = await loadFolderLanes(repository, projectPath)
  const reservedFolderNames = new Set<string>()
  const contentBeforeWrite = new Map<string, string | null>()
  const createdFolders: string[] = []

  const promptPathOf = (lane: SwimLane, kind: LaneMarkdownKind) =>
    resolveAgentMarkdownPath({ kind, projectPath, laneName: lane.name, filePath: promptFilePathOf(lane, kind) })

  const assertStaysInsideScanDirectories = (promptPath: string) => {
    if (isInsideAny(realPathOfNewFile(promptPath), realScanDirectories)) return
    throw new Error(`Prompt file links outside the scan directories (${promptPath}).`)
  }

  const usesPromptPath = (lanes: SwimLane[], promptPath: string) =>
    lanes.some((lane) =>
      PROMPT_KINDS.some((kind) => {
        try {
          return promptPathOf(lane, kind).toLowerCase() === promptPath.toLowerCase()
        } catch {
          return false
        }
      })
    )

  const isUsedByAnotherWorkflow = (promptPath: string, replacedLanes: SwimLane[]) => {
    const lanesByWorkflow = [folderLanes.liveLanes, ...folderLanes.inactiveWorkflows.map(({ lanes }) => lanes)]
    const workflowsUsingPrompt = lanesByWorkflow.filter((lanes) => usesPromptPath(lanes, promptPath))
    const ownUses = usesPromptPath(replacedLanes, promptPath) ? 1 : 0
    return workflowsUsingPrompt.length > ownUses
  }

  const wouldChangePrompt = (lane: SwimLane, kind: LaneMarkdownKind, content: string) => {
    const currentPrompt = readLanePrompts(scanDirectories, projectPath, lane)[kind]
    if (currentPrompt === content) return false
    return content !== '' || !wasDroppedByPreVerbatimPublish(kind, currentPrompt, lane)
  }

  const writePrompt = (lane: SwimLane, kind: LaneMarkdownKind, content: string) => {
    const promptPath = promptPathOf(lane, kind)
    if (!wouldChangePrompt(lane, kind, content)) return
    assertStaysInsideScanDirectories(promptPath)
    const existingContent = existsSync(promptPath) ? readFileSync(promptPath, 'utf8') : null
    if (!contentBeforeWrite.has(promptPath)) contentBeforeWrite.set(promptPath, existingContent)
    const createdFolder = mkdirSync(path.dirname(promptPath), { recursive: true })
    if (createdFolder) createdFolders.push(createdFolder)
    writeFileSync(promptPath, content, 'utf8')
  }

  const wouldReplaceExistingPrompt = (lane: SwimLane, kind: LaneMarkdownKind, content: string) => {
    if (!existsSync(promptPathOf(lane, kind))) return false
    let currentPrompt: string
    try {
      currentPrompt = readLanePrompt(scanDirectories, projectPath, lane, kind)
    } catch {
      return true
    }
    if (!currentPrompt.trim() || currentPrompt === content) return false
    if (content === '' && wasDroppedByPreVerbatimPublish(kind, currentPrompt, lane)) return false
    const isReplaceableCopy = kind === 'agent' && isAppWrittenAgentCopy(currentPrompt, lane)
    return !isReplaceableCopy
  }

  const writeToSeparateFolder = (lane: SwimLane, prompts: LanePrompts, workflowName: string): CopiedPromptPaths => {
    const folderPath = freePromptCopyFolder(folderLanes, projectPath, lane.name, workflowName, reservedFolderNames)
    const separatePathOf = (kind: LaneMarkdownKind) => path.join(folderPath, PROMPT_FILE_NAMES[kind])
    const kindsWithText = PROMPT_KINDS.filter((kind) => prompts[kind] !== '')
    for (const kind of kindsWithText) assertStaysInsideScanDirectories(separatePathOf(kind))
    if (kindsWithText.length > 0) {
      const createdFolder = mkdirSync(folderPath, { recursive: true })
      if (createdFolder) createdFolders.push(createdFolder)
    }
    for (const kind of kindsWithText) writeFileSync(separatePathOf(kind), prompts[kind], 'utf8')
    return { agentFilePath: separatePathOf('agent'), orchestratorFilePath: separatePathOf('orchestrator') }
  }

  const writePrompts: WorkflowPromptFiles['write'] = (lanes, prompts, replacedLanes, workflowName) => {
    const publishedPromptsOf = (lane: SwimLane): LanePrompts => prompts[lane.id] ?? { agent: '', orchestrator: '' }
    const replacedLaneById = new Map(replacedLanes.map((lane) => [lane.id, lane]))
    const ownsPrompt = (lane: SwimLane, kind: LaneMarkdownKind) => {
      const replacedLane = replacedLaneById.get(lane.id)
      return replacedLane !== undefined && promptPathOf(replacedLane, kind) === promptPathOf(lane, kind)
    }

    const claimedContentByPath = new Map<string, string>()
    const claimPrompt = (lane: SwimLane, kind: LaneMarkdownKind) => {
      const promptPath = promptPathOf(lane, kind)
      if (!claimedContentByPath.has(promptPath)) claimedContentByPath.set(promptPath, publishedPromptsOf(lane)[kind])
    }
    const clashes = (lane: SwimLane, kind: LaneMarkdownKind) => {
      const content = publishedPromptsOf(lane)[kind]
      const promptPath = promptPathOf(lane, kind)
      const isShared = sharedPrompts !== 'overwrite-shared' && isUsedByAnotherWorkflow(promptPath, replacedLanes)
      if (isShared && (sharedPrompts === 'separate-shared' || wouldChangePrompt(lane, kind, content))) return true
      const claimedContent = claimedContentByPath.get(promptPath)
      if (claimedContent !== undefined) return claimedContent !== content
      return wouldReplaceExistingPrompt(lane, kind, content)
    }

    for (const lane of lanes) {
      const ownedKinds = PROMPT_KINDS.filter((kind) => ownsPrompt(lane, kind))
      for (const kind of ownedKinds) claimPrompt(lane, kind)
    }

    const separatePaths: Record<string, CopiedPromptPaths> = {}
    for (const lane of lanes) {
      const promptPaths = PROMPT_KINDS.map((kind) => promptPathOf(lane, kind))
      const areInsideScanDirectories = promptPaths.every((promptPath) => isInsideAny(promptPath, scanDirectories))
      if (!areInsideScanDirectories) throw new Error('Prompt file is outside configured scan directories.')
      const publishedPrompts = publishedPromptsOf(lane)
      const needsSeparateFolder = PROMPT_KINDS.some((kind) => clashes(lane, kind))
      if (needsSeparateFolder) {
        separatePaths[lane.id] = writeToSeparateFolder(lane, publishedPrompts, workflowName)
        continue
      }
      for (const kind of PROMPT_KINDS) {
        claimPrompt(lane, kind)
        writePrompt(lane, kind, publishedPrompts[kind])
      }
    }
    return separatePaths
  }

  const readPrompts = (lanes: SwimLane[]) => {
    const promptsByLane = lanes.map((lane): [string, LanePrompts] => [lane.id, readLanePrompts(scanDirectories, projectPath, lane)])
    return Object.fromEntries(promptsByLane)
  }

  const keepWritten = () => {
    contentBeforeWrite.clear()
    createdFolders.length = 0
  }

  const promptFiles: WorkflowPromptFiles = { read: readPrompts, write: writePrompts, keepWritten }

  const restore = () => {
    for (const [promptPath, previousContent] of contentBeforeWrite) {
      if (previousContent === null) {
        rmSync(promptPath, { force: true })
        continue
      }
      const currentContent = existsSync(promptPath) ? readFileSync(promptPath, 'utf8') : null
      if (currentContent !== previousContent) writeFileSync(promptPath, previousContent, 'utf8')
    }
    for (const folder of createdFolders) rmSync(folder, { recursive: true, force: true })
  }

  return { promptFiles, restore }
}

const withPromptFiles = async <Result>(
  repository: StateStorage,
  projectPath: string,
  apply: (promptFiles: WorkflowPromptFiles) => Promise<Result>,
  sharedPrompts: SharedPrompts = 'overwrite-shared'
): Promise<Result> => {
  const { promptFiles, restore } = await workflowPromptFiles(repository, projectPath, sharedPrompts)
  try {
    return await apply(promptFiles)
  } catch (error) {
    restore()
    throw error
  }
}

const lanePromptCopier = async (repository: StateStorage, projectPath: string) => {
  const scanDirectories = await scanDirectoriesOf(repository)
  const folderLanes = await loadFolderLanes(repository, projectPath)
  const createdFolders: string[] = []

  const readCopyable = (lane: SwimLane, kind: LaneMarkdownKind) => readLanePrompt(scanDirectories, projectPath, lane, kind, 'clone')

  const copyPrompt = (kind: LaneMarkdownKind, prompt: string, folderPath: string, clonedIds: LaneIdMap) => {
    const copyPath = path.join(folderPath, PROMPT_FILE_NAMES[kind])
    if (prompt) writeFileSync(copyPath, withLaneIdsReplaced(prompt, clonedIds), 'utf8')
    return copyPath
  }

  const copyLane = (lane: SwimLane, workflowName: string, clonedIds: LaneIdMap): CopiedPromptPaths | undefined => {
    const agentPrompt = readCopyable(lane, 'agent')
    const orchestratorPrompt = readCopyable(lane, 'orchestrator')
    if (!agentPrompt && !orchestratorPrompt) return undefined
    const folderPath = freePromptCopyFolder(folderLanes, projectPath, lane.name, workflowName)
    const createdFolder = mkdirSync(folderPath, { recursive: true })
    if (createdFolder) createdFolders.push(createdFolder)
    return {
      agentFilePath: copyPrompt('agent', agentPrompt, folderPath, clonedIds),
      orchestratorFilePath: copyPrompt('orchestrator', orchestratorPrompt, folderPath, clonedIds)
    }
  }

  const copyPrompts: CopyLanePrompts = (lanes, workflowName, clonedIds) => {
    const copies = lanes.map((lane): [string, CopiedPromptPaths | undefined] => [lane.id, copyLane(lane, workflowName, clonedIds)])
    const copiedLanes = copies.filter((copy): copy is [string, CopiedPromptPaths] => copy[1] !== undefined)
    return Object.fromEntries(copiedLanes)
  }

  const removeCopies = () => {
    for (const folder of createdFolders) rmSync(folder, { recursive: true, force: true })
  }

  const keepCopies = () => {
    createdFolders.length = 0
  }

  return { copyPrompts, keepCopies, removeCopies }
}

const updateEach = async (ids: string[], update: (id: string) => Promise<unknown>) => {
  for (const id of ids) {
    try {
      await update(id)
    } catch {
      continue
    }
  }
}

const reachableProjects = async (repository: StateStorage, projectPaths: string[]) => {
  const scanDirectories = await scanDirectoriesOf(repository)
  return projectPaths.filter((projectPath) => isInsideAny(projectPath, scanDirectories) && existsSync(projectPath))
}

const withoutRunningAgents = async (projectPaths: string[]) => {
  if (projectPaths.length === 0) return []
  const runningAgents = await runningAgentsByProject(projectPaths).catch(() => undefined)
  if (!runningAgents) return []
  return projectPaths.filter((projectPath) => !runningAgents[projectPath])
}

const pullEachWorkflowUpdate = async (repository: StateStorage, projectPath: string) => {
  const workflowIds = await repository.outdatedLinkedWorkflowIds(projectPath)
  await updateEach(workflowIds, (workflowId) => {
    const pullUpdate = (promptFiles: WorkflowPromptFiles) => repository.pullWorkflowUpdate(projectPath, workflowId, promptFiles)
    return withPromptFiles(repository, projectPath, pullUpdate, 'keep-shared')
  })
  const lockedWorkflowIds = await repository.outdatedLockedWorkflowIds(projectPath)
  await updateEach(lockedWorkflowIds, (workflowId) => {
    const cloneLocked = (promptFiles: WorkflowPromptFiles) => repository.cloneLockedWorkflow(projectPath, workflowId, promptFiles)
    return withPromptFiles(repository, projectPath, cloneLocked, 'separate-shared')
  })
}

const pullEachLaneUpdate = async (repository: StateStorage, projectPath: string) => {
  const laneIds = await repository.outdatedLinkedLaneIds(projectPath)
  await updateEach(laneIds, (laneId) =>
    withPromptFiles(repository, projectPath, (promptFiles) => repository.pullLaneUpdate(projectPath, laneId, promptFiles))
  )
}

const pullSharedWorkflowUpdates = async (repository: StateStorage, projectPaths: string[]) => {
  const reachablePaths = await reachableProjects(repository, projectPaths)
  await updateEach(reachablePaths, (projectPath) => pullEachWorkflowUpdate(repository, projectPath))
}

const pullSharedLaneUpdates = async (repository: StateStorage, projectPaths: string[]) => {
  const reachablePaths = await reachableProjects(repository, projectPaths)
  const idlePaths = await withoutRunningAgents(reachablePaths)
  await updateEach(idlePaths, (projectPath) => pullEachLaneUpdate(repository, projectPath))
}

const stateAfterUpdatingLinkedCopies = async (repository: StateStorage, savedState: Phase999State) => {
  try {
    await pullSharedWorkflowUpdates(repository, await repository.boardsWithWorkflowUpdates())
    return await repository.getState()
  } catch {
    return savedState
  }
}

const assertNoAgentsRunning = async (projectPath: string, action: WorkflowAction) => {
  const runningAgents = await runningAgentsByProject([projectPath])
  if (runningAgents[projectPath]) throw new Error(workflowBlockedTitle(action, []))
}

const withDefaultLaneMarkdownPaths = async (repository: StateStorage, projectPath: string, lane: SwimLane): Promise<SwimLane> => {
  if (!existsSync(projectPath) || (await repository.isActiveWorkflowLocked(projectPath))) return lane
  const laneFolder = { projectPath, laneName: lane.name, filePath: '' }
  const patch: LaneWritePatch = {}
  if (!lane.agentFilePath.trim()) {
    patch.agentFilePath = resolveAgentMarkdownPath({ ...laneFolder, kind: 'agent' })
  }
  if (!lane.orchestratorFilePath?.trim()) {
    patch.orchestratorFilePath = resolveAgentMarkdownPath({ ...laneFolder, kind: 'orchestrator' })
  }
  const hasMissingPaths = Object.keys(patch).length > 0
  return hasMissingPaths ? repository.updateSwimLane(projectPath, lane.id, patch) : lane
}

const SESSION_NAME_MAX_LENGTH = 200

const isSessionName = (value: unknown): value is string =>
  typeof value === 'string' && value.trim() !== '' && value.length <= SESSION_NAME_MAX_LENGTH && !/\p{Cc}/u.test(value)

const backgroundAgentOf = (repository: StateStorage, agentId: unknown): Agent => {
  const agent = availableAgents({}).find((entry) => entry.id === agentId)
  if (!agent) throw new Error(`Unknown agent: ${String(agentId)}`)
  if (!canRunInBackground(agent)) throw new Error(`${agent.name} cannot run in the background.`)
  return agent
}

const sessionWordRunsOf = (sessionId: string): string[][] =>
  availableAgents({}).flatMap((agent) => [agentSessionWords(agent, sessionId), agentResumeWords(agent, sessionId)])

const agentRunDirectory = async (repository: StateStorage, projectPath: string, cwd: string | undefined) => {
  if (cwd === undefined) return projectPath
  if (normalizePath(cwd) === projectPath) return projectPath
  await assertScannedProjectPath(repository, cwd)
  const requestedDirectory = realpathSync(cwd)
  const isProjectWorktree = await isWorktreeOf(projectPath, requestedDirectory)
  if (!isProjectWorktree) throw new Error('Agent directory is not a worktree of this project.')
  return requestedDirectory
}

const savedLane = async (repository: StateStorage, projectPath: string, laneId: string): Promise<SwimLane> => {
  const lane = await repository.lane(projectPath, laneId)
  if (!lane) throw new Error('That lane is no longer on the board.')
  return lane
}

const savedTickets = async (repository: StateStorage, projectPath: string, ticketIds: string[]): Promise<Ticket[]> => {
  const state = await repository.peekState()
  const ticketById = new Map(state.boards?.[projectPath]?.tickets.map((ticket) => [ticket.id, ticket]))
  return ticketIds.map((ticketId) => {
    const ticket = ticketById.get(ticketId)
    if (!ticket) throw new Error('That ticket is no longer on the board.')
    return ticket
  })
}

// Two lanes started back to back hand Warp two URIs at once, and Warp dropped
// one of them in the #116 repro, so launches are queued the same way Ghostty's
// are. A failed launch rejects to its caller without stalling the queue.
let warpLaunchQueue: Promise<unknown> = Promise.resolve()

const runOsascript = (args: string[]): Promise<string> => run('osascript', args)

const terminalTabOf = (payload: unknown, invalidMessage: string): { targetId: string; title: string } => {
  const { targetId, title } = (payload ?? {}) as { targetId?: unknown; title?: unknown }
  const isTerminalTarget = TERMINAL_TARGETS.some((target) => target.id === targetId)
  if (!isTerminalTarget || typeof targetId !== 'string' || typeof title !== 'string') throw new Error(invalidMessage)
  return { targetId, title }
}

const isTerminalRunning = async (targetId: string): Promise<boolean> => {
  const terminal = TERMINAL_TARGETS.find((target) => target.id === targetId)
  if (!terminal) return false
  const answer = await run('osascript', appRunningOsascriptArgs(terminal.appName)).catch(() => 'unanswered')
  return answer !== 'false'
}

export const createIpcHandlers = (dependencies: HandlerDependencies): Record<IpcChannel, IpcHandler> => {
  const { tabExitMarkerDirectory } = dependencies
  const listConfigHosts = dependencies.listSshConfigHosts ?? defaultConfigHostLister
  const machineSettingsOf = (repository: StateStorage) => readMachineSettings(repository, listConfigHosts)
  const backgroundRunPlace = async (repository: StateStorage, projectPath: unknown, machine: unknown, remotePath: unknown) => {
    if (typeof projectPath !== 'string') throw new Error('Invalid project path.')
    const normalized = await assertScannedProjectPath(repository, projectPath)
    const isRemote = typeof machine === 'string' && isRemoteMachine(machine)
    if (!isRemote) return { directory: normalized, remote: undefined }
    const remote = resolveRemoteRun(machine, remotePath, await machineSettingsOf(repository))
    const { remoteRoot } = await prepareRemoteRun(remote, [], false, () => readOriginUrl(normalized))
    return { directory: remoteRunDirectory(remoteRoot, undefined), remote: remote.machine }
  }
  // This executes the command rather than pasting it. What makes that safe is the
  // single-quote wrapping applied in ticketShellCommand: ticket text — which can
  // arrive from a GitHub issue — lands as one literal argument to the agent, never
  // as shell code.
  const sweptWarpConfigDirectory = (directoryName: string, prefix: string, extension: string) => {
    const configDirectory = path.join(dependencies.homeDirectory, '.warp', directoryName)
    mkdirSync(configDirectory, { recursive: true })
    const staleBefore = Date.now() - WARP_CONFIG_LIFETIME_MS
    for (const fileName of readdirSync(configDirectory)) {
      if (!fileName.startsWith(prefix) || !fileName.endsWith(extension)) continue
      const filePath = path.join(configDirectory, fileName)
      const fileStats = statSync(filePath, { throwIfNoEntry: false })
      if (fileStats && fileStats.mtimeMs < staleBefore) rmSync(filePath, { force: true })
    }
    return configDirectory
  }

  const removeAfterWarpReadsIt = (configPath: string) =>
    setTimeout(() => rmSync(configPath, { force: true }), WARP_CONFIG_LIFETIME_MS).unref()

  const uniqueStem = (prefix: string) => prefix + randomUUID().replaceAll('-', '_')

  const warpHasWindow = async () => {
    try {
      const windowCount = await run('osascript', WARP_WINDOW_COUNT_ARGS)
      return Number(windowCount) !== 0
    } catch {
      return true
    }
  }

  const openWarpTabConfigs = async (projectPath: string, tabs: TerminalTab[]) => {
    const configDirectory = sweptWarpConfigDirectory('tab_configs', WARP_TAB_CONFIG_PREFIX, '.toml')
    for (const tab of tabs) {
      const stem = uniqueStem(WARP_TAB_CONFIG_PREFIX)
      const configPath = path.join(configDirectory, `${stem}.toml`)
      writeFileSync(configPath, warpTabConfigToml(projectPath, tab), 'utf8')
      await openUri(`warp://tab_config/${stem}`)
      removeAfterWarpReadsIt(configPath)
    }
  }

  const openWarpLaunchConfig = async (projectPath: string, groups: SessionWindowGroup[]) => {
    const configDirectory = sweptWarpConfigDirectory('launch_configurations', WARP_LAUNCH_CONFIG_PREFIX, '.yaml')
    const stem = uniqueStem(WARP_LAUNCH_CONFIG_PREFIX)
    const configPath = path.join(configDirectory, `${stem}.yaml`)
    writeFileSync(configPath, warpLaunchConfigYaml(stem, projectPath, groups), 'utf8')
    await openUri(`warp://launch/${stem}`)
    removeAfterWarpReadsIt(configPath)
  }

  const openWarpWithCommands: TerminalCommandRunner = (projectPath, groups, joinsFocusedWindow) => {
    const launch = warpLaunchQueue.then(async () => {
      const opensNewWindows = needsOwnWindows(groups, joinsFocusedWindow) || !(await warpHasWindow())
      if (opensNewWindows) return openWarpLaunchConfig(projectPath, groups)
      const tabs = groups.flatMap((group) => group.tabs)
      return openWarpTabConfigs(projectPath, tabs)
    })
    warpLaunchQueue = launch.catch(() => undefined)
    return launch
  }

  const MAC_COMMAND_RUNNERS: Record<string, TerminalCommandRunner> = {
    warp: openWarpWithCommands,
    terminal: openTerminalWithCommands,
    iterm2: openItermWithCommands,
    ghostty: openGhosttyWithCommands
  }
  const platformCommandRunners = process.platform === 'darwin' ? MAC_COMMAND_RUNNERS : {}
  const launchingRunners = dependencies.commandRunners ?? platformCommandRunners
  const clearingExitMarkers = (runCommands: TerminalCommandRunner): TerminalCommandRunner => (projectPath, groups, joinsFocusedWindow) => {
    const tabs = groups.flatMap((group) => group.tabs)
    clearExitMarkers(tabExitMarkerDirectory, tabs)
    return runCommands(projectPath, groups, joinsFocusedWindow)
  }
  const COMMAND_RUNNERS = Object.fromEntries(
    Object.entries(launchingRunners).map(([targetId, runCommands]) => [targetId, clearingExitMarkers(runCommands)])
  )
  const openInCommandRunnerFor = (targetId: string): CommandRunner | undefined => {
    const runCommands = process.platform === 'darwin' ? COMMAND_RUNNERS[targetId] : undefined
    return runCommands && ((projectPath, tabs) => runCommands(projectPath, groupTabsByTitle(tabs), true))
  }
  const RUNNERS_THAT_HAND_FOCUS_BACK = new Set(['ghostty'])
  const launchInFrontOf = <T>(caller: CallContext, targetId: string, launch: () => Promise<T>) => {
    const keepInFront = dependencies.keepCallerWindowInFront
    if (!keepInFront || !RUNNERS_THAT_HAND_FOCUS_BACK.has(targetId)) return launch()
    return keepInFront(caller, launch)
  }

  const scriptTabOpenedAt = new Map<string, number>()
  const orchestratorTabOpenedAt = new Map<string, number>()
  const openedOrchestratorCommands = new Map<string, string>()

  const isJustOpened = (openedAtByTitle: Map<string, number>, title: string) =>
    Date.now() - (openedAtByTitle.get(title) ?? 0) < TAB_START_MS

  const closeFinishedScriptTab = async (targetId: string, title: string) => {
    if (markedExitCode(tabExitMarkerDirectory, title) === undefined) return
    const find = await findTab(targetId, title, { runOsascript })
    if (find.outcome === 'found') await closeEndedTab(targetId, title, find.reference, { runOsascript })
  }

  const checkedScriptPaths = (lane: SwimLane, sections: LaneSection[]): Partial<Record<LaneSection, string>> => {
    const paths = sections.map((section) => [section, checkedLaneScript(lane, section, dependencies.homeDirectory)])
    return Object.fromEntries(paths)
  }

  const scriptOutcomeOf = ({ runId, tabTitle }: ScriptRunRef, processList: string): ScriptOutcome => {
    if (tabTitle === undefined) return runId ? headlessScriptOutcome(runId) : 'gone'
    const exitCode = markedExitCode(tabExitMarkerDirectory, tabTitle)
    if (exitCode !== undefined) return { exitCode, output: '', stopped: false }
    const isListed = processList.includes(markerNameOf(tabExitMarkerDirectory, tabTitle))
    return isListed || isJustOpened(scriptTabOpenedAt, tabTitle) ? 'running' : 'gone'
  }

  const isEntryUp = ({ sessionId, scriptTabTitle, scriptRunId }: StartQueueEntry, processList: string): boolean => {
    if (sessionId) return sessionPids(processList, sessionWordRunsOf(sessionId)).length > 0
    if (scriptRunId) return headlessScriptOutcome(scriptRunId) !== 'gone'
    if (!scriptTabTitle) return false
    const hasFinished = markedExitCode(tabExitMarkerDirectory, scriptTabTitle) !== undefined
    return hasFinished || processList.includes(markerNameOf(tabExitMarkerDirectory, scriptTabTitle))
  }

  const startQueue = createStartQueue({
    limit: dependencies.agentStartLimit ?? (() => DEFAULT_AGENT_START_LIMIT),
    areUp: async (entries) => {
      const processList = await localProcessHost.listProcesses()
      return entries.map((entry) => isEntryUp(entry, processList))
    }
  })
  dependencies.onAgentStartLimitChange?.(startQueue.giveTurns)

  const { attachmentsRoot } = dependencies
  const activeScans = new Map<StateStorage, AbortController>()

  return {
    'project-state:get': async (_payload, { repository }) => {
      await pullSharedWorkflowUpdates(repository, await repository.boardsWithWorkflowUpdates())
      await pullSharedLaneUpdates(repository, await repository.boardsWithLaneUpdates())
      return toPlainJson(await repository.getState())
    },

    // Null when nothing outside this caller wrote since its last read, so the
    // renderer can call this freely without re-reading the whole database.
    'project-state:refresh': async (_payload, { repository }) => {
      if (!repository.hasExternalChanges()) return null
      return toPlainJson(await repository.getState())
    },

    'project-state:save': async (state, { repository }) => {
      if (!isPhase999State(state)) throw new Error('Invalid project state payload.')
      if (!repository.hasBaseline) throw new Error('Your projects have not loaded yet, so nothing was saved. Try again once they have.')
      return toPlainJson(await repository.saveState({
        ...state,
        scanDirectories: state.scanDirectories.map(normalizePath),
        hiddenPaths: state.hiddenPaths.map(normalizePath),
        thirdPartyPaths: state.thirdPartyPaths.map(normalizePath)
      }))
    },

    // Per-entity writes: ordinary edits send only the entity they touch. Each
    // returns the row as stored, never a state re-read; outside changes still
    // arrive through project-state:refresh.
    'ticket:create': async (payload, { repository }) => {
      const { projectPath, ticket } = (payload ?? {}) as { projectPath?: unknown; ticket?: unknown }
      if (typeof projectPath !== 'string' || !isTicket(ticket)) throw new Error('Invalid ticket create payload.')
      return toPlainJson(await repository.createTicket(normalizePath(projectPath), ticket))
    },

    'ticket:update': async (payload, { repository }) => {
      const { id, patch } = (payload ?? {}) as { id?: unknown; patch?: unknown }
      if (typeof id !== 'string') throw new Error('Invalid ticket update payload.')
      const rejection = patchRejection(TICKET_PATCH_KEYS, patch)
      if (rejection !== undefined) throw invalidPatchError('ticket', rejection)
      return toPlainJson(await repository.updateTicket(id, patch as TicketWritePatch))
    },

    'ticket:settle-wait': async (payload, { repository }) => {
      const { id, awaited, remaining } = (payload ?? {}) as { id?: unknown; awaited?: unknown; remaining?: unknown }
      const areNumberLists = isTicketNumberList(awaited) && isTicketNumberList(remaining)
      const onlyShortens = areNumberLists && remaining.every((number) => awaited.includes(number))
      if (typeof id !== 'string' || !onlyShortens) throw new Error('Invalid ticket wait payload.')
      return toPlainJson(await repository.settleTicketWait(id, awaited, remaining))
    },

    'ticket:claim-start-request': async (payload, { repository }) => {
      const { id, requestId } = (payload ?? {}) as { id?: unknown; requestId?: unknown }
      if (typeof id !== 'string' || typeof requestId !== 'string') throw new Error('Invalid start request claim payload.')
      return toPlainJson(await repository.claimStartRequest(id, requestId))
    },

    'ticket:save-start-refusal': async (payload, { repository }) => {
      const { id, refusal } = (payload ?? {}) as { id?: unknown; refusal?: unknown }
      if (typeof id !== 'string' || !isStartRefusal(refusal)) throw new Error('Invalid start refusal payload.')
      return toPlainJson(await repository.saveStartRefusal(id, refusal))
    },

    'question:list': async (payload, { repository }) => {
      const { projectPath } = (payload ?? {}) as { projectPath?: unknown }
      if (typeof projectPath !== 'string') throw new Error('Invalid question list payload.')
      return toPlainJson(await repository.listQuestions(projectPath))
    },

    'question:answer': async (payload, { repository }) => {
      const { id, answer } = (payload ?? {}) as { id?: unknown; answer?: unknown }
      if (typeof id !== 'string' || typeof answer !== 'string') throw new Error('Invalid question answer payload.')
      return toPlainJson(await repository.answerQuestion(id, answer))
    },

    'question:reopen': async (payload, { repository }) => {
      const { id } = (payload ?? {}) as { id?: unknown }
      if (typeof id !== 'string') throw new Error('Invalid question reopen payload.')
      return toPlainJson(await repository.reopenQuestion(id))
    },

    'ticket:delete': async (payload, { repository }) => {
      const { id } = (payload ?? {}) as { id?: unknown }
      if (typeof id !== 'string') throw new Error('Invalid ticket delete payload.')
      await repository.deleteTicket(id)
    },

    'trash:list': async (payload, { repository }) => {
      const { projectPath } = (payload ?? {}) as { projectPath?: unknown }
      if (typeof projectPath !== 'string') throw new Error('Invalid trash list payload.')
      return toPlainJson(await repository.listTrash(normalizePath(projectPath)))
    },

    'trash:restore': async (payload, { repository }) => {
      const { projectPath, id } = (payload ?? {}) as { projectPath?: unknown; id?: unknown }
      if (typeof projectPath !== 'string' || typeof id !== 'string') throw new Error('Invalid trash restore payload.')
      return toPlainJson(await repository.restoreTicket(normalizePath(projectPath), id))
    },

    'trash:delete': async (payload, { repository }) => {
      const { ids } = (payload ?? {}) as { ids?: unknown }
      if (!isStringArray(ids)) throw new Error('Invalid trash delete payload.')
      const deletedIds = await repository.deleteTrashedTickets(ids)
      for (const id of deletedIds) {
        try {
          removeTicketImages(attachmentsRoot, id)
        } catch (error) {
          console.warn(`Could not remove attachments for ticket ${id}:`, error)
        }
      }
      return deletedIds
    },

    // Pasted, dropped or (on the web) browser-picked image data, which has bytes
    // but no file path. IPC structured-clones a Uint8Array; the web server's JSON
    // body carries the same bytes as a base64 string.
    'ticket-images:save-bytes': (payload) => {
      const { ticketId, bytes, fileName, mimeType } = (payload ?? {}) as {
        ticketId?: unknown
        bytes?: unknown
        fileName?: unknown
        mimeType?: unknown
      }
      const fileBytes = typeof bytes === 'string' ? Buffer.from(bytes, 'base64') : bytes
      const isValidPayload =
        typeof ticketId === 'string' &&
        fileBytes instanceof Uint8Array &&
        typeof fileName === 'string' &&
        typeof mimeType === 'string'
      if (!isValidPayload) throw new Error('Invalid ticket image payload.')
      return saveTicketImageBytes(attachmentsRoot, ticketId, fileBytes, fileName, mimeType)
    },

    'ticket-images:remove': (payload) => {
      const { ticketId, imagePath } = (payload ?? {}) as { ticketId?: unknown; imagePath?: unknown }
      if (typeof ticketId !== 'string' || typeof imagePath !== 'string') throw new Error('Invalid ticket image payload.')
      removeTicketImage(attachmentsRoot, ticketId, imagePath)
    },

    'ticket-images:copy': (payload) => {
      const { ticketId, imagePaths } = (payload ?? {}) as { ticketId?: unknown; imagePaths?: unknown }
      if (typeof ticketId !== 'string' || !isStringArray(imagePaths)) throw new Error('Invalid ticket image payload.')
      return copyTicketImages(attachmentsRoot, ticketId, imagePaths)
    },

    'ticket-images:open': async (payload) => {
      const imagePath = resolveAttachmentPath(attachmentsRoot, String(payload))
      if (!imagePath) throw new Error('Not a ticket attachment.')
      const failureMessage = await dependencies.openPath(imagePath)
      if (failureMessage) throw new Error(failureMessage)
    },

    'lane:create': async (payload, { repository }) => {
      const { projectPath, lane } = (payload ?? {}) as { projectPath?: unknown; lane?: unknown }
      if (typeof projectPath !== 'string' || !isSwimLane(lane)) throw new Error('Invalid lane create payload.')
      const normalized = normalizePath(projectPath)
      const created = await repository.createSwimLane(normalized, lane)
      const projectIsScanned = isInsideAny(normalized, await scanDirectoriesOf(repository))
      if (!projectIsScanned) return toPlainJson(created)
      try {
        return toPlainJson(await withDefaultLaneMarkdownPaths(repository, normalized, created))
      } catch {
        return toPlainJson(created)
      }
    },

    'lane:ensure-markdown-files': async (payload, { repository }) => {
      const { projectPath, laneId } = (payload ?? {}) as { projectPath?: unknown; laneId?: unknown }
      if (typeof projectPath !== 'string' || typeof laneId !== 'string') throw new Error('Invalid lane markdown payload.')
      const normalized = await assertScannedProjectPath(repository, projectPath)
      const lane = await repository.lane(normalized, laneId)
      if (!lane) return null
      return toPlainJson(await withDefaultLaneMarkdownPaths(repository, normalized, lane))
    },

    'lane:update': async (payload, { repository }) => {
      const { projectPath, laneId, patch, workflowId } = (payload ?? {}) as {
        projectPath?: unknown
        laneId?: unknown
        patch?: unknown
        workflowId?: unknown
      }
      const isWorkflowIdValid = workflowId === undefined || typeof workflowId === 'string'
      if (typeof projectPath !== 'string' || typeof laneId !== 'string' || !isWorkflowIdValid) {
        throw new Error('Invalid lane update payload.')
      }
      const rejection = patchRejection(LANE_PATCH_KEYS, patch)
      if (rejection !== undefined) throw invalidPatchError('lane', rejection)
      const normalized = normalizePath(projectPath)
      const lanePatch = patch as LaneWritePatch
      const updated =
        workflowId === undefined
          ? await repository.updateSwimLane(normalized, laneId, lanePatch)
          : await repository.updateWorkflowLane(normalized, workflowId, laneId, lanePatch)
      return toPlainJson(updated)
    },

    'lane:reorder': async (payload, { repository }) => {
      const { projectPath, laneIds } = (payload ?? {}) as { projectPath?: unknown; laneIds?: unknown }
      if (typeof projectPath !== 'string' || !isStringArray(laneIds)) throw new Error('Invalid lane reorder payload.')
      await repository.reorderSwimLanes(normalizePath(projectPath), laneIds)
    },

    'lane:delete': async (payload, { repository }) => {
      const { projectPath, laneId } = (payload ?? {}) as { projectPath?: unknown; laneId?: unknown }
      if (typeof projectPath !== 'string' || typeof laneId !== 'string') throw new Error('Invalid lane delete payload.')
      await repository.deleteSwimLane(normalizePath(projectPath), laneId)
    },

    'lane:prompt-folder-status': async (payload, { repository }) => {
      const { projectPath, laneId } = (payload ?? {}) as { projectPath?: unknown; laneId?: unknown }
      if (typeof projectPath !== 'string' || typeof laneId !== 'string') throw new Error('Invalid prompt folder payload.')
      const normalized = await assertScannedProjectPath(repository, projectPath)
      const lane = await repository.lane(normalized, laneId)
      if (!lane) return null
      return toPlainJson(promptFolderStatus(await loadFolderLanes(repository, normalized), normalized, lane.name, lane.id))
    },

    'lane:prompt-proposals': async (payload, { repository }) => {
      const { projectPath } = (payload ?? {}) as { projectPath?: unknown }
      if (typeof projectPath !== 'string') throw new Error('Invalid prompt proposals payload.')
      return readPromptProposals(await assertScannedProjectPath(repository, projectPath))
    },

    'lane:trash-prompt-folder': async (payload, { repository }) => {
      const { projectPath, laneName } = (payload ?? {}) as { projectPath?: unknown; laneName?: unknown }
      if (typeof projectPath !== 'string' || typeof laneName !== 'string') throw new Error('Invalid prompt folder payload.')
      const normalized = await assertScannedProjectPath(repository, projectPath)
      await trashPromptFolder(repository, normalized, laneName, dependencies.trashItem)
    },

    'workflow:activate': async (payload, { repository }) => {
      const { projectPath, workflowId } = (payload ?? {}) as { projectPath?: unknown; workflowId?: unknown }
      if (typeof projectPath !== 'string' || typeof workflowId !== 'string') throw new Error('Invalid workflow activate payload.')
      const normalized = normalizePath(projectPath)
      const boardsWithWorkflowUpdates = await repository.boardsWithWorkflowUpdates()
      const boardHasUpdates = boardsWithWorkflowUpdates.includes(normalized)
      if (boardHasUpdates) await pullSharedWorkflowUpdates(repository, [normalized])
      const activated = await repository.activateWorkflow(normalized, workflowId)
      const boardsWithLaneUpdates = await repository.boardsWithLaneUpdates()
      const laneUpdatesWaiting = boardsWithLaneUpdates.includes(normalized)
      if (!laneUpdatesWaiting) return toPlainJson(activated)
      await pullSharedLaneUpdates(repository, [normalized])
      return toPlainJson(await repository.getState())
    },

    'workflow:createEmpty': async (payload, { repository }) => {
      const { projectPath, name } = (payload ?? {}) as { projectPath?: unknown; name?: unknown }
      if (typeof projectPath !== 'string' || typeof name !== 'string') throw new Error('Invalid workflow create payload.')
      return toPlainJson(await repository.createEmptyWorkflow(normalizePath(projectPath), name))
    },

    'workflow:clone': async (payload, { repository }) => {
      const { projectPath, name } = (payload ?? {}) as { projectPath?: unknown; name?: unknown }
      if (typeof projectPath !== 'string' || typeof name !== 'string') throw new Error('Invalid workflow clone payload.')
      const normalized = await assertScannedProjectPath(repository, projectPath)
      const { copyPrompts, keepCopies, removeCopies } = await lanePromptCopier(repository, normalized)
      try {
        return toPlainJson(await repository.cloneWorkflow(normalized, name, copyPrompts, keepCopies))
      } catch (error) {
        removeCopies()
        throw error
      }
    },

    'workflow:delete': async (payload, { repository }) => {
      const { projectPath, workflowId } = (payload ?? {}) as { projectPath?: unknown; workflowId?: unknown }
      if (typeof projectPath !== 'string' || typeof workflowId !== 'string') throw new Error('Invalid workflow delete payload.')
      const normalized = normalizePath(projectPath)
      await assertNoAgentsRunning(normalized, 'Deleting a workflow')
      return toPlainJson(await repository.deleteWorkflow(normalized, workflowId))
    },

    'workflow:ensure': async (payload, { repository }) => {
      const { projectPath } = (payload ?? {}) as { projectPath?: unknown }
      if (typeof projectPath !== 'string') throw new Error('Invalid workflow ensure payload.')
      return toPlainJson(await repository.ensureWorkflow(normalizePath(projectPath)))
    },

    'workflow:setDefault': async (payload, { repository }) => {
      const { projectPath, workflowId } = (payload ?? {}) as { projectPath?: unknown; workflowId?: unknown }
      const isValidWorkflowId = workflowId === null || typeof workflowId === 'string'
      if (typeof projectPath !== 'string' || !isValidWorkflowId) throw new Error('Invalid default workflow payload.')
      return toPlainJson(await repository.setDefaultWorkflow(normalizePath(projectPath), workflowId))
    },

    'workflow:setLocked': async (payload, { repository }) => {
      const { projectPath, workflowId, locked } = (payload ?? {}) as { projectPath?: unknown; workflowId?: unknown; locked?: unknown }
      const isValidPayload = typeof projectPath === 'string' && typeof workflowId === 'string' && typeof locked === 'boolean'
      if (!isValidPayload) throw new Error('Invalid workflow lock payload.')
      return toPlainJson(await repository.setWorkflowLocked(normalizePath(projectPath), workflowId, locked))
    },

    'project:set-global-rules': async (payload, { repository }) => {
      const { projectPath, kind, rules } = (payload ?? {}) as { projectPath?: unknown; kind?: unknown; rules?: unknown }
      const isRuleKind = kind === 'agent' || kind === 'orchestrator'
      const isRuleList = Array.isArray(rules) && rules.every((rule) => typeof rule === 'string')
      if (typeof projectPath !== 'string' || !isRuleKind || !isRuleList) throw new Error('Invalid global rules payload.')
      return toPlainJson(await repository.setGlobalRules(normalizePath(projectPath), kind, rules))
    },

    'project:set-standing-answers': async (payload, { repository }) => {
      const { projectPath, answers } = (payload ?? {}) as { projectPath?: unknown; answers?: unknown }
      const isAnswerList = Array.isArray(answers) && answers.every((answer) => typeof answer === 'string')
      if (typeof projectPath !== 'string' || !isAnswerList) throw new Error('Invalid standing answers payload.')
      return toPlainJson(await repository.setStandingAnswers(normalizePath(projectPath), answers))
    },

    'project:set-variables': async (payload, { repository }) => {
      const { projectPath, variables } = (payload ?? {}) as { projectPath?: unknown; variables?: unknown }
      const isVariable = (entry: { key?: unknown; value?: unknown } | null) => typeof entry?.key === 'string' && typeof entry.value === 'string'
      const isVariableList = Array.isArray(variables) && variables.every(isVariable)
      if (typeof projectPath !== 'string' || !isVariableList) throw new Error('Invalid variables payload.')
      return toPlainJson(await repository.setVariables(normalizePath(projectPath), variables))
    },

    'project:set-lead-orchestrator-prompt': async (payload, { repository }) => {
      const { projectPath, prompt } = (payload ?? {}) as { projectPath?: unknown; prompt?: unknown }
      if (typeof projectPath !== 'string' || typeof prompt !== 'string') throw new Error('Invalid Lead orchestrator prompt payload.')
      return toPlainJson(await repository.setLeadOrchestratorPrompt(normalizePath(projectPath), prompt))
    },

    'project:update-lead-orchestrator-settings': async (payload, { repository }) => {
      const { projectPath, patch } = (payload ?? {}) as { projectPath?: unknown; patch?: unknown }
      const isValidPayload = typeof projectPath === 'string' && isLeadOrchestratorSettingsPatch(patch)
      if (!isValidPayload) throw new Error('Invalid Lead orchestrator settings payload.')
      return toPlainJson(await repository.updateLeadOrchestratorSettings(normalizePath(projectPath), patch))
    },

    'workflow:rename': async (payload, { repository }) => {
      const { projectPath, workflowId, name } = (payload ?? {}) as {
        projectPath?: unknown
        workflowId?: unknown
        name?: unknown
      }
      const isValidPayload = typeof projectPath === 'string' && typeof workflowId === 'string' && typeof name === 'string'
      if (!isValidPayload) throw new Error('Invalid workflow rename payload.')
      return toPlainJson(await repository.renameWorkflow(normalizePath(projectPath), workflowId, name))
    },

    'workflow:summaries': async (payload, { repository }) => {
      const { projectPath } = (payload ?? {}) as { projectPath?: unknown }
      if (typeof projectPath !== 'string') throw new Error('Invalid workflow summaries payload.')
      return toPlainJson(await repository.workflowSummaries(normalizePath(projectPath)))
    },

    'lane-store:list': async (_payload, { repository }) => toPlainJson(await repository.listLaneStore()),

    'lane-store:publish': async (payload, { repository }) => {
      const { projectPath, laneId } = (payload ?? {}) as { projectPath?: unknown; laneId?: unknown }
      if (typeof projectPath !== 'string' || typeof laneId !== 'string') throw new Error('Invalid lane publish payload.')
      const normalized = await assertScannedProjectPath(repository, projectPath)
      return toPlainJson(await repository.publishLane(normalized, laneId, await publishPromptFiles(repository, normalized)))
    },

    'lane-store:delete': async (payload, { repository }) => {
      const { entryId } = (payload ?? {}) as { entryId?: unknown }
      if (typeof entryId !== 'string') throw new Error('Invalid lane store delete payload.')
      return toPlainJson(await repository.deleteLaneStoreEntry(entryId))
    },

    'lane-store:add': async (payload, { repository }) => {
      const { projectPath, entryId, versionId } = (payload ?? {}) as { projectPath?: unknown; entryId?: unknown; versionId?: unknown }
      const versionIdValid = versionId === undefined || typeof versionId === 'string'
      if (typeof projectPath !== 'string' || typeof entryId !== 'string' || !versionIdValid) {
        throw new Error('Invalid lane store add payload.')
      }
      const normalized = await assertScannedProjectPath(repository, projectPath)
      return toPlainJson(
        await withPromptFiles(repository, normalized, (promptFiles) =>
          repository.addLaneFromStore(normalized, entryId, promptFiles, versionId)
        )
      )
    },

    'lane-store:history': async (payload, { repository }) => {
      const { entryId } = (payload ?? {}) as { entryId?: unknown }
      if (typeof entryId !== 'string') throw new Error('Invalid lane store history payload.')
      return toPlainJson(await repository.laneStoreHistory(entryId))
    },

    'lane-store:restore': async (payload, { repository }) => {
      const { projectPath, entryId, versionId } = (payload ?? {}) as { projectPath?: unknown; entryId?: unknown; versionId?: unknown }
      if (typeof projectPath !== 'string' || typeof entryId !== 'string' || typeof versionId !== 'string') {
        throw new Error('Invalid lane store restore payload.')
      }
      const normalized = await assertScannedProjectPath(repository, projectPath)
      await assertNoAgentsRunning(normalized, 'Restore')
      await repository.restoreLaneStoreVersion(normalized, entryId, versionId)
      await pullSharedLaneUpdates(repository, [normalized])
      return toPlainJson(await repository.getState())
    },

    'lane-store:get-update': async (payload, { repository }) => {
      const { projectPath, laneId } = (payload ?? {}) as { projectPath?: unknown; laneId?: unknown }
      if (typeof projectPath !== 'string' || typeof laneId !== 'string') throw new Error('Invalid lane update payload.')
      const normalized = await assertScannedProjectPath(repository, projectPath)
      await assertNoAgentsRunning(normalized, 'Get update')
      return toPlainJson(
        await withPromptFiles(repository, normalized, (promptFiles) => repository.forceLaneUpdate(normalized, laneId, promptFiles))
      )
    },

    'workflow-store:list': async (_payload, { repository }) => toPlainJson(await repository.listWorkflowStore()),

    'workflow-store:publish': async (payload, { repository }) => {
      const { projectPath, workflowId, mode = 'overwrite' } = (payload ?? {}) as {
        projectPath?: unknown
        workflowId?: unknown
        mode?: unknown
      }
      const validPayload = typeof projectPath === 'string' && typeof workflowId === 'string' && isPublishMode(mode)
      if (!validPayload) throw new Error('Invalid workflow publish payload.')
      const normalized = await assertScannedProjectPath(repository, projectPath)
      const promptFiles = await publishPromptFiles(repository, normalized)
      const publishedState = await repository.publishWorkflow(normalized, workflowId, promptFiles, mode)
      return toPlainJson(await stateAfterUpdatingLinkedCopies(repository, publishedState))
    },

    'workflow-store:delete': async (payload, { repository }) => {
      const { entryId } = (payload ?? {}) as { entryId?: unknown }
      if (typeof entryId !== 'string') throw new Error('Invalid workflow store delete payload.')
      return toPlainJson(await repository.deleteWorkflowStoreEntry(entryId))
    },

    'workflow-store:add': async (payload, { repository }) => {
      const { projectPath, entryId, versionId } = (payload ?? {}) as {
        projectPath?: unknown
        entryId?: unknown
        versionId?: unknown
      }
      const versionIdValid = versionId === undefined || typeof versionId === 'string'
      if (typeof projectPath !== 'string' || typeof entryId !== 'string' || !versionIdValid) {
        throw new Error('Invalid workflow store add payload.')
      }
      const normalized = await assertScannedProjectPath(repository, projectPath)
      await assertNoAgentsRunning(normalized, 'Adding a workflow')
      return toPlainJson(
        await withPromptFiles(repository, normalized, (promptFiles) =>
          repository.addWorkflowFromStore(normalized, entryId, promptFiles, versionId)
        )
      )
    },

    'workflow-store:history': async (payload, { repository }) => {
      const { entryId } = (payload ?? {}) as { entryId?: unknown }
      if (typeof entryId !== 'string') throw new Error('Invalid workflow history payload.')
      return toPlainJson(await repository.listWorkflowStoreHistory(entryId))
    },

    'workflow-store:restore': async (payload, { repository }) => {
      const { projectPath, workflowId, versionId } = (payload ?? {}) as {
        projectPath?: unknown
        workflowId?: unknown
        versionId?: unknown
      }
      if (typeof projectPath !== 'string' || typeof workflowId !== 'string' || typeof versionId !== 'string') {
        throw new Error('Invalid workflow restore payload.')
      }
      const normalized = await assertScannedProjectPath(repository, projectPath)
      await assertNoAgentsRunning(normalized, 'Restore')
      const restoredState = await withPromptFiles(repository, normalized, (promptFiles) =>
        repository.restoreWorkflowStoreVersion(normalized, workflowId, versionId, promptFiles)
      )
      return toPlainJson(await stateAfterUpdatingLinkedCopies(repository, restoredState))
    },

    'workflow-store:get-update': async (payload, { repository }) => {
      const { projectPath, workflowId } = (payload ?? {}) as { projectPath?: unknown; workflowId?: unknown }
      if (typeof projectPath !== 'string' || typeof workflowId !== 'string') throw new Error('Invalid workflow update payload.')
      const normalized = await assertScannedProjectPath(repository, projectPath)
      await assertNoAgentsRunning(normalized, 'Get update')
      return toPlainJson(
        await withPromptFiles(repository, normalized, (promptFiles) =>
          repository.forceWorkflowUpdate(normalized, workflowId, promptFiles)
        )
      )
    },

    'project:update': async (payload, { repository }) => {
      const { path: projectPath, patch } = (payload ?? {}) as { path?: unknown; patch?: unknown }
      if (typeof projectPath !== 'string' || !isProjectPatch(patch)) throw new Error('Invalid project update payload.')
      return toPlainJson(await repository.updateProject(normalizePath(projectPath), patch))
    },

    'projects:scan': async (payload, { repository, onScanProgress, onPageGone }) => {
      const candidate = (payload ?? {}) as {
        scanDirectories?: unknown
        hiddenPaths?: unknown
        thirdPartyPaths?: unknown
      }
      if (
        !isStringArray(candidate.scanDirectories) ||
        !isStringArray(candidate.hiddenPaths) ||
        !isStringArray(candidate.thirdPartyPaths)
      ) {
        throw new Error('Invalid scan payload.')
      }

      if (activeScans.has(repository)) throw new Error('A scan is already running.')

      const scan = new AbortController()
      activeScans.set(repository, scan)
      // A cancelled walk can still be finishing an fs call after a newer scan starts;
      // its progress must not show up in the newer scan.
      const sendProgress = (progress: ScanProgress) => {
        if (activeScans.get(repository) === scan) onScanProgress(progress)
      }
      // A reload or window close drops the renderer's scanning state and its Cancel button, so a hung
      // scan would otherwise block every later scan until restart.
      const stopWatchingPage = onPageGone(() => scan.abort())
      try {
        const result = await scanProjectDirectories(
          candidate.scanDirectories.map(normalizePath),
          candidate.hiddenPaths.map(normalizePath),
          candidate.thirdPartyPaths.map(normalizePath),
          { signal: scan.signal, onProgress: sendProgress }
        )
        return toPlainJson(result)
      } finally {
        activeScans.delete(repository)
        stopWatchingPage()
      }
    },

    'projects:scan-cancel': async (_payload, { repository }) => {
      activeScans.get(repository)?.abort()
    },

    'dialog:pick-scan-directory': async (_payload, caller) => {
      const picked = await dependencies.pickDirectory(caller)
      return picked === null ? null : normalizePath(picked)
    },

    'project:create': async (payload, { repository }) => {
      if (!isNewProjectRequest(payload)) throw new Error('Invalid new project payload.')
      const state = await repository.peekState()
      const projectPaths = state.snapshot.projects.map((project) => project.path)
      const scope = { scanDirectories: state.scanDirectories, projectPaths, hiddenPaths: state.hiddenPaths }
      return createProject(payload, scope)
    },

    'project:open-in': async (payload, { repository }) => {
      const isMac = process.platform === 'darwin'
      return openProjectIn(payload, {
        assertScannedProjectPath: (projectPath) => assertScannedProjectPath(repository, projectPath),
        writeClipboard: (text) => void dependencies.writeClipboard(text),
        commandRunnerFor: openInCommandRunnerFor,
        openFolder: (appName, projectPath) => (isMac ? openWithApp(appName, projectPath) : dependencies.openPath(projectPath)),
        remoteCommandFor: async (machineRef, remotePath, command) => {
          const settings = await machineSettingsOf(repository)
          if (remotePath === undefined) return sshCommand(resolveMachine(machineRef, settings), command)
          const remote = resolveRemoteRun(machineRef, remotePath, settings)
          return sshTabCommand(remote.machine, homeRelativeRemotePath(remote.path), command)
        }
      })
    },

    // Commands come from the renderer, same trust as project:open-in: each one
    // carries its prompt single-quoted by ticketShellCommand. The target is
    // resolved against the runner table, so only a known terminal is launched.
    'lane:auto-run': async (payload, caller) => {
      const { repository } = caller
      const { projectPath, targetId, tickets, useWorktrees, orchestrator, orchestratorMachine, remotePaths, leadOrchestrator, sessionWindows = {}, isHandoff, scripts, isFetched } = (payload ?? {}) as {
        projectPath?: unknown
        targetId?: unknown
        tickets?: unknown
        useWorktrees?: unknown
        orchestrator?: unknown
        orchestratorMachine?: unknown
        remotePaths?: unknown
        leadOrchestrator?: unknown
        sessionWindows?: unknown
        isHandoff?: unknown
        scripts?: unknown
        isFetched?: unknown
      }
      if (typeof projectPath !== 'string') throw new Error('Invalid project path.')
      if (!Array.isArray(tickets)) throw new Error('No tickets to run.')
      if (!tickets.every(isAutoRunTicketLaunch)) throw new Error('Invalid Auto Run ticket.')
      if (!isSessionWindowChoice(sessionWindows)) throw new Error('Invalid Auto Run windows.')
      if (scripts !== undefined && !isLaneScriptLaunch(scripts)) throw new Error('Invalid lane scripts.')
      const runsTicketScripts = scripts?.runsTickets ?? false
      const runsOrchestratorScript = scripts?.runsOrchestrator ?? false
      if (runsTicketScripts && scripts?.ticketIds.length !== tickets.length) throw new Error('Invalid lane scripts.')
      const orchestratorLaunch = orchestratorTab(orchestrator)
      const leadOrchestratorLaunch = orchestratorTab(leadOrchestrator)
      const opensOrchestrator = Boolean(orchestratorLaunch || leadOrchestratorLaunch || runsOrchestratorScript)
      if (tickets.length === 0 && !opensOrchestrator) throw new Error('No tickets to run.')
      const orchestratorMachineRef = orchestratorMachine ?? LOCAL_MACHINE
      if (typeof orchestratorMachineRef !== 'string') throw new Error('Invalid Auto Run orchestrator.')
      const isOrchestratorRemote = isRemoteMachine(orchestratorMachineRef)
      if (isOrchestratorRemote && !opensOrchestrator) throw new Error('Invalid Auto Run orchestrator.')
      // hasOwn, not a bare index: 'constructor' would otherwise resolve to Object.
      const isKnownTerminal = typeof targetId === 'string' && Object.hasOwn(COMMAND_RUNNERS, targetId)
      const runCommands = isKnownTerminal ? COMMAND_RUNNERS[targetId] : undefined
      if (!runCommands || typeof targetId !== 'string') throw new Error(`Auto Run cannot use terminal: ${targetId}`)
      const normalized = await assertScannedProjectPath(repository, projectPath)
      const prefersWorktrees = useWorktrees === true
      const scriptSections: LaneSection[] = [
        ...(runsTicketScripts ? (['agent'] as const) : []),
        ...(runsOrchestratorScript ? (['orchestrator'] as const) : [])
      ]
      const scriptLane = scripts && (await savedLane(repository, normalized, scripts.laneId))
      const scriptPaths = scriptLane && checkedScriptPaths(scriptLane, scriptSections)
      const scriptTickets = runsTicketScripts && scripts ? await savedTickets(repository, normalized, scripts.ticketIds) : []
      const scriptBoard = scriptLane && { projectPath: normalized, databasePath: dependencies.scriptDatabasePath, lane: scriptLane }
      const remotePathByMachine = (remotePaths ?? {}) as Record<string, unknown>
      const settings = await machineSettingsOf(repository)

      const machineRefOf = (ticket: AutoRunTicketLaunch) =>
        ticket.machine && isRemoteMachine(ticket.machine) ? ticket.machine : LOCAL_MACHINE
      const ticketIndexesOn = (machineRef: string) =>
        tickets.flatMap((ticket, index) => (machineRefOf(ticket) === machineRef ? [index] : []))
      const ticketMachineRefs = new Set(tickets.map(machineRefOf))
      const sendsTicketScriptAway = runsTicketScripts && [...ticketMachineRefs].some(isRemoteMachine)
      const sendsOrchestratorScriptAway = runsOrchestratorScript && isOrchestratorRemote
      if (sendsTicketScriptAway || sendsOrchestratorScriptAway) throw new Error(`${scriptLane?.name}: scripts run only on this Mac.`)
      const remoteMachineRefs = [...ticketMachineRefs].filter(isRemoteMachine)
      const remoteRuns = remoteMachineRefs.map((machineRef) => ({
        machineRef,
        ...resolveRemoteRun(machineRef, remotePathByMachine[machineRef], settings)
      }))

      const orchestratorRemoteRun = isOrchestratorRemote
        ? resolveRemoteRun(orchestratorMachineRef, remotePathByMachine[orchestratorMachineRef], settings)
        : undefined
      const orchestratorSharesTicketMachine = remoteMachineRefs.includes(orchestratorMachineRef)
      const readCloneUrl = () => readOriginUrl(normalized)
      const prepareRunDirectories = async () => {
        const ownOrchestratorRun =
          orchestratorRemoteRun && !orchestratorSharesTicketMachine
            ? await prepareRemoteRun(orchestratorRemoteRun, [], false, readCloneUrl)
            : undefined

        await Promise.all(remoteRuns.map((remoteRun) => assertReachable(remoteRun.machine)))
        const remoteRootByRef = new Map<string, string>()
        const runDirectories = tickets.map(() => normalized)
        for (const remoteRun of remoteRuns) {
          const ticketIndexes = ticketIndexesOn(remoteRun.machineRef)
          const machineTickets = ticketIndexes.map((index) => tickets[index])
          const { remoteRoot, worktreePaths } = await prepareRemoteRun(remoteRun, machineTickets, prefersWorktrees, readCloneUrl)
          remoteRootByRef.set(remoteRun.machineRef, remoteRoot)
          ticketIndexes.forEach((ticketIndex, position) => {
            runDirectories[ticketIndex] = worktreePaths[position] ?? remoteRoot
          })
        }
        const localTicketIndexes = ticketIndexesOn(LOCAL_MACHINE)
        if (prefersWorktrees && localTicketIndexes.length > 0) {
          const localTickets = localTicketIndexes.map((index) => tickets[index])
          const fetchState = { isFetched: isFetched === true }
          const worktreePaths = await prepareTicketWorktrees(normalized, localTickets, localRunner, fetchState)
          localTicketIndexes.forEach((ticketIndex, position) => {
            runDirectories[ticketIndex] = worktreePaths[position]
          })
        }
        return { ownOrchestratorRun, remoteRootByRef, runDirectories }
      }
      const prepared = await prepareRunDirectories().catch((error: unknown) => {
        if (!canFailurePass(error)) throw error
        return { passingFailure: (error as Error).message }
      })
      if ('passingFailure' in prepared) return { runDirectories: [], passingFailure: prepared.passingFailure }
      const { ownOrchestratorRun, remoteRootByRef, runDirectories } = prepared

      const machineByRef = new Map(remoteRuns.map((remoteRun) => [remoteRun.machineRef, remoteRun.machine]))
      const tabCommandFor = (ticket: AutoRunTicketLaunch, directory: string, title?: string) => {
        const machine = machineByRef.get(machineRefOf(ticket))
        if (machine) return sshTabCommand(machine, directory, ticket.command)
        const localCommand = prefersWorktrees ? `cd ${shellQuote(directory)} && ${ticket.command}` : ticket.command
        return title ? commandMarkingExit(tabExitMarkerDirectory, title, localCommand) : localCommand
      }
      const ticketScriptTab = (ticket: AutoRunTicketLaunch, index: number): TerminalTab => {
        const title = usableTabTitle(ticket.title)
        if (!title || !scriptBoard || !scriptPaths?.agent) throw new Error('Invalid lane scripts.')
        const directory = runDirectories[index]
        const placement = prefersWorktrees
          ? { branchName: ticket.branchName, worktreePath: directory }
          : { branchName: scriptTickets[index].branchName }
        const environment = ticketScriptEnvironment(scriptBoard, scriptTickets[index], placement)
        const command = scriptShellCommand(scriptPaths.agent, environment, directory)
        return { command: scriptMarkingExitCode(tabExitMarkerDirectory, title, command), title, staysOpen: true }
      }
      const orchestratorScriptTabs = (): TerminalTab[] => {
        if (!runsOrchestratorScript) return []
        if (!scripts || !scriptBoard || !scriptPaths?.orchestrator) throw new Error('Invalid lane scripts.')
        const title = orchestratorTabTitle(scriptBoard.lane, normalized)
        const environment = orchestratorScriptEnvironment(scriptBoard, scripts.ticketIds)
        const command = scriptShellCommand(scriptPaths.orchestrator, environment, normalized)
        return [{ command: scriptMarkingExitCode(tabExitMarkerDirectory, title, command), title, staysOpen: true }]
      }
      const ticketTabs = tickets.map((ticket, index) => {
        if (runsTicketScripts) return ticketScriptTab(ticket, index)
        const title = usableTabTitle(ticket.title)
        return { command: tabCommandFor(ticket, runDirectories[index], title), title }
      })
      const onOrchestratorMachine = (launch: TerminalTab | undefined): TerminalTab[] => {
        if (!launch) return []
        if (!orchestratorRemoteRun) return [launch]
        const orchestratorRoot = ownOrchestratorRun?.remoteRoot ?? remoteRootByRef.get(orchestratorMachineRef) ?? orchestratorRemoteRun.path
        return [remoteTab(launch, orchestratorRemoteRun.machine, orchestratorRoot)]
      }
      const sessionTabs = {
        ticketTabs,
        orchestratorTabs: [...onOrchestratorMachine(orchestratorLaunch), ...orchestratorScriptTabs()],
        leadTabs: onOrchestratorMachine(leadOrchestratorLaunch)
      }
      if (runsOrchestratorScript) {
        const orchestratorTitles = sessionTabs.orchestratorTabs.flatMap(({ title }) => title ?? [])
        for (const title of orchestratorTitles) await closeFinishedScriptTab(targetId, title).catch(() => undefined)
      }
      const windowGroups = groupSessionTabs(sessionTabs, sessionWindowsFor(targetId, sessionWindows))
      await launchInFrontOf(caller, targetId, () => runCommands(normalized, windowGroups, isHandoff === true))
      const scriptTabs = [...(runsTicketScripts ? ticketTabs : []), ...(runsOrchestratorScript ? sessionTabs.orchestratorTabs : [])]
      for (const { title } of scriptTabs) if (title) scriptTabOpenedAt.set(title, Date.now())
      if (orchestratorLaunch?.title) {
        orchestratorTabOpenedAt.set(orchestratorLaunch.title, Date.now())
        openedOrchestratorCommands.set(orchestratorLaunch.title, orchestratorLaunch.command)
      }
      return { runDirectories }
    },

    'lane:fetch-origin': async (payload, { repository }) => {
      const { projectPath } = (payload ?? {}) as { projectPath?: unknown }
      if (typeof projectPath !== 'string') throw new Error('Invalid project path.')
      const normalized = await assertScannedProjectPath(repository, projectPath)
      try {
        await fetchForWorktrees(normalized)
        return {}
      } catch (error) {
        if (!canFailurePass(error)) throw error
        return { passingFailure: (error as Error).message }
      }
    },

    'start-queue:join': (payload, { repository, onStartQueueEvent, onPageGone }) => {
      const { entries } = (payload ?? {}) as { entries?: unknown }
      if (!isStartQueueEntryList(entries)) throw new Error('Invalid start queue entries.')
      return startQueue.join({ id: repository, notify: onStartQueueEvent, onGone: onPageGone }, entries)
    },

    'start-queue:leave': (payload) => {
      const { isRunByHand } = (payload ?? {}) as { isRunByHand?: unknown }
      if (!isQueuedTicket(payload)) throw new Error('Invalid start queue ticket.')
      return startQueue.leave({ ...payload, isRunByHand: isRunByHand === true })
    },

    'start-queue:report': (payload, { repository }) => {
      const { outcome } = (payload ?? {}) as { outcome?: unknown }
      if (!isQueuedTicket(payload) || !isStartReport(outcome)) throw new Error('Invalid start report.')
      startQueue.report(repository, payload, outcome)
    },

    'start-queue:list': () => startQueue.list(),

    'lane:script-refusal': async (payload, { repository }) => {
      const { projectPath, laneId, sections } = (payload ?? {}) as { projectPath?: unknown; laneId?: unknown; sections?: unknown }
      if (typeof projectPath !== 'string') throw new Error('Invalid project path.')
      if (typeof laneId !== 'string' || !isLaneSectionList(sections)) throw new Error('Invalid lane script check.')
      const normalized = await assertScannedProjectPath(repository, projectPath)
      const lane = await savedLane(repository, normalized, laneId)
      const refusals = sections.map((section) => laneScriptRefusal(lane, section, dependencies.homeDirectory))
      return refusals.find(Boolean) ?? null
    },

    'script:run': async (payload, { repository }) => {
      const { projectPath } = (payload ?? {}) as { projectPath?: unknown }
      if (typeof projectPath !== 'string') throw new Error('Invalid project path.')
      if (!isHeadlessScriptRequest(payload)) throw new Error('Invalid script run.')
      const { laneId, section, runId, ticketIds, cwd } = payload
      const normalized = await assertScannedProjectPath(repository, projectPath)
      const lane = await savedLane(repository, normalized, laneId)
      const scriptPath = checkedLaneScript(lane, section, dependencies.homeDirectory)
      const board = { projectPath: normalized, databasePath: dependencies.scriptDatabasePath, lane }
      const launch = { runId, scriptPath, homeDirectory: dependencies.homeDirectory }
      if (section === 'orchestrator') {
        const environment = orchestratorScriptEnvironment(board, ticketIds)
        return runHeadlessScript({ ...launch, environment, directory: normalized })
      }
      const [ticket] = await savedTickets(repository, normalized, ticketIds.slice(0, 1))
      if (!ticket) throw new Error('Invalid script run.')
      const directory = await agentRunDirectory(repository, normalized, cwd)
      const worktreePath = directory === normalized ? undefined : directory
      const environment = ticketScriptEnvironment(board, ticket, { branchName: ticket.branchName, worktreePath })
      return runHeadlessScript({ ...launch, environment, directory })
    },

    'script:stop': async (payload) => {
      const { runId } = (payload ?? {}) as { runId?: unknown }
      if (!isUuid(runId)) throw new Error('Invalid script run id.')
      return toPlainJson(await stopHeadlessScript(runId))
    },

    'script:outcomes': async (payload): Promise<ScriptOutcome[]> => {
      const { runs } = (payload ?? {}) as { runs?: unknown }
      if (!isScriptRunRefList(runs)) throw new Error('Invalid script check.')
      const checksTabs = runs.some(({ tabTitle }) => tabTitle !== undefined)
      const processList = checksTabs ? await localProcessHost.listProcesses() : ''
      return runs.map((run) => scriptOutcomeOf(run, processList))
    },

    'lane:prepare-worktrees': async (payload, { repository }) => {
      const { projectPath, tickets, machine, remotePath, isFetched } = (payload ?? {}) as {
        projectPath?: unknown
        tickets?: unknown
        machine?: unknown
        remotePath?: unknown
        isFetched?: unknown
      }
      if (typeof projectPath !== 'string') throw new Error('Invalid project path.')
      if (!Array.isArray(tickets) || tickets.length === 0) throw new Error('No tickets to run.')
      if (!tickets.every(isTicketWorktreeRequest)) throw new Error('Invalid Auto Run ticket.')
      const normalized = await assertScannedProjectPath(repository, projectPath)
      const isRemote = typeof machine === 'string' && isRemoteMachine(machine)
      if (!isRemote) {
        const fetchState = { isFetched: isFetched === true }
        return { worktreePaths: await prepareTicketWorktrees(normalized, tickets, localRunner, fetchState) }
      }
      const remote = resolveRemoteRun(machine, remotePath, await machineSettingsOf(repository))
      const { worktreePaths } = await prepareRemoteRun(remote, tickets, true, () => readOriginUrl(normalized))
      return { worktreePaths }
    },

    'ticket:run-agent': async (payload, { repository, onAgentRetry }) => {
      const { projectPath, agentId, prompt, model, sessionId, runId, sessionName, cwd, machine, remotePath } = (payload ?? {}) as {
        projectPath?: unknown
        agentId?: unknown
        prompt?: unknown
        model?: unknown
        sessionId?: unknown
        runId?: unknown
        sessionName?: unknown
        cwd?: unknown
        machine?: unknown
        remotePath?: unknown
      }
      if (typeof projectPath !== 'string') throw new Error('Invalid project path.')
      if (typeof agentId !== 'string') throw new Error('Invalid agent.')
      if (typeof prompt !== 'string' || !prompt.trim()) throw new Error('Invalid agent prompt.')
      if (model !== undefined && typeof model !== 'string') throw new Error('Invalid agent model.')
      if (sessionId !== undefined && !isUuid(sessionId)) throw new Error('Invalid agent session id.')
      if (runId !== undefined && !isUuid(runId)) throw new Error('Invalid agent run id.')
      if (cwd !== undefined && typeof cwd !== 'string') throw new Error('Invalid agent directory.')
      if (sessionName !== undefined && !isSessionName(sessionName)) throw new Error('Invalid agent session name.')
      // Resolved by id against known agents rather than taking a command from the
      // payload, so the renderer can pick which agent runs but never what binary.
      const agent = availableAgents({}).find((entry) => entry.id === agentId)
      if (!agent) throw new Error(`Unknown agent: ${agentId}`)
      const normalized = await assertScannedProjectPath(repository, projectPath)
      const onRetry = (notice: { attempt: number; of: number; delayMs: number }) => onAgentRetry({ sessionId, ...notice })
      const isRemote = typeof machine === 'string' && isRemoteMachine(machine)
      if (!isRemote) {
        const runDirectory = await agentRunDirectory(repository, normalized, cwd)
        const options = { model, sessionId, runId, sessionName, onRetry }
        return toPlainJson(await runAgentHeadlessWithRetry(agent, prompt, runDirectory, dependencies.homeDirectory, options))
      }
      const remote = resolveRemoteRun(machine, remotePath, await machineSettingsOf(repository))
      const { remoteRoot } = await prepareRemoteRun(remote, [], false, () => readOriginUrl(normalized))
      const remoteDirectory = remoteRunDirectory(remoteRoot, cwd)
      const remoteOptions = { model, sessionId, runId, sessionName, onRetry, remote: remote.machine }
      const remoteResult = await runAgentHeadlessWithRetry(agent, prompt, remoteDirectory, dependencies.homeDirectory, remoteOptions)
      return toPlainJson(remoteResult)
    },

    'agent:start-background': async (payload, { repository }) => {
      const { projectPath, agentId, prompt, model, sessionName, machine, remotePath } = (payload ?? {}) as {
        projectPath?: unknown
        agentId?: unknown
        prompt?: unknown
        model?: unknown
        sessionName?: unknown
        machine?: unknown
        remotePath?: unknown
      }
      if (typeof prompt !== 'string' || !prompt.trim()) throw new Error('Invalid agent prompt.')
      if (model !== undefined && typeof model !== 'string') throw new Error('Invalid agent model.')
      if (!isSessionName(sessionName)) throw new Error('Invalid agent session name.')
      const agent = backgroundAgentOf(repository, agentId)
      const place = await backgroundRunPlace(repository, projectPath, machine, remotePath)
      const options = { model, sessionName, remote: place.remote }
      return toPlainJson(await startBackgroundAgent(agent, prompt, place.directory, dependencies.homeDirectory, options))
    },

    'agent:stop-background': async (payload, { repository }) => {
      const { projectPath, agentId, backgroundId, machine, remotePath } = (payload ?? {}) as {
        projectPath?: unknown
        agentId?: unknown
        backgroundId?: unknown
        machine?: unknown
        remotePath?: unknown
      }
      if (!isBackgroundId(backgroundId)) throw new Error('Invalid background session id.')
      const agent = backgroundAgentOf(repository, agentId)
      const place = await backgroundRunPlace(repository, projectPath, machine, remotePath)
      return toPlainJson(await stopBackgroundAgent(agent, backgroundId, place.directory, dependencies.homeDirectory, place.remote))
    },

    'agent:kill-ticket-run': async (payload, { repository }) => {
      const { projectPath, sessionId, machine } = (payload ?? {}) as {
        projectPath?: unknown
        sessionId?: unknown
        machine?: unknown
      }
      if (typeof projectPath !== 'string') throw new Error('Invalid project path.')
      if (!isUuid(sessionId)) throw new Error('Invalid agent session id.')
      await assertScannedProjectPath(repository, projectPath)
      const isRemote = typeof machine === 'string' && isRemoteMachine(machine)
      const host = isRemote ? remoteProcessHost(resolveMachine(machine, await machineSettingsOf(repository))) : localProcessHost
      const kill = killAgentSession(host, sessionWordRunsOf(sessionId))
      const sessionKilled = kill.then((result) => result.outcome !== 'failed')
      killHeadlessRun(sessionId, sessionKilled)
      return toPlainJson(await kill)
    },

    'agent:stop-headless-run': async (payload) => {
      const { runId } = (payload ?? {}) as { runId?: unknown }
      if (!isUuid(runId)) throw new Error('Invalid agent run id.')
      return toPlainJson(await stopHeadlessAgentRun(runId))
    },

    'agent:sessions-alive': async (payload) => {
      const { sessionIds } = (payload ?? {}) as { sessionIds?: unknown }
      if (!Array.isArray(sessionIds) || !sessionIds.every(isUuid)) throw new Error('Invalid agent session ids.')
      return sessionLiveness(localProcessHost, sessionIds.map(sessionWordRunsOf))
    },

    'agent:orchestrator-alive': async (payload, { repository }) => {
      const { title, agentId, isOnOtherMachine } = (payload ?? {}) as { title?: unknown; agentId?: unknown; isOnOtherMachine?: unknown }
      const tabTitle = usableTabTitle(title)
      if (!tabTitle || typeof isOnOtherMachine !== 'boolean') throw new Error('Invalid orchestrator check.')
      const agents = availableAgents(await repository.peekState())
      const orchestratorAgent = agents.find((agent) => agent.id === agentId)
      if (!orchestratorAgent) throw new Error(`Unknown agent: ${String(agentId)}`)
      if (isJustOpened(orchestratorTabOpenedAt, tabTitle)) return 'alive'
      const processList = await localProcessHost.listProcesses().catch(() => '')
      const openedCommand = openedOrchestratorCommands.get(tabTitle)
      const namesSession = (agent: Agent) => {
        const nameWords = agentSessionNameWords(agent, tabTitle, shellQuote)
        return nameWords.length > 0 && (openedCommand === undefined || openedCommand.includes(nameWords.join(' ')))
      }
      const isNamed = openedCommand === undefined ? namesSession(orchestratorAgent) : agents.some(namesSession)
      return orchestratorLiveness(processList, { title: tabTitle, agents, showsName: isNamed && !isOnOtherMachine })
    },

    'agent:running-background': async (payload, { repository }) => {
      const { projectPath, agentId, machine, remotePath } = (payload ?? {}) as {
        projectPath?: unknown
        agentId?: unknown
        machine?: unknown
        remotePath?: unknown
      }
      const agent = backgroundAgentOf(repository, agentId)
      const place = await backgroundRunPlace(repository, projectPath, machine, remotePath)
      return runningBackgroundIds(agent, place.directory, dependencies.homeDirectory, place.remote)
    },

    'app:started-at': () => dependencies.startedAt,
    'app:ticket-tracker': () => dependencies.ticketTracker(),

    'machines:list': async (_payload, { repository }) => toPlainJson(await machineSettingsOf(repository)),
    'machines:save': async (machine, { repository }) => toPlainJson(await saveMachine(repository, machine, listConfigHosts)),
    'machines:remove': async (machineId, { repository }) => toPlainJson(await removeMachine(repository, machineId, listConfigHosts)),
    'machines:set-config': async (configPath, { repository }) =>
      toPlainJson(await setSshConfigPath(repository, configPath, listConfigHosts)),
    'machines:set-remote-path': async (request, { repository }) =>
      toPlainJson(await setRemoteRepoPath(repository, request, listConfigHosts)),
    'machines:test': async (machineRef, { repository }) => {
      const machine = resolveMachine(machineRef, await machineSettingsOf(repository))
      return testConnection(machine)
    },

    // Read-only: lists tab titles, never launches or touches a terminal.
    'terminal:tabs-alive': async (payload) => {
      const { targetId, titles, requiresListing } = (payload ?? {}) as { targetId?: unknown; titles?: unknown; requiresListing?: unknown }
      if (typeof targetId !== 'string' || !isStringArray(titles)) throw new Error('Invalid tab check.')
      const listArgs = process.platform === 'darwin' ? tabTitlesOsascriptArgs(targetId) : undefined
      const listing = listArgs ? await run('osascript', listArgs).catch(() => undefined) : undefined
      const listingFailed = listArgs !== undefined && listing === undefined
      const openTitles = listing === undefined ? undefined : listing.split('\n').filter(Boolean)
      const canBeClosed = process.platform === 'darwin' && !openTitles?.length
      const isTerminalClosed = canBeClosed && !(await isTerminalRunning(targetId))
      if (requiresListing === true && listingFailed && !isTerminalClosed) {
        throw new Error('The terminal did not list its tabs.')
      }
      const titleLiveness = tabLiveness(isTerminalClosed ? [] : openTitles, titles, isTerminalClosed || missingTitleMeansGone(targetId))
      return withExitMarkers(tabExitMarkerDirectory, titles.map(usableTabTitle), titleLiveness)
    },

    'terminal:focus-tab': async (payload): Promise<TabFocusResult> => {
      const { targetId, title } = terminalTabOf(payload, 'Invalid tab focus.')
      if (process.platform !== 'darwin') return 'unsupported'
      if (targetId === 'warp') {
        const warpRunning = await run('osascript', appRunningOsascriptArgs('Warp'))
        if (warpRunning !== 'true') return 'not-found'
        await run('open', ['-a', 'Warp'])
        return 'focused'
      }
      const focusArgs = focusTabOsascriptArgs(targetId, title)
      if (!focusArgs) return 'unsupported'
      const focusResult = await run('osascript', focusArgs)
      return focusResult === 'focused' ? 'focused' : 'not-found'
    },

    'terminal:find-tab': async (payload): Promise<TabFind> => {
      const { targetId, title } = terminalTabOf(payload, 'Invalid tab search.')
      return findTab(targetId, title, { runOsascript })
    },

    'terminal:close-tab': async (payload): Promise<TabClose> => {
      const { targetId, title } = terminalTabOf(payload, 'Invalid tab close.')
      const { reference, isAgentEnded } = payload as { reference?: unknown; isAgentEnded?: unknown }
      if (typeof reference !== 'string' || !reference) throw new Error('Invalid tab close.')
      const closeTab = isAgentEnded === true ? closeEndedTab : endAndCloseTab
      return toPlainJson(await closeTab(targetId, title, reference, { runOsascript }))
    },

    // Computed live on every call: nothing is cached or stored, so an open of the
    // panel always shows current numbers. One repo failing only blanks its own row.
    'metrics:get': async (payload, { repository }) => {
      const requestedPaths = (payload as { projectPaths?: unknown } | null)?.projectPaths
      if (!isStringArray(requestedPaths)) throw new Error('Invalid project paths.')

      const windows = metricWindows(new Date())
      const normalizedPaths = requestedPaths.map(normalizePath)
      const projects = await repository.closedTicketMetrics(normalizedPaths, windows)
      const projectPaths = projects.map((project) => project.projectPath)

      const prsFor = async (githubUrl: string | undefined) => {
        if (!githubUrl) return undefined
        try {
          const { owner, repo } = parseGithubRepo(githubUrl)
          return await prCounts(owner, repo, windows, requestGithub)
        } catch (error) {
          return { error: error instanceof Error ? error.message : String(error) }
        }
      }
      const agentCountsRequest = runningAgentsByProject(projectPaths).catch(() => undefined)
      const prRequests = Promise.all(projects.map((project) => prsFor(project.githubUrl)))
      const [agentCounts, prs] = await Promise.all([agentCountsRequest, prRequests])

      return projects.map(({ githubUrl: _githubUrl, ...project }, index) => ({
        ...project,
        prs: prs[index],
        agentsRunning: agentCounts ? agentCounts[project.projectPath] : null
      }))
    },

    'metrics:report': async (payload, caller): Promise<ReportResult> => {
      const { repository } = caller
      const request = parseReportRequest(payload)
      const projectPath = normalizePath(request.projectPath)
      const completedWork = await repository.completedWorkOf(projectPath)
      if (!completedWork) throw new Error('Unknown project.')
      const { pickSavePath, renderPdf } = dependencies
      if (!pickSavePath || !renderPdf) throw new Error('Reports can only be saved from the desktop app.')

      const defaultName = reportFileName(completedWork.name, request.format, request.start, request.end)
      const savePath = await pickSavePath(defaultName, request.format, caller)
      if (!savePath) return { cancelled: true }

      const today = localDay(new Date())
      const reportInput = { items: completedWork.items, start: request.start, end: request.end, today }
      if (request.format === 'csv') {
        writeFileSync(savePath, reportCsv(buildReportData(reportInput)), 'utf8')
        return { path: savePath }
      }

      const range = reportRange(completedWork.items, today, request.start, request.end)
      const [pullRequestResult, sprintStartDay] = await Promise.all([
        reportPullRequests(completedWork.githubUrl, range),
        firstCommitDay(projectPath)
      ])
      const data = buildReportData({ ...reportInput, pullRequests: pullRequestResult.pullRequests, firstCommitDay: sprintStartDay })
      const unavailableReason = 'unavailableReason' in pullRequestResult ? pullRequestResult.unavailableReason : undefined
      const pdf = await renderPdf(reportHtml(data, completedWork.name, unavailableReason))
      writeFileSync(savePath, pdf)
      return { path: savePath }
    },

    'project:fetch-github': async (githubUrl) => {
      if (typeof githubUrl !== 'string') throw new Error('Invalid GitHub URL.')
      const { owner, repo } = parseGithubRepo(githubUrl)

      const data = await requestGithub<{
        default_branch?: string
        open_issues_count?: number
        stargazers_count?: number
        forks_count?: number
        description?: string | null
        pushed_at?: string
      }>(`/repos/${owner}/${repo}`)

      return toPlainJson({
        defaultBranch: data.default_branch ?? 'main',
        openIssues: data.open_issues_count ?? 0,
        stars: data.stargazers_count ?? 0,
        forks: data.forks_count ?? 0,
        description: data.description ?? undefined,
        pushedAt: data.pushed_at,
        fetchedAt: new Date().toISOString()
      })
    },

    // A pasted PR URL wins and is read against its own repo; otherwise the newest
    // PR opened from the ticket's branch. Assumes that branch lives in the same
    // repo — PRs from forks are not found. A saved URL is also what an earlier
    // branch lookup leaves behind, so a closed PR from the ticket's own branch
    // falls through to the lookup to pick up a newer PR reopened on that branch.
    'ticket:fetch-pull-request': async (payload) => {
      const { githubUrl, branchName, pullRequestUrl } = (payload ?? {}) as Record<string, unknown>
      if (typeof githubUrl !== 'string') throw new Error('Invalid GitHub URL.')
      if (typeof branchName !== 'string') throw new Error('Invalid branch name.')
      if (pullRequestUrl !== undefined && typeof pullRequestUrl !== 'string') {
        throw new Error('Invalid pull request URL.')
      }

      const pullRequest = await findTicketPullRequest(requestGithub, { githubUrl, branchName, pullRequestUrl })
      return pullRequest ? toPlainJson(toPullRequestStatus(pullRequest)) : null
    },

    'project:fetch-github-issues': async (request) => {
      const { githubUrl, since } = (request ?? {}) as Record<string, unknown>
      if (typeof githubUrl !== 'string') throw new Error('Invalid GitHub URL.')
      const sinceIsValid = since === undefined || (typeof since === 'string' && !Number.isNaN(Date.parse(since)))
      if (!sinceIsValid) throw new Error('Invalid since date.')
      const { owner, repo } = parseGithubRepo(githubUrl)

      type GithubIssueResponse = {
        number: number
        title: string
        body?: string | null
        html_url: string
        state_reason?: string | null
        pull_request?: unknown
      }

      // ponytail: 5 pages (500 issues per state) is far past any board that stays
      // readable. Raise the cap if a real repo ever hits it.
      const MAX_PAGES = 5
      const PER_PAGE = 100
      const fetchIssuePages = async (stateQuery: string) => {
        const issues: GithubIssueResponse[] = []
        for (let page = 1; page <= MAX_PAGES; page += 1) {
          const query = `${stateQuery}&per_page=${PER_PAGE}&page=${page}`
          const batch = await requestGithub<GithubIssueResponse[]>(`/repos/${owner}/${repo}/issues?${query}`)
          issues.push(...batch)
          if (batch.length < PER_PAGE) break
        }
        // The issues endpoint returns pull requests too; only real issues become tickets.
        return issues.filter((issue) => !issue.pull_request)
      }
      const toIssue = (issue: GithubIssueResponse) => ({
        number: issue.number,
        title: issue.title,
        body: issue.body ?? '',
        htmlUrl: issue.html_url
      })

      // No `since` means no imported tickets yet, so there is nothing a closed issue could update.
      // Newest-updated first, so a recently closed old issue lands inside the page cap.
      const closedQuery = `state=closed&sort=updated&direction=desc&since=${encodeURIComponent(String(since))}`
      const [openIssues, closedIssues] = await Promise.all([
        fetchIssuePages('state=open'),
        since ? fetchIssuePages(closedQuery) : []
      ])
      return toPlainJson({
        open: openIssues.map(toIssue),
        closed: closedIssues.map((issue) => ({ ...toIssue(issue), stateReason: issue.state_reason ?? null }))
      })
    },

    'project:read-readme': async (projectPath, { repository }) => {
      if (typeof projectPath !== 'string') throw new Error('Invalid project path.')
      const normalized = await assertScannedProjectPath(repository, projectPath)
      if (!statSync(normalized).isDirectory()) throw new Error('Project path is not a directory.')

      const readmeName = readdirSync(normalized).find((entry) => /^readme(\.|$)/i.test(entry))
      if (!readmeName) return { content: null, fileName: null }

      const readmePath = path.join(normalized, readmeName)
      if (!statSync(readmePath).isFile()) return { content: null, fileName: null }
      return toPlainJson({ content: readFileSync(readmePath, 'utf8'), fileName: readmeName })
    },

    'lane:read-markdown-context': async (request, { repository }) => {
      const { kind, projectPath, laneName, filePath: requestedFilePath } = (request ?? {}) as Record<string, unknown>
      const fields = [projectPath, laneName, requestedFilePath]
      const fieldsAreStrings = fields.every((field) => typeof field === 'string')
      const kindIsKnown = kind === 'agent' || kind === 'orchestrator'
      if (!fieldsAreStrings || !kindIsKnown) throw new Error('Invalid read request.')

      const normalized = await assertScannedProjectPath(repository, projectPath as string)
      const target = {
        kind: kind as LaneMarkdownKind,
        projectPath: normalized,
        laneName: laneName as string,
        filePath: requestedFilePath as string
      }
      let filePath: string
      try {
        filePath = resolveAgentMarkdownPath(target)
      } catch {
        return null
      }
      let realFilePath: string
      try {
        realFilePath = realpathSync(filePath)
      } catch {
        return null
      }
      const scanDirectories = await scanDirectoriesOf(repository)
      const realScanDirectories = scanDirectories.map(realPathOrSelf)
      if (!isInsideAny(realFilePath, realScanDirectories)) return null
      const content = readLaneMarkdownContext(target.kind, realFilePath)
      return content.trim() ? toPlainJson({ filePath, content }) : null
    }
  }
}
