import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { StateRepository } from '../electron/storage/stateRepository.ts'
import { runsToInterrupt } from '../src/shared/autoRun.ts'
import { createDefaultBoard } from '../src/shared/board.ts'
import { laneLaunchPlan, NOTHING_RUNS_REASON } from '../src/shared/laneRunner.ts'
import { mergeScannedProjects } from '../src/shared/projects.ts'
import { DATABASE_FILE_NAME, LEGACY_USER_DATA, LIVE_USER_DATA } from './lib/live-data.mjs'
import { HARMLESS_PROMPT, readSeed, seedTestBoard, turnOffAgents } from './lib/test-seed.mjs'
import { boardPreparation, parseArgs } from './test-app.mjs'

const TEST_BOARD = '/scratch/projects/test-board'
const OTHER_BOARD = '/code/other'

const EXAMPLE_SEED = {
  lanes: [{ name: 'Dev', fullAuto: true }, { name: 'In Review', prompt: 'Reply OK and stop.' }],
  tickets: [
    {
      title: 'Running ticket',
      lane: 'dev',
      fullAuto: true,
      pullRequest: { url: 'https://github.com/example/repo/pull/1' },
      checklist: ['Plain item', { text: 'Done item', done: true }],
      agentRun: { status: 'running' }
    },
    { title: 'Merged ticket', lane: 'in-review', pullRequest: { url: 'https://github.com/example/repo/pull/2', state: 'merged' } },
    { title: 'No lane' }
  ]
}

let scratch
let userData

beforeEach(() => {
  scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'pt-test-seed-spec-'))
  userData = path.join(scratch, 'userdata')
  fs.mkdirSync(userData)
})

afterEach(() => fs.rmSync(scratch, { recursive: true, force: true }))

const seedFile = (content) => {
  const seedPath = path.join(scratch, 'seed.json')
  fs.writeFileSync(seedPath, typeof content === 'string' ? content : JSON.stringify(content))
  return seedPath
}

const inRepository = (work) => {
  const repository = new StateRepository(userData)
  try {
    return work(repository)
  } finally {
    repository.close()
  }
}

const inDatabase = (work) => {
  const database = new DatabaseSync(path.join(userData, DATABASE_FILE_NAME))
  try {
    return work(database)
  } finally {
    database.close()
  }
}

const boardAt = (projectPath) => inRepository((repository) => repository.peekState().boards[projectPath])

const seed = (content) => seedTestBoard({ userData, projectPath: TEST_BOARD, seed: readSeed(seedFile(content)) })

const project = (projectPath) => ({
  path: projectPath,
  name: path.basename(projectPath),
  status: 'unknown',
  priority: 'none',
  notes: '',
  source: 'first-party',
  hasGit: true,
  hasPackageJson: true,
  hasReadme: true,
  lastScannedAt: '2026-01-01T00:00:00.000Z'
})

