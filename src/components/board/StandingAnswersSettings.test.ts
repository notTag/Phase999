// @vitest-environment happy-dom
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import { heldSaves } from '@/components/heldSaves.testHelper'
import StandingAnswersSettings from './StandingAnswersSettings.vue'

const openBoardPath = ref('/code/app')
const answersByPath = ref<Record<string, string[]>>({})
const setStandingAnswers = vi.fn(async (projectPath: string, answers: string[]) => {
  answersByPath.value = { ...answersByPath.value, [projectPath]: answers }
})

vi.mock('./boardContext', () => ({
  useBoardContext: () => ({
    projectPath: openBoardPath,
    store: { board: (projectPath: string) => ({ standingAnswers: answersByPath.value[projectPath] }), setStandingAnswers }
  })
}))

let wrapper: VueWrapper

const typeInto = async (label: string, text: string, commitEvent?: string) => {
  const field = wrapper.get<HTMLTextAreaElement>(`textarea[aria-label="${label}"]`)
  field.element.value = text
  await field.trigger('input')
  if (commitEvent) await field.trigger(commitEvent)
}
const shownAnswers = () => wrapper.findAll<HTMLTextAreaElement>('textarea').map((field) => field.element.value)
const startAdding = () => wrapper.get('.graph-rule-add').trigger('click')

describe('StandingAnswersSettings (#356)', () => {
  beforeEach(() => {
    openBoardPath.value = '/code/app'
    answersByPath.value = { '/code/app': ['A: yes', 'B: no'] }
    setStandingAnswers.mockClear()
    wrapper = mount(StandingAnswersSettings)
  })

  afterEach(() => wrapper.unmount())

  it('adds, edits, reorders and deletes answers', async () => {
    await startAdding()
    expect(wrapper.get('[aria-label="New standing answer"]').attributes('placeholder')).toContain('Delete merged local branches')
    await typeInto('New standing answer', 'C: yes', 'blur')
    await typeInto('Standing answer 1', 'A: never', 'change')
    await wrapper.get('[aria-label="Reorder answer 3"]').trigger('keydown', { key: 'ArrowUp' })
    await wrapper.get('[aria-label="Delete answer 3"]').trigger('click')

    expect(answersByPath.value['/code/app']).toEqual(['A: never', 'C: yes'])
  })

  it('keeps a pasted multi-line answer as one answer', async () => {
    await startAdding()
    await typeInto('New standing answer', 'C\n- D: yes', 'blur')

    expect(answersByPath.value['/code/app']).toEqual(['A: yes', 'B: no', 'C - D: yes'])
  })

  it('says agents ask each time when the list is empty, and never saves the placeholder', async () => {
    answersByPath.value = {}
    await wrapper.vm.$nextTick()
    expect(wrapper.text()).toContain('No standing answers yet. Agents ask you each time.')

    await startAdding()
    await wrapper.get('[aria-label="New standing answer"]').trigger('blur')
    wrapper.unmount()

    expect(setStandingAnswers).not.toHaveBeenCalled()
  })

  it('saves an answer still being typed to the board it was typed on', async () => {
    await typeInto('Standing answer 2', 'B: yes')
    openBoardPath.value = '/code/other'
    wrapper.unmount()

    expect(setStandingAnswers.mock.calls).toEqual([['/code/app', ['A: yes', 'B: yes']]])
  })

  it('shows the stored answers again when a save fails', async () => {
    setStandingAnswers.mockImplementationOnce(async () => {})
    await wrapper.get('[aria-label="Delete answer 1"]').trigger('click')
    await flushPromises()

    expect(shownAnswers()).toEqual(['A: yes', 'B: no'])
  })

  it('keeps a deleted answer gone while an earlier save lands', async () => {
    answersByPath.value = { '/code/app': ['A: yes', 'B: no', 'C: yes', 'D: yes'] }
    await flushPromises()
    const landings: (() => void)[] = []
    const saveWhenLanded = async (projectPath: string, answers: string[]) => {
      await new Promise<void>((resolve) => landings.push(resolve))
      answersByPath.value = { [projectPath]: answers }
    }
    setStandingAnswers.mockImplementationOnce(saveWhenLanded).mockImplementationOnce(saveWhenLanded)

    await wrapper.get('[aria-label="Delete answer 1"]').trigger('click')
    await wrapper.get('[aria-label="Delete answer 1"]').trigger('click')
    landings[0]()
    await flushPromises()
    expect(shownAnswers()).toEqual(['C: yes', 'D: yes'])

    landings[1]()
    await flushPromises()
    expect(shownAnswers()).toEqual(['C: yes', 'D: yes'])
  })

  it('keeps an answer being typed when an earlier delete fails, and sends the delete again with it', async () => {
    const saves = heldSaves(setStandingAnswers, 1)
    await wrapper.get('[aria-label="Delete answer 1"]').trigger('click')
    await typeInto('Standing answer 1', 'B: yes')

    await saves[0].fail()
    expect(shownAnswers()).toEqual(['B: yes'])

    await wrapper.get('textarea[aria-label="Standing answer 1"]').trigger('change')
    await flushPromises()
    expect(answersByPath.value['/code/app']).toEqual(['B: yes'])
  })
})
