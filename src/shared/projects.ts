import type { ProjectBoard } from './board.js'
import type { Agent } from './agents.js'
import type { BoardPreferences } from './preferences.js'

export type ProjectStatus = 'active' | 'ongoing' | 'paused' | 'completed' | 'archived' | 'hidden' | 'unknown'

export type ProjectPriority = 'high' | 'medium' | 'low' | 'none'

export const statusOptions: Array<{ value: ProjectStatus; label: string }> = [
  { value: 'active', label: 'Active' },
  { value: 'ongoing', label: 'Ongoing' },
  { value: 'paused', label: 'Paused' },
  { value: 'completed', label: 'Completed' },
  { value: 'archived', label: 'Archived' },
  { value: 'hidden', label: 'Hidden' },
  { value: 'unknown', label: 'Unknown' }
]

export const priorityOptions: Array<{ value: ProjectPriority; label: string }> = [
  { value: 'high', label: 'High' },
  { value: 'medium', label: 'Medium' },
  { value: 'low', label: 'Low' },
  { value: 'none', label: 'None' }
]

export type ProjectSource = 'first-party' | 'third-party'

export interface ProjectGithubData {
  defaultBranch: string
  openIssues: number
  stars: number
  forks: number
  description?: string
  pushedAt?: string
  fetchedAt: string
}

export interface ProjectRecord {
  path: string
  name: string
  status: ProjectStatus
  priority: ProjectPriority
  notes: string
  source: ProjectSource
  packageManager?: string
  githubUrl?: string
  github?: ProjectGithubData
  hasGit: boolean
  hasPackageJson: boolean
  hasReadme: boolean
  lastModifiedAt?: string
  lastScannedAt: string
  archived?: boolean
  statusBeforeHidden?: ProjectStatus
}

export interface ProjectSnapshot {
  projects: ProjectRecord[]
  scannedAt?: string
  failures: ScanFailure[]
}

// One local user today. Every persisted row carries a user id so multi-user is a
// matter of adding rows, not reshaping tables.
export const DEFAULT_USER_ID = 'local'

export const DEFAULT_USER_NAME = 'Local'

export interface User {
  id: string
  name: string
}

export interface Phase999State {
  // Who this app instance is acting as. Projects and tickets are shared, so this
  // identifies the assignee, not an owner of the data.
  userId: string
  users: User[]
  version: number
  updatedAt: string
  scanDirectories: string[]
  hiddenPaths: string[]
  thirdPartyPaths: string[]
  snapshot: ProjectSnapshot
  // Keyed by project path. Optional so state saved before boards existed still loads.
  boards?: Record<string, ProjectBoard>
  // Also keyed by project path, but per-user rather than shared — see BoardPreferences.
  boardPreferences?: Record<string, BoardPreferences>
  // Per-user confirmed theme. Undefined until the user picks one.
  themeId?: string
  onboardingSkipped?: boolean
  defaultAgentOrchestratorPrompt?: string
  // Extra agents offered on every board beside DEFAULT_AGENT. Optional and empty
  // by default — see availableAgents.
  agents?: Agent[]
}

export interface ScanFailure {
  path: string
  message: string
}

export interface ScanProgress {
  directoriesSeen: number
  currentPath: string
}

export interface ScanResult {
  snapshot: ProjectSnapshot
  failures: ScanFailure[]
}

export const createSeedState = (): Phase999State => ({
  userId: DEFAULT_USER_ID,
  users: [{ id: DEFAULT_USER_ID, name: DEFAULT_USER_NAME }],
  version: 1,
  updatedAt: new Date().toISOString(),
  scanDirectories: [],
  hiddenPaths: [],
  thirdPartyPaths: [],
  snapshot: {
    scannedAt: undefined,
    failures: [],
    projects: [
      {
        path: '/Users/example/Projects/sample-app',
        name: 'sample-app',
        status: 'unknown',
        priority: 'none',
        notes: 'Seed project shown until your first scan succeeds.',
        source: 'first-party',
        packageManager: 'npm',
        githubUrl: 'https://github.com/example/sample-app',
        hasGit: true,
        hasPackageJson: true,
        hasReadme: true,
        lastModifiedAt: undefined,
        lastScannedAt: new Date().toISOString()
      }
    ]
  }
})

const withStatus = (project: ProjectRecord, status: ProjectStatus): ProjectRecord => {
  if (status !== 'hidden') return { ...project, status, statusBeforeHidden: undefined }
  if (project.status === 'hidden') return project
  return { ...project, status, statusBeforeHidden: project.status }
}

