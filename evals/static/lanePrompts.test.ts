import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { ticketAgentPrompt, type SwimLane } from '../../src/shared/projectTypes.js'
import { agentFileContextIn, refuseRealTrackerPath, resolveEvalLanes, type EvalLane } from '../lanePrompts.js'
import type { LiveLane } from '../trackers.js'

const BOARD_CHECKOUT = '/board/checkout'
const SANDBOX_REPO = '/sandbox/repo'
const SAVED_PROMPT = 'Saved prompt.'
const FILE_TEXT = 'File text.'
const committedLane: SwimLane = { id: 'idea', name: 'Idea', agentPrompt: 'Committed prompt.', nextLaneId: 'prd', agentFilePath: '' }
const ticket = { id: 't', number: 1, laneId: 'idea', title: 'T', description: '', createdAt: '' }

const DEFAULT_FILE = 'SwimlaneAgentPrompt/Live-Idea/AgentPrompt.md'

describe('eval lane prompts (#434)', () => {
  let evalCheckout: string

  const writeInCheckout = (relativePath: string, content: string) => {
    const filePath = path.join(evalCheckout, relativePath)
    mkdirSync(path.dirname(filePath), { recursive: true })
    writeFileSync(filePath, content)
  }

  beforeAll(() => {
    evalCheckout = mkdtempSync(path.join(tmpdir(), 'phase999-t434-'))
    writeInCheckout(DEFAULT_FILE, FILE_TEXT)
    writeInCheckout('docs/saved.md', 'Saved path text.')
    writeInCheckout('docs/copy.md', `${SAVED_PROMPT}\n`)
    writeInCheckout('docs/empty.md', '\n')
    mkdirSync(path.join(evalCheckout, 'docs/folder.md'))
  })

  afterAll(() => rmSync(evalCheckout, { recursive: true, force: true }))

  const liveLane = (patch: Partial<LiveLane> = {}): LiveLane => ({
    id: 'idea',
    name: 'Live Idea',
    agentPrompt: SAVED_PROMPT,
    agentFilePath: '',
    ...patch
  })

  const resolve = (...liveLanes: LiveLane[]): EvalLane =>
    resolveEvalLanes([committedLane], liveLanes, { boardCheckout: BOARD_CHECKOUT, evalCheckout })[0]

  const sentPrompt = (evalLane: EvalLane) =>
    ticketAgentPrompt(ticket, evalLane.lane, { agentFileContext: agentFileContextIn(SANDBOX_REPO, evalLane) })

  const expectPrompt = (evalLane: EvalLane, expected: string) => {
    expect(sentPrompt(evalLane).startsWith(`${expected}\n\nTicket #1`)).toBe(true)
  }

  it('sends the saved prompt, then the lane file under its sandbox path', () => {
    const evalLane = resolve(liveLane())
    expect(evalLane.promptSource).toBe('live board')
    expectPrompt(evalLane, `${SAVED_PROMPT}\n\nAdditional context (from ${SANDBOX_REPO}/${DEFAULT_FILE}):\n${FILE_TEXT}`)
  })

  it('maps a saved absolute path from the board checkout to the one running the evals', () => {
    const evalLane = resolve(liveLane({ agentFilePath: `${BOARD_CHECKOUT}/docs/saved.md` }))
    expectPrompt(evalLane, `${SAVED_PROMPT}\n\nAdditional context (from ${SANDBOX_REPO}/docs/saved.md):\nSaved path text.`)
  })

  it.each(['docs/copy.md', 'docs/empty.md', 'docs/missing.md', 'docs/folder.md'])('adds no block for %s', (agentFilePath) => {
    expectPrompt(resolve(liveLane({ agentFilePath })), SAVED_PROMPT)
  })

  it.each([
    ['not on the live board', [liveLane({ id: 'other' })]],
    ['saved with a blank prompt', [liveLane({ agentPrompt: ' \n' })]],
    ['without a live board', []]
  ])('uses the committed file for a lane %s', (_situation, liveLanes) => {
    const evalLane = resolve(...liveLanes)
    expect(evalLane.promptSource).toBe('committed file')
    expectPrompt(evalLane, committedLane.agentPrompt)
  })

  it.each([
    '~/Library/Application\\ Support/Phase999/phase999.sqlite',
    '"$HOME/Library/Application Support/Phase999/phase999.sqlite"'
  ])('refuses a prompt that names the real tracker as %s', (databasePath) => {
    expect(() => refuseRealTrackerPath(`Run sqlite3 ${databasePath}`, 'Idea')).toThrow('Idea')
  })

  it('accepts the sandbox database and the CLI notice', () => {
    for (const tracker of [{ databasePath: '/sandbox/userData/phase999.sqlite' }, { cliPath: '/sandbox/ticket-cli' }]) {
      const prompt = ticketAgentPrompt(ticket, committedLane, tracker)
      expect(() => refuseRealTrackerPath(prompt, 'Idea')).not.toThrow()
    }
  })

  it('keeps every other lane setting from the fixture board', () => {
    expect(resolve(liveLane()).lane).toEqual({ ...committedLane, agentPrompt: SAVED_PROMPT })
  })
})