describe('seedTestBoard', () => {
  it('writes the lanes in file order, with a harmless prompt where none is given', () => {
    seed(EXAMPLE_SEED)
    expect(boardAt(TEST_BOARD).lanes).toMatchObject([
      { id: 'dev', name: 'Dev', agentPrompt: HARMLESS_PROMPT, fullAuto: true },
      { id: 'in-review', name: 'In Review', agentPrompt: 'Reply OK and stop.', fullAuto: false }
    ])
  })

  it('writes every ticket field', () => {
    seed(EXAMPLE_SEED)
    const [running, merged, unplaced] = boardAt(TEST_BOARD).tickets
    expect(running).toMatchObject({
      number: 1,
      title: 'Running ticket',
      laneId: 'dev',
      fullAuto: true,
      pullRequestUrl: 'https://github.com/example/repo/pull/1',
      pullRequestState: 'open',
      checklist: [{ text: 'Plain item', done: false }, { text: 'Done item', done: true }],
      agentRun: { status: 'running', mode: 'headless', laneId: 'dev', output: '' }
    })
    expect(merged).toMatchObject({ number: 2, laneId: 'in-review', fullAuto: false, pullRequestState: 'merged' })
    expect(merged.pullRequestMergedAt).toBeTruthy()
    expect(unplaced).toMatchObject({ number: 3, laneId: 'unassigned' })
  })

  it('uses the default lanes with the harmless prompt when the seed has none', () => {
    seed({ tickets: [{ title: 'Idea ticket', lane: 'Idea' }] })
    const { lanes } = boardAt(TEST_BOARD)
    expect(lanes.map(({ id }) => id)).toEqual(createDefaultBoard().lanes.map(({ id }) => id))
    expect(lanes.every(({ agentPrompt }) => agentPrompt === HARMLESS_PROMPT)).toBe(true)
  })

  it.each([['succeeded', true], ['failed', false], ['blocked', false], ['interrupted', undefined]])(
    'marks a %s run with succeeded=%s',
    (status, succeeded) => {
      seed({ tickets: [{ title: 'Finished', lane: 'Idea', agentRun: { status, output: 'Done.' } }] })
      const [{ agentRun }] = boardAt(TEST_BOARD).tickets
      expect(agentRun).toMatchObject({ status, output: 'Done.' })
      expect(agentRun.succeeded).toBe(succeeded)
    }
  )

  it('keeps a default running run running in an app started after the seed', () => {
    seed(EXAMPLE_SEED)
    const { tickets } = boardAt(TEST_BOARD)
    const appStartedAt = Date.now() + 5_000
    const tenHoursLater = appStartedAt + 10 * 3_600_000
    expect(runsToInterrupt(tickets, {}, tenHoursLater, appStartedAt)).toEqual([])
  })

  it('keeps an explicit start time, so a past one is interrupted', () => {
    const startedAt = '2026-01-01T00:00:00.000Z'
    seed({ tickets: [{ title: 'Old run', agentRun: { status: 'running', startedAt } }] })
    const { tickets } = boardAt(TEST_BOARD)
    expect(tickets[0].agentRun.startedAt).toBe(startedAt)
    expect(runsToInterrupt(tickets, {}, Date.now(), Date.now())).toHaveLength(1)
  })

  it('survives the first scan', () => {
    inRepository((repository) => repository.upsertProject(project(OTHER_BOARD)))
    seed(EXAMPLE_SEED)
    const seededBoard = boardAt(TEST_BOARD)
    inRepository((repository) => {
      const scannedState = mergeScannedProjects(repository.getState(), [project(TEST_BOARD)], [])
      repository.saveState(scannedState)
    })
    expect(boardAt(TEST_BOARD)).toEqual(seededBoard)
    expect(boardAt(OTHER_BOARD)).toBeUndefined()
  })

  it('migrates a copy whose schema is behind', () => {
    inRepository((repository) => repository.upsertProject(project(OTHER_BOARD)))
    inDatabase((database) => database.exec('ALTER TABLE tickets DROP COLUMN restored_at; UPDATE schema_meta SET version = 15'))
    seed(EXAMPLE_SEED)
    expect(boardAt(TEST_BOARD).tickets).toHaveLength(3)
  })
})

