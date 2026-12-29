import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { createSeedState, UNASSIGNED_LANE_ID, type MachineSettings, type Phase999State, type SwimLane } from '../src/shared/projectTypes.js'
import { assertScannedProjectPath, createIpcHandlers, type CallContext } from './ipcHandlers.js'
import { run as runCommand } from './launchers.js'
import { readMachineSettings } from './machines.js'
import { runningAgentsByProject } from './metrics.js'
import { prepareRemoteRun } from './sshHosts.js'
import { StateRepository } from './storage/stateRepository.js'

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

const createdRoots: string[] = []
const openedTerminalTabs = vi.fn(async () => undefined)

afterEach(() => {
  expect(openedTerminalTabs).not.toHaveBeenCalled()
  openedTerminalTabs.mockClear()
  vi.mocked(runningAgentsByProject).mockReset()
  for (const root of createdRoots.splice(0)) rmSync(root, { recursive: true, force: true })
})

const reviewLane: SwimLane = { id: 'review', name: 'In Review', agentPrompt: 'Review it.', agentFilePath: '', autoRunModel: 'opus' }

const setUp = (sourceLanes: SwimLane[] = [reviewLane]) => {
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
  const repository = new StateRepository(userDataPath)
  repository.saveState({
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
    databasePath: path.join(root, 'phase999.sqlite'),
    tabExitMarkerDirectory: path.join(root, 'tab-exits'),
    pickDirectory: async () => null,
    writeClipboard: () => undefined,
    openPath: async () => '',
    trashItem: async () => undefined,
    listSshConfigHosts: () => ['box'],
    commandRunners: { iterm2: openedTerminalTabs }
  })
  const context = { repository } as unknown as CallContext
  const call = (channel: keyof typeof handlers, payload?: unknown) => handlers[channel](payload, context)
  return { call, repository, sourcePath, targetPath, scanDirectory, userDataPath }
}

const laneFile = (projectPath: string, fileName: string) =>
  path.join(projectPath, 'SwimlaneAgentPrompt', 'In-Review', fileName)

const reviewFlowCopy = (projectPath: string, fileName: string) =>
  path.join(projectPath, 'SwimlaneAgentPrompt', 'In-Review-Review-Flow', fileName)

