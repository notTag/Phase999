import { describe, expect, it } from 'vitest'

import type { LanePrompts, WorkflowPromptFiles } from './stateRepository.js'
import { openStorage, queryRows } from './testing/backends.js'
import { freshUserDataPath, stateWithBoard } from './testing/boards.js'

const SCRIPTS = {
  agentRunner: 'script',
  orchestratorRunner: 'none',
  agentScriptPath: '~/bin/ticket.sh',
  orchestratorScriptPath: '/opt/lane.sh'
} as const

const noPromptFiles: WorkflowPromptFiles = {
  read: (lanes) => Object.fromEntries(lanes.map((lane): [string, LanePrompts] => [lane.id, { agent: '', orchestrator: '' }])),
  write: () => ({})
}

const twoBoards = async () => {
  const userDataPath = freshUserDataPath()
  const repository = openStorage(userDataPath)
  const state = stateWithBoard()
  const sourceProject = state.snapshot.projects[0]
  const otherProject = { ...sourceProject, path: `${sourceProject.path}-other`, name: 'Other' }
  const otherBoard = { lanes: [{ id: 'idea', name: 'Idea', agentPrompt: '', agentFilePath: '' }], tickets: [] }
  await repository.saveState({
    ...state,
    snapshot: { ...state.snapshot, projects: [sourceProject, otherProject] },
    boards: { ...state.boards, [otherProject.path]: otherBoard }
  })
  return { userDataPath, repository, sourcePath: sourceProject.path, otherPath: otherProject.path }
}

describe('#380 lane runners in storage', () => {
  it('reads a lane saved without choices as Agent', async () => {
    const { repository, sourcePath } = await twoBoards()
    const lane = await repository.lane(sourcePath, 'prd')
    expect(lane?.agentRunner).toBeUndefined()
    expect(lane?.orchestratorRunner).toBeUndefined()
  })

  it('round-trips the choices and paths, and goes back to Agent', async () => {
    const { userDataPath, repository, sourcePath } = await twoBoards()
    await repository.updateSwimLane(sourcePath, 'prd', SCRIPTS)
    expect(await openStorage(userDataPath).lane(sourcePath, 'prd')).toMatchObject({ ...SCRIPTS, agentFilePath: '/tmp/prd.md' })

    await repository.updateSwimLane(sourcePath, 'prd', { agentRunner: 'agent' })
    const lane = await openStorage(userDataPath).lane(sourcePath, 'prd')
    expect(lane?.agentRunner).toBeUndefined()
    expect(lane?.agentScriptPath).toBe(SCRIPTS.agentScriptPath)
  })

  it('publishes the choice without the paths, and leaves the board its own', async () => {
    const { userDataPath, repository, sourcePath, otherPath } = await twoBoards()
    await repository.updateSwimLane(sourcePath, 'prd', SCRIPTS)
    await repository.publishLane(sourcePath, 'prd', noPromptFiles)

    const [stored] = await queryRows(userDataPath, 'SELECT lane_json FROM lane_store')
    expect(String(stored.lane_json)).not.toContain('ticket.sh')
    expect(String(stored.lane_json)).not.toContain('lane.sh')
    expect(await repository.lane(sourcePath, 'prd')).toMatchObject(SCRIPTS)

    const [entry] = await repository.listLaneStore()
    await repository.addLaneFromStore(otherPath, entry.id, noPromptFiles)
    const addedLane = await repository.lane(otherPath, 'prd')
    expect(addedLane).toMatchObject({ agentRunner: 'script', orchestratorRunner: 'none' })
    expect(addedLane?.agentScriptPath ?? '').toBe('')
    expect(addedLane?.orchestratorScriptPath ?? '').toBe('')
  })

  it('does not treat a changed path as something to publish', async () => {
    const { repository, sourcePath } = await twoBoards()
    const publishedLink = async () => {
      const state = await repository.peekState()
      return state.boards?.[sourcePath]?.laneStoreLinks?.prd
    }
    await repository.publishLane(sourcePath, 'prd', noPromptFiles)
    const cleanLink = await publishedLink()

    await repository.updateSwimLane(sourcePath, 'prd', { agentScriptPath: '~/other.sh' })
    expect(await publishedLink()).toEqual(cleanLink)
    expect(cleanLink).toBeDefined()
  })

  it('keeps the paths when the workflow is cloned on the same board', async () => {
    const { repository, sourcePath } = await twoBoards()
    await repository.updateSwimLane(sourcePath, 'prd', SCRIPTS)
    const cloned = await repository.cloneWorkflow(sourcePath, 'Ops')
    const opsId = cloned.boards?.[sourcePath]?.workflows?.find(({ name }) => name === 'Ops')?.id ?? ''
    const switched = await repository.activateWorkflow(sourcePath, opsId)
    const clonedLane = switched.boards?.[sourcePath]?.lanes.find(({ name }) => name === 'PRD')
    expect(clonedLane).toMatchObject(SCRIPTS)
  })
})
