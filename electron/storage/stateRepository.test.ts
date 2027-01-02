import { chmodSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, utimesSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'

import { describe, expect, it, vi } from 'vitest'

import {
  CURRENT_ORCHESTRATOR_DEFAULT_PROMPT,
  legacyLaneTemplate,
  setProjectStatus,
  UNASSIGNED_LANE_ID,
  ticketAgentPrompt,
  updateLaneInBoard
} from '../../src/shared/projectTypes.js'
import { SCHEMA_SQL } from './schema.js'
import {
  isSnapshotFileName,
  LEGACY_BACKUP_FILE_NAME,
  SNAPSHOT_RETENTION_COUNT,
  SNAPSHOTS_DIRECTORY_NAME
} from './snapshots.js'
import { freshUserDataPath, stateWithBoard } from './testing/boards.js'
import { DATABASE_FILE_NAME, StateRepository } from './stateRepository.js'

const { randomInt } = vi.hoisted(() => ({ randomInt: vi.fn() }))
vi.mock('node:crypto', async (importOriginal) => {
  const originalCrypto = await importOriginal<typeof import('node:crypto')>()
  randomInt.mockImplementation(originalCrypto.randomInt)
  return { ...originalCrypto, randomInt }
})

const seededRepository = (userDataPath: string) => {
  const repository = new StateRepository(userDataPath)
  const saved = repository.saveState(stateWithBoard())
  return { repository, projectPath: saved.snapshot.projects[0].path }
}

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

const reopenedBoard = (userDataPath: string, projectPath: string) =>
  new StateRepository(userDataPath).getState().boards![projectPath]

describe('legacy databases', () => {
  // sql.js wrote plain rollback-journal SQLite files, which is what a fresh
  // DatabaseSync produces before anything switches it to WAL.
  it('opens a sql.js-era file in place with its data intact, adds new columns and backs it up', () => {
    const userDataPath = freshUserDataPath()
    // sql.js ran with foreign keys off; node:sqlite turns them on by default.
    const legacy = new DatabaseSync(path.join(userDataPath, DATABASE_FILE_NAME), {
      enableForeignKeyConstraints: false
    })
    legacy.exec(`CREATE TABLE swim_lanes (
      id TEXT NOT NULL, project_path TEXT NOT NULL, name TEXT NOT NULL, agent_prompt TEXT NOT NULL,
      agent_file_path TEXT NOT NULL, position INTEGER NOT NULL, is_unassigned INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (project_path, id))`)
    legacy.exec(SCHEMA_SQL)
    legacy.exec(`
      INSERT INTO users VALUES ('local', 'Local', '2026-01-01T00:00:00.000Z');
      INSERT INTO projects (path, name, status, priority, notes, source, has_git, has_package_json, has_readme, last_scanned_at)
        VALUES ('/legacy', 'Legacy', 'active', 'medium', '', 'scan', 1, 0, 0, '2026-01-01T00:00:00.000Z');
      INSERT INTO project_members VALUES ('/legacy', 'local', '2026-01-01T00:00:00.000Z');
      INSERT INTO swim_lanes VALUES ('idea', '/legacy', 'Idea', '', '', 0, 0);
      INSERT INTO tickets (id, project_path, lane_id, number, title, description, created_at)
        VALUES ('old-ticket', '/legacy', 'idea', 1, 'From sql.js', '', '2026-01-01T00:00:00.000Z');
      INSERT INTO tickets (id, project_path, lane_id, assignee_id, number, title, description, created_at)
        VALUES ('ghost-assignee', '/legacy', 'idea', 'gone-user', 2, 'Kept', '', '2026-01-01T00:00:00.000Z');
      INSERT INTO project_members VALUES ('/deleted', 'local', '2026-01-01T00:00:00.000Z');
      INSERT INTO tickets (id, project_path, lane_id, number, title, description, created_at)
        VALUES ('orphan-ticket', '/deleted', 'idea', 1, 'Orphan', '', '2026-01-01T00:00:00.000Z');
      INSERT INTO user_settings VALUES ('local', 'version', '1');`)
    expect(legacy.prepare('PRAGMA journal_mode').get()?.journal_mode).toBe('delete')
    legacy.close()

    const state = new StateRepository(userDataPath).getState()
    expect(state.snapshot.projects.map((project) => project.name)).toEqual(['Legacy'])
    expect(state.boards!['/legacy'].tickets.map((ticket) => ticket.title)).toEqual(['From sql.js', 'Kept'])
    expect(state.boards!['/legacy'].lanes[0].orchestratorPrompt).toBe('')
    expect(state.boards!['/legacy'].lanes[0].orchestratorFilePath).toBe('')
    expect(state.boards!['/legacy'].lanes[0].currentAgentOrchestratorPrompt).toBe('')
    expect(state.boards!['/legacy'].lanes[0].fullAuto).toBe(false)
    expect(existsSync(path.join(userDataPath, LEGACY_BACKUP_FILE_NAME))).toBe(true)

    const reopened = new DatabaseSync(path.join(userDataPath, DATABASE_FILE_NAME))
    expect(reopened.prepare('PRAGMA journal_mode').get()?.journal_mode).toBe('wal')
    const remainingViolations = reopened.prepare('PRAGMA foreign_key_check').all()
    expect(remainingViolations.map((violation) => violation.parent)).toEqual(['users'])
    reopened.close()
  })

  it('does not back up a database that is already in WAL mode', () => {
    const userDataPath = freshUserDataPath()
    new StateRepository(userDataPath)
    new StateRepository(userDataPath)
    expect(existsSync(path.join(userDataPath, LEGACY_BACKUP_FILE_NAME))).toBe(false)
  })
})

describe('shared projects', () => {
  it('shows one user the edits another made to the same ticket', () => {
    const userDataPath = freshUserDataPath()
    const asAlice = new StateRepository(userDataPath, 'alice')
    const seeded = asAlice.saveState({ ...stateWithBoard(), userId: 'alice' })
    const projectPath = seeded.snapshot.projects[0].path

    // Bob joins the same project, then re-titles a ticket Alice created.
    const asBob = new StateRepository(userDataPath, 'bob')
    const bobState = asBob.getState()
    expect(bobState.snapshot.projects).toHaveLength(0)

    asBob.addProjectMember(projectPath, 'bob')
    const joined = asBob.getState()
    expect(joined.snapshot.projects).toHaveLength(1)

    const board = joined.boards![projectPath]
    board.tickets[0] = { ...board.tickets[0], title: 'Edited by Bob', assigneeId: 'bob' }
    asBob.saveState(joined)

    const aliceSees = new StateRepository(userDataPath, 'alice').getState()
    expect(aliceSees.boards![projectPath].tickets[0].title).toBe('Edited by Bob')
    expect(aliceSees.boards![projectPath].tickets[0].assigneeId).toBe('bob')
  })

  it('leaves projects a user cannot see untouched when they save', () => {
    const userDataPath = freshUserDataPath()
    const asAlice = new StateRepository(userDataPath, 'alice')
    const seeded = asAlice.saveState({ ...stateWithBoard(), userId: 'alice' })
    const projectPath = seeded.snapshot.projects[0].path

    const asBob = new StateRepository(userDataPath, 'bob')
    asBob.saveState(asBob.getState())

    const aliceSees = new StateRepository(userDataPath, 'alice').getState()
    expect(aliceSees.snapshot.projects).toHaveLength(1)
    expect(aliceSees.boards![projectPath].tickets).toHaveLength(2)
  })
})

describe('board preferences', () => {
  it('survives a reopen and stays private to the user who set it', () => {
    const userDataPath = freshUserDataPath()
    const asAlice = new StateRepository(userDataPath, 'alice')
    const seeded = asAlice.saveState({ ...stateWithBoard(), userId: 'alice' })
    const projectPath = seeded.snapshot.projects[0].path

    asAlice.saveState({
      ...asAlice.getState(),
      boardPreferences: {
        [projectPath]: {
          laneWidths: { idea: 420 },
          hiddenLaneIds: ['github-issues'],
          cardFields: ['number']
        }
      }
    })

    const aliceReopened = new StateRepository(userDataPath, 'alice').getState()
    expect(aliceReopened.boardPreferences?.[projectPath]).toEqual({
      laneWidths: { idea: 420 },
      hiddenLaneIds: ['github-issues'],
      cardFields: ['number']
    })

    const asBob = new StateRepository(userDataPath, 'bob')
    asBob.addProjectMember(projectPath, 'bob')
    expect(asBob.getState().boardPreferences).toEqual({})
  })
})

describe('theme', () => {
  it('survives a reopen and stays private to the user who set it', () => {
    const userDataPath = freshUserDataPath()
    const asAlice = new StateRepository(userDataPath, 'alice')
    const seeded = asAlice.saveState({ ...stateWithBoard(), userId: 'alice' })
    const projectPath = seeded.snapshot.projects[0].path
    expect(asAlice.getState().themeId).toBeUndefined()

    asAlice.saveState({ ...asAlice.getState(), themeId: 'dracula' })

    expect(new StateRepository(userDataPath, 'alice').getState().themeId).toBe('dracula')
    const asBob = new StateRepository(userDataPath, 'bob')
    asBob.addProjectMember(projectPath, 'bob')
    expect(asBob.getState().themeId).toBeUndefined()
  })
})

describe('#374 remembered choices', () => {
  it('keeps Skip over a reopen, for the user who clicked it only', () => {
    const userDataPath = freshUserDataPath()
    const asAlice = new StateRepository(userDataPath, 'alice')
    asAlice.saveState({ ...stateWithBoard(), userId: 'alice' })
    expect(asAlice.getState().onboardingSkipped).toBeUndefined()

    asAlice.saveState({ ...asAlice.getState(), onboardingSkipped: true })

    expect(new StateRepository(userDataPath, 'alice').getState().onboardingSkipped).toBe(true)
    expect(new StateRepository(userDataPath, 'bob').getState().onboardingSkipped).toBeUndefined()
  })

  it('keeps the status a hidden project had over a reopen, and clears it', () => {
    const userDataPath = freshUserDataPath()
    const { repository, projectPath } = seededRepository(userDataPath)
    const before = repository.getState()
    const reopened = () => new StateRepository(userDataPath).getState()
    const earlierStatus = before.snapshot.projects[0].status

    repository.saveState(setProjectStatus(before, projectPath, 'hidden'))
    expect(reopened().snapshot.projects[0]).toEqual({
      ...before.snapshot.projects[0],
      status: 'hidden',
      statusBeforeHidden: earlierStatus
    })

    repository.saveState(setProjectStatus(repository.getState(), projectPath, earlierStatus))
    expect(reopened().snapshot.projects).toEqual(before.snapshot.projects)
  })

  it('opens an older database without the column and changes nothing in it', () => {
    const userDataPath = freshUserDataPath()
    const { repository } = seededRepository(userDataPath)
    const before = repository.getState()
    const olderDatabase = new DatabaseSync(path.join(userDataPath, DATABASE_FILE_NAME))
    olderDatabase.exec('ALTER TABLE projects DROP COLUMN status_before_hidden')
    olderDatabase.close()

    expect(new StateRepository(userDataPath).getState()).toEqual(before)
  })
})

describe('closed_at triggers (#27)', () => {
  const ISO_TIMESTAMP = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/
  const setUp = () => {
    const userDataPath = freshUserDataPath()
    const repository = new StateRepository(userDataPath)
    const state = stateWithBoard()
    const projectPath = state.snapshot.projects[0].path
    state.boards[projectPath].lanes.push(
      { id: 'in-dev', name: 'In Dev', agentPrompt: '', agentFilePath: '', closesTicket: true },
      { id: 'in-production', name: 'In Production', agentPrompt: '', agentFilePath: '', closesTicket: true }
    )
    repository.saveState(state)
    // A second connection stands in for an agent running the sqlite3 CLI.
    const cli = new DatabaseSync(path.join(userDataPath, DATABASE_FILE_NAME))
    const closedAt = (ticketId: string) =>
      cli.prepare('SELECT closed_at FROM tickets WHERE id = ?').get(ticketId)?.closed_at as string | null
    const moveWithCli = (ticketId: string, laneId: string) =>
      cli.prepare('UPDATE tickets SET lane_id = ? WHERE id = ?').run(laneId, ticketId)
    return { userDataPath, repository, projectPath, cli, closedAt, moveWithCli }
  }

  it('stamps on a move into a closing lane, keeps it closing to closing, clears it on the way out', () => {
    const { cli, closedAt, moveWithCli } = setUp()
    expect(closedAt('ticket-a')).toBeNull()

    moveWithCli('ticket-a', 'in-dev')
    const stamped = closedAt('ticket-a')
    expect(stamped).toMatch(ISO_TIMESTAMP)

    cli.prepare("UPDATE tickets SET closed_at = '2026-01-05T00:00:00.000Z' WHERE id = 'ticket-a'").run()
    moveWithCli('ticket-a', 'in-production')
    expect(closedAt('ticket-a')).toBe('2026-01-05T00:00:00.000Z')

    moveWithCli('ticket-a', 'idea')
    expect(closedAt('ticket-a')).toBeNull()
    cli.close()
  })

  it('stamps a ticket created straight into a closing lane, and an app-side move', () => {
    const { repository, projectPath, cli, closedAt } = setUp()
    const created = repository.createTicket(projectPath, {
      id: 'ticket-c',
      laneId: 'in-dev',
      title: 'C',
      description: '',
      createdAt: '2026-01-01T00:00:00.000Z'
    })
    expect(closedAt(created.id)).toMatch(ISO_TIMESTAMP)

    repository.updateTicket('ticket-b', { laneId: 'in-production' })
    expect(closedAt('ticket-b')).toMatch(ISO_TIMESTAMP)
    cli.close()
  })

  it('an app save that rewrites the row, lane_id included, leaves closed_at alone', () => {
    const { repository, projectPath, cli, closedAt, moveWithCli } = setUp()
    moveWithCli('ticket-a', 'in-dev')
    cli.prepare("UPDATE tickets SET closed_at = '2026-01-05T00:00:00.000Z' WHERE id = 'ticket-a'").run()

    const state = repository.getState()
    const ticket = state.boards[projectPath].tickets.find((entry) => entry.id === 'ticket-a')!
    ticket.title = 'Renamed'
    repository.saveState(state)

    expect(closedAt('ticket-a')).toBe('2026-01-05T00:00:00.000Z')
    cli.close()
  })

  it('flagging a lane later closes what sits in it; unflagging reopens them', () => {
    const { repository, projectPath, cli, closedAt } = setUp()
    const state = repository.getState()
    state.boards[projectPath] = updateLaneInBoard(state.boards[projectPath], 'idea', { closesTicket: true })
    repository.saveState(state)
    expect(closedAt('ticket-a')).toBe('2026-01-01T00:00:00.000Z')

    const next = repository.getState()
    next.boards[projectPath] = updateLaneInBoard(next.boards[projectPath], 'idea', { closesTicket: false })
    repository.saveState(next)
    expect(closedAt('ticket-a')).toBeNull()
    cli.close()
  })

  it('a lane row first inserted already flagged closes what sits in it', () => {
    const { projectPath, cli, closedAt, moveWithCli } = setUp()
    moveWithCli('ticket-a', 'later-lane')
    cli
      .prepare(
        `INSERT INTO swim_lanes (id, project_path, name, agent_prompt, agent_file_path, position, closes_ticket) VALUES ('later-lane', ?, 'Later', '', '', 99, 1)`
      )
      .run(projectPath)
    expect(closedAt('ticket-a')).toMatch(ISO_TIMESTAMP)
    cli.close()
  })

  it('a closing → closing move stamps a ticket that never got a closed_at', () => {
    const { cli, closedAt, moveWithCli } = setUp()
    moveWithCli('ticket-a', 'in-dev')
    cli.exec("UPDATE tickets SET closed_at = NULL WHERE id = 'ticket-a'")
    moveWithCli('ticket-a', 'in-production')
    expect(closedAt('ticket-a')).toMatch(ISO_TIMESTAMP)
    cli.close()
  })

  it('upgrading an older file seeds the closing lanes once and backfills their tickets', () => {
    const { userDataPath, cli, closedAt, moveWithCli } = setUp()
    moveWithCli('ticket-a', 'in-dev')
    cli.exec(`
      UPDATE swim_lanes SET closes_ticket = 0;
      UPDATE tickets SET closed_at = NULL, updated_at = '2026-02-02T00:00:00.000Z' WHERE id = 'ticket-a';
      UPDATE schema_meta SET version = 4;
    `)

    new StateRepository(userDataPath)
    const seeded = cli.prepare("SELECT id FROM swim_lanes WHERE closes_ticket = 1 ORDER BY id").all().map((row) => row.id)
    expect(seeded).toEqual(['in-dev', 'in-production'])
    expect(closedAt('ticket-a')).toBe('2026-02-02T00:00:00.000Z')

    // Already at the current version: a lane the user unflagged stays unflagged.
    cli.exec("UPDATE swim_lanes SET closes_ticket = 0 WHERE id = 'in-dev'")
    new StateRepository(userDataPath)
    const flag = cli.prepare("SELECT closes_ticket FROM swim_lanes WHERE id = 'in-dev'").get()?.closes_ticket
    expect(flag).toBe(0)
    cli.close()
  })

  it('leaves the retired waits_for_pull_request_merge column dormant', () => {
    const { userDataPath, projectPath, cli } = setUp()
    cli
      .prepare(
        `INSERT INTO swim_lanes (id, project_path, name, agent_prompt, agent_file_path, position, waits_for_pull_request_merge) VALUES ('in-pr', ?, 'In PR', '', '', 98, 0), ('legacy', ?, 'Legacy', '', '', 99, 1)`
      )
      .run(projectPath, projectPath)
    cli.exec('UPDATE schema_meta SET version = 5')

    const repository = new StateRepository(userDataPath)
    const inPr = repository.getState().boards![projectPath].lanes.find((entry) => entry.id === 'in-pr')
    expect(inPr).toBeDefined()
    expect(inPr).not.toHaveProperty('waitsForPullRequestMerge')
    repository.updateSwimLane(projectPath, 'legacy', { name: 'Old Merge Request' })

    // in-pr staying 0 proves the old seed is gone; legacy staying 1 proves updates leave the column alone.
    const flags = cli.prepare('SELECT id, waits_for_pull_request_merge AS flag FROM swim_lanes WHERE waits_for_pull_request_merge = 1').all()
    expect(flags).toEqual([{ id: 'legacy', flag: 1 }])
    cli.close()
  })

  it('leaves the retired output_target and agent_sets_version columns dormant', () => {
    const { userDataPath, projectPath, cli } = setUp()
    cli
      .prepare(
        `INSERT INTO swim_lanes (id, project_path, name, agent_prompt, agent_file_path, position, output_target, agent_sets_version) VALUES ('legacy', ?, 'Legacy', '', '', 99, 'docs/prd/', 1)`
      )
      .run(projectPath)

    const repository = new StateRepository(userDataPath)
    const state = repository.getState()
    const legacyLane = state.boards![projectPath].lanes.find((entry) => entry.id === 'legacy')!
    expect(legacyLane).not.toHaveProperty('outputTarget')
    expect(legacyLane).not.toHaveProperty('agentSetsVersion')
    const legacyPrompt = ticketAgentPrompt(state.boards![projectPath].tickets[0], legacyLane, { projectPath })
    expect(legacyPrompt).not.toContain('Output:')
    expect(legacyPrompt).not.toContain('Semantic version')

    repository.updateSwimLane(projectPath, 'legacy', { name: 'Patched' })
    const patchedState = repository.getState()
    patchedState.boards![projectPath].lanes.find((entry) => entry.id === 'legacy')!.name = 'Saved'
    repository.saveState(patchedState)

    const legacyRow = cli.prepare("SELECT name, output_target, agent_sets_version FROM swim_lanes WHERE id = 'legacy'").get()
    expect(legacyRow).toEqual({ name: 'Saved', output_target: 'docs/prd/', agent_sets_version: 1 })
    cli.close()
  })

  it('upgrading an older file copies each orchestrator prompt override into the current prompt once', () => {
    const { userDataPath, projectPath, cli } = setUp()
    const snapshotRows = [
      { id: 'planned', name: 'Planned', orchestrator_prompt_override: 'Snapshot {{tickets}}' },
      { id: 'blank', name: 'Blank', orchestrator_prompt_override: '   ' }
    ]
    cli
      .prepare(`INSERT INTO workflows (id, project_path, name, position, lanes_json) VALUES ('other', ?, 'Other', 1, ?)`)
      .run(projectPath, JSON.stringify(snapshotRows))
    cli.exec(`
      UPDATE swim_lanes SET orchestrator_prompt_override = 'Watch {{tickets}}' WHERE id = 'in-dev';
      UPDATE swim_lanes SET orchestrator_prompt_override = '  ' WHERE id = 'idea';
      UPDATE schema_meta SET version = 6;
    `)
    const currentPrompt = (laneId: string) =>
      cli.prepare('SELECT current_agent_orchestrator_prompt AS prompt FROM swim_lanes WHERE id = ?').get(laneId)?.prompt

    const repository = new StateRepository(userDataPath)
    expect(currentPrompt('in-dev')).toBe('Watch {{tickets}}')
    expect(currentPrompt('idea')).toBe('')
    const inDev = repository.getState().boards![projectPath].lanes.find((entry) => entry.id === 'in-dev')
    expect(inDev?.currentAgentOrchestratorPrompt).toBe('Watch {{tickets}}')
    const snapshotJson = cli.prepare("SELECT lanes_json FROM workflows WHERE id = 'other'").get()?.lanes_json
    const copiedSnapshot = JSON.parse(String(snapshotJson)) as Record<string, unknown>[]
    expect(copiedSnapshot.map((row) => row.current_agent_orchestrator_prompt)).toEqual(['Snapshot {{tickets}}', undefined])

    repository.updateSwimLane(projectPath, 'in-dev', { currentAgentOrchestratorPrompt: '' })
    new StateRepository(userDataPath)
    expect(currentPrompt('in-dev')).toBe('')
    cli.close()
  })

  it('counts closed tickets per window, only for visible, non-archived projects', () => {
    const { repository, projectPath, cli } = setUp()
    cli.exec(`
      UPDATE tickets SET lane_id = 'in-dev' WHERE id IN ('ticket-a', 'ticket-b');
      UPDATE tickets SET closed_at = '2026-11-09T10:00:00.000Z' WHERE id = 'ticket-a';
      UPDATE tickets SET closed_at = '2026-03-01T10:00:00.000Z' WHERE id = 'ticket-b';
    `)
    const windows = {
      today: '2026-11-09T05:00:00.000Z',
      week: '2026-11-02T10:00:00.000Z',
      month: '2026-11-01T04:00:00.000Z',
      year: '2026-01-01T05:00:00.000Z'
    }
    const [metrics] = repository.closedTicketMetrics([projectPath, '/not/a/project'], windows)
    expect(metrics).toMatchObject({
      projectPath,
      hasClosingLanes: true,
      closed: { today: 1, week: 1, month: 1, year: 2 }
    })
    expect(repository.closedTicketMetrics(['/not/a/project'], windows)).toEqual([])

    cli.exec(`UPDATE projects SET archived = 1`)
    expect(repository.closedTicketMetrics([projectPath], windows)).toEqual([])
    cli.close()
  })

  it('lists completed work only from closing lanes, only for visible, non-archived projects', () => {
    const { repository, projectPath, cli } = setUp()
    cli.exec(`
      UPDATE tickets SET lane_id = 'in-dev', pull_request_url = 'https://github.com/o/r/pull/9',
        pull_request_merged_at = '2026-11-08T10:00:00.000Z' WHERE id = 'ticket-a';
      UPDATE tickets SET closed_at = '2026-11-09T10:00:00.000Z' WHERE id = 'ticket-a';
    `)
    const completedWork = repository.completedWorkOf(projectPath)
    expect(completedWork?.items).toEqual([
      expect.objectContaining({
        closedAt: '2026-11-09T10:00:00.000Z',
        pullRequestUrl: 'https://github.com/o/r/pull/9',
        pullRequestMergedAt: '2026-11-08T10:00:00.000Z'
      })
    ])
    expect(repository.completedWorkOf('/not/a/project')).toBeUndefined()

    cli.exec(`UPDATE projects SET archived = 1`)
    expect(repository.completedWorkOf(projectPath)).toBeUndefined()
    cli.close()
  })
})

describe('snapshots', () => {
  const snapshotsIn = (userDataPath: string) => path.join(userDataPath, SNAPSHOTS_DIRECTORY_NAME)
  const snapshotNames = (userDataPath: string) => {
    const fileNames = readdirSync(snapshotsIn(userDataPath))
    return fileNames.filter(isSnapshotFileName).sort()
  }
  const integrityOf = (snapshotPath: string) => {
    const snapshot = new DatabaseSync(snapshotPath)
    const result = snapshot.prepare('PRAGMA integrity_check').get()?.integrity_check
    snapshot.close()
    return result
  }
  const backdate = (filePath: string, hours: number) => {
    const past = new Date(Date.now() - hours * 60 * 60 * 1000)
    utimesSync(filePath, past, past)
  }

  it('skips a brand-new database and snapshots an existing one on launch', () => {
    const userDataPath = freshUserDataPath()
    new StateRepository(userDataPath)
    expect(existsSync(snapshotsIn(userDataPath))).toBe(false)

    new StateRepository(userDataPath)
    const names = snapshotNames(userDataPath)
    expect(names).toHaveLength(1)
    expect(integrityOf(path.join(snapshotsIn(userDataPath), names[0]))).toBe('ok')
  })

  it('takes at most one launch snapshot per 24 hours', () => {
    const userDataPath = freshUserDataPath()
    new StateRepository(userDataPath)
    new StateRepository(userDataPath)
    new StateRepository(userDataPath)
    const [firstName] = snapshotNames(userDataPath)
    expect(snapshotNames(userDataPath)).toHaveLength(1)

    backdate(path.join(snapshotsIn(userDataPath), firstName), 25)
    new StateRepository(userDataPath)
    expect(snapshotNames(userDataPath)).toHaveLength(2)
  })

  it(`keeps only the newest ${SNAPSHOT_RETENTION_COUNT} snapshots and leaves other files alone`, () => {
    const userDataPath = freshUserDataPath()
    const repository = new StateRepository(userDataPath)
    mkdirSync(snapshotsIn(userDataPath), { recursive: true })
    const oldNames = [1, 2, 3, 4, 5, 6, 7, 8].map((day) => `phase999-2000-01-0${day}T00-00-00-000Z.sqlite`)
    for (const name of oldNames) writeFileSync(path.join(snapshotsIn(userDataPath), name), '')
    writeFileSync(path.join(snapshotsIn(userDataPath), 'keep-me.sqlite'), '')

    const newPath = repository.backUpNow()

    const remaining = snapshotNames(userDataPath)
    expect(remaining).toHaveLength(SNAPSHOT_RETENTION_COUNT)
    expect(remaining).toContain(path.basename(newPath))
    expect(remaining).not.toContain(oldNames[0])
    expect(remaining).not.toContain(oldNames[1])
    expect(existsSync(path.join(snapshotsIn(userDataPath), 'keep-me.sqlite'))).toBe(true)
  })

  it('includes WAL-only commits and excludes other connections uncommitted rows', () => {
    const userDataPath = freshUserDataPath()
    const repository = new StateRepository(userDataPath)
    const otherWriter = new DatabaseSync(path.join(userDataPath, DATABASE_FILE_NAME))
    otherWriter.exec('PRAGMA wal_autocheckpoint = 0')
    otherWriter.exec("CREATE TABLE probe (value TEXT); INSERT INTO probe VALUES ('committed')")
    otherWriter.exec("BEGIN IMMEDIATE; INSERT INTO probe VALUES ('uncommitted')")

    try {
      const snapshotPath = repository.backUpNow()
      const snapshot = new DatabaseSync(snapshotPath)
      const values = snapshot.prepare('SELECT value FROM probe').all().map((row) => row.value)
      snapshot.close()
      expect(values).toEqual(['committed'])
      expect(integrityOf(snapshotPath)).toBe('ok')
    } finally {
      otherWriter.exec('ROLLBACK')
      otherWriter.close()
    }
  })

  it('never blocks startup when the snapshot fails', () => {
    const userDataPath = freshUserDataPath()
    seededRepository(userDataPath)
    // A file where the directory should be fails for root too, unlike chmod.
    writeFileSync(snapshotsIn(userDataPath), '')

    const repository = new StateRepository(userDataPath)
    const loadedState = repository.getState()
    const projectPath = loadedState.snapshot.projects[0].path
    const loadedBoard = loadedState.boards?.[projectPath]
    const ticketIds = loadedBoard?.tickets.map((ticket) => ticket.id)
    expect(ticketIds).toEqual(['ticket-a', 'ticket-b'])
    expect(statSync(snapshotsIn(userDataPath)).isFile()).toBe(true)
  })

  it('does not delete an existing snapshot when the new one collides with its name', () => {
    const userDataPath = freshUserDataPath()
    const repository = new StateRepository(userDataPath)

    vi.useFakeTimers({ now: new Date('2030-01-01T00:00:00.000Z'), toFake: ['Date'] })
    try {
      const existingPath = repository.backUpNow()
      expect(() => repository.backUpNow()).toThrow(/already exists/)
      expect(integrityOf(existingPath)).toBe('ok')
    } finally {
      vi.useRealTimers()
    }
  })
})

describe('StateRepository on a bad database file', () => {
  it('a corrupt file throws on open and is left byte-identical', () => {
    const userDataPath = freshUserDataPath()
    const databasePath = path.join(userDataPath, DATABASE_FILE_NAME)
    const garbage = Buffer.from('this is not a sqlite database, just some bytes '.repeat(200))
    writeFileSync(databasePath, garbage)

    expect(() => new StateRepository(userDataPath)).toThrow(/not a database/)
    expect(readFileSync(databasePath).equals(garbage)).toBe(true)
    expect(existsSync(path.join(userDataPath, LEGACY_BACKUP_FILE_NAME))).toBe(false)
  })

  // root opens files whatever their mode, so the open would succeed.
  it.skipIf(process.getuid?.() === 0)('an unreadable file throws on open instead of being replaced', () => {
    const userDataPath = freshUserDataPath()
    const seeded = new StateRepository(userDataPath)
    seeded.saveState(stateWithBoard())
    const databasePath = path.join(userDataPath, DATABASE_FILE_NAME)
    chmodSync(databasePath, 0o000)
    try {
      expect(() => new StateRepository(userDataPath)).toThrow(/unable to open/)
    } finally {
      chmodSync(databasePath, 0o644)
    }
    expect(new StateRepository(userDataPath).getState().scanDirectories).toEqual(['/Users/example/Projects'])
  })
})

describe('lane visit triggers (#214)', () => {
  interface VisitRow {
    lane_id: string
    entered_at: string
    left_at: string | null
    backfilled: number
  }

  const setUp = () => {
    const userDataPath = freshUserDataPath()
    const repository = new StateRepository(userDataPath)
    const state = stateWithBoard()
    const projectPath = state.snapshot.projects[0].path
    repository.saveState(state)
    const cli = new DatabaseSync(path.join(userDataPath, DATABASE_FILE_NAME))
    const visitsOf = (ticketId: string) =>
      cli
        .prepare('SELECT lane_id, entered_at, left_at, backfilled FROM ticket_lane_visits WHERE ticket_id = ? ORDER BY id')
        .all(ticketId) as unknown as VisitRow[]
    const moveWithCli = (ticketId: string, laneId: string) =>
      cli.prepare('UPDATE tickets SET lane_id = ? WHERE id = ?').run(laneId, ticketId)
    return { userDataPath, repository, projectPath, cli, visitsOf, moveWithCli }
  }

  it('opens one visit when a ticket is created', () => {
    const { repository, projectPath, cli, visitsOf } = setUp()
    repository.createTicket(projectPath, {
      id: 'ticket-c',
      laneId: 'prd',
      title: 'C',
      description: '',
      createdAt: '2026-01-01T00:00:00.000Z'
    })
    expect(visitsOf('ticket-c')).toEqual([expect.objectContaining({ lane_id: 'prd', left_at: null, backfilled: 0 })])
    cli.close()
  })

  it('closes the open visit and opens the next at the same instant on a move', () => {
    const { cli, visitsOf, moveWithCli } = setUp()
    moveWithCli('ticket-a', 'prd')
    const [left, entered] = visitsOf('ticket-a')
    expect(left).toMatchObject({ lane_id: 'idea' })
    expect(left.left_at).toBe(entered.entered_at)
    expect(entered).toMatchObject({ lane_id: 'prd', left_at: null })
    cli.close()
  })

  it('records a move back as a new visit to the earlier lane', () => {
    const { cli, visitsOf, moveWithCli } = setUp()
    moveWithCli('ticket-a', 'prd')
    moveWithCli('ticket-a', 'idea')
    expect(visitsOf('ticket-a').map((visit) => visit.lane_id)).toEqual(['idea', 'prd', 'idea'])
    cli.close()
  })

  it('writes no visit on an update that keeps the lane, from the app or the CLI', () => {
    const { repository, projectPath, cli, visitsOf } = setUp()
    repository.updateTicket('ticket-a', { title: 'Renamed' })
    const state = repository.getState()
    state.boards[projectPath].tickets[0].description = 'edited'
    repository.saveState(state)
    cli.prepare("UPDATE tickets SET lane_id = lane_id, title = 'Again' WHERE id = 'ticket-a'").run()
    expect(visitsOf('ticket-a')).toHaveLength(1)
    cli.close()
  })

  it('loads visits with the board and with the ticket an update returns', () => {
    const { repository, projectPath, cli, moveWithCli } = setUp()
    moveWithCli('ticket-a', 'prd')
    const loaded = repository.getState().boards[projectPath].tickets.find((ticket) => ticket.id === 'ticket-a')!
    expect(loaded.laneVisits?.map((visit) => visit.laneId)).toEqual(['idea', 'prd'])
    expect(loaded.laneVisits?.[1].leftAt).toBeUndefined()

    const updated = repository.updateTicket('ticket-a', { laneId: 'idea' })
    expect(updated.laneVisits?.map((visit) => visit.laneId)).toEqual(['idea', 'prd', 'idea'])
    cli.close()
  })

  it('a whole-state save with edited visits writes nothing for them', () => {
    const { repository, projectPath, cli, visitsOf, moveWithCli } = setUp()
    moveWithCli('ticket-a', 'prd')
    const state = repository.getState()
    const updatedAtBefore = cli.prepare("SELECT updated_at FROM tickets WHERE id = 'ticket-a'").get()?.updated_at
    state.boards[projectPath].tickets[0].laneVisits = []
    repository.saveState(state)
    expect(visitsOf('ticket-a')).toHaveLength(2)
    expect(cli.prepare("SELECT updated_at FROM tickets WHERE id = 'ticket-a'").get()?.updated_at).toBe(updatedAtBefore)
    cli.close()
  })

  it('backfills one open visit per ticket when opening a schema 7 database, once', () => {
    const { userDataPath, cli, visitsOf } = setUp()
    cli.exec('DELETE FROM ticket_lane_visits')
    cli.exec('UPDATE schema_meta SET version = 7')

    new StateRepository(userDataPath)
    const backfilled = visitsOf('ticket-a')
    expect(backfilled).toEqual([expect.objectContaining({ lane_id: 'idea', left_at: null, backfilled: 1 })])
    expect(visitsOf('ticket-b')).toHaveLength(1)

    new StateRepository(userDataPath)
    expect(visitsOf('ticket-a')).toEqual(backfilled)
    cli.close()
  })

  it('removes a ticket’s visits when the app deletes it, and orphans from CLI deletes on open', () => {
    const { userDataPath, repository, cli, visitsOf } = setUp()
    repository.deleteTicket('ticket-a')
    expect(visitsOf('ticket-a')).toEqual([])

    const sqliteCli = new DatabaseSync(path.join(userDataPath, DATABASE_FILE_NAME), { enableForeignKeyConstraints: false })
    sqliteCli.exec("DELETE FROM tickets WHERE id = 'ticket-b'")
    sqliteCli.close()
    expect(visitsOf('ticket-b')).toHaveLength(1)
    new StateRepository(userDataPath)
    expect(visitsOf('ticket-b')).toEqual([])
    cli.close()
  })
})

describe('app default orchestrator prompt (#225)', () => {
  const storedSetting = (userDataPath: string) => {
    const database = new DatabaseSync(path.join(userDataPath, DATABASE_FILE_NAME))
    const row = database.prepare(`SELECT value FROM user_settings WHERE key = '${LEGACY_DEFAULT_COLUMN}'`).get()
    database.close()
    return row?.value
  }
  const laneColumns = (userDataPath: string) => {
    const database = new DatabaseSync(path.join(userDataPath, DATABASE_FILE_NAME))
    const columns = database.prepare('PRAGMA table_info(swim_lanes)').all().map((column) => column.name)
    database.close()
    return columns
  }

  it('seeds one app-wide row with the current template on a new database', () => {
    const userDataPath = freshUserDataPath()
    const repository = new StateRepository(userDataPath)
    expect(repository.getState().defaultAgentOrchestratorPrompt).toBe(CURRENT_ORCHESTRATOR_DEFAULT_PROMPT)
    expect(storedSetting(userDataPath)).toBe(CURRENT_ORCHESTRATOR_DEFAULT_PROMPT)
    expect(laneColumns(userDataPath)).not.toContain(LEGACY_DEFAULT_COLUMN)
  })

  it('saves the app default, never overwrites it on reopen, and falls back to the template when blank', () => {
    const userDataPath = freshUserDataPath()
    const repository = new StateRepository(userDataPath)
    repository.saveState({ ...repository.getState(), defaultAgentOrchestratorPrompt: 'Mine {{tickets}} {{ticket_numbers}}' })
    expect(new StateRepository(userDataPath).getState().defaultAgentOrchestratorPrompt).toBe('Mine {{tickets}} {{ticket_numbers}}')

    const reopened = new StateRepository(userDataPath)
    reopened.setSetting(LEGACY_DEFAULT_COLUMN, '  ')
    expect(reopened.getState().defaultAgentOrchestratorPrompt).toBe(CURRENT_ORCHESTRATOR_DEFAULT_PROMPT)
  })

  it('folds saved lane defaults into lane prompts and drops the column', () => {
    const userDataPath = freshUserDataPath()
    const { repository, projectPath } = seededRepository(userDataPath)
    repository.close()
    const untouchedTemplate = legacyLaneTemplate(UNASSIGNED_LANE_ID, projectPath, '')
    asSchemaVersion8(userDataPath, [
      { laneId: 'idea', currentPrompt: '', savedDefault: 'Custom {{tickets}} {{ticket_numbers}}' },
      { laneId: 'prd', currentPrompt: 'Watch {{tickets}}', savedDefault: 'Never ran {{tickets}}' },
      { laneId: UNASSIGNED_LANE_ID, currentPrompt: '', savedDefault: `${untouchedTemplate}\n` }
    ])

    const board = reopenedBoard(userDataPath, projectPath)

    const laneById = (laneId: string) => [...board.lanes, board.unassignedLane].find((lane) => lane?.id === laneId)
    expect(laneById('idea')?.currentAgentOrchestratorPrompt).toBe('Custom {{tickets}} {{ticket_numbers}}')
    expect(laneById('prd')?.currentAgentOrchestratorPrompt).toBe('Watch {{tickets}}')
    expect(laneById(UNASSIGNED_LANE_ID)?.currentAgentOrchestratorPrompt).toBe('')
    expect(laneColumns(userDataPath)).not.toContain(LEGACY_DEFAULT_COLUMN)
    expect(storedSetting(userDataPath)).toBe(CURRENT_ORCHESTRATOR_DEFAULT_PROMPT)
  })

  it('folds the old key out of stored workflow lanes on a swap', () => {
    const userDataPath = freshUserDataPath()
    const { repository, projectPath } = seededRepository(userDataPath)
    const legacyLanes = [
      { id: 'idea', name: 'Idea', agent_prompt: '', agent_file_path: '', position: 0, is_unassigned: 0, current_agent_orchestrator_prompt: '', [LEGACY_DEFAULT_COLUMN]: 'Custom {{tickets}} {{ticket_numbers}}' }
    ]
    const database = new DatabaseSync(path.join(userDataPath, DATABASE_FILE_NAME))
    database
      .prepare(`INSERT INTO workflows (id, project_path, name, position, lanes_json) VALUES ('legacy', ?, 'Legacy', 9, ?)`)
      .run(projectPath, JSON.stringify(legacyLanes))
    database.close()

    const swapped = repository.activateWorkflow(projectPath, 'legacy')

    const idea = swapped.boards![projectPath].lanes.find((lane) => lane.id === 'idea')
    expect(idea?.currentAgentOrchestratorPrompt).toBe('Custom {{tickets}} {{ticket_numbers}}')
  })
})
