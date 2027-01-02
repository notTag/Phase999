// @vitest-environment happy-dom
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, computed } from 'vue'
import { phase999Api } from '@/services/phase999Api'
import { leadOrchestratorTabTitle, type Question } from '@/shared/projectTypes'
import { useProjectsStore } from '@/stores/projects'
import { PROJECT_PATH, stateWithTicketIn } from '@/stores/projectsStoreHarness'
import { useQuestionsStore } from '@/stores/questions'
import QuestionsModal from './QuestionsModal.vue'
import { useBoardQuestions } from './useBoardQuestions'

vi.mock('vue-router', () => ({
  useRoute: () => ({ params: { projectPath: encodeURIComponent('/code/app') }, query: {} }),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() })
}))

const TRICKY_ANSWER = '  "quoted" $(whoami) `ls`\n\n  <b>two</b> \n'
let stored: Question[]
const storedQuestion = (id: string) => stored.find((question) => question.id === id)!
const change = (id: string, patch: Partial<Question>) => {
  stored = stored.map((question) => (question.id === id ? { ...question, ...patch } : question))
}
const ask = (id: string, fields: Partial<Question> = {}): Question => ({
  id,
  projectPath: PROJECT_PATH,
  asker: 'lead',
  question: `Question ${id}?`,
  outlivesLane: false,
  state: 'open',
  askedAt: `2026-12-30T10:00:0${id.length}.000Z`,
  ...fields
})
const answerInStore = async (id: string, answer: string) => {
  const changed = storedQuestion(id).state === 'open'
  if (changed) change(id, { state: 'answered', answer, answeredAt: '2026-12-30T11:00:00.000Z' })
  return { changed, question: storedQuestion(id) }
}

let modal: VueWrapper
const show = async () => {
  await useQuestionsStore().load(PROJECT_PATH)
  modal = mount(QuestionsModal, { attachTo: document.body })
  await flushPromises()
}
const card = (id: string) => modal.get(`[data-question-id="${id}"]`)
const field = (id: string) => card(id).get('textarea')
const cardButton = (id: string, label: string) => card(id).findAll('button').find((button) => button.text() === label)
const sections = () => modal.findAll('.open-tab-list').map((section) => section.get('h3').text())
const type = async (id: string, text: string) => {
  ;(field(id).element as HTMLTextAreaElement).focus()
  await field(id).setValue(text)
}
const send = async (id: string) => {
  await field(id).trigger('keydown', { key: 'Enter', metaKey: true })
  await flushPromises()
}

beforeEach(() => {
  setActivePinia(createPinia())
  const projects = useProjectsStore()
  projects.loaded = true
  projects.state = stateWithTicketIn('dev')
  stored = [ask('a'), ask('bb'), ask('ccc')]
  vi.spyOn(phase999Api, 'canFocusTerminalTab').mockReturnValue(false)
  vi.spyOn(phase999Api, 'listQuestions').mockImplementation(async () => stored)
  vi.spyOn(phase999Api, 'answerQuestion').mockImplementation(answerInStore)
  vi.spyOn(phase999Api, 'reopenQuestion').mockImplementation(async (id) => {
    change(id, { state: 'open', overReason: undefined, endedAt: undefined })
    return { changed: true, question: storedQuestion(id) }
  })
})

afterEach(() => {
  modal?.unmount()
  vi.restoreAllMocks()
})

