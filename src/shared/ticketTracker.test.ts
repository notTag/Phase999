import { describe, expect, it } from 'vitest'

import { shellQuote, ticketAgentPrompt, TRACKER_DATABASE_PATH } from './agents'
import { HEADLESS_AUTO_RUN_ID } from './autoRun'
import { leadOrchestratorPrompt, orchestratorPrompt, type OrchestratorPromptContext } from './orchestrator'
import { CURRENT_ORCHESTRATOR_DEFAULT_PROMPT } from './orchestratorDefaultPrompts'
import { withoutQuestionSection } from './questionPromptHarness'
import type { SwimLane, Ticket } from './tickets'

const CLI = "/opt/phase 999/it's/server"
const PROJECT = '/code/app'
const NOT_LIVE_PLACEHOLDER = '<ticket DB not live: use the tracker CLI>'
const NOTICE = [
  `Ticket tracker: use its CLI at ${shellQuote(CLI)} (--help lists the commands). The SQLite file is not live: reads from phase999.sqlite are out of date and writes to it are lost.`,
  'Never run sqlite3 on it, even where this prompt, a linked file or a CLAUDE.md says to. Do the same step with the CLI.',
  'Rules here about the ticket database, such as read-only, apply to the CLI too.'
].join('\n')
const OLD_PATHS = [
  `"${TRACKER_DATABASE_PATH}"`,
  '"$HOME/Library/Application Support/Project999/project999.sqlite"',
  '"$HOME/Library/Application Support/Project Tracker/project-tracker.sqlite"'
]
const PROMPT_WITH_PATHS = `Read ${OLD_PATHS.join(' and ')}`

const lane = (patch: Partial<SwimLane> = {}): SwimLane => ({ id: 'dev', name: 'Dev', agentPrompt: 'Build it.', agentFilePath: '', ...patch })
const ticket: Ticket = {
  id: 'ticket-7',
  number: 7,
  laneId: 'dev',
  title: 'Add it',
  description: 'Details.',
  createdAt: '',
  nextLaneRules: [{ rule: 'it is a bug', laneId: 'review' }]
}
const lanes = [lane(), lane({ id: 'review', name: 'Review' })]
const context = (patch: Partial<OrchestratorPromptContext> = {}): OrchestratorPromptContext => ({
  projectPath: PROJECT,
  projectName: 'app',
  lanes,
  terminalId: 'ghostty',
  terminalLabel: 'Ghostty',
  appDefaultPrompt: CURRENT_ORCHESTRATOR_DEFAULT_PROMPT,
  cliPath: CLI,
  ...patch
})
const remote = { placement: { orchestratorHost: 'vps', ticketHost: 'vps' } }
const commandsIn = (prompt: string) => withoutQuestionSection(prompt).split('\n').filter((line) => line.startsWith(shellQuote(CLI)))
const withoutNotice = (prompt: string) => prompt.replace(NOTICE, '')

