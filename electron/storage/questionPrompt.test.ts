import { execFile, spawn } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import path from 'node:path'
import { promisify } from 'node:util'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { leadOrchestratorPrompt, orchestratorPrompt, shellQuote, ticketAgentPrompt, type SwimLane } from '../../src/shared/projectTypes.js'
import { questionCommandsIn } from '../../src/shared/questionPromptHarness.js'
import { DATABASE_FILE_NAME, StateRepository } from './stateRepository.js'
import { freshUserDataPath, stateWithBoard } from './testing/boards.js'

const execFileAsync = promisify(execFile)
const EXACT_TEXT = '  "Quotes" and \'quotes\'\n\t$(touch hacked) `touch hacked` \\n %s Ünï ✓\n\n'
const SESSION_ID = '6f1c2a34-0000-4000-8000-000000000000'

const lane = (id: string): SwimLane => ({ id, name: id, agentPrompt: 'Work.', agentFilePath: '' })

const openBoard = () => {
  const folder = freshUserDataPath()
  const databasePath = path.join(folder, DATABASE_FILE_NAME)
  const repository = new StateRepository(folder)
  const state = stateWithBoard()
  const [project] = state.snapshot.projects
  const projectPath = "/code/it's mine"
  const lanes = ['dev', 'qa'].map(lane)
  repository.saveState({
    ...state,
    snapshot: { ...state.snapshot, projects: [{ ...project, path: projectPath }] },
    boards: { [projectPath]: { lanes, tickets: [] } }
  })
  const ticket = repository.createTicket(projectPath, {
    id: 'ticket', laneId: 'dev', title: 'Ask', description: '', createdAt: '2026-01-01T00:00:00.000Z'
  })
  const context = { projectPath, databasePath, lanes, sessionId: SESSION_ID, wakesOnBackgroundCommand: true }
  const orchestratorContext = { ...context, terminalId: 'ghostty', terminalLabel: 'Ghostty', appDefaultPrompt: 'Watch.' }
  const file = (name: string, text: string) => {
    const filePath = path.join(folder, name)
    writeFileSync(filePath, text)
    return filePath
  }
  const shell = async (command: string) => (await execFileAsync('/bin/sh', ['-c', command], { cwd: folder })).stdout.trim()
  const commandsOf = {
    ticketAgent: questionCommandsIn(ticketAgentPrompt(ticket, lanes[0], context)),
    headlessAgent: questionCommandsIn(ticketAgentPrompt(ticket, lanes[0], { ...context, headlessSessionName: '1-dev' })),
    orchestrator: questionCommandsIn(orchestratorPrompt(lanes[0], [], orchestratorContext)),
    codexOrchestrator: questionCommandsIn(orchestratorPrompt(lanes[0], [], { ...orchestratorContext, wakesOnBackgroundCommand: false })),
    lead: questionCommandsIn(leadOrchestratorPrompt(orchestratorContext, {}))
  }
  const ask = (command: string, { question = 'Which one?', recommendation, outlivesLane = '0' }: { question?: string; recommendation?: string; outlivesLane?: string } = {}) => {
    const withQuestion = command.replace('<QUESTION_FILE>', file('question.md', question)).replace('<OUTLIVES_LANE>', outlivesLane)
    const filled = recommendation === undefined ? withQuestion : withQuestion.replace('<RECOMMENDATION_FILE>', file('recommendation.md', recommendation))
    return shell(filled.replace('<TICKET_ID>', 'ticket'))
  }
  const on = (command: string, id: string) => shell(command.replaceAll('<QUESTION_ID>', id))
  return { repository, projectPath, folder, commandsOf, ask, on, shell }
}