describe('QuestionsModal (#402)', () => {
  it('sends the text exactly as typed, then moves focus to the next card', async () => {
    await show()
    await type('a', TRICKY_ANSWER)
    await send('a')
    expect(phase999Api.answerQuestion).toHaveBeenCalledWith('a', TRICKY_ANSWER)
    expect(sections()).toEqual(['Open2', 'Not delivered yet1'])
    expect(modal.get('[role="status"]').text()).toBe('Answer saved. Waiting for the agent to confirm it.')
    expect(document.activeElement).toBe(card('bb').element)
  })

  it('leaves focus alone when the user already types another answer', async () => {
    await show()
    await type('a', 'Yes')
    void field('a').trigger('keydown', { key: 'Enter', metaKey: true })
    ;(field('ccc').element as HTMLTextAreaElement).focus()
    await flushPromises()
    expect(document.activeElement).toBe(field('ccc').element)
  })

  it.each([
    ['a plain Enter', { key: 'Enter' }],
    ['a held key', { key: 'Enter', metaKey: true, repeat: true }],
    ['Enter while composing', { key: 'Enter', metaKey: true, isComposing: true }]
  ])('does not send on %s', async (_case, init) => {
    await show()
    await type('a', 'Yes')
    field('a').element.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, ...init }))
    await flushPromises()
    expect(phase999Api.answerQuestion).not.toHaveBeenCalled()
  })

  it('does not send blank text, or the same answer twice', async () => {
    await show()
    await type('a', ' \n ')
    await send('a')
    expect(phase999Api.answerQuestion).not.toHaveBeenCalled()
    await type('a', 'Yes')
    void field('a').trigger('keydown', { key: 'Enter', ctrlKey: true })
    await send('a')
    expect(phase999Api.answerQuestion).toHaveBeenCalledTimes(1)
  })

  it('shows the answer that counts when someone was first, and keeps the text', async () => {
    await show()
    await type('a', 'Mine')
    await answerInStore('a', 'Theirs')
    await send('a')
    expect(card('a').text()).toContain("Already answered. Your answer wasn't sent.")
    expect(card('a').text()).toContain('The answer that countsTheirs')
    expect((field('a').element as HTMLTextAreaElement).value).toBe('Mine')
    expect(field('a').attributes('readonly')).toBeDefined()
    expect(sections()[0]).toBe('Open2')
    expect(document.activeElement).toBe(field('a').element)
    modal.unmount()
    await show()
    expect(sections()).toEqual(['Open2', 'Not delivered yet1'])
    expect(cardButton('a', 'Copy your text')).toBeDefined()
  })

  it('treats its own answer as sent when the first try had been saved', async () => {
    await show()
    await type('a', 'Yes')
    vi.mocked(phase999Api.answerQuestion).mockImplementationOnce(async (id, answer) => {
      await answerInStore(id, answer)
      throw new Error('Request timed out.')
    })
    await send('a')
    expect(card('a').get('[role="alert"]').text()).toBe(
      "Couldn't save the answer: Request timed out. Your text is still here. Try Send again."
    )
    await send('a')
    expect(card('a').text()).not.toContain('Already answered')
    expect(sections()).toEqual(['Open2', 'Not delivered yet1'])
  })

  it('tells the user when the question was over, and reopens it with their text', async () => {
    await show()
    await type('a', 'Mine')
    change('a', { state: 'over', overReason: 'moved', ticketNumber: 7, endedAt: '2026-12-30T11:00:00.000Z' })
    await send('a')
    expect(card('a').text()).toContain("Over: #7 moved on. Your answer wasn't sent.")
    await cardButton('a', 'Reopen')!.trigger('click')
    await flushPromises()
    expect((field('a').element as HTMLTextAreaElement).value).toBe('Mine')
    expect(field('a').attributes('readonly')).toBeUndefined()
    expect(document.activeElement).toBe(card('a').element)
  })

  it('waits with outside changes while an answer is typed, then catches up', async () => {
    const questions = useQuestionsStore()
    questions.shownProjectPath = PROJECT_PATH
    await show()
    await type('bb', 'Half a thou')
    change('a', { state: 'withdrawn', endedAt: '2026-12-30T11:00:00.000Z' })
    await questions.reloadShown()
    await flushPromises()
    expect(sections()).toEqual(['Open3'])
    ;(card('bb').element as HTMLElement).focus()
    await card('bb').trigger('keyup', { key: 'Tab' })
    await flushPromises()
    expect(sections()).toEqual(['Open2', 'Ended1'])
    expect((field('bb').element as HTMLTextAreaElement).value).toBe('Half a thou')
  })

  it('catches up when the view closes while an answer is typed', async () => {
    const questions = useQuestionsStore()
    questions.shownProjectPath = PROJECT_PATH
    await show()
    await type('bb', 'Half a thou')
    change('a', { state: 'withdrawn', endedAt: '2026-12-30T11:00:00.000Z' })
    await questions.reloadShown()
    expect(questions.questionsByProject[PROJECT_PATH][0].state).toBe('open')
    modal.unmount()
    await flushPromises()
    expect(questions.questionsByProject[PROJECT_PATH][0].state).toBe('withdrawn')
  })

  it('does not offer to reopen a question whose ticket was deleted', async () => {
    const over = { asker: 'ticket-agent', state: 'over', overReason: 'moved', endedAt: '2026-12-30T11:00:00.000Z' } as const
    const [{ id: ticketId, number: ticketNumber }] = useProjectsStore().board(PROJECT_PATH).tickets
    stored = [ask('a', { ...over, ticketId: 'gone', ticketNumber: 99 }), ask('bb', { ...over, ticketId, ticketNumber })]
    await show()
    const endedList = modal.get('.questions-ended')
    ;(endedList.element as HTMLDetailsElement).open = true
    await endedList.trigger('toggle')
    expect(cardButton('a', 'Reopen')).toBeUndefined()
    expect(cardButton('bb', 'Reopen')).toBeDefined()
  })

  it('keeps Go to tab when an older tab lookup finishes last', async () => {
    vi.mocked(phase999Api.canFocusTerminalTab).mockReturnValue(true)
    const laneId = useProjectsStore().board(PROJECT_PATH).lanes[0].id
    const finishFirstLookup: (() => void)[] = []
    vi.spyOn(phase999Api, 'terminalTabsAlive').mockImplementation(async (_terminalId, titles) => {
      if (titles.length === 1) await new Promise<void>((resolve) => finishFirstLookup.push(resolve))
      return titles.map(() => 'alive')
    })
    await show()
    stored = [...stored, ask('dddd', { asker: 'lane-orchestrator', laneId })]
    await useQuestionsStore().load(PROJECT_PATH)
    await flushPromises()
    expect(cardButton('dddd', 'Go to tab')).toBeDefined()
    finishFirstLookup.forEach((finish) => finish())
    await flushPromises()
    expect(cardButton('dddd', 'Go to tab')).toBeDefined()
  })

  it('keeps unsent text when the view closes', async () => {
    await show()
    await type('a', 'Later')
    modal.unmount()
    await show()
    expect((field('a').element as HTMLTextAreaElement).value).toBe('Later')
  })

  it('shows a deleted ticket and lane without a link, and text without markup', async () => {
    stored = [ask('a', { asker: 'ticket-agent', ticketId: 'gone', ticketNumber: 99, laneId: 'gone', question: '<b>Bold</b>' })]
    await show()
    expect(card('a').text()).toContain('#99 (deleted)')
    expect(card('a').text()).toContain('Ticket agent · asked in a deleted lane')
    expect(card('a').find('button.question-ticket').exists()).toBe(false)
    expect(card('a').find('b').exists()).toBe(false)
  })

  it('names the No Workflow lane for a question asked from it (#482)', async () => {
    stored = [ask('a', { asker: 'ticket-agent', laneId: 'no-workflow' })]
    await show()
    expect(card('a').text()).toContain('No Workflow')
    expect(card('a').text()).not.toContain('deleted lane')
  })

  it('goes to the tab of the Lead that asked, and says on that question when it is gone', async () => {
    vi.mocked(phase999Api.canFocusTerminalTab).mockReturnValue(true)
    vi.spyOn(phase999Api, 'terminalTabsAlive').mockImplementation(async (terminalId, titles) =>
      titles.map(() => (terminalId === 'ghostty' ? 'alive' : 'gone'))
    )
    const focusTab = vi.spyOn(phase999Api, 'focusTerminalTab').mockResolvedValue('not-found')
    vi.spyOn(useProjectsStore(), 'reconcileAgentRuns').mockResolvedValue(undefined)
    await show()
    await cardButton('bb', 'Go to tab')!.trigger('click')
    await flushPromises()
    expect(focusTab).toHaveBeenCalledWith('ghostty', leadOrchestratorTabTitle(PROJECT_PATH))
    expect(card('bb').get('[role="alert"]').text()).toBe('That tab is no longer open.')
    expect(card('a').find('[role="alert"]').exists()).toBe(false)
  })

  it('copies the answer exactly, or says that it could not', async () => {
    const writeText = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error('denied'))
    await answerInStore('a', TRICKY_ANSWER)
    await show()
    await cardButton('a', 'Copy')!.trigger('click')
    await flushPromises()
    expect(writeText).toHaveBeenCalledWith(TRICKY_ANSWER)
    await cardButton('a', 'Copied')!.trigger('click')
    await flushPromises()
    expect(card('a').text()).toContain("Couldn't copy. Select the text instead.")
  })

  it('shows a failed load instead of the empty text', async () => {
    vi.mocked(phase999Api.listQuestions).mockRejectedValueOnce(new Error('database is locked'))
    await show()
    expect(modal.text()).toContain("Couldn't load the questions: database is locked")
    expect(modal.text()).not.toContain('No open questions')
    await modal.findAll('button').find((button) => button.text() === 'Try again')!.trigger('click')
    await flushPromises()
    expect(sections()).toEqual(['Open3'])
  })
})

