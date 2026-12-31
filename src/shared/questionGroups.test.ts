import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { askerTab } from './openSessions'
import { leadOrchestratorTabTitle, orchestratorTabTitle } from './orchestrator'
import type { ProjectBoard } from './board'
import { groupQuestions, openQuestionCount, questionOutcome, type Question } from './questions'
import { relativeAge } from './relativeAge'

const PATH = '/code/app'
const question = (fields: Partial<Question>): Question => ({
  id: 'q',
  projectPath: PATH,
  asker: 'ticket-agent',
  question: 'Why?',
  outlivesLane: false,
  state: 'open',
  askedAt: '2026-12-30T10:00:00.000Z',
  ...fields
})
const idsOf = (questions: Question[]) => questions.map(({ id }) => id)

describe('groupQuestions (#402)', () => {
  const newOpen = question({ id: 'new-open', askedAt: '2026-12-30T11:00:00.000Z' })
  const oldOpen = question({ id: 'old-open' })
  const lateAnswer = question({ id: 'late-answer', state: 'answered', answer: 'a', answeredAt: '2026-12-30T13:00:00.000Z' })
  const earlyAnswer = question({ id: 'early-answer', state: 'answered', answer: 'a', answeredAt: '2026-12-30T12:00:00.000Z' })
  const delivered = question({ id: 'delivered', state: 'answered', answer: 'a', answeredAt: '2026-12-30T12:00:00.000Z', deliveredAt: '2026-12-30T12:30:00.000Z' })
  const over = question({ id: 'over', askedAt: '2026-12-30T10:30:00.000Z', state: 'over', overReason: 'moved', ticketNumber: 7, endedAt: '2026-12-30T12:45:00.000Z' })
  const withdrawn = question({ id: 'withdrawn', state: 'withdrawn', endedAt: '2026-12-30T12:15:00.000Z' })
  const all = [newOpen, lateAnswer, over, oldOpen, delivered, withdrawn, earlyAnswer]

  it('puts waiting questions oldest first and ended ones newest first', () => {
    const groups = groupQuestions(all, () => false)
    expect(idsOf(groups.open)).toEqual(['old-open', 'new-open'])
    expect(idsOf(groups.undelivered)).toEqual(['early-answer', 'late-answer'])
    expect(idsOf(groups.ended)).toEqual(['over', 'delivered', 'withdrawn'])
  })

  it('keeps a held question under Open without counting it', () => {
    const groups = groupQuestions(all, ({ id }) => id === 'over')
    expect(idsOf(groups.open)).toEqual(['old-open', 'over', 'new-open'])
    expect(idsOf(groups.ended)).not.toContain('over')
    expect(openQuestionCount(all)).toBe(2)
  })

  it('says how a question ended', () => {
    expect([delivered, over, { ...over, overReason: 'deleted' as const }, withdrawn].map(questionOutcome)).toEqual([
      'Delivered',
      'Over: #7 moved on',
      'Over: #7 was deleted',
      'Withdrawn by the agent'
    ])
  })
})

describe('relativeAge', () => {
  const now = new Date(2026, 11, 30, 12, 0)
  beforeEach(() => vi.useFakeTimers({ now }))
  afterEach(() => vi.useRealTimers())

  it.each([
    [new Date(2026, 11, 30, 12, 1), 'just now'],
    [new Date(2026, 11, 30, 11, 59), '1 min ago'],
    [new Date(2026, 11, 30, 11, 0), '1 h ago'],
    [new Date(2026, 11, 29, 11, 0), 'yesterday']
  ])('shows %s as %s', (at, shown) => {
    expect(relativeAge(at.toISOString(), now.getTime())).toBe(shown)
  })

  it('shows a date once it is older than yesterday, with the year only when it differs', () => {
    expect(relativeAge(new Date(2026, 11, 28).toISOString(), now.getTime())).not.toContain('2026')
    expect(relativeAge(new Date(2025, 11, 28).toISOString(), now.getTime())).toContain('2025')
  })
})

describe('askerTab (#402)', () => {
  const lane = { id: 'dev', name: 'In Development', agentPrompt: '', agentFilePath: '' }
  const run = { mode: 'terminal', terminalId: 'ghostty', tabTitle: '7-Dev', sessionId: 's1' }
  const boardWith = (agentRun: object) =>
    ({ lanes: [lane], tickets: [{ id: 't7', number: 7, laneId: 'dev', agentRun }] }) as unknown as ProjectBoard
  const fromTicket = question({ ticketId: 't7', ticketNumber: 7, laneId: 'dev', sessionId: 's1' })

  it("finds the ticket agent's tab only while its latest run is the session that asked", () => {
    expect(askerTab(boardWith(run), fromTicket, [])).toEqual({ terminalId: 'ghostty', title: '7-Dev' })
    expect(askerTab(boardWith({ ...run, sessionId: 's2' }), fromTicket, [])).toBeUndefined()
    expect(askerTab(boardWith({ ...run, sessionId: undefined }), { ...fromTicket, sessionId: undefined }, [])).toBeUndefined()
  })

  it('offers no tab for headless, remote and deleted-ticket sessions', () => {
    expect(askerTab(boardWith({ ...run, mode: 'headless' }), fromTicket, [])).toBeUndefined()
    expect(askerTab(boardWith({ ...run, host: 'mini' }), fromTicket, [])).toBeUndefined()
    expect(askerTab(boardWith(run), { ...fromTicket, ticketId: 'gone' }, [])).toBeUndefined()
  })

  it('finds orchestrators by the title of an open tab', () => {
    const laneTab = { terminalId: 'ghostty', title: orchestratorTabTitle(lane, PATH) }
    const leadTab = { terminalId: 'iterm2', title: leadOrchestratorTabTitle(PATH) }
    const fromLane = question({ asker: 'lane-orchestrator', laneId: 'dev' })
    expect(askerTab(boardWith(run), fromLane, [leadTab, laneTab])).toEqual(laneTab)
    expect(askerTab(boardWith(run), question({ asker: 'lead' }), [laneTab, leadTab])).toEqual(leadTab)
    expect(askerTab(boardWith(run), fromLane, [])).toBeUndefined()
    expect(askerTab(boardWith(run), { ...fromLane, laneId: 'gone' }, [laneTab])).toBeUndefined()
  })
})
