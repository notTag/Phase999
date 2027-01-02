import { copyFileSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  createDefaultBoard,
  UNASSIGNED_LANE_ID,
  updateLaneInBoard,
  type Phase999State
} from '../../src/shared/projectTypes.js'
import { baseLaneId, laneWithBaseId, type LaneIdMap } from '../../src/shared/laneIds.js'
import { SCHEMA_SQL } from './schema.js'
import type { StateStorage } from './storage.js'
import { clockTime, openStorage, queryRows, usesApi, type StoredRow } from './testing/backends.js'
import { freshUserDataPath, stateWithBoard } from './testing/boards.js'
import { DATABASE_FILE_NAME, StateRepository, type LanePrompts, type WorkflowPromptFiles } from './stateRepository.js'

const { randomInt } = vi.hoisted(() => ({ randomInt: vi.fn() }))
vi.mock('node:crypto', async (importOriginal) => {
  const originalCrypto = await importOriginal<typeof import('node:crypto')>()
  randomInt.mockImplementation(originalCrypto.randomInt)
  return { ...originalCrypto, randomInt }
})

const workflowIdNamed = (state: Phase999State, projectPath: string, name: string) =>
  state.boards?.[projectPath]?.workflows?.find((workflow) => workflow.name === name)?.id ?? ''

const switchToNamed = (repository: StateStorage, projectPath: string, name: string, state: Phase999State) =>
  repository.activateWorkflow(projectPath, workflowIdNamed(state, projectPath, name))

const cloneAndSwitch = async (repository: StateStorage, projectPath: string, name: string) =>
  switchToNamed(repository, projectPath, name, await repository.cloneWorkflow(projectPath, name))

const workflowLaneId = (state: Phase999State, projectPath: string, workflowName: string, baseId: string) => {
  const workflow = state.boards?.[projectPath]?.workflows?.find(({ name }) => name === workflowName)
  return laneWithBaseId(workflow?.lanes ?? [], baseId)?.id ?? ''
}

const createAndSwitch = async (repository: StateStorage, projectPath: string, name: string) =>
  switchToNamed(repository, projectPath, name, await repository.createEmptyWorkflow(projectPath, name))

const seededRepository = async (userDataPath: string) => {
  const repository = openStorage(userDataPath)
  const saved = await repository.saveState(stateWithBoard())
  return { repository, projectPath: saved.snapshot.projects[0].path }
}

let seededFolder: string

beforeAll(() => {
  seededFolder = mkdtempSync(path.join(tmpdir(), 'phase999-seeded-'))
  const repository = new StateRepository(seededFolder)
  repository.saveState(stateWithBoard())
  repository.close()
})

afterAll(() => rmSync(seededFolder, { recursive: true, force: true }))

const copySharingLaneIds = async (repository: StateStorage, projectPath: string, workflowId: string) => {
  const promptFiles = memoryPromptFiles(new Map())
  await repository.publishWorkflow(projectPath, workflowId, promptFiles)
  const [entry] = await repository.listWorkflowStore()
  const [version] = await repository.listWorkflowStoreHistory(entry.id)
  return repository.addWorkflowFromStore(projectPath, entry.id, promptFiles, version.id)
}

const openSeededDatabaseFile = (userDataPath: string) => {
  const databasePath = path.join(userDataPath, DATABASE_FILE_NAME)
  copyFileSync(path.join(seededFolder, DATABASE_FILE_NAME), databasePath)
  const projectPath = stateWithBoard().snapshot.projects[0].path
  return { projectPath, olderDatabase: new DatabaseSync(databasePath) }
}

const blankPrompts: LanePrompts = { agent: '', orchestrator: '' }

const memoryPromptFiles = (promptsByLaneName: Map<string, LanePrompts>): WorkflowPromptFiles => ({
  read: (lanes) => {
    const promptsByLaneId = lanes.map((lane) => [lane.id, promptsByLaneName.get(lane.name) ?? blankPrompts])
    return Object.fromEntries(promptsByLaneId)
  },
  write: (lanes, prompts) => {
    for (const lane of lanes) promptsByLaneName.set(lane.name, prompts[lane.id] ?? blankPrompts)
    return {}
  }
})

const LEGACY_DEFAULT_COLUMN = 'default_agent_orchestrator_prompt'

type LegacySavedDefault = { laneId: string; currentPrompt: string; savedDefault: string }

const asSchemaVersion8 = (userDataPath: string, savedDefaults: LegacySavedDefault[]) => {
  const database = new DatabaseSync(path.join(userDataPath, DATABASE_FILE_NAME))
  database.exec(`ALTER TABLE swim_lanes ADD COLUMN ${LEGACY_DEFAULT_COLUMN} TEXT NOT NULL DEFAULT ''`)
  const setLanePrompts = database.prepare(
    `UPDATE swim_lanes SET current_agent_orchestrator_prompt = ?, ${LEGACY_DEFAULT_COLUMN} = ? WHERE id = ?`
  )
  for (const { laneId, currentPrompt, savedDefault } of savedDefaults) setLanePrompts.run(currentPrompt, savedDefault, laneId)
  database.exec(`UPDATE schema_meta SET version = 8; DELETE FROM user_settings WHERE key = '${LEGACY_DEFAULT_COLUMN}'`)
  database.close()
}

const reopenedBoard = async (userDataPath: string, projectPath: string) =>
  (await openStorage(userDataPath).getState()).boards![projectPath]

describe('StateRepository', () => {
  let userDataPath: string

  beforeEach(() => {
    userDataPath = freshUserDataPath()
  })

  it('keeps a write from another window when this window saves its stale state', async () => {
    const { repository: windowA, projectPath } = await seededRepository(userDataPath)
    const windowB = openStorage(userDataPath)
    const stateA = await windowA.getState()
    const stateB = await windowB.getState()

    const ticketsOf = (state: Phase999State) => state.boards![projectPath].tickets
    const movedTicket = (state: Phase999State) => ticketsOf(state).map((ticket) => (ticket.id === 'ticket-a' ? { ...ticket, laneId: 'prd' } : ticket))
    const retitledTicket = (state: Phase999State) => ticketsOf(state).map((ticket) => (ticket.id === 'ticket-b' ? { ...ticket, title: 'B renamed' } : ticket))
    const withTickets = (state: Phase999State, tickets: ReturnType<typeof ticketsOf>) => ({
      ...state,
      boards: { ...state.boards, [projectPath]: { ...state.boards![projectPath], tickets } }
    })

    await windowA.saveState(withTickets(stateA, movedTicket(stateA)))
    await vi.waitFor(() => expect(windowB.hasExternalChanges()).toBe(true))
    await windowB.saveState(withTickets(stateB, retitledTicket(stateB)))

    const reloadedTickets = ticketsOf(await openStorage(userDataPath).getState())
    expect(reloadedTickets.find((ticket) => ticket.id === 'ticket-a')?.laneId).toBe('prd')
    expect(reloadedTickets.find((ticket) => ticket.id === 'ticket-b')?.title).toBe('B renamed')
    windowA.close()
    windowB.close()
  })

  describe('ticket Full auto', () => {
    const newTicket = (id: string, laneId: string, fullAuto?: boolean) => ({
      id,
      laneId,
      title: id,
      description: '',
      createdAt: '2026-01-05T00:00:00.000Z',
      ...(fullAuto === undefined ? {} : { fullAuto })
    })
    const LANE_ON = 'prd'
    const LANE_OFF = 'idea'

    it.each([
      [LANE_ON, true],
      [LANE_OFF, false],
      [UNASSIGNED_LANE_ID, false],
      ...(usesApi ? [] : [['lane-without-a-row', false] satisfies [string, boolean]])
    ])('starts a ticket created in %s with Full auto %s', async (laneId, expectedFullAuto) => {
      const { repository, projectPath } = await seededRepository(userDataPath)
      expect((await repository.createTicket(projectPath, newTicket('new', laneId))).fullAuto).toBe(expectedFullAuto)
    })

    it('copies the lane value on a whole-state save too', async () => {
      const { repository, projectPath } = await seededRepository(userDataPath)
      const state = await repository.getState()
      state.boards![projectPath].tickets.push({ ...newTicket('saved', LANE_ON), number: 3 })
      const savedTickets = (await repository.saveState(state)).boards![projectPath].tickets
      expect(savedTickets.find((ticket) => ticket.id === 'saved')?.fullAuto).toBe(true)
    })

    it('keeps an explicit value that differs from the lane through a move, a lane toggle and a reopen', async () => {
      const { repository, projectPath } = await seededRepository(userDataPath)
      await repository.createTicket(projectPath, newTicket('off-in-on', LANE_ON, false))
      await repository.createTicket(projectPath, newTicket('on-in-off', LANE_OFF, true))
      const reopenedFullAuto = async (ticketId: string) =>
        (await reopenedBoard(userDataPath, projectPath)).tickets.find((ticket) => ticket.id === ticketId)?.fullAuto
      const expectBothOverridesKept = async () => {
        expect(await reopenedFullAuto('off-in-on')).toBe(false)
        expect(await reopenedFullAuto('on-in-off')).toBe(true)
      }
      await expectBothOverridesKept()

      await repository.updateSwimLane(projectPath, LANE_ON, { fullAuto: false })
      await repository.updateSwimLane(projectPath, LANE_ON, { fullAuto: true })
      await expectBothOverridesKept()

      await repository.updateTicket('off-in-on', { laneId: LANE_OFF })
      await repository.updateTicket('on-in-off', { laneId: LANE_ON })
      await expectBothOverridesKept()
    })

    it('gives new tickets the latest lane value and leaves earlier ones alone', async () => {
      const { repository, projectPath } = await seededRepository(userDataPath)
      const beforeToggle = await repository.createTicket(projectPath, newTicket('before', LANE_OFF))
      await repository.updateSwimLane(projectPath, LANE_OFF, { fullAuto: true })
      const afterToggle = await repository.createTicket(projectPath, newTicket('after', LANE_OFF))
      expect([beforeToggle.fullAuto, afterToggle.fullAuto]).toEqual([false, true])
      const storedBefore = (await reopenedBoard(userDataPath, projectPath)).tickets.find((ticket) => ticket.id === 'before')
      expect(storedBefore?.fullAuto).toBe(false)
    })

    it('changes only the toggled ticket', async () => {
      const { repository, projectPath } = await seededRepository(userDataPath)
      await repository.createTicket(projectPath, newTicket('toggled', LANE_ON))
      await repository.createTicket(projectPath, newTicket('neighbour', LANE_ON))
      await repository.updateTicket('toggled', { fullAuto: false })
      const board = await reopenedBoard(userDataPath, projectPath)
      const fullAutoOf = (ticketId: string) => board.tickets.find((ticket) => ticket.id === ticketId)?.fullAuto
      expect([fullAutoOf('toggled'), fullAutoOf('neighbour')]).toEqual([false, true])
      expect(board.lanes.find((lane) => lane.id === LANE_ON)?.fullAuto).toBe(true)
    })
  })

  it('round-trips a board through the normalized tables', async () => {
    const repository = openStorage(userDataPath)
    const saved = await repository.saveState(stateWithBoard())
    const loaded = await openStorage(userDataPath).getState()

    const projectPath = saved.snapshot.projects[0].path
    const board = loaded.boards?.[projectPath]
    expect(board?.lanes.map((lane) => lane.id)).toEqual(['idea', 'prd'])
    expect(board?.lanes[1].agentFilePath).toBe('/tmp/prd.md')
    expect(board?.lanes[1].orchestratorPrompt).toBe('Poll every 2 minutes.')
    expect(board?.lanes[0].orchestratorPrompt).toBe('')
    expect(board?.lanes[1].orchestratorFilePath).toBe('docs/orch.md')
    expect(board?.lanes[0].orchestratorFilePath).toBe('')
    expect(board?.lanes[1].currentAgentOrchestratorPrompt).toBe('Watch {{tickets}}')
    expect(board?.lanes[0].currentAgentOrchestratorPrompt).toBe('')
    expect(board?.lanes[1].autoRunAgentId).toBe('codex')
    expect(board?.lanes[1].autoRunTerminalId).toBe('iterm2')
    expect(board?.lanes[0].autoRunAgentId).toBeUndefined()
    expect(board?.lanes[1].autoRunWorktrees).toBe(false)
    expect(board?.lanes[0].autoRunWorktrees).toBe(true)
    expect(board?.lanes[1].fullAuto).toBe(true)
    expect(board?.lanes[0].fullAuto).toBe(false)
    expect(board?.lanes[1]).toMatchObject({ orchestratorPollMinutes: 5, orchestratorPollActive: false })
    expect(board?.lanes[0]).toMatchObject({ orchestratorPollMinutes: 2, orchestratorPollActive: true })
    expect(board?.tickets[0].version).toBe('1.4.0-rc.1')
    expect(board?.tickets[1].version).toBeUndefined()
    expect(board?.tickets[0].fullAuto).toBe(true)
    expect(board?.tickets[1].fullAuto).toBe(false)
    expect(board?.unassignedLane?.agentPrompt).toBe('Triage this.')
    expect(board?.tickets.map((ticket) => ticket.number)).toEqual([1, 2])
    expect(board?.tickets[0].labels).toEqual(['bug'])
    expect(board?.tickets[0].checklist).toEqual([{ text: 'step', done: true }])
    expect(board?.tickets[0].externalId).toBe('github:7')
    expect(board?.tickets[0].branchName).toBe('feat/a')
    expect(board?.tickets[0].worktreePath).toBe('/code/app-a')
    expect(board?.tickets[0].pullRequestUrl).toBe('https://github.com/o/r/pull/8')
    expect(board?.tickets[0].pullRequestState).toBe('merged')
    expect(board?.tickets[0].pullRequestMergedAt).toBe('2026-01-04T00:00:00Z')
    expect(board?.tickets[1].pullRequestState).toBeUndefined()
    expect(board?.tickets[1].worktreePath).toBeUndefined()
    expect(board?.tickets[0].externalLinks).toEqual(['https://figma.com/f', 'https://slack.com/t'])
    expect(board?.tickets[1].externalLinks).toBeUndefined()
    expect(board?.tickets[0].images).toEqual(['/data/attachments/t/a.png'])
    expect(board?.tickets[1].images).toBeUndefined()
    expect(board?.tickets[1].laneId).toBe(UNASSIGNED_LANE_ID)
    expect(loaded.scanDirectories).toEqual(['/Users/example/Projects'])
    expect(loaded.userId).toBe('local')
    expect(loaded.users).toEqual([{ id: 'local', name: 'Local' }])
    expect(board?.tickets[1].assigneeId).toBe('local')
    expect(board?.tickets[0].assigneeId).toBeUndefined()
    expect(board?.tickets[1].agentRun?.succeeded).toBe(true)
    expect(board?.tickets[0].moveToLaneId).toBe('prd')
    expect(board?.tickets[1].moveToLaneId).toBeUndefined()
  })

  it.skipIf(usesApi)('adds ticket columns missing from a database created before they existed', async () => {
    const { projectPath, olderDatabase } = openSeededDatabaseFile(userDataPath)
    olderDatabase.exec('ALTER TABLE tickets DROP COLUMN worktree_path')
    olderDatabase.exec('ALTER TABLE tickets DROP COLUMN pull_request_url')
    olderDatabase.exec('ALTER TABLE tickets DROP COLUMN pull_request_state')
    olderDatabase.exec('ALTER TABLE tickets DROP COLUMN pull_request_merged_at')
    olderDatabase.exec('DROP TRIGGER tickets_next_lane_on_move')
    olderDatabase.exec('ALTER TABLE tickets DROP COLUMN move_to_lane_id')
    olderDatabase.exec('ALTER TABLE tickets DROP COLUMN move_on_complete')
    olderDatabase.close()

    const repository = openStorage(userDataPath)
    const state = await repository.getState()
    const migratedTicket = state.boards![projectPath].tickets[0]
    migratedTicket.worktreePath = '/code/app-a'
    migratedTicket.pullRequestUrl = 'https://github.com/o/r/pull/8'
    migratedTicket.pullRequestState = 'open'
    migratedTicket.pullRequestMergedAt = undefined
    migratedTicket.moveToLaneId = 'prd'
    await repository.saveState(state)

    const reopenedTicket = (await reopenedBoard(userDataPath, projectPath)).tickets[0]
    expect(reopenedTicket.worktreePath).toBe('/code/app-a')
    expect(reopenedTicket.pullRequestUrl).toBe('https://github.com/o/r/pull/8')
    expect(reopenedTicket).toMatchObject({ moveToLaneId: 'prd' })
    expect(reopenedTicket.pullRequestState).toBe('open')
    expect(reopenedTicket.pullRequestMergedAt).toBeUndefined()
  })

  it.skipIf(usesApi)('adds the move rules columns to a database created before they existed, and round-trips them', async () => {
    const { projectPath, olderDatabase } = openSeededDatabaseFile(userDataPath)
    olderDatabase.exec('ALTER TABLE tickets DROP COLUMN move_rules')
    olderDatabase.exec('ALTER TABLE tickets DROP COLUMN move_rules_passed_lane_id')
    olderDatabase.exec('ALTER TABLE tickets DROP COLUMN ready_lane_id')
    olderDatabase.close()

    const repository = openStorage(userDataPath)
    const state = await repository.getState()
    const migratedTicket = state.boards![projectPath].tickets[0]
    expect(migratedTicket).toMatchObject({ moveRules: undefined, moveRulesPassedLaneId: undefined, readyLaneId: undefined })
    const moveFields = { moveRules: '- PR merged', moveRulesPassedLaneId: 'prd', readyLaneId: 'prd' }
    Object.assign(migratedTicket, moveFields)
    await repository.saveState(state)

    expect((await reopenedBoard(userDataPath, projectPath)).tickets[0]).toMatchObject(moveFields)
  })

  it.skipIf(usesApi)('adds the lane position columns to an older database, keeping the board in number order', async () => {
    const { projectPath, olderDatabase } = openSeededDatabaseFile(userDataPath)
    olderDatabase.exec('DROP TRIGGER tickets_lane_position_on_move')
    olderDatabase.exec('ALTER TABLE tickets DROP COLUMN lane_position')
    olderDatabase.exec('ALTER TABLE tickets DROP COLUMN lane_position_lane_id')
    olderDatabase.close()

    const repository = openStorage(userDataPath)
    const state = await repository.getState()
    const tickets = state.boards![projectPath].tickets
    expect(tickets.map((ticket) => ticket.number)).toEqual([1, 2])
    expect(tickets[0]).toMatchObject({ lanePosition: undefined, lanePositionLaneId: undefined })
    Object.assign(tickets[0], { lanePosition: 1, lanePositionLaneId: 'idea' })
    await repository.saveState(state)

    expect((await reopenedBoard(userDataPath, projectPath)).tickets[0]).toMatchObject({ lanePosition: 1, lanePositionLaneId: 'idea' })
  })

  it('#438: keeps story points after a reopen, clears them, and reads a value outside the scale as not set', async () => {
    const { repository, projectPath } = await seededRepository(userDataPath)
    const reopenedTicket = async () => (await reopenedBoard(userDataPath, projectPath)).tickets[0]
    const { storyPoints: _unset, ...untouchedFields } = await reopenedTicket()
    const { updatedAt } = untouchedFields

    await repository.updateTicket('ticket-a', { storyPoints: 8, updatedAt })
    expect(await reopenedTicket()).toEqual({ ...untouchedFields, storyPoints: 8 })

    await repository.updateTicket('ticket-a', { storyPoints: null })
    expect((await reopenedTicket()).storyPoints).toBeUndefined()

    await queryRows(userDataPath, "UPDATE tickets SET story_points = 13 WHERE id = 'ticket-a'")
    expect((await reopenedTicket()).storyPoints).toBe(13)
    await queryRows(userDataPath, "UPDATE tickets SET story_points = 4 WHERE id = 'ticket-a'")
    expect((await reopenedTicket()).storyPoints).toBeUndefined()
  })

  it.skipIf(usesApi)('#438: adds the story points column to an older database and changes nothing else', async () => {
    const { projectPath } = await seededRepository(userDataPath)
    const boardBefore = await reopenedBoard(userDataPath, projectPath)
    const olderDatabase = new DatabaseSync(path.join(userDataPath, DATABASE_FILE_NAME))
    olderDatabase.exec('ALTER TABLE tickets DROP COLUMN story_points')
    olderDatabase.close()

    const migratedBoard = await reopenedBoard(userDataPath, projectPath)
    expect(migratedBoard).toEqual(boardBefore)
    expect(migratedBoard.tickets.map((ticket) => ticket.storyPoints)).toEqual([undefined, undefined])
    await openStorage(userDataPath).updateTicket('ticket-a', { storyPoints: 3 })
    expect((await reopenedBoard(userDataPath, projectPath)).tickets[0].storyPoints).toBe(3)
  })

  it('clears a lane position when anything but a drag moves the ticket', async () => {
    const { repository, projectPath } = await seededRepository(userDataPath)
    const state = await repository.getState()
    Object.assign(state.boards![projectPath].tickets[0], { lanePosition: 2, lanePositionLaneId: 'idea' })
    await repository.saveState(state)
    const positionOf = async () =>
      (await queryRows(userDataPath, "SELECT lane_position, lane_position_lane_id FROM tickets WHERE id = 'ticket-a'"))[0]

    await queryRows(userDataPath, "UPDATE tickets SET lane_id = 'prd', lane_position = 1, lane_position_lane_id = 'prd' WHERE id = 'ticket-a'")
    expect(await positionOf()).toEqual({ lane_position: 1, lane_position_lane_id: 'prd' })

    await queryRows(userDataPath, "UPDATE tickets SET lane_id = 'idea' WHERE id = 'ticket-a'")
    expect(await positionOf()).toEqual({ lane_position: null, lane_position_lane_id: null })
  })

  it.skipIf(usesApi)('adds the version column to a database created before they existed', async () => {
    const { projectPath, olderDatabase } = openSeededDatabaseFile(userDataPath)
    olderDatabase.exec('ALTER TABLE tickets DROP COLUMN version')
    olderDatabase.close()

    const repository = openStorage(userDataPath)
    const state = await repository.getState()
    const board = state.boards![projectPath]
    expect(board.tickets[0].version).toBeUndefined()
    board.tickets[0].version = '2.0.0'
    await repository.saveState(state)

    const reopened = await reopenedBoard(userDataPath, projectPath)
    expect(reopened.tickets[0].version).toBe('2.0.0')
  })

  it.skipIf(usesApi)('gives lanes the default orchestrator poll in a database created before it existed', async () => {
    const { projectPath, olderDatabase } = openSeededDatabaseFile(userDataPath)
    olderDatabase.exec('ALTER TABLE swim_lanes DROP COLUMN orchestrator_poll_minutes')
    olderDatabase.exec('ALTER TABLE swim_lanes DROP COLUMN orchestrator_poll_active')
    olderDatabase.close()

    const lanes = (await openStorage(userDataPath).getState()).boards![projectPath].lanes
    for (const lane of lanes) {
      expect(lane).toMatchObject({ orchestratorPollMinutes: 2, orchestratorPollActive: true })
    }
  })

  it.skipIf(usesApi)('adds the next lane column to a database created before it existed, then round-trips it', async () => {
    const { projectPath, olderDatabase } = openSeededDatabaseFile(userDataPath)
    olderDatabase.exec('ALTER TABLE swim_lanes DROP COLUMN next_lane_id')
    olderDatabase.close()

    const repository = openStorage(userDataPath)
    const state = await repository.getState()
    const board = state.boards![projectPath]
    expect(board.lanes.map((lane) => lane.nextLaneId)).toEqual(board.lanes.map(() => undefined))
    board.lanes[0].nextLaneId = board.lanes[1].id
    await repository.saveState(state)

    const reopened = await reopenedBoard(userDataPath, projectPath)
    expect(reopened.lanes[0].nextLaneId).toBe(board.lanes[1].id)
    expect(reopened.lanes[1].nextLaneId).toBeUndefined()
  })

  it.skipIf(usesApi)('adds the graph position column to a database created before it existed, then round-trips it', async () => {
    const { projectPath, olderDatabase } = openSeededDatabaseFile(userDataPath)
    olderDatabase.exec('ALTER TABLE swim_lanes DROP COLUMN graph_position_json')
    olderDatabase.close()

    const repository = openStorage(userDataPath)
    const board = (await repository.getState()).boards![projectPath]
    expect(board.lanes.map((lane) => lane.graphPosition)).toEqual(board.lanes.map(() => undefined))
    const movedLaneId = board.lanes[0].id
    await repository.updateSwimLane(projectPath, movedLaneId, { graphPosition: { x: 310, y: 140 } })

    const reopened = await reopenedBoard(userDataPath, projectPath)
    expect(reopened.lanes[0].graphPosition).toEqual({ x: 310, y: 140 })
    expect(reopened.lanes[1].graphPosition).toBeUndefined()

    await openStorage(userDataPath).updateSwimLane(projectPath, movedLaneId, { graphPosition: null })
    expect((await reopenedBoard(userDataPath, projectPath)).lanes[0].graphPosition).toBeUndefined()
  })

  it.skipIf(usesApi)('adds the Auto Run machine columns to an older database, defaulting to Local, then round-trips them', async () => {
    const { projectPath, olderDatabase } = openSeededDatabaseFile(userDataPath)
    olderDatabase.exec('ALTER TABLE swim_lanes DROP COLUMN auto_run_host')
    olderDatabase.exec('ALTER TABLE swim_lanes DROP COLUMN auto_run_remote_paths_json')
    olderDatabase.exec('ALTER TABLE swim_lanes DROP COLUMN orchestrator_host')
    olderDatabase.close()

    const repository = openStorage(userDataPath)
    const board = (await repository.getState()).boards![projectPath]
    expect(board.lanes.map((lane) => lane.autoRunHost)).toEqual(board.lanes.map(() => undefined))
    expect(board.lanes.map((lane) => lane.orchestratorHost)).toEqual(board.lanes.map(() => undefined))
    const laneId = board.lanes[0].id
    const machines = { autoRunHost: 'box', orchestratorHost: 'vps', autoRunRemotePaths: { box: '~/code/app', vps: '/srv/app' } }
    await repository.updateSwimLane(projectPath, laneId, machines)

    const reopened = await reopenedBoard(userDataPath, projectPath)
    expect(reopened.lanes[0]).toMatchObject(machines)
    expect(reopened.lanes[1].autoRunRemotePaths).toBeUndefined()

    await openStorage(userDataPath).updateSwimLane(projectPath, laneId, { autoRunHost: '', orchestratorHost: '' })
    expect((await reopenedBoard(userDataPath, projectPath)).lanes[0]).toMatchObject({ autoRunHost: undefined, orchestratorHost: undefined })
  })

  it.skipIf(usesApi)("adds the ticket's machine column to an older database, defaulting to the lane's machine, then round-trips it", async () => {
    const { projectPath, olderDatabase } = openSeededDatabaseFile(userDataPath)
    olderDatabase.exec('ALTER TABLE tickets DROP COLUMN machine')
    olderDatabase.close()

    const repository = openStorage(userDataPath)
    const [ticket] = (await repository.getState()).boards![projectPath].tickets
    expect(ticket.machine).toBeUndefined()
    await repository.updateTicket(ticket.id, { machine: 'saved:m1' })
    expect((await reopenedBoard(userDataPath, projectPath)).tickets[0].machine).toBe('saved:m1')

    await openStorage(userDataPath).updateTicket(ticket.id, { machine: 'local' })
    expect((await reopenedBoard(userDataPath, projectPath)).tickets[0].machine).toBe('local')
  })

  it('keeps machine settings across a reopen and a full state save', async () => {
    await seededRepository(userDataPath)
    const repository = openStorage(userDataPath)
    await repository.setSetting('machines', '[{"id":"m1","name":"Box","host":"b"}]')
    await repository.saveState(await repository.getState())
    expect(await openStorage(userDataPath).readSetting('machines')).toBe('[{"id":"m1","name":"Box","host":"b"}]')
  })

  it.skipIf(usesApi)('adds the stacking column to a database created before it existed, defaulting every lane to its own column', async () => {
    const { projectPath, olderDatabase } = openSeededDatabaseFile(userDataPath)
    olderDatabase.exec('ALTER TABLE swim_lanes DROP COLUMN stacks_below_previous')
    olderDatabase.close()

    const repository = openStorage(userDataPath)
    const board = (await repository.getState()).boards![projectPath]
    expect(board.lanes.every((lane) => lane.stacksBelowPrevious === false)).toBe(true)
    const stackedLaneId = board.lanes[1].id
    await repository.updateSwimLane(projectPath, stackedLaneId, { stacksBelowPrevious: true })

    const reopened = await reopenedBoard(userDataPath, projectPath)
    expect(reopened.lanes[1].stacksBelowPrevious).toBe(true)
    expect(reopened.lanes[0].stacksBelowPrevious).toBe(false)
  })

  it.skipIf(usesApi)('adds the agent model columns to a database created before they existed', async () => {
    const { projectPath, olderDatabase } = openSeededDatabaseFile(userDataPath)
    for (const column of ['auto_run_model', 'orchestrator_agent_id', 'orchestrator_model']) {
      olderDatabase.exec(`ALTER TABLE swim_lanes DROP COLUMN ${column}`)
    }
    olderDatabase.exec('ALTER TABLE tickets DROP COLUMN agent_id')
    olderDatabase.exec('ALTER TABLE tickets DROP COLUMN model')
    olderDatabase.close()

    const repository = openStorage(userDataPath)
    const state = await repository.getState()
    const board = state.boards![projectPath]
    expect(board.lanes[1]).toMatchObject({ autoRunModel: undefined, orchestratorAgentId: undefined, orchestratorModel: undefined })
    expect(board.tickets[0]).toMatchObject({ agentId: undefined, model: undefined })
    board.lanes[1].orchestratorAgentId = 'opencode'
    board.tickets[0].agentId = 'codex'
    board.tickets[0].model = 'gpt-5'
    await repository.saveState(state)

    const reopened = await reopenedBoard(userDataPath, projectPath)
    expect(reopened.lanes[1].orchestratorAgentId).toBe('opencode')
    expect(reopened.tickets[0]).toMatchObject({ agentId: 'codex', model: 'gpt-5' })
  })

  it.skipIf(usesApi)('loads tickets with no images from a database created before images existed', async () => {
    const { projectPath, olderDatabase } = openSeededDatabaseFile(userDataPath)
    olderDatabase.exec('ALTER TABLE tickets DROP COLUMN images_json')
    olderDatabase.close()

    const repository = openStorage(userDataPath)
    const state = await repository.getState()
    const migratedTicket = state.boards![projectPath].tickets[0]
    expect(migratedTicket.images).toBeUndefined()
    migratedTicket.images = ['/data/attachments/t/a.png']
    await repository.saveState(state)

    expect((await reopenedBoard(userDataPath, projectPath)).tickets[0].images).toEqual(['/data/attachments/t/a.png'])
  })

  it.skipIf(usesApi)('loads tickets with no links from a database created before external links existed', async () => {
    const { projectPath, olderDatabase } = openSeededDatabaseFile(userDataPath)
    olderDatabase.exec('ALTER TABLE tickets DROP COLUMN external_links_json')
    olderDatabase.close()

    const repository = openStorage(userDataPath)
    const state = await repository.getState()
    const migratedTicket = state.boards![projectPath].tickets[0]
    expect(migratedTicket.externalLinks).toBeUndefined()
    migratedTicket.externalLinks = ['https://a.dev']
    await repository.saveState(state)

    expect((await reopenedBoard(userDataPath, projectPath)).tickets[0].externalLinks).toEqual(['https://a.dev'])
  })

  it('removes lanes, tickets and paths the saved state no longer has', async () => {
    const { repository, projectPath } = await seededRepository(userDataPath)
    const state = await repository.getState()
    const board = state.boards![projectPath]
    board.lanes = board.lanes.filter((lane) => lane.id !== 'prd')
    board.tickets = board.tickets.filter((ticket) => ticket.id !== 'ticket-b')
    await repository.saveState({ ...state, hiddenPaths: [] })

    const reopened = await openStorage(userDataPath).getState()
    expect(reopened.boards![projectPath].lanes.map((lane) => lane.id)).toEqual(['idea'])
    expect(reopened.boards![projectPath].tickets.map((ticket) => ticket.id)).toEqual(['ticket-a'])
    expect(reopened.hiddenPaths).toEqual([])
  })
})