describe('#451 the question commands of a built prompt', () => {
  let board: ReturnType<typeof openBoard>

  beforeEach(() => {
    board = openBoard()
  })

  afterEach(() => board.repository.close())

  it('ask, wait, confirm once and keep both texts exactly as written', async () => {
    const { repository, commandsOf: { ticketAgent }, ask, on, projectPath, shell } = board
    const id = await ask(ticketAgent.askAboutTicket, { question: EXACT_TEXT, recommendation: EXACT_TEXT })
    expect(repository.question(id)).toMatchObject({
      projectPath, ticketId: 'ticket', ticketNumber: 1, laneId: 'dev', asker: 'ticket-agent', sessionId: SESSION_ID,
      question: EXACT_TEXT, recommendation: EXACT_TEXT, outlivesLane: false, state: 'open'
    })
    expect(await on(ticketAgent.confirm, id)).toBe('')
    repository.answerQuestion(id, EXACT_TEXT)
    expect(JSON.parse(await on(ticketAgent.wait, id))).toEqual({ state: 'answered', answer: EXACT_TEXT, deliveredAt: null })
    expect(repository.question(id)?.deliveredAt).toBeUndefined()
    expect(await on(ticketAgent.confirm, id)).toBe('confirmed')
    expect(await on(ticketAgent.confirm, id)).toBe('')
    expect(repository.question(id)?.deliveredAt).toEqual(expect.any(String))
    expect(await on(ticketAgent.withdraw, id)).toBe('')
    expect(await shell('ls')).not.toContain('hacked')
  })

  it('leave the recommendation out when there is none, and refuse a ticket that left the lane unless the question outlives it', async () => {
    const { repository, commandsOf: { ticketAgent }, ask } = board
    repository.moveTicket('ticket', { toLaneId: 'qa' })
    expect(await ask(ticketAgent.askAboutTicket)).toBe('')
    const id = await ask(ticketAgent.askAboutTicket, { outlivesLane: '1' })
    expect(repository.question(id)).toMatchObject({ laneId: 'dev', outlivesLane: true, recommendation: undefined })
  })

  it('record who asked, about which ticket or board', async () => {
    const { repository, commandsOf: { orchestrator, lead }, ask } = board
    const askedBy = async (command: string) => repository.question(await ask(command))
    expect(await askedBy(orchestrator.askAboutTicket)).toMatchObject({ asker: 'lane-orchestrator', laneId: 'dev', ticketId: 'ticket', sessionId: undefined })
    expect(await askedBy(orchestrator.askAboutBoard)).toMatchObject({ asker: 'lane-orchestrator', laneId: 'dev', ticketId: undefined })
    expect(await askedBy(lead.askAboutTicket)).toMatchObject({ asker: 'lead', laneId: 'dev', ticketId: 'ticket' })
    expect(await askedBy(lead.askAboutBoard)).toMatchObject({ asker: 'lead', laneId: undefined, ticketId: undefined })
  })

  it('end the wait when the question is withdrawn, over or gone', async () => {
    const { repository, commandsOf: { ticketAgent }, ask, on } = board
    const stateAfterWait = async (id: string) => JSON.parse(await on(ticketAgent.wait, id)).state
    const withdrawn = await ask(ticketAgent.askAboutTicket)
    expect(await on(ticketAgent.withdraw, withdrawn)).toBe('withdrawn')
    expect(await stateAfterWait(withdrawn)).toBe('withdrawn')
    const over = await ask(ticketAgent.askAboutTicket)
    repository.moveTicket('ticket', { toLaneId: 'qa' })
    expect(await stateAfterWait(over)).toBe('over')
    expect(await stateAfterWait('missing')).toBe('gone')
  })

  it('keep waiting while the question is open and print the answer once it is there', async () => {
    const { repository, commandsOf: { ticketAgent, headlessAgent }, ask, on } = board
    const id = await ask(ticketAgent.askAboutTicket)
    const quickly = (command: string) => on(command.replace('sleep 5', 'sleep 0.1'), id)
    const waits = [quickly(ticketAgent.wait), quickly(headlessAgent.wait)]
    const isStillWaiting = await Promise.race([...waits, new Promise((resolve) => setTimeout(() => resolve('waiting'), 600))])
    expect(isStillWaiting).toBe('waiting')
    repository.answerQuestion(id, 'Yes')
    for (const result of await Promise.all(waits)) expect(JSON.parse(result)).toMatchObject({ state: 'answered', answer: 'Yes' })
  })

  it('stop a headless wait after 9 minutes', async () => {
    const { commandsOf: { headlessAgent }, ask, on } = board
    const id = await ask(headlessAgent.askAboutTicket)
    expect(headlessAgent.wait).toContain('+ 540')
    expect(await on(headlessAgent.wait.replace('+ 540', '+ 0'), id)).toBe('')
  })

  it('look once for an agent that a background command does not wake', async () => {
    const { repository, commandsOf: { codexOrchestrator }, ask, on } = board
    const id = await ask(codexOrchestrator.askAboutTicket)
    expect(await on(codexOrchestrator.wait, id)).toBe('')
    repository.answerQuestion(id, 'Yes')
    expect(JSON.parse(await on(codexOrchestrator.wait, id))).toMatchObject({ state: 'answered', answer: 'Yes' })
  })

  it('end the wait when the session that started it is gone', async () => {
    const { commandsOf: { ticketAgent }, ask } = board
    const id = await ask(ticketAgent.askAboutTicket)
    const wait = ticketAgent.wait.replaceAll('<QUESTION_ID>', id).replace('sleep 5', 'sleep 0.1')
    const session = spawn('/bin/sh', ['-c', `/bin/sh -c ${shellQuote(wait)} & echo $!; wait`])
    const waitPid = await new Promise<number>((resolve) => session.stdout.once('data', (data) => resolve(Number(String(data)))))
    const isWaiting = () => {
      try {
        return process.kill(waitPid, 0)
      } catch {
        return false
      }
    }
    await new Promise((resolve) => setTimeout(resolve, 500))
    expect(isWaiting()).toBe(true)
    session.kill('SIGKILL')
    await expect.poll(isWaiting, { timeout: 5000 }).toBe(false)
  })
})
