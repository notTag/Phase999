// @vitest-environment happy-dom
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { computed, nextTick, ref } from 'vue'
import { heldSaves } from '@/components/heldSaves.testHelper'
import { leadPromptView } from '@/modalWidth'
import { DEFAULT_AGENT, DEFAULT_LEAD_ORCHESTRATOR_PROMPT } from '@/shared/projectTypes'
import LeadOrchestratorSettings from './LeadOrchestratorSettings.vue'

const PROJECT_PATH = '/code/app'
const OTHER_PATH = '/code/other'
const openBoardPath = ref(PROJECT_PATH)
const board = ref({ leadOrchestratorPrompt: '- Saved.' })
const setLeadOrchestratorPrompt = vi.fn(async (_projectPath: string, prompt: string) => {
  board.value = { leadOrchestratorPrompt: prompt }
})

vi.mock('./boardContext', () => ({
  useBoardContext: () => ({
    board,
    projectPath: openBoardPath,
    agents: computed(() => [DEFAULT_AGENT]),
    autoRunDefaults: computed(() => ({})),
    store: { board: () => board.value, setLeadOrchestratorPrompt, headlessOrchestratorRun: () => undefined }
  })
}))

let wrapper: VueWrapper

const EXISTING_RULE = 'textarea[aria-label="Lead orchestrator prompt rule 1"]'
const NEW_RULE = 'textarea[aria-label="New Lead orchestrator prompt rule"]'

const inputInto = async (selector: string, keystrokes: string[]) => {
  for (const text of keystrokes) {
    const input = wrapper.find<HTMLTextAreaElement>(selector)
    input.element.value = text
    await input.trigger('input')
  }
}

beforeEach(() => {
  openBoardPath.value = PROJECT_PATH
  board.value = { leadOrchestratorPrompt: '- Saved.' }
  setLeadOrchestratorPrompt.mockClear()
})

afterEach(() => {
  wrapper.unmount()
  leadPromptView.value = 'text'
})

describe('LeadOrchestratorSettings (#254)', () => {
  it('saves a Text-view edit when Settings closes with the textarea still focused', async () => {
    wrapper = mount(LeadOrchestratorSettings)
    await inputInto('textarea', ['- Edited.'])

    wrapper.unmount()

    expect(setLeadOrchestratorPrompt).toHaveBeenCalledWith(PROJECT_PATH, '- Edited.')
  })
})

describe('LeadOrchestratorSettings Rules view (#305)', () => {
  beforeEach(() => {
    leadPromptView.value = 'rules'
    wrapper = mount(LeadOrchestratorSettings, { attachTo: document.body })
  })

  it('keeps the same focused input while a rule is typed', async () => {
    const ruleInput = wrapper.find<HTMLTextAreaElement>(EXISTING_RULE).element
    ruleInput.focus()

    await inputInto(EXISTING_RULE, ['Saved.a', 'Saved.ab', 'Saved.abc'])

    expect(wrapper.find(EXISTING_RULE).element).toBe(ruleInput)
    expect(document.activeElement).toBe(ruleInput)
    expect(ruleInput.value).toBe('Saved.abc')
    expect(setLeadOrchestratorPrompt).not.toHaveBeenCalled()
  })

  it('adds exactly one rule for one typed rule', async () => {
    await wrapper.find('.graph-rule-add').trigger('click')
    const newRuleInput = wrapper.find(NEW_RULE).element
    await inputInto(NEW_RULE, ['a', 'ab', 'abc'])
    expect(document.activeElement).toBe(newRuleInput)

    await wrapper.find(NEW_RULE).trigger('blur')

    expect(board.value.leadOrchestratorPrompt).toBe('- Saved.\n- abc')
  })

  it('saves an unsaved rule edit on unmount', async () => {
    await inputInto(EXISTING_RULE, ['E', 'Edited.'])

    wrapper.unmount()

    expect(board.value.leadOrchestratorPrompt).toBe('- Edited.')
  })

  it('saves an unsaved new rule once on unmount', async () => {
    await wrapper.find('.graph-rule-add').trigger('click')
    await inputInto(NEW_RULE, ['a', 'ab', 'abc'])

    wrapper.unmount()

    expect(board.value.leadOrchestratorPrompt).toBe('- Saved.\n- abc')
  })

  it('saves an unsaved rule edit and shows it when switching to Text', async () => {
    await inputInto(EXISTING_RULE, ['Edited.'])

    const textButton = wrapper.findAll('button').find(button => button.text() === 'Text')
    await textButton!.trigger('click')

    expect(board.value.leadOrchestratorPrompt).toBe('- Edited.')
    expect(wrapper.find<HTMLTextAreaElement>('textarea.agent-prompt').element.value).toBe('- Edited.')
  })

  it('does not write an older draft after Reset to default', async () => {
    await inputInto(EXISTING_RULE, ['Edited.'])
    const resetButton = wrapper.findAll('button').find(button => button.text() === 'Reset to default')
    await resetButton!.trigger('click')

    wrapper.unmount()

    expect(setLeadOrchestratorPrompt.mock.calls).toEqual([[PROJECT_PATH, '']])
  })

  it('keeps a rule being typed while the previous save is still landing', async () => {
    const saves = heldSaves(setLeadOrchestratorPrompt, 1)
    await inputInto(EXISTING_RULE, ['Edited.'])
    await wrapper.find(EXISTING_RULE).trigger('change')
    await wrapper.find('.graph-rule-add').trigger('click')
    await inputInto(NEW_RULE, ['a', 'ab', 'abc'])
    await saves[0].land()
    expect(wrapper.find<HTMLTextAreaElement>(NEW_RULE).element.value).toBe('abc')

    wrapper.unmount()

    expect(board.value.leadOrchestratorPrompt).toBe('- Edited.\n- abc')
  })

  it('does not overwrite a prompt changed elsewhere with an older draft', async () => {
    await inputInto(EXISTING_RULE, ['Edited.'])
    board.value = { leadOrchestratorPrompt: '- Changed elsewhere.' }
    await nextTick()

    wrapper.unmount()

    expect(setLeadOrchestratorPrompt).not.toHaveBeenCalled()
  })
})