describe('workflow-store:* handlers (#204)', () => {
  type State = ReturnType<StateRepository['getState']>

  const publishedReviewFlow = (call: ReturnType<typeof setUp>['call'], sourcePath: string) => {
    mkdirSync(path.dirname(laneFile(sourcePath, 'AgentPrompt.md')), { recursive: true })
    writeFileSync(laneFile(sourcePath, 'AgentPrompt.md'), '# Review agent', 'utf8')
    writeFileSync(laneFile(sourcePath, 'AgentOrchestratorPrompt.md'), '# Review orchestrator', 'utf8')
    const cloned = call('workflow:clone', { projectPath: sourcePath, name: 'Review Flow' }) as State
    const workflowId = reviewFlowOf(cloned, sourcePath)?.id ?? ''
    call('workflow-store:publish', { projectPath: sourcePath, workflowId })
    const [entry] = call('workflow-store:list') as { id: string; laneCount: number }[]
    return { entry, workflowId }
  }

  const reviewFlowOf = (state: State, projectPath: string) =>
    state.boards?.[projectPath].workflows?.find((workflow) => workflow.name === 'Review Flow')

  const addedReviewLane = (repository: StateRepository, projectPath: string) =>
    repository
      .inactiveWorkflowLanes(projectPath)
      .find((workflow) => workflow.name === 'Review Flow')
      ?.lanes.find((lane) => lane.id === 'review')

  const writeTargetPrompt = (targetPath: string, content: string) => {
    mkdirSync(path.dirname(laneFile(targetPath, 'AgentPrompt.md')), { recursive: true })
    writeFileSync(laneFile(targetPath, 'AgentPrompt.md'), content, 'utf8')
  }

  const republish = async (call: ReturnType<typeof setUp>['call'], sourcePath: string, workflowId: string) => {
    await new Promise((resolve) => setTimeout(resolve, 2))
    call('workflow-store:publish', { projectPath: sourcePath, workflowId })
  }

  it('rejects malformed payloads and projects outside the scan directories', async () => {
    const { call } = setUp()
    expect(() => call('workflow:ensure', { projectPath: 1 })).toThrow('Invalid workflow ensure payload.')
    expect(() => call('workflow-store:publish', { projectPath: 1 })).toThrow('Invalid workflow publish payload.')
    expect(() => call('workflow-store:delete', {})).toThrow('Invalid workflow store delete payload.')
    await expect(call('workflow-store:add', { projectPath: '/x' })).rejects.toThrow('Invalid workflow store add payload.')
    await expect(call('workflow-store:get-update', null)).rejects.toThrow('Invalid workflow update payload.')
    await expect(call('workflow-store:add', { projectPath: '/etc', entryId: 'e' })).rejects.toThrow(
      'outside configured scan directories'
    )
  })

  it('forwards the publish mode and rejects an unknown one', () => {
    const { call, sourcePath } = setUp()
    const { entry, workflowId } = publishedReviewFlow(call, sourcePath)

    call('workflow-store:publish', { projectPath: sourcePath, workflowId, mode: 'overwrite' })
    expect((call('workflow-store:list') as { id: string }[]).map(({ id }) => id)).toEqual([entry.id])

    const publishedAsNew = call('workflow-store:publish', { projectPath: sourcePath, workflowId, mode: 'new' }) as State
    const entryIds = (call('workflow-store:list') as { id: string }[]).map(({ id }) => id)
    expect(entryIds).toHaveLength(2)
    expect(reviewFlowOf(publishedAsNew, sourcePath)?.storeEntryId).not.toBe(entry.id)

    expect(() => call('workflow-store:publish', { projectPath: sourcePath, workflowId, mode: 'fork' })).toThrow(
      'Invalid workflow publish payload.'
    )
  })

  it('publishes a workflow with its prompts and adds it to another board, writing the prompt files', async () => {
    const { call, sourcePath, targetPath } = setUp()
    const { entry } = publishedReviewFlow(call, sourcePath)
    expect(entry.laneCount).toBe(1)

    const state = (await call('workflow-store:add', { projectPath: targetPath, entryId: entry.id })) as State

    expect(reviewFlowOf(state, targetPath)?.storeEntryId).toBe(entry.id)
    expect(state.boards?.[targetPath].activeWorkflowId).toBe('default')
    expect(readFileSync(laneFile(targetPath, 'AgentPrompt.md'), 'utf8')).toBe('# Review agent')
    expect(readFileSync(laneFile(targetPath, 'AgentOrchestratorPrompt.md'), 'utf8')).toBe('# Review orchestrator')
  })

  it('gives an added lane its own folder when only one of its prompts clashes (#351)', async () => {
    const { call, repository, sourcePath, targetPath } = setUp()
    const { entry } = publishedReviewFlow(call, sourcePath)
    mkdirSync(path.dirname(laneFile(targetPath, 'AgentPrompt.md')), { recursive: true })
    writeFileSync(laneFile(targetPath, 'AgentOrchestratorPrompt.md'), 'Old copy {{ticket_numbers}}', 'utf8')

    const state = (await call('workflow-store:add', { projectPath: targetPath, entryId: entry.id })) as State

    expect(existsSync(laneFile(targetPath, 'AgentPrompt.md'))).toBe(false)
    expect(readFileSync(laneFile(targetPath, 'AgentOrchestratorPrompt.md'), 'utf8')).toBe('Old copy {{ticket_numbers}}')
    expect(addedReviewLane(repository, targetPath)).toMatchObject({
      agentFilePath: reviewFlowCopy(targetPath, 'AgentPrompt.md'),
      orchestratorFilePath: reviewFlowCopy(targetPath, 'AgentOrchestratorPrompt.md')
    })
    expect(readFileSync(reviewFlowCopy(targetPath, 'AgentPrompt.md'), 'utf8')).toBe('# Review agent')
    expect(readFileSync(reviewFlowCopy(targetPath, 'AgentOrchestratorPrompt.md'), 'utf8')).toBe('# Review orchestrator')
    expect(reviewFlowOf(state, targetPath)?.updatePending).toBe(false)
  })

  it('leaves the clashing lane of the active workflow on its own file (#351)', async () => {
    const { call, repository, sourcePath, targetPath } = setUp()
    const { entry } = publishedReviewFlow(call, sourcePath)
    const lane = { id: 'own-review', name: 'In Review', agentPrompt: '', agentFilePath: '' }
    call('lane:create', { projectPath: targetPath, lane })
    writeFileSync(laneFile(targetPath, 'AgentPrompt.md'), 'hand-written', 'utf8')

    const added = (await call('workflow-store:add', { projectPath: targetPath, entryId: entry.id })) as State

    expect(repository.lane(targetPath, 'own-review')?.agentFilePath).toBe(laneFile(targetPath, 'AgentPrompt.md'))
    expect(readFileSync(laneFile(targetPath, 'AgentPrompt.md'), 'utf8')).toBe('hand-written')
    expect(readFileSync(laneFile(targetPath, 'AgentOrchestratorPrompt.md'), 'utf8')).toBe('')

    call('workflow:activate', { projectPath: targetPath, workflowId: reviewFlowOf(added, targetPath)?.id })
    expect(repository.lane(targetPath, 'review')?.agentFilePath).toBe(reviewFlowCopy(targetPath, 'AgentPrompt.md'))
  })

  it("skips a separate folder name that is another lane's default folder (#351)", async () => {
    const { call, repository, sourcePath, targetPath } = setUp()
    const { entry } = publishedReviewFlow(call, sourcePath)
    writeTargetPrompt(targetPath, 'hand-written')
    const laneWithoutFiles = { id: 'no-files', name: 'In Review Review Flow', agentPrompt: '', agentFilePath: '' }
    call('lane:create', { projectPath: targetPath, lane: laneWithoutFiles })
    rmSync(path.dirname(reviewFlowCopy(targetPath, 'AgentPrompt.md')), { recursive: true, force: true })
    call('lane:update', { projectPath: targetPath, laneId: 'no-files', patch: { agentFilePath: '', orchestratorFilePath: '' } })

    await call('workflow-store:add', { projectPath: targetPath, entryId: entry.id })

    expect(existsSync(reviewFlowCopy(targetPath, 'AgentPrompt.md'))).toBe(false)
    expect(addedReviewLane(repository, targetPath)?.agentFilePath).toContain('In-Review-Review-Flow-2')
  })

  it.each(['active', 'inactive'])('republishes into the separate folder of an %s workflow, also after a rename (#351)', async (kind) => {
    const { call, repository, sourcePath, targetPath } = setUp()
    const { entry, workflowId } = publishedReviewFlow(call, sourcePath)
    writeTargetPrompt(targetPath, 'hand-written')
    const added = (await call('workflow-store:add', { projectPath: targetPath, entryId: entry.id })) as State
    const targetWorkflowId = reviewFlowOf(added, targetPath)?.id
    if (kind === 'active') call('workflow:activate', { projectPath: targetPath, workflowId: targetWorkflowId })

    call('workflow:activate', { projectPath: sourcePath, workflowId })
    call('lane:update', { projectPath: sourcePath, laneId: 'review', patch: { name: 'Checked' } })
    const sameNameLane = { id: 'second', name: 'In Review', agentPrompt: '', agentFilePath: 'second.md' }
    writeFileSync(path.join(sourcePath, 'second.md'), '# Second agent', 'utf8')
    call('lane:create', { projectPath: sourcePath, lane: sameNameLane })
    writeFileSync(reviewFlowCopy(sourcePath, 'AgentPrompt.md'), '# Review agent v2', 'utf8')
    await republish(call, sourcePath, workflowId)
    const loaded = (await call('project-state:get')) as State

    const targetFlow = reviewFlowOf(loaded, targetPath)
    expect(targetFlow?.updatePending).toBe(false)
    expect(targetFlow?.lanes.map((lane) => lane.name)).toEqual(['Checked', 'In Review'])
    expect(readFileSync(laneFile(targetPath, 'AgentPrompt.md'), 'utf8')).toBe('hand-written')
    expect(readFileSync(reviewFlowCopy(targetPath, 'AgentPrompt.md'), 'utf8')).toBe('# Review agent v2')
    if (kind === 'inactive') call('workflow:activate', { projectPath: targetPath, workflowId: targetWorkflowId })
    const secondLane = repository.lane(targetPath, 'second')
    expect(secondLane?.agentFilePath).toContain('In-Review-Review-Flow-2')
    expect(readFileSync(secondLane?.agentFilePath ?? '', 'utf8')).toBe('# Second agent')
  })

  it('never writes a new lane over the default file a renamed lane still points to (#351)', async () => {
    const { call, repository, sourcePath, targetPath } = setUp()
    const { entry, workflowId } = publishedReviewFlow(call, sourcePath)
    const added = (await call('workflow-store:add', { projectPath: targetPath, entryId: entry.id })) as State
    call('workflow:activate', { projectPath: targetPath, workflowId: reviewFlowOf(added, targetPath)?.id })
    call('lane:ensure-markdown-files', { projectPath: targetPath, laneId: 'review' })

    call('workflow:activate', { projectPath: sourcePath, workflowId })
    call('lane:update', { projectPath: sourcePath, laneId: 'review', patch: { name: 'Checked' } })
    writeFileSync(path.join(sourcePath, 'second.md'), '# Review agent', 'utf8')
    const secondLane = { id: 'second', name: 'In Review', agentPrompt: '', agentFilePath: 'second.md' }
    call('lane:create', { projectPath: sourcePath, lane: secondLane })
    call('lane:reorder', { projectPath: sourcePath, laneIds: ['second', 'review'] })
    writeFileSync(reviewFlowCopy(sourcePath, 'AgentPrompt.md'), '', 'utf8')
    await republish(call, sourcePath, workflowId)
    await call('project-state:get')

    const renamedPath = repository.lane(targetPath, 'review')?.agentFilePath ?? ''
    const secondPath = repository.lane(targetPath, 'second')?.agentFilePath ?? ''
    expect(renamedPath).toBe(laneFile(targetPath, 'AgentPrompt.md'))
    expect(readFileSync(renamedPath, 'utf8')).toBe('')
    expect(readFileSync(secondPath, 'utf8')).toBe('# Review agent')
  })

  it.skipIf(process.platform === 'win32' || process.getuid?.() === 0)('treats an unreadable prompt file as a clash (#351)', async () => {
    const { call, repository, sourcePath, targetPath } = setUp()
    const { entry } = publishedReviewFlow(call, sourcePath)
    writeTargetPrompt(targetPath, 'hand-written')
    chmodSync(laneFile(targetPath, 'AgentPrompt.md'), 0o200)

    await call('workflow-store:add', { projectPath: targetPath, entryId: entry.id })

    chmodSync(laneFile(targetPath, 'AgentPrompt.md'), 0o600)
    expect(readFileSync(laneFile(targetPath, 'AgentPrompt.md'), 'utf8')).toBe('hand-written')
    expect(addedReviewLane(repository, targetPath)?.agentFilePath).toBe(reviewFlowCopy(targetPath, 'AgentPrompt.md'))
  })

  it('removes the separate folder and the workflow when an add fails after writing (#351)', async () => {
    const { call, repository, sourcePath, targetPath } = setUp()
    const { entry } = publishedReviewFlow(call, sourcePath)
    writeTargetPrompt(targetPath, 'hand-written')
    const separateFolder = path.dirname(reviewFlowCopy(targetPath, 'AgentPrompt.md'))
    const failingStep = repository as unknown as { markWorkflowSynced: () => void }
    const markSynced = vi.spyOn(failingStep, 'markWorkflowSynced').mockImplementation(() => {
      expect(existsSync(separateFolder)).toBe(true)
      throw new Error('disk full')
    })

    await expect(call('workflow-store:add', { projectPath: targetPath, entryId: entry.id })).rejects.toThrow('disk full')

    markSynced.mockRestore()
    expect(existsSync(separateFolder)).toBe(false)
    expect(readFileSync(laneFile(targetPath, 'AgentPrompt.md'), 'utf8')).toBe('hand-written')
    expect(repository.workflowSummaries(targetPath)).toEqual([])
  })

  it('allows adding over an identical prompt', async () => {
    const { call, sourcePath, targetPath } = setUp()
    const { entry } = publishedReviewFlow(call, sourcePath)
    mkdirSync(path.dirname(laneFile(targetPath, 'AgentPrompt.md')), { recursive: true })
    writeFileSync(laneFile(targetPath, 'AgentPrompt.md'), '# Review agent', 'utf8')

    const state = (await call('workflow-store:add', { projectPath: targetPath, entryId: entry.id })) as State
    expect(reviewFlowOf(state, targetPath)?.storeEntryId).toBe(entry.id)
  })

  it('pulls a republish into the other board on load, and Get update overwrites local edits', async () => {
    const { call, sourcePath, targetPath } = setUp()
    const { entry, workflowId } = publishedReviewFlow(call, sourcePath)
    await call('workflow-store:add', { projectPath: targetPath, entryId: entry.id })

    writeFileSync(reviewFlowCopy(sourcePath, 'AgentPrompt.md'), '# Review agent v2', 'utf8')
    await new Promise((resolve) => setTimeout(resolve, 2))
    call('workflow-store:publish', { projectPath: sourcePath, workflowId })
    const loaded = (await call('project-state:get')) as State

    expect(readFileSync(laneFile(targetPath, 'AgentPrompt.md'), 'utf8')).toBe('# Review agent v2')
    expect(reviewFlowOf(loaded, targetPath)?.updatePending).toBe(false)

    writeFileSync(laneFile(targetPath, 'AgentPrompt.md'), '# Target edit', 'utf8')
    writeFileSync(reviewFlowCopy(sourcePath, 'AgentPrompt.md'), '# Review agent v3', 'utf8')
    await new Promise((resolve) => setTimeout(resolve, 2))
    call('workflow-store:publish', { projectPath: sourcePath, workflowId })
    const kept = (await call('project-state:get')) as State
    expect(readFileSync(laneFile(targetPath, 'AgentPrompt.md'), 'utf8')).toBe('# Target edit')
    const targetFlow = reviewFlowOf(kept, targetPath)
    expect(targetFlow?.updatePending).toBe(true)

    const updated = (await call('workflow-store:get-update', { projectPath: targetPath, workflowId: targetFlow?.id })) as State
    expect(readFileSync(laneFile(targetPath, 'AgentPrompt.md'), 'utf8')).toBe('# Review agent v3')
    expect(reviewFlowOf(updated, targetPath)?.updatePending).toBe(false)
  })

  it('lists history, restores an old version and copies one to a board (#205)', async () => {
    const { call, repository, sourcePath, targetPath } = setUp()
    const { entry, workflowId } = publishedReviewFlow(call, sourcePath)
    writeFileSync(reviewFlowCopy(sourcePath, 'AgentPrompt.md'), '# Review agent v2', 'utf8')
    await new Promise((resolve) => setTimeout(resolve, 2))
    call('workflow-store:publish', { projectPath: sourcePath, workflowId })
    const history = call('workflow-store:history', { entryId: entry.id }) as { id: string; versionNumber: number }[]
    const firstVersion = history[1]
    expect(history.map((version) => version.versionNumber)).toEqual([2, 1])

    await new Promise((resolve) => setTimeout(resolve, 2))
    await call('workflow-store:restore', { projectPath: sourcePath, workflowId, versionId: firstVersion.id })
    expect(readFileSync(reviewFlowCopy(sourcePath, 'AgentPrompt.md'), 'utf8')).toBe('# Review agent')
    expect(call('workflow-store:history', { entryId: entry.id })).toHaveLength(3)

    const copied = (await call('workflow-store:add', {
      projectPath: targetPath,
      entryId: entry.id,
      versionId: firstVersion.id
    })) as State
    const copy = copied.boards?.[targetPath].workflows?.find((workflow) => workflow.name === 'Review Flow (v1)')
    expect(copy?.storeEntryId).toBeUndefined()
    expect(readFileSync(laneFile(targetPath, 'AgentPrompt.md'), 'utf8')).toBe('# Review agent')

    await call('workflow-store:add', { projectPath: sourcePath, entryId: entry.id, versionId: history[0].id })
    const secondCopy = repository.inactiveWorkflowLanes(sourcePath).find((workflow) => workflow.name === 'Review Flow (v2)')
    const copiedPromptPath = secondCopy?.lanes[0].agentFilePath ?? ''
    expect(copiedPromptPath).not.toBe('')
    expect(readFileSync(copiedPromptPath, 'utf8')).toBe('# Review agent v2')
    expect(readFileSync(laneFile(sourcePath, 'AgentPrompt.md'), 'utf8')).toBe('# Review agent')
  })

  it('rejects malformed history, restore and versioned add payloads, and restore while agents run (#205)', async () => {
    const { call, sourcePath } = setUp()
    expect(() => call('workflow-store:history', {})).toThrow('Invalid workflow history payload.')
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
    const { call, sourcePath, targetPath } = setUp()
    const { entry } = publishedReviewFlow(call, sourcePath)
    mkdirSync(path.dirname(laneFile(targetPath, 'AgentPrompt.md')), { recursive: true })
    writeFileSync(laneFile(targetPath, 'AgentPrompt.md'), 'Review it.', 'utf8')

    const state = (await call('workflow-store:add', { projectPath: targetPath, entryId: entry.id })) as State
    expect(reviewFlowOf(state, targetPath)?.storeEntryId).toBe(entry.id)
    expect(readFileSync(laneFile(targetPath, 'AgentPrompt.md'), 'utf8')).toBe('# Review agent')
  })

  it('applies a rename onto a taken prompt folder by giving the lane its own (#351)', async () => {
    const { call, repository, sourcePath, targetPath } = setUp()
    const { entry, workflowId } = publishedReviewFlow(call, sourcePath)
    await call('workflow-store:add', { projectPath: targetPath, entryId: entry.id })
    const ideaPrompt = path.join(targetPath, 'SwimlaneAgentPrompt', 'Idea', 'AgentPrompt.md')
    mkdirSync(path.dirname(ideaPrompt), { recursive: true })
    writeFileSync(ideaPrompt, '# Target idea agent', 'utf8')

    call('workflow:activate', { projectPath: sourcePath, workflowId })
    call('lane:update', { projectPath: sourcePath, laneId: 'review', patch: { name: 'Idea' } })
    await republish(call, sourcePath, workflowId)
    const loaded = (await call('project-state:get')) as State

    expect(readFileSync(ideaPrompt, 'utf8')).toBe('# Target idea agent')
    expect(reviewFlowOf(loaded, targetPath)).toMatchObject({ updatePending: false, lanes: [{ name: 'Idea' }] })
    const renamedLane = addedReviewLane(repository, targetPath)
    expect(renamedLane?.agentFilePath).toContain('Idea-Review-Flow')
    expect(readFileSync(renamedLane?.agentFilePath ?? '', 'utf8')).toBe('# Review agent')
  })

  it('deletes an entry and unlinks the boards', () => {
    const { call, sourcePath } = setUp()
    const { entry } = publishedReviewFlow(call, sourcePath)
    const state = call('workflow-store:delete', { entryId: entry.id }) as State
    expect(call('workflow-store:list')).toEqual([])
    expect(reviewFlowOf(state, sourcePath)?.storeEntryId).toBeUndefined()
  })
})