describe('the open question count (#402)', () => {
  it('follows a move made in the app, once the move is stored', async () => {
    const projects = useProjectsStore()
    let count = 0
    const Probe = defineComponent(() => {
      const board = computed(() => projects.board(PROJECT_PATH))
      const { openCount } = useBoardQuestions(computed(() => PROJECT_PATH), board)
      return () => h('p', (count = openCount.value))
    })
    modal = mount(Probe)
    await flushPromises()
    expect(count).toBe(3)

    let finishWrite = () => {}
    const writing = new Promise<void>((resolve) => (finishWrite = resolve))
    vi.spyOn(projects, 'pendingWritesSettled').mockReturnValue(writing)
    projects.state.boards![PROJECT_PATH].tickets[0].laneId = 'idea'
    await flushPromises()
    expect(phase999Api.listQuestions).toHaveBeenCalledTimes(1)
    change('a', { state: 'over', overReason: 'moved' })
    finishWrite()
    await flushPromises()
    expect(count).toBe(2)
  })

  it('reads again when a question changed while a read was under way', async () => {
    const questions = useQuestionsStore()
    let finishRead = (_questions: Question[]) => {}
    vi.mocked(phase999Api.listQuestions).mockReturnValueOnce(new Promise((resolve) => (finishRead = resolve)))
    const staleRead = stored
    const loading = questions.load(PROJECT_PATH)
    await answerInStore('a', 'Yes')
    void questions.load(PROJECT_PATH)
    finishRead(staleRead)
    await loading
    expect(questions.questionsByProject[PROJECT_PATH][0].state).toBe('answered')
  })
})