describe('prompts on the API (#342)', () => {
  it('tells a ticket agent about the CLI right after the ticket details and saves the Next Lane with it', () => {
    const prompt = ticketAgentPrompt(ticket, lane(), { projectPath: PROJECT, lanes, cliPath: CLI })
    expect(prompt).toContain(`Status: Dev\n\n${NOTICE}\n\n`)
    expect(commandsIn(prompt)).toEqual([
      `${shellQuote(CLI)} ticket update 7 --project '/code/app' --from 'dev' --next-lane '<lane id>'`
    ])
    expect(withoutNotice(prompt)).not.toContain('sqlite')
  })

  it('leaves the notice out for a ticket agent on an SSH machine', () => {
    const prompt = ticketAgentPrompt(ticket, lane(), { projectPath: PROJECT, lanes, cliPath: CLI, remoteHost: 'vps' })
    expect(prompt).not.toContain('Ticket tracker:')
    expect(prompt).not.toContain(CLI)
    expect(prompt).not.toContain(shellQuote(CLI))
  })

  it.each([
    ['ghostty', ['number,id,title,laneId,branchName,pullRequestUrl,agentRun.tabTitle,version,waitsFor,holdLaneId,startRequest,startRefusal,description']],
    ['warp', ['number,id,title,laneId,branchName,pullRequestUrl,agentRun.tabTitle,version,waitsFor,holdLaneId,startRequest,startRefusal,description', 'number,id,agentRun.laneId,agentRun.sessionId']],
    [HEADLESS_AUTO_RUN_ID, ['number,id,title,laneId,branchName,pullRequestUrl,agentRun.tabTitle,version,waitsFor,holdLaneId,startRequest,startRefusal,description', 'number,id,laneId,agentRun.laneId,agentRun.status,agentRun.startedAt']]
  ])('has a %s orchestrator read tickets with the CLI', (terminalId, fieldLists) => {
    const prompt = orchestratorPrompt(lane(), [], context({ terminalId }))
    expect(prompt.startsWith(`Project: app\nProject id: ${PROJECT}\n${NOTICE}\n\n`)).toBe(true)
    const watch = `${shellQuote(CLI)} ticket list --project '/code/app' --watch-lane 'dev' --numbers '<FOLLOWED>' --fields`
    const commands = withoutQuestionSection(prompt).split('\n').map((line) => line.trim()).filter((line) => line.startsWith(shellQuote(CLI)))
    const startRequestCommands = [
      `${shellQuote(CLI)} ticket list --project '/code/app' --lane 'dev' --fields 'number,id,title,fullAuto,agentRun.laneId,agentRun.startedAt,waitsFor,holdLaneId,startRequest,startRefusal,restoredAt,laneVisits'`,
      `${shellQuote(CLI)} ticket update <N> --project '/code/app' --request-start 'dev'`
    ]
    const expectedStartCommands = terminalId === HEADLESS_AUTO_RUN_ID ? [] : startRequestCommands
    expect(commands.sort()).toEqual([...fieldLists.map((fields) => `${watch} '${fields}'`), ...expectedStartCommands].sort())
    expect(withoutNotice(prompt)).not.toContain('sqlite')
    expect(prompt).toContain("Held tickets: a ticket whose waitsFor is set doesn't start in its holdLaneId lane")
  })

  it('also lists merged tickets that never ran in the Release lane', () => {
    const prompt = orchestratorPrompt(lane({ id: 'in-dev' }), [], context())
    expect(prompt).toContain("--lane 'in-dev' --fields 'number,id,title,")
    expect(prompt).toContain('add only those whose pullRequestState is merged')
    expect(prompt).toContain('This lane also lists merged tickets whose agent never ran here.')
    expect(orchestratorPrompt(lane(), [], context())).not.toContain('This lane also lists merged tickets')
  })

  it('reads script results with the CLI', () => {
    const prompt = orchestratorPrompt(lane(), [], context({ ticketsRunScripts: true }))
    expect(prompt).toContain('Read each result from agentRun (')
    expect(commandsIn(prompt).at(-1)).toContain("--fields 'number,id,laneId,agentRun.status,agentRun.exitCode,agentRun.startedAt'")
    expect(withoutNotice(prompt)).not.toContain('sqlite')
  })

  it('has the Lead orchestrator read the board with the CLI', () => {
    const prompt = leadOrchestratorPrompt(context(), {})
    expect(prompt.startsWith(`Project: app\nProject id: ${PROJECT}\n${NOTICE}\n\n`)).toBe(true)
    expect(commandsIn(prompt)).toEqual([
      `${shellQuote(CLI)} ticket list --project '/code/app' --fields 'number,id,title,laneId,agentRun.status'`
    ])
    expect(withoutNotice(prompt)).not.toContain('sqlite')
  })

  it('never fills a usable database path into a saved prompt', () => {
    const orchestratorLane = lane({ currentAgentOrchestratorPrompt: `${PROMPT_WITH_PATHS} or {{database_path}}` })
    const databasePath = '/data/phase999.sqlite'
    const prompts = [
      orchestratorPrompt(orchestratorLane, [], context({ databasePath })),
      leadOrchestratorPrompt(context({ databasePath }), { leadOrchestratorPrompt: PROMPT_WITH_PATHS }),
      ticketAgentPrompt(ticket, lane({ agentPrompt: PROMPT_WITH_PATHS }), { cliPath: CLI, databasePath })
    ]
    for (const prompt of prompts) {
      expect(prompt).toContain(`Read ${OLD_PATHS.map(() => NOT_LIVE_PLACEHOLDER).join(' and ')}`)
      expect(withoutNotice(prompt)).not.toContain('.sqlite')
    }
    expect(prompts[0]).toContain(`or ${NOT_LIVE_PLACEHOLDER}`)
  })

  it('names the CLI in {{machine}}, and fills tokens in an attached file', () => {
    const additionalContext = { filePath: 'orch.md', content: '- {{ticket_state}}\n- {{machine}}\n- {{database_path}}' }
    const saved = lane({ currentAgentOrchestratorPrompt: 'Watch.' })
    const prompt = withoutNotice(orchestratorPrompt(saved, [], context({ additionalContext })))
    expect(prompt).toContain("Ticket tracker (its CLI, on the user's Mac): reachable")
    expect(prompt).toContain('Ticket agents can write to the ticket tracker: yes')
    expect(prompt).toContain(`${shellQuote(CLI)} ticket list`)
    expect(prompt).toContain(`- ${NOT_LIVE_PLACEHOLDER}`)
    expect(prompt).not.toMatch(/sqlite|\{\{/)
  })

  it('keeps "not reachable" and no notice for orchestrators on an SSH machine', () => {
    const saved = lane({ currentAgentOrchestratorPrompt: '{{ticket_state}}\n{{database_path}}\n{{machine}}' })
    const lanePrompt = orchestratorPrompt(saved, [], context(remote))
    expect(lanePrompt).toContain('Ticket state: not reachable from vps\n<ticket DB not reachable from vps>')
    expect(lanePrompt).toContain("Ticket tracker (its CLI, on the user's Mac): not reachable from vps")
    expect(lanePrompt).toContain('Ticket agents can write to the ticket tracker: no')
    const leadPrompt = leadOrchestratorPrompt(context(remote), { leadOrchestratorPrompt: PROMPT_WITH_PATHS })
    expect(leadPrompt).toContain('Read <ticket DB not reachable from vps>')
    for (const prompt of [lanePrompt, leadPrompt]) {
      expect(prompt).not.toContain(NOTICE)
      expect(prompt).not.toContain(CLI)
      expect(prompt).not.toContain(shellQuote(CLI))
    }
  })
})
