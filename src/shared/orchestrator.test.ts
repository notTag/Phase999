import { describe, expect, it } from 'vitest'

import {
  type SwimLane,
  type Ticket
} from './tickets'
import {
  createDefaultBoard,
  getUnassignedLane,
  UNASSIGNED_LANE_ID
} from './board'
import {
  availableAgents,
  DEFAULT_AGENT,
  ORCHESTRATOR_FAILED_INSTRUCTION,
  shellQuote,
  quotedTrackerDatabasePath,
  ticketAgentPrompt,
  TRACKER_DATABASE_PATH
} from './agents'
import {
  buildAutoRunLaunch,
  buildHeadlessAutoRunEntry,
  HEADLESS_AUTO_RUN_ID,
  headlessOrchestratorEntries
} from './autoRun'
import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { promptRules, rulesToPrompt } from './moveRules'
import {
  knownLeadOrchestratorSettings,
  buildHeadlessOrchestratorLaunch,
  buildOrchestratorLaunch,
  laneInstructionsSection,
  laneOrchestratorPrompt,
  laneUsesAppDefaultPrompt,
  orchestratorPromptPatch,
  orchestratorPromptContext,
  withLaneInstructionsFolded,
  legacyLaneTemplate,
  legacySavedDefaultIsTemplate,
  type MachinePlacement,
  ORCHESTRATOR_PROMPT_TOKENS,
  placementFacts,
  ticketMachinesHost,
  orchestratorPrompt,
  orchestratorPromptMissingTokens,
  orchestratorPromptTokenHelp,
  withLaneInstructionsInlined,
  orchestratorSessionName,
  orchestratorTabTitle,
  leadOrchestratorTabTitle,
  leadOrchestratorSavedPrompt,
  buildLeadOrchestratorLaunch,
  leadOrchestratorPrompt,
  DEFAULT_LEAD_ORCHESTRATOR_PROMPT,
  isOrchestratorTabTitle,
  steppedOrchestratorPoll
} from './orchestrator'
import { questionSectionIn, withoutQuestionSection } from './questionPromptHarness'
import { rulesEditRewritesPrompt } from './moveRules'
import { agentRunningReason, agentStartingReason, takenOutOfQueueReason } from './startRequests'
import { CURRENT_ORCHESTRATOR_DEFAULT_PROMPT, ORCHESTRATOR_DEFAULT_PROMPT_VERSIONS, upgradedOrchestratorDefaultPrompt } from './orchestratorDefaultPrompts'