describe('row-level writes', () => {
  it('creates, updates, moves and deletes a single ticket', async () => {
    const userDataPath = freshUserDataPath()
    const { repository, projectPath } = await seededRepository(userDataPath)

    const created = await repository.createTicket(projectPath, {
      id: 'ticket-c',
      laneId: 'idea',
      title: 'C',
      description: '',
      createdAt: '2026-01-03T00:00:00.000Z'
    })
    expect(created.number).toBe(3)

    await repository.updateTicket('ticket-c', { title: 'C, retitled', labels: ['ui'] })
    await repository.updateTicket('ticket-c', { laneId: 'prd' })
    const afterEdit = (await reopenedBoard(userDataPath, projectPath)).tickets.find((ticket) => ticket.id === 'ticket-c')
    expect(afterEdit).toMatchObject({ number: 3, title: 'C, retitled', labels: ['ui'], laneId: 'prd' })

    await repository.deleteTicket('ticket-c')
    const remainingIds = (await reopenedBoard(userDataPath, projectPath)).tickets.map((ticket) => ticket.id)
    expect(remainingIds).toEqual(['ticket-a', 'ticket-b'])
  })

  it('creates, updates, reorders and deletes a swim lane', async () => {
    const userDataPath = freshUserDataPath()
    const { repository, projectPath } = await seededRepository(userDataPath)

    const created = await repository.createSwimLane(projectPath, { id: 'qa', name: 'QA', agentPrompt: '', agentFilePath: '' })
    await repository.updateSwimLane(projectPath, 'idea', { name: 'Ideas', autoRunModel: null })
    await repository.reorderSwimLanes(projectPath, ['qa', 'idea', 'prd'])
    await repository.deleteSwimLane(projectPath, 'prd')

    expect(created).toMatchObject({ id: 'qa', name: 'QA' })
    const lanes = (await reopenedBoard(userDataPath, projectPath)).lanes
    expect(lanes.map((lane) => [lane.id, lane.name])).toEqual([['qa', 'QA'], ['idea', 'Ideas']])
  })

  describe('lane text saved per workflow (#308)', () => {
    const laneText = (label: string) => ({
      agentPrompt: `${label} agent`,
      currentAgentOrchestratorPrompt: `${label} orchestrator`,
      agentFilePath: `/${label}/agent.md`,
      orchestratorFilePath: `/${label}/orchestrator.md`
    })
    const setUpCopy = async () => {
      const userDataPath = freshUserDataPath()
      const { repository, projectPath } = await seededRepository(userDataPath)
      const cloned = await repository.cloneWorkflow(projectPath, 'Copy')
      const copyId = workflowIdNamed(cloned, projectPath, 'Copy')
      const copyIdeaId = workflowLaneId(cloned, projectPath, 'Copy', 'idea')
      const ideaLane = async () => laneWithBaseId((await reopenedBoard(userDataPath, projectPath)).lanes, 'idea')
      return { userDataPath, repository, projectPath, copyId, copyIdeaId, ideaLane }
    }

    it("keeps each workflow's saved text across A → B → A → B", async () => {
      const { repository, projectPath, copyId, copyIdeaId, ideaLane } = await setUpCopy()
      await repository.updateSwimLane(projectPath, 'idea', laneText('A'))
      await repository.activateWorkflow(projectPath, copyId)
      await repository.updateSwimLane(projectPath, copyIdeaId, laneText('B'))
      await repository.activateWorkflow(projectPath, 'default')
      expect(await ideaLane()).toMatchObject(laneText('A'))
      await repository.activateWorkflow(projectPath, copyId)
      expect(await ideaLane()).toMatchObject(laneText('B'))
    })

    it("saves to an inactive workflow without touching the board's lanes", async () => {
      const { repository, projectPath, copyId, ideaLane } = await setUpCopy()
      await repository.activateWorkflow(projectPath, copyId)
      const copyLaneBefore = await ideaLane()
      const written = await repository.updateWorkflowLane(projectPath, 'default', 'idea', laneText('A'))
      expect(written).toBeNull()
      expect(await ideaLane()).toEqual(copyLaneBefore)
      await repository.activateWorkflow(projectPath, 'default')
      expect(await ideaLane()).toMatchObject(laneText('A'))
      await repository.activateWorkflow(projectPath, copyId)
      expect(await ideaLane()).toEqual(copyLaneBefore)
    })

    it('saves to the board when the named workflow is the active one', async () => {
      const { repository, projectPath, ideaLane } = await setUpCopy()
      await repository.updateWorkflowLane(projectPath, 'default', 'idea', { ...laneText('A'), fullAuto: true })
      expect(await ideaLane()).toMatchObject({ ...laneText('A'), fullAuto: true })
    })

    it('saves No status text to an inactive workflow that never configured it', async () => {
      const { userDataPath, repository, projectPath, copyId } = await setUpCopy()
      await repository.activateWorkflow(projectPath, copyId)
      const freshNoStatusLane = await repository.updateSwimLane(projectPath, UNASSIGNED_LANE_ID, { agentPrompt: '' })
      await repository.updateWorkflowLane(projectPath, 'default', UNASSIGNED_LANE_ID, { agentPrompt: 'Triage.' })
      await repository.activateWorkflow(projectPath, 'default')
      const board = await reopenedBoard(userDataPath, projectPath)
      expect(board.unassignedLane).toEqual({ ...freshNoStatusLane, agentPrompt: 'Triage.' })
      expect(board.lanes.map((lane) => lane.id)).not.toContain(UNASSIGNED_LANE_ID)
    })

    it('refuses a missing workflow, a missing lane and any other field, changing nothing', async () => {
      const { userDataPath, repository, projectPath, copyId, copyIdeaId } = await setUpCopy()
      const boardBefore = await reopenedBoard(userDataPath, projectPath)
      const save = (workflowId: string, laneId: string, patch: object) =>
        repository.updateWorkflowLane(projectPath, workflowId, laneId, patch)
      await expect(save('gone', 'idea', laneText('A'))).rejects.toThrow('Workflow gone does not exist.')
      await expect(save(copyId, 'gone', laneText('A'))).rejects.toThrow('Lane gone does not exist.')
      await expect(save('default', 'gone', laneText('A'))).rejects.toThrow('Lane gone does not exist.')
      await expect(save(copyId, copyIdeaId, { name: 'Ideas' })).rejects.toThrow('Lane field "name" can\'t be changed')
      expect(await reopenedBoard(userDataPath, projectPath)).toEqual(boardBefore)
    })
  })

  it("keeps a lane's machines across workflow swaps", async () => {
    const userDataPath = freshUserDataPath()
    const { repository, projectPath } = await seededRepository(userDataPath)
    const hotfixId = (await cloneAndSwitch(repository, projectPath, 'Hotfix')).boards?.[projectPath].activeWorkflowId ?? ''
    await repository.activateWorkflow(projectPath, 'default')
    const machines = { autoRunHost: 'pc', orchestratorHost: 'vps', autoRunRemotePaths: { pc: '~/code/app' } }
    await repository.updateSwimLane(projectPath, 'idea', machines)

    await repository.activateWorkflow(projectPath, hotfixId)
    await repository.activateWorkflow(projectPath, 'default')

    const ideaLane = (await reopenedBoard(userDataPath, projectPath)).lanes.find((lane) => lane.id === 'idea')
    expect(ideaLane).toMatchObject(machines)
  })

  it("keeps the machines of a lane the other workflow doesn't have across a swap", async () => {
    const userDataPath = freshUserDataPath()
    const { repository, projectPath } = await seededRepository(userDataPath)
    const hotfix = await cloneAndSwitch(repository, projectPath, 'Hotfix')
    const hotfixId = hotfix.boards?.[projectPath].activeWorkflowId ?? ''
    await repository.deleteSwimLane(projectPath, workflowLaneId(hotfix, projectPath, 'Hotfix', 'idea'))
    await repository.activateWorkflow(projectPath, 'default')
    await repository.updateSwimLane(projectPath, 'idea', { autoRunHost: 'pc' })

    await repository.activateWorkflow(projectPath, hotfixId)
    await repository.activateWorkflow(projectPath, 'default')

    const ideaLane = (await reopenedBoard(userDataPath, projectPath)).lanes.find((lane) => lane.id === 'idea')
    expect(ideaLane?.autoRunHost).toBe('pc')
  })

  it('swaps workflows A → B → A without changing lanes or any ticket lane', async () => {
    const userDataPath = freshUserDataPath()
    const { repository, projectPath } = await seededRepository(userDataPath)
    await repository.updateSwimLane(projectPath, 'idea', { closesTicket: true })
    await repository.updateSwimLane(projectPath, 'prd', { stacksBelowPrevious: true })
    const laneRows = () => queryRows(userDataPath, 'SELECT * FROM swim_lanes WHERE project_path = ? ORDER BY id', [projectPath])
    const ticketLanes = () =>
      queryRows(userDataPath, 'SELECT id, lane_id, closed_at FROM tickets WHERE project_path = ? ORDER BY id', [projectPath])
    const defaultLanes = await laneRows()
    const ticketsBefore = await ticketLanes()
    expect(defaultLanes).toContainEqual(expect.objectContaining({ id: 'prd', stacks_below_previous: 1 }))

    const created = await cloneAndSwitch(repository, projectPath, 'Hotfix')
    const createdBoard = created.boards?.[projectPath]
    const hotfixId = createdBoard?.activeWorkflowId ?? ''
    expect(createdBoard?.workflows?.map((workflow) => workflow.name)).toEqual(['Development Workflow', 'Hotfix'])
    await expect(repository.cloneWorkflow(projectPath, ' hotfix ')).rejects.toThrow('already exists')
    await repository.updateSwimLane(projectPath, workflowLaneId(created, projectPath, 'Hotfix', 'prd'), { name: 'Spec', agentPrompt: 'Write the spec.' })
    await repository.deleteSwimLane(projectPath, workflowLaneId(created, projectPath, 'Hotfix', 'idea'))
    await repository.createSwimLane(projectPath, { id: 'triage', name: 'Triage', agentPrompt: '', agentFilePath: '' })
    const hotfixLanes = await laneRows()

    const backToDefault = await repository.activateWorkflow(projectPath, 'default')
    expect(await laneRows()).toEqual(defaultLanes)
    expect(backToDefault.boards?.[projectPath].activeWorkflowId).toBe('default')
    await repository.activateWorkflow(projectPath, hotfixId)
    expect(await laneRows()).toEqual(hotfixLanes)
    await repository.activateWorkflow(projectPath, 'default')
    expect(await laneRows()).toEqual(defaultLanes)
    expect(await ticketLanes()).toEqual(ticketsBefore)

    expect((await reopenedBoard(userDataPath, projectPath)).activeWorkflowId).toBe('default')
  })

  it('clones lanes pointing at the copied prompt files, leaving the source rows as they were', async () => {
    const userDataPath = freshUserDataPath()
    const { repository, projectPath } = await seededRepository(userDataPath)
    const sourceLanes = (await repository.getState()).boards?.[projectPath].lanes ?? []
    const copiedIdeaPaths = { agentFilePath: '/copy/Agent.md', orchestratorFilePath: '/copy/Orchestrator.md' }
    const copyPrompts = vi.fn(() => ({ idea: copiedIdeaPaths }))

    const cloned = await repository.cloneWorkflow(projectPath, 'Copy', copyPrompts)

    expect(copyPrompts).toHaveBeenCalledWith(expect.arrayContaining([expect.objectContaining({ id: 'idea' })]), 'Copy', expect.any(Map))
    expect(cloned.boards?.[projectPath].lanes).toEqual(sourceLanes)
    const cloneLanes = (await switchToNamed(repository, projectPath, 'Copy', cloned)).boards?.[projectPath].lanes ?? []
    expect(laneWithBaseId(cloneLanes, 'idea')).toMatchObject(copiedIdeaPaths)
    const otherCloneLanes = cloneLanes.filter((lane) => baseLaneId(lane.id) !== 'idea')
    const sourceSettings = sourceLanes.filter((lane) => lane.id !== 'idea').map(({ id: _id, ...settings }) => settings)
    expect(otherCloneLanes.map(({ id: _id, ...settings }) => settings)).toEqual(sourceSettings)
    expect((await repository.activateWorkflow(projectPath, 'default')).boards?.[projectPath].lanes).toEqual(sourceLanes)
  })

  it('adds no workflow when copying the prompts fails', async () => {
    const { repository, projectPath } = await seededRepository(freshUserDataPath())
    const failingCopy = () => {
      throw new Error('disk full')
    }

    await expect(repository.cloneWorkflow(projectPath, 'Copy', failingCopy)).rejects.toThrow('disk full')
    const workflowNames = (await repository.getState()).boards?.[projectPath].workflows?.map((workflow) => workflow.name)
    expect(workflowNames ?? []).not.toContain('Copy')
  })

  it.each([
    ['creates an empty', (repository: StateStorage, projectPath: string) => repository.createEmptyWorkflow(projectPath, 'Blank')],
    ['clones a', (repository: StateStorage, projectPath: string) => repository.cloneWorkflow(projectPath, 'Blank')]
  ])('%s workflow without switching the board, its lanes or any ticket', async (_action, addWorkflow) => {
    const userDataPath = freshUserDataPath()
    const { repository, projectPath } = await seededRepository(userDataPath)
    const laneRows = () => queryRows(userDataPath, 'SELECT * FROM swim_lanes WHERE project_path = ? ORDER BY id', [projectPath])
    const ticketLanes = () => queryRows(userDataPath, 'SELECT id, lane_id FROM tickets WHERE project_path = ? ORDER BY id', [projectPath])
    await repository.updateSwimLane(projectPath, 'idea', { name: 'Ideas' })
    const lanesBefore = await laneRows()
    const ticketsBefore = await ticketLanes()

    const addedBoard = (await addWorkflow(repository, projectPath)).boards?.[projectPath]

    expect(addedBoard?.activeWorkflowId).toBe('default')
    expect(addedBoard?.workflows?.find((workflow) => workflow.name === 'Blank')).toBeDefined()
    expect(await laneRows()).toEqual(lanesBefore)
    expect(await ticketLanes()).toEqual(ticketsBefore)
    expect((await reopenedBoard(userDataPath, projectPath)).activeWorkflowId).toBe('default')
  })

  it('creates an empty workflow with only the No status lane, and refuses a taken name', async () => {
    const userDataPath = freshUserDataPath()
    const { repository, projectPath } = await seededRepository(userDataPath)
    await repository.updateSwimLane(projectPath, 'unassigned', { agentPrompt: 'Triage it.' })

    const blankBoard = (await createAndSwitch(repository, projectPath, 'Blank')).boards?.[projectPath]

    expect(blankBoard?.lanes).toEqual([])
    expect(blankBoard?.unassignedLane?.agentPrompt).toBe('Triage it.')
    expect(blankBoard?.workflows?.find((workflow) => workflow.name === 'Blank')).toMatchObject({ lanes: [] })
    await expect(repository.createEmptyWorkflow(projectPath, ' blank ')).rejects.toThrow('already exists')
  })

  it('saves every lane create, update, reorder and delete into the active workflow, so a swap away and back keeps it', async () => {
    const userDataPath = freshUserDataPath()
    const { repository, projectPath } = await seededRepository(userDataPath)
    const blankId = (await createAndSwitch(repository, projectPath, 'Blank')).boards?.[projectPath]?.activeWorkflowId ?? ''
    await repository.activateWorkflow(projectPath, 'default')
    const storedLanes = async () => {
      const workflow = (await queryRows(userDataPath, "SELECT lanes_json FROM workflows WHERE id = 'default'"))[0]
      const laneRows = JSON.parse(String(workflow?.lanes_json)) as { id: string; name: string; position: number; is_unassigned: number }[]
      return laneRows
        .filter((row) => !row.is_unassigned)
        .sort((first, second) => first.position - second.position)
        .map((row) => [row.id, row.name])
    }

    await repository.createSwimLane(projectPath, { id: 'qa', name: 'QA', agentPrompt: '', agentFilePath: '' })
    await repository.updateSwimLane(projectPath, 'idea', { name: 'Ideas' })
    await repository.reorderSwimLanes(projectPath, ['qa', 'idea', 'prd'])
    await repository.deleteSwimLane(projectPath, 'prd')
    expect(await storedLanes()).toEqual([['qa', 'QA'], ['idea', 'Ideas']])

    await repository.activateWorkflow(projectPath, blankId)
    await repository.activateWorkflow(projectPath, 'default')
    const lanes = (await reopenedBoard(userDataPath, projectPath)).lanes
    expect(lanes.map((lane) => [lane.id, lane.name])).toEqual([['qa', 'QA'], ['idea', 'Ideas']])
    expect((await repository.workflowSummaries(projectPath))[0]).not.toHaveProperty('unsaved')
  })

  it('saves lanes changed through a whole-state save into the active workflow', async () => {
    const userDataPath = freshUserDataPath()
    const { repository, projectPath } = await seededRepository(userDataPath)
    const blankId = (await createAndSwitch(repository, projectPath, 'Blank')).boards?.[projectPath]?.activeWorkflowId ?? ''
    const state = await repository.activateWorkflow(projectPath, 'default')
    const board = state.boards![projectPath]
    const renamedLanes = board.lanes.map((lane) => (lane.id === 'idea' ? { ...lane, name: 'Ideas' } : lane))

    await repository.saveState({ ...state, boards: { ...state.boards, [projectPath]: { ...board, lanes: renamedLanes } } })
    await repository.activateWorkflow(projectPath, blankId)
    await repository.activateWorkflow(projectPath, 'default')

    expect((await reopenedBoard(userDataPath, projectPath)).lanes.find((lane) => lane.id === 'idea')?.name).toBe('Ideas')
  })

  it('saves lanes an outside writer changed when the board swaps away', async () => {
    const userDataPath = freshUserDataPath()
    const { repository, projectPath } = await seededRepository(userDataPath)
    const blankId = (await createAndSwitch(repository, projectPath, 'Blank')).boards?.[projectPath]?.activeWorkflowId ?? ''
    await repository.activateWorkflow(projectPath, 'default')
    await queryRows(userDataPath, "UPDATE swim_lanes SET name = 'Ideas' WHERE id = 'idea'")

    await repository.activateWorkflow(projectPath, blankId)
    await repository.activateWorkflow(projectPath, 'default')

    expect((await reopenedBoard(userDataPath, projectPath)).lanes.find((lane) => lane.id === 'idea')?.name).toBe('Ideas')
  })

  it.skipIf(usesApi)('saves lane edits left unsaved before auto-save into the active workflow once, on upgrade', async () => {
    const userDataPath = freshUserDataPath()
    const { repository, projectPath } = await seededRepository(userDataPath)
    const blankId = (await createAndSwitch(repository, projectPath, 'Blank')).boards?.[projectPath]?.activeWorkflowId ?? ''
    await repository.activateWorkflow(projectPath, 'default')
    const olderApp = new DatabaseSync(path.join(userDataPath, DATABASE_FILE_NAME))
    olderApp.exec("UPDATE swim_lanes SET name = 'Ideas' WHERE id = 'idea'")
    olderApp.exec('UPDATE schema_meta SET version = 11')
    olderApp.close()

    const upgraded = openStorage(userDataPath)
    const database = new DatabaseSync(path.join(userDataPath, DATABASE_FILE_NAME))
    const storedJson = database.prepare("SELECT lanes_json FROM workflows WHERE id = 'default'").get()?.lanes_json
    database.close()
    expect(String(storedJson)).toContain('"Ideas"')
    await upgraded.activateWorkflow(projectPath, blankId)
    await upgraded.activateWorkflow(projectPath, 'default')
    expect((await reopenedBoard(userDataPath, projectPath)).lanes.find((lane) => lane.id === 'idea')?.name).toBe('Ideas')
  })

  it('clones the live lanes into a new workflow, and the source keeps them too', async () => {
    const userDataPath = freshUserDataPath()
    const { repository, projectPath } = await seededRepository(userDataPath)
    await repository.updateSwimLane(projectPath, 'idea', { name: 'Ideas', nextLaneId: 'prd' })

    const cloned = await cloneAndSwitch(repository, projectPath, 'Copy')
    const cloneId = cloned.boards?.[projectPath]?.activeWorkflowId ?? ''
    const cloneIdeaId = workflowLaneId(cloned, projectPath, 'Copy', 'idea')
    const cloneIdea = (await reopenedBoard(userDataPath, projectPath)).lanes.find((lane) => lane.id === cloneIdeaId)
    expect(cloneIdea).toMatchObject({ name: 'Ideas', nextLaneId: workflowLaneId(cloned, projectPath, 'Copy', 'prd') })

    await repository.updateSwimLane(projectPath, cloneIdeaId, { name: 'Clone ideas' })
    await repository.activateWorkflow(projectPath, 'default')
    expect((await reopenedBoard(userDataPath, projectPath)).lanes.find((lane) => lane.id === 'idea')?.name).toBe('Ideas')
    await repository.activateWorkflow(projectPath, cloneId)
    expect((await reopenedBoard(userDataPath, projectPath)).lanes.find((lane) => lane.id === cloneIdeaId)?.name).toBe('Clone ideas')
  })

  describe('lane ids of a clone (#471)', () => {
    const PRD_RULES = [
      { rule: 'move to idea, unless in-dev is red', laneId: 'idea' },
      { rule: 'dropped', laneId: 'gone' },
      { rule: 'park it', laneId: UNASSIGNED_LANE_ID }
    ]
    const clonedBoard = async () => {
      const userDataPath = freshUserDataPath()
      const { repository, projectPath } = await seededRepository(userDataPath)
      await repository.createSwimLane(projectPath, { id: 'in-dev', name: 'In Dev', agentPrompt: '', agentFilePath: '' })
      await repository.createSwimLane(projectPath, { id: 'in-production', name: 'In Production', agentPrompt: '', agentFilePath: '', closesTicket: true })
      const prompts = { agentPrompt: 'Use --to in-dev, not in-development.', orchestratorPrompt: 'Watch the prd lane.', currentAgentOrchestratorPrompt: "lane_id = 'idea'" }
      await repository.updateSwimLane(projectPath, 'prd', { ...prompts, nextLaneId: 'in-dev', nextLaneRules: PRD_RULES })
      await repository.updateSwimLane(projectPath, 'idea', { nextLaneId: 'gone' })
      const source = (await repository.getState()).boards![projectPath]
      const cloned = await repository.cloneWorkflow(projectPath, 'Copy')
      const copied = (baseId: string) => workflowLaneId(cloned, projectPath, 'Copy', baseId)
      return { userDataPath, repository, projectPath, source, cloned, copied }
    }

    it('gives every lane its own id and points Next Lane, rules and prompts at the clone', async () => {
      const { repository, projectPath, source, cloned, copied } = await clonedBoard()
      const suffix = copied('in-dev').slice('in-dev'.length)
      expect(suffix).toMatch(/^--[0-9a-f]{8}$/)
      expect(cloned.boards![projectPath].workflows!.find(({ name }) => name === 'Copy')!.lanes.map(({ id }) => id)).toEqual(
        source.lanes.map(({ id }) => `${id}${suffix}`)
      )
      expect(cloned.boards![projectPath].lanes).toEqual(source.lanes)

      const board = (await switchToNamed(repository, projectPath, 'Copy', cloned)).boards![projectPath]
      expect(board.tickets).toEqual(source.tickets)
      expect(board.tickets.filter(({ laneId }) => board.lanes.some(({ id }) => id === laneId))).toEqual([])
      expect(board.lanes.find(({ id }) => id === copied('idea'))?.nextLaneId).toBeUndefined()
      expect(board.lanes.find(({ id }) => id === copied('prd'))).toMatchObject({
        name: 'PRD',
        agentPrompt: `Use --to ${copied('in-dev')}, not in-development.`,
        orchestratorPrompt: `Watch the ${copied('prd')} lane.`,
        currentAgentOrchestratorPrompt: `lane_id = '${copied('idea')}'`,
        nextLaneId: copied('in-dev'),
        nextLaneRules: [
          { rule: `move to ${copied('idea')}, unless ${copied('in-dev')} is red`, laneId: copied('idea') },
          { rule: 'park it', laneId: UNASSIGNED_LANE_ID }
        ]
      })
      const restored = (await repository.activateWorkflow(projectPath, 'default')).boards![projectPath]
      expect(restored.lanes).toEqual(source.lanes)
      expect(restored.tickets).toEqual(source.tickets)
    })

    it('gives a clone of a clone new ids, and a lane with a taken base id a random one', async () => {
      const { repository, projectPath, cloned, copied } = await clonedBoard()
      await switchToNamed(repository, projectPath, 'Copy', cloned)
      await repository.createSwimLane(projectPath, { id: 'idea', name: 'Second idea', agentPrompt: '', agentFilePath: '' })
      const again = await repository.cloneWorkflow(projectPath, 'Copy of copy')
      const copyIds = again.boards![projectPath].workflows!.find(({ name }) => name === 'Copy of copy')!.lanes.map(({ id }) => id)
      const usedIds = [...again.boards![projectPath].lanes.map(({ id }) => id), 'prd', 'in-dev', 'in-production']
      expect(copyIds.filter((id) => usedIds.includes(id))).toEqual([])
      expect(copyIds[0]).toMatch(/^idea--[0-9a-f]{8}$/)
      expect(copyIds[0]).not.toBe(copied('idea'))
      expect(copyIds.at(-1)).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-/)
    })

    it('hands the prompt copier the new ids it saves', async () => {
      const { repository, projectPath } = await seededRepository(freshUserDataPath())
      let sentIds: LaneIdMap = new Map()
      const cloned = await repository.cloneWorkflow(projectPath, 'Copy', (_lanes, _name, clonedIds) => {
        sentIds = clonedIds
        return {}
      })
      const savedIds = ['idea', 'prd'].map((baseId): [string, string] => [baseId, workflowLaneId(cloned, projectPath, 'Copy', baseId)])
      expect([...sentIds]).toEqual(savedIds)
    })

    it('releases a ticket into its own workflow while another one is on the board', async () => {
      const { userDataPath, repository, projectPath, source, copied } = await clonedBoard()
      const [{ id: shippedId }] = source.tickets
      await repository.updateTicket(shippedId, { laneId: copied('in-dev') })
      expect((await repository.getState()).boards![projectPath].activeWorkflowId).toBe('default')
      await repository.moveReleasedTickets(projectPath, [shippedId], '1.2.0')
      const shipped = (await reopenedBoard(userDataPath, projectPath)).tickets.find(({ id }) => id === shippedId)
      expect(shipped).toMatchObject({ laneId: copied('in-production'), version: '1.2.0' })
    })

    it("accepts a wait with the clone's own default hold lane", async () => {
      const { repository, projectPath, source } = await clonedBoard()
      await repository.createSwimLane(projectPath, { id: 'in-development', name: 'In Development', agentPrompt: '', agentFilePath: '' })
      const cloned = await cloneAndSwitch(repository, projectPath, 'With hold lane')
      const [awaited] = source.tickets
      const laneId = workflowLaneId(cloned, projectPath, 'With hold lane', 'idea')
      const waitingTicket = await repository.createTicket(projectPath, { id: 'waiting', laneId, title: 'Wait', description: '', createdAt: '2026-01-03T00:00:00.000Z' })
      await repository.updateTicket(waitingTicket.id, { waitsFor: [awaited.number] })
      const saved = (await repository.getState()).boards![projectPath].tickets.find(({ id }) => id === 'waiting')
      expect(saved?.waitsFor).toEqual([awaited.number])
    })
  })

  it('moves a ticket into another workflow’s lane, changing its lane id and clearing its used next lane', async () => {
    const userDataPath = freshUserDataPath()
    const { repository, projectPath } = await seededRepository(userDataPath)
    await cloneAndSwitch(repository, projectPath, 'Ops')
    await repository.createSwimLane(projectPath, { id: 'ops-queue', name: 'Ops queue', agentPrompt: '', agentFilePath: '' })
    await repository.activateWorkflow(projectPath, 'default')
    const before = (await reopenedBoard(userDataPath, projectPath)).tickets[0]

    await repository.updateTicket(before.id, { laneId: 'ops-queue' })
    const after = (await reopenedBoard(userDataPath, projectPath)).tickets.find((ticket) => ticket.id === before.id)
    const { laneId: _laneBefore, updatedAt: _updatedBefore, laneVisits: _visitsBefore, ...restBefore } = before
    const { laneId, updatedAt: _updatedAfter, laneVisits: _visitsAfter, ...restAfter } = after!
    expect(laneId).toBe('ops-queue')
    expect(restAfter).toEqual({ ...restBefore, moveToLaneId: undefined })
    expect((await reopenedBoard(userDataPath, projectPath)).workflows?.find((workflow) => workflow.name === 'Ops')?.lanes).toContainEqual({
      id: 'ops-queue',
      name: 'Ops queue'
    })
  })

  describe('deleteWorkflow', () => {
    const opsBoard = async (userDataPath: string) => {
      const { repository, projectPath } = await seededRepository(userDataPath)
      const clonedState = await cloneAndSwitch(repository, projectPath, 'Ops')
      const opsId = clonedState.boards?.[projectPath]?.activeWorkflowId ?? ''
      await repository.createSwimLane(projectPath, { id: 'ops-queue', name: 'Ops queue', agentPrompt: '', agentFilePath: '' })
      await repository.createTicket(projectPath, { id: 'ops-ticket', laneId: 'ops-queue', title: 'Ops', description: '', createdAt: '2026-01-03T00:00:00.000Z' })
      await repository.createTicket(projectPath, { id: 'idea-ticket', laneId: 'ops-queue', title: 'Idea', description: '', createdAt: '2026-01-03T00:00:00.000Z' })
      await repository.updateTicket('idea-ticket', { laneId: 'idea' })
      return { repository, projectPath, opsId }
    }

    const ticketLaneOf = async (userDataPath: string, projectPath: string, ticketId: string) =>
      (await reopenedBoard(userDataPath, projectPath)).tickets.find((ticket) => ticket.id === ticketId)?.laneId

    const workflowIdsOf = async (userDataPath: string, projectPath: string) =>
      (await reopenedBoard(userDataPath, projectPath)).workflows?.map((workflow) => workflow.id)

    it('refuses an unknown id and the last workflow', async () => {
      const userDataPath = freshUserDataPath()
      const { repository, projectPath, opsId } = await opsBoard(userDataPath)

      await expect(repository.deleteWorkflow(projectPath, 'ghost')).rejects.toThrow('Workflow ghost does not exist.')
      await repository.deleteWorkflow(projectPath, 'default')
      await expect(repository.deleteWorkflow(projectPath, opsId)).rejects.toThrow('A board needs at least one workflow.')
      expect(await workflowIdsOf(userDataPath, projectPath)).toEqual([opsId])
    })

    it('keeps Development Workflow deleted after reopening, cloning and switching', async () => {
      const userDataPath = freshUserDataPath()
      const { repository, projectPath, opsId } = await opsBoard(userDataPath)
      await repository.deleteWorkflow(projectPath, 'default')

      const reopened = openStorage(userDataPath)
      const cloned = await cloneAndSwitch(reopened, projectPath, 'Copy')
      const copyId = workflowIdNamed(cloned, projectPath, 'Copy')
      await reopened.activateWorkflow(projectPath, opsId)

      expect(await workflowIdsOf(userDataPath, projectPath)).toEqual([opsId, copyId])
    })

    it('switches to the starred workflow when the active one is deleted', async () => {
      const userDataPath = freshUserDataPath()
      const { repository, projectPath, opsId } = await opsBoard(userDataPath)
      const copyId = workflowIdNamed(await repository.cloneWorkflow(projectPath, 'Copy'), projectPath, 'Copy')
      await repository.setDefaultWorkflow(projectPath, copyId)

      const board = (await repository.deleteWorkflow(projectPath, opsId)).boards?.[projectPath]

      expect(board?.activeWorkflowId).toBe(copyId)
      expect(board?.lanes.map((lane) => baseLaneId(lane.id))).toContain('ops-queue')
    })

    it('switches to the first remaining workflow when the active one is also the starred one', async () => {
      const userDataPath = freshUserDataPath()
      const { repository, projectPath, opsId } = await opsBoard(userDataPath)
      await repository.cloneWorkflow(projectPath, 'Copy')
      await repository.activateWorkflow(projectPath, 'default')
      await repository.setDefaultWorkflow(projectPath, 'default')

      const board = (await repository.deleteWorkflow(projectPath, 'default')).boards?.[projectPath]

      expect(board?.activeWorkflowId).toBe(opsId)
      expect(board?.defaultWorkflowId).toBeUndefined()
    })

    it('sets and clears the default workflow, refusing an unknown id', async () => {
      const userDataPath = freshUserDataPath()
      const { repository, projectPath, opsId } = await opsBoard(userDataPath)

      expect((await repository.setDefaultWorkflow(projectPath, opsId)).boards?.[projectPath].defaultWorkflowId).toBe(opsId)
      expect((await reopenedBoard(userDataPath, projectPath)).defaultWorkflowId).toBe(opsId)
      await expect(repository.setDefaultWorkflow(projectPath, 'ghost')).rejects.toThrow('Workflow ghost does not exist.')
      expect((await reopenedBoard(userDataPath, projectPath)).defaultWorkflowId).toBe(opsId)

      await repository.setDefaultWorkflow(projectPath, null)
      expect((await reopenedBoard(userDataPath, projectPath)).defaultWorkflowId).toBeUndefined()
    })

    it('stores global rules per kind on the project and reads them back after reopening', async () => {
      const userDataPath = freshUserDataPath()
      const { repository, projectPath } = await opsBoard(userDataPath)

      await repository.setGlobalRules(projectPath, 'agent', ['Log DB queries.'])
      const board = (await repository.setGlobalRules(projectPath, 'orchestrator', ['Close finished tabs.'])).boards?.[projectPath]

      expect(board?.globalAgentRules).toEqual(['Log DB queries.'])
      expect(board?.globalOrchestratorRules).toEqual(['Close finished tabs.'])
      const reopened = await reopenedBoard(userDataPath, projectPath)
      expect(reopened.globalAgentRules).toEqual(['Log DB queries.'])
      expect(reopened.globalOrchestratorRules).toEqual(['Close finished tabs.'])
    })

    it('stores cleaned standing answers on one board without global rules and keeps them across workflow switches (#356)', async () => {
      const userDataPath = freshUserDataPath()
      const { repository, projectPath } = await opsBoard(userDataPath)
      const boardsBefore = (await repository.getState()).boards!

      await repository.setStandingAnswers(projectPath, ['Delete merged\n- branches: yes', '  ', 'File tickets: yes'])
      await repository.activateWorkflow(projectPath, 'default')

      const reopened = await reopenedBoard(userDataPath, projectPath)
      expect(reopened.activeWorkflowId).toBe('default')
      expect(reopened.standingAnswers).toEqual(['Delete merged - branches: yes', 'File tickets: yes'])
      expect(reopened.globalAgentRules).toEqual([])
      const otherPaths = Object.keys(boardsBefore).filter((boardPath) => boardPath !== projectPath)
      for (const otherPath of otherPaths) expect(await reopenedBoard(userDataPath, otherPath)).toEqual(boardsBefore[otherPath])
    })

    it('stores variables on a board with no rules or standing answers, and refuses invalid ones (#397)', async () => {
      const userDataPath = freshUserDataPath()
      const { repository, projectPath } = await opsBoard(userDataPath)

      await repository.setVariables(projectPath, [{ key: ' A ', value: 'Apple\npie' }, { key: 'b_1', value: '{{A}} <&>' }])

      const savedVariables = [{ key: 'A', value: 'Apple pie' }, { key: 'b_1', value: '{{A}} <&>' }]
      const reopened = await reopenedBoard(userDataPath, projectPath)
      expect(reopened.variables).toEqual(savedVariables)
      expect(reopened.standingAnswers).toEqual([])
      const refusedLists = [
        [{ key: 'a-b', value: 'x' }],
        [{ key: 'A', value: 'x' }, { key: 'a', value: 'y' }],
        [{ key: 'A', value: ' ' }]
      ]
      for (const refused of refusedLists) {
        await expect((async () => repository.setVariables(projectPath, refused))()).rejects.toThrow()
      }
      expect((await reopenedBoard(userDataPath, projectPath)).variables).toEqual(savedVariables)
    })

    it('stores the Lead orchestrator prompt on the project and reads it back after reopening (#254)', async () => {
      const userDataPath = freshUserDataPath()
      const { repository, projectPath } = await opsBoard(userDataPath)

      const board = (await repository.setLeadOrchestratorPrompt(projectPath, '- Watch every lane.')).boards?.[projectPath]

      expect(board?.leadOrchestratorPrompt).toBe('- Watch every lane.')
      expect((await reopenedBoard(userDataPath, projectPath)).leadOrchestratorPrompt).toBe('- Watch every lane.')
    })

    it.skipIf(usesApi)('adds the Lead orchestrator settings to an older database with lane defaults, then saves them per board', async () => {
      const userDataPath = freshUserDataPath()
      const { projectPath } = await opsBoard(userDataPath)
      const leadColumns = ['file_path', 'poll_minutes', 'poll_active', 'agent_id', 'model']
      const olderDatabase = new DatabaseSync(path.join(userDataPath, DATABASE_FILE_NAME))
      for (const column of leadColumns) olderDatabase.exec(`ALTER TABLE projects DROP COLUMN lead_orchestrator_${column}`)
      olderDatabase.close()

      const migrated = await reopenedBoard(userDataPath, projectPath)
      expect(migrated.leadOrchestratorPrompt).toBeUndefined()
      expect(migrated.leadOrchestratorSettings).toEqual({
        orchestratorFilePath: '',
        orchestratorPollMinutes: 2,
        orchestratorPollActive: true,
        orchestratorAgentId: undefined,
        orchestratorModel: undefined
      })

      const saved = {
        orchestratorFilePath: 'docs/lead.md',
        orchestratorPollMinutes: 15,
        orchestratorPollActive: false,
        orchestratorAgentId: 'codex',
        orchestratorModel: 'gpt-5'
      }
      const repository = openStorage(userDataPath)
      const boardsBefore = (await repository.getState()).boards!
      await repository.updateLeadOrchestratorSettings(projectPath, saved)
      expect((await reopenedBoard(userDataPath, projectPath)).leadOrchestratorSettings).toEqual(saved)
      for (const otherPath of Object.keys(boardsBefore).filter((boardPath) => boardPath !== projectPath)) {
        expect(await reopenedBoard(userDataPath, otherPath)).toEqual(boardsBefore[otherPath])
      }

      await repository.updateLeadOrchestratorSettings(projectPath, { orchestratorAgentId: '', orchestratorModel: '' })
      expect((await reopenedBoard(userDataPath, projectPath)).leadOrchestratorSettings).toEqual({
        ...saved,
        orchestratorAgentId: undefined,
        orchestratorModel: undefined
      })
    })

    it('keeps the default across workflow switches', async () => {
      const userDataPath = freshUserDataPath()
      const { repository, projectPath, opsId } = await opsBoard(userDataPath)
      await repository.setDefaultWorkflow(projectPath, 'default')

      const switched = (await repository.activateWorkflow(projectPath, opsId)).boards?.[projectPath]

      expect(switched?.activeWorkflowId).toBe(opsId)
      expect(switched?.defaultWorkflowId).toBe('default')
    })

    it('clears the default when its workflow is deleted', async () => {
      const userDataPath = freshUserDataPath()
      const { repository, projectPath, opsId } = await opsBoard(userDataPath)
      await repository.setDefaultWorkflow(projectPath, opsId)

      await repository.deleteWorkflow(projectPath, opsId)

      const [project] = await queryRows(userDataPath, 'SELECT default_workflow_id FROM projects WHERE path = ?', [projectPath])
      expect(project.default_workflow_id).toBeNull()
    })

    it('reads a default pointing at a missing workflow as none', async () => {
      const userDataPath = freshUserDataPath()
      const { projectPath } = await opsBoard(userDataPath)
      await queryRows(userDataPath, "UPDATE projects SET default_workflow_id = 'ghost' WHERE path = ?", [projectPath])

      expect((await reopenedBoard(userDataPath, projectPath)).defaultWorkflowId).toBeUndefined()
    })

    it('deletes an inactive workflow without touching the live lanes', async () => {
      const userDataPath = freshUserDataPath()
      const { repository, projectPath, opsId } = await opsBoard(userDataPath)
      await repository.activateWorkflow(projectPath, 'default')
      const lanesBefore = (await reopenedBoard(userDataPath, projectPath)).lanes

      const deleted = await repository.deleteWorkflow(projectPath, opsId)

      const board = deleted.boards?.[projectPath]
      expect(board?.workflows?.map((workflow) => workflow.id)).toEqual(['default'])
      expect(board?.activeWorkflowId).toBe('default')
      expect((await reopenedBoard(userDataPath, projectPath)).lanes).toEqual(lanesBefore)
      expect(await ticketLaneOf(userDataPath, projectPath, 'ops-ticket')).toBe('unassigned')
    })

    it('falls back to the default workflow when the active one is deleted, moving only orphaned tickets', async () => {
      const userDataPath = freshUserDataPath()
      const { repository, projectPath, opsId } = await opsBoard(userDataPath)
      await queryRows(userDataPath, "UPDATE tickets SET closed_at = '2026-01-04T00:00:00.000Z' WHERE id = 'ops-ticket'")
      const [defaultRow] = await queryRows(userDataPath, "SELECT lanes_json FROM workflows WHERE id = 'default'")
      const defaultLanes: { id: string }[] = JSON.parse(String(defaultRow.lanes_json))
      const defaultLaneIds = defaultLanes.map((lane) => lane.id)

      const deleted = await repository.deleteWorkflow(projectPath, opsId)

      expect(deleted.boards?.[projectPath]?.activeWorkflowId).toBe('default')
      const liveLaneRows = await queryRows(userDataPath, 'SELECT id FROM swim_lanes WHERE project_path = ?', [projectPath])
      expect(liveLaneRows.map((row) => row.id).sort()).toEqual([...defaultLaneIds].sort())
      const [opsTicket] = await queryRows(userDataPath, "SELECT lane_id, closed_at FROM tickets WHERE id = 'ops-ticket'")
      expect(opsTicket).toEqual({ lane_id: 'unassigned', closed_at: null })
      expect(await ticketLaneOf(userDataPath, projectPath, 'idea-ticket')).toBe('idea')
    })

    it('keeps tickets whose lane another workflow still has', async () => {
      const userDataPath = freshUserDataPath()
      const { repository, projectPath, opsId } = await opsBoard(userDataPath)
      await copySharingLaneIds(repository, projectPath, opsId)

      await repository.deleteWorkflow(projectPath, opsId)

      expect(await ticketLaneOf(userDataPath, projectPath, 'ops-ticket')).toBe('ops-queue')
    })
  })

  describe('workflow lock', () => {
    const LOCKED_MESSAGE = '"Development Workflow" is locked. Unlock it in Settings → Workflows first.'
    const noPromptFiles = memoryPromptFiles(new Map())
    const lockedBoard = async () => {
      const userDataPath = freshUserDataPath()
      const { repository, projectPath } = await seededRepository(userDataPath)
      await repository.setWorkflowLocked(projectPath, 'default', true)
      return { userDataPath, repository, projectPath, lanesBefore: (await reopenedBoard(userDataPath, projectPath)).lanes }
    }
    const isLocked = (state: Phase999State, projectPath: string, workflowId: string) =>
      Boolean(state.boards?.[projectPath].workflows?.find((workflow) => workflow.id === workflowId)?.locked)

    it('survives reopening and unlocks again', async () => {
      const { userDataPath, repository, projectPath } = await lockedBoard()
      expect(isLocked(await openStorage(userDataPath).getState(), projectPath, 'default')).toBe(true)
      expect(isLocked(await repository.setWorkflowLocked(projectPath, 'default', false), projectPath, 'default')).toBe(false)
      await expect(repository.setWorkflowLocked(projectPath, 'ghost', true)).rejects.toThrow('Workflow ghost does not exist.')
    })

    it.skipIf(usesApi)('adds the column to an older database with every workflow unlocked', async () => {
      const userDataPath = freshUserDataPath()
      const { repository, projectPath } = await seededRepository(userDataPath)
      await cloneAndSwitch(repository, projectPath, 'Ops')
      const olderDatabase = new DatabaseSync(path.join(userDataPath, DATABASE_FILE_NAME))
      olderDatabase.exec('ALTER TABLE workflows DROP COLUMN locked')
      olderDatabase.close()

      const workflows = (await reopenedBoard(userDataPath, projectPath)).workflows ?? []
      expect(workflows.map((workflow) => Boolean(workflow.locked))).toEqual([false, false])
    })

    type LockedWrite = (repository: StateStorage, projectPath: string) => Promise<unknown>
    const refusedWrites: [string, LockedWrite][] = [
      ['renameWorkflow', (repository, projectPath) => repository.renameWorkflow(projectPath, 'default', 'New name')],
      ['createSwimLane', (repository, projectPath) => repository.createSwimLane(projectPath, { id: 'qa', name: 'QA', agentPrompt: '', agentFilePath: '' })],
      ['updateSwimLane', (repository, projectPath) => repository.updateSwimLane(projectPath, 'prd', { name: 'Spec' })],
      ['updateWorkflowLane', (repository, projectPath) => repository.updateWorkflowLane(projectPath, 'default', 'prd', { name: 'Spec' })],
      ['reorderSwimLanes', (repository, projectPath) => repository.reorderSwimLanes(projectPath, ['prd', 'idea'])],
      ['deleteSwimLane', (repository, projectPath) => repository.deleteSwimLane(projectPath, 'prd')],
      ['addLaneFromStore', (repository, projectPath) => repository.addLaneFromStore(projectPath, 'entry', noPromptFiles)],
      ['forceLaneUpdate', (repository, projectPath) => repository.forceLaneUpdate(projectPath, 'prd', noPromptFiles)],
      ['forceWorkflowUpdate', (repository, projectPath) => repository.forceWorkflowUpdate(projectPath, 'default', noPromptFiles)],
      ['restoreWorkflowStoreVersion', (repository, projectPath) => repository.restoreWorkflowStoreVersion(projectPath, 'default', 'v1', noPromptFiles)]
    ]
    it.each(refusedWrites)('refuses %s and leaves the lanes alone', async (_name, write) => {
      const { userDataPath, repository, projectPath, lanesBefore } = await lockedBoard()
      await expect(write(repository, projectPath)).rejects.toThrow(LOCKED_MESSAGE)
      expect((await reopenedBoard(userDataPath, projectPath)).lanes).toEqual(lanesBefore)
    })

    it('refuses to delete a locked workflow while others remain', async () => {
      const { repository, projectPath } = await lockedBoard()
      await repository.cloneWorkflow(projectPath, 'Ops')
      await expect(repository.deleteWorkflow(projectPath, 'default')).rejects.toThrow(LOCKED_MESSAGE)
    })

    it('refuses text saved into a locked workflow that is off the board, and allows the active one', async () => {
      const { repository, projectPath } = await lockedBoard()
      const cloned = await cloneAndSwitch(repository, projectPath, 'Ops')
      const opsPrdId = workflowLaneId(cloned, projectPath, 'Ops', 'prd')
      await expect(repository.updateWorkflowLane(projectPath, 'default', 'prd', { agentPrompt: 'typed' })).rejects.toThrow(LOCKED_MESSAGE)
      expect((await repository.updateSwimLane(projectPath, opsPrdId, { agentPrompt: 'typed' }))?.agentPrompt).toBe('typed')
    })

    it('keeps switching, starring, cloning and publishing open, with the clone unlocked', async () => {
      const { repository, projectPath } = await lockedBoard()
      const cloned = await repository.cloneWorkflow(projectPath, 'Ops')
      const opsId = workflowIdNamed(cloned, projectPath, 'Ops')
      expect(isLocked(cloned, projectPath, opsId)).toBe(false)
      const created = await repository.createEmptyWorkflow(projectPath, 'Empty')
      expect(isLocked(created, projectPath, workflowIdNamed(created, projectPath, 'Empty'))).toBe(false)
      expect((await repository.setDefaultWorkflow(projectPath, 'default')).boards?.[projectPath].defaultWorkflowId).toBe('default')
      await repository.publishLane(projectPath, 'prd', noPromptFiles)
      const published = await repository.publishWorkflow(projectPath, 'default', noPromptFiles)
      expect(published.boards?.[projectPath].workflows?.[0].storeEntryId).toBeTruthy()
      await repository.activateWorkflow(projectPath, opsId)
      expect((await repository.activateWorkflow(projectPath, 'default')).boards?.[projectPath].activeWorkflowId).toBe('default')
    })

    it('creates, moves, edits and deletes tickets on a locked board', async () => {
      const { userDataPath, repository, projectPath } = await lockedBoard()
      await repository.createTicket(projectPath, { id: 'ticket-c', laneId: 'idea', title: 'C', description: '', createdAt: '2026-01-03T00:00:00.000Z' })
      await repository.updateTicket('ticket-c', { laneId: 'prd', title: 'Moved' })
      await repository.deleteTicket('ticket-a')
      const tickets = (await reopenedBoard(userDataPath, projectPath)).tickets
      expect(tickets.find((ticket) => ticket.id === 'ticket-c')).toMatchObject({ laneId: 'prd', title: 'Moved' })
      expect(tickets.map((ticket) => ticket.id)).not.toContain('ticket-a')
    })

    it('saves tickets from a whole-state save and drops its lane changes', async () => {
      const { userDataPath, repository, projectPath, lanesBefore } = await lockedBoard()
      const state = await repository.getState()
      const board = state.boards![projectPath]
      const editedBoard = {
        ...board,
        lanes: board.lanes.slice(1).map((lane) => ({ ...lane, name: 'Renamed' })),
        tickets: board.tickets.map((ticket) => ({ ...ticket, title: 'Edited' }))
      }
      await repository.saveState({ ...state, boards: { ...state.boards, [projectPath]: editedBoard } })

      const reopened = await reopenedBoard(userDataPath, projectPath)
      expect(reopened.lanes).toEqual(lanesBefore)
      expect(new Set(reopened.tickets.map((ticket) => ticket.title))).toEqual(new Set(['Edited']))
    })
  })

  it.skipIf(usesApi)('renames a legacy built-in "Default" workflow once on upgrade unless the new name is taken', async () => {
    const userDataPath = freshUserDataPath()
    const { repository, projectPath } = await seededRepository(userDataPath)
    const created = await cloneAndSwitch(repository, projectPath, 'Hotfix')
    const hotfixId = created.boards?.[projectPath]?.activeWorkflowId ?? ''
    const database = new DatabaseSync(path.join(userDataPath, DATABASE_FILE_NAME))
    const renameWorkflow = (workflowId: string, name: string) =>
      database.prepare('UPDATE workflows SET name = ? WHERE project_path = ? AND id = ?').run(name, projectPath, workflowId)
    const downgradeToLegacySchema = () => database.prepare('UPDATE schema_meta SET version = 9').run()
    const workflowNames = async () => (await reopenedBoard(userDataPath, projectPath)).workflows?.map((workflow) => workflow.name)

    renameWorkflow('default', 'Default')
    downgradeToLegacySchema()
    expect(await workflowNames()).toEqual(['Development Workflow', 'Hotfix'])

    renameWorkflow('default', 'Default')
    expect(await workflowNames()).toEqual(['Default', 'Hotfix'])

    renameWorkflow(hotfixId, 'Development Workflow')
    downgradeToLegacySchema()
    expect(await workflowNames()).toEqual(['Default', 'Development Workflow'])
    database.close()
  })

  it.skipIf(usesApi)('turns a ticket Next Lane into a single unconditional rule once on upgrade, leaving existing rules alone', async () => {
    const userDataPath = freshUserDataPath()
    const { projectPath } = await seededRepository(userDataPath)
    const existingRules = [{ rule: 'it is a bug', laneId: 'idea' }]
    const database = new DatabaseSync(path.join(userDataPath, DATABASE_FILE_NAME))
    database.prepare('UPDATE tickets SET next_lane_rules_json = ? WHERE id = ?').run(JSON.stringify(existingRules), 'ticket-a')
    database.prepare("UPDATE tickets SET move_to_lane_id = 'prd' WHERE id = 'ticket-b'").run()
    database.prepare('UPDATE schema_meta SET version = 10').run()
    database.close()

    const ticketsById = new Map((await reopenedBoard(userDataPath, projectPath)).tickets.map((ticket) => [ticket.id, ticket]))

    expect(ticketsById.get('ticket-b')).toMatchObject({ moveToLaneId: undefined, nextLaneRules: [{ rule: '', laneId: 'prd' }] })
    expect(ticketsById.get('ticket-a')).toMatchObject({ moveToLaneId: 'prd', nextLaneRules: existingRules })
  })

  describe('renameWorkflow', () => {
    const opsBoard = async (userDataPath: string) => {
      const { repository, projectPath } = await seededRepository(userDataPath)
      const clonedState = await cloneAndSwitch(repository, projectPath, 'ops flow')
      const opsId = clonedState.boards?.[projectPath]?.activeWorkflowId ?? ''
      return { repository, projectPath, opsId }
    }

    const workflowNamed = (state: Phase999State, projectPath: string, workflowId: string) =>
      state.boards?.[projectPath]?.workflows?.find((workflow) => workflow.id === workflowId)

    it('renames in place, trimmed, and survives a reopen', async () => {
      const userDataPath = freshUserDataPath()
      const { repository, projectPath, opsId } = await opsBoard(userDataPath)

      const renamed = await repository.renameWorkflow(projectPath, opsId, '  Release Flow  ')

      expect(workflowNamed(renamed, projectPath, opsId)?.name).toBe('Release Flow')
      expect(renamed.boards?.[projectPath]?.activeWorkflowId).toBe(opsId)
      const reopenedNames = (await reopenedBoard(userDataPath, projectPath)).workflows?.map((workflow) => workflow.name)
      expect(reopenedNames).toEqual(['Development Workflow', 'Release Flow'])
    })

    it('allows the same name and a case-only change', async () => {
      const userDataPath = freshUserDataPath()
      const { repository, projectPath, opsId } = await opsBoard(userDataPath)

      await repository.renameWorkflow(projectPath, opsId, 'ops flow')
      const renamed = await repository.renameWorkflow(projectPath, opsId, 'Ops Flow')

      expect(workflowNamed(renamed, projectPath, opsId)?.name).toBe('Ops Flow')
    })

    it('rejects a blank name, a name another workflow has, and an unknown id', async () => {
      const userDataPath = freshUserDataPath()
      const { repository, projectPath, opsId } = await opsBoard(userDataPath)

      await expect(repository.renameWorkflow(projectPath, opsId, '   ')).rejects.toThrow('A workflow needs a name.')
      await expect(repository.renameWorkflow(projectPath, opsId, 'development workflow')).rejects.toThrow(
        'A workflow named "development workflow" already exists on this board.'
      )
      await expect(repository.renameWorkflow(projectPath, 'ghost', 'Ghost')).rejects.toThrow('Workflow ghost does not exist.')
      const reopenedNames = (await reopenedBoard(userDataPath, projectPath)).workflows?.map((workflow) => workflow.name)
      expect(reopenedNames).toEqual(['Development Workflow', 'ops flow'])
    })

    it('leaves lanes and lane edits untouched', async () => {
      const userDataPath = freshUserDataPath()
      const { repository, projectPath, opsId } = await opsBoard(userDataPath)
      await repository.createSwimLane(projectPath, { id: 'ops-queue', name: 'Ops queue', agentPrompt: '', agentFilePath: '' })
      const lanesJsonOf = async () => (await queryRows(userDataPath, 'SELECT lanes_json FROM workflows WHERE id = ?', [opsId]))[0]?.lanes_json
      const liveLaneIds = () => queryRows(userDataPath, 'SELECT id FROM swim_lanes WHERE project_path = ? ORDER BY id', [projectPath])
      const lanesJsonBefore = await lanesJsonOf()
      const liveLaneIdsBefore = await liveLaneIds()

      const renamed = await repository.renameWorkflow(projectPath, opsId, 'Ops')

      expect(workflowNamed(renamed, projectPath, opsId)?.name).toBe('Ops')
      expect(await lanesJsonOf()).toBe(lanesJsonBefore)
      expect(await liveLaneIds()).toEqual(liveLaneIdsBefore)
    })

    it('stores the virtual Default under its new name', async () => {
      const userDataPath = freshUserDataPath()
      const { repository, projectPath } = await seededRepository(userDataPath)

      const renamed = await repository.renameWorkflow(projectPath, 'default', 'Default')

      expect(workflowNamed(renamed, projectPath, 'default')?.name).toBe('Default')
      const reopenedNames = (await reopenedBoard(userDataPath, projectPath)).workflows?.map((workflow) => workflow.name)
      expect(reopenedNames).toEqual(['Default'])
    })

    it('keeps the store link of a published workflow', async () => {
      const userDataPath = freshUserDataPath()
      const { repository, projectPath, opsId } = await opsBoard(userDataPath)
      const published = await repository.publishWorkflow(projectPath, opsId, memoryPromptFiles(new Map()))
      const storeEntryId = workflowNamed(published, projectPath, opsId)?.storeEntryId

      const renamed = await repository.renameWorkflow(projectPath, opsId, 'Ops renamed')

      expect(storeEntryId).toBeTruthy()
      expect(workflowNamed(renamed, projectPath, opsId)?.storeEntryId).toBe(storeEntryId)
    })
  })

  it('un-closes tickets when a swap lands them in a lane that no longer closes', async () => {
    const userDataPath = freshUserDataPath()
    const { repository, projectPath } = await seededRepository(userDataPath)
    const closedCount = async () =>
      (await queryRows(userDataPath, 'SELECT COUNT(*) AS n FROM tickets WHERE project_path = ? AND closed_at IS NOT NULL', [projectPath]))[0]?.n
    const copied = await copySharingLaneIds(repository, projectPath, 'default')
    const closingId = copied.boards![projectPath].workflows!.at(-1)!.id
    await repository.activateWorkflow(projectPath, closingId)
    await repository.updateSwimLane(projectPath, 'idea', { closesTicket: true })
    const closedInClosing = await closedCount()
    expect(closedInClosing).toBeGreaterThan(0)

    await repository.activateWorkflow(projectPath, 'default')
    expect(await closedCount()).toBe(0)
    await repository.activateWorkflow(projectPath, closingId)
    expect(await closedCount()).toBe(closedInClosing)
  })

  it('refuses to create a lane whose id is already stored, keeping its config', async () => {
    const userDataPath = freshUserDataPath()
    const { repository, projectPath } = await seededRepository(userDataPath)
    await repository.updateSwimLane(projectPath, 'idea', { agentPrompt: 'keep me' })

    const staleCopy = { id: 'idea', name: 'Idea', agentPrompt: '', agentFilePath: '' }
    await expect(repository.createSwimLane(projectPath, staleCopy)).rejects.toThrow('already exists')

    const idea = (await reopenedBoard(userDataPath, projectPath)).lanes.find((lane) => lane.id === 'idea')
    expect(idea?.agentPrompt).toBe('keep me')
  })

  it('configures the unassigned column even before it has a row', async () => {
    const userDataPath = freshUserDataPath()
    const repository = openStorage(userDataPath)
    const projectPath = (await repository.getState()).snapshot.projects[0].path

    await repository.updateSwimLane(projectPath, UNASSIGNED_LANE_ID, { agentPrompt: 'Sort it.' })

    expect((await reopenedBoard(userDataPath, projectPath)).unassignedLane?.agentPrompt).toBe('Sort it.')
  })

  it('persists the orchestrator markdown file on the unassigned column', async () => {
    const userDataPath = freshUserDataPath()
    const repository = openStorage(userDataPath)
    const projectPath = (await repository.getState()).snapshot.projects[0].path

    await repository.updateSwimLane(projectPath, UNASSIGNED_LANE_ID, { orchestratorFilePath: 'docs/triage.md' })

    expect((await reopenedBoard(userDataPath, projectPath)).unassignedLane?.orchestratorFilePath).toBe('docs/triage.md')
  })

  it.skipIf(usesApi)('stamps updatedAt only when the patch does not carry it', async () => {
    const userDataPath = freshUserDataPath()
    const { repository } = await seededRepository(userDataPath)

    vi.useFakeTimers({ now: new Date('2030-01-01T00:00:00.000Z'), toFake: ['Date'] })
    let stamped
    try {
      stamped = await repository.updateTicket('ticket-a', { title: 'A2' })
    } finally {
      vi.useRealTimers()
    }
    expect(stamped.updatedAt).toBe('2030-01-01T00:00:00.000Z')
    const kept = await repository.updateTicket('ticket-a', { title: 'A3', updatedAt: '2026-02-02T00:00:00.000Z' })
    expect(kept.updatedAt).toBe('2026-02-02T00:00:00.000Z')
    const cleared = await repository.updateTicket('ticket-b', { assigneeId: null, updatedAt: null })
    expect(cleared.updatedAt).toBeUndefined()
    expect(cleared.assigneeId).toBeUndefined()
  })

  it('keeps a lane missing from a reorder on the board, after the listed ones', async () => {
    const userDataPath = freshUserDataPath()
    const { repository, projectPath } = await seededRepository(userDataPath)
    await openStorage(userDataPath).createSwimLane(projectPath, { id: 'late', name: 'Late', agentPrompt: '', agentFilePath: '' })

    await repository.reorderSwimLanes(projectPath, ['prd', 'idea'])

    expect((await reopenedBoard(userDataPath, projectPath)).lanes.map((lane) => lane.id)).toEqual(['prd', 'idea', 'late'])
  })

  it('updates only the hand-edited fields of a project', async () => {
    const userDataPath = freshUserDataPath()
    const { repository, projectPath } = await seededRepository(userDataPath)

    const updated = await repository.updateProject(projectPath, { notes: 'ship it', priority: 'high' })

    const reloaded = (await openStorage(userDataPath).getState()).snapshot.projects[0]
    expect(reloaded).toEqual(updated)
    expect(reloaded).toMatchObject({ notes: 'ship it', priority: 'high' })
  })
})

