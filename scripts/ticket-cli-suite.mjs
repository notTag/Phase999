import { execFile } from 'node:child_process'
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { promisify } from 'node:util'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { StateRepository } from '../electron/storage/stateRepository'
import { createSeedState, leadOrchestratorPrompt, ticketAgentPrompt } from '../src/shared/projectTypes'
import { questionCommandsIn } from '../src/shared/questionPromptHarness'

const execFileAsync = promisify(execFile)

export const PROJECT = '/repo-a'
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

export const seedDatabase = (userDataPath) => {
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

export const newSeededFolder = () => {
  const userDataPath = mkdtempSync(path.join(tmpdir(), 'ticket-cli-test-'))
  seedDatabase(userDataPath)
  return userDataPath
}

export const removeFolder = (folder) => rmSync(folder, { recursive: true, force: true })

export const describeTicketCli = (cliName, openCli) => {
  let cli

  beforeEach(async () => {
    cli = await openCli()
  })

  afterEach(() => cli?.close())

  const boardOptions = () => ['--project', PROJECT, '--user-data', cli.userDataPath]
  const pt = (...commandArguments) => cli.run([...commandArguments, ...boardOptions()])
  const spawnPt = (...commandArguments) => cli.spawn([...commandArguments, ...boardOptions()])
  const query = (sql) => cli.query(sql)
  const allTickets = () => query('SELECT * FROM tickets ORDER BY id')
  const ticketRow = async (id) => (await query(`SELECT * FROM tickets WHERE id = '${id}'`))[0]

  const textFile = (name, text) => {
    const filePath = path.join(cli.userDataPath, name)
    writeFileSync(filePath, text)
    return filePath
  }

  const expectRefusal = async (commandArguments, message) => {
    const before = await allTickets()
    await expect(pt(...commandArguments)).rejects.toThrow(message)
    expect(await allTickets()).toEqual(before)
  }

  describe(cliName, () => {
    describe('reads', () => {
      it('summarises a ticket', async () => {
        expect(await pt('ticket', 'get', '#1')).toMatchObject({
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

      it('picks fields and names the valid ones when a field is unknown', async () => {
        expect(await pt('ticket', 'get', '1', '--fields', 'description,version')).toEqual({ description: 'Original', version: null })
        await expectRefusal(['ticket', 'get', '1', '--fields', 'pr_url'], /Unknown field pr_url.*pullRequestUrl/)
      })

      it('lists lanes in board order, with the row-less No Workflow and No status lanes first', async () => {
        const lanes = await pt('lanes', 'list')
        expect(lanes.map(({ id }) => id)).toEqual(['no-workflow', 'unassigned', 'prd', 'dev', 'in-dev', 'release', 'twin-2'])
        expect(lanes[0]).toEqual({ id: 'no-workflow', name: 'No Workflow', position: -2 })
        expect(lanes[2]).toEqual({ id: 'prd', name: 'PRD', position: 0 })
      })

      it('reads an agent run, or one value in it', async () => {
        expect(await pt('ticket', 'agent-run', '1')).toMatchObject({ output: 'done', status: 'succeeded' })
        expect(await pt('ticket', 'agent-run', '1', '--path', 'status')).toBe('succeeded')
        await expectRefusal(['ticket', 'agent-run', '1', '--path', 'state'], /No "state".*status/)
        await expectRefusal(['ticket', 'agent-run', '2'], 'has no agent run')
      })
    })

    describe('ticket move', () => {
      it('lands like a completion move and records the lane visit', async () => {
        const moved = await pt('ticket', 'move', '1', '--to', 'development', '--from', 'prd')
        expect(moved).toMatchObject({ laneId: 'dev', from: 'prd', to: 'dev' })
        expect(await ticketRow('a1')).toMatchObject({
          lane_id: 'dev',
          move_to_lane_id: null,
          ready_lane_id: null,
          next_lane_rules_json: null
        })
        expect((await ticketRow('a1')).updated_at).toMatch(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/)
        expect((await ticketRow('a1')).updated_at).not.toBe('2026-01-01T00:00:00.000Z')
        const visits = await query("SELECT lane_id, CASE WHEN left_at IS NULL THEN 1 ELSE 0 END AS open FROM ticket_lane_visits WHERE ticket_id = 'a1' ORDER BY id")
        expect(visits).toEqual([{ lane_id: 'prd', open: 0 }, { lane_id: 'dev', open: 1 }])
      })

      it('leaves the same number in another project alone', async () => {
        const before = await ticketRow('b1')
        await pt('ticket', 'move', '1', '--to', 'dev')
        expect(await ticketRow('b1')).toEqual(before)
      })

      it('matches ids before names and accepts the unassigned lane', async () => {
        expect((await pt('ticket', 'move', '1', '--to', 'release')).to).toBe('release')
        expect(await pt('ticket', 'move', '1', '--to', 'unassigned')).toMatchObject({ laneId: 'unassigned', laneName: 'No status' })
      })

      it('#482 clears the next lane and the wait of a ticket moved to No Workflow, and lets it out again', async () => {
        await pt('ticket', 'update', '1', '--waits-for', '2', '--hold-lane', 'dev')
        await query(`UPDATE tickets SET next_lane_rules_json = '[{"rule":"has UI","laneId":"dev"}]' WHERE id = 'a1'`)
        const moved = await pt('ticket', 'move', '1', '--to', 'no workflow')
        expect(moved).toMatchObject({ laneId: 'no-workflow', laneName: 'No Workflow', nextLaneId: null })
        expect(await ticketRow('a1')).toMatchObject({
          move_to_lane_id: null,
          next_lane_rules_json: null,
          waits_for_json: null,
          hold_lane_id: null,
          ready_lane_id: null
        })
        expect(await pt('ticket', 'move', '1', '--to', 'prd')).toMatchObject({ laneId: 'prd', nextLaneId: 'dev' })
      })

      it('#482 refuses a next lane or a wait in No Workflow, and No Workflow as a next lane', async () => {
        await expectRefusal(['ticket', 'update', '2', '--next-lane', 'no-workflow'], "No Workflow can't be a Next Lane.")
        await expectRefusal(['ticket', 'update', '2', '--waits-for', '1', '--hold-lane', 'no-workflow'], 'Lane no-workflow does not exist.')
        await expectRefusal(['ticket', 'update', '2', '--to', 'no-workflow', '--waits-for', '1'], "Tickets in No Workflow can't wait for other tickets.")
        await pt('ticket', 'move', '2', '--to', 'no-workflow')
        await expectRefusal(['ticket', 'update', '2', '--next-lane', 'prd'], "Tickets in No Workflow can't have a Next Lane.")
        await expectRefusal(['ticket', 'update', '2', '--waits-for', '1'], "Tickets in No Workflow can't wait for other tickets.")
        expect(await pt('ticket', 'update', '2', '--next-lane', '', '--waits-for', '', '--branch', 'notes')).toMatchObject({ branchName: 'notes' })
      })

      it('#482 ignores a next lane written by SQL that leads in or out of No Workflow', async () => {
        await query("UPDATE tickets SET move_to_lane_id = 'no-workflow', next_lane_rules_json = NULL WHERE id = 'a1'")
        expect(await pt('ticket', 'get', '1')).toMatchObject({ laneId: 'prd', nextLaneId: 'dev' })
        await query("UPDATE tickets SET lane_id = 'no-workflow', move_to_lane_id = 'dev' WHERE id = 'a1'")
        expect(await pt('ticket', 'get', '1')).toMatchObject({ laneId: 'no-workflow', nextLaneId: null })
      })

      it('#482 creates a ticket in No Workflow, and calls a lane of the same name ambiguous', async () => {
        expect(await pt('ticket', 'create', '--title', 'Note', '--lane', 'no-workflow')).toMatchObject({ laneId: 'no-workflow', fullAuto: false })
        await query("UPDATE swim_lanes SET name = 'No Workflow' WHERE id = 'release'")
        await expectRefusal(['ticket', 'move', '1', '--to', 'No Workflow'], 'Ambiguous lane "No Workflow"')
      })

      it('moves a ticket out of a lane the board no longer has', async () => {
        await query("UPDATE tickets SET lane_id = 'parked' WHERE id = 'a1'")
        expect(await pt('ticket', 'move', '1', '--to', 'prd', '--from', 'parked')).toMatchObject({ from: 'parked', to: 'prd' })
      })

      it('writes nothing on a guard miss, a no-op move, or a lane it cannot resolve', async () => {
        await expectRefusal(['ticket', 'move', '1', '--to', 'in-dev', '--from', 'dev'], 'is in lane "prd", not "dev"')
        await expectRefusal(['ticket', 'move', '1', '--to', 'prd'], 'already in lane')
        await expectRefusal(['ticket', 'move', '1', '--to', 'nowhere'], /Unknown lane.*prd \(PRD\)/)
        await expectRefusal(['ticket', 'move', '1', '--to', 'TWIN'], 'Ambiguous lane')
        await expectRefusal(['ticket', 'move', '99', '--to', 'dev'], 'No ticket #99')
        await expectRefusal(['ticket', 'move', '1'], 'Missing --to')
      })
    })

    describe('ticket update', () => {
      it('writes fields as text and moves in one step', async () => {
        const description = textFile('description.md', '# Ünïcode\n')
        const updated = await pt('ticket', 'update', '1', '--description-file', description, '--branch', 'b', '--worktree', '/w', '--labels', 'x, y', '--to', 'dev')
        expect(updated).toMatchObject({ laneId: 'dev', branchName: 'b', worktreePath: '/w', from: 'prd' })
        const [stored] = await query("SELECT description, labels_json FROM tickets WHERE id = 'a1'")
        expect(stored).toEqual({ description: '# Ünïcode\n', labels_json: '["x","y"]' })
      })

      it('writes no field when the move is refused', async () => {
        await expectRefusal(['ticket', 'update', '1', '--branch', 'b', '--to', 'in-dev', '--from', 'dev'], 'not "dev"')
      })

      it('appends after a blank line and clears with empty strings', async () => {
        await pt('ticket', 'update', '1', '--append-description-file', textFile('more.md', 'More'), '--labels', 'x', '--branch', 'b')
        expect((await ticketRow('a1')).description).toBe('Original\n\nMore')
        await pt('ticket', 'update', '1', '--labels', '', '--branch', '', '--next-lane', '')
        expect(await ticketRow('a1')).toMatchObject({ labels_json: null, branch_name: null, move_to_lane_id: null })
      })

      it('saves the other edits when the text to append is blank', async () => {
        const blankFile = textFile('blank.md', ' \n')
        const moved = await pt('ticket', 'update', '1', '--append-description-file', blankFile, '--branch', 'b', '--to', 'dev')
        expect(moved).toMatchObject({ branchName: 'b', laneId: 'dev' })
        expect((await ticketRow('a1')).description.trim()).toBe('Original')
      })

      it('clears an unconditional next lane but keeps conditional rules', async () => {
        await pt('ticket', 'update', '1', '--next-lane', '')
        expect(await pt('ticket', 'get', '1', '--fields', 'nextLaneRules,moveToLaneId')).toEqual({ nextLaneRules: null, moveToLaneId: null })
        const conditionalRules = [{ rule: 'has UI', laneId: 'dev' }]
        await query(`UPDATE tickets SET next_lane_rules_json = '${JSON.stringify(conditionalRules)}' WHERE id = 'a1'`)
        await pt('ticket', 'update', '1', '--next-lane', '')
        expect((await pt('ticket', 'get', '1', '--fields', 'nextLaneRules')).nextLaneRules).toEqual(conditionalRules)
      })

      it('sets the next lane by name', async () => {
        expect((await pt('ticket', 'update', '2', '--next-lane', 'Release')).nextLaneId).toBe('in-dev')
      })

      it('stores existing attachment paths only', async () => {
        mkdirSync(path.join(cli.userDataPath, 'attachments'))
        const image = textFile('attachments/shot.png', '')
        const outsideImage = textFile('outside.png', '')
        await expectRefusal(['ticket', 'update', '1', '--images-file', textFile('outside.json', JSON.stringify([outsideImage]))], 'only shows images inside')
        await pt('ticket', 'update', '1', '--images-file', textFile('images.json', JSON.stringify([image])))
        expect(JSON.parse((await ticketRow('a1')).images_json)).toEqual([image])
        await expectRefusal(['ticket', 'update', '1', '--images-file', textFile('gone.json', '["/no/such.png"]')], 'No image at')
        await expectRefusal(['ticket', 'update', '1', '--images-file', textFile('relative.json', '["a.png"]')], 'absolute paths')
        await expectRefusal(['ticket', 'update', '1', '--images-file', textFile('broken.json', '[')], 'not valid JSON')
      })

      it('refuses empty, conflicting, unknown and missing input', async () => {
        const file = textFile('text.md', 'text')
        await expectRefusal(['ticket', 'update', '1'], 'Nothing to update')
        await expectRefusal(['ticket', 'update', '1', '--next-lane', 'dev', '--to', 'dev'], 'cannot be combined')
        await expectRefusal(['ticket', 'update', '1', '--description-file', file, '--append-description-file', file], 'not both')
        await expectRefusal(['ticket', 'update', '1', '--description-file', '/no/such.md'], 'No file at')
      })
    })

    describe('#438 story points', () => {
      const pointsOf = async (number) => (await pt('ticket', 'get', number, '--fields', 'storyPoints')).storyPoints

      it('sets each value of the scale, alone and with other fields, and clears it with an empty string', async () => {
        for (const points of [1, 2, 3, 5, 8, 13]) {
          await pt('ticket', 'update', '1', '--story-points', String(points))
          expect(await pointsOf('1')).toBe(points)
        }
        await pt('ticket', 'update', '1', '--story-points', '5', '--branch', 'sized', '--to', 'dev')
        expect(await pointsOf('1')).toBe(5)
        expect(await ticketRow('a1')).toMatchObject({ branch_name: 'sized', lane_id: 'dev' })
        await pt('ticket', 'update', '1', '--story-points', '')
        expect(await pointsOf('1')).toBeNull()
      })

      it('refuses values outside the scale', async () => {
        for (const refused of ['4', '0', '2.5', 'three']) {
          await expectRefusal(['ticket', 'update', '1', '--story-points', refused], 'storyPoints must be one of 1, 2, 3, 5, 8, 13')
        }
      })
    })

    describe('#441 start requests', () => {
      const refusal = { id: 'earlier', laneId: 'dev', reason: 'The branch is in use' }
      const storeRefusal = () => query(`UPDATE tickets SET start_refusal_json = '${JSON.stringify(refusal)}' WHERE id = 'a2'`)

      it('shows no request and no refusal by default', async () => {
        expect(await pt('ticket', 'get', '2')).toMatchObject({ startRequest: null, startRefusal: null })
      })

      it('writes a request under a new id each time, clears the refusal, and clears with an empty string', async () => {
        await storeRefusal()
        expect((await pt('ticket', 'get', '2')).startRefusal).toEqual(refusal)
        const first = await pt('ticket', 'update', '2', '--request-start', 'Development')
        expect(first).toMatchObject({ startRequest: { id: expect.stringMatching(/\S/), laneId: 'dev' }, startRefusal: null })
        const second = await pt('ticket', 'update', '2', '--request-start', 'dev', '--branch', 'b')
        expect(second.branchName).toBe('b')
        expect(second.startRequest.id).not.toBe(first.startRequest.id)
        const { startRequest } = second
        expect(await pt('ticket', 'get', '2')).toMatchObject({ startRequest, startRefusal: null })
        expect(await pt('ticket', 'get', '2', '--fields', 'startRequest,startRefusal')).toEqual({ startRequest, startRefusal: null })
        expect((await pt('ticket', 'update', '2', '--request-start', '')).startRequest).toBeNull()
      })

      it('writes a request together with a move', async () => {
        await storeRefusal()
        const moved = await pt('ticket', 'update', '2', '--request-start', 'prd', '--to', 'prd')
        expect(moved).toMatchObject({ laneId: 'prd', startRequest: { laneId: 'prd' }, startRefusal: null })
      })

      it('refuses an unknown lane, and the option on create', async () => {
        await expectRefusal(['ticket', 'update', '2', '--request-start', 'nowhere'], 'Unknown lane "nowhere"')
        await expectRefusal(['ticket', 'create', '--title', 'x', '--request-start', 'dev'], "Unknown option '--request-start'")
      })
    })

    describe('#449 the trash', () => {
      const trashTicket = async (id, number) => {
        const columns = 'id, project_path, number, title, lane_id, deleted_at, ticket_json, lane_visits_json'
        await query(`INSERT INTO trashed_tickets (${columns}) VALUES ('${id}', '${PROJECT}', ${number}, 'Trashed', 'dev', 'd', '{}', '[]')`)
      }

      it('shows when a ticket was restored', async () => {
        expect(await pt('ticket', 'get', '2', '--fields', 'restoredAt')).toEqual({ restoredAt: null })
        await query("UPDATE tickets SET restored_at = '2026-01-06T00:00:00.000Z' WHERE id = 'a2'")
        expect(await pt('ticket', 'get', '2', '--fields', 'restoredAt')).toEqual({ restoredAt: '2026-01-06T00:00:00.000Z' })
      })

      it('finds no trashed ticket and gives its number to no new one', async () => {
        await trashTicket('trashed', 7)
        await expectRefusal(['ticket', 'get', '7'], 'No ticket #7')
        expect((await pt('ticket', 'create', '--title', 'New')).number).toBe(8)
      })
    })

    describe('#392 ticket waits', () => {
      const waitOf = (number) => pt('ticket', 'get', number, '--fields', 'waitsFor,holdLaneId')

      it('sets a wait on create and update, and clears each part with an empty string', async () => {
        const created = await pt('ticket', 'create', '--title', 'Next', '--waits-for', '1, #2', '--hold-lane', 'Development')
        expect(await waitOf(String(created.number))).toEqual({ waitsFor: [1, 2], holdLaneId: 'dev' })
        await pt('ticket', 'update', '3', '--waits-for', '2')
        expect(await waitOf('3')).toEqual({ waitsFor: [2], holdLaneId: 'dev' })
        await pt('ticket', 'update', '3', '--hold-lane', 'prd', '--to', 'dev')
        expect(await waitOf('3')).toEqual({ waitsFor: [2], holdLaneId: 'prd' })
        await pt('ticket', 'update', '3', '--waits-for', '', '--hold-lane', '')
        expect(await waitOf('3')).toEqual({ waitsFor: null, holdLaneId: null })
      })

      it('refuses itself, loops, unknown tickets, unknown lanes and a board without a default hold lane', async () => {
        await expectRefusal(['ticket', 'update', '1', '--waits-for', '2'], 'This board has no default hold lane. Add --hold-lane <lane>.')
        await expectRefusal(['ticket', 'create', '--title', 'x', '--waits-for', '2'], 'no default hold lane')
        await pt('ticket', 'update', '1', '--waits-for', '2', '--hold-lane', 'dev')
        await expectRefusal(['ticket', 'update', '1', '--waits-for', '1'], "A ticket can't wait for itself.")
        await expectRefusal(['ticket', 'update', '1', '--waits-for', '2,99'], `No ticket #99 in project ${PROJECT}`)
        await expectRefusal(['ticket', 'update', '1', '--waits-for', 'two'], 'Not a ticket number')
        await expectRefusal(['ticket', 'update', '1', '--hold-lane', 'qa'], 'Unknown lane "qa"')
        await expectRefusal(
          ['ticket', 'update', '2', '--waits-for', '1', '--hold-lane', 'dev'],
          'That makes a loop: #2 waits for #1, #1 waits for #2. Clear one of those waits first.'
        )
      })

      it('uses the in-development lane when the board has one', async () => {
        await query("UPDATE swim_lanes SET id = 'in-development' WHERE project_path = '/repo-a' AND id = 'dev'")
        await pt('ticket', 'update', '1', '--waits-for', '2')
        expect(await waitOf('1')).toEqual({ waitsFor: [2], holdLaneId: null })
      })
    })

    describe('ticket pr', () => {
      it('drops the old state and merge date with a new URL, and keeps them with the same one', async () => {
        const samePullRequest = await pt('ticket', 'pr', '1', '--url', 'https://github.com/o/r/pull/1')
        expect(samePullRequest.pullRequestState).toBe('merged')
        expect((await ticketRow('a1')).pull_request_merged_at).toBe('2026-01-02T00:00:00.000Z')
        await pt('ticket', 'pr', '1', '--url', 'https://github.com/o/r/pull/2')
        expect(await ticketRow('a1')).toMatchObject({ pull_request_state: null, pull_request_merged_at: null })
        expect((await pt('ticket', 'pr', '1', '--url', 'https://github.com/o/r/pull/2', '--state', 'open')).pullRequestState).toBe('open')
      })

      it('dates a merge it is told about', async () => {
        await pt('ticket', 'pr', '2', '--url', 'https://github.com/o/r/pull/2', '--state', 'open')
        await pt('ticket', 'pr', '2', '--url', 'https://github.com/o/r/pull/2', '--state', 'merged')
        expect((await ticketRow('a2')).pull_request_merged_at).toMatch(/^\d{4}-\d\d-\d\dT/)
      })

      it('refuses an unknown state and a non-web URL', async () => {
        await expectRefusal(['ticket', 'pr', '1', '--url', 'https://x.dev/1', '--state', 'done'], 'open, draft, merged, closed')
        await expectRefusal(['ticket', 'pr', '1', '--url', 'pull/1'], 'Not an http(s) URL')
      })
    })

    describe('ticket create', () => {
      it('numbers the ticket and inherits the lane Full auto', async () => {
        const created = await pt('ticket', 'create', '--title', 'New', '--lane', 'dev', '--labels', 'x')
        expect(created).toMatchObject({ number: 3, laneId: 'dev', fullAuto: true })
        expect(await pt('ticket', 'create', '--title', 'Other')).toMatchObject({ number: 4, laneId: 'unassigned', fullAuto: false })
      })

      it('refuses a blank title and a project without saved lanes', async () => {
        await expectRefusal(['ticket', 'create', '--title', ' '], 'Missing --title')
        const unsavedArguments = ['ticket', 'create', '--title', 'x', '--project', '/unsaved', '--user-data', cli.userDataPath]
        await expect(cli.run(unsavedArguments)).rejects.toThrow('no saved lanes')
      })
    })

    describe('the project', () => {
      it('must be one the tracker knows', async () => {
        const unknownArguments = ['lanes', 'list', '--project', '/unknown', '--user-data', cli.userDataPath]
        await expect(cli.run(unknownArguments)).rejects.toThrow('Project /unknown does not exist')
      })
    })

    describe('the script', () => {
      it('uses the data folder of the app instance it was started from', async () => {
        const env = { PHASE999_USER_DATA: cli.userDataPath }
        const { stdout } = await cli.spawn(['ticket', 'get', '1', '--project', PROJECT], env)
        expect(JSON.parse(stdout).id).toBe('a1')
      }, 60_000)

      it('prints JSON on success and one line on stderr with exit 1 on failure', async () => {
        const { stdout, stderr } = await spawnPt('ticket', 'get', '1')
        expect(JSON.parse(stdout).id).toBe('a1')
        expect(stderr).toBe('')
        const failure = await spawnPt('ticket', 'move', '1', '--to', 'dev', '--from', 'in-dev').catch((error) => error)
        expect(failure).toMatchObject({ code: 1, stdout: '' })
        expect(failure.stderr.trim().split('\n')).toHaveLength(1)
      }, 60_000)

      it('gives concurrent creates different numbers', async () => {
        const titles = ['one', 'two', 'three', 'four']
        const results = await Promise.all(titles.map((title) => spawnPt('ticket', 'create', '--title', title)))
        const numbers = results.map(({ stdout }) => JSON.parse(stdout).number)
        expect(numbers.sort()).toEqual([3, 4, 5, 6])
      }, 60_000)
    })

    describe('#450 questions', () => {
      const exactText = '  "Quotes" and \'quotes\'\r\n\t$(whoami) `id` \\n <b>& Ünï ✓\n\n'
      const questionFile = (text = 'Which one?') => textFile('question.md', text)
      const ask = (...options) => pt('question', 'ask', '--asker', 'ticket-agent', '--text-file', questionFile(), ...options)
      const answer = (id, text) =>
        query(`UPDATE questions SET state = 'answered', answer = '${text}', answered_at = '2026-01-01T00:00:00.000Z' WHERE id = '${id}'`)
      const expectNoQuestion = async (commandArguments, message) => {
        const before = await query('SELECT * FROM questions ORDER BY id')
        await expect(pt(...commandArguments)).rejects.toThrow(message)
        expect(await query('SELECT * FROM questions ORDER BY id')).toEqual(before)
      }

      it('asks with text from files and prints the question', async () => {
        const recommendation = textFile('recommendation.md', exactText)
        const asked = await pt(
          'question', 'ask', '--asker', 'ticket-agent', '--text-file', questionFile(exactText), '--recommendation-file', recommendation,
          '--ticket', '#1', '--lane', 'PRD', '--session', 'session', '--outlives-lane', 'true'
        )
        expect(asked).toEqual({
          id: expect.stringMatching(/\S/),
          projectPath: PROJECT,
          ticketId: 'a1',
          ticketNumber: 1,
          laneId: 'prd',
          asker: 'ticket-agent',
          sessionId: 'session',
          question: exactText,
          recommendation: exactText,
          outlivesLane: true,
          state: 'open',
          askedAt: expect.stringMatching(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/)
        })
        expect(await pt('question', 'get', asked.id)).toEqual(asked)
        expect((await query('SELECT question FROM questions'))[0].question).toBe(exactText)
      })

      it('asks about the board, and gives a ticket question the lane of its ticket', async () => {
        const ofBoard = await pt('question', 'ask', '--asker', 'lane-orchestrator', '--lane', 'Development', '--text-file', questionFile())
        expect(ofBoard).toMatchObject({ laneId: 'dev', outlivesLane: false })
        expect(ofBoard.ticketId).toBeUndefined()
        const fromLead = await pt('question', 'ask', '--asker', 'lead', '--text-file', questionFile())
        expect(fromLead.laneId).toBeUndefined()
        expect(await ask('--ticket', '2', '--session', '')).toMatchObject({ laneId: 'dev', ticketNumber: 2 })
        await query("UPDATE tickets SET lane_id = 'parked' WHERE id = 'a2'")
        expect(await ask('--ticket', '2', '--lane', 'parked')).toMatchObject({ laneId: 'parked' })
      })

      it('confirms an answer once and withdraws only an open question', async () => {
        const { id } = await ask('--ticket', '1')
        expect(await pt('question', 'confirm', id)).toMatchObject({ changed: false, question: { id, state: 'open' } })
        await answer(id, 'Yes')
        const confirmed = await pt('question', 'confirm', id)
        expect(confirmed).toMatchObject({ changed: true, question: { answer: 'Yes', deliveredAt: expect.any(String) } })
        expect(await pt('question', 'confirm', id)).toEqual({ ...confirmed, changed: false })
        expect(await pt('question', 'withdraw', id)).toEqual({ ...confirmed, changed: false })
        const open = await ask('--ticket', '1')
        const withdrawn = await pt('question', 'withdraw', open.id)
        expect(withdrawn).toMatchObject({ changed: true, question: { state: 'withdrawn', endedAt: expect.any(String) } })
        expect(await pt('question', 'withdraw', open.id)).toEqual({ ...withdrawn, changed: false })
      })

      it('marks the questions of the lane over when the ticket moves', async () => {
        const open = await ask('--ticket', '1')
        const outliving = await ask('--ticket', '1', '--outlives-lane', 'true')
        const answered = await ask('--ticket', '1')
        await answer(answered.id, 'Yes')
        await pt('ticket', 'move', '1', '--to', 'dev')
        expect(await pt('question', 'get', open.id)).toMatchObject({ state: 'over', overReason: 'moved', endedAt: expect.any(String) })
        expect((await pt('question', 'get', outliving.id)).state).toBe('open')
        expect((await pt('question', 'get', answered.id)).state).toBe('answered')
      })

      it('refuses what it cannot store and writes nothing', async () => {
        await expectNoQuestion(['question', 'ask', '--text-file', questionFile()], 'Missing --asker')
        await expectNoQuestion(['question', 'ask', '--asker', 'lead'], 'Missing --text-file')
        const askFrom = (asker, ...options) => ['question', 'ask', '--asker', asker, '--text-file', questionFile(), ...options]
        await expectNoQuestion(askFrom('user'), 'asker must be one of ticket-agent, lane-orchestrator, lead')
        await expectNoQuestion(askFrom('ticket-agent'), 'needs a ticket')
        await expectNoQuestion(askFrom('lane-orchestrator'), 'needs a lane')
        await expectNoQuestion(askFrom('lead', '--lane', 'dev'), "can't have a lane")
        await expectNoQuestion(askFrom('ticket-agent', '--ticket', '9'), `No ticket #9 in project ${PROJECT}`)
        await expectNoQuestion(askFrom('ticket-agent', '--ticket', '1', '--lane', 'dev'), 'Ticket #1 is in lane "prd", not "dev"')
        await expectNoQuestion(askFrom('ticket-agent', '--ticket', '1', '--lane', 'nowhere'), 'Unknown lane "nowhere"')
        await expectNoQuestion(askFrom('ticket-agent', '--ticket', '1', '--outlives-lane', 'yes'), '--outlives-lane must be true or false')
        await expectNoQuestion(['question', 'ask', '--asker', 'lead', '--text-file', '/no/such.md'], 'No file at')
        await expectNoQuestion(['question', 'ask', '--asker', 'lead', '--text-file', questionFile(' \t\r\n')], "question must be text that isn't blank")
      })

      it('treats a question of another board as not found', async () => {
        const otherBoard = ['--project', OTHER_PROJECT, '--user-data', cli.userDataPath]
        const theirs = await cli.run(['question', 'ask', '--asker', 'lead', '--text-file', questionFile(), ...otherBoard])
        for (const action of ['get', 'confirm', 'withdraw']) {
          await expectNoQuestion(['question', action, theirs.id], `Question ${theirs.id} does not exist.`)
          await expectNoQuestion(['question', action, 'none'], 'Question none does not exist.')
          await expectNoQuestion(['question', action], 'Missing question id')
        }
      })

      it('#451: takes the commands of a built prompt, and the wait ends on its output', async () => {
        const argumentsFile = path.join(cli.userDataPath, 'arguments')
        const outputFile = textFile('output', '')
        const recorder = textFile("it's a cli", `#!/bin/sh\nprintf '%s\\0' "$@" > '${argumentsFile}'\ncat '${outputFile}'\n`)
        chmodSync(recorder, 0o755)
        const shell = async (command) => (await execFileAsync('/bin/sh', ['-c', command])).stdout.trim()
        const runInPrompt = async (command) => {
          await shell(command)
          const commandArguments = readFileSync(argumentsFile, 'utf8').split('\0').slice(0, -1)
          return cli.run([...commandArguments, '--user-data', cli.userDataPath])
        }
        const access = { projectPath: PROJECT, cliPath: recorder }
        const ofAgent = questionCommandsIn(ticketAgentPrompt(ticket('a1', 1, 'prd'), lane('prd', 'PRD'), { ...access, sessionId: 'session', wakesOnBackgroundCommand: true }))
        const withFiles = (command) =>
          command
            .replace('<QUESTION_FILE>', questionFile(exactText))
            .replace('<RECOMMENDATION_FILE>', textFile('recommendation.md', exactText))
            .replace('<OUTLIVES_LANE>', 'false')
        const { id, ...asked } = await runInPrompt(withFiles(ofAgent.askAboutTicket))
        expect(asked).toMatchObject({ ticketId: 'a1', laneId: 'prd', asker: 'ticket-agent', sessionId: 'session', question: exactText, recommendation: exactText })
        const ofLead = questionCommandsIn(leadOrchestratorPrompt({ ...access, lanes: [], terminalId: 'ghostty', terminalLabel: 'Ghostty', appDefaultPrompt: '' }, {}))
        expect(await runInPrompt(withFiles(ofLead.askAboutBoard))).toMatchObject({ asker: 'lead', question: exactText })

        const on = (command) => command.replaceAll('<QUESTION_ID>', id)
        const copyOutput = async () => writeFileSync(outputFile, (await spawnPt('question', 'get', id)).stdout)
        await copyOutput()
        const waited = shell(on(ofAgent.wait).replace('sleep 5', 'sleep 0.1'))
        const stillWaiting = new Promise((resolve) => setTimeout(() => resolve('waiting'), 500))
        expect(await Promise.race([waited, stillWaiting])).toBe('waiting')
        await answer(id, 'Not "state": "open" but $(whoami)')
        await copyOutput()
        expect(JSON.parse(await waited)).toMatchObject({ id, state: 'answered', answer: 'Not "state": "open" but $(whoami)' })
        expect(await runInPrompt(on(ofAgent.confirm))).toMatchObject({ changed: true })
        expect(await runInPrompt(on(ofAgent.withdraw))).toMatchObject({ changed: false })
      }, 60_000)

      it('exits 0 when nothing changed', async () => {
        const { id } = await ask('--ticket', '1')
        const { stdout } = await spawnPt('question', 'confirm', id)
        expect(JSON.parse(stdout).changed).toBe(false)
      }, 20_000)
    })
  })
}
