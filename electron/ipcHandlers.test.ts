import { execFileSync, spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest'

import { createSeedState, UNASSIGNED_LANE_ID, type MachineSettings, type Phase999State, type SwimLane, type Ticket } from '../src/shared/projectTypes.js'
import { baseLaneId, laneWithBaseId } from '../src/shared/laneIds.js'
import type { AutoRunLaunchResult } from '../src/shared/bridgeApi.js'
import type { StartQueueEvent } from '../src/shared/startQueue.js'
import { localProcessHost } from './agentSessionKill.js'
import { assertScannedProjectPath, createIpcHandlers, type CallContext } from './ipcHandlers.js'
import { run as runCommand } from './launchers.js'
import { readMachineSettings } from './machines.js'
import { runningAgentsByProject } from './metrics.js'
import { prepareRemoteRun } from './sshHosts.js'
import { UP_CHECK_INTERVAL_MS } from './startQueue.js'
import { ApiClient } from './storage/apiClient.js'
import { StateRepository } from './storage/stateRepository.js'
import type { StateStorage } from './storage/storage.js'
import { openStorage, queryRows, usesApi } from './storage/testing/backends.js'

vi.mock('./metrics.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./metrics.js')>()
  return { ...actual, runningAgentsByProject: vi.fn(actual.runningAgentsByProject) }
})

vi.mock('./sshHosts.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./sshHosts.js')>()
  return { ...actual, prepareRemoteRun: vi.fn(actual.prepareRemoteRun) }
})

vi.mock('./launchers.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./launchers.js')>()
  return { ...actual, run: vi.fn(actual.run) }
})

const nextMillisecond = () => {
  const startedAt = Date.now()
  return vi.waitUntil(() => Date.now() > startedAt, { interval: 1 })
}

const createdRoots: string[] = []
const openedTerminalTabs = vi.fn(async () => undefined)

afterEach(() => {
  expect(openedTerminalTabs).not.toHaveBeenCalled()
  openedTerminalTabs.mockClear()
  vi.mocked(runningAgentsByProject).mockReset()
  for (const root of createdRoots.splice(0)) rmSync(root, { recursive: true, force: true })
})

const reviewLane: SwimLane = { id: 'review', name: 'In Review', agentPrompt: 'Review it.', agentFilePath: '', autoRunModel: 'opus' }

type HandlerDependencies = Parameters<typeof createIpcHandlers>[0]

const setUp = async (sourceLanes: SwimLane[] = [reviewLane], startLimit: Pick<HandlerDependencies, 'agentStartLimit' | 'onAgentStartLimitChange'> = {}) => {
  const root = mkdtempSync(path.join(tmpdir(), 'ipc-handlers-test-'))
  createdRoots.push(root)
  const scanDirectory = path.join(root, 'Projects')
  const sourcePath = path.join(scanDirectory, 'source')
  const targetPath = path.join(scanDirectory, 'target')
  mkdirSync(sourcePath, { recursive: true })
  mkdirSync(targetPath, { recursive: true })
  const seed = createSeedState()
  const project = seed.snapshot.projects[0]
  const userDataPath = path.join(root, 'userData')
  const repository = openStorage(userDataPath)
  await repository.saveState({
    ...seed,
    scanDirectories: [scanDirectory],
    snapshot: {
      ...seed.snapshot,
      projects: [
        { ...project, path: sourcePath, name: 'Source' },
        { ...project, path: targetPath, name: 'Target' }
      ]
    },
    boards: {
      [sourcePath]: { lanes: sourceLanes, tickets: [] },
      [targetPath]: { lanes: [{ id: 'idea', name: 'Idea', agentPrompt: '', agentFilePath: '' }], tickets: [] }
    }
  })
  const handlers = createIpcHandlers({
    homeDirectory: root,
    attachmentsRoot: path.join(root, 'attachments'),
    startedAt: new Date().toISOString(),
    ticketTracker: () => ({}),
    scriptDatabasePath: usesApi ? undefined : path.join(root, 'phase999.sqlite'),
    tabExitMarkerDirectory: path.join(root, 'tab-exits'),
    pickDirectory: async () => null,
    writeClipboard: () => undefined,
    openPath: async () => '',
    trashItem: async () => undefined,
    listSshConfigHosts: () => ['box'],
    commandRunners: { iterm2: openedTerminalTabs },
    ...startLimit
  })
  const callFrom = (storage: StateStorage, channel: keyof typeof handlers, payload?: unknown): Promise<any> =>
    Promise.resolve(handlers[channel](payload, { repository: storage } as unknown as CallContext))
  const call = (channel: keyof typeof handlers, payload?: unknown) => callFrom(repository, channel, payload)
  return { call, callFrom, handlers, repository, sourcePath, targetPath, scanDirectory, userDataPath }
}

const failNextSaveAfterPrompts = (fail: () => never) => {
  if (!usesApi) {
    const savingStep = StateRepository.prototype as unknown as { markWorkflowSynced: () => void }
    return vi.spyOn(savingStep, 'markWorkflowSynced').mockImplementation(fail)
  }
  const send = ApiClient.prototype.send
  return vi.spyOn(ApiClient.prototype, 'send').mockImplementation(function (this: ApiClient, method, apiPath, request) {
    const savesPrompts = 'revision' in ((request?.body ?? {}) as object)
    return savesPrompts ? fail() : send.call(this, method, apiPath, request)
  } as typeof send)
}

const laneFile = (projectPath: string, fileName: string) =>
  path.join(projectPath, 'SwimlaneAgentPrompt', 'In-Review', fileName)

const reviewFlowCopy = (projectPath: string, fileName: string) =>
  path.join(projectPath, 'SwimlaneAgentPrompt', 'In-Review-Review-Flow', fileName)