describe('readSeed', () => {
  const ticket = (fields) => ({ tickets: [{ title: 'T', ...fields }] })

  it.each([
    ['invalid JSON', '{ nope', /seed\.json: /],
    ['a list', [], 'The seed must be an object.'],
    ['neither lanes nor tickets', {}, 'needs lanes or tickets'],
    ['empty lanes', { lanes: [] }, 'lanes must not be empty'],
    ['an unknown top field', { lane: [] }, 'lane is not a seed field. Allowed: lanes, tickets.'],
    ['an unknown lane field', { lanes: [{ name: 'A', color: 'red' }] }, 'lanes[0].color is not a seed field'],
    ['an unknown ticket field', ticket({ lan: 'Idea' }), 'tickets[0].lan is not a seed field. Allowed: title, lane'],
    ['an unknown run field', ticket({ agentRun: { status: 'running', cwd: '/' } }), 'tickets[0].agentRun.cwd is not a seed field'],
    ['an unknown checklist field', ticket({ checklist: [{ text: 'a', checked: true }] }), 'tickets[0].checklist[0].checked is not'],
    ['a field named like a built-in', '{"tickets":[{"title":"T","__proto__":1}]}', 'tickets[0].__proto__ is not a seed field'],
    ['a missing title', { tickets: [{}] }, 'tickets[0].title is required'],
    ['a blank title', { tickets: [{ title: ' ' }] }, 'tickets[0].title must not be blank'],
    ['a missing lane name', { lanes: [{}] }, 'lanes[0].name is required'],
    ['a text Full auto', ticket({ fullAuto: 'yes' }), 'tickets[0].fullAuto must be true or false'],
    ['a null value', ticket({ pullRequest: null }), 'tickets[0].pullRequest must be an object'],
    ['a non-web pull request', ticket({ pullRequest: { url: 'file:///x' } }), 'tickets[0].pullRequest.url must be an http(s) URL'],
    ['a bad pull request state', ticket({ pullRequest: { url: 'https://x.y/1', state: 'done' } }), 'state must be one of open, draft, merged, closed'],
    ['a bad run status', ticket({ agentRun: { status: 'busy' } }), 'tickets[0].agentRun.status must be one of running'],
    ['a bad start time', ticket({ agentRun: { status: 'running', startedAt: 'soon' } }), 'startedAt must be a date'],
    ['tickets that are no list', { tickets: {} }, 'tickets must be a list'],
    ['an unknown lane', { lanes: [{ name: 'Dev' }], tickets: [{ title: 'T', lane: 'QA' }] }, 'tickets[0].lane names an unknown lane "QA". Lanes: No Workflow, No status, Dev.'],
    ['lanes that give one id', { lanes: [{ name: 'In Dev' }, { name: 'in-dev' }] }, 'gives the same lane id as "In Dev"'],
    ['a lane name with no letters', { lanes: [{ name: '!!!' }] }, 'needs a letter a-z or a digit'],
    ['a No status lane', { lanes: [{ name: 'no STATUS' }] }, 'built-in No status lane'],
    ['a No Workflow lane', { lanes: [{ name: 'no workflow' }] }, 'built-in No Workflow lane'],
    ['an unassigned lane', { lanes: [{ name: 'Unassigned' }] }, 'built-in No status lane']
  ])('refuses %s', (_case, content, message) => {
    expect(() => readSeed(seedFile(content))).toThrow(message)
  })

  it('names a missing file', () => {
    const missingPath = path.join(scratch, 'missing.json')
    expect(() => readSeed(missingPath)).toThrow(`Seed file ${missingPath}: `)
  })

  it('takes a path relative to the current folder', () => {
    const relativePath = path.relative(process.cwd(), seedFile(EXAMPLE_SEED))
    expect(readSeed(relativePath).tickets).toHaveLength(3)
  })
})