describe('LeadOrchestratorSettings overlapping and failed saves (#369)', () => {
  const shownRules = () => wrapper.findAll<HTMLTextAreaElement>('.graph-rule textarea').map((field) => field.element.value)
  const shownText = () => wrapper.get<HTMLTextAreaElement>('textarea.agent-prompt').element.value
  const deleteFirstRule = () => wrapper.get('[aria-label="Delete rule 1"]').trigger('click')
  const openWith = (view: 'text' | 'rules', prompt: string) => {
    leadPromptView.value = view
    board.value = { leadOrchestratorPrompt: prompt }
    wrapper = mount(LeadOrchestratorSettings, { attachTo: document.body })
  }

  it('keeps a second delete while the first save lands', async () => {
    openWith('rules', '- A\n- B\n- C')
    const saves = heldSaves(setLeadOrchestratorPrompt, 2)
    await deleteFirstRule()
    await deleteFirstRule()

    await saves[0].land()
    expect(shownRules()).toEqual(['C'])
    await saves[1].land()
    expect(shownRules()).toEqual(['C'])
    expect(board.value.leadOrchestratorPrompt).toBe('- C')
  })

  it('shows the stored rules again when a save fails', async () => {
    openWith('rules', '- A\n- B\n- C')
    const saves = heldSaves(setLeadOrchestratorPrompt, 1)
    await deleteFirstRule()
    expect(shownRules()).toEqual(['B', 'C'])

    await saves[0].fail()
    expect(shownRules()).toEqual(['A', 'B', 'C'])
  })

  it.each(['land', 'fail'] as const)('keeps newer Text-view typing when the earlier save %ss', async (outcome) => {
    openWith('text', '- A')
    const saves = heldSaves(setLeadOrchestratorPrompt, 1)
    await inputInto('textarea.agent-prompt', ['- A1'])
    await wrapper.get('textarea.agent-prompt').trigger('blur')
    await inputInto('textarea.agent-prompt', ['- A12'])

    await saves[0][outcome]()
    expect(shownText()).toBe('- A12')

    await wrapper.get('textarea.agent-prompt').trigger('blur')
    await flushPromises()
    expect(board.value.leadOrchestratorPrompt).toBe('- A12')
  })

  it('stores the original text when an edit is undone before its save lands', async () => {
    openWith('text', '- A')
    const saves = heldSaves(setLeadOrchestratorPrompt, 2)
    for (const text of ['- B', '- A']) {
      await inputInto('textarea.agent-prompt', [text])
      await wrapper.get('textarea.agent-prompt').trigger('blur')
    }

    await saves[0].land()
    expect(shownText()).toBe('- A')
    await saves[1].land()
    expect(shownText()).toBe('- A')
    expect(board.value.leadOrchestratorPrompt).toBe('- A')
  })

  it('keeps a rule being typed when an earlier delete fails, and sends the delete again with it', async () => {
    openWith('rules', '- A\n- B\n- C')
    const saves = heldSaves(setLeadOrchestratorPrompt, 1)
    await deleteFirstRule()
    await inputInto(EXISTING_RULE, ['B2'])

    await saves[0].fail()
    expect(shownRules()).toEqual(['B2', 'C'])

    await wrapper.get(EXISTING_RULE).trigger('change')
    await flushPromises()
    expect(board.value.leadOrchestratorPrompt).toBe('- B2\n- C')
  })

  it('does not rewrite a prompt with headings when typing in a rule is undone', async () => {
    openWith('rules', 'Intro\n\n- A')
    await inputInto(EXISTING_RULE, ['Intro!', 'Intro'])
    await wrapper.get(EXISTING_RULE).trigger('focusout')

    expect(setLeadOrchestratorPrompt).not.toHaveBeenCalled()
  })

  it('keeps the default shown when it is reset while a save is pending', async () => {
    openWith('text', '- A')
    const saves = heldSaves(setLeadOrchestratorPrompt, 2)
    await inputInto('textarea.agent-prompt', ['- B'])
    await wrapper.get('textarea.agent-prompt').trigger('blur')
    const resetButton = wrapper.findAll('button').find((button) => button.text() === 'Reset to default')
    await resetButton!.trigger('click')

    await saves[0].land()
    expect(shownText()).toBe(DEFAULT_LEAD_ORCHESTRATOR_PROMPT)
    await saves[1].land()
    expect(shownText()).toBe(DEFAULT_LEAD_ORCHESTRATOR_PROMPT)
    expect(board.value.leadOrchestratorPrompt).toBe('')
  })

  it('saves typed text to the board it was typed on', async () => {
    openWith('text', '- A')
    await inputInto('textarea.agent-prompt', ['- B'])
    openBoardPath.value = OTHER_PATH
    wrapper.unmount()

    expect(setLeadOrchestratorPrompt.mock.calls).toEqual([[PROJECT_PATH, '- B']])
  })
})