describe('workflow-store:* handlers (#204)', () => {
  type State = Phase999State

  const publishedReviewFlow = async (call: Awaited<ReturnType<typeof setUp>>['call'], sourcePath: string) => {
    mkdirSync(path.dirname(laneFile(sourcePath, 'AgentPrompt.md')), { recursive: true })
    writeFileSync(laneFile(sourcePath, 'AgentPrompt.md'), '# Review agent', 'utf8')
    writeFileSync(laneFile(sourcePath, 'AgentOrchestratorPrompt.md'), '# Review orchestrator', 'utf8')
    const entry = await publishedWorkflow(call, sourcePath)
    return { entry, workflowId: entry.workflowId, reviewId: entry.reviewId }
  }

  const publishedWorkflow = async (call: Awaited<ReturnType<typeof setUp>>['call'], sourcePath: string) => {
    const cloned = await call('workflow:clone', { projectPath: sourcePath, name: 'Review Flow' }) as State
    const workflowId = reviewFlowOf(cloned, sourcePath)?.id ?? ''
    const reviewId = reviewFlowOf(cloned, sourcePath)?.lanes[0].id ?? ''
    await call('workflow-store:publish', { projectPath: sourcePath, workflowId })
    const [entry] = await call('workflow-store:list') as { id: string; laneCount: number }[]
    return { ...entry, workflowId, reviewId }
  }

  const reviewFlowOf = (state: State, projectPath: string) =>
    state.boards?.[projectPath].workflows?.find((workflow) => workflow.name === 'Review Flow')

  const addedReviewLane = async (repository: StateStorage, projectPath: string) =>
    (await repository
      .inactiveWorkflowLanes(projectPath))
      .find((workflow) => workflow.name === 'Review Flow')
      ?.lanes.find((lane) => baseLaneId(lane.id) === 'review')

  const writeTargetPrompt = (targetPath: string, content: string) => {
    mkdirSync(path.dirname(laneFile(targetPath, 'AgentPrompt.md')), { recursive: true })
    writeFileSync(laneFile(targetPath, 'AgentPrompt.md'), content, 'utf8')
  }

  const republish = async (call: Awaited<ReturnType<typeof setUp>>['call'], sourcePath: string, workflowId: string) => {
    await nextMillisecond()
    await call('workflow-store:publish', { projectPath: sourcePath, workflowId })
  }

  it('rejects malformed payloads and projects outside the scan directories', async () => {
    const { call } = await setUp()
    await expect(call('workflow:ensure', { projectPath: 1 })).rejects.toThrow('Invalid workflow ensure payload.')
    await expect(call('workflow-store:publish', { projectPath: 1 })).rejects.toThrow('Invalid workflow publish payload.')
    await expect(call('workflow-store:delete', {})).rejects.toThrow('Invalid workflow store delete payload.')
    await expect(call('workflow-store:add', { projectPath: '/x' })).rejects.toThrow('Invalid workflow store add payload.')
    await expect(call('workflow-store:get-update', null)).rejects.toThrow('Invalid workflow update payload.')
    await expect(call('workflow-store:add', { projectPath: '/etc', entryId: 'e' })).rejects.toThrow(
      'outside configured scan directories'
    )
  })

  it('forwards the publish mode and rejects an unknown one', async () => {
    const { call, sourcePath } = await setUp()
    const { entry, workflowId } = await publishedReviewFlow(call, sourcePath)

    await call('workflow-store:publish', { projectPath: sourcePath, workflowId, mode: 'overwrite' })
    expect((await call('workflow-store:list') as { id: string }[]).map(({ id }) => id)).toEqual([entry.id])

    const publishedAsNew = await call('workflow-store:publish', { projectPath: sourcePath, workflowId, mode: 'new' }) as State
    const entryIds = (await call('workflow-store:list') as { id: string }[]).map(({ id }) => id)
    expect(entryIds).toHaveLength(2)
    expect(reviewFlowOf(publishedAsNew, sourcePath)?.storeEntryId).not.toBe(entry.id)

    await expect(call('workflow-store:publish', { projectPath: sourcePath, workflowId, mode: 'fork' })).rejects.toThrow(
      'Invalid workflow publish payload.'
    )
  })

  it('publishes a workflow with its prompts and adds it to another board, writing the prompt files', async () => {
    const { call, sourcePath, targetPath } = await setUp()
    const { entry } = await publishedReviewFlow(call, sourcePath)
    expect(entry.laneCount).toBe(1)

    const state = (await call('workflow-store:add', { projectPath: targetPath, entryId: entry.id })) as State

    expect(reviewFlowOf(state, targetPath)?.storeEntryId).toBe(entry.id)
    expect(state.boards?.[targetPath].activeWorkflowId).toBe('default')
    expect(readFileSync(laneFile(targetPath, 'AgentPrompt.md'), 'utf8')).toBe('# Review agent')
    expect(readFileSync(laneFile(targetPath, 'AgentOrchestratorPrompt.md'), 'utf8')).toBe('# Review orchestrator')
  })

  it('gives an added lane its own folder when only one of its prompts clashes (#351)', async () => {
    const { call, repository, sourcePath, targetPath } = await setUp()
    const { entry } = await publishedReviewFlow(call, sourcePath)
    mkdirSync(path.dirname(laneFile(targetPath, 'AgentPrompt.md')), { recursive: true })
    writeFileSync(laneFile(targetPath, 'AgentOrchestratorPrompt.md'), 'Old copy {{ticket_numbers}}', 'utf8')

    const state = (await call('workflow-store:add', { projectPath: targetPath, entryId: entry.id })) as State

    expect(existsSync(laneFile(targetPath, 'AgentPrompt.md'))).toBe(false)
    expect(readFileSync(laneFile(targetPath, 'AgentOrchestratorPrompt.md'), 'utf8')).toBe('Old copy {{ticket_numbers}}')
    expect(await addedReviewLane(repository, targetPath)).toMatchObject({
      agentFilePath: reviewFlowCopy(targetPath, 'AgentPrompt.md'),
      orchestratorFilePath: reviewFlowCopy(targetPath, 'AgentOrchestratorPrompt.md')
    })
    expect(readFileSync(reviewFlowCopy(targetPath, 'AgentPrompt.md'), 'utf8')).toBe('# Review agent')
    expect(readFileSync(reviewFlowCopy(targetPath, 'AgentOrchestratorPrompt.md'), 'utf8')).toBe('# Review orchestrator')
    expect(reviewFlowOf(state, targetPath)?.updatePending).toBe(false)
  })

  it('leaves the clashing lane of the active workflow on its own file (#351)', async () => {
    const { call, repository, sourcePath, targetPath } = await setUp()
    const { entry, reviewId } = await publishedReviewFlow(call, sourcePath)
    const lane = { id: 'own-review', name: 'In Review', agentPrompt: '', agentFilePath: '' }
    await call('lane:create', { projectPath: targetPath, lane })
    writeTargetPrompt(targetPath, 'hand-written')

    const added = (await call('workflow-store:add', { projectPath: targetPath, entryId: entry.id })) as State

    expect((await repository.lane(targetPath, 'own-review'))?.agentFilePath).toBe(laneFile(targetPath, 'AgentPrompt.md'))
    expect(readFileSync(laneFile(targetPath, 'AgentPrompt.md'), 'utf8')).toBe('hand-written')
    expect(existsSync(laneFile(targetPath, 'AgentOrchestratorPrompt.md'))).toBe(false)

    await call('workflow:activate', { projectPath: targetPath, workflowId: reviewFlowOf(added, targetPath)?.id })
    expect((await repository.lane(targetPath, reviewId))?.agentFilePath).toBe(reviewFlowCopy(targetPath, 'AgentPrompt.md'))
  })

  it('writes only the prompt with text into a separate folder (#401)', async () => {
    const { call, repository, sourcePath, targetPath } = await setUp()
    mkdirSync(path.dirname(laneFile(sourcePath, 'AgentPrompt.md')), { recursive: true })
    writeFileSync(laneFile(sourcePath, 'AgentPrompt.md'), '# Review agent', 'utf8')
    const entry = await publishedWorkflow(call, sourcePath)
    writeTargetPrompt(targetPath, 'hand-written')

    await call('workflow-store:add', { projectPath: targetPath, entryId: entry.id })

    expect(await addedReviewLane(repository, targetPath)).toMatchObject({
      agentFilePath: reviewFlowCopy(targetPath, 'AgentPrompt.md'),
      orchestratorFilePath: reviewFlowCopy(targetPath, 'AgentOrchestratorPrompt.md')
    })
    expect(readFileSync(reviewFlowCopy(targetPath, 'AgentPrompt.md'), 'utf8')).toBe('# Review agent')
    expect(existsSync(reviewFlowCopy(targetPath, 'AgentOrchestratorPrompt.md'))).toBe(false)
  })

  it('gives lanes with the same folder name and no prompts different paths and no folders (#401)', async () => {
    const sameFolderLane = { ...reviewLane, id: 'review-2', name: 'in review' }
    const { call, repository, sourcePath, targetPath } = await setUp([reviewLane, sameFolderLane])
    const entry = await publishedWorkflow(call, sourcePath)
    writeTargetPrompt(targetPath, 'hand-written')
    writeFileSync(path.join(targetPath, 'SwimlaneAgentPrompt', 'probe'), '', 'utf8')
    const isCaseInsensitive = existsSync(path.join(targetPath, 'SwimlaneAgentPrompt', 'PROBE'))
    if (!isCaseInsensitive) {
      const lowerCaseFolder = path.join(targetPath, 'SwimlaneAgentPrompt', 'in-review')
      mkdirSync(lowerCaseFolder)
      writeFileSync(path.join(lowerCaseFolder, 'AgentPrompt.md'), 'hand-written', 'utf8')
    }

    await call('workflow-store:add', { projectPath: targetPath, entryId: entry.id })

    const [workflow] = await repository.inactiveWorkflowLanes(targetPath)
    const separateFolders = workflow.lanes.map((lane) => path.basename(path.dirname(lane.agentFilePath)))
    expect(separateFolders).toEqual(['In-Review-Review-Flow', 'in-review-Review-Flow-2'])
    for (const folder of separateFolders) {
      expect(existsSync(path.join(targetPath, 'SwimlaneAgentPrompt', folder))).toBe(false)
    }
  })

  it("skips a separate folder name that is another lane's default folder (#351)", async () => {
    const { call, repository, sourcePath, targetPath } = await setUp()
    const { entry } = await publishedReviewFlow(call, sourcePath)
    writeTargetPrompt(targetPath, 'hand-written')
    const laneWithoutFiles = { id: 'no-files', name: 'In Review Review Flow', agentPrompt: '', agentFilePath: '' }
    await call('lane:create', { projectPath: targetPath, lane: laneWithoutFiles })
    await call('lane:update', { projectPath: targetPath, laneId: 'no-files', patch: { agentFilePath: '', orchestratorFilePath: '' } })

    await call('workflow-store:add', { projectPath: targetPath, entryId: entry.id })

    expect(existsSync(reviewFlowCopy(targetPath, 'AgentPrompt.md'))).toBe(false)
    expect((await addedReviewLane(repository, targetPath))?.agentFilePath).toContain('In-Review-Review-Flow-2')
  })

  it.each(['active', 'inactive'])('republishes into the separate folder of an %s workflow, also after a rename (#351)', async (kind) => {
    const { call, repository, sourcePath, targetPath } = await setUp()
    const { entry, workflowId, reviewId } = await publishedReviewFlow(call, sourcePath)
    writeTargetPrompt(targetPath, 'hand-written')
    const added = (await call('workflow-store:add', { projectPath: targetPath, entryId: entry.id })) as State
    const targetWorkflowId = reviewFlowOf(added, targetPath)?.id
    if (kind === 'active') await call('workflow:activate', { projectPath: targetPath, workflowId: targetWorkflowId })

    await call('workflow:activate', { projectPath: sourcePath, workflowId })
    await call('lane:update', { projectPath: sourcePath, laneId: reviewId, patch: { name: 'Checked' } })
    const sameNameLane = { id: 'second', name: 'In Review', agentPrompt: '', agentFilePath: 'second.md' }
    writeFileSync(path.join(sourcePath, 'second.md'), '# Second agent', 'utf8')
    await call('lane:create', { projectPath: sourcePath, lane: sameNameLane })
    writeFileSync(reviewFlowCopy(sourcePath, 'AgentPrompt.md'), '# Review agent v2', 'utf8')
    await republish(call, sourcePath, workflowId)
    const loaded = (await call('project-state:get')) as State

    const targetFlow = reviewFlowOf(loaded, targetPath)
    expect(targetFlow?.updatePending).toBe(false)
    expect(targetFlow?.lanes.map((lane) => lane.name)).toEqual(['Checked', 'In Review'])
    expect(readFileSync(laneFile(targetPath, 'AgentPrompt.md'), 'utf8')).toBe('hand-written')
    expect(readFileSync(reviewFlowCopy(targetPath, 'AgentPrompt.md'), 'utf8')).toBe('# Review agent v2')
    if (kind === 'inactive') await call('workflow:activate', { projectPath: targetPath, workflowId: targetWorkflowId })
    const secondLane = await repository.lane(targetPath, 'second')
    expect(secondLane?.agentFilePath).toContain('In-Review-Review-Flow-2')
    expect(readFileSync(secondLane?.agentFilePath ?? '', 'utf8')).toBe('# Second agent')
  })

  it('never writes a new lane over the default file a renamed lane still points to (#351)', async () => {
    const { call, repository, sourcePath, targetPath } = await setUp()
    const { entry, workflowId, reviewId } = await publishedReviewFlow(call, sourcePath)
    const added = (await call('workflow-store:add', { projectPath: targetPath, entryId: entry.id })) as State
    await call('workflow:activate', { projectPath: targetPath, workflowId: reviewFlowOf(added, targetPath)?.id })
    await call('lane:ensure-markdown-files', { projectPath: targetPath, laneId: reviewId })

    await call('workflow:activate', { projectPath: sourcePath, workflowId })
    await call('lane:update', { projectPath: sourcePath, laneId: reviewId, patch: { name: 'Checked' } })
    writeFileSync(path.join(sourcePath, 'second.md'), '# Review agent', 'utf8')
    const secondLane = { id: 'second', name: 'In Review', agentPrompt: '', agentFilePath: 'second.md' }
    await call('lane:create', { projectPath: sourcePath, lane: secondLane })
    await call('lane:reorder', { projectPath: sourcePath, laneIds: ['second', reviewId] })
    writeFileSync(reviewFlowCopy(sourcePath, 'AgentPrompt.md'), '', 'utf8')
    await republish(call, sourcePath, workflowId)
    await call('project-state:get')

    const renamedPath = (await repository.lane(targetPath, reviewId))?.agentFilePath ?? ''
    const secondPath = (await repository.lane(targetPath, 'second'))?.agentFilePath ?? ''
    expect(renamedPath).toBe(laneFile(targetPath, 'AgentPrompt.md'))
    expect(readFileSync(renamedPath, 'utf8')).toBe('')
    expect(readFileSync(secondPath, 'utf8')).toBe('# Review agent')
  })

  it.skipIf(process.platform === 'win32' || process.getuid?.() === 0)('treats an unreadable prompt file as a clash (#351)', async () => {
    const { call, repository, sourcePath, targetPath } = await setUp()
    const { entry } = await publishedReviewFlow(call, sourcePath)
    writeTargetPrompt(targetPath, 'hand-written')
    chmodSync(laneFile(targetPath, 'AgentPrompt.md'), 0o200)

    await call('workflow-store:add', { projectPath: targetPath, entryId: entry.id })

    chmodSync(laneFile(targetPath, 'AgentPrompt.md'), 0o600)
    expect(readFileSync(laneFile(targetPath, 'AgentPrompt.md'), 'utf8')).toBe('hand-written')
    expect((await addedReviewLane(repository, targetPath))?.agentFilePath).toBe(reviewFlowCopy(targetPath, 'AgentPrompt.md'))
  })

  it('removes the separate folder and the workflow when an add fails after writing (#351)', async () => {
    const { call, repository, sourcePath, targetPath } = await setUp()
    const { entry } = await publishedReviewFlow(call, sourcePath)
    writeTargetPrompt(targetPath, 'hand-written')
    const separateFolder = path.dirname(reviewFlowCopy(targetPath, 'AgentPrompt.md'))
    const failure = failNextSaveAfterPrompts(() => {
      expect(existsSync(separateFolder)).toBe(true)
      throw new Error('disk full')
    })

    await expect(call('workflow-store:add', { projectPath: targetPath, entryId: entry.id })).rejects.toThrow('disk full')

    failure.mockRestore()
    expect(existsSync(separateFolder)).toBe(false)
    expect(readFileSync(laneFile(targetPath, 'AgentPrompt.md'), 'utf8')).toBe('hand-written')
    expect(await repository.workflowSummaries(targetPath)).toEqual([])
  })

  it('allows adding over an identical prompt', async () => {
    const { call, sourcePath, targetPath } = await setUp()
    const { entry, reviewId } = await publishedReviewFlow(call, sourcePath)
    mkdirSync(path.dirname(laneFile(targetPath, 'AgentPrompt.md')), { recursive: true })
    writeFileSync(laneFile(targetPath, 'AgentPrompt.md'), '# Review agent', 'utf8')

    const state = (await call('workflow-store:add', { projectPath: targetPath, entryId: entry.id })) as State
    expect(reviewFlowOf(state, targetPath)?.storeEntryId).toBe(entry.id)
  })

  describe('updating linked copies (#472)', () => {
    type Boards = Awaited<ReturnType<typeof setUp>> & { reviewId: string }

    const writeSourcePrompt = (sourcePath: string, content: string) =>
      writeFileSync(reviewFlowCopy(sourcePath, 'AgentPrompt.md'), content, 'utf8')

    const targetPromptOf = (projectPath: string) => readFileSync(laneFile(projectPath, 'AgentPrompt.md'), 'utf8')

    const linkedBoards = async (kind: 'active' | 'inactive' = 'inactive') => {
      const boards = await setUp()
      const { call, sourcePath, targetPath } = boards
      const { entry, workflowId, reviewId } = await publishedReviewFlow(call, sourcePath)
      const added = (await call('workflow-store:add', { projectPath: targetPath, entryId: entry.id })) as State
      const targetWorkflowId = reviewFlowOf(added, targetPath)?.id ?? ''
      if (kind === 'active') await call('workflow:activate', { projectPath: targetPath, workflowId: targetWorkflowId })
      return { ...boards, entry, workflowId, targetWorkflowId, reviewId }
    }

    const publishPrompt = async ({ call, sourcePath }: Boards, workflowId: string, content: string) => {
      writeSourcePrompt(sourcePath, content)
      await nextMillisecond()
      return (await call('workflow-store:publish', { projectPath: sourcePath, workflowId })) as State
    }

    const addFirstLane = async ({ call, sourcePath, reviewId }: Boards, workflowId: string) => {
      await call('workflow:activate', { projectPath: sourcePath, workflowId })
      writeFileSync(path.join(sourcePath, 'first.md'), '# First agent', 'utf8')
      const firstLane = { id: 'first', name: 'First', agentPrompt: '', agentFilePath: 'first.md' }
      await call('lane:create', { projectPath: sourcePath, lane: firstLane })
      await call('lane:reorder', { projectPath: sourcePath, laneIds: ['first', reviewId] })
    }

    it.each(['active', 'inactive'] as const)('publishes lanes and prompts into an %s linked copy', async (kind) => {
      const boards = await linkedBoards(kind)
      const { call, sourcePath, targetPath, workflowId, targetWorkflowId, reviewId } = boards
      await addFirstLane(boards, workflowId)
      await call('lane:update', { projectPath: sourcePath, laneId: reviewId, patch: { autoRunModel: 'sonnet' } })

      const published = await publishPrompt(boards, workflowId, '# Review agent v2')

      const targetFlow = reviewFlowOf(published, targetPath)
      expect(targetFlow?.updatePending).toBe(false)
      expect(targetFlow?.lanes.map((lane) => lane.id)).toEqual(['first', reviewId])
      expect(targetPromptOf(targetPath)).toBe('# Review agent v2')
      expect(published.boards?.[targetPath].activeWorkflowId).toBe(kind === 'active' ? targetWorkflowId : 'default')
      const liveLaneIds = published.boards?.[targetPath].lanes.map((lane) => lane.id)
      expect(liveLaneIds).toEqual(kind === 'active' ? ['first', reviewId] : ['idea'])
      const switched = (await call('workflow:activate', { projectPath: targetPath, workflowId: targetWorkflowId })) as State
      expect(switched.boards?.[targetPath].lanes.find((lane) => lane.id === reviewId)?.autoRunModel).toBe('sonnet')
    })

    it('replaces unpublished lane and prompt edits but keeps board-only settings', async () => {
      const boards = await linkedBoards('active')
      const { call, repository, targetPath, workflowId, reviewId } = boards
      const boardOnly = { agentScriptPath: 'scripts/mine.sh', autoRunHost: 'box' }
      await call('lane:update', { projectPath: targetPath, laneId: reviewId, patch: { autoRunModel: 'haiku', ...boardOnly } })
      writeTargetPrompt(targetPath, '# Target edit')

      await publishPrompt(boards, workflowId, '# Review agent v2')

      expect(targetPromptOf(targetPath)).toBe('# Review agent v2')
      expect(await repository.lane(targetPath, reviewId)).toMatchObject({ autoRunModel: 'opus', ...boardOnly })
    })

    it('updates a project with running agents, while its swimlane update still waits', async () => {
      const boards = await linkedBoards()
      const { call, sourcePath, targetPath, workflowId } = boards
      const laneToShare = { id: 'shared', name: 'Shared', agentPrompt: 'v1', agentFilePath: '' }
      await call('lane:create', { projectPath: sourcePath, lane: laneToShare })
      await call('lane-store:publish', { projectPath: sourcePath, laneId: 'shared' })
      const [laneEntry] = (await call('lane-store:list')) as { id: string }[]
      await call('lane-store:add', { projectPath: targetPath, entryId: laneEntry.id })
      await call('lane:update', { projectPath: sourcePath, laneId: 'shared', patch: { agentPrompt: 'v2' } })
      await nextMillisecond()
      await call('lane-store:publish', { projectPath: sourcePath, laneId: 'shared' })
      vi.mocked(runningAgentsByProject).mockResolvedValue({ [targetPath]: 1 })

      const published = await publishPrompt(boards, workflowId, '# Review agent v2')
      const loaded = (await call('project-state:get')) as State

      expect(reviewFlowOf(published, targetPath)?.updatePending).toBe(false)
      expect(targetPromptOf(targetPath)).toBe('# Review agent v2')
      expect(loaded.boards?.[targetPath].laneStoreLinks?.shared?.updatePending).toBe(true)
    })

    it('keeps a ticket whose lane the publish removed', async () => {
      const boards = await linkedBoards('active')
      const { call, repository, sourcePath, targetPath, workflowId, reviewId } = boards
      const ticket = { id: 't1', number: 1, laneId: reviewId, title: 'T', description: '', createdAt: '2026-01-01T00:00:00.000Z' }
      const state = await repository.getState()
      const targetBoard = state.boards![targetPath]
      await repository.saveState({ ...state, boards: { ...state.boards, [targetPath]: { ...targetBoard, tickets: [ticket] } } })
      await addFirstLane(boards, workflowId)
      await call('lane:delete', { projectPath: sourcePath, laneId: reviewId })

      await nextMillisecond()
      const published = (await call('workflow-store:publish', { projectPath: sourcePath, workflowId })) as State

      const updatedBoard = published.boards![targetPath]
      expect(updatedBoard.lanes.map((lane) => lane.id)).toEqual(['first'])
      expect(updatedBoard.tickets.map(({ id, closedAt }) => [id, closedAt])).toEqual([['t1', undefined]])
    })

    it('leaves a clone unchanged', async () => {
      const boards = await linkedBoards('active')
      const { call, repository, targetPath, workflowId } = boards
      await call('workflow:clone', { projectPath: targetPath, name: 'My Flow' })
      const cloneOf = async () => (await repository.inactiveWorkflowLanes(targetPath)).find((workflow) => workflow.name === 'My Flow')
      const cloneBefore = await cloneOf()
      const clonePromptPath = cloneBefore?.lanes[0]?.agentFilePath ?? ''
      await addFirstLane(boards, workflowId)

      await publishPrompt(boards, workflowId, '# Review agent v2')

      expect(targetPromptOf(targetPath)).toBe('# Review agent v2')
      expect(await cloneOf()).toEqual(cloneBefore)
      expect(readFileSync(clonePromptPath, 'utf8')).toBe('# Review agent')
    })

    it('keeps a prompt file that an unlinked workflow shares, and moves the linked copy to its own file', async () => {
      const boards = await linkedBoards()
      const { call, repository, targetPath, workflowId } = boards
      const sharingLane = { id: 'other-review', name: 'In Review', agentPrompt: '', agentFilePath: '' }
      await call('lane:create', { projectPath: targetPath, lane: sharingLane })
      writeTargetPrompt(targetPath, '# Edited for the other workflow')
      const linkedPromptPath = async () => {
        const workflows = await repository.inactiveWorkflowLanes(targetPath)
        return workflows.find((workflow) => workflow.name === 'Review Flow')?.lanes[0].agentFilePath ?? ''
      }

      await publishPrompt(boards, workflowId, '# Review agent v2')
      const firstPath = await linkedPromptPath()
      expect(readFileSync(firstPath, 'utf8')).toBe('# Review agent v2')

      await publishPrompt(boards, workflowId, '# Review agent v3')
      expect(await linkedPromptPath()).toBe(firstPath)
      expect(readFileSync(firstPath, 'utf8')).toBe('# Review agent v3')
      expect(targetPromptOf(targetPath)).toBe('# Edited for the other workflow')
    })

    it.each(['existing', 'missing'])('never writes through a prompt link to a file outside the scan directories (%s)', async (kind) => {
      const boards = await linkedBoards()
      const { targetPath, workflowId } = boards
      const outsideFolder = mkdtempSync(path.join(tmpdir(), 'phase999-outside-'))
      const outsideFile = path.join(outsideFolder, 'mine.md')
      if (kind === 'existing') writeFileSync(outsideFile, '# Mine', 'utf8')
      const promptPath = laneFile(targetPath, 'AgentPrompt.md')
      rmSync(promptPath)
      symlinkSync(outsideFile, promptPath)

      const published = await publishPrompt(boards, workflowId, '# Review agent v2')

      expect(reviewFlowOf(published, targetPath)?.updatePending).toBe(true)
      expect(existsSync(outsideFile)).toBe(kind === 'existing')
      if (kind === 'existing') expect(readFileSync(outsideFile, 'utf8')).toBe('# Mine')
      rmSync(outsideFolder, { recursive: true })
    })

    it("leaves the original's copies unchanged when publishing as a new workflow", async () => {
      const { call, sourcePath, targetPath, workflowId, entry } = await linkedBoards()
      writeSourcePrompt(sourcePath, '# Review agent v2')
      await nextMillisecond()

      const published = (await call('workflow-store:publish', { projectPath: sourcePath, workflowId, mode: 'new' })) as State

      expect(reviewFlowOf(published, targetPath)).toMatchObject({ storeEntryId: entry.id, updatePending: false })
      expect(targetPromptOf(targetPath)).toBe('# Review agent')
    })

    it('restores an older version into the linked copy', async () => {
      const boards = await linkedBoards()
      const { call, sourcePath, targetPath, workflowId, entry } = boards
      await publishPrompt(boards, workflowId, '# Review agent v2')
      const history = (await call('workflow-store:history', { entryId: entry.id })) as { id: string }[]
      await nextMillisecond()

      const restored = (await call('workflow-store:restore', { projectPath: sourcePath, workflowId, versionId: history[1].id })) as State

      expect(reviewFlowOf(restored, targetPath)?.updatePending).toBe(false)
      expect(targetPromptOf(targetPath)).toBe('# Review agent')
    })

    it.skipIf(process.platform === 'win32' || process.getuid?.() === 0)(
      'puts a failed copy back, updates the other copies and retries on the next load',
      async () => {
        const boards = await linkedBoards()
        const { call, sourcePath, targetPath, workflowId, reviewId } = boards
        const qaFileOf = (projectPath: string) => path.join(projectPath, 'SwimlaneAgentPrompt', 'QA', 'AgentPrompt.md')
        const cloned = (await call('workflow:clone', { projectPath: sourcePath, name: 'QA Flow' })) as State
        const qaFlowOf = (state: State, projectPath: string) =>
          state.boards?.[projectPath].workflows?.find((workflow) => workflow.name === 'QA Flow')
        const qaWorkflowId = qaFlowOf(cloned, sourcePath)?.id ?? ''
        const qaLaneId = qaFlowOf(cloned, sourcePath)?.lanes[0].id
        await call('workflow:activate', { projectPath: sourcePath, workflowId: qaWorkflowId })
        writeFileSync(path.join(sourcePath, 'qa.md'), '# QA agent', 'utf8')
        await call('lane:update', { projectPath: sourcePath, laneId: qaLaneId, patch: { name: 'QA', agentFilePath: 'qa.md' } })
        await call('workflow-store:publish', { projectPath: sourcePath, workflowId: qaWorkflowId })
        const entries = (await call('workflow-store:list')) as { id: string; name: string }[]
        const qaEntryId = entries.find((entry) => entry.name === 'QA Flow')?.id
        await call('workflow-store:add', { projectPath: targetPath, entryId: qaEntryId })
        await addFirstLane(boards, workflowId)
        chmodSync(laneFile(targetPath, 'AgentPrompt.md'), 0o400)

        const failed = await publishPrompt(boards, workflowId, '# Review agent v2')
        expect(reviewFlowOf(failed, sourcePath)?.updatePending).toBe(false)
        expect(reviewFlowOf(failed, targetPath)?.updatePending).toBe(true)
        expect(reviewFlowOf(failed, targetPath)?.lanes.map((lane) => lane.id)).toEqual([reviewId])
        expect(targetPromptOf(targetPath)).toBe('# Review agent')
        expect(existsSync(path.join(targetPath, 'SwimlaneAgentPrompt', 'First'))).toBe(false)

        writeFileSync(path.join(sourcePath, 'qa.md'), '# QA agent v2', 'utf8')
        await nextMillisecond()
        const qaPublished = (await call('workflow-store:publish', { projectPath: sourcePath, workflowId: qaWorkflowId })) as State
        expect(reviewFlowOf(qaPublished, targetPath)?.updatePending).toBe(true)
        expect(qaFlowOf(qaPublished, targetPath)?.updatePending).toBe(false)
        expect(readFileSync(qaFileOf(targetPath), 'utf8')).toBe('# QA agent v2')

        chmodSync(laneFile(targetPath, 'AgentPrompt.md'), 0o600)
        const loaded = (await call('project-state:get')) as State
        expect(reviewFlowOf(loaded, targetPath)?.updatePending).toBe(false)
        expect(targetPromptOf(targetPath)).toBe('# Review agent v2')
      }
    )

    it('puts back a prompt file that disappeared while its copy was failing', async () => {
      const boards = await linkedBoards()
      const { repository, targetPath, workflowId } = boards
      const promptPath = laneFile(targetPath, 'AgentPrompt.md')
      vi.spyOn(repository, 'pullWorkflowUpdate').mockImplementationOnce(async (_projectPath, _workflowId, promptFiles) => {
        const review = await repository.inactiveWorkflowLanes(targetPath)
        const reviewLanes = review.find((workflow) => workflow.name === 'Review Flow')?.lanes ?? []
        promptFiles.write(reviewLanes, { review: { agent: '# Half written', orchestrator: '' } }, reviewLanes, 'Review Flow')
        rmSync(promptPath)
        throw new Error('update failed')
      })

      await publishPrompt(boards, workflowId, '# Review agent v2')

      expect(targetPromptOf(targetPath)).toBe('# Review agent')
    })

    it('still publishes when the copies that are behind cannot be listed', async () => {
      const boards = await linkedBoards()
      const { repository, sourcePath, targetPath, workflowId } = boards
      vi.spyOn(repository, 'boardsWithWorkflowUpdates').mockRejectedValueOnce(new Error('unreadable'))

      const published = await publishPrompt(boards, workflowId, '# Review agent v2')

      expect(reviewFlowOf(published, sourcePath)?.updatePending).toBe(false)
      expect(reviewFlowOf(published, targetPath)?.updatePending).toBe(true)
    })

    it('skips a project whose folder is missing, without creating it', async () => {
      const boards = await linkedBoards()
      const { targetPath, workflowId } = boards
      rmSync(targetPath, { recursive: true })

      const published = await publishPrompt(boards, workflowId, '# Review agent v2')

      expect(existsSync(targetPath)).toBe(false)
      expect(reviewFlowOf(published, targetPath)?.updatePending).toBe(true)
    })

    describe('cloning a locked copy (#475)', () => {
      const CLONE_NAME = 'Review Flow - Target'

      const setTargetLocked = ({ call, targetPath }: Boards, workflowId: string, locked: boolean) =>
        call('workflow:setLocked', { projectPath: targetPath, workflowId, locked })

      const lockedBoards = async (kind: 'active' | 'inactive' = 'inactive') => {
        const boards = await linkedBoards(kind)
        await setTargetLocked(boards, boards.targetWorkflowId, true)
        return boards
      }

      const targetWorkflowsOf = (state: State, projectPath: string) => state.boards?.[projectPath].workflows ?? []

      const targetWorkflowNamed = (state: State, projectPath: string, name: string) =>
        targetWorkflowsOf(state, projectPath).find((workflow) => workflow.name === name)

      const workflowNamesOf = (state: State, projectPath: string) =>
        targetWorkflowsOf(state, projectPath).map((workflow) => workflow.name)

      const clonePromptOf = targetPromptOf
      const originalPromptOf = (projectPath: string) => readFileSync(reviewFlowCopy(projectPath, 'AgentPrompt.md'), 'utf8')

      const waitingCopyOf = (state: State, { targetPath, targetWorkflowId }: Awaited<ReturnType<typeof linkedBoards>>) => {
        const copy = targetWorkflowsOf(state, targetPath).find((workflow) => workflow.id === targetWorkflowId)
        return { name: copy?.name, locked: copy?.locked, updatePending: copy?.updatePending }
      }
      const STILL_WAITING = { name: 'Review Flow', locked: true, updatePending: true }

      it.each(['active', 'inactive'] as const)('keeps an %s locked copy as a clone beside the updated original', async (kind) => {
        const boards = await lockedBoards(kind)
        const { call, repository, targetPath, workflowId, targetWorkflowId, entry, reviewId } = boards
        const before = await repository.getState()
        const numberBefore = reviewFlowOf(before, targetPath)?.displayNumber
        await addFirstLane(boards, workflowId)

        const published = await publishPrompt(boards, workflowId, '# Review agent v2')

        const clone = targetWorkflowNamed(published, targetPath, CLONE_NAME)
        const original = targetWorkflowNamed(published, targetPath, 'Review Flow')
        expect(workflowNamesOf(published, targetPath)).toEqual(['Development Workflow', 'Review Flow', CLONE_NAME])
        expect(clone).toMatchObject({ id: targetWorkflowId, locked: true })
        expect(clone?.storeEntryId).toBeUndefined()
        expect(clone?.lanes.map((lane) => lane.id)).toEqual([reviewId])
        expect(original).toMatchObject({ storeEntryId: entry.id, updatePending: false, displayNumber: numberBefore })
        expect(original?.locked).toBeUndefined()
        expect(original?.lanes.map((lane) => lane.id)).toEqual(['first', reviewId])
        expect(clone?.displayNumber).not.toBe(numberBefore)
        expect(clonePromptOf(targetPath)).toBe('# Review agent')
        expect(originalPromptOf(targetPath)).toBe('# Review agent v2')
        expect(published.boards?.[targetPath].activeWorkflowId).toBe(before.boards?.[targetPath].activeWorkflowId)
        expect(published.boards?.[targetPath].lanes).toEqual(before.boards?.[targetPath].lanes)

        const switched = (await call('workflow:activate', { projectPath: targetPath, workflowId: original?.id })) as State
        expect(switched.boards?.[targetPath].lanes.map((lane) => lane.id)).toEqual(['first', reviewId])
        expect(reviewFlowOf(switched, targetPath)?.updatePending).toBe(false)
      })

      it('keeps the tickets and closed dates of an active locked copy', async () => {
        const boards = await linkedBoards('active')
        const { repository, targetPath, userDataPath, workflowId, targetWorkflowId, reviewId } = boards
        const ticketRows = () => queryRows(userDataPath, 'SELECT id, lane_id, closed_at FROM tickets')
        const state = await repository.getState()
        const ticket = { id: 't1', number: 1, laneId: reviewId, title: 'T', description: '', createdAt: '2026-01-01T00:00:00.000Z' }
        const targetBoard = { ...state.boards![targetPath], tickets: [ticket] }
        await repository.saveState({ ...state, boards: { ...state.boards, [targetPath]: targetBoard } })
        await repository.updateSwimLane(targetPath, reviewId, { closesTicket: true })
        await setTargetLocked(boards, targetWorkflowId, true)
        const before = (await repository.getState()).boards![targetPath]
        const ticketRowsBefore = await ticketRows()
        expect(ticketRowsBefore).toEqual([{ id: 't1', lane_id: reviewId, closed_at: expect.any(String) }])

        const published = await publishPrompt(boards, workflowId, '# Review agent v2')

        expect(targetWorkflowNamed(published, targetPath, CLONE_NAME)).toBeDefined()
        expect(await ticketRows()).toEqual(ticketRowsBefore)
        expect(published.boards![targetPath].tickets).toEqual(before.tickets)
        expect(published.boards![targetPath].lanes).toEqual(before.lanes)
      })

      it('keeps unpublished lane and prompt edits in the clone, and board-only settings in both', async () => {
        const boards = await linkedBoards('active')
        const { call, repository, targetPath, workflowId, targetWorkflowId, reviewId } = boards
        const boardOnly = { agentScriptPath: 'scripts/mine.sh', autoRunHost: 'box' }
        await call('lane:update', { projectPath: targetPath, laneId: reviewId, patch: { autoRunModel: 'haiku', ...boardOnly } })
        writeTargetPrompt(targetPath, '# Target edit')
        await setTargetLocked(boards, targetWorkflowId, true)

        const published = await publishPrompt(boards, workflowId, '# Review agent v2')

        expect(clonePromptOf(targetPath)).toBe('# Target edit')
        expect(originalPromptOf(targetPath)).toBe('# Review agent v2')
        expect(await repository.lane(targetPath, reviewId)).toMatchObject({ autoRunModel: 'haiku', ...boardOnly })
        const originalId = reviewFlowOf(published, targetPath)?.id
        await call('workflow:activate', { projectPath: targetPath, workflowId: originalId })
        expect(await repository.lane(targetPath, reviewId)).toMatchObject({ autoRunModel: 'opus', ...boardOnly })
      })

      it('gives each workflow its own file, also when the prompt text is the same', async () => {
        const boards = await lockedBoards()
        const { targetPath, workflowId } = boards

        await publishPrompt(boards, workflowId, '# Review agent')

        expect(clonePromptOf(targetPath)).toBe('# Review agent')
        expect(originalPromptOf(targetPath)).toBe('# Review agent')
      })

      it('creates no folder for a lane without prompt text', async () => {
        const boards = await setUp()
        const { call, sourcePath, targetPath } = boards
        const entry = await publishedWorkflow(call, sourcePath)
        const added = (await call('workflow-store:add', { projectPath: targetPath, entryId: entry.id })) as State
        await setTargetLocked(boards, reviewFlowOf(added, targetPath)?.id ?? '', true)
        await nextMillisecond()

        const published = (await call('workflow-store:publish', { projectPath: sourcePath, workflowId: entry.workflowId })) as State

        expect(targetWorkflowNamed(published, targetPath, CLONE_NAME)).toBeDefined()
        expect(existsSync(path.dirname(reviewFlowCopy(targetPath, 'AgentPrompt.md')))).toBe(false)
      })

      it('adds a number when the clone name is taken, in any letter case', async () => {
        const boards = await lockedBoards()
        const { call, targetPath, workflowId } = boards
        await call('workflow:createEmpty', { projectPath: targetPath, name: CLONE_NAME.toUpperCase() })
        await call('workflow:createEmpty', { projectPath: targetPath, name: `${CLONE_NAME} 2` })

        const published = await publishPrompt(boards, workflowId, '# Review agent v2')

        expect(targetWorkflowNamed(published, targetPath, `${CLONE_NAME} 3`)?.locked).toBe(true)
      })

      it('uses the folder name when the project has a blank name', async () => {
        const boards = await lockedBoards()
        const { repository, targetPath, workflowId } = boards
        const state = await repository.getState()
        const projects = state.snapshot.projects.map((project) => (project.path === targetPath ? { ...project, name: ' ' } : project))
        await repository.saveState({ ...state, snapshot: { ...state.snapshot, projects } })

        const published = await publishPrompt(boards, workflowId, '# Review agent v2')

        expect(targetWorkflowNamed(published, targetPath, 'Review Flow - target')).toBeDefined()
      })

      it('leaves the default on the clone', async () => {
        const boards = await lockedBoards()
        const { call, targetPath, workflowId, targetWorkflowId } = boards
        await call('workflow:setDefault', { projectPath: targetPath, workflowId: targetWorkflowId })

        const published = await publishPrompt(boards, workflowId, '# Review agent v2')

        const clone = targetWorkflowNamed(published, targetPath, CLONE_NAME)
        expect(published.boards?.[targetPath].defaultWorkflowId).toBe(clone?.id)
      })

      it('makes no second clone on the next publish, and one more once the original is locked again', async () => {
        const boards = await lockedBoards()
        const { targetPath, workflowId } = boards
        await publishPrompt(boards, workflowId, '# Review agent v2')

        const secondPublish = await publishPrompt(boards, workflowId, '# Review agent v3')
        expect(workflowNamesOf(secondPublish, targetPath)).toEqual(['Development Workflow', 'Review Flow', CLONE_NAME])
        expect(clonePromptOf(targetPath)).toBe('# Review agent')
        expect(originalPromptOf(targetPath)).toBe('# Review agent v3')

        await setTargetLocked(boards, reviewFlowOf(secondPublish, targetPath)?.id ?? '', true)
        const thirdPublish = await publishPrompt(boards, workflowId, '# Review agent v4')
        expect(workflowNamesOf(thirdPublish, targetPath)).toEqual([
          'Development Workflow',
          'Review Flow',
          CLONE_NAME,
          `${CLONE_NAME} 2`
        ])
        expect(originalPromptOf(targetPath)).toBe('# Review agent v3')
      })

      it('clones on a restore from History', async () => {
        const boards = await linkedBoards()
        const { call, sourcePath, targetPath, workflowId, targetWorkflowId, entry } = boards
        await publishPrompt(boards, workflowId, '# Review agent v2')
        await setTargetLocked(boards, targetWorkflowId, true)
        const history = (await call('workflow-store:history', { entryId: entry.id })) as { id: string }[]
        await nextMillisecond()

        const restored = (await call('workflow-store:restore', { projectPath: sourcePath, workflowId, versionId: history[1].id })) as State

        expect(targetWorkflowNamed(restored, targetPath, CLONE_NAME)?.locked).toBe(true)
        expect(clonePromptOf(targetPath)).toBe('# Review agent v2')
        expect(originalPromptOf(targetPath)).toBe('# Review agent')
      })

      it('changes nothing when the save fails, still publishes, and clones on the next load', async () => {
        const boards = await lockedBoards('active')
        const { call, repository, sourcePath, targetPath, workflowId } = boards
        const boardBefore = (await repository.getState()).boards![targetPath]
        const separateFolder = path.dirname(reviewFlowCopy(targetPath, 'AgentPrompt.md'))
        const cloneLockedWorkflow = repository.cloneLockedWorkflow
        const failedSteps: string[] = []
        vi.spyOn(repository, 'cloneLockedWorkflow').mockImplementationOnce(async (...args) => {
          const failure = failNextSaveAfterPrompts(() => {
            failedSteps.push(readFileSync(path.join(separateFolder, 'AgentPrompt.md'), 'utf8'))
            throw new Error('disk full')
          })
          try {
            return await cloneLockedWorkflow.apply(repository, args)
          } finally {
            failure.mockRestore()
          }
        })

        const failed = await publishPrompt(boards, workflowId, '# Review agent v2')

        expect(failedSteps).toEqual(['# Review agent v2'])
        expect(reviewFlowOf(failed, sourcePath)?.updatePending).toBe(false)
        expect(waitingCopyOf(failed, boards)).toEqual(STILL_WAITING)
        expect(workflowNamesOf(failed, targetPath)).toEqual(['Development Workflow', 'Review Flow'])
        expect(failed.boards![targetPath].lanes).toEqual(boardBefore.lanes)
        expect(existsSync(separateFolder)).toBe(false)
        expect(clonePromptOf(targetPath)).toBe('# Review agent')

        const loaded = (await call('project-state:get')) as State
        expect(targetWorkflowNamed(loaded, targetPath, CLONE_NAME)?.locked).toBe(true)
        expect(originalPromptOf(targetPath)).toBe('# Review agent v2')
      })

      it('leaves the copy waiting when a lane points at a prompt outside the scan directories', async () => {
        const boards = await linkedBoards('active')
        const { repository, targetPath, workflowId, targetWorkflowId, reviewId } = boards
        await repository.updateSwimLane(targetPath, reviewId, { agentFilePath: '/elsewhere/AgentPrompt.md' })
        await setTargetLocked(boards, targetWorkflowId, true)

        const published = await publishPrompt(boards, workflowId, '# Review agent v2')

        expect(waitingCopyOf(published, boards)).toEqual(STILL_WAITING)
        expect(existsSync(path.dirname(reviewFlowCopy(targetPath, 'AgentPrompt.md')))).toBe(false)
      })

      it('skips a missing project folder, and clones once it is back', async () => {
        const boards = await lockedBoards()
        const { call, targetPath, workflowId } = boards
        rmSync(targetPath, { recursive: true })

        const published = await publishPrompt(boards, workflowId, '# Review agent v2')
        expect(existsSync(targetPath)).toBe(false)
        expect(waitingCopyOf(published, boards)).toEqual(STILL_WAITING)

        mkdirSync(targetPath)
        const loaded = (await call('project-state:get')) as State
        expect(targetWorkflowNamed(loaded, targetPath, CLONE_NAME)?.locked).toBe(true)
      })

      it('opens the clone when the user switches to a locked copy that is behind', async () => {
        const boards = await lockedBoards()
        const { call, repository, sourcePath, targetPath, workflowId, targetWorkflowId, reviewId } = boards
        await addFirstLane(boards, workflowId)
        vi.spyOn(repository, 'boardsWithWorkflowUpdates').mockRejectedValueOnce(new Error('unreadable'))
        const published = await publishPrompt(boards, workflowId, '# Review agent v2')
        expect(reviewFlowOf(published, sourcePath)?.updatePending).toBe(false)
        expect(waitingCopyOf(published, boards)).toEqual(STILL_WAITING)

        const switched = (await call('workflow:activate', { projectPath: targetPath, workflowId: targetWorkflowId })) as State

        expect(targetWorkflowNamed(switched, targetPath, CLONE_NAME)?.id).toBe(targetWorkflowId)
        expect(switched.boards?.[targetPath].activeWorkflowId).toBe(targetWorkflowId)
        expect(switched.boards?.[targetPath].lanes.map((lane) => lane.id)).toEqual([reviewId])
      })

      it('updates without a clone when the copy is unlocked before the catch-up', async () => {
        const boards = await lockedBoards()
        const { call, repository, targetPath, workflowId, targetWorkflowId } = boards
        vi.spyOn(repository, 'boardsWithWorkflowUpdates').mockRejectedValueOnce(new Error('unreadable'))
        await publishPrompt(boards, workflowId, '# Review agent v2')
        await setTargetLocked(boards, targetWorkflowId, false)

        const loaded = (await call('project-state:get')) as State

        expect(workflowNamesOf(loaded, targetPath)).toEqual(['Development Workflow', 'Review Flow'])
        expect(targetPromptOf(targetPath)).toBe('# Review agent v2')
      })

      it('makes one clone when two windows catch up at once', async () => {
        const boards = await lockedBoards()
        const { call, callFrom, repository, targetPath, userDataPath, workflowId } = boards
        vi.spyOn(repository, 'boardsWithWorkflowUpdates').mockRejectedValueOnce(new Error('unreadable'))
        await publishPrompt(boards, workflowId, '# Review agent v2')

        const otherWindow = openStorage(userDataPath)
        await Promise.all([call('project-state:get'), callFrom(otherWindow, 'project-state:get')])

        const loaded = (await call('project-state:get')) as State
        expect(workflowNamesOf(loaded, targetPath)).toEqual(['Development Workflow', 'Review Flow', CLONE_NAME])
        const [updated] = (await repository.inactiveWorkflowLanes(targetPath)).filter((workflow) => workflow.name === 'Review Flow')
        expect(readFileSync(updated.lanes[0].agentFilePath, 'utf8')).toBe('# Review agent v2')
      })

      it('makes no clone when publishing as a new workflow, or when the locked copy itself is published', async () => {
        const boards = await lockedBoards()
        const { call, sourcePath, targetPath, workflowId, targetWorkflowId } = boards
        await nextMillisecond()
        await call('workflow-store:publish', { projectPath: targetPath, workflowId: targetWorkflowId })
        const published = (await call('workflow-store:publish', { projectPath: sourcePath, workflowId, mode: 'new' })) as State

        expect(workflowNamesOf(published, targetPath)).toEqual(['Development Workflow', 'Review Flow'])
      })
    })
  })

  it('lists history, restores an old version and copies one to a board (#205)', async () => {
    const { call, repository, sourcePath, targetPath } = await setUp()
    const { entry, workflowId } = await publishedReviewFlow(call, sourcePath)
    writeFileSync(reviewFlowCopy(sourcePath, 'AgentPrompt.md'), '# Review agent v2', 'utf8')
    await nextMillisecond()
    await call('workflow-store:publish', { projectPath: sourcePath, workflowId })
    const history = await call('workflow-store:history', { entryId: entry.id }) as { id: string; versionNumber: number }[]
    const firstVersion = history[1]
    expect(history.map((version) => version.versionNumber)).toEqual([2, 1])

    await nextMillisecond()
    await call('workflow-store:restore', { projectPath: sourcePath, workflowId, versionId: firstVersion.id })
    expect(readFileSync(reviewFlowCopy(sourcePath, 'AgentPrompt.md'), 'utf8')).toBe('# Review agent')
    expect(await call('workflow-store:history', { entryId: entry.id })).toHaveLength(3)

    const copied = (await call('workflow-store:add', {
      projectPath: targetPath,
      entryId: entry.id,
      versionId: firstVersion.id
    })) as State
    const copy = copied.boards?.[targetPath].workflows?.find((workflow) => workflow.name === 'Review Flow (v1)')
    expect(copy?.storeEntryId).toBeUndefined()
    expect(readFileSync(laneFile(targetPath, 'AgentPrompt.md'), 'utf8')).toBe('# Review agent')

    await call('workflow-store:add', { projectPath: sourcePath, entryId: entry.id, versionId: history[0].id })
    const secondCopy = (await repository.inactiveWorkflowLanes(sourcePath)).find((workflow) => workflow.name === 'Review Flow (v2)')
    const copiedPromptPath = secondCopy?.lanes[0].agentFilePath ?? ''
    expect(copiedPromptPath).not.toBe('')
    expect(readFileSync(copiedPromptPath, 'utf8')).toBe('# Review agent v2')
    expect(readFileSync(laneFile(sourcePath, 'AgentPrompt.md'), 'utf8')).toBe('# Review agent')
  })

  it('rejects malformed history, restore and versioned add payloads, and restore while agents run (#205)', async () => {
    const { call, sourcePath } = await setUp()
    await expect(call('workflow-store:history', {})).rejects.toThrow('Invalid workflow history payload.')
    await expect(call('workflow-store:restore', { projectPath: sourcePath, workflowId: 'w' })).rejects.toThrow(
      'Invalid workflow restore payload.'
    )
    await expect(call('workflow-store:add', { projectPath: sourcePath, entryId: 'e', versionId: 1 })).rejects.toThrow(
      'Invalid workflow store add payload.'
    )
    vi.mocked(runningAgentsByProject).mockResolvedValueOnce({ [sourcePath]: 1 })
    await expect(
      call('workflow-store:restore', { projectPath: sourcePath, workflowId: 'w', versionId: 'v' })
    ).rejects.toThrow('Restore is unavailable while agents are running')
  })

  it('adds over a prompt file that is only the lane\'s app-written copy', async () => {
    const { call, sourcePath, targetPath } = await setUp()
    const { entry } = await publishedReviewFlow(call, sourcePath)
    mkdirSync(path.dirname(laneFile(targetPath, 'AgentPrompt.md')), { recursive: true })
    writeFileSync(laneFile(targetPath, 'AgentPrompt.md'), 'Review it.', 'utf8')

    const state = (await call('workflow-store:add', { projectPath: targetPath, entryId: entry.id })) as State
    expect(reviewFlowOf(state, targetPath)?.storeEntryId).toBe(entry.id)
    expect(readFileSync(laneFile(targetPath, 'AgentPrompt.md'), 'utf8')).toBe('# Review agent')
  })

  it('applies a rename onto a taken prompt folder by giving the lane its own (#351)', async () => {
    const { call, repository, sourcePath, targetPath } = await setUp()
    const { entry, workflowId, reviewId } = await publishedReviewFlow(call, sourcePath)
    await call('workflow-store:add', { projectPath: targetPath, entryId: entry.id })
    const ideaPrompt = path.join(targetPath, 'SwimlaneAgentPrompt', 'Idea', 'AgentPrompt.md')
    mkdirSync(path.dirname(ideaPrompt), { recursive: true })
    writeFileSync(ideaPrompt, '# Target idea agent', 'utf8')

    await call('workflow:activate', { projectPath: sourcePath, workflowId })
    await call('lane:update', { projectPath: sourcePath, laneId: reviewId, patch: { name: 'Idea' } })
    await republish(call, sourcePath, workflowId)
    const loaded = (await call('project-state:get')) as State

    expect(readFileSync(ideaPrompt, 'utf8')).toBe('# Target idea agent')
    expect(reviewFlowOf(loaded, targetPath)).toMatchObject({ updatePending: false, lanes: [{ name: 'Idea' }] })
    const renamedLane = await addedReviewLane(repository, targetPath)
    expect(renamedLane?.agentFilePath).toContain('Idea-Review-Flow')
    expect(readFileSync(renamedLane?.agentFilePath ?? '', 'utf8')).toBe('# Review agent')
  })

  it('deletes an entry and unlinks the boards', async () => {
    const { call, sourcePath } = await setUp()
    const { entry } = await publishedReviewFlow(call, sourcePath)
    const state = await call('workflow-store:delete', { entryId: entry.id }) as State
    expect(await call('workflow-store:list')).toEqual([])
    expect(reviewFlowOf(state, sourcePath)?.storeEntryId).toBeUndefined()
  })
})