const OTHER_PROJECT_PATH = '/Users/example/Projects/other'
const twoProjectRepository = async (userDataPath: string) => {
  const repository = openStorage(userDataPath)
  const base = stateWithBoard()
  const otherProject = { ...base.snapshot.projects[0], path: OTHER_PROJECT_PATH, name: 'other' }
  const otherBoard = {
    lanes: [
      { id: 'idea', name: 'Idea', agentPrompt: '', agentFilePath: '' },
      { id: 'prd', name: 'PRD', agentPrompt: '', agentFilePath: '' }
    ],
    tickets: [{ id: 'ticket-x', number: 1, laneId: 'idea', title: 'X', description: '', createdAt: '2026-01-01T00:00:00.000Z' }]
  }
  const projectPath = base.snapshot.projects[0].path
  await repository.saveState({
    ...base,
    snapshot: { ...base.snapshot, projects: [...base.snapshot.projects, otherProject] },
    boards: { ...base.boards, [OTHER_PROJECT_PATH]: otherBoard }
  })
  return { repository, projectPath }
}

type DumpedRows = StoredRow[]
const dumpRows = async (userDataPath: string) => ({
  tickets: await queryRows(userDataPath, 'SELECT * FROM tickets ORDER BY id'),
  lanes: await queryRows(userDataPath, 'SELECT * FROM swim_lanes ORDER BY project_path, id'),
  projects: await queryRows(userDataPath, 'SELECT * FROM projects ORDER BY path')
})
const ticketRowsExcept = (rows: DumpedRows, ticketId: string) => rows.filter((row) => row.id !== ticketId)
const laneRowsOf = (rows: DumpedRows, projectPath: string) => rows.filter((row) => row.project_path === projectPath)
const laneRowsExcept = (rows: DumpedRows, projectPath: string, laneId: string) =>
  rows.filter((row) => !(row.project_path === projectPath && row.id === laneId))

