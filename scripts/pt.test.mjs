import { execFile } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { SCHEMA_VERSION } from '../electron/storage/schema'
import { StateRepository } from '../electron/storage/stateRepository'
import { createSeedState } from '../src/shared/projectTypes'
import { runTicketCommand } from './lib/ticket-cli.mjs'

const PT_SCRIPT = fileURLToPath(new URL('./pt.mjs', import.meta.url))
const execFileAsync = promisify(execFile)

const PROJECT = '/repo-a'
const OTHER_PROJECT = '/repo-b'
const lane = (id, name, extra = {}) => ({ id, name, agentPrompt: '', agentFilePath: '', ...extra })
const ticket = (id, number, laneId, extra = {}) => ({
  id,
  number,
  laneId,
  title: id,
  description: 'Original',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  ...extra
})

const seedDatabase = (userDataPath) => {
  const repository = new StateRepository(userDataPath)
  const seed = createSeedState()
  const [projectTemplate] = seed.snapshot.projects
  const projects = [PROJECT, OTHER_PROJECT, '/unsaved'].map((projectPath) => ({
    ...projectTemplate,
    path: projectPath,
    name: projectPath
  }))
  const lanes = [
    lane('prd', 'PRD', { nextLaneId: 'dev' }),
    lane('dev', 'Development', { fullAuto: true }),
    lane('in-dev', 'Release'),
    lane('release', 'Twin'),
    lane('twin-2', 'twin')
  ]
  const moving = ticket('a1', 1, 'prd', {
    moveToLaneId: 'dev',
    readyLaneId: 'prd',
    nextLaneRules: [{ rule: '', laneId: 'dev' }],
    pullRequestUrl: 'https://github.com/o/r/pull/1',
    pullRequestState: 'merged',
    pullRequestMergedAt: '2026-01-02T00:00:00.000Z',
    agentRun: { at: 'x', laneId: 'prd', output: 'done', status: 'succeeded' }
  })
  repository.saveState({
    ...seed,
    snapshot: { ...seed.snapshot, projects },
    boards: {
      [PROJECT]: { lanes, tickets: [moving, ticket('a2', 2, 'dev')] },
      [OTHER_PROJECT]: { lanes, tickets: [ticket('b1', 1, 'prd')] }
    }
  })
  repository.close()
}

let userDataPath
let databasePath

beforeEach(() => {
  userDataPath = mkdtempSync(path.join(tmpdir(), 'pt-test-'))
  databasePath = path.join(userDataPath, 'phase999.sqlite')
  seedDatabase(userDataPath)
})

afterEach(() => rmSync(userDataPath, { recursive: true, force: true }))

const pt = (...commandArguments) =>
  runTicketCommand([...commandArguments, '--project', PROJECT, '--user-data', userDataPath])

const spawnPt = (...commandArguments) => {
  const options = ['--project', PROJECT, '--user-data', userDataPath]
  return execFileAsync('node', [PT_SCRIPT, ...commandArguments, ...options])
}

const query = (sql, ...params) => {
  const db = new DatabaseSync(databasePath)
  try {
    return db.prepare(sql).all(...params)
  } finally {
    db.close()
  }
}

const allTickets = () => query('SELECT * FROM tickets ORDER BY id')
const ticketRow = (id) => query('SELECT * FROM tickets WHERE id = ?', id)[0]

const textFile = (name, text) => {
  const filePath = path.join(userDataPath, name)
  writeFileSync(filePath, text)
  return filePath
}

const expectRefusal = (commandArguments, message) => {
  const before = allTickets()
  expect(() => pt(...commandArguments)).toThrow(message)
  expect(allTickets()).toEqual(before)
}

const setSchemaVersion = (version) => {
  const db = new DatabaseSync(databasePath)
  db.prepare('UPDATE schema_meta SET version = ?').run(version)
  db.close()
}