describe('publishing real prompt files (#242)', () => {
  type State = Phase999State

  const prdLane: SwimLane = {
    id: 'prd',
    name: 'Product Requirements Document',
    agentPrompt: '# PRD agent',
    agentFilePath: 'SwimlaneAgentPrompt/PRD/AgentPrompt.md',
    orchestratorFilePath: 'SwimlaneAgentPrompt/PRD/AgentOrchestratorPrompt.md',
    currentAgentOrchestratorPrompt: 'Watch {{tickets}}',
    fullAuto: true,
    nextLaneId: 'dev',
    nextLaneRules: [{ rule: 'needs design', laneId: 'dev' }],
    autoRunAgentId: 'codex',
    autoRunModel: 'opus'
  }
  const devLane: SwimLane = { id: 'dev', name: 'Development', agentPrompt: '', agentFilePath: '' }
  const orchestratorPrompt = 'Orch {{tickets}} {{ticket_numbers}}'

  const writePromptFile = (projectPath: string, relativePath: string, content: string) => {
    const filePath = path.join(projectPath, relativePath)
    mkdirSync(path.dirname(filePath), { recursive: true })
    writeFileSync(filePath, content, 'utf8')
    return filePath
  }

  const setUpPrdBoard = async () => {
    const board = await setUp([prdLane, devLane])
    writePromptFile(board.sourcePath, prdLane.agentFilePath, prdLane.agentPrompt)
    writePromptFile(board.sourcePath, prdLane.orchestratorFilePath ?? '', orchestratorPrompt)
    return board
  }

  const cloneWorkflow = async (call: Awaited<ReturnType<typeof setUp>>['call'], sourcePath: string) => {
    const cloned = await call('workflow:clone', { projectPath: sourcePath, name: 'PRD Flow' }) as State
    return cloned.boards?.[sourcePath].workflows?.find((workflow) => workflow.name === 'PRD Flow')?.id ?? ''
  }

  const targetPrompt = (targetPath: string, fileName: string) =>
    readFileSync(path.join(targetPath, 'SwimlaneAgentPrompt', 'Product-Requirements-Document', fileName), 'utf8')

  it('round-trips both prompt files and the lane config through publish, add and activate', async () => {
    const { call, sourcePath, targetPath } = await setUpPrdBoard()
    const workflowId = await cloneWorkflow(call, sourcePath)
    await call('workflow-store:publish', { projectPath: sourcePath, workflowId })
    const [entry] = await call('workflow-store:list') as { id: string }[]

    const added = (await call('workflow-store:add', { projectPath: targetPath, entryId: entry.id })) as State
    const addedWorkflow = added.boards?.[targetPath].workflows?.find((workflow) => workflow.name === 'PRD Flow')
    const activated = (await call('workflow:activate', { projectPath: targetPath, workflowId: addedWorkflow?.id })) as State

    expect(targetPrompt(targetPath, 'AgentPrompt.md')).toBe(prdLane.agentPrompt)
    expect(targetPrompt(targetPath, 'AgentOrchestratorPrompt.md')).toBe(orchestratorPrompt)
    const liveLanes = activated.boards?.[targetPath].lanes ?? []
    const livePrd = liveLanes.find((lane) => lane.name === prdLane.name)
    const liveDev = liveLanes.find((lane) => lane.name === devLane.name)
    expect(livePrd).toMatchObject({
      agentPrompt: prdLane.agentPrompt,
      currentAgentOrchestratorPrompt: prdLane.currentAgentOrchestratorPrompt,
      fullAuto: true,
      nextLaneId: liveDev?.id,
      nextLaneRules: [{ rule: 'needs design', laneId: liveDev?.id }],
      autoRunAgentId: 'codex',
      autoRunModel: 'opus'
    })
  })

  it('round-trips both prompt files through the lane store', async () => {
    const { call, sourcePath, targetPath } = await setUpPrdBoard()
    await call('lane-store:publish', { projectPath: sourcePath, laneId: 'prd' })
    const [entry] = await call('lane-store:list') as { id: string }[]

    await call('lane-store:add', { projectPath: targetPath, entryId: entry.id })

    expect(targetPrompt(targetPath, 'AgentPrompt.md')).toBe(prdLane.agentPrompt)
    expect(targetPrompt(targetPath, 'AgentOrchestratorPrompt.md')).toBe(orchestratorPrompt)
  })

  it('refuses to publish a prompt file outside the scan directories', async () => {
    const outsideFile = path.join(tmpdir(), 'outside-scan-AgentPrompt.md')
    const { call, repository, sourcePath } = await setUp([{ ...devLane, agentFilePath: outsideFile }])
    const workflowId = 'default'

    await expect(call('workflow-store:publish', { projectPath: sourcePath, workflowId })).rejects.toThrow(
      `Can't publish "Development": its Agent markdown file is outside the scan directories (${outsideFile}).`
    )
    await expect(call('lane-store:publish', { projectPath: sourcePath, laneId: 'dev' })).rejects.toThrow('outside the scan directories')
    expect(await call('workflow-store:list')).toEqual([])
    expect(await call('lane-store:list')).toEqual([])
  })

  it.skipIf(process.platform === 'win32')('refuses to publish a prompt file that links outside the scan directories', async () => {
    const outsideFile = path.join(mkdtempSync(path.join(tmpdir(), 'outside-scan-')), 'secret.md')
    createdRoots.push(path.dirname(outsideFile))
    writeFileSync(outsideFile, 'secret', 'utf8')
    const { call, sourcePath } = await setUp([devLane])
    const linkPath = path.join(sourcePath, 'SwimlaneAgentPrompt', 'Development', 'AgentPrompt.md')
    mkdirSync(path.dirname(linkPath), { recursive: true })
    symlinkSync(outsideFile, linkPath)

    await expect(call('lane-store:publish', { projectPath: sourcePath, laneId: 'dev' })).rejects.toThrow('links outside the scan directories')
    expect(await call('lane-store:list')).toEqual([])
  })

  it.skipIf(process.platform === 'win32' || process.getuid?.() === 0)('refuses to publish an unreadable prompt file', async () => {
    const { call, sourcePath } = await setUpPrdBoard()
    const workflowId = await cloneWorkflow(call, sourcePath)
    const orchestratorFile = path.join(sourcePath, 'SwimlaneAgentPrompt', 'Product-Requirements-Document-PRD-Flow', 'AgentOrchestratorPrompt.md')
    chmodSync(orchestratorFile, 0)

    await expect(call('workflow-store:publish', { projectPath: sourcePath, workflowId })).rejects.toThrow(
      `Can't publish "${prdLane.name}": couldn't read ${orchestratorFile} (EACCES).`
    )
    expect(await call('workflow-store:list')).toEqual([])
  })
})

