// @vitest-environment happy-dom
import { createSSRApp, defineComponent, h, ref } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { flushPromises, mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'

import { heldSaves } from './heldSaves.testHelper'
import PromptRulesEditor from './PromptRulesEditor.vue'
import PromptViewToggle from './PromptViewToggle.vue'

const renderEditor = (prompt: string, globalRules: string[] = []) => {
  const app = createSSRApp({ render: () => h(PromptRulesEditor, { prompt, label: 'Agent prompt', globalRules }) })
  return renderToString(app)
}

const renderToggle = (view: 'text' | 'rules') => {
  const app = createSSRApp({ render: () => h(PromptViewToggle, { modelValue: view, label: 'Agent prompt' }) })
  return renderToString(app)
}

const saveGlobalRulesMock = () => vi.fn(async (_rules: string[]) => {})

describe('PromptRulesEditor', () => {
  it('renders one reorderable, deletable row per rule', async () => {
    const html = await renderEditor('- first\n- second\n  indented detail')

    expect(html).toContain('aria-label="Agent prompt rule 1"')
    expect(html).toContain('aria-label="Agent prompt rule 2"')
    expect(html).toContain('second\n  indented detail')
    expect(html).toContain('aria-label="Reorder rule 2"')
    expect(html).toContain('aria-label="Delete rule 2"')
    expect(html).toContain('+ Add rule')
    expect(html).not.toContain('No rules yet')
  })

  it('lists global rules first with a pressed globe, then lane rules with an unpressed one', async () => {
    const html = await renderEditor('- lane rule', ['global rule'])

    expect(html.indexOf('global rule')).toBeLessThan(html.indexOf('lane rule'))
    expect(html).toContain('Global · all lanes')
    expect(html).toContain('This lane')
    expect(html).toMatch(/aria-pressed="true"[^>]*aria-label="Make rule 1 lane-only"/)
    expect(html).toMatch(/aria-pressed="false"[^>]*aria-label="Make rule 2 global"/)
  })

  it('shows no group labels without global rules', async () => {
    const html = await renderEditor('- lane rule')

    expect(html).not.toContain('This lane')
    expect(html).toContain('aria-label="Make rule 1 global"')
  })

  it('locks the lane rules and leaves global rule text editable', async () => {
    const saveGlobalRules = saveGlobalRulesMock()
    const props = { prompt: '- lane rule', label: 'Agent prompt', globalRules: ['global rule'], lockedReason: 'Dev is locked', saveGlobalRules }
    const editor = mount(PromptRulesEditor, { props })
    const isDisabled = (label: string) => editor.get(`[aria-label="${label}"]`).attributes('disabled') !== undefined
    const [globalText, laneText] = editor.findAll('textarea')

    expect(globalText.element.readOnly).toBe(false)
    expect(laneText.element.readOnly).toBe(true)
    expect(laneText.attributes('title')).toBe('Dev is locked')
    expect(['Delete rule 1', 'Delete rule 2', 'Reorder rule 2', 'Make rule 1 lane-only', 'Make rule 2 global'].map(isDisabled))
      .toEqual([false, true, true, true, true])
    expect(editor.get('.graph-rule-add').attributes('disabled')).toBeDefined()

    await globalText.setValue('new global')
    expect(saveGlobalRules.mock.calls).toEqual([[['new global']]])
    expect(editor.emitted('save')).toBeUndefined()
  })

  it('says so when the prompt has no rules', async () => {
    const html = await renderEditor('   ')

    expect(html).toContain('No rules yet')
    expect(html).not.toContain('Reorder rule')
  })
})

describe('PromptRulesEditor global rules', () => {
  const mountEditor = () => {
    const saveGlobalRules = saveGlobalRulesMock()
    const editor = mount(PromptRulesEditor, { props: { prompt: '- lane rule', label: 'Agent prompt', globalRules: ['global rule'], saveGlobalRules } })
    return { editor, saveGlobalRules }
  }

  it('moves a lane rule into the global list when its globe is pressed', async () => {
    const { editor, saveGlobalRules } = mountEditor()
    await editor.get('[aria-label="Make rule 2 global"]').trigger('click')
    expect(editor.emitted('save')).toEqual([['']])
    expect(saveGlobalRules.mock.calls).toEqual([[['global rule', 'lane rule']]])
    expect(editor.emitted('ruleScopeMoved')).toHaveLength(1)
  })

  it('moves a global rule into this lane when its globe is released', async () => {
    const { editor, saveGlobalRules } = mountEditor()
    await editor.get('[aria-label="Make rule 1 lane-only"]').trigger('click')
    expect(editor.emitted('save')).toEqual([['- global rule\n- lane rule']])
    expect(saveGlobalRules.mock.calls).toEqual([[[]]])
    expect(editor.emitted('ruleScopeMoved')).toHaveLength(1)
  })

  it('saves a global rule still being typed when the editor closes', async () => {
    const saveGlobalRules = saveGlobalRulesMock()
    const editor = mount(PromptRulesEditor, {
      props: { prompt: '- lane rule', label: 'Agent prompt', globalRules: ['global rule'], saveGlobalRules }
    })
    const globalRuleField = editor.get<HTMLTextAreaElement>('[aria-label="Agent prompt rule 1"]')
    globalRuleField.element.value = 'global rule, edited'
    await globalRuleField.trigger('input')
    expect(editor.emitted('draft')).toBeUndefined()
    editor.unmount()
    expect(saveGlobalRules.mock.calls).toEqual([[['global rule, edited']]])
  })

  it('keeps a global edit when another global change follows before props refresh', async () => {
    const saveGlobalRules = saveGlobalRulesMock()
    const editor = mount(PromptRulesEditor, { props: { prompt: '', label: 'Agent prompt', globalRules: ['A', 'B'], saveGlobalRules } })
    const firstRuleField = editor.get<HTMLTextAreaElement>('[aria-label="Agent prompt rule 1"]')
    firstRuleField.element.value = 'A2'
    await firstRuleField.trigger('change')
    await editor.get('[aria-label="Delete rule 2"]').trigger('click')
    expect(saveGlobalRules.mock.calls).toEqual([[['A2', 'B']], [['A2']]])
  })

  it('drops a typed-then-reverted global edit instead of overwriting later changes on close', async () => {
    const saveGlobalRules = saveGlobalRulesMock()
    const editor = mount(PromptRulesEditor, {
      props: { prompt: '- lane rule', label: 'Agent prompt', globalRules: ['global rule'], saveGlobalRules }
    })
    const globalRuleField = editor.get<HTMLTextAreaElement>('[aria-label="Agent prompt rule 1"]')
    globalRuleField.element.value = 'global rule'
    await globalRuleField.trigger('input')
    await editor.get('[aria-label="Make rule 2 global"]').trigger('click')
    editor.unmount()
    expect(saveGlobalRules.mock.calls).toEqual([[['global rule', 'lane rule']]])
  })
})

describe('PromptRulesEditor overlapping and failed global saves (#369)', () => {
  const openEditor = () => {
    const storedRules = ref(['A', 'B', 'C'])
    const saveGlobalRules = vi.fn(async (rules: string[]) => { storedRules.value = rules })
    const parent = mount(defineComponent(() => () =>
      h(PromptRulesEditor, { prompt: '', label: 'Agent prompt', globalRules: storedRules.value, saveGlobalRules })
    ))
    const ruleField = (index: number) => parent.get<HTMLTextAreaElement>(`[aria-label="Agent prompt rule ${index}"]`)
    const typeRule = async (index: number, text: string) => {
      ruleField(index).element.value = text
      await ruleField(index).trigger('input')
    }
    const deleteFirstRule = () => parent.get('[aria-label="Delete rule 1"]').trigger('click')
    const shownRules = () => parent.findAll<HTMLTextAreaElement>('textarea').map((field) => field.element.value)
    return { parent, storedRules, saveGlobalRules, ruleField, typeRule, deleteFirstRule, shownRules }
  }

  it('keeps a second delete while the first save lands', async () => {
    const { saveGlobalRules, deleteFirstRule, shownRules, storedRules } = openEditor()
    const saves = heldSaves(saveGlobalRules, 2)
    await deleteFirstRule()
    await deleteFirstRule()

    await saves[0].land()
    expect(shownRules()).toEqual(['C'])
    await saves[1].land()
    expect(shownRules()).toEqual(['C'])
    expect(storedRules.value).toEqual(['C'])
  })

  it('keeps a rule being typed when an earlier delete lands', async () => {
    const { saveGlobalRules, deleteFirstRule, typeRule, ruleField, shownRules, storedRules } = openEditor()
    const saves = heldSaves(saveGlobalRules, 1)
    await deleteFirstRule()
    await typeRule(1, 'B2')

    await saves[0].land()
    expect(shownRules()).toEqual(['B2', 'C'])

    await ruleField(1).trigger('change')
    await flushPromises()
    expect(storedRules.value).toEqual(['B2', 'C'])
  })

  it('shows the stored rules again when a save fails', async () => {
    const { saveGlobalRules, deleteFirstRule, shownRules } = openEditor()
    const saves = heldSaves(saveGlobalRules, 1)
    await deleteFirstRule()
    expect(shownRules()).toEqual(['B', 'C'])

    await saves[0].fail()
    expect(shownRules()).toEqual(['A', 'B', 'C'])
  })

  it('keeps a rule being typed when an earlier delete fails, and sends the delete again with it', async () => {
    const { saveGlobalRules, deleteFirstRule, typeRule, ruleField, shownRules, storedRules } = openEditor()
    const saves = heldSaves(saveGlobalRules, 1)
    await deleteFirstRule()
    await typeRule(1, 'B2')

    await saves[0].fail()
    expect(shownRules()).toEqual(['B2', 'C'])

    await ruleField(1).trigger('change')
    await flushPromises()
    expect(storedRules.value).toEqual(['B2', 'C'])
  })

  it('shows the stored rules on leaving the field when typing is undone after a failed delete', async () => {
    const { saveGlobalRules, deleteFirstRule, typeRule, ruleField, shownRules } = openEditor()
    const saves = heldSaves(saveGlobalRules, 1)
    await deleteFirstRule()
    await typeRule(1, 'B2')
    await saves[0].fail()
    await typeRule(1, 'B')
    expect(shownRules()).toEqual(['B', 'C'])

    await ruleField(1).trigger('focusout')
    expect(shownRules()).toEqual(['A', 'B', 'C'])
    expect(saveGlobalRules).toHaveBeenCalledTimes(1)
  })

  it('drops a typed edit when the list changes elsewhere', async () => {
    const { parent, saveGlobalRules, typeRule, shownRules, storedRules } = openEditor()
    await typeRule(2, 'B2')
    storedRules.value = ['New', 'A', 'B', 'C']
    await flushPromises()
    expect(shownRules()).toEqual(['New', 'A', 'B', 'C'])

    parent.unmount()
    expect(saveGlobalRules).not.toHaveBeenCalled()
  })
})

describe('PromptRulesEditor dragging a rule', () => {
  const dragRule = async (from: number, to: number) => {
    const saveGlobalRules = saveGlobalRulesMock()
    const editor = mount(PromptRulesEditor, { props: { prompt: '- A\n- B\n- C', label: 'Agent prompt', globalRules: ['G'], saveGlobalRules } })
    await editor.get(`[aria-label="Reorder rule ${from}"]`).trigger('dragstart')
    const target = editor.findAll('.graph-rule')[to - 1]
    await target.trigger('dragover')
    const dropClasses = target.classes().filter((name) => name.startsWith('drop-'))
    await target.trigger('drop')
    return { editor, dropClasses, saveGlobalRules }
  }

  it.each([
    [2, 4, 'drop-after', '- B\n- C\n- A'],
    [4, 2, 'drop-before', '- C\n- A\n- B']
  ])('moves rule %i to the place of rule %i', async (from, to, dropClass, prompt) => {
    const { editor, dropClasses } = await dragRule(from, to)
    expect(dropClasses).toEqual([dropClass])
    expect(editor.emitted('save')).toEqual([[prompt]])
  })

  it('does not move a lane rule among the global ones', async () => {
    const { editor, dropClasses, saveGlobalRules } = await dragRule(2, 1)
    expect(dropClasses).toEqual([])
    expect(editor.emitted('save')).toBeUndefined()
    expect(saveGlobalRules).not.toHaveBeenCalled()
  })
})

describe('PromptViewToggle', () => {
  it('marks only the current view as pressed', async () => {
    const html = await renderToggle('rules')

    const toggleButtonMatches = [...html.matchAll(/aria-pressed="(true|false)"[^>]*>(\w+)</g)]
    const pressedEntries = toggleButtonMatches.map(([, pressed, name]) => [name, pressed])
    const pressedByName = Object.fromEntries(pressedEntries)
    expect(pressedByName).toEqual({ Text: 'false', Rules: 'true' })
    expect(html).toContain('aria-label="Agent prompt view"')
  })
})