describe('reads', () => {
  it('summarises a ticket', () => {
    expect(pt('ticket', 'get', '#1')).toMatchObject({
      number: 1,
      id: 'a1',
      laneId: 'prd',
      laneName: 'PRD',
      nextLaneId: 'dev',
      nextLaneName: 'Development',
      branchName: null,
      pullRequestState: 'merged'
    })
  })

  it('picks fields and names the valid ones when a field is unknown', () => {
    expect(pt('ticket', 'get', '1', '--fields', 'description,version')).toEqual({ description: 'Original', version: null })
    expectRefusal(['ticket', 'get', '1', '--fields', 'pr_url'], /Unknown field pr_url.*pullRequestUrl/)
  })

  it('lists lanes in board order, with the row-less unassigned lane first', () => {
    const lanes = pt('lanes', 'list')
    expect(lanes.map(({ id }) => id)).toEqual(['unassigned', 'prd', 'dev', 'in-dev', 'release', 'twin-2'])
    expect(lanes[1]).toEqual({ id: 'prd', name: 'PRD', position: 0 })
  })

  it('reads an agent run, or one value in it', () => {
    expect(pt('ticket', 'agent-run', '1')).toMatchObject({ output: 'done', status: 'succeeded' })
    expect(pt('ticket', 'agent-run', '1', '--path', 'status')).toBe('succeeded')
    expectRefusal(['ticket', 'agent-run', '1', '--path', 'state'], /No "state".*status/)
    expectRefusal(['ticket', 'agent-run', '2'], 'has no agent run')
  })
})

describe('ticket move', () => {
  it('lands like a completion move and records the lane visit', () => {
    const moved = pt('ticket', 'move', '1', '--to', 'development', '--from', 'prd')
    expect(moved).toMatchObject({ laneId: 'dev', from: 'prd', to: 'dev' })
    expect(ticketRow('a1')).toMatchObject({
      lane_id: 'dev',
      move_to_lane_id: null,
      ready_lane_id: null,
      next_lane_rules_json: null
    })
    expect(ticketRow('a1').updated_at).toMatch(/^202\d-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/)
    expect(ticketRow('a1').updated_at).not.toBe('2026-01-01T00:00:00.000Z')
    const visits = query("SELECT lane_id, left_at IS NULL AS open FROM ticket_lane_visits WHERE ticket_id = 'a1' ORDER BY id")
    expect(visits).toEqual([{ lane_id: 'prd', open: 0 }, { lane_id: 'dev', open: 1 }])
  })

  it('leaves the same number in another project alone', () => {
    const before = ticketRow('b1')
    pt('ticket', 'move', '1', '--to', 'dev')
    expect(ticketRow('b1')).toEqual(before)
  })

  it('matches ids before names and accepts the unassigned lane', () => {
    expect(pt('ticket', 'move', '1', '--to', 'release').to).toBe('release')
    expect(pt('ticket', 'move', '1', '--to', 'unassigned')).toMatchObject({ laneId: 'unassigned', laneName: 'No status' })
  })

  it('moves a ticket out of a lane the board no longer has', () => {
    query("UPDATE tickets SET lane_id = ? WHERE id = 'a1'", 'parked')
    expect(pt('ticket', 'move', '1', '--to', 'prd', '--from', 'parked')).toMatchObject({ from: 'parked', to: 'prd' })
  })

  it('writes nothing on a guard miss, a no-op move, or a lane it cannot resolve', () => {
    expectRefusal(['ticket', 'move', '1', '--to', 'in-dev', '--from', 'dev'], 'is in lane "prd", not "dev"')
    expectRefusal(['ticket', 'move', '1', '--to', 'prd'], 'already in lane')
    expectRefusal(['ticket', 'move', '1', '--to', 'nowhere'], /Unknown lane.*prd \(PRD\)/)
    expectRefusal(['ticket', 'move', '1', '--to', 'TWIN'], 'Ambiguous lane')
    expectRefusal(['ticket', 'move', '99', '--to', 'dev'], 'No ticket #99')
    expectRefusal(['ticket', 'move', '1'], 'Missing --to')
  })
})