describe('lane-store:* handlers (#146, #206)', () => {
  type State = Phase999State
  const writeLanePrompt = (projectPath: string, fileName: string, content: string) => {
    mkdirSync(path.dirname(laneFile(projectPath, fileName)), { recursive: true })
    writeFileSync(laneFile(projectPath, fileName), content, 'utf8')
  }
  const publishReview = async (call: Awaited<ReturnType<typeof setUp>>['call'], projectPath: string) => {
    const state = await call('lane-store:publish', { projectPath, laneId: 'review' }) as State
    const [entry] = await call('lane-store:list') as { id: string; name: string }[]
    return { state, entry }
  }

  it('rejects malformed payloads', async () => {
    const { call } = await setUp()
    await expect(call('lane-store:publish', { projectPath: 1, laneId: 'review' })).rejects.toThrow('Invalid lane publish payload.')
    await expect(call('lane-store:publish', null)).rejects.toThrow('Invalid lane publish payload.')
    await expect(call('lane-store:delete', { entryId: 7 })).rejects.toThrow('Invalid lane store delete payload.')
    await expect(call('lane-store:history', {})).rejects.toThrow('Invalid lane store history payload.')
    await expect(call('lane-store:add', { projectPath: '/x' })).rejects.toThrow('Invalid lane store add payload.')
    await expect(call('lane-store:add', { projectPath: '/x', entryId: 'e', versionId: 3 })).rejects.toThrow(
      'Invalid lane store add payload.'
    )
    await expect(call('lane-store:restore', { projectPath: '/x', entryId: 'e' })).rejects.toThrow('Invalid lane store restore payload.')
    await expect(call('lane-store:get-update', { projectPath: '/x' })).rejects.toThrow('Invalid lane update payload.')
  })

  it('refuses a project outside the scan directories', async () => {
    const { call } = await setUp()
    await expect(call('lane-store:publish', { projectPath: '/etc', laneId: 'review' })).rejects.toThrow('outside configured scan directories')
    await expect(call('lane-store:add', { projectPath: '/etc', entryId: 'e' })).rejects.toThrow('outside configured scan directories')
    await expect(call('lane-store:restore', { projectPath: '/etc', entryId: 'e', versionId: 'v' })).rejects.toThrow(
      'outside configured scan directories'
    )
  })

  it.each(['linked lane', 'version copy'])('adds a %s last while agents run, leaving the board as it was (#309)', async (kind) => {
    const { call, repository, sourcePath, targetPath } = await setUp()
    const { entry } = await publishReview(call, sourcePath)
    const [version] = await call('lane-store:history', { entryId: entry.id }) as { id: string }[]
    const versionId = kind === 'version copy' ? version.id : undefined
    const ticket = { id: 't1', number: 1, laneId: 'idea', title: 'T', description: '', createdAt: '2026-01-01T00:00:00.000Z' }
    const state = await repository.getState()
    const targetBoard = state.boards![targetPath]
    await repository.saveState({ ...state, boards: { ...state.boards, [targetPath]: { ...targetBoard, tickets: [ticket] } } })
    vi.mocked(runningAgentsByProject).mockResolvedValue({ [targetPath]: 1 })

    const added = (await call('lane-store:add', { projectPath: targetPath, entryId: entry.id, versionId })) as State

    const board = added.boards![targetPath]
    expect(board.lanes.map((lane) => lane.id)).toEqual(['idea', 'review'])
    expect(board.tickets.map((boardTicket) => boardTicket.laneId)).toEqual(['idea'])
    expect(Boolean(board.laneStoreLinks?.review)).toBe(kind === 'linked lane')
  })

  it('still refuses Restore and Get update while agents run', async () => {
    const { call, sourcePath } = await setUp()
    const { entry } = await publishReview(call, sourcePath)
    vi.mocked(runningAgentsByProject).mockResolvedValue({ [sourcePath]: 1 })

    await expect(call('lane-store:restore', { projectPath: sourcePath, entryId: entry.id, versionId: 'v' })).rejects.toThrow(
      'Restore is unavailable while agents are running'
    )
    await expect(call('lane-store:get-update', { projectPath: sourcePath, laneId: 'review' })).rejects.toThrow(
      'Get update is unavailable while agents are running'
    )
  })

  it('publishes the prompt files and adds them to another board as a linked lane', async () => {
    const { call, sourcePath, targetPath } = await setUp()
    writeLanePrompt(sourcePath, 'AgentPrompt.md', '# Review agent')
    writeLanePrompt(sourcePath, 'AgentOrchestratorPrompt.md', '# Review orchestrator')

    const { state: published, entry } = await publishReview(call, sourcePath)
    expect(entry.name).toBe('In Review')
    expect(published.boards?.[sourcePath].laneStoreLinks?.review?.storeEntryId).toBe(entry.id)

    const state = (await call('lane-store:add', { projectPath: targetPath, entryId: entry.id })) as State
    const targetLanes = state.boards?.[targetPath].lanes.map((lane) => [lane.id, lane.autoRunModel])
    expect(targetLanes).toEqual([['idea', undefined], ['review', 'opus']])
    expect(state.boards?.[targetPath].laneStoreLinks?.review?.storeEntryId).toBe(entry.id)
    expect(readFileSync(laneFile(targetPath, 'AgentPrompt.md'), 'utf8')).toBe('# Review agent')
    expect(readFileSync(laneFile(targetPath, 'AgentOrchestratorPrompt.md'), 'utf8')).toBe('# Review orchestrator')
  })

  it.each(['linked lane', 'version copy'])('adds a %s into its own folder over a different prompt, and keeps it on switching (#351)', async (kind) => {
    const { call, repository, sourcePath, targetPath } = await setUp()
    writeLanePrompt(sourcePath, 'AgentPrompt.md', '# Review agent')
    const { entry } = await publishReview(call, sourcePath)

    const [version] = await call('lane-store:history', { entryId: entry.id }) as { id: string }[]
    const versionId = kind === 'version copy' ? version.id : undefined
    writeLanePrompt(targetPath, 'AgentPrompt.md', 'hand-written')

    const state = (await call('lane-store:add', { projectPath: targetPath, entryId: entry.id, versionId })) as State

    const separatePath = (await repository.lane(targetPath, 'review'))?.agentFilePath ?? ''
    expect(separatePath).toContain('In-Review-Development-Workflow')
    expect(readFileSync(separatePath, 'utf8')).toBe('# Review agent')
    expect(readFileSync(laneFile(targetPath, 'AgentPrompt.md'), 'utf8')).toBe('hand-written')
    if (kind === 'linked lane') expect(state.boards?.[targetPath].laneStoreLinks?.review?.updatePending).toBe(false)

    await nextMillisecond()
    writeLanePrompt(sourcePath, 'AgentPrompt.md', '# Review agent v2')
    await call('lane-store:publish', { projectPath: sourcePath, laneId: 'review' })
    await call('project-state:get')
    expect(readFileSync(separatePath, 'utf8')).toBe(kind === 'linked lane' ? '# Review agent v2' : '# Review agent')

    const cloned = await call('workflow:clone', { projectPath: targetPath, name: 'Other' }) as State
    const otherId = cloned.boards?.[targetPath].workflows?.find((workflow) => workflow.name === 'Other')?.id
    await call('workflow:activate', { projectPath: targetPath, workflowId: otherId })
    await call('workflow:activate', { projectPath: targetPath, workflowId: 'default' })
    expect((await repository.lane(targetPath, 'review'))?.agentFilePath).toBe(separatePath)
  })

  it('adds a lane over an identical prompt in the default folder', async () => {
    const { call, repository, sourcePath, targetPath } = await setUp()
    writeLanePrompt(sourcePath, 'AgentPrompt.md', '# Review agent')
    const { entry } = await publishReview(call, sourcePath)
    writeLanePrompt(targetPath, 'AgentPrompt.md', '# Review agent')
    await call('lane-store:add', { projectPath: targetPath, entryId: entry.id })
    expect((await repository.lane(targetPath, 'review'))?.agentFilePath).toBe('')
  })

  it('pulls a republish into linked boards on load, and leaves locally edited prompts for Get update', async () => {
    const { call, sourcePath, targetPath } = await setUp()
    writeLanePrompt(sourcePath, 'AgentPrompt.md', '# Review agent')
    const { entry } = await publishReview(call, sourcePath)
    await call('lane-store:add', { projectPath: targetPath, entryId: entry.id })

    await nextMillisecond()
    writeLanePrompt(sourcePath, 'AgentPrompt.md', '# Review agent v2')
    await call('lane-store:publish', { projectPath: sourcePath, laneId: 'review' })
    await call('project-state:get')
    expect(readFileSync(laneFile(targetPath, 'AgentPrompt.md'), 'utf8')).toBe('# Review agent v2')

    writeLanePrompt(targetPath, 'AgentPrompt.md', '# Target edit')
    await nextMillisecond()
    writeLanePrompt(sourcePath, 'AgentPrompt.md', '# Review agent v3')
    await call('lane-store:publish', { projectPath: sourcePath, laneId: 'review' })
    const kept = (await call('project-state:get')) as State
    expect(readFileSync(laneFile(targetPath, 'AgentPrompt.md'), 'utf8')).toBe('# Target edit')
    expect(kept.boards?.[targetPath].laneStoreLinks?.review?.updatePending).toBe(true)

    const updated = (await call('lane-store:get-update', { projectPath: targetPath, laneId: 'review' })) as State
    expect(readFileSync(laneFile(targetPath, 'AgentPrompt.md'), 'utf8')).toBe('# Review agent v3')
    expect(updated.boards?.[targetPath].laneStoreLinks?.review?.updatePending).toBe(false)
  })

  it('keeps an orchestrator file that a pre-#242 publish stored as empty when taking an update', async () => {
    const { call, sourcePath, targetPath } = await setUp()
    const { entry } = await publishReview(call, sourcePath)
    await call('lane-store:add', { projectPath: targetPath, entryId: entry.id })
    writeLanePrompt(targetPath, 'AgentOrchestratorPrompt.md', 'Orch {{ticket_numbers}}')

    await nextMillisecond()
    writeLanePrompt(sourcePath, 'AgentPrompt.md', '# Review agent v2')
    await call('lane-store:publish', { projectPath: sourcePath, laneId: 'review' })
    await call('lane-store:get-update', { projectPath: targetPath, laneId: 'review' })

    expect(readFileSync(laneFile(targetPath, 'AgentPrompt.md'), 'utf8')).toBe('# Review agent v2')
    expect(readFileSync(laneFile(targetPath, 'AgentOrchestratorPrompt.md'), 'utf8')).toBe('Orch {{ticket_numbers}}')
  })

  it('lists history and restores an old version onto the restoring board', async () => {
    const { call, sourcePath } = await setUp()
    writeLanePrompt(sourcePath, 'AgentPrompt.md', '# Review agent')
    const { entry } = await publishReview(call, sourcePath)
    await nextMillisecond()
    writeLanePrompt(sourcePath, 'AgentPrompt.md', '# Review agent v2')
    await call('lane-store:publish', { projectPath: sourcePath, laneId: 'review' })

    const history = await call('lane-store:history', { entryId: entry.id }) as { id: string; isCurrent: boolean }[]
    expect(history.map((version) => version.isCurrent)).toEqual([true, false])
    await nextMillisecond()
    await call('lane-store:restore', { projectPath: sourcePath, entryId: entry.id, versionId: history[1].id })

    expect(readFileSync(laneFile(sourcePath, 'AgentPrompt.md'), 'utf8')).toBe('# Review agent')
    expect(await call('lane-store:history', { entryId: entry.id })).toHaveLength(3)
  })

  it('refuses to publish a lane whose prompt file is outside the scan directories or not markdown', async () => {
    const { call, repository, sourcePath } = await setUp()
    await repository.updateSwimLane(sourcePath, 'review', { agentFilePath: '/etc/Prompt.md' })
    await expect(publishReview(call, sourcePath)).rejects.toThrow('outside the scan directories (/etc/Prompt.md)')
    await repository.updateSwimLane(sourcePath, 'review', { agentFilePath: 'notes/review.rtf' })
    await expect(publishReview(call, sourcePath)).rejects.toThrow('Agent markdown file must end in .md or .txt.')
    expect(await call('lane-store:list')).toEqual([])
  })

  it('carries an agent prompt file even when it matches the lane prompt box', async () => {
    const { call, sourcePath, targetPath } = await setUp()
    writeLanePrompt(sourcePath, 'AgentPrompt.md', 'Review it.\n')
    const { entry } = await publishReview(call, sourcePath)
    await call('lane-store:add', { projectPath: targetPath, entryId: entry.id })
    expect(readFileSync(laneFile(targetPath, 'AgentPrompt.md'), 'utf8')).toBe('Review it.\n')
  })

  it('deletes an entry and unlinks the boards', async () => {
    const { call, sourcePath } = await setUp()
    const { entry } = await publishReview(call, sourcePath)
    const state = await call('lane-store:delete', { entryId: entry.id }) as State
    expect(await call('lane-store:list')).toEqual([])
    expect(state.boards?.[sourcePath].laneStoreLinks).toBeUndefined()
  })
})