describe('Auto Run orchestrator', () => {
  const lane = (id: string, name: string, agentPrompt = ''): SwimLane => ({ id, name, agentPrompt, agentFilePath: '', fullAuto: true })
  const inDev = lane('in-dev', 'In Development', 'Build it.')
  const boardLanes = [inDev, lane('in-pr', 'Merge Request', 'Review it.'), lane('done', 'Done'), getUnassignedLane(createDefaultBoard())]

  const ticket = (number: number, title: string): Ticket => ({
    id: `ticket-${number}`,
    number,
    laneId: 'in-dev',
    title,
    description: '',
    createdAt: '2026-01-01T00:00:00.000Z'
  })
  const entries = [ticket(12, 'First thing'), ticket(13, 'Second thing')].map((entry) =>
    buildAutoRunLaunch(entry, inDev, DEFAULT_AGENT, {}, true)
  )
  const sessionPrefix = (index: number) => (entries[index].sessionId ?? '').slice(0, 8)
  const AGENT_WITHOUT_RESUME = { ...DEFAULT_AGENT, sessionArgs: undefined, resumeArgs: undefined }
  const withoutAppSections = (prompt: string) =>
    withoutQuestionSection(prompt)
      .replace(/\n\nWaiting to start \(from the app[\s\S]*?out of the queue\./, '')
      .replace(/\n\nAgent starts in this lane \(from the app\):\n.*/, '')
const savedPromptIn = (prompt: string) => withoutAppSections(prompt).replace(/^Project: .*\nProject id: .*\n\n/, '')
  const context = (terminalId: string, terminalLabel = terminalId) => ({
    projectPath: "/Users/me/Code/it's-mine",
    projectName: 'Me/it-s-mine',
    lanes: boardLanes,
    terminalId,
    terminalLabel,
    appDefaultPrompt: CURRENT_ORCHESTRATOR_DEFAULT_PROMPT
  })

  it('lists handoff tabs only for lanes and tickets that are on, whatever its own lane says (#396)', () => {
    const promptWith = (ticketFullAuto: boolean, onLaneIds: string[]) => {
      const tickets = [{ ...ticket(12, 'First thing'), fullAuto: ticketFullAuto }]
      const launches = tickets.map((entry) => buildAutoRunLaunch(entry, inDev, DEFAULT_AGENT, {}, true))
      const lanes = boardLanes.map((boardLane) => ({ ...boardLane, fullAuto: onLaneIds.includes(boardLane.id) }))
      return orchestratorPrompt(inDev, launches, { ...context('ghostty'), lanes })
    }
    const listedHandoffTab = 'handoff tabs "12-Merge-Request-First thing"'
    expect(promptWith(false, ['in-dev', 'in-pr'])).not.toContain(listedHandoffTab)
    expect(promptWith(true, ['in-dev'])).not.toContain(listedHandoffTab)
    expect(promptWith(true, ['in-pr'])).toContain(listedHandoffTab)
  })

  describe('Lead orchestrator (#254)', () => {
    const leadContext = {
      projectPath: '/Users/me/work/app',
      projectName: 'app',
      lanes: [
        { id: 'dev', name: 'In Development', agentPrompt: 'Build it.' },
        { id: 'done', name: 'Done', agentPrompt: '' }
      ] as SwimLane[],
      terminalId: 'ghostty',
      terminalLabel: 'Ghostty',
      appDefaultPrompt: ''
    }

    it('titles the Lead per board, so two boards never share it, and keeps it in the orchestrator window', () => {
      const workTitle = leadOrchestratorTabTitle('/Users/me/work/app')
      const ossTitle = leadOrchestratorTabTitle('/Users/me/oss/app')

      expect(workTitle).toMatch(/^AUTORUN-LEAD-ORCHESTRATOR · app#[0-9a-f]{6}$/)
      expect(workTitle).not.toBe(ossTitle)
      expect(isOrchestratorTabTitle(workTitle)).toBe(true)
      expect(Array.from(leadOrchestratorTabTitle(`/code/${'🚀'.repeat(300)}`)).length).toBeLessThanOrEqual(100)
    })

    it('falls back to the app default for a blank saved prompt', () => {
      expect(leadOrchestratorSavedPrompt({ leadOrchestratorPrompt: '  ' })).toBe(DEFAULT_LEAD_ORCHESTRATOR_PROMPT)
      expect(leadOrchestratorSavedPrompt({ leadOrchestratorPrompt: '- Mine.' })).toBe('- Mine.')
    })

    it('launches the saved prompt plus the board context and the app safety rules', () => {
      const launch = buildLeadOrchestratorLaunch({ agent: DEFAULT_AGENT }, leadContext, { leadOrchestratorPrompt: '- Post a board summary.' })

      expect(launch.title).toBe(leadOrchestratorTabTitle(leadContext.projectPath))
      expect(launch.command).toContain('Post a board summary.')
      expect(launch.command).toContain(`dev — In Development — "${orchestratorTabTitle({ name: 'In Development' }, leadContext.projectPath)}"`)
      expect(launch.command).toContain('sqlite3 -readonly')
      expect(launch.command).toContain('done — Done — no agent work')
      expect(launch.command).toContain('get name of every tab of every window')
      expect(launch.command).toContain('Never close any tab')
    })

    it('puts standing answers between the poll step and the app safety rules (#356)', () => {
      const standingAnswers = ['Start {{next_lane}}: yes']
      const prompt = leadOrchestratorPrompt({ ...leadContext, standingAnswers }, {})
      const positions = ['Polling (from the app', '- Start {{next_lane}}: yes', 'Rules from the app'].map((text) => prompt.indexOf(text))
      expect(positions).not.toContain(-1)
      expect(positions).toEqual([...positions].sort((first, second) => first - second))
      expect(leadOrchestratorPrompt({ ...leadContext, standingAnswers: [] }, {})).toBe(leadOrchestratorPrompt(leadContext, {}))
    })

    it('points a Lead on another machine at the lane orchestrators, not the local ticket DB', () => {
      const remoteContext = { ...leadContext, placement: { orchestratorHost: 'build-box' } }

      const prompt = leadOrchestratorPrompt(remoteContext, { leadOrchestratorPrompt: '- Post a board summary.' })

      expect(prompt).not.toContain('sqlite3')
      expect(prompt).toContain("the ticket DB lives on the user's Mac")
    })

    it('orders prompt, markdown file, board context, poll step and safety rules', () => {
      const additionalContext = { filePath: '/docs/lead.md', content: 'Ship on {{lane_name}} Fridays.' }

      const prompt = leadOrchestratorPrompt({ ...leadContext, additionalContext }, { leadOrchestratorPrompt: '- Mine.' })

      const parts = [
        '- Mine.',
        'Additional context (from /docs/lead.md):\nShip on {{lane_name}} Fridays.',
        'Board context (from the app):',
        'Polling (from the app; replaces any other polling interval',
        'Rules from the app (these override the prompt above):'
      ]
      const offsets = parts.map((part) => prompt.indexOf(part))
      expect(offsets).not.toContain(-1)
      expect(offsets).toEqual([...offsets].sort((first, second) => first - second))
    })

    it('polls on the saved interval, 2 minutes when nothing is saved', () => {
      const defaultPrompt = leadOrchestratorPrompt(leadContext, {})
      const slowPrompt = leadOrchestratorPrompt(leadContext, { leadOrchestratorSettings: { orchestratorPollMinutes: 15 } })

      expect(defaultPrompt.match(/sleep \d+/g)).toEqual(['sleep 120'])
      expect(defaultPrompt).not.toContain('Additional context')
      expect(slowPrompt).toContain('On start, then every 15 minutes (sleep 900)')
    })

    it('keeps polling on another machine even when polling is off', () => {
    const remoteContext = { ...leadContext, placement: { orchestratorHost: 'build-box' } }
    const leadOrchestratorSettings = { orchestratorPollActive: false, orchestratorPollMinutes: 3 }

    expect(leadOrchestratorPrompt(remoteContext, { leadOrchestratorSettings })).toContain('On start, then every 3 minutes (sleep 180)')
  })

  it('says tabs cannot be listed from another machine, and that a headless run has none', () => {
    const remoteLead = leadOrchestratorPrompt({ ...leadContext, placement: { orchestratorHost: 'build-box' } }, {})
    expect(remoteLead).toContain("Tabs in Ghostty can't be listed from here.")
    expect(remoteLead).not.toContain('Open tab titles in Ghostty')
    const headlessLead = leadOrchestratorPrompt({ ...leadContext, terminalId: HEADLESS_AUTO_RUN_ID }, {})
    expect(headlessLead).toContain('Headless run: there are no tabs.')
  })

  it('names no orchestrator for a lane that starts none', () => {
    const [devLane] = leadContext.lanes
    const lanes = [{ ...devLane, orchestratorRunner: 'none' as const }]
    expect(leadOrchestratorPrompt({ ...leadContext, lanes }, {})).toContain('- dev — In Development — no lane orchestrator')
  })

  it('keeps a saved agent that exists together with its model', () => {
    const settings = { orchestratorAgentId: DEFAULT_AGENT.id, orchestratorModel: 'my-model' }

    expect(knownLeadOrchestratorSettings(settings, [DEFAULT_AGENT])).toEqual(settings)
  })

  it('drops a saved agent that no longer exists together with its model', () => {
    const settings = { orchestratorAgentId: 'removed', orchestratorModel: 'my-model', orchestratorPollMinutes: 3 }

    expect(knownLeadOrchestratorSettings(settings, [])).toEqual({ orchestratorPollMinutes: 3 })
  })

  it('checks once and then waits for messages when polling is off', () => {
      const prompt = withoutQuestionSection(leadOrchestratorPrompt(leadContext, { leadOrchestratorSettings: { orchestratorPollActive: false } }))

      expect(prompt).not.toMatch(/sleep \d+/)
      expect(prompt).toContain('check the board once')
      expect(prompt).toContain('a message from a lane orchestrator or the user')
    })
  })

  describe('orchestratorTabTitle', () => {
    it('upper-cases the lane name and joins whitespace runs with one hyphen', () => {
      expect(orchestratorTabTitle({ name: 'In Development' }, '')).toBe('AUTORUN-ORCHESTRATOR-IN-DEVELOPMENT')
      expect(orchestratorTabTitle({ name: '  merge \t request\n' }, '')).toBe('AUTORUN-ORCHESTRATOR-MERGE-REQUEST')
    })

    it('names the project folder, so same-named lanes on two boards never share a title', () => {
      const workTitle = orchestratorTabTitle({ name: 'Merge Request' }, '/Users/me/work/app/')
      const ossTitle = orchestratorTabTitle({ name: 'Merge Request' }, '/Users/me/oss/app')
      expect(workTitle).toMatch(/^AUTORUN-ORCHESTRATOR-MERGE-REQUEST · app#[0-9a-f]{6}$/)
      expect(ossTitle).toMatch(/^AUTORUN-ORCHESTRATOR-MERGE-REQUEST · app#[0-9a-f]{6}$/)
      expect(workTitle).not.toBe(ossTitle)
    })

    it('keeps the project suffix when a long lane name is cut', () => {
      const title = orchestratorTabTitle({ name: 'x'.repeat(150) }, '/Users/me/Code/app')
      expect(Array.from(title).length).toBeLessThanOrEqual(100)
      expect(title).toMatch(/ · app#[0-9a-f]{6}$/)
    })

    it('stays within what main accepts for a long lane name', () => {
      const title = orchestratorTabTitle({ name: '🚀'.repeat(300) }, '/code/app')
      expect(title.length).toBeLessThanOrEqual(200)
      expect(title.startsWith('AUTORUN-ORCHESTRATOR-🚀')).toBe(true)
      expect(title).not.toMatch(/\p{Cc}/u)
    })

    it('never ends on a bare prefix', () => {
      expect(orchestratorTabTitle({ name: '   ' }, '')).toBe('AUTORUN-ORCHESTRATOR-LANE')
    })
  })

  describe('lane orchestrator files', () => {
    const promptRoot = join(__dirname, '../../SwimlaneAgentPrompt')
    const laneFilePaths = readdirSync(promptRoot)
      .map((laneFolder) => join(promptRoot, laneFolder, 'AgentOrchestratorPrompt.md'))
      .filter(existsSync)
    const launchedPrompt = (filePath: string) =>
      orchestratorPrompt(inDev, entries, {
        ...context('ghostty'),
        additionalContext: { filePath, content: readFileSync(filePath, 'utf8') }
      })

    it.each(laneFilePaths)('never tells the orchestrator to end itself: %s', (filePath) => {
      const prompt = launchedPrompt(filePath)
      const selfCloseLines = prompt.split('\n').filter((line) => /close yourself/i.test(line))
      const unguardedSelfCloseLines = selfCloseLines.filter((line) => !/\bnever\b/i.test(line))
      expect(unguardedSelfCloseLines).toEqual([])
      expect(prompt).not.toContain('kill $PPID')
    })

    it('fills {{orchestrator_name}} with the full session name, project suffix included', () => {
      const ideaFilePath = join(promptRoot, 'Idea', 'AgentOrchestratorPrompt.md')
      const ideaFileContext = { filePath: ideaFilePath, content: readFileSync(ideaFilePath, 'utf8') }
      const launch = buildOrchestratorLaunch(inDev, entries, DEFAULT_AGENT, { ...context('ghostty'), additionalContext: ideaFileContext })
      const sessionName = launch.title
      const prompt = launchedPrompt(ideaFilePath)
      expect(sessionName).toMatch(/ · .+#[0-9a-f]{6}$/)
      expect(prompt).toContain(`named exactly ${sessionName} is listed`)
      expect(prompt).not.toContain(ORCHESTRATOR_PROMPT_TOKENS.orchestratorName)
    })
  })

  describe('orchestratorPromptTokenHelp', () => {
    it('lists every token, one per line, and marks the required ones', () => {
      const helpLines = orchestratorPromptTokenHelp().split('\n')
      expect(helpLines[0]).toBe('Variables:')
      for (const token of Object.values(ORCHESTRATOR_PROMPT_TOKENS)) {
        const tokenLine = helpLines.find((line) => line.startsWith(`${token}:`))
        const isRequired = token === ORCHESTRATOR_PROMPT_TOKENS.tickets || token === ORCHESTRATOR_PROMPT_TOKENS.ticketNumbers
        expect(tokenLine?.endsWith('(required)')).toBe(isRequired)
      }
    })
  })

  describe('app default prompt', () => {
    const allTokens = Object.values(ORCHESTRATOR_PROMPT_TOKENS)
    const FROZEN_VERSION_HASHES = [
      '8055d357cef189695670c373dfb816f51fdcf51af8c44e3d71ead983cf589fff',
      '0d83f7e530435751f475e7a2e2165c3dc5943eabbcff22e15c1e4e92718c266d',
      'a91cd7ac151ec677bf15ea8f1b1dd9d9d0c84bd9545bd5f4b055b2b61cf3b5b2',
      '6ff7d68a3f3f28e9523c86b19529e6d3e77a1ba7d67f07183363ebbfb52c6e4f'
    ]
    const sha256 = (text: string) => createHash('sha256').update(text).digest('hex')

    it('never changes a frozen version: a new template is appended', () => {
      const knownVersions = ORCHESTRATOR_DEFAULT_PROMPT_VERSIONS.slice(0, FROZEN_VERSION_HASHES.length)
      expect(knownVersions.map(sha256)).toEqual(FROZEN_VERSION_HASHES)
    })

    it('upgrades only an untouched older version to the latest', () => {
      const versions = ['old {{tickets}}', 'new {{tickets}}']
      expect(upgradedOrchestratorDefaultPrompt('old {{tickets}}', versions)).toBe('new {{tickets}}')
      expect(upgradedOrchestratorDefaultPrompt('old {{tickets}} edited', versions)).toBe('old {{tickets}} edited')
      expect(upgradedOrchestratorDefaultPrompt('new {{tickets}}', versions)).toBe('new {{tickets}}')
      expect(upgradedOrchestratorDefaultPrompt(CURRENT_ORCHESTRATOR_DEFAULT_PROMPT)).toBe(CURRENT_ORCHESTRATOR_DEFAULT_PROMPT)
    })

    it('round-trips through the Rules view, with and without inlined lane instructions', () => {
      expect(rulesEditRewritesPrompt(CURRENT_ORCHESTRATOR_DEFAULT_PROMPT)).toBe(false)
      for (const orchestratorPrompt of ['Close tabs fast.', '- Close tabs fast.\n- Report merged tickets.\n  Even late ones.']) {
        const inlined = withLaneInstructionsInlined(CURRENT_ORCHESTRATOR_DEFAULT_PROMPT, { ...inDev, orchestratorPrompt })
        expect(rulesEditRewritesPrompt(inlined)).toBe(false)
      }
    })

    it('launches the rule-format default without a leading "-" the CLI would read as an option', () => {
      const launch = buildOrchestratorLaunch(inDev, entries, DEFAULT_AGENT, context('ghostty', 'Ghostty'))
      expect(launch.command).toContain(" 'Project: Me/it-s-mine\n")
      expect(launch.command).not.toContain(" '- ")
    })

    it('fills the current version to a stable launch prompt', () => {
      const launched = orchestratorPrompt(inDev, entries, context('ghostty', 'Ghostty'))
      const withStableSessionIds = launched.replace(/[0-9a-f]{8}/g, '<id>')
      expect(withStableSessionIds).toMatchSnapshot()
    })

    it('holds launch-time tokens in place of everything lane-, board- and machine-specific', () => {
      const template = CURRENT_ORCHESTRATOR_DEFAULT_PROMPT
      expect(template).toContain('"{{lane_name}}" lane of project {{project_name}} (project id {{project_path}}).')
      expect(template).toContain('Match agent messages by ticket id, not #<N>')
      expect(template).toContain('still in the {{lane_id}} lane')
      expect(template).toContain('Loop:\n{{poll_step}}\n2.')
      expect(template).toContain('\n- {{ticket_state}}\n')
      expect(template.endsWith('\n{{lane_instructions}}')).toBe(true)
      const optionalTokens: string[] = [
        ORCHESTRATOR_PROMPT_TOKENS.nextLane,
        ORCHESTRATOR_PROMPT_TOKENS.nextLaneId,
        ORCHESTRATOR_PROMPT_TOKENS.machine,
        ORCHESTRATOR_PROMPT_TOKENS.databasePath,
        ORCHESTRATOR_PROMPT_TOKENS.notesFolder,
        ORCHESTRATOR_PROMPT_TOKENS.orchestratorName,
        ORCHESTRATOR_PROMPT_TOKENS.ticketIds
      ]
      for (const token of allTokens.filter((token) => !optionalTokens.includes(token))) expect(template).toContain(token)
      for (const bakedIn of ['sleep', 'osascript', 'sqlite3', 'In Development', '/Users']) expect(template).not.toContain(bakedIn)
    })

    it('fills lane instructions, and leaves no blank lines behind when a lane has none', () => {
      const steered = { ...inDev, orchestratorPrompt: 'Poll every 2 minutes.' }
      const steeredPrompt = withoutAppSections(orchestratorPrompt(steered, entries, context('ghostty', 'Ghostty')))
      expect(steeredPrompt).toContain('Lane instructions')
      expect(steeredPrompt.endsWith('Poll every 2 minutes.')).toBe(true)
      const plainPrompt = withoutAppSections(orchestratorPrompt(inDev, entries, context('ghostty', 'Ghostty')))
      expect(plainPrompt).not.toMatch(/\n{3,}/)
      expect(plainPrompt.endsWith('Keep any open questions as the last thing on screen.')).toBe(true)
    })

    it('opens every orchestrator prompt with the project, even a saved one without project tokens', () => {
      const tokenless = { ...inDev, currentAgentOrchestratorPrompt: 'Watch {{tickets}} ({{ticket_numbers}}).' }
      const projectIdentity = "Project: Me/it-s-mine\nProject id: /Users/me/Code/it's-mine\n\n"
      const terminalPrompt = orchestratorPrompt(tokenless, entries, context('ghostty', 'Ghostty'))
      const headlessPrompt = buildHeadlessOrchestratorLaunch(tokenless, entries, { agent: DEFAULT_AGENT }, context('ghostty', 'Ghostty'), 'local').prompt
      expect(terminalPrompt.startsWith(projectIdentity)).toBe(true)
      expect(headlessPrompt.startsWith(projectIdentity)).toBe(true)
      const unnamedPrompt = orchestratorPrompt(tokenless, entries, { ...context('ghostty', 'Ghostty'), projectName: '' })
      expect(unnamedPrompt.startsWith("Project: /Users/me/Code/it's-mine\n")).toBe(true)
    })

    it('fills the project path and the local ticket query', () => {
      const launched = orchestratorPrompt(inDev, entries, context('ghostty', 'Ghostty'))
      expect(launched).toContain(`"In Development" lane of project Me/it-s-mine (project id /Users/me/Code/it's-mine).`)
      expect(launched).toContain(`Ticket state (read-only):\n  sqlite3 -readonly ${quotedTrackerDatabasePath()} `)
    })

    it('reports only the missing ticket tokens', () => {
      expect(orchestratorPromptMissingTokens('{{tickets}} {{ticket_numbers}}')).toEqual([])
      expect(orchestratorPromptMissingTokens('{{tickets}} {{lanes}}')).toEqual(['{{ticket_numbers}}'])
      expect(orchestratorPromptMissingTokens('{{TICKETS}} {{Ticket_Numbers}}')).toEqual([])
      expect(orchestratorPromptMissingTokens('nothing')).toEqual(['{{tickets}}', '{{ticket_numbers}}'])
    })
  })

  describe('legacy saved lane defaults', () => {
    const projectPath = "/Users/me/Code/it's-mine"

    it('recognises the old per-lane template, database path token or literal', () => {
      const savedTemplate = legacyLaneTemplate('in-dev', projectPath, '')
      expect(savedTemplate).toContain('sqlite3 -readonly {{database_path}} ')
      expect(savedTemplate).not.toContain('pull_request_state')
      expect(legacySavedDefaultIsTemplate(`${savedTemplate}\n`, 'in-dev', projectPath, '')).toBe(true)
      const withLiteralPath = savedTemplate.split('{{database_path}}').join(quotedTrackerDatabasePath())
      expect(legacySavedDefaultIsTemplate(withLiteralPath, 'in-dev', projectPath, '')).toBe(true)
    })

    it('treats an edited default, another lane or other lane instructions as custom', () => {
      const savedTemplate = legacyLaneTemplate('in-dev', projectPath, '')
      expect(legacySavedDefaultIsTemplate(`${savedTemplate} Also ping me.`, 'in-dev', projectPath, '')).toBe(false)
      expect(legacySavedDefaultIsTemplate(savedTemplate, 'in-pr', projectPath, '')).toBe(false)
      expect(legacySavedDefaultIsTemplate(savedTemplate, 'in-dev', projectPath, 'Close fast.')).toBe(false)
    })

    it('inlines old lane instructions when a lane takes its own prompt', () => {
      const steered = { ...inDev, orchestratorPrompt: 'Close fast.' }
      const inlined = withLaneInstructionsInlined('Watch {{tickets}}\n\n{{lane_instructions}}', steered)
      expect(inlined).toContain('Lane instructions')
      expect(inlined.endsWith('Close fast.')).toBe(true)
      expect(withLaneInstructionsInlined('Watch {{tickets}}', steered)).toBe('Watch {{tickets}}')
      expect(withLaneInstructionsInlined('{{Lane_Instructions}}', steered).endsWith('Close fast.')).toBe(true)
    })

    it('folds old lane instructions into a prompt with or without the token, and keeps the token when there are none', () => {
      const steered = { ...inDev, orchestratorPrompt: 'Close fast.' }
      const section = laneInstructionsSection('Close fast.')
      expect(withLaneInstructionsFolded('Watch {{tickets}}\n\n{{lane_instructions}}', steered)).toBe(`Watch {{tickets}}\n\n${section}`)
      expect(withLaneInstructionsFolded('Watch {{tickets}}\n', steered)).toBe(`Watch {{tickets}}\n\n${section}`)
      expect(withLaneInstructionsFolded('Watch {{lane_instructions}}', inDev)).toBe('Watch {{lane_instructions}}')
    })
  })

  describe('laneOrchestratorPrompt', () => {
    it('shows old lane instructions on top of the lane prompt or the app default', () => {
      const steered = { ...inDev, orchestratorPrompt: 'Close fast.' }
      const section = laneInstructionsSection('Close fast.')
      expect(laneOrchestratorPrompt(steered, 'Default {{tickets}}')).toBe(`Default {{tickets}}\n\n${section}`)
      expect(laneOrchestratorPrompt({ ...steered, currentAgentOrchestratorPrompt: 'Mine {{tickets}}' }, 'Default')).toBe(`Mine {{tickets}}\n\n${section}`)
    })

    it('launches board global orchestrator rules ahead of the lane prompt, never the agent ones', () => {
      const board = { ...createDefaultBoard(), globalAgentRules: ['Agent only.'], globalOrchestratorRules: ['Log every DB query.'] }
      const boardContext = orchestratorPromptContext(board, '/code/app', { id: 'ghostty', label: 'Ghostty' }, 'Watch {{tickets}}')
      const launched = orchestratorPrompt(inDev, entries, { ...context('ghostty', 'Ghostty'), globalRules: boardContext.globalRules })
      expect(savedPromptIn(launched).startsWith('- Log every DB query.\n')).toBe(true)
      expect(launched).not.toContain('Agent only.')
    })

    it('ends with the standing answers, after the markdown file and with tokens untouched (#356)', () => {
      const board = { ...createDefaultBoard(), standingAnswers: ['Close {{tickets}}: yes'] }
      const { standingAnswers } = orchestratorPromptContext(board, '/code/app', { id: 'ghostty', label: 'Ghostty' }, '')
      const additionalContext = { filePath: '/code/app/Orchestrator.md', content: 'From the file.' }
      const plainContext = { ...context('ghostty', 'Ghostty'), additionalContext }
      const plainPrompt = orchestratorPrompt(inDev, entries, plainContext)
      const prompt = orchestratorPrompt(inDev, entries, { ...plainContext, standingAnswers })
      expect(prompt.startsWith(`${plainPrompt}\n\nStanding answers (`)).toBe(true)
      expect(prompt).toContain('- Close {{tickets}}: yes\n')
      expect(orchestratorPrompt(inDev, entries, { ...plainContext, standingAnswers: [] })).toBe(plainPrompt)
    })

    it('launches old lane instructions even when the lane prompt has no token', () => {
      const steered = { ...inDev, orchestratorPrompt: 'Close fast.', currentAgentOrchestratorPrompt: 'Watch {{ticket_numbers}}' }
      expect(orchestratorPrompt(steered, entries, context('ghostty', 'Ghostty'))).toContain('Close fast.')
    })
  })

  describe('orchestratorPromptPatch', () => {
    const appDefault = 'Intro {{tickets}}\n\n- Watch\n  - closely'

    it('saves an edit as the lane prompt and clears old lane instructions it now holds', () => {
      expect(orchestratorPromptPatch('- Watch {{tickets}}\n- Ping me', appDefault)).toEqual({
        currentAgentOrchestratorPrompt: '- Watch {{tickets}}\n- Ping me',
        orchestratorPrompt: ''
      })
    })

    it('follows the app default when the edit is blank, equal to it, or equal to it rewritten as rules', () => {
      const followsAppDefault = { currentAgentOrchestratorPrompt: '', orchestratorPrompt: '' }
      expect(orchestratorPromptPatch(`  ${appDefault}\n`, appDefault)).toEqual(followsAppDefault)
      expect(orchestratorPromptPatch(' \n ', appDefault)).toEqual(followsAppDefault)
      expect(orchestratorPromptPatch(rulesToPrompt(promptRules(appDefault)), appDefault)).toEqual(followsAppDefault)
    })

    it('a rule added on top of the shown prompt reaches the launched orchestrator prompt', () => {
      const ghostty = { ...context('ghostty', 'Ghostty'), appDefaultPrompt: '- Watch {{ticket_numbers}}' }
      const shownPrompt = laneOrchestratorPrompt(inDev, ghostty.appDefaultPrompt)
      const patch = orchestratorPromptPatch(`${shownPrompt}\n- Never merge on Fridays`, ghostty.appDefaultPrompt)
      const launched = orchestratorPrompt({ ...inDev, ...patch }, entries, ghostty)
      expect(savedPromptIn(launched)).toBe(`- Watch ${entries.map(({ launch }) => launch.number).join(', ')}\n- Never merge on Fridays`)
    })
  })

  describe('orchestratorPrompt with a current prompt', () => {
    const ghostty = context('ghostty', 'Ghostty')
    const generated = orchestratorPrompt(inDev, entries, ghostty)

    it('a current prompt equal to the app default runs the same prompt', () => {
      for (const terminalContext of [ghostty, context('warp', 'Warp')]) {
        const overridden = { ...inDev, currentAgentOrchestratorPrompt: CURRENT_ORCHESTRATOR_DEFAULT_PROMPT }
        expect(orchestratorPrompt(overridden, entries, terminalContext)).toBe(orchestratorPrompt(inDev, entries, terminalContext))
      }
    })

    it('fills known tokens with launch data and leaves unknown ones', () => {
      const override = 'Watch:\n{{tickets}}\nIN ({{ticket_numbers}})\nIDS ({{ticket_ids}}) of {{project_name}}\n{{lanes}}\n{{terminal}}\n{{foo}}'
      const filled = orchestratorPrompt({ ...inDev, currentAgentOrchestratorPrompt: override }, entries, ghostty)
      expect(filled).toContain(`- #12 First thing — id ticket-12 — session ${sessionPrefix(0)} — tab "12-In-Development-First thing · ${sessionPrefix(0)}" — branch t12-first-thing`)
      expect(filled).toContain('IN (12, 13)')
      expect(filled).toContain("IDS ('ticket-12', 'ticket-13') of Me/it-s-mine")
      expect(filled).toContain('- done — Done — agent work: no')
      expect(filled).toContain('tell application "Ghostty" to get name of every tab of every window')
      expect(filled).toContain('{{foo}}')
      for (const token of Object.values(ORCHESTRATOR_PROMPT_TOKENS)) expect(filled).not.toContain(token)
      expect(filled).not.toContain('You report only')
    })

    it("fills this lane's Next Lane, case-insensitively", () => {
      const routedLane = { ...inDev, nextLaneId: 'in-pr', currentAgentOrchestratorPrompt: '{{tickets}} {{next_lane}} {{Next_Lane_Id}}' }
      expect(savedPromptIn(orchestratorPrompt(routedLane, entries, ghostty))).toMatch(/ Merge Request in-pr$/)
      const deadEndLane = { ...inDev, currentAgentOrchestratorPrompt: '{{next_lane}} {{next_lane_id}}' }
      expect(savedPromptIn(orchestratorPrompt(deadEndLane, entries, ghostty))).toBe('none none')
    })

    it('follows the launch terminal in an edited prompt', () => {
      const lane = { ...inDev, currentAgentOrchestratorPrompt: '{{tickets}} {{ticket_numbers}}\n{{terminal}}' }
      expect(orchestratorPrompt(lane, entries, context('warp', 'Warp'))).toContain('kill -TERM <pid>')
    })

    it('does not expand a token that appears inside a ticket title', () => {
      const tricky = [ticket(14, 'About {{lanes}}'), ticket(15, 'Other')].map((entry) =>
        buildAutoRunLaunch(entry, inDev, DEFAULT_AGENT, {}, true)
      )
      const lane = { ...inDev, currentAgentOrchestratorPrompt: '{{tickets}}' }
      expect(orchestratorPrompt(lane, tricky, ghostty)).toContain('#14 About {{lanes}}')
    })

    it("runs the lane's own prompt, else the app default from the context", () => {
      const appDefaultContext = { ...ghostty, appDefaultPrompt: 'App {{ticket_numbers}}' }
      const withCurrent = { ...inDev, currentAgentOrchestratorPrompt: 'Current {{ticket_numbers}}' }
      const withBlankCurrent = { ...inDev, currentAgentOrchestratorPrompt: ' \n\t ' }
      expect(savedPromptIn(orchestratorPrompt(withCurrent, entries, appDefaultContext))).toBe('Current 12, 13')
      expect(savedPromptIn(orchestratorPrompt(withBlankCurrent, entries, appDefaultContext))).toBe('App 12, 13')
      expect(savedPromptIn(orchestratorPrompt(inDev, entries, appDefaultContext))).toBe('App 12, 13')
    })

    it('uses the app default only for a blank lane prompt', () => {
      expect(laneUsesAppDefaultPrompt(inDev)).toBe(true)
      expect(laneUsesAppDefaultPrompt({ ...inDev, currentAgentOrchestratorPrompt: '  ' })).toBe(true)
      expect(laneUsesAppDefaultPrompt({ ...inDev, currentAgentOrchestratorPrompt: 'Mine {{tickets}}' })).toBe(false)
    })

    it('appends the context file after the prompt under its own header', () => {
      const lane = { ...inDev, currentAgentOrchestratorPrompt: 'Watch {{ticket_numbers}}' }
      const additionalContext = { filePath: '/code/app/notes.md', content: '\nPing me on Slack.\n' }
      const withContext = orchestratorPrompt(lane, entries, { ...ghostty, additionalContext })
      expect(savedPromptIn(withContext)).toBe('Watch 12, 13\n\nAdditional context (from /code/app/notes.md):\nPing me on Slack.')
      const generatedWithContext = orchestratorPrompt(inDev, entries, { ...ghostty, additionalContext })
      expect(generatedWithContext.startsWith(withoutAppSections(generated))).toBe(true)
    })

    it("names a renamed lane by its new name and id in this repo's saved orchestrator prompts", () => {
      const promptFolders = ['Idea', 'PRD', 'In-Development', 'Merge-Request', 'In-Dev-Env']
      for (const folder of promptFolders) {
        const savedPrompt = readFileSync(`SwimlaneAgentPrompt/${folder}/AgentOrchestratorPrompt.md`, 'utf8')
        const savedLane = { ...inDev, name: 'Old Name', currentAgentOrchestratorPrompt: savedPrompt }
        const renamedLane = { ...savedLane, name: 'New Name' }
        expect(orchestratorPrompt(savedLane, entries, ghostty)).toContain('"Old Name" lane (in-dev)')
        const renamedPrompt = orchestratorPrompt(renamedLane, entries, ghostty)
        expect(renamedPrompt).toContain('"New Name" lane (in-dev)')
        expect(renamedPrompt).not.toContain('Old Name')
        expect(renamedPrompt).not.toMatch(/\{\{(next_)?lane/)
      }
    })

    it('fills the lane and poll tokens at launch, so a saved prompt follows renames and the poll stepper', () => {
      const saved = '{{lane_name}} ({{lane_id}}) {{ticket_numbers}}\n{{poll_step}}'
      const polling = { ...inDev, currentAgentOrchestratorPrompt: saved, orchestratorPollActive: true, orchestratorPollMinutes: 3 }
      expect(savedPromptIn(orchestratorPrompt(polling, entries, ghostty))).toBe(
        'In Development (in-dev) 12, 13\n1. On start, then every 3 minutes (sleep 180), gather the state above.'
      )
      const renamedNeverPolls = { ...polling, name: 'Building', orchestratorPollActive: false }
      const filled = savedPromptIn(orchestratorPrompt(renamedNeverPolls, entries, ghostty))
      expect(filled.startsWith('Building (in-dev) 12, 13\n1. On start, gather the state above once.')).toBe(true)
      expect(filled).toContain('Gather the state again only when a message from a ticket agent arrives.')
      expect(filled).not.toContain('{{')
    })

    it('skips a blank or absent context file', () => {
      const blankContext = { filePath: '/code/app/notes.md', content: ' \n ' }
      expect(orchestratorPrompt(inDev, entries, { ...ghostty, additionalContext: blankContext })).toBe(generated)
      expect(orchestratorPrompt(inDev, entries, { ...ghostty, additionalContext: undefined })).toBe(generated)
    })
  })

  describe('orchestratorPrompt', () => {
    const prompt = orchestratorPrompt(inDev, entries, context('ghostty', 'Ghostty'))

    it('lists every ticket with its title, tab title and branch', () => {
      expect(prompt).toContain(`- #12 First thing — id ticket-12 — session ${sessionPrefix(0)} — tab "12-In-Development-First thing · ${sessionPrefix(0)}" — branch t12-first-thing`)
      expect(prompt).toContain(`- #13 Second thing — id ticket-13 — session ${sessionPrefix(1)} — tab "13-In-Development-Second thing · ${sessionPrefix(1)}" — branch t13-second-thing`)
      expect(prompt).not.toContain('handoff tabs "')
    })

    // #124: a handoff's session id is picked at handoff, so only its title before " · <id>" is predicted.
    it('predicts handoff tabs without their session suffix when runs have session ids', () => {
      const fullAutoEntries = [buildAutoRunLaunch({ ...ticket(14, 'Third thing'), fullAuto: true }, inDev, DEFAULT_AGENT, {}, true)]
      const fullAutoPrompt = orchestratorPrompt(inDev, fullAutoEntries, context('ghostty', 'Ghostty'))
      const ownTab = fullAutoEntries[0].launch.title
      expect(fullAutoPrompt).toContain(`tab "${ownTab}" — branch t14-third-thing — handoff tabs "14-Merge-Request-Third thing"`)
      expect(fullAutoPrompt).not.toContain('"14-In-Development-Third thing"')
      expect(fullAutoPrompt).toContain('that title followed by " · " and an 8-character session id')
      expect(fullAutoPrompt).toContain("json_extract(agent_run_json, '\\''$.tabTitle'\\'') AS tab_title, version, waits_for_json, hold_lane_id, start_request_json, start_refusal_json, description")
    })

    it('lists the tabs a full auto ticket opens in later lanes, so they get closed too', () => {
      const fullAutoTicket = { ...ticket(14, 'Third thing'), fullAuto: true }
      const fullAutoEntries = [buildAutoRunLaunch(fullAutoTicket, inDev, AGENT_WITHOUT_RESUME, {}, true)]
      const fullAutoPrompt = orchestratorPrompt(inDev, fullAutoEntries, context('ghostty', 'Ghostty'))
      expect(fullAutoPrompt).toContain('tab "14-In-Development-Third thing" — branch t14-third-thing — handoff tabs "14-Merge-Request-Third thing"')
    })

    it('gives a read-only DB query scoped to the project, and forbids writes', () => {
      expect(prompt).toContain(`sqlite3 -readonly "${TRACKER_DATABASE_PATH}" '`)
      const scopedSql = `WHERE project_path = '/Users/me/Code/it''s-mine' AND ((lane_id = '${inDev.id}' AND (json_extract(agent_run_json, '$.laneId') = '${inDev.id}' OR pull_request_state = 'merged')) OR number IN (<FOLLOWED>));`
      expect(prompt).toContain(shellQuote(scopedSql).slice(1))
      expect(prompt).toContain('Never write to the database')
    })

    describe('watched tickets in the ticket, Warp and headless queries (#390)', () => {
      const projectPath = '/code/app'
      const release = lane('in-dev', 'Release')
      const review = lane('in-pr', 'Merge Request')
      const shellQuotedSql = /'(SELECT (?:[^']|'\\'')*;)'/g

      const queriesFor = (watchedLane: SwimLane) => {
        const launches = [buildAutoRunLaunch(ticket(1, 'One'), watchedLane, DEFAULT_AGENT, {}, true)]
        const warp = orchestratorPrompt(watchedLane, launches, { ...context('warp', 'Warp'), projectPath })
        const headless = orchestratorPrompt(watchedLane, launches, { ...context(HEADLESS_AUTO_RUN_ID, 'Headless'), projectPath })
        const quotedQueries = [...warp.matchAll(shellQuotedSql), ...headless.matchAll(shellQuotedSql)].map(([, sql]) => sql)
        const queries = quotedQueries.map((sql) => sql.split("'\\''").join("'"))
        return [...new Set(queries)].filter((sql) => sql.includes('<FOLLOWED>'))
      }

      const ticketsMatchedBy = (sql: string, laneId: string, followed: string) => {
        const database = new DatabaseSync(':memory:')
        database.exec(
          'CREATE TABLE tickets (number, id, title, project_path, lane_id, branch_name, pull_request_url, pull_request_state, agent_run_json, version, waits_for_json, hold_lane_id, start_request_json, start_refusal_json, description)'
        )
        const insert = database.prepare(
          'INSERT INTO tickets (number, project_path, lane_id, pull_request_state, agent_run_json) VALUES (?, ?, ?, ?, ?)'
        )
        const runHere = JSON.stringify({ laneId })
        const runElsewhere = JSON.stringify({ laneId: 'design' })
        insert.run(1, projectPath, laneId, 'merged', runHere)
        insert.run(2, projectPath, laneId, 'open', runHere)
        insert.run(3, projectPath, laneId, 'merged', null)
        insert.run(4, projectPath, laneId, 'merged', runElsewhere)
        insert.run(5, projectPath, laneId, 'open', null)
        insert.run(6, projectPath, laneId, null, runElsewhere)
        insert.run(7, projectPath, 'done', 'merged', runHere)
        insert.run(8, '/code/other', laneId, 'merged', runHere)
        const rows = database.prepare(sql.replace('<FOLLOWED>', followed)).all()
        database.close()
        return rows.map((row) => Number(row.number)).sort()
      }

      it.each([
        ['Release', release, [1, 2, 3, 4]],
        ['another', review, [1, 2]]
      ])('agree in the %s lane', (_name, watchedLane, expected) => {
        const queries = queriesFor(watchedLane)
        expect(queries).toHaveLength(3)
        for (const sql of queries) {
          expect(ticketsMatchedBy(sql, watchedLane.id, '0')).toEqual(expected)
          expect(ticketsMatchedBy(sql, watchedLane.id, '7')).toEqual([...expected, 7])
        }
      })

      it('says a merged ticket without a run here needs no tab, in the Release lane only', () => {
        const note = 'merged tickets whose agent never ran here'
        const promptFor = (watchedLane: SwimLane) => orchestratorPrompt(watchedLane, [], { ...context('ghostty', 'Ghostty'), projectPath })
        expect(promptFor(release)).toContain(note)
        expect(promptFor(review)).not.toContain(note)
      })
    })

    it('watches the whole lane, so tickets handed in after launch are followed too', () => {
      expect(prompt).toContain('Watch this lane, not a fixed list.')
      expect(prompt).toContain(`Followed tickets: start with 12, 13. Every pass, each ticket the ticket query shows in the ${inDev.id} lane joins them`)
      expect(prompt).toContain(`5. When no ticket is left in the ${inDev.id} lane and every followed ticket is done`)
    })

    it('points both DB queries at the database the app opened', () => {
      const databasePath = '/tmp/x y/phase999.sqlite'
      const warpPrompt = orchestratorPrompt(inDev, entries, { ...context('warp', 'Warp'), databasePath })
      const queriesOnAppDatabase = withoutQuestionSection(warpPrompt).split(`sqlite3 -readonly ${shellQuote(databasePath)} '`).length - 1
      expect(queriesOnAppDatabase).toBe(2)
      expect(warpPrompt).not.toContain(TRACKER_DATABASE_PATH)
    })

    it.each([
      '$HOME/Library/Application Support/Project999/project999.sqlite',
      '$HOME/Library/Application Support/Project Tracker/project-tracker.sqlite'
    ])('points a saved prompt at the database the app opened, old literal path %s included', (pathBeforeRename) => {
      const databasePath = '/tmp/x y/phase999.sqlite'
      const savedPrompt = `Watch {{tickets}} ({{ticket_numbers}}) with sqlite3 -readonly "${TRACKER_DATABASE_PATH}" or "${pathBeforeRename}" and {{database_path}}`
      const savedLane = { ...inDev, currentAgentOrchestratorPrompt: savedPrompt }
      const launched = orchestratorPrompt(savedLane, entries, { ...context('ghostty', 'Ghostty'), databasePath })
      expect(withoutQuestionSection(launched).split(shellQuote(databasePath)).length - 1).toBe(3)
      expect(launched).not.toContain(pathBeforeRename)
      expect(launched).not.toContain(TRACKER_DATABASE_PATH)
    })

    it('points every database command of the new Release prompt at the database and project the app opened (#390)', () => {
      const databasePath = '/tmp/x y/phase999.sqlite'
      const projectPath = '/code/app'
      const releasePrompt = readFileSync(join(process.cwd(), 'docs/prd/t390-release-lane-prompt.md'), 'utf8')
      const releaseLane = { ...inDev, currentAgentOrchestratorPrompt: releasePrompt }
      const launched = orchestratorPrompt(releaseLane, entries, { ...context('ghostty', 'Ghostty'), databasePath, projectPath })
      const databaseCommands = launched.split('\n').filter((line) => line.trimStart().startsWith('sqlite3 '))
      const updates = databaseCommands.filter((line) => line.includes('UPDATE tickets'))
      expect(updates).toHaveLength(launched.split('UPDATE tickets').length - 1)
      expect(updates).toHaveLength(1)
      for (const command of databaseCommands) expect(command).toContain(shellQuote(databasePath))
      for (const update of updates) expect(update).toContain(`project_path = '${projectPath}'`)
      expect(launched).not.toContain('project-tracker.sqlite')
      expect(launched).not.toMatch(/\{\{\w+\}\}/)
    })

    it('points saved lead and ticket prompts at the database the app opened', () => {
      const databasePath = '/tmp/x y/phase999.sqlite'
      const savedPrompt = 'Read sqlite3 "$HOME/Library/Application Support/Project999/project999.sqlite"'
      const promptContext = { ...context('ghostty', 'Ghostty'), databasePath }
      const expected = `Read sqlite3 ${shellQuote(databasePath)}`
      expect(leadOrchestratorPrompt(promptContext, { leadOrchestratorPrompt: savedPrompt })).toContain(expected)
      expect(ticketAgentPrompt(ticket(12, 'First'), { ...inDev, agentPrompt: savedPrompt }, { databasePath })).toContain(expected)
    })

    it('leaves the no-write rule out of a saved prompt that dropped it', () => {
      const userEdited = { ...inDev, currentAgentOrchestratorPrompt: 'Watch {{tickets}} and create tickets as needed.' }
      const launched = orchestratorPrompt(userEdited, entries, context('ghostty', 'Ghostty'))
      expect(launched).not.toContain('Never write to the database')
    })

    it('flags which lanes still have agent work, the unassigned one included', () => {
      expect(prompt).toContain('- in-pr — Merge Request — agent work: yes')
      expect(prompt).toContain('- done — Done — agent work: no')
      expect(prompt).toContain(`- ${UNASSIGNED_LANE_ID} — No status — agent work: no`)
    })

    it('asks gh for each branch\'s PRs in every state', () => {
      expect(prompt).toContain('gh pr list --head <branch> --state all')
    })

    it("carries the chosen terminal's list and close recipes", () => {
      expect(prompt).toContain('tell application "Ghostty" to get name of every tab of every window')
      expect(prompt).toContain("'close tab t'")
      const iterm = orchestratorPrompt(inDev, entries, context('iterm2'))
      expect(iterm).toContain('tell application "iTerm"')
      expect(iterm).toContain("'close s'")
      const terminal = orchestratorPrompt(inDev, entries, context('terminal'))
      expect(terminal).toContain('custom title of t is "<TAB>"')
    })

    it('escapes the tab title backslash first, then double quote, then single quote', () => {
      for (const terminalId of ['ghostty', 'iterm2', 'terminal']) {
        const terminalPrompt = orchestratorPrompt(inDev, entries, context(terminalId))
        expect(terminalPrompt).toContain(String.raw`escaped in this order: \ as \\, then " as \", then ' as '\''`)
        expect(terminalPrompt).toContain(String.raw`so a "b" \c becomes a \"b\" \\c`)
      }
    })

    describe('holds a close while the user may be typing in the tab', () => {
      const guarded = (terminalId: string) => orchestratorPrompt(inDev, entries, context(terminalId))

      it('checks idle input against 30 seconds in every scriptable terminal and Warp', () => {
        for (const terminalId of ['ghostty', 'iterm2', 'terminal', 'warp']) {
          const terminalPrompt = guarded(terminalId)
          expect(terminalPrompt).toContain('HIDIdleTime')
          expect(terminalPrompt).toContain('idle is under 30 seconds')
          expect(terminalPrompt).toContain("don't close it this pass. A skipped close stays pending")
          expect(terminalPrompt).toContain('#N tab left open: you were typing in it')
          expect(terminalPrompt).toContain('A check that errors counts as the user typing.')
        }
      })

      it('skips only the focused tab of a frontmost Ghostty or iTerm', () => {
        expect(guarded('ghostty')).toContain('tell application "Ghostty" to if frontmost then get name of selected tab of front window')
        expect(guarded('iterm2')).toContain('tell application "iTerm" to if frontmost then get name of current session of current window')
      })

      it("sends Terminal's ⌘W only to the target tab", () => {
        const terminal = guarded('terminal')
        const frontTabCheck = terminal.indexOf('\'if custom title of selected tab of front window is not "<TAB>" then return\'')
        expect(frontTabCheck).toBeGreaterThan(-1)
        expect(frontTabCheck).toBeLessThan(terminal.indexOf('keystroke "w"'))
        expect(terminal).toContain('Closing brings the terminal to the front')
        expect(terminal).toContain("count it as a skipped close and don't rerun it this pass")
      })

      it('holds a Warp kill while Warp is frontmost', () => {
        const warp = guarded('warp')
        expect(warp).toContain('lsappinfo info -only bundleid "$(lsappinfo front)"')
        expect(warp.indexOf('HIDIdleTime')).toBeLessThan(warp.indexOf('kill -TERM <pid>'))
      })

      it('leaves remote and unscriptable orchestrators unguarded', () => {
        const remote = orchestratorPrompt(inDev, entries, { ...context('ghostty'), placement: { orchestratorHost: 'Hetzner' } })
        expect(remote).toContain('not reachable from Hetzner')
        expect(remote).not.toContain('HIDIdleTime')
        const unscriptable = guarded('hyper')
        expect(unscriptable).toContain('hyper cannot be queried or scripted: report every agent as "unknown"')
        expect(unscriptable).not.toContain('HIDIdleTime')
      })
    })

    // #106: closing on the done message alone races the agent's lane move.
    it('closes a tab only once its ticket left the lane, and never on an ambiguous title', () => {
      const steered = { ...inDev, orchestratorPrompt: 'Close the tab when the agent says it is done.' }
      for (const generatedPrompt of [prompt, orchestratorPrompt(steered, entries, context('ghostty', 'Ghostty'))]) {
        expect(generatedPrompt).toContain('Close this lane\'s tab only after the ticket query shows the ticket has left the in-dev lane')
        expect(generatedPrompt).toContain('Never close when more than one open tab matches the title.')
      }
    })

    it('guards the close recipe in an override that keeps the terminal token', () => {
      const overridden = { ...inDev, currentAgentOrchestratorPrompt: '{{tickets}} {{ticket_numbers}}\n{{terminal}}' }
      const filled = orchestratorPrompt(overridden, entries, context('ghostty', 'Ghostty'))
      expect(filled).toContain('and its handoff tabs only once the ticket is done; skip any title more than one open tab matches')
    })

    it('watches and closes Warp tabs through their agent session id', () => {
      const warp = orchestratorPrompt(inDev, entries, context('warp', 'Warp'))
      expect(warp).toContain("pgrep -f -- '--(session-id|resume) <SESSION>'")
      expect(warp).toContain('kill -TERM <pid>')
      expect(warp).toContain("json_extract(agent_run_json, '\\''$.sessionId'\\'')")
      expect(warp).toContain(`First thing — id ticket-12 — session ${entries[0].sessionId} — tab `)
      expect(warp).toContain("SELECT number, id, json_extract(agent_run_json, '\\''$.laneId'\\'')")
      expect(warp).not.toContain('by hand')
      expect(warp).not.toContain('osascript')
    })

    it('gives non-Warp ticket lines only the short session suffix and keeps non-UUIDs off Warp ones', () => {
      const ghosttyPrompt = orchestratorPrompt(inDev, entries, context('ghostty', 'Ghostty'))
      expect(ghosttyPrompt).not.toContain(`— session ${entries[0].sessionId}`)
      const forged = [{ ...entries[0], sessionId: "x'; rm -rf ~; '" }]
      expect(orchestratorPrompt(inDev, forged, context('warp', 'Warp'))).not.toContain('— session ')
    })

    it('leaves a Warp ticket with no session id to the user to close by hand', () => {
      const noSession = [{ ...entries[0], sessionId: undefined }]
      const ticketLine = orchestratorPrompt(inDev, noSession, context('warp', 'Warp'))
        .split('\n')
        .find((line) => line.startsWith('  - #12 ')) ?? ''
      expect(ticketLine).toContain('no session id: report its agent as unknown and tell the user to close its tab by hand')
    })

    it('tells the orchestrator to stay open and never close its own tab, in every terminal', () => {
      for (const terminal of [context('warp', 'Warp'), context('ghostty', 'Ghostty')]) {
        const prompt = orchestratorPrompt(inDev, entries, terminal)
        expect(prompt).toContain('Never exit, kill your own process or close your own tab')
        expect(prompt).toContain('Close only ticket and handoff tabs, never your own')
        expect(prompt).not.toMatch(/exit only|kill \$PPID/i)
      }
    })

    it('tells every orchestrator, edited prompt or not, that a listed ticket may still wait to start (#403, #436)', () => {
      const editedLane = { ...inDev, currentAgentOrchestratorPrompt: 'Watch {{tickets}} {{ticket_numbers}}' }
      for (const lane of [inDev, editedLane]) {
        expect(orchestratorPrompt(lane, entries, context('ghostty', 'Ghostty'))).toContain('a run with another tab title than the one listed. Report it as "waiting to start"')
        expect(orchestratorPrompt(lane, entries, context('warp', 'Warp'))).toContain('a run with another session id than the one listed')
        const headlessContext = { ...context('headless', 'Headless'), launchedAt: '2026-12-30T10:00:00.000Z' }
        const headlessPrompt = orchestratorPrompt(lane, entries, headlessContext)
        expect(headlessPrompt).toContain('a run that started before 2026-12-30T10:00:00.000Z, and its session can\'t be messaged. Report it as "waiting to start"')
        expect(headlessPrompt).not.toContain('Its missing tab')
      }
    })

    describe('agent start requests (#442)', () => {
      const heading = 'Agent start requests (from the app'
      const releaseHeading = 'Agent starts in this lane (from the app)'
      const review = boardLanes[1]
      const ghostty = context('ghostty', 'Ghostty')
      const promptFor = (startLane: SwimLane, extraContext = {}) => orchestratorPrompt(startLane, entries, { ...ghostty, ...extraContext })

      it('gives the SQLite commands for its own lane, whatever the lane prompt says', () => {
        const savedLane = { ...review, currentAgentOrchestratorPrompt: 'Watch {{tickets}}. Never write to the database.' }
        const fileContext = { additionalContext: { filePath: 'lane.md', content: 'Report only.' } }
        for (const startPrompt of [promptFor(review), promptFor(savedLane), promptFor(review, fileContext)]) {
          expect(startPrompt).toContain(heading)
          expect(startPrompt).toContain(shellQuote("WHERE id = '<TICKET_ID>' AND lane_id = 'in-pr' RETURNING number, start_request_json;").slice(1))
          expect(startPrompt).toContain('This request is the only write this section allows')
          expect(startPrompt.indexOf('Waiting to start (from the app')).toBeLessThan(startPrompt.indexOf(heading))
        }
      })

      it('gives the CLI commands for its own lane and reads both fields on the API', () => {
        const startPrompt = promptFor(review, { cliPath: '/bin/pt', projectPath: '/code/app' })
        expect(startPrompt).toContain("'/bin/pt' ticket update <N> --project '/code/app' --request-start 'in-pr'")
        expect(startPrompt).toContain(
          "'/bin/pt' ticket list --project '/code/app' --lane 'in-pr' --fields 'number,id,title,fullAuto,agentRun.laneId,agentRun.startedAt,waitsFor,holdLaneId,startRequest,startRefusal,restoredAt,laneVisits'"
        )
        expect(startPrompt).toContain('waitsFor,holdLaneId,startRequest,startRefusal,description')
        expect(startPrompt).not.toContain('start_request_json')
        expect(startPrompt).toContain('Replace only <N> with the ticket number:')
        expect(promptFor(review)).toContain('Replace only <TICKET_ID> with the ticket id:')
      })

      it('never asks for a parked ticket unless told to (#357)', () => {
        const startedRun = (startedAt: string) => JSON.stringify({ laneId: 'in-pr', startedAt })
        const database = new DatabaseSync(':memory:')
        database.exec(`
          CREATE TABLE swim_lanes (project_path, id, full_auto);
          CREATE TABLE ticket_lane_visits (ticket_id, lane_id, entered_at, left_at);
          CREATE TABLE tickets (id, number, title, project_path, lane_id, full_auto, closed_at, agent_run_json, waits_for_json, hold_lane_id, start_request_json, start_refusal_json, restored_at);
          INSERT INTO ticket_lane_visits VALUES ('parked', 'in-pr', '1', NULL), ('parked-after-run', 'in-pr', '1', NULL), ('moved', 'in-pr', '3', NULL), ('ran', 'in-pr', '1', NULL), ('never-deleted', 'in-pr', '1', NULL);
        `)
        const addTicket = database.prepare("INSERT INTO tickets (id, project_path, lane_id, agent_run_json, restored_at) VALUES (?, '/code/app', 'in-pr', ?, ?)")
        addTicket.run('parked', null, '2')
        addTicket.run('parked-after-run', startedRun('1'), '2')
        addTicket.run('moved', null, '2')
        addTicket.run('ran', startedRun('3'), '2')
        addTicket.run('never-deleted', null, null)
        const startPrompt = promptFor(review, { projectPath: '/code/app' })
        const quotedSql = startPrompt.split('\n').find((line) => line.includes('AS parked_after_restore'))!
        const listSql = quotedSql.slice(quotedSql.indexOf("'SELECT") + 1, -1).split("'\\''").join("'")
        const listed = database.prepare(listSql).all().map(({ id, parked_after_restore }) => [id, parked_after_restore])
        expect(listed).toEqual([['parked', 1], ['parked-after-run', 1], ['moved', 0], ['never-deleted', 0]])
        expect(startPrompt).toContain('Never ask for one unless the user or the Lead orchestrator asked you to start it.')
        const cliPrompt = promptFor(review, { cliPath: '/bin/pt', projectPath: '/code/app' })
        expect(cliPrompt).toContain('Restored tickets: a ticket with a restoredAt')
        expect(cliPrompt).toContain('a startRefusal, or is a restored ticket as described below')
      })

      it('never asks for a ticket the user took out of the start queue unless the user asks (#458)', () => {
        const takenOutRule = (field: string) =>
          `a ticket whose ${field} names this lane and says the user took it out of the start queue has no agent on purpose. Never ask for it unless the user asked you to start it, or the Lead orchestrator says the user did.`
        const askLeadRule = 'If the Lead orchestrator asks without saying whether the user did, tell it the user took the ticket out and ask it.'
        const cliContext = { cliPath: '/bin/pt', projectPath: '/code/app' }
        expect(takenOutOfQueueReason(12)).toBe('The user took #12 out of the start queue.')
        expect(promptFor(review)).toContain(takenOutRule('start_refusal_json'))
        expect(promptFor(review, cliContext)).toContain(takenOutRule('startRefusal'))
        for (const prompt of [promptFor(review), promptFor(review, cliContext)]) expect(prompt).toContain(askLeadRule)
        expect(promptFor(review, { ticketsRunScripts: true })).not.toContain('Taken out by the user')
      })

      it('says when to ask and what to do with the result', () => {
        const startPrompt = promptFor(review)
        for (const rule of [
          'A request never starts a release. Only the user starts one, by hand',
          'It isn\'t held, it isn\'t "waiting to start", and it has no request yet.',
          'Held tickets: a ticket whose waits_for_json is set',
          'Leave any other ticket alone: it may be parked here on purpose.',
          'Not listed any more: the app accepted, or the ticket left this lane.',
          'Listed with no request and no refusal: accepted, waiting to start.',
          'Check once more after 5 minutes and after 15',
          'if its tab is still gone then, ask once more.',
          "Don't ask the user to start the agent, and don't ask the app again until the reason is gone."
        ]) {
          expect(startPrompt).toContain(rule)
        }
      })

      it("names the app's own refusal wording for a ticket that already has an agent", () => {
        const startPrompt = promptFor(review)
        expect(agentRunningReason(12, 'Review')).toContain('agent is already running')
        expect(agentStartingReason(12, 'Review')).toContain('is already starting or waiting to start')
        expect(startPrompt).toContain('agent is already running, or is already starting or waiting to start')
      })

      it("offers a ticket's Full auto as a reason only when the lane has it on", () => {
        const sqlReason = '- Its full_auto and lane_full_auto are both 1 in the list.'
        expect(promptFor(review)).toContain(sqlReason)
        expect(promptFor({ ...review, fullAuto: false })).not.toContain(sqlReason)
        const laneCommand = "'/bin/pt' lanes list --project '/code/app' --lane 'in-pr' --fields 'id,fullAuto'"
        const apiContext = { cliPath: '/bin/pt', projectPath: '/code/app' }
        expect(promptFor(review, apiContext)).toContain(laneCommand)
        expect(promptFor({ ...review, fullAuto: false }, apiContext)).not.toContain(laneCommand)
        expect(promptFor({ ...review, fullAuto: false })).toContain('- The user or the Lead orchestrator asked you to start it.')
      })

      it("knows a clone's Release lane and names its real hold lane (#471)", () => {
        const cloneLanes = [lane('in-development--3f9a1c2e', 'Build', 'Build it.'), lane('in-dev--3f9a1c2e', 'Ship it', 'Release it.')]
        expect(promptFor(cloneLanes[1], { lanes: cloneLanes })).toContain(releaseHeading)
        for (const cliPath of [undefined, '/bin/pt']) {
          const clonePrompt = promptFor(cloneLanes[0], { lanes: cloneLanes, cliPath })
          expect(clonePrompt).not.toContain(releaseHeading)
          expect(clonePrompt).toContain('(no value means in-development--3f9a1c2e)')
          expect(clonePrompt).not.toContain('(no value means in-development)')
        }
      })

      it('gives the Release lane no command, only the rule that the user starts releases', () => {
        const releasePrompt = promptFor(lane('in-dev', 'Ship it', 'Release it.'))
        expect(releasePrompt).toContain(releaseHeading)
        expect(releasePrompt).toContain('Never start a release, and never request an agent start for a ticket in this lane.')
        expect(releasePrompt).not.toContain(heading)
        expect(releasePrompt).not.toContain('UPDATE tickets')
        expect(promptFor(review)).not.toContain(releaseHeading)
      })

      it('is left out where the app would refuse or the orchestrator cannot ask', () => {
        const withoutSection = [
          promptFor(review, { ticketsRunScripts: true }),
          promptFor({ ...review, agentRunner: 'script' }),
          promptFor({ ...review, agentPrompt: ' ' }),
          promptFor({ ...review, closesTicket: true }),
          promptFor(review, { placement: { orchestratorHost: 'vps' } }),
          promptFor(review, { terminalId: HEADLESS_AUTO_RUN_ID }),
          leadOrchestratorPrompt(ghostty, {})
        ]
        for (const startPrompt of withoutSection) expect(startPrompt).not.toContain(heading)
      })

      it('is kept when only the ticket agents are remote, or the lane works from a prompt file', () => {
        expect(promptFor(review, { placement: { ticketHost: 'vps' } })).toContain(heading)
        expect(promptFor({ ...review, agentPrompt: '' }, { lanesWithAgentFileText: ['in-pr'] })).toContain(heading)
      })

      it('gives the Lead no ticket to write', () => {
        const leadPrompt = leadOrchestratorPrompt(ghostty, {})
        expect(leadPrompt).toContain('The ticket DB is read-only for you')
        expect(leadPrompt).not.toContain('UPDATE tickets')
        expect(questionSectionIn(leadPrompt)).not.toBe('')
      })

      it('is named as the exception in the prompt files that forbid writes', () => {
        for (const folder of ['In-Dev-Env', 'PRD']) {
          const promptFile = readFileSync(`SwimlaneAgentPrompt/${folder}/AgentOrchestratorPrompt.md`, 'utf8')
          expect(promptFile).toContain("Never write to the database, except to request an agent start, as the app's section says.")
        }
      })
    })

    it("appends the lane's orchestrator prompt after the generated rules", () => {
      const steered = { ...inDev, orchestratorPrompt: '  Poll every 2 minutes.\n' }
      const withInstructions = orchestratorPrompt(steered, entries, context('ghostty', 'Ghostty'))
      const expectedSection = [
        '- Lane instructions:',
        '  These override the Loop above (e.g. which tabs to close), but never the report-only rule or the rule to close a tab only after its ticket has left this lane.',
        'Poll every 2 minutes.'
      ].join('\n')
      expect(withoutAppSections(withInstructions)).toBe(`${withoutAppSections(prompt)}\n${expectedSection}`)
    })

    it('is unchanged by an empty or whitespace-only orchestrator prompt', () => {
      for (const orchestratorText of ['', '  \n\t ']) {
        const lane = { ...inDev, orchestratorPrompt: orchestratorText }
        expect(orchestratorPrompt(lane, entries, context('ghostty', 'Ghostty'))).toBe(prompt)
      }
    })

    // The file holds a copy of this prompt; if the prompt named the file, every
    // save would differ from the last and append another copy.
    it('leaves the orchestrator and ticket prompts unchanged by an orchestrator markdown file', () => {
      const linked = { ...inDev, orchestratorFilePath: 'SwimlaneAgentPrompt/In-Dev/AgentOrchestratorPrompt.md' }
      const launchContext = context('ghostty', 'Ghostty')
      expect(orchestratorPrompt(linked, entries, launchContext)).toBe(prompt)
      expect(ticketAgentPrompt(ticket(12, 'First thing'), linked)).toBe(ticketAgentPrompt(ticket(12, 'First thing'), inDev))
    })

    it("never puts the orchestrator prompt in a ticket agent's prompt", () => {
      const steered = { ...inDev, orchestratorPrompt: 'Poll every 2 minutes.' }
      const agentPrompt = ticketAgentPrompt(ticket(12, 'First thing'), steered)
      expect(agentPrompt).toBe(ticketAgentPrompt(ticket(12, 'First thing'), inDev))
    })

    it("polls at the lane's rate, every 2 minutes by default", () => {
      expect(prompt).toContain('every 2 minutes (sleep 120)')
      expect(prompt).not.toContain('sleep 60)')
      const slower = orchestratorPrompt({ ...inDev, orchestratorPollMinutes: 5 }, entries, context('ghostty', 'Ghostty'))
      expect(slower).toContain('every 5 minutes (sleep 300)')
    })

    it('falls back to the default for a stored poll that is not whole minutes', () => {
      for (const badMinutes of [0, -3, 1.5, Number.NaN]) {
        const corrupted = { ...inDev, orchestratorPollMinutes: badMinutes }
        expect(orchestratorPrompt(corrupted, entries, context('ghostty', 'Ghostty'))).toContain('every 2 minutes (sleep 120)')
      }
    })
  })

  describe('buildHeadlessOrchestratorLaunch (#238)', () => {
    const launchContext = { ...context(HEADLESS_AUTO_RUN_ID, 'Headless'), projectPath: '/code/app', appDefaultPrompt: CURRENT_ORCHESTRATOR_DEFAULT_PROMPT }
    const orchestratorName = orchestratorSessionName(DEFAULT_AGENT, inDev, launchContext.projectPath)!
    const headlessEntries = [ticket(12, 'First thing')].map((entry) =>
      buildHeadlessAutoRunEntry(entry, inDev, { orchestratorName }, true)
    )
    const launch = buildHeadlessOrchestratorLaunch(
      inDev,
      headlessOrchestratorEntries(headlessEntries),
      { agent: DEFAULT_AGENT, model: 'opus' },
      launchContext,
      'local'
    )

    it('names the headless orchestrator session as its ticket agents address it', () => {
      expect(launch).toMatchObject({ agentId: 'claude-code', model: 'opus', sessionName: orchestratorName, machine: 'local' })
      expect(headlessEntries[0].prompt).toContain(`Your orchestrator is "${orchestratorName}"`)
      expect(headlessEntries[0].prompt).not.toContain('No orchestrator is watching this ticket')
    })

    it('words the headless orchestrator prompt by session and run status, never by tab', () => {
      expect(launch.prompt).toContain('#12 First thing — id ticket-12 — session "12-In-Development" — branch t12-first-thing')
      expect(launch.prompt).toContain("SELECT number, id, lane_id, json_extract(agent_run_json, '\\''$.laneId'\\'')")
      expect(launch.prompt).toContain('Headless run: there are no tabs.')
      expect(launch.prompt).toContain('$.status')
      expect(launch.prompt).toMatchSnapshot()
    })

    it('tells the headless ticket agent to wait for the orchestrator with tool calls', () => {
      expect(headlessEntries[0].sessionName).toBe('12-In-Development')
      expect(headlessEntries[0].prompt).toContain('Never end your turn to wait.')
      expect(headlessEntries[0].prompt).toMatchSnapshot()
    })

    it('keeps a non-blocking prompt for when the orchestrator fails to start', () => {
      const fallbackPrompt = headlessEntries[0].orchestratorFailedPrompt
      expect(fallbackPrompt).toContain(ORCHESTRATOR_FAILED_INSTRUCTION)
      expect(fallbackPrompt).not.toContain(orchestratorName)
      expect(fallbackPrompt).not.toContain('Never end your turn to wait.')
    })
  })

  describe('buildOrchestratorLaunch', () => {
    it('names the orchestrator session exactly as its ticket agents address it (#234)', () => {
      const launchContext = { ...context('ghostty'), projectPath: '/code/app' }
      const orchestratorName = orchestratorSessionName(DEFAULT_AGENT, inDev, launchContext.projectPath)
      const runEntries = [ticket(12, 'First thing')].map((entry) =>
        buildAutoRunLaunch(entry, inDev, DEFAULT_AGENT, { orchestratorName }, true)
      )
      const launch = buildOrchestratorLaunch(inDev, runEntries, DEFAULT_AGENT, launchContext)
      expect(launch.command).toContain(`--name '${orchestratorName}'`)
      expect(runEntries[0].launch.command).toContain(`Your orchestrator is "${orchestratorName}"`)
    })

    it('names no orchestrator when its agent cannot take a session name (#234)', () => {
      const codex = availableAgents({}).find((agent) => agent.id === 'codex')!
      const orchestratorName = orchestratorSessionName(codex, inDev, '/code/app')
      const ticketLaunch = buildAutoRunLaunch(ticket(12, 'First thing'), inDev, DEFAULT_AGENT, { orchestratorName }, true)
      expect(orchestratorName).toBeUndefined()
      expect(ticketLaunch.launch.command).toContain('No orchestrator is watching this ticket')
    })

    it('sends an orchestrator for a one-ticket run', () => {
      const oneTicket = entries.slice(0, 1)
      const launch = buildOrchestratorLaunch(inDev, oneTicket, DEFAULT_AGENT, context('ghostty'))
      expect(launch.command).toContain('#12 First thing')
      expect(launch.command).not.toContain('#13 Second thing')
    })

    it('sends a waiting orchestrator when the lane never polls', () => {
      const neverPolls = { ...inDev, orchestratorPollActive: false, orchestratorPollMinutes: 1 }
      const launch = buildOrchestratorLaunch(neverPolls, entries, DEFAULT_AGENT, context('ghostty'))
      expect(launch.title).toBe("AUTORUN-ORCHESTRATOR-IN-DEVELOPMENT · it's-mine#177f3d")
      expect(launch.command).toContain('do not poll, sleep, loop or schedule wake-ups')
      expect(launch.command).toContain('only when a message from a ticket agent arrives')
      expect(launch.command).not.toContain('sleep 60')
      expect(launch.command).not.toContain('every 1 minutes')
    })

    it("runs the run's agent with the prompt single-quoted, under the lane's orchestrator title", () => {
      const launch = buildOrchestratorLaunch(inDev, entries, DEFAULT_AGENT, context('ghostty'))
      expect(launch.title).toBe("AUTORUN-ORCHESTRATOR-IN-DEVELOPMENT · it's-mine#177f3d")
      expect(launch.command.startsWith("claude --name 'AUTORUN-ORCHESTRATOR-IN-DEVELOPMENT · it'\\''s-mine#177f3d' '")).toBe(true)
      expect(launch.command).toContain("it'\\''s-mine")
    })
  })

  describe('ticketMachinesHost', () => {
    it('names each machine once, this Mac included, and nothing when all are local', () => {
      expect(ticketMachinesHost([undefined, ''])).toBeUndefined()
      expect(ticketMachinesHost(['box', undefined, 'box'])).toBe('box, this Mac')
    })
  })

  describe('steppedOrchestratorPoll', () => {
    const off = { ...inDev, orchestratorPollActive: false, orchestratorPollMinutes: 7 }

    it('turns an off lane on at 1 minute, and cannot step below off', () => {
      expect(steppedOrchestratorPoll(off, 1)).toEqual({ orchestratorPollActive: true, orchestratorPollMinutes: 1 })
      expect(steppedOrchestratorPoll(off, -1)).toBeUndefined()
    })

    it('turns the lane off when stepping down from 1, leaving minutes alone', () => {
      const oneMinute = { ...inDev, orchestratorPollActive: true, orchestratorPollMinutes: 1 }
      expect(steppedOrchestratorPoll(oneMinute, -1)).toEqual({ orchestratorPollActive: false })
    })

    it('steps whole minutes by one', () => {
      const fiveMinutes = { ...inDev, orchestratorPollMinutes: 5 }
      expect(steppedOrchestratorPoll(fiveMinutes, -1)).toEqual({ orchestratorPollMinutes: 4 })
      expect(steppedOrchestratorPoll(fiveMinutes, 1)).toEqual({ orchestratorPollMinutes: 6 })
    })

    it('steps a corrupted stored value from the default', () => {
      for (const badMinutes of [0, 1.5]) {
        const corrupted = { ...inDev, orchestratorPollMinutes: badMinutes }
        expect(steppedOrchestratorPoll(corrupted, 1)).toEqual({ orchestratorPollMinutes: 3 })
      }
    })
  })

  describe('machine placement', () => {
    const placements: { name: string; placement: MachinePlacement; facts: string[] }[] = [
      {
        name: 'local orchestrator, remote tickets',
        placement: { ticketHost: 'vps' },
        facts: ['Orchestrator machine: this Mac', 'Ticket agents machine: vps', "Ticket DB (sqlite at the app's path): reachable", 'Ticket agents can message you: no', 'Tab list/close in Ghostty: reachable', 'Ticket agents can write the ticket DB: no']
      },
      {
        name: 'remote orchestrator, local tickets',
        placement: { orchestratorHost: 'vps' },
        facts: ['Orchestrator machine: vps', 'Ticket agents machine: this Mac', "Ticket DB (sqlite at the app's path): not reachable from vps", 'Ticket agents can message you: no', 'Tab list/close in Ghostty: not reachable from vps', 'Ticket agents can write the ticket DB: yes']
      },
      {
        name: 'orchestrator and tickets on the same remote',
        placement: { orchestratorHost: 'vps', ticketHost: 'vps' },
        facts: ['Orchestrator machine: vps', 'Ticket agents machine: vps', "Ticket DB (sqlite at the app's path): not reachable from vps", 'Ticket agents can message you: yes', 'Tab list/close in Ghostty: not reachable from vps', 'Ticket agents can write the ticket DB: no']
      },
      {
        name: 'orchestrator and tickets on two remotes',
        placement: { orchestratorHost: 'box-a', ticketHost: 'box-b' },
        facts: ['Orchestrator machine: box-a', 'Ticket agents machine: box-b', "Ticket DB (sqlite at the app's path): not reachable from box-a", 'Ticket agents can message you: no', 'Tab list/close in Ghostty: not reachable from box-a', 'Ticket agents can write the ticket DB: no']
      }
    ]
    const placedContext = (placement?: MachinePlacement) => ({ ...context('ghostty', 'Ghostty'), placement })

    it('keeps the built-in Local + Local prompt byte-identical', () => {
      const unplaced = orchestratorPrompt(inDev, entries, context('ghostty', 'Ghostty'))
      expect(orchestratorPrompt(inDev, entries, placedContext({}))).toBe(unplaced)
      expect(orchestratorPrompt(inDev, entries, placedContext({ orchestratorHost: '', ticketHost: '' }))).toBe(unplaced)
      expect(unplaced).not.toContain('Orchestrator machine:')
    })

    it('fills {{machine}} with the Local + Local facts when a saved prompt asks for it', () => {
      const savedLane = { ...inDev, currentAgentOrchestratorPrompt: 'Watch {{tickets}} {{ticket_numbers}}\n{{machine}}' }
      const prompt = orchestratorPrompt(savedLane, entries, placedContext())
      expect(prompt).toContain('Orchestrator machine: this Mac\nTicket agents machine: this Mac')
      expect(prompt).toContain('Ticket agents can message you: yes')
    })

    it('leaves a saved prompt without {{machine}} untouched on Local + Local', () => {
      const savedLane = { ...inDev, currentAgentOrchestratorPrompt: 'Watch {{tickets}} {{ticket_numbers}}' }
      expect(orchestratorPrompt(savedLane, entries, placedContext())).not.toContain('machine:')
    })

    for (const { name, placement, facts } of placements) {
      describe(name, () => {
        const builtInPrompt = orchestratorPrompt(inDev, entries, placedContext(placement))

        it('states exactly these facts, with no instructions', () => {
          const factLines = placementFacts(placement, 'Ghostty').split('\n')
          expect(factLines).toEqual(facts)
        })

        it('appends the facts to the app default, which has no {{machine}}', () => {
          expect(savedPromptIn(builtInPrompt).startsWith('- You are the Auto Run orchestrator')).toBe(true)
          expect(withoutAppSections(builtInPrompt).endsWith(`\n\n${facts.join('\n')}`)).toBe(true)
        })

        it('swaps the ticket query and tab recipes for not-reachable facts only when the orchestrator is remote', () => {
          if (placement.orchestratorHost) {
            expect(builtInPrompt).toContain(`Ticket state: not reachable from ${placement.orchestratorHost}`)
            expect(builtInPrompt).toContain(`Tabs open in Ghostty on the user's Mac: not reachable from ${placement.orchestratorHost}`)
            expect(builtInPrompt).not.toContain('sqlite3 -readonly')
            expect(builtInPrompt).not.toContain('osascript')
          } else {
            expect(builtInPrompt).toContain('sqlite3 -readonly')
            expect(builtInPrompt).toContain('osascript')
          }
          expect(builtInPrompt).toContain('gh pr list --head <branch>')
        })

        it('fills {{machine}} in place in a saved prompt', () => {
          const savedLane = { ...inDev, currentAgentOrchestratorPrompt: 'Top\n{{machine}}\nWatch {{tickets}} {{ticket_numbers}}' }
          const prompt = orchestratorPrompt(savedLane, entries, placedContext(placement))
          expect(savedPromptIn(prompt).startsWith(`Top\n${facts.join('\n')}\nWatch `)).toBe(true)
        })

        it('appends the facts to a saved prompt without {{machine}}, before the lane file context', () => {
          const savedLane = { ...inDev, currentAgentOrchestratorPrompt: 'Watch {{tickets}} ({{ticket_numbers}}) in {{lane_name}}' }
          const additionalContext = { filePath: 'lanes/in-dev.orchestrator.md', content: 'Lane notes' }
          const prompt = orchestratorPrompt(savedLane, entries, { ...placedContext(placement), additionalContext })
          const factsAt = prompt.indexOf(facts.join('\n'))
          expect(factsAt).toBeGreaterThan(prompt.indexOf('in In Development'))
          expect(factsAt).toBeLessThan(prompt.indexOf('Lane notes'))
          expect(prompt).not.toMatch(/\{\{\w+\}\}/)
        })

        it("never hands a remote orchestrator this Mac's database path in a saved prompt", () => {
          const savedLane = { ...inDev, currentAgentOrchestratorPrompt: 'sqlite3 -readonly {{database_path}} {{ticket_numbers}}' }
          const prompt = orchestratorPrompt(savedLane, entries, placedContext(placement))
          const quotedDatabasePath = quotedTrackerDatabasePath()
          if (placement.orchestratorHost) {
            expect(prompt).toContain(`sqlite3 -readonly <ticket DB not reachable from ${placement.orchestratorHost}>`)
            expect(prompt).not.toContain(quotedDatabasePath)
          } else {
            expect(prompt).toContain(quotedDatabasePath)
          }
        })
      })
    }
  })
})
