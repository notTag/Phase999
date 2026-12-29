import { describe, expect, it } from 'vitest'
import {
  laneSessions,
  orchestratorTabTitle,
  sessionTabTitles,
  ticketSessions,
  ticketTabTitle,
  type HeadlessOrchestratorRun,
  type ProjectBoard,
  type SwimLane,
  type Ticket,
  type TicketAgentRun
} from './projectTypes'

const PATH = '/code/app'
const lane = (id: string, name: string, extra: Partial<SwimLane> = {}): SwimLane => ({
  id,
  name,
  agentPrompt: '',
  agentFilePath: '',
  ...extra
})
const boardWith = (extra: Partial<ProjectBoard>): ProjectBoard => ({
  lanes: [lane('idea', 'Idea'), lane('prd', 'PRD'), lane('dev', 'Dev')],
  tickets: [],
  ...extra
})
const tabOf = (name: string, terminalId = 'ghostty') => ({ terminalId, title: orchestratorTabTitle({ name }, PATH) })
const headlessRun = (host?: string): HeadlessOrchestratorRun => ({
  agentId: 'claude-code',
  sessionName: 'lane',
  startedAt: '',
  at: '',
  status: 'running',
  output: '',
  host
})
const NO_RUNS = new Map<string, HeadlessOrchestratorRun>()

describe('laneSessions', () => {
  it('lists only active lanes, the furthest one first', () => {
    const sessions = laneSessions(boardWith({}), PATH, [tabOf('Idea'), tabOf('Dev')], NO_RUNS)
    expect(sessions.map(({ name }) => name)).toEqual(['Dev', 'Idea'])
  })

  it('shows one row per open title when two lanes share a name', () => {
    const board = boardWith({ lanes: [lane('one', 'Same'), lane('two', 'Same')] })
    expect(laneSessions(board, PATH, [tabOf('Same')], NO_RUNS)).toHaveLength(1)
  })

  it('takes the machine from the run when headless and from the lane when in a tab', () => {
    const board = boardWith({ lanes: [lane('idea', 'Idea', { orchestratorHost: 'box' }), lane('dev', 'Dev')] })
    const sessions = laneSessions(board, PATH, [tabOf('Idea')], new Map([['dev', headlessRun('mini')]]))
    expect(sessions).toMatchObject([
      { key: 'headless:dev', name: 'Dev', machineRef: 'mini' },
      { name: 'Idea', tab: tabOf('Idea'), machineRef: 'box' }
    ])
  })

  it('falls back to the default machine only for a lane without its own', () => {
    const board = boardWith({ lanes: [lane('idea', 'Idea', { orchestratorHost: 'local' }), lane('dev', 'Dev')] })
    const sessions = laneSessions(board, PATH, [tabOf('Idea'), tabOf('Dev')], NO_RUNS, 'mini')
    expect(sessions.map(({ name, machineRef }) => [name, machineRef])).toEqual([['Dev', 'mini'], ['Idea', undefined]])
  })

  it('includes lanes of other workflows after the active one', () => {
    const board = boardWith({
      activeWorkflowId: 'main',
      workflows: [
        { id: 'main', name: 'Main', lanes: [] },
        { id: 'ship', name: 'Ship', lanes: [{ id: 'qa', name: 'QA', orchestratorHost: 'box' }] }
      ]
    })
    const sessions = laneSessions(board, PATH, [tabOf('QA'), tabOf('Idea')], NO_RUNS)
    expect(sessions).toMatchObject([{ name: 'Idea' }, { name: 'QA', machineRef: 'box' }])
  })
})

describe('ticketSessions', () => {
  const terminalRun = (tabTitle: string | undefined, extra: Partial<TicketAgentRun> = {}): TicketAgentRun => ({
    at: '2026-01-01T00:00:00.000Z',
    laneId: 'idea',
    output: '',
    status: 'running',
    mode: 'terminal',
    terminalId: 'ghostty',
    tabTitle,
    ...extra
  })
  const ticket = (number: number, extra: Partial<Ticket>): Ticket => ({
    id: `t${number}`,
    number,
    laneId: 'dev',
    title: `Ticket ${number}`,
    description: '',
    createdAt: '2026-01-01T00:00:00.000Z',
    ...extra
  })
  const openTab = (title: string, terminalId = 'ghostty') => ({ terminalId, title })
  const enteredOn = (day: string, backfilled?: boolean) => [
    { laneId: 'idea', enteredAt: '2026-01-01T00:00:00.000Z', leftAt: `2026-02-${day}T00:00:00.000Z` },
    { laneId: 'dev', enteredAt: `2026-02-${day}T00:00:00.000Z`, backfilled }
  ]

  it('orders by the last lane move, ties by the highest number, without visits by updatedAt', () => {
    const tickets = [
      ticket(1, { agentRun: terminalRun('a'), laneVisits: enteredOn('01', true) }),
      ticket(2, { agentRun: terminalRun('b'), laneVisits: enteredOn('09') }),
      ticket(3, { agentRun: terminalRun('c'), laneVisits: enteredOn('09') }),
      ticket(4, { agentRun: terminalRun('d'), updatedAt: '2026-02-05T00:00:00.000Z' }),
      ticket(5, { agentRun: terminalRun('e') })
    ]
    const sessions = ticketSessions(boardWith({ tickets }), PATH, ['a', 'b', 'c', 'd', 'e'].map((title) => openTab(title)))
    expect(sessions.map(({ ticketNumber }) => ticketNumber)).toEqual([3, 2, 4, 1, 5])
  })

  it('lists a finished run whose tab is open, with its current lane and machine', () => {
    const tickets = [ticket(1, { agentRun: terminalRun('a', { status: 'succeeded', host: 'box' }) })]
    expect(ticketSessions(boardWith({ tickets }), PATH, [openTab('a')])).toMatchObject([
      { ticketNumber: 1, name: 'Ticket 1', laneName: 'Dev', machineRef: 'box', tab: openTab('a') }
    ])
  })

  it('leaves out a closed tab and the same title in another terminal', () => {
    const tickets = [ticket(1, { agentRun: terminalRun('a') }), ticket(2, { agentRun: terminalRun('b') })]
    expect(ticketSessions(boardWith({ tickets }), PATH, [openTab('b', 'iterm2')])).toEqual([])
  })

  it('lists headless runs only while they run', () => {
    const headless = (status: TicketAgentRun['status']) => terminalRun(undefined, { mode: 'headless', status })
    const tickets = [ticket(1, { agentRun: headless('running') }), ticket(2, { agentRun: headless('succeeded') })]
    const sessions = ticketSessions(boardWith({ tickets }), PATH, [])
    expect(sessions).toMatchObject([{ ticketNumber: 1, tab: undefined }])
  })

  it('finds a run from before titles were saved by the title it opened with', () => {
    const oldTicket = ticket(1, { agentRun: terminalRun(undefined) })
    const board = boardWith({ tickets: [oldTicket] })
    const title = ticketTabTitle(oldTicket, { id: 'idea', name: 'Idea' })
    expect(sessionTabTitles(board, PATH)).toContain(title)
    expect(ticketSessions(board, PATH, [openTab(title)])).toHaveLength(1)
  })
})