describe('lane markdown files (#175)', () => {
  it('stores the default paths of a created lane and writes no files (#401)', async () => {
    const { call, sourcePath } = await setUp()
    const lane = { id: 'qa', name: 'In Review', agentPrompt: '', agentFilePath: '' }
    const created = await call('lane:create', { projectPath: sourcePath, lane }) as { agentFilePath: string; orchestratorFilePath: string }
    expect(created.agentFilePath).toBe(laneFile(sourcePath, 'AgentPrompt.md'))
    expect(created.orchestratorFilePath).toBe(laneFile(sourcePath, 'AgentOrchestratorPrompt.md'))
    expect(existsSync(path.join(sourcePath, 'SwimlaneAgentPrompt'))).toBe(false)
  })

  it('leaves a git project clean when a lane is created, opened, renamed and deleted (#401)', async () => {
    const { call, sourcePath } = await setUp()
    execFileSync('git', ['init', '-q'], { cwd: sourcePath })
    const gitStatus = () => execFileSync('git', ['status', '--porcelain'], { cwd: sourcePath, encoding: 'utf8' })
    const lane = { id: 'qa', name: 'QA', agentPrompt: '', agentFilePath: '' }

    await call('lane:create', { projectPath: sourcePath, lane })
    expect(gitStatus()).toBe('')
    await call('lane:ensure-markdown-files', { projectPath: sourcePath, laneId: 'review' })
    expect(gitStatus()).toBe('')
    await call('lane:update', { projectPath: sourcePath, laneId: 'qa', patch: { name: 'In QA' } })
    await call('lane:ensure-markdown-files', { projectPath: sourcePath, laneId: 'qa' })
    expect(gitStatus()).toBe('')
    await call('lane:delete', { projectPath: sourcePath, laneId: 'qa' })
    expect(gitStatus()).toBe('')
  })

  it.each(['agent', 'orchestrator'] as const)(
    'reads an %s file added by hand at the stored path, also after a rename (#401)',
    async (kind) => {
      const { call, repository, sourcePath } = await setUp()
      await call('lane:create', { projectPath: sourcePath, lane: { id: 'qa', name: 'QA', agentPrompt: '', agentFilePath: '' } })
      const readContext = async () => {
        const lane = await repository.lane(sourcePath, 'qa')
        const filePath = kind === 'agent' ? lane?.agentFilePath : lane?.orchestratorFilePath
        const context = await call('lane:read-markdown-context', { kind, projectPath: sourcePath, laneName: lane?.name, filePath })
        return { filePath: filePath ?? '', context }
      }
      const { filePath, context: missingContext } = await readContext()
      expect(missingContext).toBeNull()

      mkdirSync(path.dirname(filePath), { recursive: true })
      writeFileSync(filePath, 'By hand.', 'utf8')
      expect((await readContext()).context).toEqual({ filePath, content: 'By hand.' })

      await call('lane:update', { projectPath: sourcePath, laneId: 'qa', patch: { name: 'In QA' } })
      expect((await readContext()).context).toEqual({ filePath, content: 'By hand.' })
    }
  )

  it('fills only empty fields of an existing lane and never overwrites a file', async () => {
    const { call, repository, sourcePath } = await setUp()
    mkdirSync(path.dirname(laneFile(sourcePath, 'AgentPrompt.md')), { recursive: true })
    writeFileSync(laneFile(sourcePath, 'AgentPrompt.md'), 'Hand-written guide.', 'utf8')
    await repository.updateSwimLane(sourcePath, 'review', { orchestratorFilePath: 'docs/orchestrator.txt' })

    const lane = await call('lane:ensure-markdown-files', { projectPath: sourcePath, laneId: 'review' }) as {
      agentFilePath: string
      orchestratorFilePath: string
    }

    expect(lane.agentFilePath).toBe(laneFile(sourcePath, 'AgentPrompt.md'))
    expect(lane.orchestratorFilePath).toBe('docs/orchestrator.txt')
    expect(readFileSync(lane.agentFilePath, 'utf8')).toBe('Hand-written guide.')
    expect(existsSync(laneFile(sourcePath, 'AgentOrchestratorPrompt.md'))).toBe(false)
  })

  it('leaves a lane of a locked workflow unchanged and writes no files', async () => {
    const { call, repository, sourcePath } = await setUp()
    await call('workflow:setLocked', { projectPath: sourcePath, workflowId: 'default', locked: true })
    const laneBefore = await repository.lane(sourcePath, 'review')

    expect(await call('lane:ensure-markdown-files', { projectPath: sourcePath, laneId: 'review' })).toEqual(laneBefore)
    expect(existsSync(path.join(sourcePath, 'SwimlaneAgentPrompt'))).toBe(false)
    await expect(call('workflow:setLocked', { projectPath: sourcePath, workflowId: 'default' })).rejects.toThrow('Invalid workflow lock payload.')
  })

  it('refuses a project outside the scan directories and skips an unknown lane', async () => {
    const { call, sourcePath } = await setUp()
    await expect(call('lane:ensure-markdown-files', { projectPath: '/etc', laneId: 'review' })).rejects.toThrow('outside configured scan directories')
    expect(await call('lane:ensure-markdown-files', { projectPath: sourcePath, laneId: 'missing' })).toBeNull()
  })

  it("reads the lane's agent file as context, .txt included", async () => {
    const { call, sourcePath } = await setUp()
    writeFileSync(path.join(sourcePath, 'guide.txt'), 'Run the linter.', 'utf8')
    const read = (filePath: string) =>
      call('lane:read-markdown-context', { kind: 'agent', projectPath: sourcePath, laneName: 'In Review', filePath })
    expect(await read('guide.txt')).toEqual({ filePath: path.join(sourcePath, 'guide.txt'), content: 'Run the linter.' })
    expect(await read('missing.md')).toBeNull()
    await expect(call('lane:read-markdown-context', { kind: 'other', projectPath: sourcePath, laneName: 'x', filePath: '' })).rejects.toThrow(
      'Invalid read request.'
    )
  })
})

describe('machines (#162)', () => {
  const ticketLaunch = { number: 1, branchName: 't1-x', command: 'claude', title: '1-Idea' }
  const autoRunPayload = (projectPath: string, machine: unknown, remotePath?: string) => ({
    projectPath,
    targetId: 'iterm2',
    tickets: [{ ...ticketLaunch, machine }],
    useWorktrees: true,
    remotePaths: remotePath === undefined ? {} : { [String(machine)]: remotePath }
  })

  it.each([
    ['elsewhere', '/srv/repo', 'Unknown machine: elsewhere'],
    ['-oProxyCommand=touch /tmp/x', '/srv/repo', 'Unknown machine'],
    ['box;id', '/srv/repo', 'Unknown machine'],
    ['saved:removed', '/srv/repo', 'Unknown machine: saved:removed'],
    ['box', 'relative/repo', 'Invalid remote repo path.'],
    ['box', '/srv/repo\n; id', 'Invalid remote repo path.'],
    ['box', undefined, 'Set the remote repo path for box.']
  ])('rejects machine %j with path %j before opening anything', async (machine, remotePath, message) => {
    const { call, sourcePath } = await setUp()
    await expect(call('lane:auto-run', autoRunPayload(sourcePath, machine, remotePath))).rejects.toThrow(message)
  })

  it('opens no tab and makes no local worktree when one machine in a mixed run is unreachable', async () => {
    const { call, sourcePath } = await setUp()
    const saved = await call('machines:save', { name: 'Closed port', host: '127.0.0.1', port: 1 }) as MachineSettings
    const machineRef = `saved:${saved.machines[0].id}`
    const payload = {
      projectPath: sourcePath,
      targetId: 'iterm2',
      tickets: [ticketLaunch, { ...ticketLaunch, number: 2, branchName: 't2-x', machine: machineRef }],
      useWorktrees: true,
      remotePaths: { [machineRef]: '/srv/repo' }
    }
    const result = (await call('lane:auto-run', payload)) as AutoRunLaunchResult
    expect(result.passingFailure).toContain('Cannot reach Closed port over SSH')
    expect(result.runDirectories).toEqual([])
    expect(existsSync(path.join(sourcePath, '.worktrees'))).toBe(false)
  })

  it('saves, edits and removes a machine, keeping only the key file path', async () => {
    const { call } = await setUp()
    const added = await call('machines:save', { name: 'Hetzner', host: 'box.example.com', user: 'deploy', port: '2222', keyPath: '~/.ssh/id' }) as MachineSettings
    const [machine] = added.machines
    expect(machine).toEqual({ id: machine.id, name: 'Hetzner', host: 'box.example.com', user: 'deploy', port: 2222, keyPath: '~/.ssh/id' })
    expect(added.configHosts).toEqual(['box'])

    const edited = await call('machines:save', { ...machine, name: 'Hetzner 2', port: undefined }) as MachineSettings
    expect(edited.machines).toEqual([{ id: machine.id, name: 'Hetzner 2', host: 'box.example.com', user: 'deploy', keyPath: '~/.ssh/id' }])
    expect((await call('machines:list') as MachineSettings).machines).toHaveLength(1)

    expect((await call('machines:remove', machine.id) as MachineSettings).machines).toEqual([])
  })

  it.each([
    [{ name: '', host: 'box' }, 'A machine needs a name'],
    [{ name: 'A', host: '' }, 'A machine needs a host.'],
    [{ name: 'A', host: '-oProxyCommand=x' }, 'Invalid machine host'],
    [{ name: 'A', host: 'a b' }, 'Invalid machine host'],
    [{ name: 'A', host: 'box', user: '-l' }, 'Invalid machine user'],
    [{ name: 'A', host: 'box', user: 'me;id' }, 'Invalid machine user'],
    [{ name: 'A', host: 'box', port: 70000 }, 'Invalid machine port'],
    [{ name: 'A', host: 'box', port: '22x' }, 'Invalid machine port'],
    [{ name: 'A', host: 'box', keyPath: '-oProxyCommand=x' }, 'Invalid key file path'],
    [{ name: 'A', host: 'box', keyPath: 'relative/key' }, 'Invalid key file path']
  ])('rejects machine %j', async (machine, message) => {
    const { call } = await setUp()
    await expect(call('machines:save', machine)).rejects.toThrow(message)
  })

  it('refuses a second machine with the same name, ignoring case', async () => {
    const { call } = await setUp()
    await call('machines:save', { name: 'Hetzner', host: 'a' })
    await expect(call('machines:save', { name: 'hetzner', host: 'b' })).rejects.toThrow('A machine named hetzner already exists.')
  })

  it('sets and clears the ssh config path, refusing a relative or option-like one', async () => {
    const { call } = await setUp()
    expect((await call('machines:set-config', '~/work/ssh_config') as MachineSettings).sshConfigPath).toBe('~/work/ssh_config')
    await expect(call('machines:set-config', '-F/etc/passwd')).rejects.toThrow('Invalid ssh config path')
    await expect(call('machines:set-config', 'config')).rejects.toThrow('Invalid ssh config path')
    expect((await call('machines:set-config', '') as MachineSettings).sshConfigPath).toBe('')
  })

  it('remembers the remote repo path per project and machine', async () => {
    const { call, sourcePath, targetPath } = await setUp()
    await call('machines:set-remote-path', { projectPath: sourcePath, machineRef: 'box', remotePath: '~/code/source' })
    const settings = await call('machines:set-remote-path', { projectPath: targetPath, machineRef: 'box', remotePath: '/srv/target' }) as MachineSettings
    expect(settings.remoteRepoPaths).toEqual({ [sourcePath]: { box: '~/code/source' }, [targetPath]: { box: '/srv/target' } })
    await expect(call('machines:set-remote-path', { projectPath: sourcePath, machineRef: 'box', remotePath: 'relative' })).rejects.toThrow(
      'Invalid remote repo path.'
    )
    await expect(call('machines:set-remote-path', { projectPath: sourcePath, machineRef: '', remotePath: '/srv' })).rejects.toThrow(
      'Invalid remote repo path request.'
    )
  })

  it('refuses to test, open or run on an unknown machine', async () => {
    const { call, sourcePath } = await setUp()
    await expect(call('machines:test', 'elsewhere')).rejects.toThrow('Unknown machine: elsewhere')
    const openPayload = { projectPath: sourcePath, targetId: 'iterm2', command: 'claude', machine: 'elsewhere' }
    await expect(call('project:open-in', openPayload)).rejects.toThrow('Unknown machine: elsewhere')
    const runPayload = { projectPath: sourcePath, agentId: 'claude-code', prompt: 'go', machine: 'saved:gone', remotePath: '/srv' }
    await expect(call('ticket:run-agent', runPayload)).rejects.toThrow('Unknown machine: saved:gone')
  })

  it('refuses a remote run in an editor, which has no shell to run it in', async () => {
    const { call, sourcePath } = await setUp()
    const payload = { projectPath: sourcePath, targetId: 'zed', command: 'claude', machine: 'box', remotePath: '~/repo' }
    await expect(call('project:open-in', payload)).rejects.toThrow('A remote run needs a command and a terminal.')
  })
})