describe('ticket update', () => {
  it('writes fields as text and moves in one step', () => {
    const description = textFile('description.md', '# Ünïcode\n')
    const updated = pt('ticket', 'update', '1', '--description-file', description, '--branch', 'b', '--worktree', '/w', '--labels', 'x, y', '--to', 'dev')
    expect(updated).toMatchObject({ laneId: 'dev', branchName: 'b', worktreePath: '/w', from: 'prd' })
    const [stored] = query("SELECT typeof(description) AS type, description, labels_json FROM tickets WHERE id = 'a1'")
    expect(stored).toEqual({ type: 'text', description: '# Ünïcode\n', labels_json: '["x","y"]' })
  })

  it('writes no field when the move is refused', () => {
    expectRefusal(['ticket', 'update', '1', '--branch', 'b', '--to', 'in-dev', '--from', 'dev'], 'not "dev"')
  })

  it('appends after a blank line and clears with empty strings', () => {
    pt('ticket', 'update', '1', '--append-description-file', textFile('more.md', 'More'), '--labels', 'x', '--branch', 'b')
    expect(ticketRow('a1').description).toBe('Original\n\nMore')
    pt('ticket', 'update', '1', '--labels', '', '--branch', '', '--next-lane', '')
    expect(ticketRow('a1')).toMatchObject({ labels_json: null, branch_name: null, move_to_lane_id: null })
  })

  it('clears an unconditional next lane but keeps conditional rules', () => {
    pt('ticket', 'update', '1', '--next-lane', '')
    expect(pt('ticket', 'get', '1', '--fields', 'nextLaneRules,moveToLaneId')).toEqual({ nextLaneRules: null, moveToLaneId: null })
    const conditionalRules = [{ rule: 'has UI', laneId: 'dev' }]
    query("UPDATE tickets SET next_lane_rules_json = ? WHERE id = 'a1'", JSON.stringify(conditionalRules))
    pt('ticket', 'update', '1', '--next-lane', '')
    expect(pt('ticket', 'get', '1', '--fields', 'nextLaneRules').nextLaneRules).toEqual(conditionalRules)
  })

  it('sets the next lane by name', () => {
    expect(pt('ticket', 'update', '2', '--next-lane', 'Release').nextLaneId).toBe('in-dev')
  })

  it('stores existing attachment paths only', () => {
    mkdirSync(path.join(userDataPath, 'attachments'))
    const image = textFile('attachments/shot.png', '')
    const outsideImage = textFile('outside.png', '')
    expectRefusal(['ticket', 'update', '1', '--images-file', textFile('outside.json', JSON.stringify([outsideImage]))], 'only shows images inside')
    pt('ticket', 'update', '1', '--images-file', textFile('images.json', JSON.stringify([image])))
    expect(JSON.parse(ticketRow('a1').images_json)).toEqual([image])
    expectRefusal(['ticket', 'update', '1', '--images-file', textFile('gone.json', '["/no/such.png"]')], 'No image at')
    expectRefusal(['ticket', 'update', '1', '--images-file', textFile('relative.json', '["a.png"]')], 'absolute paths')
    expectRefusal(['ticket', 'update', '1', '--images-file', textFile('broken.json', '[')], 'not valid JSON')
  })

  it('refuses empty, conflicting, unknown and missing input', () => {
    const file = textFile('text.md', 'text')
    expectRefusal(['ticket', 'update', '1'], 'Nothing to update')
    expectRefusal(['ticket', 'update', '1', '--next-lane', 'dev', '--to', 'dev'], 'cannot be combined')
    expectRefusal(['ticket', 'update', '1', '--description-file', file, '--append-description-file', file], 'not both')
    expectRefusal(['ticket', 'update', '1', '--branch', 'b', '--from', 'prd'], '--from needs --to')
    expectRefusal(['ticket', 'update', '1', '--description-file', '/no/such.md'], 'No file at')
    expectRefusal(['ticket', 'update', '1', '--title', 'x'], "Unknown option '--title'")
  })
})

describe('ticket pr', () => {
  it('drops the old state and merge date with a new URL, and keeps them with the same one', () => {
    const samePullRequest = pt('ticket', 'pr', '1', '--url', 'https://github.com/o/r/pull/1')
    expect(samePullRequest.pullRequestState).toBe('merged')
    expect(ticketRow('a1').pull_request_merged_at).toBe('2026-01-02T00:00:00.000Z')
    pt('ticket', 'pr', '1', '--url', 'https://github.com/o/r/pull/2')
    expect(ticketRow('a1')).toMatchObject({ pull_request_state: null, pull_request_merged_at: null })
    expect(pt('ticket', 'pr', '1', '--url', 'https://github.com/o/r/pull/2', '--state', 'open').pullRequestState).toBe('open')
  })

  it('dates a merge it is told about', () => {
    pt('ticket', 'pr', '2', '--url', 'https://github.com/o/r/pull/2', '--state', 'open')
    pt('ticket', 'pr', '2', '--url', 'https://github.com/o/r/pull/2', '--state', 'merged')
    expect(ticketRow('a2').pull_request_merged_at).toMatch(/^\d{4}-\d\d-\d\dT/)
  })

  it('refuses an unknown state and a non-web URL', () => {
    expectRefusal(['ticket', 'pr', '1', '--url', 'https://x.dev/1', '--state', 'done'], 'open, draft, merged, closed')
    expectRefusal(['ticket', 'pr', '1', '--url', 'pull/1'], 'Not an http(s) URL')
  })
})