describe('publishing real prompt files (#242)', () => {
  type State = ReturnType<StateRepository['getState']>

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

  const setUpPrdBoard = () => {
    const board = setUp([prdLane, devLane])
    writePromptFile(board.sourcePath, prdLane.agentFilePath, prdLane.agentPrompt)
    writePromptFile(board.sourcePath, prdLane.orchestratorFilePath ?? '', orchestratorPrompt)
    return board
  }

  const cloneWorkflow = (call: ReturnType<typeof setUp>['call'], sourcePath: string) => {
    const cloned = call('workflow:clone', { projectPath: sourcePath, name: 'PRD Flow' }) as State
    return cloned.boards?.[sourcePath].workflows?.find((workflow) => workflow.name === 'PRD Flow')?.id ?? ''
  }

  const targetPrompt = (targetPath: string, fileName: string) =>
    readFileSync(path.join(targetPath, 'SwimlaneAgentPrompt', 'Product-Requirements-Document', fileName), 'utf8')

  it('round-trips both prompt files and the lane config through publish, add and activate', async () => {
    const { call, sourcePath, targetPath } = setUpPrdBoard()
    const workflowId = cloneWorkflow(call, sourcePath)
    call('workflow-store:publish', { projectPath: sourcePath, workflowId })
    const [entry] = call('workflow-store:list') as { id: string }[]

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
    const { call, sourcePath, targetPath } = setUpPrdBoard()
    call('lane-store:publish', { projectPath: sourcePath, laneId: 'prd' })
    const [entry] = call('lane-store:list') as { id: string }[]

    await call('lane-store:add', { projectPath: targetPath, entryId: entry.id })

    expect(targetPrompt(targetPath, 'AgentPrompt.md')).toBe(prdLane.agentPrompt)
    expect(targetPrompt(targetPath, 'AgentOrchestratorPrompt.md')).toBe(orchestratorPrompt)
  })

  it('refuses to publish a prompt file outside the scan directories', () => {
    const outsideFile = path.join(tmpdir(), 'outside-scan-AgentPrompt.md')
    const { call, repository, sourcePath } = setUp([{ ...devLane, agentFilePath: outsideFile }])
    const workflowId = 'default'

    expect(() => call('workflow-store:publish', { projectPath: sourcePath, workflowId })).toThrow(
      `Can't publish "Development": its Agent markdown file is outside the scan directories (${outsideFile}).`
    )
    expect(() => call('lane-store:publish', { projectPath: sourcePath, laneId: 'dev' })).toThrow('outside the scan directories')
    expect(call('workflow-store:list')).toEqual([])
    expect(call('lane-store:list')).toEqual([])
  })

  it.skipIf(process.platform === 'win32')('refuses to publish a prompt file that links outside the scan directories', () => {
    const outsideFile = path.join(mkdtempSync(path.join(tmpdir(), 'outside-scan-')), 'secret.md')
    createdRoots.push(path.dirname(outsideFile))
    writeFileSync(outsideFile, 'secret', 'utf8')
    const { call, sourcePath } = setUp([devLane])
    const linkPath = path.join(sourcePath, 'SwimlaneAgentPrompt', 'Development', 'AgentPrompt.md')
    mkdirSync(path.dirname(linkPath), { recursive: true })
    symlinkSync(outsideFile, linkPath)

    expect(() => call('lane-store:publish', { projectPath: sourcePath, laneId: 'dev' })).toThrow('links outside the scan directories')
    expect(call('lane-store:list')).toEqual([])
  })

  it.skipIf(process.platform === 'win32' || process.getuid?.() === 0)('refuses to publish an unreadable prompt file', () => {
    const { call, sourcePath } = setUpPrdBoard()
    const workflowId = cloneWorkflow(call, sourcePath)
    const orchestratorFile = path.join(sourcePath, 'SwimlaneAgentPrompt', 'Product-Requirements-Document-PRD-Flow', 'AgentOrchestratorPrompt.md')
    chmodSync(orchestratorFile, 0)

    expect(() => call('workflow-store:publish', { projectPath: sourcePath, workflowId })).toThrow(
      `Can't publish "${prdLane.name}": couldn't read ${orchestratorFile} (EACCES).`
    )
    expect(call('workflow-store:list')).toEqual([])
  })
})