describe('orchestrator machine payload (#165)', () => {
  const ticketLaunch = { number: 1, branchName: 't1-x', command: 'claude', title: '1-Idea' }
  const orchestrator = { command: 'claude watch', title: 'AUTORUN-ORCHESTRATOR-IDEA' }
  const autoRunPayload = (projectPath: string, extra: Record<string, unknown>) => ({
    projectPath,
    targetId: 'iterm2',
    tickets: [ticketLaunch],
    useWorktrees: false,
    orchestrator,
    ...extra
  })

  it.each([
    ['elsewhere', { elsewhere: '/srv/repo' }, 'Unknown machine: elsewhere'],
    ['-oProxyCommand=touch /tmp/x', {}, 'Unknown machine'],
    ['saved:removed', {}, 'Unknown machine: saved:removed'],
    ['box', { box: 'relative/repo' }, 'Invalid remote repo path.'],
    [42, {}, 'Invalid Auto Run orchestrator.']
  ])('rejects orchestratorMachine %j before opening anything', async (orchestratorMachine, remotePaths, message) => {
    const { call, sourcePath } = await setUp()
    await expect(call('lane:auto-run', autoRunPayload(sourcePath, { orchestratorMachine, remotePaths }))).rejects.toThrow(message)
  })

  it('refuses a remote orchestrator without an orchestrator tab', async () => {
    const { call, sourcePath } = await setUp()
    const payload = autoRunPayload(sourcePath, { orchestrator: undefined, orchestratorMachine: 'box', remotePaths: { box: '/srv/repo' } })
    await expect(call('lane:auto-run', payload)).rejects.toThrow('Invalid Auto Run orchestrator.')
  })
})

describe('Auto Run with no tickets (#301)', () => {
  const laneTab = { command: 'claude watch', title: 'AUTORUN-ORCHESTRATOR-IDEA' }
  const leadTab = { command: 'claude lead', title: 'AUTORUN-LEAD-ORCHESTRATOR' }
  const setUpEmptyRun = async () => {
    const { repository, sourcePath } = await setUp()
    const openTabs = vi.fn(async () => undefined)
    const handlers = createIpcHandlers({
      homeDirectory: tmpdir(),
      attachmentsRoot: tmpdir(),
      startedAt: new Date().toISOString(),
      ticketTracker: () => ({}),
      tabExitMarkerDirectory: path.join(createdRoots.at(-1)!, 'tab-exits'),
      pickDirectory: async () => null,
      writeClipboard: () => undefined,
      openPath: async () => '',
      trashItem: async () => undefined,
      listSshConfigHosts: () => ['box'],
      commandRunners: { iterm2: openTabs }
    })
    const caller = { repository } as unknown as CallContext
    const run = (extra: Record<string, unknown>) =>
      handlers['lane:auto-run']({ projectPath: sourcePath, targetId: 'iterm2', tickets: [], useWorktrees: true, ...extra }, caller)
    return { run, openTabs, sourcePath }
  }

  it.each([
    ['the lane orchestrator', { orchestrator: laneTab }, laneTab],
    ['the Lead', { leadOrchestrator: leadTab }, leadTab]
  ])('opens only %s', async (_case, launches, openedTab) => {
    const { run, openTabs, sourcePath } = await setUpEmptyRun()
    expect(await run(launches)).toEqual({ runDirectories: [] })
    expect(openTabs).toHaveBeenCalledExactlyOnceWith(sourcePath, [{ window: 'orchestrator', tabs: [openedTab] }], false)
  })

  it('prepares the repo on a remote orchestrator machine, so a missing one is cloned', async () => {
    const { run, openTabs } = await setUpEmptyRun()
    vi.mocked(prepareRemoteRun).mockResolvedValueOnce({ remoteRoot: '/srv/repo', worktreePaths: [] })

    await run({ orchestrator: laneTab, orchestratorMachine: 'box', remotePaths: { box: '/srv/repo' } })

    const remote = expect.objectContaining({ path: '/srv/repo' })
    expect(prepareRemoteRun).toHaveBeenCalledExactlyOnceWith(remote, [], false, expect.any(Function))
    expect(openTabs).toHaveBeenCalledOnce()
  })

  it('opens a Lead alone on a remote machine', async () => {
    const { run, openTabs, sourcePath } = await setUpEmptyRun()
    vi.mocked(prepareRemoteRun).mockResolvedValueOnce({ remoteRoot: '/srv/repo', worktreePaths: [] })

    await run({ leadOrchestrator: leadTab, orchestratorMachine: 'box', remotePaths: { box: '/srv/repo' } })

    const sshLeadTab = { title: leadTab.title, command: expect.stringContaining('ssh') }
    expect(openTabs).toHaveBeenCalledExactlyOnceWith(sourcePath, [{ window: 'orchestrator', tabs: [sshLeadTab] }], false)
  })

  it('opens a separate Lead in its own window', async () => {
    const { run, openTabs, sourcePath } = await setUpEmptyRun()
    await run({ orchestrator: laneTab, leadOrchestrator: leadTab, sessionWindows: { leadSeparate: true } })
    const windowGroups = [
      { window: 'lead', tabs: [leadTab] },
      { window: 'orchestrator', tabs: [laneTab] }
    ]
    expect(openTabs).toHaveBeenCalledExactlyOnceWith(sourcePath, windowGroups, false)
  })

  it('tells the terminal when a handoff opens the tabs', async () => {
    const { run, openTabs, sourcePath } = await setUpEmptyRun()
    await run({ orchestrator: laneTab, isHandoff: true })
    expect(openTabs).toHaveBeenCalledExactlyOnceWith(sourcePath, [{ window: 'orchestrator', tabs: [laneTab] }], true)
  })

  it.each([null, 'separate', [], { ticketsSeparate: 'yes' }, { leadSeparate: 1 }])('refuses the window choice %j', async (sessionWindows) => {
    const { run, openTabs } = await setUpEmptyRun()
    await expect(run({ orchestrator: laneTab, sessionWindows })).rejects.toThrow('Invalid Auto Run windows.')
    expect(openTabs).not.toHaveBeenCalled()
  })

  it.each([{}, { tickets: undefined, orchestrator: laneTab }])('refuses a run with nothing to open: %j', async (payload) => {
    const { run, openTabs } = await setUpEmptyRun()
    await expect(run(payload)).rejects.toThrow('No tickets to run.')
    expect(openTabs).not.toHaveBeenCalled()
  })
})

describe('Auto Run keeps the window in front of Ghostty (#290)', () => {
  const setUpLaunch = async () => {
    const { repository, sourcePath } = await setUp()
    const launchOrder: string[] = []
    const recordLaunch = (runnerId: string) => async () => {
      launchOrder.push(`${runnerId} launched`)
    }
    const keepCallerWindowInFront = vi.fn(async <T,>(_caller: CallContext, launch: () => Promise<T>) => {
      launchOrder.push('window pinned')
      const launched = await launch()
      launchOrder.push('window unpinned')
      return launched
    })
    const handlers = createIpcHandlers({
      homeDirectory: tmpdir(),
      attachmentsRoot: tmpdir(),
      startedAt: new Date().toISOString(),
      ticketTracker: () => ({}),
      tabExitMarkerDirectory: path.join(createdRoots.at(-1)!, 'tab-exits'),
      pickDirectory: async () => null,
      writeClipboard: () => undefined,
      openPath: async () => '',
      trashItem: async () => undefined,
      commandRunners: { ghostty: recordLaunch('ghostty'), iterm2: recordLaunch('iterm2') },
      keepCallerWindowInFront
    })
    const caller = { repository } as unknown as CallContext
    const autoRunIn = (targetId: string) =>
      handlers['lane:auto-run'](
        { projectPath: sourcePath, targetId, tickets: [{ number: 1, branchName: 't1-x', command: 'claude', title: '1-Idea' }] },
        caller
      )
    return { autoRunIn, launchOrder, keepCallerWindowInFront, caller }
  }

  it('pins the calling window for the whole Ghostty launch', async () => {
    const { autoRunIn, launchOrder, keepCallerWindowInFront, caller } = await setUpLaunch()
    await autoRunIn('ghostty')
    expect(launchOrder).toEqual(['window pinned', 'ghostty launched', 'window unpinned'])
    expect(keepCallerWindowInFront).toHaveBeenCalledWith(caller, expect.any(Function))
  })

  it('leaves the window alone for a terminal that is meant to come forward', async () => {
    const { autoRunIn, launchOrder, keepCallerWindowInFront } = await setUpLaunch()
    await autoRunIn('iterm2')
    expect(launchOrder).toEqual(['iterm2 launched'])
    expect(keepCallerWindowInFront).not.toHaveBeenCalled()
  })
})

describe('#441 start request handlers', () => {
  const startRequest = { id: 'request', laneId: 'review' }
  const refusal = { ...startRequest, reason: 'The branch is in use' }

  const setUpTicket = async () => {
    const { call, sourcePath } = await setUp()
    const ticket = { id: 'ticket', laneId: 'review', title: 'Ticket', description: '', createdAt: '2026-01-01T00:00:00.000Z' }
    await call('ticket:create', { projectPath: sourcePath, ticket })
    return call
  }

  it('claim a request once, then save its refusal', async () => {
    const call = await setUpTicket()
    await call('ticket:update', { id: 'ticket', patch: { startRequest } })
    expect(await call('ticket:save-start-refusal', { id: 'ticket', refusal })).toBeNull()
    expect(await call('ticket:claim-start-request', { id: 'ticket', requestId: 'request' })).toMatchObject({ id: 'ticket' })
    expect(await call('ticket:claim-start-request', { id: 'ticket', requestId: 'request' })).toBeNull()
    expect(await call('ticket:save-start-refusal', { id: 'ticket', refusal })).toMatchObject({ startRefusal: refusal })
  })

  it('refuse a claim without a request id and a refusal without a reason', async () => {
    const call = await setUpTicket()
    await expect(call('ticket:claim-start-request', { id: 'ticket' })).rejects.toThrow('Invalid start request claim payload.')
    await expect(call('ticket:save-start-refusal', { id: 'ticket', refusal: startRequest })).rejects.toThrow('Invalid start refusal payload.')
  })
})

describe('#450 question handlers', () => {
  it('list a board without questions and return null for one that is gone', async () => {
    const { call, sourcePath, targetPath } = await setUp()
    expect(await call('question:list', { projectPath: sourcePath })).toEqual([])
    expect(await call('question:list', { projectPath: targetPath })).toEqual([])
    expect(await call('question:answer', { id: 'gone', answer: 'Yes' })).toBeNull()
    expect(await call('question:reopen', { id: 'gone' })).toBeNull()
  })

  it('refuse a malformed payload and a blank answer', async () => {
    const { call } = await setUp()
    await expect(call('question:list', {})).rejects.toThrow('Invalid question list payload.')
    await expect(call('question:answer', { id: 'question' })).rejects.toThrow('Invalid question answer payload.')
    await expect(call('question:answer', { id: 'question', answer: ' \n' })).rejects.toThrow("answer must be text that isn't blank")
    await expect(call('question:reopen', undefined)).rejects.toThrow('Invalid question reopen payload.')
  })
})

describe('project:update-lead-orchestrator-settings', () => {
  it('saves a valid patch on its own board only', async () => {
    const { call, sourcePath, targetPath } = await setUp()
    const patch = { orchestratorPollMinutes: 7, orchestratorAgentId: 'codex' }

    const state = (await call('project:update-lead-orchestrator-settings', { projectPath: sourcePath, patch })) as Phase999State

    expect(state.boards?.[sourcePath].leadOrchestratorSettings).toMatchObject(patch)
    expect(state.boards?.[targetPath].leadOrchestratorSettings).toMatchObject({ orchestratorPollMinutes: 2 })
  })

  it.each([
    [{ orchestratorPollMinutes: 0 }],
    [{ orchestratorPollMinutes: 1.5 }],
    [{ orchestratorPollMinutes: '3' }],
    [{ orchestratorPollActive: 1 }],
    [{ orchestratorFilePath: null }],
    [{ constructor: 'x' }],
    [null]
  ])('refuses %j', async (patch) => {
    const { call, sourcePath } = await setUp()

    await expect(call('project:update-lead-orchestrator-settings', { projectPath: sourcePath, patch })).rejects.toThrow(
      'Invalid Lead orchestrator settings payload.'
    )
  })
})

describe('metrics:report', () => {
  const setUpReport = async (savePath: string | null) => {
    const { repository, sourcePath } = await setUp()
    const pickSavePath = vi.fn(async () => savePath)
    const renderPdf = vi.fn(async (html: string) => new TextEncoder().encode(html))
    const handlers = createIpcHandlers({
      homeDirectory: tmpdir(),
      attachmentsRoot: tmpdir(),
      startedAt: new Date().toISOString(),
      ticketTracker: () => ({}),
      tabExitMarkerDirectory: path.join(createdRoots.at(-1)!, 'tab-exits'),
      pickDirectory: async () => null,
      writeClipboard: () => undefined,
      openPath: async () => '',
      pickSavePath,
      renderPdf
    })
    const report = (payload: unknown) => handlers['metrics:report'](payload, { repository } as unknown as CallContext)
    return { report, pickSavePath, renderPdf, sourcePath }
  }

  const reportFile = (extension: string) => {
    const directory = mkdtempSync(path.join(tmpdir(), 'metrics-report-test-'))
    createdRoots.push(directory)
    return path.join(directory, `report.${extension}`)
  }

  it('rejects bad formats, bad dates and a start after the end', async () => {
    const { report, sourcePath, pickSavePath } = await setUpReport(null)
    await expect(report({ projectPath: sourcePath, format: 'xlsx' })).rejects.toThrow('Invalid report format.')
    await expect(report({ projectPath: sourcePath, format: 'csv', start: '2026-13-01' })).rejects.toThrow('Invalid report date.')
    await expect(report({ projectPath: sourcePath, format: 'csv', start: '2026-07-02', end: '2026-07-01' })).rejects.toThrow(
      'Report start date is after its end date.'
    )
    await expect(report({ projectPath: '/not/a/project', format: 'csv' })).rejects.toThrow('Unknown project.')
    expect(pickSavePath).not.toHaveBeenCalled()
  })

  it('writes nothing when the save dialog is cancelled', async () => {
    const { report, sourcePath, renderPdf } = await setUpReport(null)
    await expect(report({ projectPath: sourcePath, format: 'pdf' })).resolves.toEqual({ cancelled: true })
    expect(renderPdf).not.toHaveBeenCalled()
  })

  it('offers a default name and writes the CSV to the chosen path', async () => {
    const savePath = reportFile('csv')
    const { report, sourcePath, pickSavePath } = await setUpReport(savePath)
    await expect(report({ projectPath: sourcePath, format: 'csv', start: '2026-06-09' })).resolves.toEqual({ path: savePath })
    expect(pickSavePath).toHaveBeenCalledWith('Source-report-2026-06-09_all.csv', 'csv', expect.anything())
    expect(readFileSync(savePath, 'utf8')).toBe('Day,Items,Summary\n')
  })

  it('renders the PDF from the report HTML', async () => {
    const savePath = reportFile('pdf')
    const { report, sourcePath, renderPdf } = await setUpReport(savePath)
    await report({ projectPath: sourcePath, format: 'pdf' })
    expect(renderPdf).toHaveBeenCalledWith(expect.stringContaining('Source — Completed work report'))
    expect(readFileSync(savePath, 'utf8')).toContain('<!DOCTYPE html>')
  })
})

describe('projects:scan per caller (#276)', () => {
  it('runs one scan per window, and a cancel from one window leaves the other scan running', async () => {
    const { repository: repositoryA, scanDirectory } = await setUp()
    const { repository: repositoryB } = await setUp()
    const handlers = createIpcHandlers({
      homeDirectory: tmpdir(),
      attachmentsRoot: tmpdir(),
      startedAt: new Date().toISOString(),
      ticketTracker: () => ({}),
      tabExitMarkerDirectory: path.join(createdRoots.at(-1)!, 'tab-exits'),
      pickDirectory: async () => null,
      writeClipboard: () => undefined,
      openPath: async () => '',
      trashItem: async () => undefined
    })
    const windowContext = (repository: StateStorage) =>
      ({ repository, onScanProgress: () => undefined, onPageGone: () => () => undefined }) as unknown as CallContext
    const windowA = windowContext(repositoryA)
    const windowB = windowContext(repositoryB)
    const scanPayload = { scanDirectories: [scanDirectory], hiddenPaths: [], thirdPartyPaths: [] }

    const scanInA = handlers['projects:scan'](scanPayload, windowA) as Promise<unknown>
    const scanInB = handlers['projects:scan'](scanPayload, windowB) as Promise<unknown>
    const scanInBCancelled = expect(scanInB).rejects.toThrow('aborted')
    handlers['projects:scan-cancel'](undefined, windowB)

    await expect(scanInA).resolves.toBeTruthy()
    await scanInBCancelled
  })
})