const pullWorkflowUpdates = async (repository: StateStorage, projectPath: string, promptFiles: WorkflowPromptFiles) => {
  for (const workflowId of await repository.outdatedLinkedWorkflowIds(projectPath)) {
    await repository.pullWorkflowUpdate(projectPath, workflowId, promptFiles)
  }
}

const pullLaneUpdates = async (repository: StateStorage, projectPath: string, promptFiles: WorkflowPromptFiles) => {
  for (const laneId of await repository.outdatedLinkedLaneIds(projectPath)) await repository.pullLaneUpdate(projectPath, laneId, promptFiles)
}

describe('swimlane store (#146, #206)', () => {
  const twoBoardRepository = async (userDataPath: string) => {
    const state = stateWithBoard()
    const sourceProject = state.snapshot.projects[0]
    const otherProject = { ...sourceProject, path: `${sourceProject.path}-other`, name: 'Other' }
    const otherBoard = { lanes: [{ id: 'idea', name: 'Idea', agentPrompt: '', agentFilePath: '' }], tickets: [] }
    await openStorage(userDataPath).saveState({
      ...state,
      snapshot: { ...state.snapshot, projects: [sourceProject, otherProject] },
      boards: { ...state.boards, [otherProject.path]: otherBoard }
    })
    return { repository: openStorage(userDataPath), sourcePath: sourceProject.path, otherPath: otherProject.path }
  }
  const markdown = { agent: '# Agent', orchestrator: '# Orchestrator' }

  it.skipIf(usesApi)('creates the lane_store table on an existing database', async () => {
    const userDataPath = freshUserDataPath()
    const legacy = new DatabaseSync(path.join(userDataPath, DATABASE_FILE_NAME))
    legacy.exec(SCHEMA_SQL.replace(/CREATE TABLE IF NOT EXISTS lane_store \([^;]*\);/, ''))
    expect(legacy.prepare("SELECT name FROM sqlite_master WHERE name = 'lane_store'").all()).toEqual([])
    legacy.close()

    expect(await openStorage(userDataPath).listLaneStore()).toEqual([])
  })

  it.skipIf(usesApi)('adds origin_project_path to a lane_store table created before it existed', async () => {
    const userDataPath = freshUserDataPath()
    const legacy = new DatabaseSync(path.join(userDataPath, DATABASE_FILE_NAME))
    legacy.exec(
      `CREATE TABLE lane_store (id TEXT PRIMARY KEY, lane_id TEXT NOT NULL, name TEXT NOT NULL, lane_json TEXT NOT NULL,
       agent_markdown TEXT NOT NULL DEFAULT '', orchestrator_markdown TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL, updated_at TEXT)`
    )
    legacy.exec(`INSERT INTO lane_store (id, lane_id, name, lane_json, created_at) VALUES ('old', 'prd', 'PRD', '{}', '2026-11-01T00:00:00.000Z')`)
    legacy.close()

    expect(await openStorage(userDataPath).listLaneStore()).toEqual([
      expect.objectContaining({ id: 'old', originProjectPath: '', updatedAt: '2026-11-01T00:00:00.000Z' })
    ])
  })

  const publishedBoards = async (userDataPath: string) => {
    const boards = await twoBoardRepository(userDataPath)
    const sourcePrompts = new Map<string, LanePrompts>([['PRD', markdown]])
    const otherPrompts = new Map<string, LanePrompts>()
    return {
      ...boards,
      sourcePrompts,
      otherPrompts,
      sourceFiles: memoryPromptFiles(sourcePrompts),
      otherFiles: memoryPromptFiles(otherPrompts)
    }
  }
  const storedEntryRow = async (userDataPath: string, entryId: string) => {
    const entries = await queryRows(userDataPath, 'SELECT * FROM lane_store')
    return entries.find((entry) => entry.id === entryId)!
  }
  const onlyEntry = async (repository: StateStorage) => {
    const entries = await repository.listLaneStore()
    expect(entries).toHaveLength(1)
    return entries[0]
  }
  const advanceClock = () => vi.advanceTimersByTime(1000)

  beforeEach(() => vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-01T00:00:00.000Z') }))
  afterEach(() => vi.useRealTimers())

  it('publishes a lane without board-only columns, links it, and records version one', async () => {
    const userDataPath = freshUserDataPath()
    const { repository, sourcePath, sourceFiles } = await publishedBoards(userDataPath)
    await repository.updateSwimLane(sourcePath, 'prd', { stacksBelowPrevious: true, autoRunHost: 'mini' })

    const state = await repository.publishLane(sourcePath, 'prd', sourceFiles)

    const entry = await onlyEntry(repository)
    expect(entry).toMatchObject({ laneId: 'prd', originProjectPath: sourcePath, linkedBoardCount: 1 })
    expect(state.boards?.[sourcePath]?.laneStoreLinks?.prd).toEqual({
      storeEntryId: entry.id,
      publishedAt: entry.updatedAt,
      updatePending: false
    })
    const stored = await storedEntryRow(userDataPath, entry.id)
    const laneJson = JSON.parse(String(stored.lane_json))
    expect(laneJson).toMatchObject({ id: 'prd', auto_run_model: 'opus', agent_file_path: '', orchestrator_file_path: '' })
    for (const column of ['project_path', 'position', 'graph_position_json', 'stacks_below_previous', 'auto_run_host', 'store_entry_id']) {
      expect(laneJson).not.toHaveProperty(column)
    }
    expect(stored.agent_markdown).toBe('# Agent')
    expect(await repository.laneStoreHistory(entry.id)).toEqual([
      expect.objectContaining({ publishedByProjectPath: sourcePath, publishedAt: entry.updatedAt, isCurrent: true })
    ])
  })

  it('refuses the No status lane and missing lanes', async () => {
    const userDataPath = freshUserDataPath()
    const { repository, sourcePath, sourceFiles } = await publishedBoards(userDataPath)
    await expect(repository.publishLane(sourcePath, UNASSIGNED_LANE_ID, sourceFiles)).rejects.toThrow('No status')
    await expect(repository.publishLane(sourcePath, 'ghost', sourceFiles)).rejects.toThrow('does not exist')
  })

  it('republishes from a second linked board into the same entry and adds a version', async () => {
    const userDataPath = freshUserDataPath()
    const { repository, sourcePath, otherPath, sourceFiles, otherFiles, otherPrompts } = await publishedBoards(userDataPath)
    await repository.publishLane(sourcePath, 'prd', sourceFiles)
    const entry = await onlyEntry(repository)
    await repository.addLaneFromStore(otherPath, entry.id, otherFiles)
    expect(otherPrompts.get('PRD')).toEqual(markdown)
    expect((await onlyEntry(repository)).linkedBoardCount).toBe(2)

    advanceClock()
    await repository.updateSwimLane(otherPath, 'prd', { autoRunModel: 'haiku' })
    await repository.publishLane(otherPath, 'prd', otherFiles)

    const republished = await onlyEntry(repository)
    expect(republished.id).toBe(entry.id)
    expect(republished.originProjectPath).toBe(sourcePath)
    expect(JSON.parse(String((await storedEntryRow(userDataPath, entry.id)).lane_json)).auto_run_model).toBe('haiku')
    const history = await repository.laneStoreHistory(entry.id)
    expect(history.map((version) => [version.publishedByProjectPath, version.isCurrent])).toEqual([
      [otherPath, true],
      [sourcePath, false]
    ])
    expect(history[0].publishedByName).toBe('Other')
  })

  it('refuses a second linked add to the same board', async () => {
    const userDataPath = freshUserDataPath()
    const { repository, sourcePath, sourceFiles } = await publishedBoards(userDataPath)
    await repository.publishLane(sourcePath, 'prd', sourceFiles)
    await expect(repository.addLaneFromStore(sourcePath, (await onlyEntry(repository)).id, sourceFiles)).rejects.toThrow(
      'already on this board as "PRD"'
    )
  })

  it('adds a stored lane last, with its settings, cleared file paths and next lane', async () => {
    const userDataPath = freshUserDataPath()
    const { repository, sourcePath, otherPath, sourceFiles, otherFiles } = await publishedBoards(userDataPath)
    await repository.updateSwimLane(sourcePath, 'prd', { nextLaneId: 'idea', graphPosition: { x: 4, y: 5 } })
    await repository.createSwimLane(sourcePath, { id: 'qa', name: 'QA', agentPrompt: '', agentFilePath: '', nextLaneId: 'prd' })
    await repository.publishLane(sourcePath, 'prd', sourceFiles)
    await repository.publishLane(sourcePath, 'qa', sourceFiles)
    const entryIdOf = async (laneId: string) => (await repository.listLaneStore()).find((entry) => entry.laneId === laneId)!.id

    await repository.addLaneFromStore(otherPath, await entryIdOf('prd'), otherFiles)
    await repository.addLaneFromStore(otherPath, await entryIdOf('qa'), otherFiles)

    const lanes = (await reopenedBoard(userDataPath, otherPath)).lanes
    expect(lanes.map((lane) => lane.id)).toEqual(['idea', 'prd', 'qa'])
    const prd = lanes.find((lane) => lane.id === 'prd')
    expect(prd).toMatchObject({ name: 'PRD', autoRunModel: 'opus', autoRunAgentId: 'codex', agentFilePath: '', nextLaneId: 'idea' })
    expect(prd?.graphPosition).toBeUndefined()
    expect(lanes.find((lane) => lane.id === 'qa')?.nextLaneId).toBe('prd')
  })

  it('clears a next lane the board lacks, keeps No status, and refuses a lane id already there', async () => {
    const userDataPath = freshUserDataPath()
    const { repository, sourcePath, otherPath, sourceFiles, otherFiles } = await publishedBoards(userDataPath)
    await repository.updateSwimLane(sourcePath, 'prd', { nextLaneId: 'ghost' })
    await repository.updateSwimLane(sourcePath, 'idea', { nextLaneId: UNASSIGNED_LANE_ID })
    await repository.publishLane(sourcePath, 'prd', sourceFiles)
    await repository.publishLane(sourcePath, 'idea', sourceFiles)
    const entryIdOf = async (laneId: string) => (await repository.listLaneStore()).find((entry) => entry.laneId === laneId)!.id

    await repository.addLaneFromStore(otherPath, await entryIdOf('prd'), otherFiles)
    await expect(repository.addLaneFromStore(otherPath, await entryIdOf('idea'), otherFiles)).rejects.toThrow('already in this workflow')
    expect((await reopenedBoard(userDataPath, otherPath)).lanes.find((lane) => lane.id === 'prd')?.nextLaneId).toBeUndefined()
  })

  it('rolls the lane back when writing its prompts fails', async () => {
    const userDataPath = freshUserDataPath()
    const { repository, sourcePath, otherPath, sourceFiles } = await publishedBoards(userDataPath)
    await repository.publishLane(sourcePath, 'prd', sourceFiles)
    const failingFiles: WorkflowPromptFiles = {
      read: sourceFiles.read,
      write: () => {
        throw new Error('disk full')
      }
    }

    await expect(repository.addLaneFromStore(otherPath, (await onlyEntry(repository)).id, failingFiles)).rejects.toThrow('disk full')
    expect((await reopenedBoard(userDataPath, otherPath)).lanes.map((lane) => lane.id)).toEqual(['idea'])
  })

  it('pulls a republish onto a linked board with no local edits, keeping its layout and machine settings', async () => {
    const userDataPath = freshUserDataPath()
    const { repository, sourcePath, otherPath, sourceFiles, otherFiles, sourcePrompts, otherPrompts } = await publishedBoards(userDataPath)
    await repository.publishLane(sourcePath, 'prd', sourceFiles)
    await repository.addLaneFromStore(otherPath, (await onlyEntry(repository)).id, otherFiles)
    await repository.updateSwimLane(otherPath, 'prd', { autoRunHost: 'mini' })

    advanceClock()
    await repository.updateSwimLane(sourcePath, 'prd', { autoRunModel: 'sonnet' })
    sourcePrompts.set('PRD', { agent: '# Agent v2', orchestrator: '' })
    await repository.publishLane(sourcePath, 'prd', sourceFiles)
    expect(await repository.boardsWithLaneUpdates()).toEqual([otherPath])

    await pullLaneUpdates(repository, otherPath, otherFiles)

    expect(await repository.boardsWithLaneUpdates()).toEqual([])
    expect(await repository.lane(otherPath, 'prd')).toMatchObject({ autoRunModel: 'sonnet', autoRunHost: 'mini' })
    expect(otherPrompts.get('PRD')).toEqual({ agent: '# Agent v2', orchestrator: '' })
    expect((await repository.getState()).boards?.[otherPath]?.laneStoreLinks?.prd?.updatePending).toBe(false)
  })

  it.skipIf(usesApi)('keeps a linked lane with retired column values in sync and pullable', async () => {
    const userDataPath = freshUserDataPath()
    const { repository, sourcePath, otherPath, sourceFiles, otherFiles } = await publishedBoards(userDataPath)
    const database = new DatabaseSync(path.join(userDataPath, DATABASE_FILE_NAME))
    database
      .prepare("UPDATE swim_lanes SET output_target = 'docs/prd/', agent_sets_version = 1 WHERE project_path = ? AND id = 'prd'")
      .run(sourcePath)
    await repository.publishLane(sourcePath, 'prd', sourceFiles)
    await repository.addLaneFromStore(otherPath, (await onlyEntry(repository)).id, otherFiles)

    advanceClock()
    await repository.updateSwimLane(sourcePath, 'prd', { autoRunModel: 'sonnet' })
    await repository.publishLane(sourcePath, 'prd', sourceFiles)
    await pullLaneUpdates(repository, otherPath, otherFiles)
    await createAndSwitch(repository, otherPath, 'Empty')
    const backState = await repository.activateWorkflow(otherPath, 'default')

    expect((await repository.lane(otherPath, 'prd'))?.autoRunModel).toBe('sonnet')
    expect(backState.boards?.[otherPath]?.laneStoreLinks?.prd?.updatePending).toBe(false)
    const pulledRow = database
      .prepare("SELECT output_target, agent_sets_version FROM swim_lanes WHERE project_path = ? AND id = 'prd'")
      .get(otherPath)
    expect(pulledRow).toEqual({ output_target: 'docs/prd/', agent_sets_version: 1 })
    database.close()
  })

  it('skips a linked lane while its workflow is locked', async () => {
    const { repository, sourcePath, otherPath, sourceFiles, otherFiles } = await publishedBoards(freshUserDataPath())
    await repository.publishLane(sourcePath, 'prd', sourceFiles)
    const added = await repository.addLaneFromStore(otherPath, (await onlyEntry(repository)).id, otherFiles)
    await repository.setWorkflowLocked(otherPath, added.boards![otherPath].activeWorkflowId ?? 'default', true)

    advanceClock()
    await repository.updateSwimLane(sourcePath, 'prd', { autoRunModel: 'sonnet' })
    await repository.publishLane(sourcePath, 'prd', sourceFiles)
    await pullLaneUpdates(repository, otherPath, otherFiles)

    expect((await repository.lane(otherPath, 'prd'))?.autoRunModel).toBe('opus')
  })

  it('leaves a lane with unpublished edits alone, marks it pending and refuses its republish until Get update', async () => {
    const userDataPath = freshUserDataPath()
    const { repository, sourcePath, otherPath, sourceFiles, otherFiles, otherPrompts } = await publishedBoards(userDataPath)
    await repository.publishLane(sourcePath, 'prd', sourceFiles)
    await repository.addLaneFromStore(otherPath, (await onlyEntry(repository)).id, otherFiles)
    otherPrompts.set('PRD', { agent: '# Local edit', orchestrator: '' })

    advanceClock()
    await repository.updateSwimLane(sourcePath, 'prd', { autoRunModel: 'sonnet' })
    await repository.publishLane(sourcePath, 'prd', sourceFiles)
    await pullLaneUpdates(repository, otherPath, otherFiles)

    expect((await repository.lane(otherPath, 'prd'))?.autoRunModel).toBe('opus')
    expect(otherPrompts.get('PRD')?.agent).toBe('# Local edit')
    expect((await repository.getState()).boards?.[otherPath]?.laneStoreLinks?.prd?.updatePending).toBe(true)
    await expect(repository.publishLane(otherPath, 'prd', otherFiles)).rejects.toThrow('Get the update first')

    await repository.forceLaneUpdate(otherPath, 'prd', otherFiles)

    expect((await repository.lane(otherPath, 'prd'))?.autoRunModel).toBe('sonnet')
    expect(otherPrompts.get('PRD')).toEqual(markdown)
    expect((await repository.getState()).boards?.[otherPath]?.laneStoreLinks?.prd?.updatePending).toBe(false)
  })

  it.skipIf(usesApi)('keeps a store-linked lane synced across the v9 migration that drops the saved default column', async () => {
    const userDataPath = freshUserDataPath()
    const { repository, sourcePath, otherPath, sourceFiles, otherFiles } = await publishedBoards(userDataPath)
    await repository.publishLane(sourcePath, 'prd', sourceFiles)
    await repository.addLaneFromStore(otherPath, (await onlyEntry(repository)).id, otherFiles)
    repository.close()
    asSchemaVersion8(userDataPath, [])

    const migrated = openStorage(userDataPath)
    advanceClock()
    await migrated.updateSwimLane(sourcePath, 'prd', { autoRunModel: 'sonnet' })
    await migrated.publishLane(sourcePath, 'prd', sourceFiles)
    await pullLaneUpdates(migrated, otherPath, otherFiles)

    expect((await migrated.lane(otherPath, 'prd'))?.autoRunModel).toBe('sonnet')
    expect((await migrated.getState()).boards?.[otherPath]?.laneStoreLinks?.prd?.updatePending).toBe(false)
  })

  it('restores an old version as a new current version that linked boards pull', async () => {
    const userDataPath = freshUserDataPath()
    const { repository, sourcePath, otherPath, sourceFiles, otherFiles } = await publishedBoards(userDataPath)
    await repository.publishLane(sourcePath, 'prd', sourceFiles)
    const entry = await onlyEntry(repository)
    await repository.addLaneFromStore(otherPath, entry.id, otherFiles)
    advanceClock()
    await repository.updateSwimLane(sourcePath, 'prd', { autoRunModel: 'sonnet' })
    await repository.publishLane(sourcePath, 'prd', sourceFiles)
    await pullLaneUpdates(repository, otherPath, otherFiles)
    const firstVersion = (await repository.laneStoreHistory(entry.id))[1]

    advanceClock()
    await repository.restoreLaneStoreVersion(otherPath, entry.id, firstVersion.id)

    const history = await repository.laneStoreHistory(entry.id)
    expect(history).toHaveLength(3)
    expect(history[0]).toMatchObject({ publishedByProjectPath: otherPath, isCurrent: true })
    expect((await onlyEntry(repository)).updatedAt).toBe(history[0].publishedAt)
    await pullLaneUpdates(repository, otherPath, otherFiles)
    await pullLaneUpdates(repository, sourcePath, sourceFiles)
    expect((await repository.lane(otherPath, 'prd'))?.autoRunModel).toBe('opus')
    expect((await repository.lane(sourcePath, 'prd'))?.autoRunModel).toBe('opus')
  })

  it('adds an old version as an unlinked copy', async () => {
    const userDataPath = freshUserDataPath()
    const { repository, sourcePath, otherPath, sourceFiles, otherFiles } = await publishedBoards(userDataPath)
    await repository.publishLane(sourcePath, 'prd', sourceFiles)
    const entry = await onlyEntry(repository)
    const [version] = await repository.laneStoreHistory(entry.id)

    const state = await repository.addLaneFromStore(otherPath, entry.id, otherFiles, version.id)

    expect(state.boards?.[otherPath]?.lanes.map((lane) => lane.id)).toEqual(['idea', 'prd'])
    expect(state.boards?.[otherPath]?.laneStoreLinks).toBeUndefined()
    expect((await onlyEntry(repository)).linkedBoardCount).toBe(1)
  })

  it('deletes an entry with its history and unlinks live and stored workflow lanes', async () => {
    const userDataPath = freshUserDataPath()
    const { repository, sourcePath, otherPath, sourceFiles, otherFiles, otherPrompts } = await publishedBoards(userDataPath)
    await repository.publishLane(sourcePath, 'prd', sourceFiles)
    const entry = await onlyEntry(repository)
    await repository.addLaneFromStore(otherPath, entry.id, otherFiles)
    const second = await cloneAndSwitch(repository, otherPath, 'Second')

    const state = await repository.deleteLaneStoreEntry(entry.id)

    expect(await repository.listLaneStore()).toEqual([])
    expect(await repository.laneStoreHistory(entry.id)).toEqual([])
    expect(state.boards?.[sourcePath]?.laneStoreLinks).toBeUndefined()
    expect(state.boards?.[otherPath]?.laneStoreLinks).toBeUndefined()
    expect((await repository.lane(otherPath, workflowLaneId(second, otherPath, 'Second', 'prd')))?.autoRunModel).toBe('opus')
    expect(otherPrompts.get('PRD')).toEqual(markdown)
    const workflowLanes = await queryRows(userDataPath, 'SELECT lanes_json FROM workflows')
    for (const workflow of workflowLanes) expect(String(workflow.lanes_json)).not.toContain(entry.id)
    await expect(repository.addLaneFromStore(sourcePath, entry.id, sourceFiles)).rejects.toThrow('no longer exists')
  })

  it('keeps the link across a workflow switch', async () => {
    const userDataPath = freshUserDataPath()
    const { repository, sourcePath, sourceFiles } = await publishedBoards(userDataPath)
    await repository.publishLane(sourcePath, 'prd', sourceFiles)

    const otherState = await createAndSwitch(repository, sourcePath, 'Empty')
    expect(otherState.boards?.[sourcePath]?.laneStoreLinks).toBeUndefined()
    const backState = await repository.activateWorkflow(sourcePath, 'default')
    expect(backState.boards?.[sourcePath]?.laneStoreLinks?.prd?.storeEntryId).toBe((await onlyEntry(repository)).id)
  })

  it('saves a pulled lane into the active workflow, so a switch away and back keeps it', async () => {
    const userDataPath = freshUserDataPath()
    const { repository, sourcePath, otherPath, sourceFiles, otherFiles } = await publishedBoards(userDataPath)
    await repository.publishLane(sourcePath, 'prd', sourceFiles)
    await repository.addLaneFromStore(otherPath, (await onlyEntry(repository)).id, otherFiles)

    advanceClock()
    await repository.updateSwimLane(sourcePath, 'prd', { autoRunModel: 'sonnet' })
    await repository.publishLane(sourcePath, 'prd', sourceFiles)
    await pullLaneUpdates(repository, otherPath, otherFiles)
    await createAndSwitch(repository, otherPath, 'Empty')
    const backState = await repository.activateWorkflow(otherPath, 'default')

    expect((await repository.lane(otherPath, 'prd'))?.autoRunModel).toBe('sonnet')
    expect(backState.boards?.[otherPath]?.laneStoreLinks?.prd?.updatePending).toBe(false)
  })

  it('refuses a store lane whose prompt folder another lane here already uses', async () => {
    const userDataPath = freshUserDataPath()
    const { repository, sourcePath, otherPath, sourceFiles, otherFiles } = await publishedBoards(userDataPath)
    await repository.publishLane(sourcePath, 'prd', sourceFiles)
    await repository.createSwimLane(otherPath, { id: 'local-prd', name: 'PRD', agentPrompt: '', agentFilePath: '' })

    await expect(repository.addLaneFromStore(otherPath, (await onlyEntry(repository)).id, otherFiles)).rejects.toThrow('prompt folder')
  })

  it.skipIf(usesApi)('republishes a lane saved before linking into its existing entry', async () => {
    const userDataPath = freshUserDataPath()
    const { repository, sourcePath, sourceFiles } = await publishedBoards(userDataPath)
    await repository.publishLane(sourcePath, 'prd', sourceFiles)
    const database = new DatabaseSync(path.join(userDataPath, DATABASE_FILE_NAME))
    database.exec('UPDATE swim_lanes SET store_entry_id = NULL, synced_at = NULL, synced_fingerprint = NULL')
    database.close()

    advanceClock()
    await repository.publishLane(sourcePath, 'prd', sourceFiles)

    expect(await repository.laneStoreHistory((await onlyEntry(repository)).id)).toHaveLength(2)
  })

  const clonedBoards = async (userDataPath: string) => {
    const boards = await publishedBoards(userDataPath)
    const { repository, sourcePath, otherPath, sourceFiles, otherFiles } = boards
    await repository.publishLane(sourcePath, 'prd', sourceFiles)
    const original = await onlyEntry(repository)
    await repository.addLaneFromStore(otherPath, original.id, otherFiles)
    const clonedState = await cloneAndSwitch(repository, sourcePath, 'Copy')
    return { ...boards, original, clonedState, clonePrdId: workflowLaneId(clonedState, sourcePath, 'Copy', 'prd') }
  }
  const linkedEntryIdOf = async (repository: StateStorage, projectPath: string) =>
    Object.values((await repository.getState()).boards?.[projectPath]?.laneStoreLinks ?? {})[0]?.storeEntryId
  const publishedModelOf = async (userDataPath: string, entryId: string) =>
    JSON.parse(String((await storedEntryRow(userDataPath, entryId)).lane_json)).auto_run_model

  it('leaves a clone alone when its source swimlane is republished, and still updates the source (#474)', async () => {
    const { repository, sourcePath, otherPath, sourceFiles, otherFiles, original, clonedState, clonePrdId } = await clonedBoards(freshUserDataPath())
    expect(clonedState.boards?.[sourcePath]?.laneStoreLinks).toBeUndefined()
    const clonedLane = await repository.lane(sourcePath, clonePrdId)
    expect(clonedLane?.autoRunModel).toBe('opus')

    advanceClock()
    await repository.updateSwimLane(otherPath, 'prd', { autoRunModel: 'haiku' })
    await repository.publishLane(otherPath, 'prd', otherFiles)
    expect(await repository.outdatedLinkedLaneIds(sourcePath)).toEqual([])
    await pullLaneUpdates(repository, sourcePath, sourceFiles)
    expect(await repository.lane(sourcePath, clonePrdId)).toEqual(clonedLane)

    const sourceState = await repository.activateWorkflow(sourcePath, 'default')
    expect(sourceState.boards?.[sourcePath]?.laneStoreLinks?.prd).toMatchObject({ storeEntryId: original.id, updatePending: true })
    await pullLaneUpdates(repository, sourcePath, sourceFiles)
    expect((await repository.lane(sourcePath, 'prd'))?.autoRunModel).toBe('haiku')
  })

  it("publishes a clone's lane into its own entry, leaving the original and its links alone (#474)", async () => {
    const userDataPath = freshUserDataPath()
    const { repository, sourcePath, otherPath, sourceFiles, original, clonePrdId } = await clonedBoards(userDataPath)
    const originalRow = await storedEntryRow(userDataPath, original.id)
    const originalHistory = await repository.laneStoreHistory(original.id)

    advanceClock()
    await repository.updateSwimLane(sourcePath, clonePrdId, { autoRunModel: 'haiku' })
    await repository.publishLane(sourcePath, clonePrdId, sourceFiles)

    const cloneEntryId = (await linkedEntryIdOf(repository, sourcePath))!
    expect(cloneEntryId).not.toBe(original.id)
    expect(await repository.listLaneStore()).toHaveLength(2)
    expect(await repository.laneStoreHistory(cloneEntryId)).toHaveLength(1)
    expect(await storedEntryRow(userDataPath, original.id)).toEqual(originalRow)
    expect(await repository.laneStoreHistory(original.id)).toEqual(originalHistory)
    expect(await linkedEntryIdOf(repository, otherPath)).toBe(original.id)
    expect(await repository.boardsWithLaneUpdates()).toEqual([])

    advanceClock()
    await repository.publishLane(sourcePath, clonePrdId, sourceFiles)
    expect(await repository.listLaneStore()).toHaveLength(2)
    expect(await repository.laneStoreHistory(cloneEntryId)).toHaveLength(2)

    await repository.activateWorkflow(sourcePath, 'default')
    expect(await linkedEntryIdOf(repository, sourcePath)).toBe(original.id)
    await repository.updateSwimLane(sourcePath, 'prd', { autoRunModel: 'sonnet' })
    await repository.publishLane(sourcePath, 'prd', sourceFiles)
    expect(await publishedModelOf(userDataPath, original.id)).toBe('sonnet')
    expect(await publishedModelOf(userDataPath, cloneEntryId)).toBe('haiku')
  })

  it('unlinks a clone of a published clone, which then publishes an entry of its own (#474)', async () => {
    const { repository, sourcePath, sourceFiles, clonePrdId } = await clonedBoards(freshUserDataPath())
    await repository.publishLane(sourcePath, clonePrdId, sourceFiles)

    const copyOfCopy = await cloneAndSwitch(repository, sourcePath, 'Copy of copy')
    expect(await linkedEntryIdOf(repository, sourcePath)).toBeUndefined()
    await repository.publishLane(sourcePath, workflowLaneId(copyOfCopy, sourcePath, 'Copy of copy', 'prd'), sourceFiles)

    expect(await repository.listLaneStore()).toHaveLength(3)
  })

  it.skipIf(usesApi)('republishes an unlinked lane into the oldest unlinked entry, ignoring the stale active copy (#474)', async () => {
    const userDataPath = freshUserDataPath()
    const { repository, sourcePath, sourceFiles, original, clonePrdId } = await clonedBoards(userDataPath)
    await repository.publishLane(sourcePath, clonePrdId, sourceFiles)
    const cloneEntryId = (await linkedEntryIdOf(repository, sourcePath))!
    const database = new DatabaseSync(path.join(userDataPath, DATABASE_FILE_NAME))
    database.prepare("UPDATE lane_store SET created_at = '2020-01-01T00:00:00.000Z' WHERE id = ?").run(cloneEntryId)
    database.prepare("UPDATE workflows SET lanes_json = '[]' WHERE project_path = ? AND id = 'default'").run(sourcePath)
    database.prepare('UPDATE swim_lanes SET store_entry_id = NULL WHERE project_path = ?').run(sourcePath)
    database.close()

    await repository.publishLane(sourcePath, clonePrdId, sourceFiles)

    expect(await linkedEntryIdOf(repository, sourcePath)).toBe(cloneEntryId)
    expect(await repository.laneStoreHistory(original.id)).toHaveLength(1)
    expect(await repository.listLaneStore()).toHaveLength(2)
  })

  it.skipIf(usesApi)('backfills one version per pre-history entry, once', async () => {
    const userDataPath = freshUserDataPath()
    const legacy = new DatabaseSync(path.join(userDataPath, DATABASE_FILE_NAME))
    legacy.exec(
      `CREATE TABLE lane_store (id TEXT PRIMARY KEY, lane_id TEXT NOT NULL, origin_project_path TEXT NOT NULL, name TEXT NOT NULL,
       lane_json TEXT NOT NULL, agent_markdown TEXT NOT NULL DEFAULT '', orchestrator_markdown TEXT NOT NULL DEFAULT '',
       created_at TEXT NOT NULL, updated_at TEXT NOT NULL)`
    )
    legacy.exec(
      `INSERT INTO lane_store VALUES ('old', 'prd', '/boards/a', 'PRD', '{}', '# Agent', '', '2026-11-01T00:00:00.000Z', '2026-11-02T00:00:00.000Z')`
    )
    legacy.close()

    openStorage(userDataPath).close()
    const reopened = openStorage(userDataPath)

    expect(await reopened.laneStoreHistory('old')).toEqual([
      expect.objectContaining({ publishedByProjectPath: '/boards/a', publishedAt: '2026-11-02T00:00:00.000Z', isCurrent: true })
    ])
    expect(await reopened.listLaneStore()).toEqual([expect.objectContaining({ id: 'old', linkedBoardCount: 0 })])
  })
})

describe('per-entity writes leave unrelated rows alone', () => {
  it('ticket create, update, move and delete touch only that ticket', async () => {
    const userDataPath = freshUserDataPath()
    const { repository, projectPath } = await twoProjectRepository(userDataPath)
    const before = await dumpRows(userDataPath)

    await repository.createTicket(projectPath, { id: 'ticket-c', laneId: 'idea', title: 'C', description: '', createdAt: '2026-01-05T00:00:00.000Z' })
    await repository.updateTicket('ticket-c', { title: 'C2' })
    await repository.updateTicket('ticket-c', { laneId: 'prd' })
    const afterEdits = await dumpRows(userDataPath)
    await repository.deleteTicket('ticket-c')
    const afterDelete = await dumpRows(userDataPath)

    expect(ticketRowsExcept(afterEdits.tickets, 'ticket-c')).toEqual(before.tickets)
    expect(afterDelete.tickets).toEqual(before.tickets)
    expect(afterDelete.lanes).toEqual(before.lanes)
    expect(afterDelete.projects).toEqual(before.projects)
  })

  it('lane create, update and delete touch only that lane', async () => {
    const userDataPath = freshUserDataPath()
    const { repository, projectPath } = await twoProjectRepository(userDataPath)
    const before = await dumpRows(userDataPath)

    await repository.createSwimLane(projectPath, { id: 'qa', name: 'QA', agentPrompt: '', agentFilePath: '' })
    await repository.updateSwimLane(projectPath, 'qa', { name: 'In QA' })
    const afterEdits = await dumpRows(userDataPath)
    await repository.deleteSwimLane(projectPath, 'qa')
    const afterDelete = await dumpRows(userDataPath)

    expect(laneRowsExcept(afterEdits.lanes, projectPath, 'qa')).toEqual(before.lanes)
    expect(afterDelete).toEqual(before)
  })

  it('a lane reorder touches only that board', async () => {
    const userDataPath = freshUserDataPath()
    const { repository, projectPath } = await twoProjectRepository(userDataPath)
    const before = await dumpRows(userDataPath)

    await repository.reorderSwimLanes(projectPath, ['prd', 'idea'])
    const after = await dumpRows(userDataPath)

    expect(laneRowsOf(after.lanes, OTHER_PROJECT_PATH)).toEqual(laneRowsOf(before.lanes, OTHER_PROJECT_PATH))
    expect(after.tickets).toEqual(before.tickets)
    expect(after.projects).toEqual(before.projects)
  })

  it('a project update touches only that project row', async () => {
    const userDataPath = freshUserDataPath()
    const { repository, projectPath } = await twoProjectRepository(userDataPath)
    const before = await dumpRows(userDataPath)

    await repository.updateProject(projectPath, { notes: 'n' })
    const after = await dumpRows(userDataPath)

    expect(after.projects.filter((row) => row.path !== projectPath)).toEqual(
      before.projects.filter((row) => row.path !== projectPath)
    )
    expect(after.tickets).toEqual(before.tickets)
    expect(after.lanes).toEqual(before.lanes)
  })

  it('keeps what a second connection changed between the read and the write', async () => {
    const userDataPath = freshUserDataPath()
    const { repository, projectPath } = await twoProjectRepository(userDataPath)
    await repository.getState()
    const otherWriter = openStorage(userDataPath)
    await otherWriter.updateTicket('ticket-x', { title: 'X by agent' })
    await otherWriter.updateSwimLane(OTHER_PROJECT_PATH, 'prd', { name: 'PRD by agent' })
    await otherWriter.updateProject(OTHER_PROJECT_PATH, { notes: 'agent notes' })
    const afterOtherWriter = await dumpRows(userDataPath)

    await repository.updateTicket('ticket-a', { title: 'A edited' })
    await repository.createSwimLane(projectPath, { id: 'qa', name: 'QA', agentPrompt: '', agentFilePath: '' })
    await repository.reorderSwimLanes(projectPath, ['qa', 'prd', 'idea'])
    await repository.updateProject(projectPath, { notes: 'mine' })
    const after = await dumpRows(userDataPath)

    expect(ticketRowsExcept(after.tickets, 'ticket-a')).toEqual(ticketRowsExcept(afterOtherWriter.tickets, 'ticket-a'))
    expect(laneRowsOf(after.lanes, OTHER_PROJECT_PATH)).toEqual(laneRowsOf(afterOtherWriter.lanes, OTHER_PROJECT_PATH))
    expect(after.projects.find((row) => row.path === OTHER_PROJECT_PATH)?.notes).toBe('agent notes')
  })
})

describe('per-entity writes and the save baseline', () => {
  it('a later whole-state save does not write them back over an outside edit', async () => {
    const userDataPath = freshUserDataPath()
    const { repository, projectPath } = await twoProjectRepository(userDataPath)
    await repository.getState()

    await repository.updateTicket('ticket-a', { title: 'A edited' })
    await repository.createTicket(projectPath, { id: 'ticket-c', laneId: 'idea', title: 'C', description: '', createdAt: '2026-01-05T00:00:00.000Z' })
    await repository.deleteTicket('ticket-b')
    await repository.createSwimLane(projectPath, { id: 'qa', name: 'QA', agentPrompt: '', agentFilePath: '' })
    await repository.updateSwimLane(projectPath, 'idea', { name: 'Ideas' })
    await repository.reorderSwimLanes(projectPath, ['qa', 'prd', 'idea'])
    await repository.updateProject(projectPath, { notes: 'mine' })
    const rendererState = await openStorage(userDataPath).getState()

    const agent = openStorage(userDataPath)
    await agent.updateTicket('ticket-a', { title: 'A by agent' })
    await agent.updateSwimLane(projectPath, 'idea', { name: 'Ideas by agent' })
    await agent.updateProject(projectPath, { notes: 'agent notes' })
    await repository.saveState({ ...rendererState, scanDirectories: [...rendererState.scanDirectories, '/Users/example/More'] })

    const reloaded = await openStorage(userDataPath).getState()
    const board = reloaded.boards![projectPath]
    expect(board.tickets.map((ticket) => [ticket.id, ticket.title])).toEqual([
      ['ticket-a', 'A by agent'],
      ['ticket-c', 'C']
    ])
    expect(board.lanes.map((lane) => [lane.id, lane.name])).toEqual([
      ['qa', 'QA'],
      ['prd', 'PRD'],
      ['idea', 'Ideas by agent']
    ])
    expect(reloaded.snapshot.projects.find((project) => project.path === projectPath)?.notes).toBe('agent notes')
    expect(reloaded.scanDirectories).toContain('/Users/example/More')
  })
})

describe('concurrent writers', () => {
  it('keeps a sqlite3 CLI edit to another ticket through the next whole-state save', async () => {
    const userDataPath = freshUserDataPath()
    const { repository, projectPath } = await seededRepository(userDataPath)
    const rendererState = await repository.getState()

    await queryRows(userDataPath, "UPDATE tickets SET title = 'Edited in the CLI' WHERE id = 'ticket-b'")
    await queryRows(userDataPath, `INSERT INTO tickets (id, project_path, lane_id, number, title, description, created_at)
       VALUES ('ticket-cli', ?, 'idea', 3, 'Inserted in the CLI', '', '2026-01-04T00:00:00.000Z')`, [projectPath])

    const board = rendererState.boards![projectPath]
    board.tickets[0] = { ...board.tickets[0], title: 'Edited in the app' }
    const returned = await repository.saveState(rendererState)

    const titles = (await reopenedBoard(userDataPath, projectPath)).tickets.map((ticket) => ticket.title)
    expect(titles).toEqual(['Edited in the app', 'Edited in the CLI', 'Inserted in the CLI'])
    expect(returned.boards![projectPath].tickets.map((ticket) => ticket.title)).toEqual(titles)
  })

  it('keeps a CLI lane move when the app edits a different field of the same ticket', async () => {
    const userDataPath = freshUserDataPath()
    const { repository, projectPath } = await seededRepository(userDataPath)
    const rendererState = await repository.getState()

    await queryRows(userDataPath, "UPDATE tickets SET lane_id = 'prd' WHERE id = 'ticket-a'")
    const board = rendererState.boards![projectPath]
    board.tickets[0] = { ...board.tickets[0], title: 'Renamed in the app' }
    await repository.saveState(rendererState)

    const ticket = (await reopenedBoard(userDataPath, projectPath)).tickets.find((entry) => entry.id === 'ticket-a')!
    expect(ticket.laneId).toBe('prd')
    expect(ticket.title).toBe('Renamed in the app')
  })
  it.skipIf(usesApi)('reads BLOB-stored text and JSON columns as text, and keeps them intact through a save', async () => {
    const userDataPath = freshUserDataPath()
    const { repository, projectPath } = await seededRepository(userDataPath)

    const asBlob = (text: string) => new TextEncoder().encode(text)
    const cli = new DatabaseSync(path.join(userDataPath, DATABASE_FILE_NAME))
    cli
      .prepare("UPDATE tickets SET description = ?, checklist_json = ?, labels_json = ? WHERE id = 'ticket-b'")
      .run(asBlob('## Context\nÜnïcode'), asBlob('[{"text":"read it","done":false}]'), asBlob('["agent"]'))
    cli.close()

    const expected = {
      description: '## Context\nÜnïcode',
      checklist: [{ text: 'read it', done: false }],
      labels: ['agent']
    }
    const state = await repository.getState()
    const tickets = state.boards![projectPath].tickets
    const ticketIndex = tickets.findIndex((ticket) => ticket.id === 'ticket-b')
    expect(tickets[ticketIndex]).toMatchObject(expected)

    tickets[ticketIndex] = { ...tickets[ticketIndex], title: 'Edited in the app' }
    await repository.saveState(state)

    const reopened = (await reopenedBoard(userDataPath, projectPath)).tickets.find((ticket) => ticket.id === 'ticket-b')
    expect(reopened).toMatchObject({ ...expected, title: 'Edited in the app' })
    const inspector = new DatabaseSync(path.join(userDataPath, DATABASE_FILE_NAME))
    const storedTypes = inspector
      .prepare("SELECT typeof(description) AS description, typeof(checklist_json) AS checklist FROM tickets WHERE id = 'ticket-b'")
      .get()
    inspector.close()
    expect(storedTypes).toEqual({ description: 'text', checklist: 'text' })
  })

  it('writes a field the app cleared', async () => {
    const userDataPath = freshUserDataPath()
    const { repository, projectPath } = await seededRepository(userDataPath)
    const rendererState = await repository.getState()

    const board = rendererState.boards![projectPath]
    board.tickets[0] = { ...board.tickets[0], labels: undefined }
    await repository.saveState(rendererState)

    const ticket = (await reopenedBoard(userDataPath, projectPath)).tickets.find((entry) => entry.id === 'ticket-a')!
    expect(ticket.labels).toBeUndefined()
  })

  it('reports changes committed by another connection, not its own writes', async () => {
    const userDataPath = freshUserDataPath()
    const { repository } = await seededRepository(userDataPath)
    const rendererState = await repository.getState()
    expect(repository.hasExternalChanges()).toBe(false)

    await repository.saveState({ ...rendererState, scanDirectories: ['/Users/example/Other'] })
    expect(repository.hasExternalChanges()).toBe(false)

    await openStorage(userDataPath).updateTicket('ticket-b', { title: 'From outside' })
    await vi.waitFor(() => expect(repository.hasExternalChanges()).toBe(true))

    await repository.getState()
    expect(repository.hasExternalChanges()).toBe(false)
  })

  it('lets two repositories on one file write different rows without losing either', async () => {
    const userDataPath = freshUserDataPath()
    const { projectPath } = await seededRepository(userDataPath)
    const first = openStorage(userDataPath)
    const second = openStorage(userDataPath)
    const firstState = await first.getState()
    const secondState = await second.getState()

    firstState.boards![projectPath].tickets[0].title = 'First instance'
    secondState.boards![projectPath].tickets[1].title = 'Second instance'
    await first.saveState(firstState)
    await second.saveState(secondState)

    const titles = (await reopenedBoard(userDataPath, projectPath)).tickets.map((ticket) => ticket.title)
    expect(titles).toEqual(['First instance', 'Second instance'])
  })

  it('gives tickets created at once by two instances distinct numbers', async () => {
    const userDataPath = freshUserDataPath()
    const { projectPath } = await seededRepository(userDataPath)
    const first = openStorage(userDataPath)
    const second = openStorage(userDataPath)
    const newTicket = (id: string) => ({ id, number: 3, laneId: 'idea', title: id, description: '', createdAt: '2026-01-05T00:00:00.000Z' })
    const firstState = await first.getState()
    const secondState = await second.getState()
    firstState.boards![projectPath].tickets.push(newTicket('from-first'))
    secondState.boards![projectPath].tickets.push(newTicket('from-second'))
    await first.saveState(firstState)
    await second.saveState(secondState)
    const rowLevel = await first.createTicket(projectPath, { id: 'row-level', laneId: 'idea', title: 'Row level', description: '', createdAt: '2026-01-05T00:00:00.000Z' })

    const numbers = (await reopenedBoard(userDataPath, projectPath)).tickets.map((ticket) => [ticket.id, ticket.number])
    expect(numbers).toEqual([
      ['ticket-a', 1],
      ['ticket-b', 2],
      ['from-first', 3],
      ['from-second', 4],
      ['row-level', 5]
    ])
    expect(rowLevel.number).toBe(5)
  })
})

describe('StateRepository archived projects', () => {
  it('keeps an archived project and its board through a save and reopen', async () => {
    const userDataPath = freshUserDataPath()
    const { repository, projectPath } = await seededRepository(userDataPath)
    const loaded = await repository.getState()
    const archivedProjects = loaded.snapshot.projects.map((project) => ({ ...project, archived: true }))
    await repository.saveState({ ...loaded, snapshot: { ...loaded.snapshot, projects: archivedProjects } })

    const reopened = await openStorage(userDataPath).getState()
    expect(reopened.snapshot.projects.map((project) => [project.path, project.archived])).toEqual([[projectPath, true]])
    expect(reopened.boards?.[projectPath].tickets.map((ticket) => ticket.id)).toEqual(['ticket-a', 'ticket-b'])
  })

  it.skipIf(usesApi)('adds the archived column to a database created before it existed', async () => {
    const userDataPath = freshUserDataPath()
    const { projectPath, olderDatabase } = openSeededDatabaseFile(userDataPath)
    olderDatabase.exec('ALTER TABLE projects DROP COLUMN archived')
    olderDatabase.close()

    const reopened = await openStorage(userDataPath).getState()
    expect(reopened.snapshot.projects.map((project) => [project.path, project.archived])).toEqual([[projectPath, false]])
  })

  it('creates the unassigned lane row the first time it is configured', async () => {
    const userDataPath = freshUserDataPath()
    const repository = openStorage(userDataPath)
    const initial = stateWithBoard()
    const projectPath = initial.snapshot.projects[0].path
    const { unassignedLane: _dropped, ...boardWithoutUnassigned } = initial.boards![projectPath]
    const saved = await repository.saveState({ ...initial, boards: { [projectPath]: boardWithoutUnassigned } })

    const countUnassignedRows = async () =>
      (await queryRows(userDataPath, 'SELECT COUNT(*) AS count FROM swim_lanes WHERE is_unassigned = 1'))[0] as { count: number }
    expect((await countUnassignedRows()).count).toBe(0)

    const agentFilePath = `${projectPath}/agent-context/app-No-status-AgentContext.md`
    const patch = { agentPrompt: 'Triage this.', agentFilePath }
    const updatedBoard = updateLaneInBoard(saved.boards![projectPath], UNASSIGNED_LANE_ID, patch)
    await repository.saveState({ ...saved, boards: { [projectPath]: updatedBoard } })

    const row = (await queryRows(userDataPath, 'SELECT id, agent_file_path FROM swim_lanes WHERE is_unassigned = 1'))[0] as { id: string; agent_file_path: string }
    expect(row).toEqual({ id: UNASSIGNED_LANE_ID, agent_file_path: agentFilePath })
    expect((await reopenedBoard(userDataPath, projectPath)).unassignedLane?.agentFilePath).toBe(agentFilePath)
  })
})

describe('workflow store (#204)', () => {
  const sharedBoards = async (userDataPath: string) => {
    const state = stateWithBoard()
    const sourceProject = state.snapshot.projects[0]
    const otherProject = { ...sourceProject, path: `${sourceProject.path}-other`, name: 'Other' }
    const otherBoard = { lanes: [{ id: 'idea', name: 'Idea', agentPrompt: '', agentFilePath: '' }], tickets: [] }
    await openStorage(userDataPath).saveState({
      ...state,
      snapshot: { ...state.snapshot, projects: [sourceProject, otherProject] },
      boards: { ...state.boards, [otherProject.path]: otherBoard }
    })
    const repository = openStorage(userDataPath)
    const sourcePath = sourceProject.path
    const otherPath = otherProject.path
    const sourcePrompts = new Map<string, LanePrompts>([['PRD', { agent: '# PRD agent', orchestrator: '# PRD orchestrator' }]])
    const otherPrompts = new Map<string, LanePrompts>()
    const releaseState = await cloneAndSwitch(repository, sourcePath, 'Release Flow')
    const releaseId = releaseState.boards?.[sourcePath].activeWorkflowId ?? ''
    return {
      repository,
      sourcePath,
      otherPath,
      releaseId,
      ideaId: workflowLaneId(releaseState, sourcePath, 'Release Flow', 'idea'),
      prdId: workflowLaneId(releaseState, sourcePath, 'Release Flow', 'prd'),
      sourcePrompts,
      otherPrompts,
      sourceFiles: memoryPromptFiles(sourcePrompts),
      otherFiles: memoryPromptFiles(otherPrompts)
    }
  }

  const storeRows = (userDataPath: string) => queryRows(userDataPath, 'SELECT * FROM workflow_store')

  const summaryOf = (state: Phase999State, projectPath: string, name: string) =>
    state.boards?.[projectPath].workflows?.find((workflow) => workflow.name === name)

  afterEach(() => {
    vi.useRealTimers()
  })

  it('publishes stored lanes and prompts, then republishes into the same entry', async () => {
    const userDataPath = freshUserDataPath()
    const { repository, sourcePath, releaseId, ideaId, prdId, sourcePrompts, sourceFiles } = await sharedBoards(userDataPath)
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-01T00:00:00.000Z'))

    const published = await repository.publishWorkflow(sourcePath, releaseId, sourceFiles)
    sourcePrompts.set('PRD', { agent: '# PRD agent v2', orchestrator: '' })
    vi.setSystemTime(new Date('2026-12-02T00:00:00.000Z'))
    const republished = await repository.publishWorkflow(sourcePath, releaseId, sourceFiles)

    const rows = await storeRows(userDataPath)
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({
      workflow_id: releaseId,
      origin_project_path: sourcePath,
      name: 'Release Flow',
      created_at: clockTime('2026-12-01T00:00:00.000Z'),
      updated_at: clockTime('2026-12-02T00:00:00.000Z')
    })
    const lanes = JSON.parse(String(rows[0].lanes_json))
    expect(lanes.map((lane: { id: string }) => lane.id)).toEqual([ideaId, prdId])
    expect(lanes[1]).toMatchObject({ auto_run_model: 'opus', agent_file_path: '', orchestrator_file_path: '' })
    expect(lanes[1]).not.toHaveProperty('project_path')
    expect(lanes[1]).not.toHaveProperty('auto_run_host')
    expect(JSON.parse(String(rows[0].prompts_json))[prdId]).toEqual({ agent: '# PRD agent v2', orchestrator: '' })
    expect(summaryOf(published, sourcePath, 'Release Flow')?.storeEntryId).toBe(rows[0].id)
    expect(summaryOf(republished, sourcePath, 'Release Flow')).toMatchObject({
      storeEntryId: rows[0].id,
      publishedAt: clockTime('2026-12-02T00:00:00.000Z'),
      updatePending: false
    })
    expect(await repository.listWorkflowStore()).toEqual([
      expect.objectContaining({ id: rows[0].id, name: 'Release Flow', laneCount: 2, originProjectPath: sourcePath })
    ])
  })

  it('gives a store-added workflow and a board copy their own numbers, and keeps them through publish, restore and Get update', async () => {
    const userDataPath = freshUserDataPath()
    const { repository, sourcePath, otherPath, releaseId, sourceFiles, otherFiles, otherReleaseId } =
      await linkedFromOtherBoard(userDataPath)
    const numbersOf = async (projectPath: string) =>
      (await repository.workflowSummaries(projectPath)).map((workflow) => workflow.displayNumber)
    const [entry] = await repository.listWorkflowStore()
    const [firstVersion] = await repository.listWorkflowStoreHistory(entry.id)
    const sourceNumbers = await numbersOf(sourcePath)
    const otherNumbers = await numbersOf(otherPath)

    await repository.publishWorkflow(sourcePath, releaseId, sourceFiles)
    await repository.forceWorkflowUpdate(otherPath, otherReleaseId, otherFiles)
    await repository.restoreWorkflowStoreVersion(sourcePath, releaseId, firstVersion.id, sourceFiles)
    expect(await numbersOf(sourcePath)).toEqual(sourceNumbers)
    expect(await numbersOf(otherPath)).toEqual(otherNumbers)

    await repository.addWorkflowFromStore(sourcePath, entry.id, sourceFiles, firstVersion.id)
    const allNumbers = [...await numbersOf(sourcePath), ...await numbersOf(otherPath)]
    expect(allNumbers).toHaveLength(sourceNumbers.length + otherNumbers.length + 1)
    expect(new Set(allNumbers).size).toBe(allNumbers.length)
  })

  const linkedFromOtherBoard = async (userDataPath: string) => {
    const boards = await sharedBoards(userDataPath)
    const { repository, sourcePath, otherPath, releaseId, sourceFiles, otherFiles } = boards
    await repository.publishWorkflow(sourcePath, releaseId, sourceFiles)
    const [originalEntry] = await storeRows(userDataPath)
    const added = await repository.addWorkflowFromStore(otherPath, String(originalEntry.id), otherFiles)
    const otherReleaseId = summaryOf(added, otherPath, 'Release Flow')?.id ?? ''
    return { ...boards, originalEntry, otherReleaseId }
  }

  it('Republish → Overwrite from another board updates the shared entry in place', async () => {
    const userDataPath = freshUserDataPath()
    const { repository, sourcePath, otherPath, otherReleaseId, otherFiles, originalEntry } = await linkedFromOtherBoard(userDataPath)
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-05T00:00:00.000Z'))
    await repository.renameWorkflow(otherPath, otherReleaseId, 'Release Flow v2')

    const overwritten = await repository.publishWorkflow(otherPath, otherReleaseId, otherFiles, 'overwrite')

    const rows = await storeRows(userDataPath)
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({
      id: originalEntry.id,
      origin_project_path: sourcePath,
      name: 'Release Flow v2',
      updated_at: clockTime('2026-12-05T00:00:00.000Z')
    })
    expect(await repository.listWorkflowStoreHistory(String(originalEntry.id))).toHaveLength(2)
    expect(summaryOf(overwritten, otherPath, 'Release Flow v2')?.storeEntryId).toBe(originalEntry.id)
  })

  it('Republish → Publish as new adds a separate entry from this board and relinks only it', async () => {
    const userDataPath = freshUserDataPath()
    const { repository, sourcePath, otherPath, otherReleaseId, otherFiles, originalEntry } = await linkedFromOtherBoard(userDataPath)

    const publishedAsNew = await repository.publishWorkflow(otherPath, otherReleaseId, otherFiles, 'new')

    const rows = await storeRows(userDataPath)
    expect(rows).toHaveLength(2)
    expect(rows.find((row) => row.id === originalEntry.id)).toEqual(originalEntry)
    const newEntry = rows.find((row) => row.id !== originalEntry.id)!
    expect(newEntry).toMatchObject({ workflow_id: otherReleaseId, origin_project_path: otherPath, name: 'Release Flow' })
    expect(await repository.listWorkflowStoreHistory(String(newEntry.id))).toHaveLength(1)
    expect(await repository.listWorkflowStoreHistory(String(originalEntry.id))).toHaveLength(1)
    expect(summaryOf(publishedAsNew, otherPath, 'Release Flow')?.storeEntryId).toBe(newEntry.id)
    expect(summaryOf(publishedAsNew, sourcePath, 'Release Flow')?.storeEntryId).toBe(originalEntry.id)
  })

  it('keeps the store entry when its board workflow is deleted, so it can be added again', async () => {
    const userDataPath = freshUserDataPath()
    const { repository, sourcePath, releaseId, sourceFiles } = await sharedBoards(userDataPath)
    await repository.publishWorkflow(sourcePath, releaseId, sourceFiles)
    const [entry] = await repository.listWorkflowStore()

    await repository.deleteWorkflow(sourcePath, releaseId)

    expect(await repository.listWorkflowStore()).toEqual([entry])
    const readded = await repository.addWorkflowFromStore(sourcePath, entry.id, sourceFiles)
    expect(summaryOf(readded, sourcePath, 'Release Flow')?.storeEntryId).toBe(entry.id)
  })

  it('publishes lane edits straight away, with no Save step', async () => {
    const userDataPath = freshUserDataPath()
    const { repository, sourcePath, releaseId, prdId, sourceFiles } = await sharedBoards(userDataPath)

    await repository.updateSwimLane(sourcePath, prdId, { autoRunModel: 'sonnet' })
    await repository.publishWorkflow(sourcePath, releaseId, sourceFiles)

    const [entry] = await storeRows(userDataPath)
    expect(String(entry.lanes_json)).toContain('"auto_run_model":"sonnet"')
  })

  it('refuses an empty or unknown workflow', async () => {
    const userDataPath = freshUserDataPath()
    const { repository, sourcePath, sourceFiles } = await sharedBoards(userDataPath)

    const blankId = workflowIdNamed(await createAndSwitch(repository, sourcePath, 'Blank'), sourcePath, 'Blank')
    await expect(repository.publishWorkflow(sourcePath, blankId, sourceFiles)).rejects.toThrow('Add lanes')
    await expect(repository.publishWorkflow(sourcePath, 'ghost', sourceFiles)).rejects.toThrow('does not exist')
    expect(await storeRows(userDataPath)).toEqual([])
  })

  it('adds a published workflow to another board with its lanes and prompts, keeping the active workflow', async () => {
    const userDataPath = freshUserDataPath()
    const { repository, sourcePath, otherPath, releaseId, ideaId, prdId, sourceFiles, otherPrompts, otherFiles } = await sharedBoards(userDataPath)
    await repository.publishWorkflow(sourcePath, releaseId, sourceFiles)
    const [entry] = await repository.listWorkflowStore()

    const added = await repository.addWorkflowFromStore(otherPath, entry.id, otherFiles)

    const otherBoard = added.boards?.[otherPath]
    expect(otherBoard?.activeWorkflowId).toBe('default')
    expect(otherBoard?.lanes.map((lane) => lane.id)).toEqual(['idea'])
    expect(summaryOf(added, otherPath, 'Release Flow')).toMatchObject({
      lanes: [
        { id: ideaId, name: 'Idea' },
        { id: prdId, name: 'PRD' }
      ],
      storeEntryId: entry.id,
      updatePending: false
    })
    expect(otherPrompts.get('PRD')).toEqual({ agent: '# PRD agent', orchestrator: '# PRD orchestrator' })
    await expect(repository.addWorkflowFromStore(otherPath, entry.id, otherFiles)).rejects.toThrow('already on this board')
  })

  it('refuses a name already on the board, and rolls back when prompts fail to write', async () => {
    const userDataPath = freshUserDataPath()
    const { repository, sourcePath, otherPath, releaseId, sourceFiles } = await sharedBoards(userDataPath)
    await repository.publishWorkflow(sourcePath, releaseId, sourceFiles)
    const [entry] = await repository.listWorkflowStore()
    const failingFiles: WorkflowPromptFiles = {
      read: sourceFiles.read,
      write: () => {
        throw new Error('disk full')
      }
    }

    await expect(repository.addWorkflowFromStore(otherPath, entry.id, failingFiles)).rejects.toThrow('disk full')
    expect((await repository.workflowSummaries(otherPath)).map((workflow) => workflow.name)).toEqual([])
    await cloneAndSwitch(repository, otherPath, 'release flow')
    await expect(repository.addWorkflowFromStore(otherPath, entry.id, sourceFiles)).rejects.toThrow('already exists')
  })

  it('deletes an entry and unlinks every board, keeping their lanes', async () => {
    const userDataPath = freshUserDataPath()
    const { repository, sourcePath, otherPath, releaseId, ideaId, prdId, sourceFiles, otherFiles } = await sharedBoards(userDataPath)
    await repository.publishWorkflow(sourcePath, releaseId, sourceFiles)
    const [entry] = await repository.listWorkflowStore()
    await repository.addWorkflowFromStore(otherPath, entry.id, otherFiles)

    const afterDelete = await repository.deleteWorkflowStoreEntry(entry.id)

    expect(await repository.listWorkflowStore()).toEqual([])
    for (const projectPath of [sourcePath, otherPath]) {
      const release = summaryOf(afterDelete, projectPath, 'Release Flow')
      expect(release?.storeEntryId).toBeUndefined()
      expect(release?.lanes.map((lane) => lane.id)).toEqual([ideaId, prdId])
    }
  })

  it('pulls a republish into a linked board, and only after a republish', async () => {
    const userDataPath = freshUserDataPath()
    const { repository, sourcePath, otherPath, releaseId, prdId, sourcePrompts, sourceFiles, otherPrompts, otherFiles } =
      await sharedBoards(userDataPath)
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-01T00:00:00.000Z'))
    await repository.publishWorkflow(sourcePath, releaseId, sourceFiles)
    const [entry] = await repository.listWorkflowStore()
    await repository.addWorkflowFromStore(otherPath, entry.id, otherFiles)

    sourcePrompts.set('PRD', { agent: '# PRD agent v2', orchestrator: '# PRD orchestrator' })
    await repository.updateSwimLane(sourcePath, prdId, { autoRunModel: 'sonnet' })
    expect(await repository.boardsWithWorkflowUpdates()).toEqual([])
    await pullWorkflowUpdates(repository, otherPath, otherFiles)
    expect(otherPrompts.get('PRD')?.agent).toBe('# PRD agent')

    vi.setSystemTime(new Date('2026-12-02T00:00:00.000Z'))
    await repository.publishWorkflow(sourcePath, releaseId, sourceFiles)
    expect(await repository.boardsWithWorkflowUpdates()).toEqual([otherPath])
    await pullWorkflowUpdates(repository, otherPath, otherFiles)

    expect(otherPrompts.get('PRD')?.agent).toBe('# PRD agent v2')
    expect(await repository.boardsWithWorkflowUpdates()).toEqual([])
    const otherReleaseId = summaryOf(await repository.getState(), otherPath, 'Release Flow')?.id ?? ''
    const switched = await repository.activateWorkflow(otherPath, otherReleaseId)
    expect(switched.boards?.[otherPath].lanes.find((lane) => lane.id === prdId)?.autoRunModel).toBe('sonnet')
  })

  it('replaces unpublished prompt edits on pull, and so does Get update (#472)', async () => {
    const userDataPath = freshUserDataPath()
    const { repository, sourcePath, otherPath, releaseId, sourcePrompts, sourceFiles, otherPrompts, otherFiles } =
      await sharedBoards(userDataPath)
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-01T00:00:00.000Z'))
    await repository.publishWorkflow(sourcePath, releaseId, sourceFiles)
    const [entry] = await repository.listWorkflowStore()
    await repository.addWorkflowFromStore(otherPath, entry.id, otherFiles)
    const otherReleaseId = summaryOf(await repository.getState(), otherPath, 'Release Flow')?.id ?? ''

    otherPrompts.set('PRD', { agent: '# Local edit', orchestrator: '' })
    sourcePrompts.set('PRD', { agent: '# PRD agent v2', orchestrator: '' })
    vi.setSystemTime(new Date('2026-12-02T00:00:00.000Z'))
    await repository.publishWorkflow(sourcePath, releaseId, sourceFiles)
    await expect(repository.publishWorkflow(otherPath, otherReleaseId, otherFiles)).rejects.toThrow('Get the update first')
    await pullWorkflowUpdates(repository, otherPath, otherFiles)

    expect(otherPrompts.get('PRD')?.agent).toBe('# PRD agent v2')
    expect(summaryOf(await repository.getState(), otherPath, 'Release Flow')?.updatePending).toBe(false)

    otherPrompts.set('PRD', { agent: '# Second local edit', orchestrator: '' })
    const updated = await repository.forceWorkflowUpdate(otherPath, otherReleaseId, otherFiles)
    expect(otherPrompts.get('PRD')?.agent).toBe('# PRD agent v2')
    expect(summaryOf(updated, otherPath, 'Release Flow')?.updatePending).toBe(false)
  })

  it('lists a locked workflow apart from the unlocked ones, and clones it once (#475)', async () => {
    const userDataPath = freshUserDataPath()
    const { repository, sourcePath, otherPath, releaseId, prdId, sourceFiles, otherFiles } = await sharedBoards(userDataPath)
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-01T00:00:00.000Z') })
    await repository.publishWorkflow(sourcePath, releaseId, sourceFiles)
    await repository.renameWorkflow(sourcePath, 'default', 'Main Flow')
    await repository.publishWorkflow(sourcePath, 'default', sourceFiles)
    for (const entry of await repository.listWorkflowStore()) await repository.addWorkflowFromStore(otherPath, entry.id, otherFiles)
    const linked = (await repository.getState()).boards![otherPath].workflows!.filter((workflow) => workflow.storeEntryId)
    const lockedId = linked.find((workflow) => workflow.name === 'Release Flow')!.id
    const unlockedId = linked.find((workflow) => workflow.name !== 'Release Flow')!.id
    expect(linked.map((workflow) => Boolean(workflow.locked))).toEqual([false, false])
    await repository.setWorkflowLocked(otherPath, lockedId, true)

    vi.setSystemTime(new Date('2026-12-02T00:00:00.000Z'))
    await repository.updateWorkflowLane(sourcePath, releaseId, prdId, { agentPrompt: 'v2' })
    await repository.updateWorkflowLane(sourcePath, 'default', 'prd', { agentPrompt: 'v2' })
    await repository.publishWorkflow(sourcePath, releaseId, sourceFiles)
    await repository.publishWorkflow(sourcePath, 'default', sourceFiles)
    await pullWorkflowUpdates(repository, otherPath, otherFiles)

    const pendingOf = async (workflowId: string) =>
      (await repository.getState()).boards![otherPath].workflows!.find((workflow) => workflow.id === workflowId)?.updatePending
    expect(await pendingOf(lockedId)).toBe(true)
    expect(await pendingOf(unlockedId)).toBe(false)
    expect(await repository.boardsWithWorkflowUpdates()).toEqual([otherPath])
    expect(await repository.outdatedLinkedWorkflowIds(otherPath)).toEqual([])
    expect(await repository.outdatedLockedWorkflowIds(otherPath)).toEqual([lockedId])

    await repository.cloneLockedWorkflow(otherPath, lockedId, otherFiles)
    await repository.cloneLockedWorkflow(otherPath, lockedId, otherFiles)
    const { workflows } = (await repository.getState()).boards![otherPath]
    const clones = workflows!.filter((workflow) => workflow.name.startsWith('Release Flow - '))
    expect(clones.map(({ id, locked, storeEntryId }) => ({ id, locked, storeEntryId }))).toEqual([{ id: lockedId, locked: true }])
    expect(workflows!.filter((workflow) => workflow.name === 'Release Flow')).toHaveLength(1)
    expect(await repository.boardsWithWorkflowUpdates()).toEqual([])
  })

  it('leaves a locked workflow with unreadable lanes waiting (#475)', async () => {
    if (usesApi) return
    const userDataPath = freshUserDataPath()
    const { repository, sourcePath, otherPath, releaseId, sourceFiles, otherFiles } = await sharedBoards(userDataPath)
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-01T00:00:00.000Z') })
    await repository.publishWorkflow(sourcePath, releaseId, sourceFiles)
    const [entry] = await repository.listWorkflowStore()
    await repository.addWorkflowFromStore(otherPath, entry.id, otherFiles)
    const lockedId = summaryOf(await repository.getState(), otherPath, 'Release Flow')!.id
    await repository.setWorkflowLocked(otherPath, lockedId, true)
    vi.setSystemTime(new Date('2026-12-02T00:00:00.000Z'))
    await repository.publishWorkflow(sourcePath, releaseId, sourceFiles)
    const database = new DatabaseSync(path.join(userDataPath, 'phase999.sqlite'))
    database.prepare("UPDATE workflows SET lanes_json = '{}' WHERE id = ?").run(lockedId)
    database.close()

    await expect(repository.cloneLockedWorkflow(otherPath, lockedId, otherFiles)).rejects.toThrow('Workflow lanes are not a list.')

    expect(await repository.outdatedLockedWorkflowIds(otherPath)).toEqual([lockedId])
    const [stored] = await queryRows(userDataPath, 'SELECT name, lanes_json FROM workflows WHERE id = ?', [lockedId])
    expect(stored).toEqual({ name: 'Release Flow', lanes_json: '{}' })
  })

  it('clears the swimlane links of the clone and keeps them on the original (#475)', async () => {
    const userDataPath = freshUserDataPath()
    const { repository, sourcePath, otherPath, releaseId, prdId, sourceFiles, otherFiles } = await sharedBoards(userDataPath)
    await repository.publishWorkflow(sourcePath, releaseId, sourceFiles)
    const [entry] = await repository.listWorkflowStore()
    await repository.addWorkflowFromStore(otherPath, entry.id, otherFiles)
    const lockedId = summaryOf(await repository.getState(), otherPath, 'Release Flow')!.id
    await repository.activateWorkflow(otherPath, lockedId)
    await repository.publishLane(otherPath, prdId, otherFiles)
    await repository.setWorkflowLocked(otherPath, lockedId, true)
    await new Promise((resolve) => setTimeout(resolve, 2))
    await repository.publishWorkflow(sourcePath, releaseId, sourceFiles)

    await repository.cloneLockedWorkflow(otherPath, lockedId, otherFiles)

    const cloned = await repository.getState()
    expect(cloned.boards![otherPath].laneStoreLinks ?? {}).toEqual({})
    const originalId = summaryOf(cloned, otherPath, 'Release Flow')!.id
    const switched = await repository.activateWorkflow(otherPath, originalId)
    expect(Object.keys(switched.boards![otherPath].laneStoreLinks ?? {})).toEqual([prdId])
    const switchedBack = await repository.activateWorkflow(otherPath, lockedId)
    expect(switchedBack.boards![otherPath].laneStoreLinks ?? {}).toEqual({})
  })

  it('lets any linked board republish the same entry, and the publisher pulls it into its active workflow', async () => {
    const userDataPath = freshUserDataPath()
    const { repository, sourcePath, otherPath, releaseId, sourcePrompts, sourceFiles, otherPrompts, otherFiles } =
      await sharedBoards(userDataPath)
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-01T00:00:00.000Z'))
    await repository.publishWorkflow(sourcePath, releaseId, sourceFiles)
    const [entry] = await repository.listWorkflowStore()
    await repository.addWorkflowFromStore(otherPath, entry.id, otherFiles)
    const otherReleaseId = summaryOf(await repository.getState(), otherPath, 'Release Flow')?.id ?? ''

    otherPrompts.set('Idea', { agent: '# Idea from other', orchestrator: '' })
    vi.setSystemTime(new Date('2026-12-02T00:00:00.000Z'))
    await repository.publishWorkflow(otherPath, otherReleaseId, otherFiles)
    await pullWorkflowUpdates(repository, sourcePath, sourceFiles)

    expect(await storeRows(userDataPath)).toHaveLength(1)
    expect(sourcePrompts.get('Idea')?.agent).toBe('# Idea from other')
    const sourceState = await repository.getState()
    expect(sourceState.boards?.[sourcePath].activeWorkflowId).toBe(releaseId)
    expect(summaryOf(sourceState, sourcePath, 'Release Flow')).toMatchObject({ updatePending: false })
  })

  it('lists a workflow published from any board for every board, and a linked republish updates that one entry', async () => {
    const userDataPath = freshUserDataPath()
    const { repository, sourcePath, otherPath, sourceFiles, otherFiles } = await sharedBoards(userDataPath)
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-01T00:00:00.000Z'))
    const otherFlowId = workflowIdNamed(await repository.cloneWorkflow(otherPath, 'Other Flow'), otherPath, 'Other Flow')
    await repository.publishWorkflow(otherPath, otherFlowId, otherFiles)

    const [published] = await openStorage(userDataPath).listWorkflowStore()
    expect(published).toMatchObject({ name: 'Other Flow', originProjectPath: otherPath })
    await repository.addWorkflowFromStore(sourcePath, published.id, sourceFiles)
    const sourceCopyId = summaryOf(await repository.getState(), sourcePath, 'Other Flow')?.id ?? ''
    await repository.renameWorkflow(sourcePath, sourceCopyId, 'Shared Flow')
    vi.setSystemTime(new Date('2026-12-02T00:00:00.000Z'))
    await repository.publishWorkflow(sourcePath, sourceCopyId, sourceFiles)

    expect(await openStorage(userDataPath).listWorkflowStore()).toEqual([
      expect.objectContaining({
        id: published.id,
        name: 'Shared Flow',
        originProjectPath: otherPath,
        updatedAt: clockTime('2026-12-02T00:00:00.000Z')
      })
    ])
  })

  it('replaces unpublished lane edits of the active workflow on pull (#472)', async () => {
    const userDataPath = freshUserDataPath()
    const { repository, sourcePath, otherPath, releaseId, ideaId, sourceFiles, otherFiles } = await sharedBoards(userDataPath)
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-01T00:00:00.000Z'))
    await repository.publishWorkflow(sourcePath, releaseId, sourceFiles)
    const [entry] = await repository.listWorkflowStore()
    await repository.addWorkflowFromStore(otherPath, entry.id, otherFiles)
    const otherReleaseId = summaryOf(await repository.getState(), otherPath, 'Release Flow')?.id ?? ''
    vi.setSystemTime(new Date('2026-12-02T00:00:00.000Z'))
    await repository.publishWorkflow(otherPath, otherReleaseId, otherFiles)

    await repository.updateSwimLane(sourcePath, ideaId, { autoRunModel: 'haiku' })
    await pullWorkflowUpdates(repository, sourcePath, sourceFiles)

    const updated = await repository.getState()
    expect(summaryOf(updated, sourcePath, 'Release Flow')).toMatchObject({ updatePending: false })
    expect(updated.boards?.[sourcePath].lanes.find((lane) => lane.id === ideaId)?.autoRunModel).not.toBe('haiku')

    await repository.updateSwimLane(sourcePath, ideaId, { autoRunModel: 'sonnet' })
    await repository.pullWorkflowUpdate(sourcePath, releaseId, sourceFiles)
    expect((await repository.lane(sourcePath, ideaId))?.autoRunModel).toBe('sonnet')
  })

  it.skipIf(usesApi)('keeps a board-only path that an outside writer set on the active workflow (#472)', async () => {
    const userDataPath = freshUserDataPath()
    const { repository, sourcePath, otherPath, releaseId, prdId, sourceFiles, otherFiles } = await sharedBoards(userDataPath)
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-01T00:00:00.000Z') })
    await repository.publishWorkflow(sourcePath, releaseId, sourceFiles)
    const [entry] = await repository.listWorkflowStore()
    await repository.addWorkflowFromStore(otherPath, entry.id, otherFiles)
    const otherReleaseId = summaryOf(await repository.getState(), otherPath, 'Release Flow')?.id ?? ''
    const outsideWriter = new DatabaseSync(path.join(userDataPath, DATABASE_FILE_NAME))
    outsideWriter.prepare("UPDATE swim_lanes SET agent_script_path = 'mine.sh' WHERE project_path = ? AND id = ?").run(sourcePath, prdId)
    outsideWriter.close()
    vi.setSystemTime(new Date('2026-12-02T00:00:00.000Z'))
    await repository.publishWorkflow(otherPath, otherReleaseId, otherFiles)

    await pullWorkflowUpdates(repository, sourcePath, sourceFiles)

    expect((await repository.lane(sourcePath, prdId))?.agentScriptPath).toBe('mine.sh')
  })

  describe('publish history (#205)', () => {
    const versionRows = (userDataPath: string) =>
      queryRows(userDataPath, 'SELECT * FROM workflow_store_versions ORDER BY published_at')

    const publishTwice = async (userDataPath: string) => {
      const boards = await sharedBoards(userDataPath)
      const { repository, sourcePath, releaseId, sourcePrompts, sourceFiles } = boards
      vi.useFakeTimers({ toFake: ['Date'] })
      vi.setSystemTime(new Date('2026-12-01T00:00:00.000Z'))
      await repository.publishWorkflow(sourcePath, releaseId, sourceFiles)
      sourcePrompts.set('PRD', { agent: '# PRD agent v2', orchestrator: '' })
      vi.setSystemTime(new Date('2026-12-02T00:00:00.000Z'))
      await repository.publishWorkflow(sourcePath, releaseId, sourceFiles)
      const [entry] = await repository.listWorkflowStore()
      const [second, first] = await repository.listWorkflowStoreHistory(entry.id)
      return { ...boards, entry, first, second }
    }

    it('keeps every publish as a version, newest first, marking the current one', async () => {
      const userDataPath = freshUserDataPath()
      const { repository, sourcePath, prdId, entry } = await publishTwice(userDataPath)

      expect(await repository.listWorkflowStoreHistory(entry.id)).toEqual([
        expect.objectContaining({
          versionNumber: 2,
          publishedAt: clockTime('2026-12-02T00:00:00.000Z'),
          publishedByProjectPath: sourcePath,
          isCurrent: true
        }),
        expect.objectContaining({ versionNumber: 1, publishedAt: clockTime('2026-12-01T00:00:00.000Z'), isCurrent: false })
      ])
      const prompts = (await versionRows(userDataPath)).map((row) => JSON.parse(String(row.prompts_json))[prdId].agent)
      expect(prompts).toEqual(['# PRD agent', '# PRD agent v2'])
    })

    it('restores an old version from another linked board as a new current version', async () => {
      const userDataPath = freshUserDataPath()
      const { repository, sourcePath, otherPath, sourcePrompts, sourceFiles, otherPrompts, otherFiles, entry, first } =
        await publishTwice(userDataPath)
      await repository.addWorkflowFromStore(otherPath, entry.id, otherFiles)
      const otherReleaseId = summaryOf(await repository.getState(), otherPath, 'Release Flow')?.id ?? ''
      vi.setSystemTime(new Date('2026-12-03T00:00:00.000Z'))

      const restored = await repository.restoreWorkflowStoreVersion(otherPath, otherReleaseId, first.id, otherFiles)

      const history = await repository.listWorkflowStoreHistory(entry.id)
      expect(history.map((version) => version.versionNumber)).toEqual([3, 2, 1])
      expect(history[0]).toMatchObject({ publishedByProjectPath: otherPath, publishedAt: clockTime('2026-12-03T00:00:00.000Z') })
      expect((await storeRows(userDataPath))[0]).toMatchObject({ updated_at: clockTime('2026-12-03T00:00:00.000Z') })
      expect(otherPrompts.get('PRD')?.agent).toBe('# PRD agent')
      expect(summaryOf(restored, otherPath, 'Release Flow')).toMatchObject({ updatePending: false })
      expect(await repository.boardsWithWorkflowUpdates()).toEqual([sourcePath])
      await pullWorkflowUpdates(repository, sourcePath, sourceFiles)
      expect(sourcePrompts.get('PRD')?.agent).toBe('# PRD agent')
    })

    it('refuses to restore the current version, a foreign version, or over unpublished edits', async () => {
      const userDataPath = freshUserDataPath()
      const { repository, sourcePath, releaseId, prdId, sourcePrompts, sourceFiles, first, second } = await publishTwice(userDataPath)
      const restore = (versionId: string) =>
        repository.restoreWorkflowStoreVersion(sourcePath, releaseId, versionId, sourceFiles)

      await expect(restore(second.id)).rejects.toThrow('already current')
      await expect(restore('ghost')).rejects.toThrow("not in this workflow's history")

      sourcePrompts.set('PRD', { agent: '# unpublished', orchestrator: '' })
      await expect(restore(first.id)).rejects.toThrow('Publish this workflow')
      sourcePrompts.set('PRD', { agent: '# PRD agent v2', orchestrator: '' })

      await repository.updateSwimLane(sourcePath, prdId, { autoRunModel: 'sonnet' })
      await expect(restore(first.id)).rejects.toThrow('Publish this workflow')
      expect(await versionRows(userDataPath)).toHaveLength(2)
    })

    it('refuses to restore while the board is behind the store', async () => {
      const userDataPath = freshUserDataPath()
      const { repository, sourcePath, otherPath, releaseId, sourceFiles, otherFiles, entry, first } =
        await publishTwice(userDataPath)
      await repository.addWorkflowFromStore(otherPath, entry.id, otherFiles)
      const otherReleaseId = summaryOf(await repository.getState(), otherPath, 'Release Flow')?.id ?? ''
      vi.setSystemTime(new Date('2026-12-03T00:00:00.000Z'))
      await repository.restoreWorkflowStoreVersion(sourcePath, releaseId, first.id, sourceFiles)

      await expect(repository.restoreWorkflowStoreVersion(otherPath, otherReleaseId, first.id, otherFiles)).rejects.toThrow(
        'Get the update first'
      )
    })

    it('copies a version onto a board as a new unlinked workflow', async () => {
      const userDataPath = freshUserDataPath()
      const { repository, ideaId, prdId, sourcePrompts, otherPath, otherPrompts, otherFiles, entry, first } = await publishTwice(userDataPath)

      const copied = await repository.addWorkflowFromStore(otherPath, entry.id, otherFiles, first.id)

      const copy = summaryOf(copied, otherPath, 'Release Flow (v1)')
      expect(copy?.lanes.map((lane) => lane.id)).toEqual([ideaId, prdId])
      expect(copy?.storeEntryId).toBeUndefined()
      expect(otherPrompts.get('PRD')?.agent).toBe('# PRD agent')
      expect(sourcePrompts.get('PRD')?.agent).toBe('# PRD agent v2')
      await expect(repository.addWorkflowFromStore(otherPath, entry.id, otherFiles, first.id)).rejects.toThrow('already exists')
      await expect(repository.addWorkflowFromStore(otherPath, entry.id, otherFiles, 'ghost')).rejects.toThrow(
        "not in this workflow's history"
      )
    })

    it('deletes the history with the store entry', async () => {
      const userDataPath = freshUserDataPath()
      const { repository, entry } = await publishTwice(userDataPath)

      await repository.deleteWorkflowStoreEntry(entry.id)

      expect(await versionRows(userDataPath)).toEqual([])
    })

    it.skipIf(usesApi)('backfills one version for a store entry published before history existed, once', async () => {
      const userDataPath = freshUserDataPath()
      const { repository, sourcePath, releaseId, sourceFiles } = await sharedBoards(userDataPath)
      await repository.publishWorkflow(sourcePath, releaseId, sourceFiles)
      repository.close()
      const database = new DatabaseSync(path.join(userDataPath, DATABASE_FILE_NAME))
      database.exec('DELETE FROM workflow_store_versions')
      database.close()

      openStorage(userDataPath).close()
      const reopened = openStorage(userDataPath)

      const [entry] = await reopened.listWorkflowStore()
      expect(await reopened.listWorkflowStoreHistory(entry.id)).toEqual([
        expect.objectContaining({ versionNumber: 1, publishedAt: entry.updatedAt, publishedByProjectPath: sourcePath })
      ])
    })
  })
})

describe('Next Lane rules (#218)', () => {
  const rows = [
    { rule: 'needs design', laneId: 'prd' },
    { rule: 'half typed', laneId: '' }
  ]

  it('round-trips ticket and lane rule rows', async () => {
    const userDataPath = freshUserDataPath()
    const { repository, projectPath } = await seededRepository(userDataPath)
    const ticketId = (await reopenedBoard(userDataPath, projectPath)).tickets[0].id
    await repository.updateSwimLane(projectPath, 'idea', { nextLaneRules: rows })
    await repository.updateTicket(ticketId, { nextLaneRules: rows })

    const board = await reopenedBoard(userDataPath, projectPath)
    expect(board.lanes.find((lane) => lane.id === 'idea')?.nextLaneRules).toEqual(rows)
    expect(board.tickets.find((ticket) => ticket.id === ticketId)?.nextLaneRules).toEqual(rows)

    await repository.updateTicket(ticketId, { nextLaneRules: null })
    const cleared = (await reopenedBoard(userDataPath, projectPath)).tickets.find((ticket) => ticket.id === ticketId)
    expect(cleared?.nextLaneRules).toBeUndefined()
  })

  it.skipIf(usesApi)('adds the columns to a database created before them, loading no rules', async () => {
    const userDataPath = freshUserDataPath()
    const { projectPath, olderDatabase } = openSeededDatabaseFile(userDataPath)
    olderDatabase.exec('ALTER TABLE swim_lanes DROP COLUMN next_lane_rules_json')
    olderDatabase.exec('DROP TRIGGER tickets_next_lane_on_move')
    olderDatabase.exec('ALTER TABLE tickets DROP COLUMN next_lane_rules_json')
    olderDatabase.close()

    const board = await reopenedBoard(userDataPath, projectPath)
    expect(board.lanes.every((lane) => lane.nextLaneRules === undefined)).toBe(true)
    expect(board.tickets.every((ticket) => ticket.nextLaneRules === undefined)).toBe(true)
  })

  it.skipIf(usesApi)('loads no rules from invalid JSON and drops malformed rows', async () => {
    const userDataPath = freshUserDataPath()
    const { projectPath } = await seededRepository(userDataPath)
    const database = new DatabaseSync(path.join(userDataPath, DATABASE_FILE_NAME))
    database.prepare("UPDATE swim_lanes SET next_lane_rules_json = 'not json' WHERE project_path = ? AND id = 'idea'").run(projectPath)
    database
      .prepare(`UPDATE swim_lanes SET next_lane_rules_json = ? WHERE project_path = ? AND id = 'prd'`)
      .run(JSON.stringify([{ rule: 'ok', laneId: 'idea' }, { rule: 3 }]), projectPath)
    database.close()

    const lanes = (await reopenedBoard(userDataPath, projectPath)).lanes
    expect(lanes.find((lane) => lane.id === 'idea')?.nextLaneRules).toBeUndefined()
    expect(lanes.find((lane) => lane.id === 'prd')?.nextLaneRules).toEqual([{ rule: 'ok', laneId: 'idea' }])
  })

  it('keeps each workflow its own lane rules through a clone and switch', async () => {
    const userDataPath = freshUserDataPath()
    const { repository, projectPath } = await seededRepository(userDataPath)
    const ideaRules = async () => laneWithBaseId((await reopenedBoard(userDataPath, projectPath)).lanes, 'idea')?.nextLaneRules
    await repository.updateSwimLane(projectPath, 'idea', { nextLaneRules: rows })
    const cloned = await cloneAndSwitch(repository, projectPath, 'Copy')
    const cloneId = cloned.boards?.[projectPath]?.activeWorkflowId ?? ''
    await repository.updateSwimLane(projectPath, workflowLaneId(cloned, projectPath, 'Copy', 'idea'), { nextLaneRules: null })

    await repository.activateWorkflow(projectPath, 'default')
    expect(await ideaRules()).toEqual(rows)
    await repository.activateWorkflow(projectPath, cloneId)
    expect(await ideaRules()).toBeUndefined()
  })

  it('keeps only on-board rule rows when a stored lane is added to another board', async () => {
    const userDataPath = freshUserDataPath()
    const state = stateWithBoard()
    const sourceProject = state.snapshot.projects[0]
    const otherProject = { ...sourceProject, path: `${sourceProject.path}-other`, name: 'Other' }
    const otherBoard = { lanes: [{ id: 'idea', name: 'Idea', agentPrompt: '', agentFilePath: '' }], tickets: [] }
    await openStorage(userDataPath).saveState({
      ...state,
      snapshot: { ...state.snapshot, projects: [sourceProject, otherProject] },
      boards: { ...state.boards, [otherProject.path]: otherBoard }
    })
    const repository = openStorage(userDataPath)
    await repository.createSwimLane(sourceProject.path, { id: 'qa', name: 'QA', agentPrompt: '', agentFilePath: '' })
    await repository.updateSwimLane(sourceProject.path, 'prd', {
      nextLaneRules: [
        { rule: 'back to ideas', laneId: 'idea' },
        { rule: 'triage', laneId: UNASSIGNED_LANE_ID },
        { rule: 'needs qa', laneId: 'qa' }
      ]
    })
    const promptFiles = memoryPromptFiles(new Map())
    await repository.publishLane(sourceProject.path, 'prd', promptFiles)
    const [entry] = await repository.listLaneStore()

    await repository.addLaneFromStore(otherProject.path, entry.id, promptFiles)

    const added = (await reopenedBoard(userDataPath, otherProject.path)).lanes.find((lane) => lane.id === 'prd')
    expect(added?.nextLaneRules).toEqual([
      { rule: 'back to ideas', laneId: 'idea' },
      { rule: 'triage', laneId: UNASSIGNED_LANE_ID }
    ])
  })
})

describe('switching workflows while agents run (#293)', () => {
  it('keeps agent writes to a ticket on the workflow the board is not showing', async () => {
    const userDataPath = freshUserDataPath()
    const state = stateWithBoard()
    const projectPath = state.snapshot.projects[0].path
    await openStorage(userDataPath).saveState(state)
    const repository = openStorage(userDataPath)
    const runningRun = { at: '2026-12-01T00:00:00.000Z', laneId: 'idea', output: '', status: 'running' as const }
    await repository.updateTicket('ticket-a', { agentRun: runningRun })

    const onHotfix = await createAndSwitch(repository, projectPath, 'Hotfix')
    expect(onHotfix.boards?.[projectPath].lanes.map((lane) => lane.id)).toEqual([])
    const finishedRun = { ...runningRun, output: 'done', status: 'succeeded' as const, succeeded: true }
    await repository.updateTicket('ticket-a', {
      laneId: 'prd',
      agentRun: finishedRun,
      pullRequestUrl: 'https://github.com/o/r/pull/9',
      pullRequestState: 'open'
    })

    const backOnDefault = await repository.activateWorkflow(projectPath, 'default')

    const board = backOnDefault.boards?.[projectPath]
    expect(board?.lanes.map((lane) => lane.id)).toEqual(['idea', 'prd'])
    expect(board?.tickets.find((ticket) => ticket.id === 'ticket-a')).toMatchObject({
      laneId: 'prd',
      agentRun: finishedRun,
      pullRequestUrl: 'https://github.com/o/r/pull/9',
      pullRequestState: 'open'
    })
  })
})

describe('moveReleasedTickets', () => {
  const openReleaseBoard = async () => {
    const userDataPath = freshUserDataPath()
    const repository = openStorage(userDataPath)
    const state = stateWithBoard()
    const [projectPath] = Object.keys(state.boards ?? {})
    const lanes = ['in-dev', 'in-production'].map((id) => ({ id, name: id, agentPrompt: '', agentFilePath: '' }))
    const ticket = (id: string, number: number, laneId: string) =>
      ({ id, number, laneId, title: id, description: '', createdAt: '2026-01-01T00:00:00.000Z' })
    const tickets = [ticket('a', 1, 'in-dev'), ticket('b', 2, 'in-dev'), ticket('c', 3, 'in-production')]
    await repository.saveState({ ...state, boards: { [projectPath]: { lanes, tickets } } })
    const placesOf = async (reader: StateStorage) =>
      Object.fromEntries(((await reader.getState()).boards?.[projectPath].tickets ?? []).map(({ id, laneId, version }) => [id, [laneId, version]]))
    return { userDataPath, repository, projectPath, placesOf }
  }

  it('stamps and moves only the batch, and other connections see it', async () => {
    const { userDataPath, repository, projectPath, placesOf } = await openReleaseBoard()
    const windowRepository = openStorage(userDataPath)
    await windowRepository.getState()
    await repository.moveReleasedTickets(projectPath, ['a'], '1.1.0')
    await vi.waitFor(() => expect(windowRepository.hasExternalChanges()).toBe(true))
    expect(await placesOf(windowRepository)).toEqual({
      a: ['in-production', '1.1.0'],
      b: ['in-dev', undefined],
      c: ['in-production', undefined]
    })
  })

  it('rolls the whole batch back when a ticket left the lane or belongs to another project', async () => {
    const { repository, projectPath, placesOf } = await openReleaseBoard()
    const before = await placesOf(repository)
    await expect(repository.moveReleasedTickets(projectPath, ['a', 'c'], '1.1.0')).rejects.toThrow('1 of 2 tickets left the lane')
    await expect(repository.moveReleasedTickets('/elsewhere', ['a'], '1.1.0')).rejects.toThrow(/None were moved|does not exist/)
    expect(await placesOf(repository)).toEqual(before)
  })

  const ticketsOf = async (reader: StateStorage, projectPath: string) =>
    Object.fromEntries(((await reader.getState()).boards?.[projectPath].tickets ?? []).map((ticket) => [ticket.id, ticket]))
  const unconditionalRules = [{ rule: '', laneId: 'in-dev' }]
  const conditionalRules = [{ rule: 'When the tests pass', laneId: 'in-dev' }]
  const oldNextLane = { moveToLaneId: 'in-dev', readyLaneId: 'in-dev', nextLaneRules: unconditionalRules }

  it('#344 clears the old next lane, ready lane and unconditional rule', async () => {
    const { repository, projectPath } = await openReleaseBoard()
    await repository.updateTicket('a', oldNextLane)
    expect((await ticketsOf(repository, projectPath)).a).toMatchObject(oldNextLane)
    await repository.moveReleasedTickets(projectPath, ['a'], '1.1.0')
    const { a } = await ticketsOf(repository, projectPath)
    expect(a).toMatchObject({ laneId: 'in-production', version: '1.1.0' })
    expect([a.moveToLaneId, a.readyLaneId, a.nextLaneRules]).toEqual([undefined, undefined, undefined])
  })

  it('#344 keeps a conditional next lane rule', async () => {
    const { repository, projectPath } = await openReleaseBoard()
    await repository.updateTicket('a', { ...oldNextLane, nextLaneRules: conditionalRules })
    await repository.moveReleasedTickets(projectPath, ['a'], '1.1.0')
    const { a } = await ticketsOf(repository, projectPath)
    expect(a.nextLaneRules).toEqual(conditionalRules)
    expect([a.moveToLaneId, a.readyLaneId]).toEqual([undefined, undefined])
  })

  it('#344 keeps every next lane when one ticket left the lane', async () => {
    const { repository, projectPath } = await openReleaseBoard()
    await repository.updateTicket('a', oldNextLane)
    const before = await ticketsOf(repository, projectPath)
    await expect(repository.moveReleasedTickets(projectPath, ['a', 'c'], '1.1.0')).rejects.toThrow('1 of 2 tickets left the lane')
    expect(await ticketsOf(repository, projectPath)).toEqual(before)
  })

  it('#344 counts a deleted ticket as one that left the lane', async () => {
    const { repository, projectPath } = await openReleaseBoard()
    await repository.updateTicket('a', oldNextLane)
    await repository.deleteTicket('b')
    const before = await ticketsOf(repository, projectPath)
    await expect(repository.moveReleasedTickets(projectPath, ['a', 'b'], '1.1.0')).rejects.toThrow('1 of 2 tickets left the lane')
    expect(await ticketsOf(repository, projectPath)).toEqual(before)
  })

  it('#344 does not bring the old next lane back when a window that was open saves', async () => {
    const { userDataPath, repository, projectPath } = await openReleaseBoard()
    await repository.updateTicket('a', oldNextLane)
    const windowRepository = openStorage(userDataPath)
    const windowState = await windowRepository.getState()
    await repository.moveReleasedTickets(projectPath, ['a'], '1.1.0')
    await windowRepository.saveState(windowState)
    const { a } = await ticketsOf(repository, projectPath)
    expect([a.laneId, a.moveToLaneId, a.readyLaneId, a.nextLaneRules]).toEqual(['in-production', undefined, undefined, undefined])
  })
})

describe('workflow display numbers', () => {
  const EIGHT_DIGITS = /^\d{8}$/
  const numbersByName = (state: Phase999State, projectPath: string) =>
    Object.fromEntries(
      (state.boards?.[projectPath]?.workflows ?? []).map((workflow) => [workflow.name, workflow.displayNumber])
    )

  it('gives built-in, created and cloned workflows different numbers that survive rename, switch and reopen', async () => {
    const userDataPath = freshUserDataPath()
    const { repository, projectPath } = await seededRepository(userDataPath)
    await repository.createEmptyWorkflow(projectPath, 'Blank')
    const cloned = await repository.cloneWorkflow(projectPath, 'Copy')
    const original = numbersByName(cloned, projectPath)
    const originalNumbers = Object.values(original)

    expect(originalNumbers).toHaveLength(3)
    for (const displayNumber of originalNumbers) expect(displayNumber).toMatch(EIGHT_DIGITS)
    expect(new Set(originalNumbers).size).toBe(3)

    const copyId = workflowIdNamed(cloned, projectPath, 'Copy')
    await repository.renameWorkflow(projectPath, copyId, 'Renamed')
    await repository.activateWorkflow(projectPath, copyId)
    const reopened = await openStorage(userDataPath).getState()
    expect(numbersByName(reopened, projectPath)).toEqual({
      'Development Workflow': original['Development Workflow'],
      Blank: original.Blank,
      Renamed: original.Copy
    })
  })

  it.skipIf(usesApi)('opens a database without the column and numbers its stored workflows', async () => {
    const userDataPath = freshUserDataPath()
    const { repository, projectPath } = await seededRepository(userDataPath)
    await repository.cloneWorkflow(projectPath, 'Copy')
    repository.close()
    const database = new DatabaseSync(path.join(userDataPath, DATABASE_FILE_NAME))
    database.exec('DROP INDEX workflows_by_display_number; ALTER TABLE workflows DROP COLUMN display_number')
    database.close()

    const upgraded = numbersByName(await openStorage(userDataPath).getState(), projectPath)

    expect(Object.keys(upgraded)).toEqual(['Development Workflow', 'Copy'])
    expect(upgraded.Copy).toMatch(EIGHT_DIGITS)
    expect(upgraded['Development Workflow']).toMatch(EIGHT_DIGITS)
    expect(upgraded.Copy).not.toBe(upgraded['Development Workflow'])
  })

  it.skipIf(usesApi)('keeps leading zeros and draws again on a collision', async () => {
    const { repository, projectPath } = await seededRepository(freshUserDataPath())
    randomInt.mockReturnValueOnce(42).mockReturnValueOnce(42).mockReturnValueOnce(8923482)

    const created = await repository.createEmptyWorkflow(projectPath, 'Blank')

    expect(numbersByName(created, projectPath)).toEqual({ 'Development Workflow': '00000042', Blank: '08923482' })
  })

  it('adds no workflow at launch, and ensureWorkflow stores one with the lanes and tickets kept', async () => {
    const userDataPath = freshUserDataPath()
    const { projectPath } = await seededRepository(userDataPath)
    const repository = openStorage(userDataPath)
    const boardBefore = (await repository.getState()).boards![projectPath]
    expect(await repository.workflowSummaries(projectPath)).toEqual([])

    const ensured = await repository.ensureWorkflow(projectPath)
    const ensuredAgain = await repository.ensureWorkflow(projectPath)

    const board = ensured.boards![projectPath]
    expect(numbersByName(ensured, projectPath)['Development Workflow']).toMatch(EIGHT_DIGITS)
    expect(numbersByName(ensuredAgain, projectPath)).toEqual(numbersByName(ensured, projectPath))
    expect(board.lanes).toEqual(boardBefore.lanes)
    expect(board.tickets).toEqual(boardBefore.tickets)
  })

  it('leaves a project without lanes out of the boards at launch', async () => {
    const userDataPath = freshUserDataPath()
    const state = stateWithBoard()
    const projectPath = state.snapshot.projects[0].path
    await openStorage(userDataPath).saveState({ ...state, boards: {} })

    const relaunched = openStorage(userDataPath)

    expect(await relaunched.workflowSummaries(projectPath)).toEqual([])
    expect((await relaunched.getState()).boards?.[projectPath]).toBeUndefined()
  })

  it('stores the default lanes with the workflow of a board that was never saved', async () => {
    const state = stateWithBoard()
    const projectPath = state.snapshot.projects[0].path
    const repository = openStorage(freshUserDataPath())
    await repository.saveState({ ...state, boards: {} })

    const board = (await repository.ensureWorkflow(projectPath)).boards![projectPath]

    const defaultLaneIds = createDefaultBoard().lanes.map((lane) => lane.id)
    expect(board.lanes.map((lane) => lane.id)).toEqual(defaultLaneIds)
    expect(board.workflows?.map((workflow) => workflow.lanes.length)).toEqual([defaultLaneIds.length])
    expect(board.lanes.every((lane) => lane.agentFilePath === '')).toBe(true)
  })
})
