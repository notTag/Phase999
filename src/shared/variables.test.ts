import { describe, expect, it } from 'vitest'
import {
  type BoardVariable,
  type LaneMarkdownContext,
  type OrchestratorPromptContext,
  type SwimLane,
  type Ticket,
  type TicketPromptContext,
  agentPromptTokenHelp,
  boardVariablesHelp,
  createDefaultBoard,
  leadOrchestratorPrompt,
  orchestratorPrompt,
  orchestratorPromptContext,
  ORCHESTRATOR_PROMPT_TOKENS,
  ticketAgentPrompt,
  validVariables,
  variableProblem
} from './projectTypes'

const variables: BoardVariable[] = [
  { key: 'A', value: 'Apple' },
  { key: 'nested', value: '{{A}} {{next_lane}}' }
]

const ticket = (overrides: Partial<Ticket> = {}): Ticket => ({
  id: 't1',
  laneId: 'dev',
  number: 397,
  title: 'Title {{A}}',
  description: 'Description {{a}} {{next_lane}} {{unknown}}',
  createdAt: '2026-12-29T00:00:00.000Z',
  ...overrides
})

const lane = (overrides: Partial<SwimLane> = {}): SwimLane => ({
  id: 'dev',
  name: 'Dev {{A}}',
  agentPrompt: 'Prompt {{A}} {{next_lane}}',
  agentFilePath: '',
  nextLaneId: 'done',
  ...overrides
})

const doneLane = lane({ id: 'done', name: 'Done', agentPrompt: '', nextLaneId: undefined })
const markdownFile: LaneMarkdownContext = { filePath: '/code/app/Prompt.md', content: 'File {{A}}' }

const ticketContext: TicketPromptContext = {
  lanes: [lane(), doneLane],
  globalAgentRules: ['Global {{A}}'],
  standingAnswers: ['Answer {{A}} {{next_lane}}'],
  agentFileContext: markdownFile,
  variables
}

const orchestratorContext = (contextVariables: BoardVariable[] | undefined = variables): OrchestratorPromptContext => {
  const board = {
    ...createDefaultBoard(),
    globalOrchestratorRules: ['Global {{A}}'],
    standingAnswers: ['Answer {{A}} {{lane_name}}'],
    variables: contextVariables
  }
  const context = orchestratorPromptContext(board, '/code/app', { id: 'ghostty', label: 'Ghostty' }, 'Prompt {{A}} {{lane_id}}\n{{tickets}}')
  return { ...context, additionalContext: markdownFile }
}

const launchedEntry = { ticket: ticket(), launch: { number: 397, title: '397-Dev', branchName: 't397', command: '' } }

describe('variable problems (#397)', () => {
  const saved = [{ key: 'reviewer', value: 'Sam' }]

  it.each([
    [{ key: ' ', value: 'x' }, 'key', 'Not saved: enter a key.'],
    [{ key: 'staging-url', value: 'x' }, 'key', 'Not saved: use only letters (A-Z), digits and underscores in the key.'],
    [{ key: 'é', value: 'x' }, 'key', 'Not saved: use only letters (A-Z), digits and underscores in the key.'],
    [{ key: 'Reviewer', value: 'x' }, 'key', 'Not saved: this board already has the key reviewer. Case is ignored.'],
    [{ key: 'Next_Lane', value: 'x' }, 'key', 'Not saved: the app already uses the name next_lane. Pick another key.'],
    [{ key: 'Notes_Folder', value: 'x' }, 'key', 'Not saved: the app already uses the name notes_folder. Pick another key.'],
    [{ key: 'A', value: ' \n ' }, 'value', 'Not saved: enter a value.'],
    [{ key: '', value: '' }, 'key', 'Not saved: enter a key.']
  ])('refuses %j', (variable, field, message) => {
    expect(variableProblem(variable, saved)).toEqual({ field, message })
  })

  it('refuses every built-in name', () => {
    const builtInNames = Object.values(ORCHESTRATOR_PROMPT_TOKENS).map((token) => token.replace(/[{}]/g, ''))
    for (const key of builtInNames) expect(variableProblem({ key, value: 'x' }, [])?.message).toContain('the app already uses the name')
  })

  it('keeps clean one-line variables and throws on a refused one', () => {
    expect(validVariables([{ key: ' A_1 ', value: ' one \r\n two ' }])).toEqual([{ key: 'A_1', value: 'one two' }])
    expect(() => validVariables([...saved, { key: 'REVIEWER', value: 'Alex' }])).toThrow('already has the key reviewer')
  })
})