describe('workflow:clone prompt copies (#295)', () => {
  type State = Phase999State

  const setUpReviewPrompts = async () => {
    const board = await setUp()
    mkdirSync(path.dirname(laneFile(board.sourcePath, 'AgentPrompt.md')), { recursive: true })
    writeFileSync(laneFile(board.sourcePath, 'AgentPrompt.md'), '# Review agent', 'utf8')
    writeFileSync(laneFile(board.sourcePath, 'AgentOrchestratorPrompt.md'), '# Review orchestrator', 'utf8')
    return board
  }

  const cloneLane = async (call: Awaited<ReturnType<typeof setUp>>['call'], sourcePath: string, name: string) => {
    const cloned = await call('workflow:clone', { projectPath: sourcePath, name }) as State
    const workflowId = cloned.boards?.[sourcePath].workflows?.find((workflow) => workflow.name === name)?.id
    const activated = (await call('workflow:activate', { projectPath: sourcePath, workflowId })) as State
    return laneWithBaseId(activated.boards?.[sourcePath].lanes ?? [], reviewLane.id)
  }

  it('gives the clone its own copy of each prompt file, with the same text', async () => {
    const { call, sourcePath } = await setUpReviewPrompts()

    const clonedLane = await cloneLane(call, sourcePath, 'Review Flow')

    const agentCopy = reviewFlowCopy(sourcePath, 'AgentPrompt.md')
    const orchestratorCopy = reviewFlowCopy(sourcePath, 'AgentOrchestratorPrompt.md')
    expect(clonedLane).toMatchObject({ agentFilePath: agentCopy, orchestratorFilePath: orchestratorCopy })
    const readContext = (kind: string, filePath: string) =>
      call('lane:read-markdown-context', { kind, projectPath: sourcePath, laneName: reviewLane.name, filePath })
    expect(await readContext('agent', agentCopy)).toMatchObject({ content: '# Review agent' })
    expect(await readContext('orchestrator', orchestratorCopy)).toMatchObject({ content: '# Review orchestrator' })

    writeFileSync(agentCopy, '# Edited in the clone', 'utf8')
    expect(readFileSync(laneFile(sourcePath, 'AgentPrompt.md'), 'utf8')).toBe('# Review agent')
    writeFileSync(laneFile(sourcePath, 'AgentOrchestratorPrompt.md'), '# Edited in the source', 'utf8')
    expect(readFileSync(orchestratorCopy, 'utf8')).toBe('# Review orchestrator')
  })

  it("writes the clone's lane ids into the copied files and leaves the source files as they were (#471)", async () => {
    const lanes: SwimLane[] = [{ id: 'prd', name: 'PRD', agentPrompt: '', agentFilePath: '' }, reviewLane]
    const { call, sourcePath } = await setUp(lanes)
    const agentPrompt = "Read docs/review.md. Move the ticket to prd.\r\nlane_id = 'review' — {{next_lane_id}}\n"
    mkdirSync(path.dirname(laneFile(sourcePath, 'AgentPrompt.md')), { recursive: true })
    writeFileSync(laneFile(sourcePath, 'AgentPrompt.md'), agentPrompt, 'utf8')
    writeFileSync(laneFile(sourcePath, 'AgentOrchestratorPrompt.md'), 'ticket list --watch-lane review', 'utf8')

    const clonedLane = await cloneLane(call, sourcePath, 'Review Flow')

    const suffix = clonedLane!.id.slice('review'.length)
    expect(readFileSync(reviewFlowCopy(sourcePath, 'AgentPrompt.md'), 'utf8')).toBe(
      `Read docs/review.md. Move the ticket to prd${suffix}.\r\nlane_id = 'review${suffix}' — {{next_lane_id}}\n`
    )
    expect(readFileSync(reviewFlowCopy(sourcePath, 'AgentOrchestratorPrompt.md'), 'utf8')).toBe(`ticket list --watch-lane review${suffix}`)
    expect(readFileSync(laneFile(sourcePath, 'AgentPrompt.md'), 'utf8')).toBe(agentPrompt)
    expect(readFileSync(laneFile(sourcePath, 'AgentOrchestratorPrompt.md'), 'utf8')).toBe('ticket list --watch-lane review')
  })

  it('suffixes the copy folder when the name is taken and copies only the files that exist', async () => {
    const { call, sourcePath } = await setUp()
    mkdirSync(path.dirname(laneFile(sourcePath, 'AgentPrompt.md')), { recursive: true })
    writeFileSync(laneFile(sourcePath, 'AgentPrompt.md'), '# Review agent', 'utf8')
    mkdirSync(path.join(sourcePath, 'SwimlaneAgentPrompt', 'In-Review-Review-Flow'))

    const clonedLane = await cloneLane(call, sourcePath, 'Review Flow')

    const copyFolder = path.join(sourcePath, 'SwimlaneAgentPrompt', 'In-Review-Review-Flow-2')
    expect(clonedLane?.agentFilePath).toBe(path.join(copyFolder, 'AgentPrompt.md'))
    expect(readFileSync(path.join(copyFolder, 'AgentPrompt.md'), 'utf8')).toBe('# Review agent')
    expect(existsSync(path.join(copyFolder, 'AgentOrchestratorPrompt.md'))).toBe(false)
  })

  it('creates no folder for a lane without prompt files', async () => {
    const { call, sourcePath } = await setUp()

    const clonedLane = await cloneLane(call, sourcePath, 'Review Flow')

    expect(clonedLane?.agentFilePath).toBe('')
    expect(existsSync(path.join(sourcePath, 'SwimlaneAgentPrompt'))).toBe(false)
  })

  it('keeps the source prompt folder when the cloned lane is deleted', async () => {
    const { call, sourcePath } = await setUpReviewPrompts()
    const clonedLane = await cloneLane(call, sourcePath, 'Review Flow')

    const status = await call('lane:prompt-folder-status', { projectPath: sourcePath, laneId: clonedLane?.id })

    expect(status).toMatchObject({ folder: 'SwimlaneAgentPrompt/In-Review/', sharedWith: { kind: 'workflow' } })
  })

  it('leaves no workflow and no copied folder when the clone fails', async () => {
    const { call, repository, sourcePath } = await setUpReviewPrompts()
    const workflowNames = async () => (await repository.getState()).boards?.[sourcePath].workflows?.map((workflow) => workflow.name)
    const namesBefore = await workflowNames()
    vi.spyOn(repository, 'cloneWorkflow').mockImplementationOnce(async (projectPath, name, copyPrompts) => {
      copyPrompts?.((await repository.getState()).boards?.[projectPath].lanes ?? [], name, new Map())
      throw new Error('insert failed')
    })

    await expect(call('workflow:clone', { projectPath: sourcePath, name: 'Review Flow' })).rejects.toThrow('insert failed')

    expect(existsSync(path.join(sourcePath, 'SwimlaneAgentPrompt', 'In-Review-Review-Flow'))).toBe(false)
    expect(await workflowNames()).toEqual(namesBefore)
    expect(readFileSync(laneFile(sourcePath, 'AgentPrompt.md'), 'utf8')).toBe('# Review agent')
  })

  it('refuses the clone when a prompt file is outside the scan directories', async () => {
    const outsideLane = { ...reviewLane, agentFilePath: '/outside-scan/AgentPrompt.md' }
    const { call, repository, sourcePath } = await setUp([outsideLane])
    const workflowNames = async () => (await repository.getState()).boards?.[sourcePath].workflows?.map((workflow) => workflow.name)
    const namesBefore = await workflowNames()

    await expect(call('workflow:clone', { projectPath: sourcePath, name: 'Review Flow' })).rejects.toThrow(`Can't clone "${reviewLane.name}"`)

    expect(await workflowNames()).toEqual(namesBefore)
  })

  it('copies nothing when the name is already taken', async () => {
    const { call, sourcePath } = await setUpReviewPrompts()
    await call('workflow:clone', { projectPath: sourcePath, name: 'Review Flow' })

    await expect(call('workflow:clone', { projectPath: sourcePath, name: 'review flow' })).rejects.toThrow('already exists')

    expect(existsSync(path.join(sourcePath, 'SwimlaneAgentPrompt', 'In-Review-Review-Flow-2'))).toBe(false)
  })
})

describe('lane text across a workflow switch (#308)', () => {
  type State = Phase999State
  const promptOf = (state: State, projectPath: string) =>
    laneWithBaseId(state.boards?.[projectPath].lanes ?? [], 'review')?.agentPrompt
  const setUpCopy = async () => {
    const context = await setUp()
    const { call, sourcePath } = context
    const cloned = await call('workflow:clone', { projectPath: sourcePath, name: 'Copy' }) as State
    const copyId = cloned.boards?.[sourcePath].workflows?.find((workflow) => workflow.name === 'Copy')?.id
    const activate = async (workflowId?: string) =>
      (await call('workflow:activate', { projectPath: sourcePath, workflowId })) as State
    return { ...context, copyId, activate }
  }

  it('lane:update writes to the named workflow, or to the board without one', async () => {
    const { call, repository, sourcePath, copyId, activate } = await setUpCopy()
    await activate(copyId)
    const copyReviewId = (await repository.workflowSummaries(sourcePath)).find(({ id }) => id === copyId)?.lanes[0].id
    const update = (agentPrompt: string, workflowId?: unknown, laneId = 'review') =>
      call('lane:update', { projectPath: sourcePath, laneId, patch: { agentPrompt }, workflowId })
    await update('typed in A', 'default')
    await update('typed in B', undefined, copyReviewId)
    expect(promptOf(await activate('default'), sourcePath)).toBe('typed in A')
    expect(promptOf(await activate(copyId), sourcePath)).toBe('typed in B')
    await expect(update('x', 7)).rejects.toThrow('Invalid lane update payload.')
    await expect(update('x', null)).rejects.toThrow('Invalid lane update payload.')
  })

  it('workflow:activate replaces prompt edits when an update waits, and keeps the ones made after it (#472)', async () => {
    const { call, repository, sourcePath, targetPath } = await setUp()
    await call('workflow:rename', { projectPath: sourcePath, workflowId: 'default', name: 'Shared Flow' })
    const published = await call('workflow-store:publish', { projectPath: sourcePath, workflowId: 'default' }) as State
    expect(published.boards?.[sourcePath].workflows?.[0].storeEntryId).toBeTruthy()
    const [entry] = await call('workflow-store:list') as { id: string }[]
    const added = (await call('workflow-store:add', { projectPath: targetPath, entryId: entry.id })) as State
    const linkedId = added.boards?.[targetPath].workflows?.find((workflow) => workflow.storeEntryId === entry.id)?.id
    const activate = async (workflowId?: string) =>
      (await call('workflow:activate', { projectPath: targetPath, workflowId })) as State
    const updateReview = (projectPath: string, agentPrompt: string, workflowId: string | undefined) =>
      call('lane:update', { projectPath, laneId: 'review', patch: { agentPrompt }, workflowId })

    await updateReview(targetPath, 'local edit', linkedId)
    await updateReview(sourcePath, 'store edit', 'default')
    vi.spyOn(repository, 'boardsWithWorkflowUpdates').mockRejectedValueOnce(new Error('unreadable'))
    await nextMillisecond()
    await call('workflow-store:publish', { projectPath: sourcePath, workflowId: 'default' })

    expect(promptOf(await activate(linkedId), targetPath)).toBe('store edit')
    await updateReview(targetPath, 'later edit', linkedId)
    await activate('default')
    expect(promptOf(await activate(linkedId), targetPath)).toBe('later edit')
  })

  it('workflow:activate keeps prompt edits on a linked lane with an update waiting', async () => {
    const { call, sourcePath, targetPath } = await setUp()
    await call('lane-store:publish', { projectPath: sourcePath, laneId: 'review' })
    const [entry] = await call('lane-store:list') as { id: string }[]
    await call('lane-store:add', { projectPath: targetPath, entryId: entry.id })
    const cloned = await call('workflow:clone', { projectPath: targetPath, name: 'Copy' }) as State
    const copyId = cloned.boards?.[targetPath].workflows?.find((workflow) => workflow.name === 'Copy')?.id
    const activate = async (workflowId?: string) =>
      (await call('workflow:activate', { projectPath: targetPath, workflowId })) as State

    await activate(copyId)
    await call('lane:update', { projectPath: targetPath, laneId: 'review', patch: { agentPrompt: 'local edit' }, workflowId: 'default' })
    await call('lane:update', { projectPath: sourcePath, laneId: 'review', patch: { agentPrompt: 'store edit' } })
    await nextMillisecond()
    await call('lane-store:publish', { projectPath: sourcePath, laneId: 'review' })

    expect(promptOf(await activate('default'), targetPath)).toBe('local edit')
  })
})

describe('agent:sessions-alive (#378)', () => {
  const sessionId = '3b241101-e2bb-4255-8caf-4136c566a962'

  it.runIf(process.platform === 'darwin')('finds a live process by its session flag and reports a missing one', async () => {
    const idleScript = 'setInterval(() => undefined, 1000)'
    const agentProcess = spawn(process.execPath, ['-e', idleScript, '--', '--session-id', sessionId])
    try {
      await once(agentProcess, 'spawn')
      const otherSessionId = '9f1c2d3e-4b5a-4c6d-8e7f-0a1b2c3d4e5f'
      expect(await (await setUp()).call('agent:sessions-alive', { sessionIds: [sessionId, otherSessionId] })).toEqual(['alive', 'gone'])
    } finally {
      agentProcess.kill('SIGKILL')
    }
  })

  it.each([undefined, 'x', [sessionId, '; rm -rf ~']])('refuses %j as session ids', async (sessionIds) => {
    await expect((await setUp()).call('agent:sessions-alive', { sessionIds })).rejects.toThrow('Invalid agent session ids.')
  })
})

describe('terminal:tabs-alive when the terminal does not list its tabs', () => {
  const realPlatform = process.platform
  const setPlatform = (value: NodeJS.Platform) => Object.defineProperty(process, 'platform', { value })
  beforeEach(() => setPlatform('darwin'))
  afterEach(() => {
    setPlatform(realPlatform)
    vi.mocked(runCommand).mockReset()
  })

  const listingFailsWhile = (isRunning: 'true' | 'false') =>
    vi.mocked(runCommand).mockRejectedValueOnce(new Error('not authorized')).mockResolvedValueOnce(isRunning)
  const checkTabs = async (extra = {}) =>
    (await setUp()).call('terminal:tabs-alive', { targetId: 'ghostty', titles: ['7-Dev'], ...extra })

  it('fails a check that requires the listing', async () => {
    listingFailsWhile('true')
    await expect(checkTabs({ requiresListing: true })).rejects.toThrow('did not list its tabs')
  })

  it('counts a terminal that is not running as having no tabs', async () => {
    listingFailsWhile('false')
    expect(await checkTabs({ requiresListing: true })).toEqual(['gone'])
  })

  it('answers unknown to every other check', async () => {
    listingFailsWhile('true')
    expect(await checkTabs()).toEqual(['unknown'])
  })

  it.each([['true', 'unknown'], ['false', 'gone']])('#418 with no tabs listed and running = %s, answers %s', async (isRunning, liveness) => {
    vi.mocked(runCommand).mockResolvedValueOnce('').mockResolvedValueOnce(isRunning)
    expect(await checkTabs()).toEqual([liveness])
  })
})

describe('closing a terminal tab', () => {
  it.each([
    ['terminal:find-tab', { targetId: 'ghostty' }, 'Invalid tab search.'],
    ['terminal:find-tab', { targetId: 'zed', title: 't' }, 'Invalid tab search.'],
    ['terminal:close-tab', { targetId: 'constructor', title: 't', reference: 'r' }, 'Invalid tab close.'],
    ['terminal:close-tab', { targetId: 'ghostty', title: 't' }, 'Invalid tab close.'],
    ['terminal:close-tab', { targetId: 'ghostty', title: 't', reference: '' }, 'Invalid tab close.']
  ] as const)('refuses %s with %j', async (channel, payload, message) => {
    const { call } = await setUp()
    await expect(call(channel, payload)).rejects.toThrow(message)
  })

  it('finds a tab through osascript', async () => {
    vi.mocked(runCommand).mockResolvedValueOnce('tab-1|/dev/ttys001|1')
    const { call } = await setUp()
    expect(await call('terminal:find-tab', { targetId: 'ghostty', title: '7-Dev' })).toEqual({
      outcome: 'found',
      reference: 'tab-1'
    })
  })

  it('never ends anything in a tab whose agent already ended', async () => {
    vi.mocked(runCommand).mockResolvedValueOnce('tab-1|missing value|1')
    const payload = { targetId: 'ghostty', title: '7-Dev', reference: 'tab-1', isAgentEnded: true }
    const { call } = await setUp()
    await expect(call('terminal:close-tab', payload)).rejects.toThrow("didn't say which processes it runs")
  })
})