describe('ticket create', () => {
  it('numbers the ticket and inherits the lane Full auto', () => {
    const created = pt('ticket', 'create', '--title', 'New', '--lane', 'dev', '--labels', 'x')
    expect(created).toMatchObject({ number: 3, laneId: 'dev', fullAuto: true })
    expect(pt('ticket', 'create', '--title', 'Other')).toMatchObject({ number: 4, laneId: 'unassigned', fullAuto: false })
  })

  it('refuses a blank title and a project without saved lanes', () => {
    expectRefusal(['ticket', 'create', '--title', ' '], 'Missing --title')
    const unsavedArguments = ['ticket', 'create', '--title', 'x', '--project', '/unsaved', '--user-data', userDataPath]
    expect(() => runTicketCommand(unsavedArguments)).toThrow('no saved lanes')
  })
})

describe('database safety', () => {
  it('refuses an older schema and leaves it as it was', () => {
    setSchemaVersion(SCHEMA_VERSION - 1)
    expectRefusal(['ticket', 'get', '1'], 'older than')
    expect(query('SELECT version FROM schema_meta')).toEqual([{ version: SCHEMA_VERSION - 1 }])
  })

  it('reads a newer schema but refuses to write to it', () => {
    setSchemaVersion(SCHEMA_VERSION + 1)
    expect(pt('ticket', 'get', '1').id).toBe('a1')
    expectRefusal(['ticket', 'move', '1', '--to', 'dev'], "main checkout's script")
  })

  it('creates nothing where there is no database', () => {
    const missingFolder = path.join(userDataPath, 'missing')
    const missingArguments = ['lanes', 'list', '--project', PROJECT, '--user-data', missingFolder]
    expect(() => runTicketCommand(missingArguments)).toThrow('No tracker database')
    expect(existsSync(missingFolder)).toBe(false)
  })

  it('opens a database that still has its old name', () => {
    renameSync(databasePath, path.join(userDataPath, 'project999.sqlite'))
    expect(pt('ticket', 'get', '1').id).toBe('a1')
    expect(existsSync(databasePath)).toBe(false)
  })

  it('refuses a project the tracker does not know', () => {
    const unknownArguments = ['lanes', 'list', '--project', '/unknown', '--user-data', userDataPath]
    expect(() => runTicketCommand(unknownArguments)).toThrow('Project /unknown does not exist')
  })
})

describe('the script', () => {
  it('uses the database of the app instance it was started from', async () => {
    const env = { ...process.env, PHASE999_USER_DATA: userDataPath }
    const { stdout } = await execFileAsync('node', [PT_SCRIPT, 'ticket', 'get', '1', '--project', PROJECT], { env })
    expect(JSON.parse(stdout).id).toBe('a1')
  }, 20_000)

  it('prints JSON on success and one line on stderr with exit 1 on failure', async () => {
    const { stdout, stderr } = await spawnPt('ticket', 'get', '1')
    expect(JSON.parse(stdout).id).toBe('a1')
    expect(stderr).toBe('')
    const failure = await spawnPt('ticket', 'move', '1', '--to', 'dev', '--from', 'in-dev').catch((error) => error)
    expect(failure).toMatchObject({ code: 1, stdout: '' })
    expect(failure.stderr.trim().split('\n')).toHaveLength(1)
  }, 20_000)

  it('gives concurrent creates different numbers', async () => {
    const titles = ['one', 'two', 'three', 'four']
    const results = await Promise.all(titles.map((title) => spawnPt('ticket', 'create', '--title', title)))
    const numbers = results.map(({ stdout }) => JSON.parse(stdout).number)
    expect(numbers.sort()).toEqual([3, 4, 5, 6])
  }, 20_000)
})