describe('variables in ticket agent prompts (#397)', () => {
  it('fill the prompt, global rules, lane file, description and standing answers', () => {
    const prompt = ticketAgentPrompt(ticket(), lane(), ticketContext)
    expect(prompt).toContain('Prompt Apple Done')
    expect(prompt).toContain('- Global Apple')
    expect(prompt).toContain('File Apple')
    expect(prompt).toContain('Description Apple {{next_lane}} {{unknown}}')
    expect(prompt).toContain('- Answer Apple {{next_lane}}')
  })

  it('fill Next Lane rules but not the lane names beside them', () => {
    const nextLaneRules = [{ rule: 'it needs {{A}} {{next_lane}}', laneId: 'dev2' }]
    const namedLane = lane({ id: 'dev2', name: 'Two {{A}}' })
    const prompt = ticketAgentPrompt(ticket(), lane({ nextLaneRules }), { ...ticketContext, lanes: [lane(), doneLane, namedLane] })
    expect(prompt).toContain('If it needs Apple {{next_lane}} → move to Two {{A}} (dev2)')
  })

  it('leave the title and lane name as typed', () => {
    const prompt = ticketAgentPrompt(ticket(), lane(), ticketContext)
    expect(prompt).toContain('Ticket #397: Title {{A}}')
    expect(prompt).toContain('Status: Dev {{A}}')
  })

  it('insert a value as is', () => {
    const prompt = ticketAgentPrompt(ticket({ description: '{{nested}}' }), lane({ agentPrompt: 'Run {{NESTED}}' }), ticketContext)
    expect(prompt).toContain('Run {{A}} {{next_lane}}')
    expect(prompt).toContain('\n\n{{A}} {{next_lane}}\n\n')
  })

  it('never override a built-in token, nor break one with a similar key', () => {
    const clashing = [{ key: 'next_lane', value: 'Hijacked' }, { key: 'nextLane', value: 'Mine' }]
    const prompt = ticketAgentPrompt(ticket(), lane({ agentPrompt: '{{next_lane}} {{nextLane}}' }), { ...ticketContext, variables: clashing })
    expect(prompt).toContain('Done Mine')
  })

  it('change nothing when the board has none', () => {
    const { variables: _none, ...plainContext } = ticketContext
    const plainPrompt = ticketAgentPrompt(ticket(), lane(), plainContext)
    expect(ticketAgentPrompt(ticket(), lane(), { ...plainContext, variables: [] })).toBe(plainPrompt)
    expect(plainPrompt).toContain('Prompt {{A}} Done')
  })

  it('fill headless and remote prompts the same way', () => {
    const headless = ticketAgentPrompt(ticket(), lane(), { ...ticketContext, headlessSessionName: '397-Dev', orchestratorName: 'Lane' })
    const remote = ticketAgentPrompt(ticket(), lane(), { ...ticketContext, remoteHost: 'build-box' })
    for (const prompt of [headless, remote]) expect(prompt).toContain('Description Apple')
  })
})

describe('variables in orchestrator prompts (#397)', () => {
  it('fill the lane orchestrator prompt, rules, file and standing answers, not ticket titles', () => {
    const prompt = orchestratorPrompt(lane(), [launchedEntry], orchestratorContext())
    expect(prompt).toContain('Prompt Apple dev')
    expect(prompt).toContain('- Global Apple')
    expect(prompt).toContain('File Apple')
    expect(prompt).toContain('- Answer Apple {{lane_name}}')
    expect(prompt).toContain('#397 Title {{A}}')
  })

  it('fill the Lead prompt, its file and standing answers, not built-in tokens or lane names', () => {
    const context = { ...orchestratorContext(), lanes: [lane()] }
    const prompt = leadOrchestratorPrompt(context, { leadOrchestratorPrompt: 'Lead {{A}} {{lane_name}}' })
    expect(prompt).toContain('Lead Apple {{lane_name}}')
    expect(prompt).toContain('File Apple')
    expect(prompt).toContain('- Answer Apple {{lane_name}}')
    expect(prompt).toContain('dev — Dev {{A}}')
  })

  it('change nothing when the board has none', () => {
    const withNone = orchestratorContext([])
    const withoutField = { ...withNone, variables: undefined }
    expect(orchestratorPrompt(lane(), [launchedEntry], withNone)).toBe(orchestratorPrompt(lane(), [launchedEntry], withoutField))
    expect(leadOrchestratorPrompt(withNone, {})).toBe(leadOrchestratorPrompt(withoutField, {}))
  })
})

it("lists the board's variables after the built-in ones, or nothing (#397)", () => {
  expect(boardVariablesHelp([])).toBe('')
  expect(boardVariablesHelp(undefined)).toBe('')
  expect(agentPromptTokenHelp() + boardVariablesHelp([{ key: 'A', value: 'Apple' }])).toMatch(/automatically\.\n\nThis board's variables:\n\{\{A\}\}: Apple$/)
})