export const setProjectStatus = (state: Phase999State, projectPath: string, status: ProjectStatus): Phase999State => {
  const otherHiddenPaths = state.hiddenPaths.filter((entry) => entry !== projectPath)
  const projects = state.snapshot.projects.map((project) =>
    project.path === projectPath ? withStatus(project, status) : project
  )
  return {
    ...state,
    hiddenPaths: status === 'hidden' ? [...otherHiddenPaths, projectPath] : otherHiddenPaths,
    snapshot: { ...state.snapshot, projects }
  }
}

export const mergeScannedProjects = (
  previous: Phase999State,
  scannedProjects: ProjectRecord[],
  failures: ScanFailure[]
): Phase999State => {
  const existingByPath = new Map(previous.snapshot.projects.map((project) => [project.path, project]))
  // Only the very first scan qualifies. A known path means an older state that
  // lost its scannedAt, not a new user.
  const isFirstEverScan =
    !previous.snapshot.scannedAt && scannedProjects.every((project) => !existingByPath.has(project.path))
  const firstFirstPartyProject = scannedProjects.find((project) => project.source === 'first-party')
  const firstAddedPath = isFirstEverScan ? firstFirstPartyProject?.path : undefined
  const projects = scannedProjects.map((project) => {
    const existing = existingByPath.get(project.path)
    const scannedStatus: ProjectStatus = project.path === firstAddedPath ? 'active' : project.status
    return {
      ...project,
      status: existing?.status ?? scannedStatus,
      priority: existing?.priority ?? project.priority,
      notes: existing?.notes ?? project.notes,
      statusBeforeHidden: existing?.statusBeforeHidden,
      githubUrl: project.githubUrl ?? existing?.githubUrl,
      github: existing?.github ?? project.github
    }
  })
  // A scan never finds archived projects (they sit outside every scan
  // directory) or hidden ones (the scanner skips hidden paths). Dropping what
  // the scan missed would delete them and their boards — carry them over.
  const scannedPaths = new Set(scannedProjects.map((project) => project.path))
  const isSkippedByScan = (project: ProjectRecord) =>
    project.archived || isInsideAny(project.path, previous.hiddenPaths)
  const unscannedProjects = previous.snapshot.projects.filter(
    (project) => isSkippedByScan(project) && !scannedPaths.has(project.path)
  )

  return {
    ...previous,
    updatedAt: new Date().toISOString(),
    snapshot: {
      scannedAt: new Date().toISOString(),
      projects: [...projects, ...unscannedProjects],
      failures
    }
  }
}

const isInsideAny = (target: string, parents: string[]) =>
  parents.some((parent) => target === parent || target.startsWith(`${parent}/`))

// What the user sees as deleting a scan directory archives its projects
// instead: nothing is ever destroyed, so re-adding the folder brings it all
// back. Projects still covered by a remaining (nested) scan directory stay put.
export const removeScanDirectory = (state: Phase999State, directory: string): Phase999State => {
  const remainingDirectories = state.scanDirectories.filter((entry) => entry !== directory)
  const isOrphaned = (target: string) =>
    isInsideAny(target, [directory]) && !isInsideAny(target, remainingDirectories)
  const projects = state.snapshot.projects.map((project) =>
    isOrphaned(project.path) ? { ...project, archived: true } : project
  )
  return { ...state, scanDirectories: remainingDirectories, snapshot: { ...state.snapshot, projects } }
}

// Re-adding a directory brings back whatever was archived under it, with its
// notes, status, priority and board exactly as they were left.
export const addScanDirectory = (state: Phase999State, directory: string): Phase999State => {
  const scanDirectories = [...new Set([...state.scanDirectories, directory])]
  const projects = state.snapshot.projects.map((project) =>
    project.archived && isInsideAny(project.path, [directory]) ? { ...project, archived: false } : project
  )
  return { ...state, scanDirectories, snapshot: { ...state.snapshot, projects } }
}

export const restoreProject = (state: Phase999State, projectPath: string): Phase999State => {
  const scanDirectories = [...new Set([...state.scanDirectories, projectPath])]
  const projects = state.snapshot.projects.map((project) =>
    project.path === projectPath ? { ...project, archived: false } : project
  )
  return { ...state, scanDirectories, snapshot: { ...state.snapshot, projects } }
}

// Metrics panel (#27). Window starts are ISO timestamps, computed in the main
// process from local time.
export interface MetricWindows {
  today: string
  week: string
  month: string
  year: string
}

export type MetricWindowCounts = Record<keyof MetricWindows, number>

export interface ProjectPrMetrics {
  open: number
  merged: MetricWindowCounts
}

export interface ProjectMetrics {
  projectPath: string
  name: string
  closed: MetricWindowCounts
  hasClosingLanes: boolean
  // undefined: the project has no GitHub repo, so there is nothing to count.
  prs?: ProjectPrMetrics | { error: string }
  // null when the process listing failed.
  agentsRunning: number | null
}