describe('internal reads leave outside edits visible to the window (#361)', () => {
  const setUpOutsideEdit = async () => {
    const context = await setUp()
    const { repository, sourcePath, userDataPath } = context
    const ticket = { id: 'agent-ticket', laneId: 'review', title: 'Before', description: '', createdAt: '2026-01-01T00:00:00.000Z' }
    await repository.createTicket(sourcePath, ticket)
    const windowState = await repository.getState()
    const outsideWriter = openStorage(userDataPath)
    await outsideWriter.updateTicket(ticket.id, { title: 'Outside edit', laneId: UNASSIGNED_LANE_ID })
    outsideWriter.close()
    return { ...context, windowState }
  }

  const internalReads: [string, (context: ReturnType<typeof setUpOutsideEdit>) => unknown][] = [
    ['a path check', ({ repository, sourcePath }) => assertScannedProjectPath(repository, sourcePath)],
    ['a prompt folder check', ({ call, sourcePath }) => call('lane:prompt-folder-status', { projectPath: sourcePath, laneId: 'review' })],
    ['a machine settings read', ({ repository }) => readMachineSettings(repository, () => [])],
    [
      'creating a project',
      ({ call, scanDirectory }) => call('project:create', { parentDirectory: scanDirectory, name: 'created', gitInit: false })
    ]
  ]

  it.each(internalReads)('keeps an outside edit through %s and a whole-state save', async (_name, internalRead) => {
    const context = await setUpOutsideEdit()
    const { call, repository, sourcePath, windowState } = context
    await internalRead(context)
    await vi.waitFor(() => expect(repository.hasExternalChanges()).toBe(true))

    const saved = await call('project-state:save', { ...windowState, boardPreferences: {} }) as Phase999State
    expect(saved.boards?.[sourcePath].tickets[0]).toMatchObject({ title: 'Outside edit', laneId: UNASSIGNED_LANE_ID })
  })

  it('gives a new repository no baseline on a path check', async () => {
    const { sourcePath, userDataPath } = await setUp()
    const newRepository = openStorage(userDataPath)
    expect(await assertScannedProjectPath(newRepository, sourcePath)).toBe(sourcePath)
    expect(newRepository.hasBaseline).toBe(false)
    newRepository.close()
  })

  it('refuses a whole-state save from a page that has not loaded yet, also after a reload (#341)', async () => {
    const { callFrom, repository, userDataPath } = await setUp()
    const storedState = await repository.getState()
    const newWindow = openStorage(userDataPath)
    await expect(callFrom(newWindow, 'project-state:save', createSeedState())).rejects.toThrow('have not loaded yet')
    await newWindow.getState()
    newWindow.dropBaseline()
    await expect(callFrom(newWindow, 'project-state:save', createSeedState())).rejects.toThrow('have not loaded yet')
    newWindow.close()
    expect((await repository.getState()).snapshot.projects).toEqual(storedState.snapshot.projects)
  })

  it('peeks at the same state the window gets', async () => {
    const { repository } = await setUp()
    expect(await repository.peekState()).toEqual(await repository.getState())
  })
})

describe('handlers that wait for storage (#341)', () => {
  const outsidePath = '/etc'
  const sessionId = '3b241101-e2bb-4255-8caf-4136c566a962'
  const anyRequest = {
    projectPath: outsidePath,
    laneId: 'review',
    laneName: 'In Review',
    entryId: 'entry',
    versionId: 'version',
    workflowId: 'default',
    name: 'Copy',
    targetId: 'iterm2',
    tickets: [{ number: 1, title: '1-Dev', command: 'claude', branchName: 'b' }],
    agentId: 'claude-code',
    prompt: 'Build it.',
    sessionName: 'Dev',
    sessionId,
    backgroundId: 'abc12345',
    kind: 'agent',
    filePath: ''
  }

  it.each([
    'lane:ensure-markdown-files',
    'lane:prompt-folder-status',
    'lane:prompt-proposals',
    'lane:trash-prompt-folder',
    'workflow:clone',
    'lane-store:publish',
    'lane-store:add',
    'lane-store:restore',
    'lane-store:get-update',
    'workflow-store:publish',
    'workflow-store:add',
    'workflow-store:restore',
    'workflow-store:get-update',
    'project:open-in',
    'lane:auto-run',
    'lane:prepare-worktrees',
    'ticket:run-agent',
    'agent:start-background',
    'agent:stop-background',
    'agent:running-background',
    'agent:kill-ticket-run',
    'lane:read-markdown-context'
  ] as const)('%s refuses a project outside the scan directories', async (channel) => {
    const { call } = await setUp()
    await expect(call(channel, anyRequest)).rejects.toThrow('outside configured scan directories')
  })

  it('refuses a README and an agent directory outside the scan directories', async () => {
    const { call, sourcePath } = await setUp()
    await expect(call('project:read-readme', outsidePath)).rejects.toThrow('outside configured scan directories')
    const agentRun = { ...anyRequest, projectPath: sourcePath, cwd: outsidePath }
    await expect(call('ticket:run-agent', agentRun)).rejects.toThrow('outside configured scan directories')
  })

  it('refuses a headless run id that is not a UUID', async () => {
    const { call, sourcePath } = await setUp()
    await expect(call('ticket:run-agent', { ...anyRequest, projectPath: sourcePath, runId: 'x' })).rejects.toThrow('Invalid agent run id.')
    await expect(call('agent:stop-headless-run', { runId: 'x' })).rejects.toThrow('Invalid agent run id.')
  })

  it('keeps both machines when two saves arrive together', async () => {
    const { call } = await setUp()
    await Promise.all([
      call('machines:save', { name: 'First', host: 'first.example' }),
      call('machines:save', { name: 'Second', host: 'second.example' })
    ])
    const { machines } = await call('machines:list')
    expect(machines.map(({ name }: { name: string }) => name).sort()).toEqual(['First', 'Second'])
  })
})

describe('lane scripts (#380)', () => {
  const RUN_ID = '3b241101-e2bb-4255-8caf-4136c566a962'
  const ticket: Ticket = {
    id: 'ticket-1',
    number: 42,
    laneId: 'review',
    title: 'Fix $(touch pwned)',
    description: '',
    createdAt: '2026-01-01T00:00:00.000Z'
  }

  const setUpScripts = async (laneFields: Partial<SwimLane> = {}) => {
    const context = await setUp([{ ...reviewLane, agentRunner: 'script', orchestratorRunner: 'script', ...laneFields }])
    const { repository, sourcePath, scanDirectory } = context
    const scriptPath = path.join(path.dirname(scanDirectory), 'run it.sh')
    writeFileSync(scriptPath, '#!/bin/sh\necho "$PHASE999_TICKET_TITLE|$PHASE999_TICKET_IDS|$(pwd -P)"\nexit 4\n', { mode: 0o755 })
    await repository.updateSwimLane(sourcePath, 'review', { agentScriptPath: '~/run it.sh', orchestratorScriptPath: scriptPath })
    await repository.createTicket(sourcePath, ticket)
    const launch = { number: 42, branchName: 't42-fix', command: '', title: '42-In Review' }
    const autoRun = (extra: Record<string, unknown> = {}) =>
      context.call('lane:auto-run', {
        projectPath: sourcePath,
        targetId: 'iterm2',
        tickets: [launch],
        useWorktrees: false,
        scripts: { laneId: 'review', runsTickets: true, runsOrchestrator: true, ticketIds: ['ticket-1'] },
        ...extra
      })
    return { ...context, launch, autoRun }
  }

  it('builds both tabs from the saved lane, not from what the renderer sent', async () => {
    const { autoRun, launch } = await setUpScripts()
    await autoRun({ tickets: [{ ...launch, command: 'rm -rf /' }] })

    const [, windowGroups] = openedTerminalTabs.mock.calls[0] as unknown as [string, { tabs: { command: string }[] }[]]
    openedTerminalTabs.mockClear()
    const commands = windowGroups.flatMap(({ tabs }) => tabs.map(({ command }) => command))
    const launchers = commands.map((command) => readFileSync(command.replace(/^\/bin\/sh '(.+)'$/, '$1'), 'utf8'))
    expect(launchers).toHaveLength(2)
    expect(launchers.every((launcher) => launcher.includes('run it.sh'))).toBe(true)
    expect([...commands, ...launchers].join()).not.toContain('rm -rf')
  })

  it.each([
    [{ agentScriptPath: '' }, 'no script path set for the ticket script'],
    [{ agentScriptPath: '~/gone.sh' }, 'script not found: ~/gone.sh'],
    [{ orchestratorScriptPath: '/gone.sh' }, 'script not found: /gone.sh']
  ])('refuses the whole launch for %j and opens nothing', async (laneFields, message) => {
    const { autoRun, call, repository, sourcePath } = await setUpScripts()
    await repository.updateSwimLane(sourcePath, 'review', laneFields)
    await expect(autoRun({ useWorktrees: true })).rejects.toThrow(message)
    expect(openedTerminalTabs).not.toHaveBeenCalled()
    expect(existsSync(path.join(sourcePath, '.worktrees'))).toBe(false)
    const sections = ['agent', 'orchestrator']
    expect(await call('lane:script-refusal', { projectPath: sourcePath, laneId: 'review', sections })).toContain(message)
  })

  it('refuses a script on a remote machine', async () => {
    const { autoRun, launch } = await setUpScripts()
    const remoteLaunch = { tickets: [{ ...launch, machine: 'box' }], remotePaths: { box: '/srv/repo' } }
    await expect(autoRun(remoteLaunch)).rejects.toThrow('scripts run only on this Mac')
    expect(openedTerminalTabs).not.toHaveBeenCalled()
  })

  it('runs a ticket script headless in the project folder and remembers how it ended', async () => {
    const { call, sourcePath } = await setUpScripts()
    const request = { projectPath: sourcePath, laneId: 'review', section: 'agent', runId: RUN_ID, ticketIds: ['ticket-1'] }
    const finish = await call('script:run', request)
    expect(finish).toEqual({ exitCode: 4, output: `Fix $(touch pwned)||${realpathSync(sourcePath)}`, stopped: false })
    expect(await call('script:outcomes', { runs: [{ runId: RUN_ID }] })).toEqual([finish])
  })

  it('counts a finished headless ticket script as up, so the next one gets its slot (#436)', { timeout: 30_000 }, async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
    const { repository, handlers, call, sourcePath } = await setUpScripts()
    const turns: string[] = []
    const caller = {
      repository,
      onStartQueueEvent: ({ ticketId }: StartQueueEvent) => void turns.push(ticketId),
      onPageGone: () => () => undefined
    } as unknown as CallContext
    const runId = randomUUID()
    const entries = ['t1', 't2', 't3', 't4'].map((ticketId) => ({ ticketId, laneId: 'review', scriptRunId: ticketId === 't1' ? runId : randomUUID() }))
    await handlers['start-queue:join']({ entries }, caller)
    await call('script:run', { projectPath: sourcePath, laneId: 'review', section: 'agent', runId, ticketIds: ['ticket-1'] })
    for (const entry of entries.slice(0, 3)) await handlers['start-queue:report']({ ...entry, outcome: 'launched' }, caller)
    expect(turns).toEqual(['t1', 't2', 't3'])
    const checkForNextTurn = () => {
      vi.advanceTimersByTime(UP_CHECK_INTERVAL_MS)
      expect(turns).toContain('t4')
    }
    await vi.waitFor(checkForNextTurn, { timeout: 20_000 }).finally(() => vi.useRealTimers())
    for (const entry of entries) await handlers['start-queue:report']({ ...entry, outcome: 'ended' }, caller)
  })

  it('refuses a project outside the scan directories', async () => {
    const { call } = await setUpScripts()
    const outside = { projectPath: '/etc', laneId: 'review', section: 'agent', sections: ['agent'], runId: RUN_ID, ticketIds: ['ticket-1'] }
    await expect(call('lane:script-refusal', outside)).rejects.toThrow('outside configured scan directories')
    await expect(call('script:run', outside)).rejects.toThrow('outside configured scan directories')
  })

  it('refuses malformed requests and an unknown choice', async () => {
    const { call, sourcePath } = await setUpScripts()
    await expect(call('script:run', { projectPath: sourcePath, laneId: 'review', section: 'lead', runId: RUN_ID, ticketIds: [] })).rejects.toThrow('Invalid script run.')
    await expect(call('script:stop', { runId: 'x' })).rejects.toThrow('Invalid script run id.')
    await expect(call('script:outcomes', { runs: [{ tabTitle: 5 }] })).rejects.toThrow('Invalid script check.')
    await expect(call('lane:update', { projectPath: sourcePath, laneId: 'review', patch: { agentRunner: 'robot' } })).rejects.toThrow()
  })
})

describe('start queue handlers (#403)', () => {
  const entry = (ticketId: string) => ({ ticketId, laneId: 'review', sessionId: '3b241101-e2bb-4255-8caf-4136c566a962' })

  it('gives turns to the window that joined and takes its reports', async () => {
    const { repository, handlers } = await setUp()
    const turns: string[] = []
    const caller = {
      repository,
      onStartQueueEvent: ({ kind, ticketId }: StartQueueEvent) => void (kind === 'turn' && turns.push(ticketId)),
      onPageGone: () => () => undefined
    } as unknown as CallContext
    const entries = ['t1', 't2', 't3', 't4', 't5'].map(entry)
    expect(await handlers['start-queue:join']({ entries }, caller)).toMatchObject({ startingCount: 3 })
    expect(await handlers['start-queue:leave'](entry('t4'), caller)).toBe('left')
    await handlers['start-queue:report']({ ...entry('t1'), outcome: 'ended' }, caller)
    expect([...new Set(turns)]).toEqual(['t1', 't2', 't3', 't5'])
    for (const ticketId of ['t2', 't3', 't5']) await handlers['start-queue:report']({ ...entry(ticketId), outcome: 'ended' }, caller)
  })

  it('lists the queue without session ids (#463)', async () => {
    const { repository, handlers } = await setUp([reviewLane], { agentStartLimit: () => 1 })
    const caller = { repository, onStartQueueEvent: () => undefined, onPageGone: () => () => undefined } as unknown as CallContext
    await handlers['start-queue:join']({ entries: [entry('t1'), entry('t2')] }, caller)
    expect(await handlers['start-queue:list'](undefined, caller)).toEqual({
      limit: 1,
      starts: [
        { id: 1, ticketId: 't1', laneId: 'review', isStarting: true },
        { id: 2, ticketId: 't2', laneId: 'review', isStarting: false }
      ]
    })
    for (const ticketId of ['t1', 't2']) await handlers['start-queue:report']({ ...entry(ticketId), outcome: 'ended' }, caller)
  })

  it('starts waiting tickets when the saved limit is raised (#435)', async () => {
    let savedLimit = 1
    let announceChange: () => void = () => undefined
    const { repository, handlers } = await setUp([reviewLane], {
      agentStartLimit: () => savedLimit,
      onAgentStartLimitChange: (listener) => void (announceChange = listener)
    })
    const turns: string[] = []
    const caller = {
      repository,
      onStartQueueEvent: ({ ticketId }: StartQueueEvent) => void turns.push(ticketId),
      onPageGone: () => () => undefined
    } as unknown as CallContext
    const entries = ['t1', 't2', 't3', 't4'].map(entry)
    expect(await handlers['start-queue:join']({ entries }, caller)).toMatchObject({ startingCount: 1 })
    savedLimit = 3
    announceChange()
    expect(turns).toEqual(['t1', 't2', 't3'])
    for (const ticketId of ['t1', 't2', 't3', 't4']) await handlers['start-queue:report']({ ...entry(ticketId), outcome: 'ended' }, caller)
  })

  it.each([
    ['start-queue:join', { entries: [] }, 'Invalid start queue entries.'],
    ['start-queue:join', { entries: [{ ...entry('t1'), sessionId: '; rm -rf ~' }] }, 'Invalid start queue entries.'],
    ['start-queue:join', { entries: [{ ticketId: 't1', laneId: 'review', scriptRunId: 'x' }] }, 'Invalid start queue entries.'],
    ['start-queue:leave', { ticketId: 't1' }, 'Invalid start queue ticket.'],
    ['start-queue:report', { ...entry('t1'), outcome: 'done' }, 'Invalid start report.']
  ] as const)('%s refuses %j', async (channel, payload, message) => {
    const { handlers, repository } = await setUp()
    expect(() => handlers[channel](payload, { repository } as unknown as CallContext)).toThrow(message)
  })

  it('fetches only for a scanned project', async () => {
    const { call, scanDirectory } = await setUp()
    await expect(call('lane:fetch-origin', { projectPath: path.join(scanDirectory, 'elsewhere') })).rejects.toThrow()
  })
})

describe('agent:orchestrator-alive (#457)', () => {
  const title = 'AUTORUN-ORCHESTRATOR-TEST-457 · source#00f76c'
  const check = { title, agentId: 'claude-code', isOnOtherMachine: false }
  const openOrchestrator = async (command = `claude --name '${title}' go`) => {
    const { call, sourcePath } = await setUp()
    const payload = { projectPath: sourcePath, targetId: 'iterm2', tickets: [], orchestrator: { title, command } }
    return { call, launch: () => call('lane:auto-run', payload) }
  }
  let listProcesses: MockInstance<typeof localProcessHost.listProcesses>

  beforeEach(() => {
    listProcesses = vi.spyOn(localProcessHost, 'listProcesses').mockResolvedValue('  1 zsh')
  })
  afterEach(() => {
    vi.useRealTimers()
    listProcesses.mockRestore()
  })

  it('counts a tab it just opened as open for 30 seconds', async () => {
    const { call, launch } = await openOrchestrator()
    expect(await call('agent:orchestrator-alive', check)).toBe('gone')
    await launch()
    openedTerminalTabs.mockClear()
    expect(await call('agent:orchestrator-alive', check)).toBe('alive')
    expect(await call('agent:orchestrator-alive', { ...check, agentId: 'codex' })).toBe('alive')
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 30_000 })
    expect(await call('agent:orchestrator-alive', check)).toBe('gone')
  })

  it('cannot tell after 30 seconds when the agent it opened shows no name', async () => {
    const { call, launch } = await openOrchestrator('codex go')
    await launch()
    openedTerminalTabs.mockClear()
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 30_000 })
    expect(await call('agent:orchestrator-alive', check)).toBe('unknown')
  })

  it('forgets a tab that failed to open', async () => {
    const { call, launch } = await openOrchestrator()
    openedTerminalTabs.mockRejectedValueOnce(new Error('no terminal'))
    await expect(launch()).rejects.toThrow('no terminal')
    openedTerminalTabs.mockClear()
    expect(await call('agent:orchestrator-alive', check)).toBe('gone')
  })

  it('cannot tell when the process list fails', async () => {
    listProcesses.mockRejectedValue(new Error('ps failed'))
    expect(await (await setUp()).call('agent:orchestrator-alive', check)).toBe('unknown')
  })

  it.each([
    [{ title: '' }, 'Invalid orchestrator check.'],
    [{ isOnOtherMachine: undefined }, 'Invalid orchestrator check.'],
    [{ agentId: 'nope' }, 'Unknown agent: nope']
  ])('refuses %j', async (patch, message) => {
    await expect((await setUp()).call('agent:orchestrator-alive', { ...check, ...patch })).rejects.toThrow(message)
  })
})