describe('lane-store:* handlers (#146, #206)', () => {
  type State = ReturnType<StateRepository['getState']>
  const writeLanePrompt = (projectPath: string, fileName: string, content: string) => {
    mkdirSync(path.dirname(laneFile(projectPath, fileName)), { recursive: true })
    writeFileSync(laneFile(projectPath, fileName), content, 'utf8')
  }
  const publishReview = (call: ReturnType<typeof setUp>['call'], projectPath: string) => {
    const state = call('lane-store:publish', { projectPath, laneId: 'review' }) as State
    const [entry] = call('lane-store:list') as { id: string; name: string }[]
    return { state, entry }
  }

  it('rejects malformed payloads', async () => {
    const { call } = setUp()
    expect(() => call('lane-store:publish', { projectPath: 1, laneId: 'review' })).toThrow('Invalid lane publish payload.')
    expect(() => call('lane-store:publish', null)).toThrow('Invalid lane publish payload.')
    expect(() => call('lane-store:delete', { entryId: 7 })).toThrow('Invalid lane store delete payload.')
    expect(() => call('lane-store:history', {})).toThrow('Invalid lane store history payload.')
    await expect(call('lane-store:add', { projectPath: '/x' })).rejects.toThrow('Invalid lane store add payload.')
    await expect(call('lane-store:add', { projectPath: '/x', entryId: 'e', versionId: 3 })).rejects.toThrow(
      'Invalid lane store add payload.'
    )
    await expect(call('lane-store:restore', { projectPath: '/x', entryId: 'e' })).rejects.toThrow('Invalid lane store restore payload.')
    await expect(call('lane-store:get-update', { projectPath: '/x' })).rejects.toThrow('Invalid lane update payload.')
  })

  it('refuses a project outside the scan directories', async () => {
    const { call } = setUp()
    expect(() => call('lane-store:publish', { projectPath: '/etc', laneId: 'review' })).toThrow('outside configured scan directories')
    await expect(call('lane-store:add', { projectPath: '/etc', entryId: 'e' })).rejects.toThrow('outside configured scan directories')
    await expect(call('lane-store:restore', { projectPath: '/etc', entryId: 'e', versionId: 'v' })).rejects.toThrow(
      'outside configured scan directories'
    )
  })

  it.each(['linked lane', 'version copy'])('adds a %s last while agents run, leaving the board as it was (#309)', async (kind) => {
    const { call, repository, sourcePath, targetPath } = setUp()
    const { entry } = publishReview(call, sourcePath)
    const [version] = call('lane-store:history', { entryId: entry.id }) as { id: string }[]
    const versionId = kind === 'version copy' ? version.id : undefined
    const ticket = { id: 't1', number: 1, laneId: 'idea', title: 'T', description: '', createdAt: '2026-01-01T00:00:00.000Z' }
    const state = repository.getState()
    const targetBoard = state.boards![targetPath]
    repository.saveState({ ...state, boards: { ...state.boards, [targetPath]: { ...targetBoard, tickets: [ticket] } } })
    vi.mocked(runningAgentsByProject).mockResolvedValue({ [targetPath]: 1 })

    const added = (await call('lane-store:add', { projectPath: targetPath, entryId: entry.id, versionId })) as State

    const board = added.boards![targetPath]
    expect(board.lanes.map((lane) => lane.id)).toEqual(['idea', 'review'])
    expect(board.tickets.map((boardTicket) => boardTicket.laneId)).toEqual(['idea'])
    expect(Boolean(board.laneStoreLinks?.review)).toBe(kind === 'linked lane')
  })

  it('still refuses Restore and Get update while agents run', async () => {
    const { call, sourcePath } = setUp()
    const { entry } = publishReview(call, sourcePath)
    vi.mocked(runningAgentsByProject).mockResolvedValue({ [sourcePath]: 1 })

    await expect(call('lane-store:restore', { projectPath: sourcePath, entryId: entry.id, versionId: 'v' })).rejects.toThrow(
      'Restore is unavailable while agents are running'
    )
    await expect(call('lane-store:get-update', { projectPath: sourcePath, laneId: 'review' })).rejects.toThrow(
      'Get update is unavailable while agents are running'
    )
  })

  it('publishes the prompt files and adds them to another board as a linked lane', async () => {
    const { call, sourcePath, targetPath } = setUp()
    writeLanePrompt(sourcePath, 'AgentPrompt.md', '# Review agent')
    writeLanePrompt(sourcePath, 'AgentOrchestratorPrompt.md', '# Review orchestrator')

    const { state: published, entry } = publishReview(call, sourcePath)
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
    const { call, repository, sourcePath, targetPath } = setUp()
    writeLanePrompt(sourcePath, 'AgentPrompt.md', '# Review agent')
    const { entry } = publishReview(call, sourcePath)

    const [version] = call('lane-store:history', { entryId: entry.id }) as { id: string }[]
    const versionId = kind === 'version copy' ? version.id : undefined
    writeLanePrompt(targetPath, 'AgentPrompt.md', 'hand-written')

    const state = (await call('lane-store:add', { projectPath: targetPath, entryId: entry.id, versionId })) as State

    const separatePath = repository.lane(targetPath, 'review')?.agentFilePath ?? ''
    expect(separatePath).toContain('In-Review-Development-Workflow')
    expect(readFileSync(separatePath, 'utf8')).toBe('# Review agent')
    expect(readFileSync(laneFile(targetPath, 'AgentPrompt.md'), 'utf8')).toBe('hand-written')
    if (kind === 'linked lane') expect(state.boards?.[targetPath].laneStoreLinks?.review?.updatePending).toBe(false)

    await new Promise((resolve) => setTimeout(resolve, 2))
    writeLanePrompt(sourcePath, 'AgentPrompt.md', '# Review agent v2')
    call('lane-store:publish', { projectPath: sourcePath, laneId: 'review' })
    await call('project-state:get')
    expect(readFileSync(separatePath, 'utf8')).toBe(kind === 'linked lane' ? '# Review agent v2' : '# Review agent')

    const cloned = call('workflow:clone', { projectPath: targetPath, name: 'Other' }) as State
    const otherId = cloned.boards?.[targetPath].workflows?.find((workflow) => workflow.name === 'Other')?.id
    call('workflow:activate', { projectPath: targetPath, workflowId: otherId })
    call('workflow:activate', { projectPath: targetPath, workflowId: 'default' })
    expect(repository.lane(targetPath, 'review')?.agentFilePath).toBe(separatePath)
  })

  it('adds a lane over an identical prompt in the default folder', async () => {
    const { call, repository, sourcePath, targetPath } = setUp()
    writeLanePrompt(sourcePath, 'AgentPrompt.md', '# Review agent')
    const { entry } = publishReview(call, sourcePath)
    writeLanePrompt(targetPath, 'AgentPrompt.md', '# Review agent')
    await call('lane-store:add', { projectPath: targetPath, entryId: entry.id })
    expect(repository.lane(targetPath, 'review')?.agentFilePath).toBe('')
  })

  it('pulls a republish into linked boards on load, and leaves locally edited prompts for Get update', async () => {
    const { call, sourcePath, targetPath } = setUp()
    writeLanePrompt(sourcePath, 'AgentPrompt.md', '# Review agent')
    const { entry } = publishReview(call, sourcePath)
    await call('lane-store:add', { projectPath: targetPath, entryId: entry.id })

    await new Promise((resolve) => setTimeout(resolve, 2))
    writeLanePrompt(sourcePath, 'AgentPrompt.md', '# Review agent v2')
    call('lane-store:publish', { projectPath: sourcePath, laneId: 'review' })
    await call('project-state:get')
    expect(readFileSync(laneFile(targetPath, 'AgentPrompt.md'), 'utf8')).toBe('# Review agent v2')

    writeLanePrompt(targetPath, 'AgentPrompt.md', '# Target edit')
    await new Promise((resolve) => setTimeout(resolve, 2))
    writeLanePrompt(sourcePath, 'AgentPrompt.md', '# Review agent v3')
    call('lane-store:publish', { projectPath: sourcePath, laneId: 'review' })
    const kept = (await call('project-state:get')) as State
    expect(readFileSync(laneFile(targetPath, 'AgentPrompt.md'), 'utf8')).toBe('# Target edit')
    expect(kept.boards?.[targetPath].laneStoreLinks?.review?.updatePending).toBe(true)

    const updated = (await call('lane-store:get-update', { projectPath: targetPath, laneId: 'review' })) as State
    expect(readFileSync(laneFile(targetPath, 'AgentPrompt.md'), 'utf8')).toBe('# Review agent v3')
    expect(updated.boards?.[targetPath].laneStoreLinks?.review?.updatePending).toBe(false)
  })

  it('keeps an orchestrator file that a pre-#242 publish stored as empty when taking an update', async () => {
    const { call, sourcePath, targetPath } = setUp()
    const { entry } = publishReview(call, sourcePath)
    await call('lane-store:add', { projectPath: targetPath, entryId: entry.id })
    writeLanePrompt(targetPath, 'AgentOrchestratorPrompt.md', 'Orch {{ticket_numbers}}')

    await new Promise((resolve) => setTimeout(resolve, 2))
    writeLanePrompt(sourcePath, 'AgentPrompt.md', '# Review agent v2')
    call('lane-store:publish', { projectPath: sourcePath, laneId: 'review' })
    await call('lane-store:get-update', { projectPath: targetPath, laneId: 'review' })

    expect(readFileSync(laneFile(targetPath, 'AgentPrompt.md'), 'utf8')).toBe('# Review agent v2')
    expect(readFileSync(laneFile(targetPath, 'AgentOrchestratorPrompt.md'), 'utf8')).toBe('Orch {{ticket_numbers}}')
  })

  it('lists history and restores an old version onto the restoring board', async () => {
    const { call, sourcePath } = setUp()
    writeLanePrompt(sourcePath, 'AgentPrompt.md', '# Review agent')
    const { entry } = publishReview(call, sourcePath)
    await new Promise((resolve) => setTimeout(resolve, 2))
    writeLanePrompt(sourcePath, 'AgentPrompt.md', '# Review agent v2')
    call('lane-store:publish', { projectPath: sourcePath, laneId: 'review' })

    const history = call('lane-store:history', { entryId: entry.id }) as { id: string; isCurrent: boolean }[]
    expect(history.map((version) => version.isCurrent)).toEqual([true, false])
    await new Promise((resolve) => setTimeout(resolve, 2))
    await call('lane-store:restore', { projectPath: sourcePath, entryId: entry.id, versionId: history[1].id })

    expect(readFileSync(laneFile(sourcePath, 'AgentPrompt.md'), 'utf8')).toBe('# Review agent')
    expect(call('lane-store:history', { entryId: entry.id })).toHaveLength(3)
  })

  it('refuses to publish a lane whose prompt file is outside the scan directories or not markdown', () => {
    const { call, repository, sourcePath } = setUp()
    repository.updateSwimLane(sourcePath, 'review', { agentFilePath: '/etc/Prompt.md' })
    expect(() => publishReview(call, sourcePath)).toThrow('outside the scan directories (/etc/Prompt.md)')
    repository.updateSwimLane(sourcePath, 'review', { agentFilePath: 'notes/review.rtf' })
    expect(() => publishReview(call, sourcePath)).toThrow('Agent markdown file must end in .md or .txt.')
    expect(call('lane-store:list')).toEqual([])
  })

  it('carries an agent prompt file even when it matches the lane prompt box', async () => {
    const { call, sourcePath, targetPath } = setUp()
    writeLanePrompt(sourcePath, 'AgentPrompt.md', 'Review it.\n')
    const { entry } = publishReview(call, sourcePath)
    await call('lane-store:add', { projectPath: targetPath, entryId: entry.id })
    expect(readFileSync(laneFile(targetPath, 'AgentPrompt.md'), 'utf8')).toBe('Review it.\n')
  })

  it('deletes an entry and unlinks the boards', () => {
    const { call, sourcePath } = setUp()
    const { entry } = publishReview(call, sourcePath)
    const state = call('lane-store:delete', { entryId: entry.id }) as State
    expect(call('lane-store:list')).toEqual([])
    expect(state.boards?.[sourcePath].laneStoreLinks).toBeUndefined()
  })
})

