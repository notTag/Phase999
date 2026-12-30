import { describe, expect, it } from 'vitest'

import { ticketAgentPrompt, type TicketPromptContext, type TicketTracker } from './agents'
import { createDefaultBoard } from './board'
import { type MachinePlacement, orchestratorPrompt, orchestratorPromptContext } from './orchestrator'
import type { SwimLane, Ticket } from './tickets'

const NOTES_ROOT = '/data/Application Support/orchestrator-notes'
const PROJECT = '/code/app'
const LOG_RULE = 'Log queries in "{{notes_folder}}/dbQueryList.md".'
const FILLED_LOG_RULE = `Log queries in "${NOTES_ROOT}${PROJECT}/dbQueryList.md".`
const REMOTE_NOTE = "<notes folder is on another machine: don't write this file>"
const markdownFile = { filePath: '/code/app/Prompt.md', content: `File: ${LOG_RULE}` }

const trackers: [string, TicketTracker][] = [
  ['SQLite', { databasePath: '/data/phase999.sqlite', notesRoot: NOTES_ROOT }],
  ['API', { cliPath: '/opt/cli', notesRoot: NOTES_ROOT }]
]
const [, sqliteTracker] = trackers[0]

const lane: SwimLane = {
  id: 'dev',
  name: 'Dev',
  agentPrompt: `Lane: ${LOG_RULE}`,
  agentFilePath: '',
  currentAgentOrchestratorPrompt: `Lane: ${LOG_RULE}\n{{tickets}}\n{{ticket_numbers}}`
}
const ticket: Ticket = { id: 't1', number: 424, laneId: 'dev', title: 'Notes', description: '', createdAt: '' }

const agentPrompt = (context: TicketPromptContext) =>
  ticketAgentPrompt(ticket, lane, {
    projectPath: PROJECT,
    globalAgentRules: [`Global: ${LOG_RULE}`],
    agentFileContext: markdownFile,
    ...context
  })

const lanePrompt = (tracker: TicketTracker, placement?: MachinePlacement) => {
  const board = { ...createDefaultBoard(), globalOrchestratorRules: [`Global: ${LOG_RULE}`] }
  const context = orchestratorPromptContext(board, PROJECT, { id: 'ghostty', label: 'Ghostty' }, '', tracker)
  return orchestratorPrompt(lane, [], { ...context, placement, additionalContext: markdownFile })
}

describe('{{notes_folder}} (#424)', () => {
  it.each(trackers)('is filled in the global rules, lane prompt and lane file on %s', (_backend, tracker) => {
    const headless = { ...tracker, headlessSessionName: '424-Dev' }
    for (const prompt of [agentPrompt(tracker), agentPrompt(headless), lanePrompt(tracker)]) {
      for (const place of ['Global', 'Lane', 'File']) expect(prompt).toContain(`${place}: ${FILLED_LOG_RULE}`)
      expect(prompt).not.toContain('{{notes_folder}}')
    }
  })

  it('differs between projects whose folder names match', () => {
    const otherProject = agentPrompt({ ...sqliteTracker, projectPath: '/work/app' })
    expect(otherProject).toContain(`"${NOTES_ROOT}/work/app/dbQueryList.md"`)
    expect(otherProject).not.toContain(`${NOTES_ROOT}${PROJECT}`)
  })

  it('is a note, never a path on this Mac, for a run on another machine', () => {
    const remoteAgent = agentPrompt({ ...sqliteTracker, remoteHost: 'vps' })
    const remoteOrchestrator = lanePrompt(sqliteTracker, { orchestratorHost: 'vps' })
    for (const prompt of [remoteAgent, remoteOrchestrator]) {
      expect(prompt).toContain(REMOTE_NOTE)
      expect(prompt).not.toContain(NOTES_ROOT)
      expect(prompt).not.toContain('{{notes_folder}}')
    }
  })

  it('keeps the path for an orchestrator on this Mac whose ticket agents are elsewhere', () => {
    expect(lanePrompt(sqliteTracker, { ticketHost: 'vps' })).toContain(FILLED_LOG_RULE)
  })

  it('is a note when the app has not said where its data is', () => {
    expect(agentPrompt({})).toContain('"<notes folder is not known: don\'t write this file>/dbQueryList.md"')
  })
})