describe('turnOffAgents', () => {
  const turnOff = () => turnOffAgents({ userData, projectPath: TEST_BOARD })
  const lane = (name) => ({ id: name.toLowerCase(), name, agentPrompt: 'Work.', agentFilePath: '', fullAuto: true })
  const launchPlansAt = (projectPath) => {
    const { lanes, unassignedLane } = boardAt(projectPath)
    return [unassignedLane, ...lanes].map((boardLane) => laneLaunchPlan(boardLane, 1))
  }
  const nothingRuns = { tickets: 'none', orchestrator: 'none', blockedReason: NOTHING_RUNS_REASON }

  it('blocks every lane of a seeded board and keeps its Full auto flags', () => {
    seed(EXAMPLE_SEED)
    turnOff()
    expect(launchPlansAt(TEST_BOARD)).toEqual([nothingRuns, nothingRuns, nothingRuns])
    expect(boardAt(TEST_BOARD).lanes[0].fullAuto).toBe(true)
  })

  it('saves default lanes for boards without any, the test board included', () => {
    inRepository((repository) => repository.upsertProject(project(OTHER_BOARD)))
    turnOff()
    const laneCount = createDefaultBoard().lanes.length + 1
    expect(launchPlansAt(TEST_BOARD)).toEqual(Array(laneCount).fill(nothingRuns))
    expect(launchPlansAt(OTHER_BOARD)).toEqual(Array(laneCount).fill(nothingRuns))
  })

  it('covers a locked active workflow and an inactive one, and keeps the lock', () => {
    const inactiveId = inRepository((repository) => {
      repository.upsertProject(project(OTHER_BOARD))
      for (const name of ['First', 'Second']) repository.createSwimLane(OTHER_BOARD, lane(name))
      const { boards } = repository.cloneWorkflow(OTHER_BOARD, 'Inactive')
      const { workflows, activeWorkflowId } = boards[OTHER_BOARD]
      repository.setWorkflowLocked(OTHER_BOARD, activeWorkflowId, true)
      return workflows.find(({ id }) => id !== activeWorkflowId).id
    })
    turnOff()
    expect(launchPlansAt(OTHER_BOARD)).toEqual([nothingRuns, nothingRuns, nothingRuns])
    expect(inRepository((repository) => repository.isActiveWorkflowLocked(OTHER_BOARD))).toBe(true)

    inRepository((repository) => repository.activateWorkflow(OTHER_BOARD, inactiveId))
    expect(boardAt(OTHER_BOARD).lanes).toMatchObject([
      { name: 'First', agentPrompt: 'Work.', fullAuto: true },
      { name: 'Second', agentPrompt: 'Work.', fullAuto: true }
    ])
    expect(launchPlansAt(OTHER_BOARD)).toEqual([nothingRuns, nothingRuns, nothingRuns])
  })

  it('clears saved start requests', () => {
    seed(EXAMPLE_SEED)
    inRepository((repository) => {
      const [ticket] = repository.peekState().boards[TEST_BOARD].tickets
      repository.updateTicket(ticket.id, { startRequest: { id: 'request', laneId: 'dev' } })
    })
    turnOff()
    expect(boardAt(TEST_BOARD).tickets[0].startRequest).toBeUndefined()
  })
})

describe('live data', () => {
  it.each([LIVE_USER_DATA, LEGACY_USER_DATA])('is refused before anything is opened: %s', (livePath) => {
    const target = { userData: livePath, projectPath: TEST_BOARD }
    expect(() => seedTestBoard({ ...target, seed: { lanes: [], tickets: [] } })).toThrow('live userData')
    expect(() => turnOffAgents(target)).toThrow('live userData')
  })

  it.runIf(fs.existsSync(LIVE_USER_DATA))('is refused through a symlink', () => {
    const link = path.join(scratch, 'link')
    fs.symlinkSync(LIVE_USER_DATA, link)
    expect(() => turnOffAgents({ userData: link, projectPath: TEST_BOARD })).toThrow('live userData')
  })
})

describe('test-app options', () => {
  it('reads --seed and --no-agents with the other options', () => {
    const options = parseArgs(['--dev', '--seed', 'a.json', '--no-agents', '--port', '9444'])
    expect(options).toMatchObject({ dev: true, seedPath: 'a.json', noAgents: true, port: 9444 })
  })

  it.each([[['--seed']], [['--seed', '--no-agents']]])('refuses %j', (argv) => {
    expect(() => parseArgs(argv)).toThrow('--seed needs a JSON file path.')
  })

  it('touches nothing without an option', async () => {
    const prepareBoard = await boardPreparation(parseArgs([]))
    prepareBoard({ scratch, userData, projectPath: TEST_BOARD })
    expect(fs.readdirSync(userData)).toEqual([])
  })

  it('seeds first, then turns the seeded lanes off', async () => {
    const prepareBoard = await boardPreparation({ seedPath: seedFile(EXAMPLE_SEED), noAgents: true })
    prepareBoard({ scratch, userData, projectPath: TEST_BOARD })
    expect(boardAt(TEST_BOARD).lanes).toMatchObject([{ id: 'dev', agentRunner: 'none' }, { id: 'in-review', agentRunner: 'none' }])
  })

  it('removes the scratch folder when preparing fails', async () => {
    const prepareBoard = await boardPreparation({ noAgents: true })
    fs.writeFileSync(path.join(userData, DATABASE_FILE_NAME), 'not a database, but long enough to be read as one')
    expect(() => prepareBoard({ scratch, userData, projectPath: TEST_BOARD })).toThrow()
    expect(fs.existsSync(scratch)).toBe(false)
  })
})