describe('lane markdown files (#175)', () => {
  it('gives a created lane empty default files and stores their paths', () => {
    const { call, sourcePath } = setUp()
    const lane = { id: 'qa', name: 'In Review', agentPrompt: '', agentFilePath: '' }
    const created = call('lane:create', { projectPath: sourcePath, lane }) as { agentFilePath: string; orchestratorFilePath: string }
    expect(created.agentFilePath).toBe(laneFile(sourcePath, 'AgentPrompt.md'))
    expect(created.orchestratorFilePath).toBe(laneFile(sourcePath, 'AgentOrchestratorPrompt.md'))
    expect(readFileSync(created.agentFilePath, 'utf8')).toBe('')
    expect(readFileSync(created.orchestratorFilePath, 'utf8')).toBe('')
  })

  it('fills only empty fields of an existing lane and never overwrites a file', () => {
    const { call, repository, sourcePath } = setUp()
    mkdirSync(path.dirname(laneFile(sourcePath, 'AgentPrompt.md')), { recursive: true })
    writeFileSync(laneFile(sourcePath, 'AgentPrompt.md'), 'Hand-written guide.', 'utf8')
    repository.updateSwimLane(sourcePath, 'review', { orchestratorFilePath: 'docs/orchestrator.txt' })

    const lane = call('lane:ensure-markdown-files', { projectPath: sourcePath, laneId: 'review' }) as {
      agentFilePath: string
      orchestratorFilePath: string
    }

    expect(lane.agentFilePath).toBe(laneFile(sourcePath, 'AgentPrompt.md'))
    expect(lane.orchestratorFilePath).toBe('docs/orchestrator.txt')
    expect(readFileSync(lane.agentFilePath, 'utf8')).toBe('Hand-written guide.')
    expect(existsSync(laneFile(sourcePath, 'AgentOrchestratorPrompt.md'))).toBe(false)
  })

  it('leaves a lane of a locked workflow unchanged and writes no files', () => {
    const { call, repository, sourcePath } = setUp()
    call('workflow:setLocked', { projectPath: sourcePath, workflowId: 'default', locked: true })
    const laneBefore = repository.lane(sourcePath, 'review')

    expect(call('lane:ensure-markdown-files', { projectPath: sourcePath, laneId: 'review' })).toEqual(laneBefore)
    expect(existsSync(path.join(sourcePath, 'SwimlaneAgentPrompt'))).toBe(false)
    expect(() => call('workflow:setLocked', { projectPath: sourcePath, workflowId: 'default' })).toThrow('Invalid workflow lock payload.')
  })

  it('refuses a project outside the scan directories and skips an unknown lane', () => {
    const { call, sourcePath } = setUp()
    expect(() => call('lane:ensure-markdown-files', { projectPath: '/etc', laneId: 'review' })).toThrow('outside configured scan directories')
    expect(call('lane:ensure-markdown-files', { projectPath: sourcePath, laneId: 'missing' })).toBeNull()
  })

  it("reads the lane's agent file as context, .txt included", () => {
    const { call, sourcePath } = setUp()
    writeFileSync(path.join(sourcePath, 'guide.txt'), 'Run the linter.', 'utf8')
    const read = (filePath: string) =>
      call('lane:read-markdown-context', { kind: 'agent', projectPath: sourcePath, laneName: 'In Review', filePath })
    expect(read('guide.txt')).toEqual({ filePath: path.join(sourcePath, 'guide.txt'), content: 'Run the linter.' })
    expect(read('missing.md')).toBeNull()
    expect(() => call('lane:read-markdown-context', { kind: 'other', projectPath: sourcePath, laneName: 'x', filePath: '' })).toThrow(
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
    const { call, sourcePath } = setUp()
    await expect(call('lane:auto-run', autoRunPayload(sourcePath, machine, remotePath))).rejects.toThrow(message)
  })

  it('opens no tab and makes no local worktree when one machine in a mixed run is unreachable', async () => {
    const { call, sourcePath } = setUp()
    const saved = call('machines:save', { name: 'Closed port', host: '127.0.0.1', port: 1 }) as MachineSettings
    const machineRef = `saved:${saved.machines[0].id}`
    const payload = {
      projectPath: sourcePath,
      targetId: 'iterm2',
      tickets: [ticketLaunch, { ...ticketLaunch, number: 2, branchName: 't2-x', machine: machineRef }],
      useWorktrees: true,
      remotePaths: { [machineRef]: '/srv/repo' }
    }
    await expect(call('lane:auto-run', payload)).rejects.toThrow('Cannot reach Closed port over SSH')
    expect(existsSync(path.join(sourcePath, '.worktrees'))).toBe(false)
  })

  it('saves, edits and removes a machine, keeping only the key file path', () => {
    const { call } = setUp()
    const added = call('machines:save', { name: 'Hetzner', host: 'box.example.com', user: 'deploy', port: '2222', keyPath: '~/.ssh/id' }) as MachineSettings
    const [machine] = added.machines
    expect(machine).toEqual({ id: machine.id, name: 'Hetzner', host: 'box.example.com', user: 'deploy', port: 2222, keyPath: '~/.ssh/id' })
    expect(added.configHosts).toEqual(['box'])

    const edited = call('machines:save', { ...machine, name: 'Hetzner 2', port: undefined }) as MachineSettings
    expect(edited.machines).toEqual([{ id: machine.id, name: 'Hetzner 2', host: 'box.example.com', user: 'deploy', keyPath: '~/.ssh/id' }])
    expect((call('machines:list') as MachineSettings).machines).toHaveLength(1)

    expect((call('machines:remove', machine.id) as MachineSettings).machines).toEqual([])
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
  ])('rejects machine %j', (machine, message) => {
    const { call } = setUp()
    expect(() => call('machines:save', machine)).toThrow(message)
  })

  it('refuses a second machine with the same name, ignoring case', () => {
    const { call } = setUp()
    call('machines:save', { name: 'Hetzner', host: 'a' })
    expect(() => call('machines:save', { name: 'hetzner', host: 'b' })).toThrow('A machine named hetzner already exists.')
  })

  it('sets and clears the ssh config path, refusing a relative or option-like one', () => {
    const { call } = setUp()
    expect((call('machines:set-config', '~/work/ssh_config') as MachineSettings).sshConfigPath).toBe('~/work/ssh_config')
    expect(() => call('machines:set-config', '-F/etc/passwd')).toThrow('Invalid ssh config path')
    expect(() => call('machines:set-config', 'config')).toThrow('Invalid ssh config path')
    expect((call('machines:set-config', '') as MachineSettings).sshConfigPath).toBe('')
  })

  it('remembers the remote repo path per project and machine', () => {
    const { call, sourcePath, targetPath } = setUp()
    call('machines:set-remote-path', { projectPath: sourcePath, machineRef: 'box', remotePath: '~/code/source' })
    const settings = call('machines:set-remote-path', { projectPath: targetPath, machineRef: 'box', remotePath: '/srv/target' }) as MachineSettings
    expect(settings.remoteRepoPaths).toEqual({ [sourcePath]: { box: '~/code/source' }, [targetPath]: { box: '/srv/target' } })
    expect(() => call('machines:set-remote-path', { projectPath: sourcePath, machineRef: 'box', remotePath: 'relative' })).toThrow(
      'Invalid remote repo path.'
    )
    expect(() => call('machines:set-remote-path', { projectPath: sourcePath, machineRef: '', remotePath: '/srv' })).toThrow(
      'Invalid remote repo path request.'
    )
  })

  it('refuses to test, open or run on an unknown machine', async () => {
    const { call, sourcePath } = setUp()
    await expect(call('machines:test', 'elsewhere')).rejects.toThrow('Unknown machine: elsewhere')
    const openPayload = { projectPath: sourcePath, targetId: 'iterm2', command: 'claude', machine: 'elsewhere' }
    await expect(call('project:open-in', openPayload)).rejects.toThrow('Unknown machine: elsewhere')
    const runPayload = { projectPath: sourcePath, agentId: 'claude-code', prompt: 'go', machine: 'saved:gone', remotePath: '/srv' }
    await expect(call('ticket:run-agent', runPayload)).rejects.toThrow('Unknown machine: saved:gone')
  })

  it('refuses a remote run in an editor, which has no shell to run it in', async () => {
    const { call, sourcePath } = setUp()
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
    const { call, sourcePath } = setUp()
    await expect(call('lane:auto-run', autoRunPayload(sourcePath, { orchestratorMachine, remotePaths }))).rejects.toThrow(message)
  })

  it('refuses a remote orchestrator without an orchestrator tab', async () => {
    const { call, sourcePath } = setUp()
    const payload = autoRunPayload(sourcePath, { orchestrator: undefined, orchestratorMachine: 'box', remotePaths: { box: '/srv/repo' } })
    await expect(call('lane:auto-run', payload)).rejects.toThrow('Invalid Auto Run orchestrator.')
  })
})

describe('Auto Run with no tickets (#301)', () => {
  const laneTab = { command: 'claude watch', title: 'AUTORUN-ORCHESTRATOR-IDEA' }
  const leadTab = { command: 'claude lead', title: 'AUTORUN-LEAD-ORCHESTRATOR' }
  const setUpEmptyRun = () => {
    const { repository, sourcePath } = setUp()
    const openTabs = vi.fn(async () => undefined)
    const handlers = createIpcHandlers({
      homeDirectory: tmpdir(),
      attachmentsRoot: tmpdir(),
      startedAt: new Date().toISOString(),
      databasePath: '',
      tabExitMarkerDirectory: path.join(tmpdir(), 'pt-ipc-test-tab-exits'),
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
    const { run, openTabs, sourcePath } = setUpEmptyRun()
    expect(await run(launches)).toEqual({ runDirectories: [] })
    expect(openTabs).toHaveBeenCalledExactlyOnceWith(sourcePath, [{ window: 'orchestrator', tabs: [openedTab] }], false)
  })

  it('prepares the repo on a remote orchestrator machine, so a missing one is cloned', async () => {
    const { run, openTabs } = setUpEmptyRun()
    vi.mocked(prepareRemoteRun).mockResolvedValueOnce({ remoteRoot: '/srv/repo', worktreePaths: [] })

    await run({ orchestrator: laneTab, orchestratorMachine: 'box', remotePaths: { box: '/srv/repo' } })

    const remote = expect.objectContaining({ path: '/srv/repo' })
    expect(prepareRemoteRun).toHaveBeenCalledExactlyOnceWith(remote, [], false, expect.any(Function))
    expect(openTabs).toHaveBeenCalledOnce()
  })

  it('opens a Lead alone on a remote machine', async () => {
    const { run, openTabs, sourcePath } = setUpEmptyRun()
    vi.mocked(prepareRemoteRun).mockResolvedValueOnce({ remoteRoot: '/srv/repo', worktreePaths: [] })

    await run({ leadOrchestrator: leadTab, orchestratorMachine: 'box', remotePaths: { box: '/srv/repo' } })

    const sshLeadTab = { title: leadTab.title, command: expect.stringContaining('ssh') }
    expect(openTabs).toHaveBeenCalledExactlyOnceWith(sourcePath, [{ window: 'orchestrator', tabs: [sshLeadTab] }], false)
  })

  it('opens a separate Lead in its own window', async () => {
    const { run, openTabs, sourcePath } = setUpEmptyRun()
    await run({ orchestrator: laneTab, leadOrchestrator: leadTab, sessionWindows: { leadSeparate: true } })
    const windowGroups = [
      { window: 'lead', tabs: [leadTab] },
      { window: 'orchestrator', tabs: [laneTab] }
    ]
    expect(openTabs).toHaveBeenCalledExactlyOnceWith(sourcePath, windowGroups, false)
  })

  it('tells the terminal when a handoff opens the tabs', async () => {
    const { run, openTabs, sourcePath } = setUpEmptyRun()
    await run({ orchestrator: laneTab, isHandoff: true })
    expect(openTabs).toHaveBeenCalledExactlyOnceWith(sourcePath, [{ window: 'orchestrator', tabs: [laneTab] }], true)
  })

  it.each([null, 'separate', [], { ticketsSeparate: 'yes' }, { leadSeparate: 1 }])('refuses the window choice %j', async (sessionWindows) => {
    const { run, openTabs } = setUpEmptyRun()
    await expect(run({ orchestrator: laneTab, sessionWindows })).rejects.toThrow('Invalid Auto Run windows.')
    expect(openTabs).not.toHaveBeenCalled()
  })

  it.each([{}, { tickets: undefined, orchestrator: laneTab }])('refuses a run with nothing to open: %j', async (payload) => {
    const { run, openTabs } = setUpEmptyRun()
    await expect(run(payload)).rejects.toThrow('No tickets to run.')
    expect(openTabs).not.toHaveBeenCalled()
  })
})

describe('Auto Run keeps the window in front of Ghostty (#290)', () => {
  const setUpLaunch = () => {
    const { repository, sourcePath } = setUp()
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
      databasePath: '',
      tabExitMarkerDirectory: path.join(tmpdir(), 'pt-ipc-test-tab-exits'),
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
    const { autoRunIn, launchOrder, keepCallerWindowInFront, caller } = setUpLaunch()
    await autoRunIn('ghostty')
    expect(launchOrder).toEqual(['window pinned', 'ghostty launched', 'window unpinned'])
    expect(keepCallerWindowInFront).toHaveBeenCalledWith(caller, expect.any(Function))
  })

  it('leaves the window alone for a terminal that is meant to come forward', async () => {
    const { autoRunIn, launchOrder, keepCallerWindowInFront } = setUpLaunch()
    await autoRunIn('iterm2')
    expect(launchOrder).toEqual(['iterm2 launched'])
    expect(keepCallerWindowInFront).not.toHaveBeenCalled()
  })
})

describe('project:update-lead-orchestrator-settings', () => {
  it('saves a valid patch on its own board only', async () => {
    const { call, sourcePath, targetPath } = setUp()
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
  ])('refuses %j', (patch) => {
    const { call, sourcePath } = setUp()

    expect(() => call('project:update-lead-orchestrator-settings', { projectPath: sourcePath, patch })).toThrow(
      'Invalid Lead orchestrator settings payload.'
    )
  })
})

describe('metrics:report', () => {
  const setUpReport = (savePath: string | null) => {
    const { repository, sourcePath } = setUp()
    const pickSavePath = vi.fn(async () => savePath)
    const renderPdf = vi.fn(async (html: string) => new TextEncoder().encode(html))
    const handlers = createIpcHandlers({
      homeDirectory: tmpdir(),
      attachmentsRoot: tmpdir(),
      startedAt: new Date().toISOString(),
      databasePath: '',
      tabExitMarkerDirectory: path.join(tmpdir(), 'pt-ipc-test-tab-exits'),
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
    const { report, sourcePath, pickSavePath } = setUpReport(null)
    await expect(report({ projectPath: sourcePath, format: 'xlsx' })).rejects.toThrow('Invalid report format.')
    await expect(report({ projectPath: sourcePath, format: 'csv', start: '2026-13-01' })).rejects.toThrow('Invalid report date.')
    await expect(report({ projectPath: sourcePath, format: 'csv', start: '2026-07-02', end: '2026-07-01' })).rejects.toThrow(
      'Report start date is after its end date.'
    )
    await expect(report({ projectPath: '/not/a/project', format: 'csv' })).rejects.toThrow('Unknown project.')
    expect(pickSavePath).not.toHaveBeenCalled()
  })

  it('writes nothing when the save dialog is cancelled', async () => {
    const { report, sourcePath, renderPdf } = setUpReport(null)
    await expect(report({ projectPath: sourcePath, format: 'pdf' })).resolves.toEqual({ cancelled: true })
    expect(renderPdf).not.toHaveBeenCalled()
  })

  it('offers a default name and writes the CSV to the chosen path', async () => {
    const savePath = reportFile('csv')
    const { report, sourcePath, pickSavePath } = setUpReport(savePath)
    await expect(report({ projectPath: sourcePath, format: 'csv', start: '2026-06-09' })).resolves.toEqual({ path: savePath })
    expect(pickSavePath).toHaveBeenCalledWith('Source-report-2026-06-09_all.csv', 'csv', expect.anything())
    expect(readFileSync(savePath, 'utf8')).toBe('Day,Items,Summary\n')
  })

  it('renders the PDF from the report HTML', async () => {
    const savePath = reportFile('pdf')
    const { report, sourcePath, renderPdf } = setUpReport(savePath)
    await report({ projectPath: sourcePath, format: 'pdf' })
    expect(renderPdf).toHaveBeenCalledWith(expect.stringContaining('Source — Completed work report'))
    expect(readFileSync(savePath, 'utf8')).toContain('<!DOCTYPE html>')
  })
})

describe('projects:scan per caller (#276)', () => {
  it('runs one scan per window, and a cancel from one window leaves the other scan running', async () => {
    const { repository: repositoryA, scanDirectory } = setUp()
    const { repository: repositoryB } = setUp()
    const handlers = createIpcHandlers({
      homeDirectory: tmpdir(),
      attachmentsRoot: tmpdir(),
      startedAt: new Date().toISOString(),
      databasePath: path.join(tmpdir(), 'unused.sqlite'),
      tabExitMarkerDirectory: path.join(tmpdir(), 'pt-ipc-test-tab-exits'),
      pickDirectory: async () => null,
      writeClipboard: () => undefined,
      openPath: async () => '',
      trashItem: async () => undefined
    })
    const windowContext = (repository: StateRepository) =>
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
  type State = ReturnType<StateRepository['getState']>

  const setUpReviewPrompts = () => {
    const board = setUp()
    mkdirSync(path.dirname(laneFile(board.sourcePath, 'AgentPrompt.md')), { recursive: true })
    writeFileSync(laneFile(board.sourcePath, 'AgentPrompt.md'), '# Review agent', 'utf8')
    writeFileSync(laneFile(board.sourcePath, 'AgentOrchestratorPrompt.md'), '# Review orchestrator', 'utf8')
    return board
  }

  const cloneLane = async (call: ReturnType<typeof setUp>['call'], sourcePath: string, name: string) => {
    const cloned = call('workflow:clone', { projectPath: sourcePath, name }) as State
    const workflowId = cloned.boards?.[sourcePath].workflows?.find((workflow) => workflow.name === name)?.id
    const activated = (await call('workflow:activate', { projectPath: sourcePath, workflowId })) as State
    return activated.boards?.[sourcePath].lanes.find((lane) => lane.id === reviewLane.id)
  }

  it('gives the clone its own copy of each prompt file, with the same text', async () => {
    const { call, sourcePath } = setUpReviewPrompts()

    const clonedLane = await cloneLane(call, sourcePath, 'Review Flow')

    const agentCopy = reviewFlowCopy(sourcePath, 'AgentPrompt.md')
    const orchestratorCopy = reviewFlowCopy(sourcePath, 'AgentOrchestratorPrompt.md')
    expect(clonedLane).toMatchObject({ agentFilePath: agentCopy, orchestratorFilePath: orchestratorCopy })
    const readContext = (kind: string, filePath: string) =>
      call('lane:read-markdown-context', { kind, projectPath: sourcePath, laneName: reviewLane.name, filePath })
    expect(readContext('agent', agentCopy)).toMatchObject({ content: '# Review agent' })
    expect(readContext('orchestrator', orchestratorCopy)).toMatchObject({ content: '# Review orchestrator' })

    writeFileSync(agentCopy, '# Edited in the clone', 'utf8')
    expect(readFileSync(laneFile(sourcePath, 'AgentPrompt.md'), 'utf8')).toBe('# Review agent')
    writeFileSync(laneFile(sourcePath, 'AgentOrchestratorPrompt.md'), '# Edited in the source', 'utf8')
    expect(readFileSync(orchestratorCopy, 'utf8')).toBe('# Review orchestrator')
  })

  it('suffixes the copy folder when the name is taken and copies only the files that exist', async () => {
    const { call, sourcePath } = setUp()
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
    const { call, sourcePath } = setUp()

    const clonedLane = await cloneLane(call, sourcePath, 'Review Flow')

    expect(clonedLane?.agentFilePath).toBe('')
    expect(existsSync(path.join(sourcePath, 'SwimlaneAgentPrompt'))).toBe(false)
  })

  it('keeps the source prompt folder when the cloned lane is deleted', async () => {
    const { call, sourcePath } = setUpReviewPrompts()
    await cloneLane(call, sourcePath, 'Review Flow')

    const status = call('lane:prompt-folder-status', { projectPath: sourcePath, laneId: reviewLane.id })

    expect(status).toMatchObject({ folder: 'SwimlaneAgentPrompt/In-Review/', sharedWith: { kind: 'workflow' } })
  })

  it('leaves no workflow and no copied folder when the clone fails', () => {
    const { call, repository, sourcePath } = setUpReviewPrompts()
    const workflowNames = () => repository.getState().boards?.[sourcePath].workflows?.map((workflow) => workflow.name)
    const namesBefore = workflowNames()
    vi.spyOn(repository, 'cloneWorkflow').mockImplementationOnce((projectPath, name, copyPrompts) => {
      copyPrompts?.(repository.getState().boards?.[projectPath].lanes ?? [], name)
      throw new Error('insert failed')
    })

    expect(() => call('workflow:clone', { projectPath: sourcePath, name: 'Review Flow' })).toThrow('insert failed')

    expect(existsSync(path.join(sourcePath, 'SwimlaneAgentPrompt', 'In-Review-Review-Flow'))).toBe(false)
    expect(workflowNames()).toEqual(namesBefore)
    expect(readFileSync(laneFile(sourcePath, 'AgentPrompt.md'), 'utf8')).toBe('# Review agent')
  })

  it('refuses the clone when a prompt file is outside the scan directories', () => {
    const outsideLane = { ...reviewLane, agentFilePath: '/outside-scan/AgentPrompt.md' }
    const { call, repository, sourcePath } = setUp([outsideLane])
    const workflowNames = () => repository.getState().boards?.[sourcePath].workflows?.map((workflow) => workflow.name)
    const namesBefore = workflowNames()

    expect(() => call('workflow:clone', { projectPath: sourcePath, name: 'Review Flow' })).toThrow(`Can't clone "${reviewLane.name}"`)

    expect(workflowNames()).toEqual(namesBefore)
  })

  it('copies nothing when the name is already taken', () => {
    const { call, sourcePath } = setUpReviewPrompts()
    call('workflow:clone', { projectPath: sourcePath, name: 'Review Flow' })

    expect(() => call('workflow:clone', { projectPath: sourcePath, name: 'review flow' })).toThrow('already exists')

    expect(existsSync(path.join(sourcePath, 'SwimlaneAgentPrompt', 'In-Review-Review-Flow-2'))).toBe(false)
  })
})

describe('lane text across a workflow switch (#308)', () => {
  type State = ReturnType<StateRepository['getState']>
  const promptOf = (state: State, projectPath: string) =>
    state.boards?.[projectPath].lanes.find((lane) => lane.id === 'review')?.agentPrompt
  const setUpCopy = async () => {
    const context = setUp()
    const { call, sourcePath } = context
    const cloned = call('workflow:clone', { projectPath: sourcePath, name: 'Copy' }) as State
    const copyId = cloned.boards?.[sourcePath].workflows?.find((workflow) => workflow.name === 'Copy')?.id
    const activate = async (workflowId?: string) =>
      (await call('workflow:activate', { projectPath: sourcePath, workflowId })) as State
    return { ...context, copyId, activate }
  }

  it('lane:update writes to the named workflow, or to the board without one', async () => {
    const { call, sourcePath, copyId, activate } = await setUpCopy()
    await activate(copyId)
    const update = (agentPrompt: string, workflowId?: unknown) =>
      call('lane:update', { projectPath: sourcePath, laneId: 'review', patch: { agentPrompt }, workflowId })
    update('typed in A', 'default')
    update('typed in B')
    expect(promptOf(await activate('default'), sourcePath)).toBe('typed in A')
    expect(promptOf(await activate(copyId), sourcePath)).toBe('typed in B')
    expect(() => update('x', 7)).toThrow('Invalid lane update payload.')
    expect(() => update('x', null)).toThrow('Invalid lane update payload.')
  })

  it('workflow:activate keeps prompt edits on a linked workflow with an update waiting', async () => {
    const { call, sourcePath, targetPath } = setUp()
    call('workflow:rename', { projectPath: sourcePath, workflowId: 'default', name: 'Shared Flow' })
    const published = call('workflow-store:publish', { projectPath: sourcePath, workflowId: 'default' }) as State
    expect(published.boards?.[sourcePath].workflows?.[0].storeEntryId).toBeTruthy()
    const [entry] = call('workflow-store:list') as { id: string }[]
    const added = (await call('workflow-store:add', { projectPath: targetPath, entryId: entry.id })) as State
    const linkedId = added.boards?.[targetPath].workflows?.find((workflow) => workflow.storeEntryId === entry.id)?.id
    const activate = async (workflowId?: string) =>
      (await call('workflow:activate', { projectPath: targetPath, workflowId })) as State
    const updateReview = (projectPath: string, agentPrompt: string, workflowId: string | undefined) =>
      call('lane:update', { projectPath, laneId: 'review', patch: { agentPrompt }, workflowId })

    updateReview(targetPath, 'local edit', linkedId)
    updateReview(sourcePath, 'store edit', 'default')
    await new Promise((resolve) => setTimeout(resolve, 2))
    call('workflow-store:publish', { projectPath: sourcePath, workflowId: 'default' })

    expect(promptOf(await activate(linkedId), targetPath)).toBe('local edit')
    await activate('default')
    expect(promptOf(await activate(linkedId), targetPath)).toBe('local edit')
  })

  it('workflow:activate keeps prompt edits on a linked lane with an update waiting', async () => {
    const { call, sourcePath, targetPath } = setUp()
    call('lane-store:publish', { projectPath: sourcePath, laneId: 'review' })
    const [entry] = call('lane-store:list') as { id: string }[]
    await call('lane-store:add', { projectPath: targetPath, entryId: entry.id })
    const cloned = call('workflow:clone', { projectPath: targetPath, name: 'Copy' }) as State
    const copyId = cloned.boards?.[targetPath].workflows?.find((workflow) => workflow.name === 'Copy')?.id
    const activate = async (workflowId?: string) =>
      (await call('workflow:activate', { projectPath: targetPath, workflowId })) as State

    await activate(copyId)
    call('lane:update', { projectPath: targetPath, laneId: 'review', patch: { agentPrompt: 'local edit' }, workflowId: 'default' })
    call('lane:update', { projectPath: sourcePath, laneId: 'review', patch: { agentPrompt: 'store edit' } })
    await new Promise((resolve) => setTimeout(resolve, 2))
    call('lane-store:publish', { projectPath: sourcePath, laneId: 'review' })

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
      expect(await setUp().call('agent:sessions-alive', { sessionIds: [sessionId, otherSessionId] })).toEqual(['alive', 'gone'])
    } finally {
      agentProcess.kill('SIGKILL')
    }
  })

  it.each([undefined, 'x', [sessionId, '; rm -rf ~']])('refuses %j as session ids', async (sessionIds) => {
    await expect(setUp().call('agent:sessions-alive', { sessionIds })).rejects.toThrow('Invalid agent session ids.')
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
  const checkTabs = (extra = {}) =>
    setUp().call('terminal:tabs-alive', { targetId: 'ghostty', titles: ['7-Dev'], ...extra })

  it('fails a check that requires the listing', async () => {
    listingFailsWhile('true')
    await expect(checkTabs({ requiresListing: true })).rejects.toThrow('did not list its tabs')
  })

  it('counts a terminal that is not running as having no tabs', async () => {
    listingFailsWhile('false')
    expect(await checkTabs({ requiresListing: true })).toEqual(['unknown'])
  })

  it('answers unknown to every other check', async () => {
    listingFailsWhile('true')
    expect(await checkTabs()).toEqual(['unknown'])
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
    await expect(setUp().call(channel, payload)).rejects.toThrow(message)
  })

  it('finds a tab through osascript', async () => {
    vi.mocked(runCommand).mockResolvedValueOnce('tab-1|/dev/ttys001|1')
    expect(await setUp().call('terminal:find-tab', { targetId: 'ghostty', title: '7-Dev' })).toEqual({
      outcome: 'found',
      reference: 'tab-1'
    })
  })

  it('never ends anything in a tab whose agent already ended', async () => {
    vi.mocked(runCommand).mockResolvedValueOnce('tab-1|missing value|1')
    const payload = { targetId: 'ghostty', title: '7-Dev', reference: 'tab-1', isAgentEnded: true }
    await expect(setUp().call('terminal:close-tab', payload)).rejects.toThrow("didn't say which processes it runs")
  })
})

describe('internal reads leave outside edits visible to the window (#361)', () => {
  const setUpOutsideEdit = () => {
    const context = setUp()
    const { repository, sourcePath, userDataPath } = context
    const ticket = { id: 'agent-ticket', laneId: 'review', title: 'Before', description: '', createdAt: '2026-01-01T00:00:00.000Z' }
    repository.createTicket(sourcePath, ticket)
    const windowState = repository.getState()
    const outsideWriter = new StateRepository(userDataPath)
    outsideWriter.updateTicket(ticket.id, { title: 'Outside edit', laneId: UNASSIGNED_LANE_ID })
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
    const context = setUpOutsideEdit()
    const { call, repository, sourcePath, windowState } = context
    await internalRead(context)
    expect(repository.hasExternalChanges()).toBe(true)

    const saved = call('project-state:save', { ...windowState, boardPreferences: {} }) as Phase999State
    expect(saved.boards?.[sourcePath].tickets[0]).toMatchObject({ title: 'Outside edit', laneId: UNASSIGNED_LANE_ID })
  })

  it('gives a new repository no baseline on a path check', () => {
    const { sourcePath, userDataPath } = setUp()
    const newRepository = new StateRepository(userDataPath)
    expect(assertScannedProjectPath(newRepository, sourcePath)).toBe(sourcePath)
    expect(newRepository.hasBaseline).toBe(false)
    newRepository.close()
  })

  it('peeks at the same state the window gets', () => {
    const { repository } = setUp()
    expect(repository.peekState()).toEqual(repository.getState())
  })
})
