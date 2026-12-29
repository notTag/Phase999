import { existsSync } from 'node:fs'
import path from 'node:path'

import type { LanePromptFolderStatus, LanePromptFolderUser } from '../src/shared/bridgeApi.js'
import { SWIMLANE_PROMPT_DIRECTORY, laneFolderName, type SwimLane } from '../src/shared/projectTypes.js'
import { defaultLaneFolderPath } from './agentMarkdown.js'
import type { StateStorage } from './storage/storage.js'

export type TrashItem = (targetPath: string) => Promise<void>

export interface FolderLanes {
  liveLanes: SwimLane[]
  inactiveWorkflows: { name: string; lanes: SwimLane[] }[]
}

export const loadFolderLanes = async (
  repository: Pick<StateStorage, 'lanesOf' | 'inactiveWorkflowLanes'>,
  projectPath: string
): Promise<FolderLanes> => {
  const positionedLanes = await repository.lanesOf(projectPath)
  const inactiveWorkflows = await repository.inactiveWorkflowLanes(projectPath)
  return { liveLanes: positionedLanes.map(({ lane }) => lane), inactiveWorkflows }
}

const sameFolderName = (first: string, second: string) =>
  laneFolderName(first).toLowerCase() === laneFolderName(second).toLowerCase()

const isInsideFolder = (folderPath: string, filePath: string) => {
  const relativePath = path.relative(folderPath.toLowerCase(), filePath.toLowerCase())
  return relativePath !== '' && !relativePath.startsWith('..') && !path.isAbsolute(relativePath)
}

const customPromptPaths = (projectPath: string, lane: SwimLane) =>
  [lane.agentFilePath, lane.orchestratorFilePath ?? '']
    .map((filePath) => filePath.trim())
    .filter(Boolean)
    .map((filePath) => path.resolve(projectPath, filePath))

const laneUsingFolder = (
  lanes: SwimLane[],
  projectPath: string,
  laneName: string,
  folderPath: string
): SwimLane | undefined =>
  lanes.find(
    (lane) =>
      sameFolderName(lane.name, laneName) ||
      customPromptPaths(projectPath, lane).some((filePath) => isInsideFolder(folderPath, filePath))
  )

const folderUser = (
  { liveLanes, inactiveWorkflows }: FolderLanes,
  projectPath: string,
  laneName: string,
  folderPath: string,
  deletedLaneId?: string
): LanePromptFolderUser | undefined => {
  const otherLiveLanes = liveLanes.filter((lane) => lane.id !== deletedLaneId)
  const liveLane = laneUsingFolder(otherLiveLanes, projectPath, laneName, folderPath)
  if (liveLane) return { kind: 'lane', name: liveLane.name }

  const workflow = inactiveWorkflows.find((candidate) =>
    laneUsingFolder(candidate.lanes, projectPath, laneName, folderPath)
  )
  return workflow ? { kind: 'workflow', name: workflow.name } : undefined
}

const assertDirectlyUnderPromptDirectory = (projectPath: string, folderPath: string) => {
  const promptDirectory = path.join(path.resolve(projectPath), SWIMLANE_PROMPT_DIRECTORY)
  if (path.dirname(folderPath) !== promptDirectory) throw new Error('Prompt folder is outside SwimlaneAgentPrompt/.')
}

const inspectPromptFolder = (
  folderLanes: FolderLanes,
  projectPath: string,
  laneName: string,
  deletedLaneId?: string
) => {
  const folderPath = defaultLaneFolderPath(projectPath, laneName)
  assertDirectlyUnderPromptDirectory(projectPath, folderPath)
  const status: LanePromptFolderStatus = {
    folder: `${SWIMLANE_PROMPT_DIRECTORY}/${laneFolderName(laneName)}/`,
    exists: existsSync(folderPath),
    sharedWith: folderUser(folderLanes, projectPath, laneName, folderPath, deletedLaneId)
  }
  return { folderPath, status }
}

export const promptFolderStatus = (
  folderLanes: FolderLanes,
  projectPath: string,
  laneName: string,
  deletedLaneId?: string
): LanePromptFolderStatus => inspectPromptFolder(folderLanes, projectPath, laneName, deletedLaneId).status

export const trashPromptFolder = async (
  repository: StateStorage,
  projectPath: string,
  laneName: string,
  trashItem: TrashItem
): Promise<void> => {
  const folderLanes = await loadFolderLanes(repository, projectPath)
  const { folderPath, status } = inspectPromptFolder(folderLanes, projectPath, laneName)
  if (!status.exists) throw new Error(`${status.folder} doesn't exist.`)
  if (status.sharedWith) {
    throw new Error(`${status.folder} is still used by ${status.sharedWith.kind} ${status.sharedWith.name}.`)
  }
  await trashItem(folderPath)
}
