import { execFileSync } from 'node:child_process'
import { readFileSync, rmSync } from 'node:fs'
import path from 'node:path'

import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest'

import type {} from '../../electron/storage/testing/apiServer.js'
import { EVAL_TICKET_NUMBER, laneById, loadCases, ticketFromCase } from '../fixtures.js'
import { collectEvidence, createSandbox, gradeCase, readSeededRow, type Sandbox } from '../harness.js'
import { readApiState, strayTicketsIn } from '../trackers.js'

const FIRST_MOVE = 'idea'
const LAST_LANE = laneById('in-production')
const evalCase = { ...loadCases()[0], expect: { endLane: LAST_LANE.id, moves: 2, fields: { branch_name: 'changed' as const } } }
const ticketId = ticketFromCase(evalCase).id
const agentRun = { lanePrompt: '', succeeded: true, finalMessage: 'done', trajectory: [] }

const portOf = ({ tracker }: Sandbox) => {
  const launcher = readFileSync(tracker.promptTracker.cliPath ?? '', 'utf8')
  return launcher.match(/PHASE999_API_PORT=(\d+)/)?.[1]
}

describe('eval harness on the API (#342)', () => {
  let sandbox: Sandbox
  const runCli = (...commandArguments: string[]) =>
    execFileSync(sandbox.tracker.promptTracker.cliPath ?? '', commandArguments, {
      cwd: sandbox.repoPath,
      env: { ...process.env, PHASE999_USER_DATA: '/nowhere', PHASE999_API_PORT: '1' },
      encoding: 'utf8'
    })

  beforeAll(async () => {
    sandbox = await createSandbox(evalCase, inject('apiServer'))
  }, 60_000)

  afterAll(async () => {
    await sandbox.tracker.close()
    rmSync(sandbox.root, { recursive: true, force: true })
  })

  it('hands the agent a CLI that needs no server address or token, and no database path', () => {
    const { cliPath, databasePath } = sandbox.tracker.promptTracker
    expect(cliPath).toBe(path.join(sandbox.root, 'userData', 'ticket-cli'))
    expect(cliPath).not.toMatch(/\s/)
    expect(databasePath).toBeUndefined()
    const [ticket] = JSON.parse(runCli('ticket', 'list'))
    expect(ticket).toMatchObject({ number: EVAL_TICKET_NUMBER, laneId: evalCase.laneId })
  })

  it('grades the moves an agent made through the CLI', async () => {
    const seededRow = await readSeededRow(sandbox, evalCase)
    expect(seededRow).toMatchObject({ number: String(EVAL_TICKET_NUMBER), lane_id: evalCase.laneId })
    expect(await sandbox.tracker.readMoves(ticketId)).toEqual([])

    runCli('ticket', 'move', String(EVAL_TICKET_NUMBER), '--to', FIRST_MOVE)
    expect(await gradeCase(sandbox, evalCase, seededRow)).toEqual([
      `end lane ${FIRST_MOVE}, expected ${LAST_LANE.id}`,
      `1 moves (${FIRST_MOVE}), expected 2`,
      'branch_name unchanged'
    ])

    runCli('ticket', 'update', String(EVAL_TICKET_NUMBER), '--branch', 'eval-branch', '--to', LAST_LANE.name)
    expect(await gradeCase(sandbox, evalCase, seededRow)).toEqual([])
    const evidence = await collectEvidence(sandbox, evalCase, seededRow, agentRun)
    expect(evidence).toContain(`## Lane moves\n${evalCase.laneId} → ${FIRST_MOVE}\n${FIRST_MOVE} → ${LAST_LANE.id}`)
  })

  it('spots an eval ticket that reached an API', async () => {
    const config = { backend: 'api' as const, url: `http://127.0.0.1:${portOf(sandbox)}`, cliPath: '/unused' }
    const state = await readApiState(config, path.join(sandbox.root, 'userData'))
    expect(strayTicketsIn(state, '/no/such/sandbox')).toBe(1)
    expect(strayTicketsIn(state, sandbox.root)).toBe(1)
    expect(strayTicketsIn({ ...state, boards: {} }, sandbox.root)).toBe(0)
  })
})
