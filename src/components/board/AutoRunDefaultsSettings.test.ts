// @vitest-environment happy-dom
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { computed, ref } from 'vue'
import { createDefaultBoardPreferences, type BoardPreferences, type BoardPreferencesUpdate } from '@/shared/projectTypes'
import AutoRunDefaultsSettings from './AutoRunDefaultsSettings.vue'

const preferences = ref<BoardPreferences>(createDefaultBoardPreferences())
const applyUpdate = (update: BoardPreferencesUpdate) => {
  preferences.value = update(preferences.value)
}
const savePreferences = vi.fn(applyUpdate)

vi.mock('./boardContext', () => ({
  useBoardContext: () => ({
    agents: computed(() => [
      { id: 'claude-code', name: 'Claude Code', command: 'claude', models: ['sonnet', 'opus'], modelArgs: ['--model'] },
      { id: 'codex', name: 'Codex', command: 'codex', models: ['gpt'], modelArgs: ['--model'] }
    ]),
    preferences,
    autoRunDefaults: computed(() => preferences.value.autoRunDefaults ?? {}),
    savePreferences: (update: BoardPreferencesUpdate) => savePreferences(update)
  })
}))

const columnHeadings = (wrapper: ReturnType<typeof mount>) =>
  wrapper.findAll('.auto-run-column > .eyebrow').map((heading) => heading.text())

const selectLabelled = (wrapper: ReturnType<typeof mount>, labelText: string, columnIndex = 0) => {
  const column = wrapper.findAll('.auto-run-column')[columnIndex]
  const label = column.findAll('label').find((candidate) => candidate.text().startsWith(labelText))!
  return label.find('select')
}

describe('AutoRunDefaultsSettings', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    preferences.value = createDefaultBoardPreferences()
    savePreferences.mockReset().mockImplementation(applyUpdate)
  })

  it('shows the ticket agent and orchestrator columns, the orchestrator still there when the shell is Headless', async () => {
    const wrapper = mount(AutoRunDefaultsSettings)
    expect(columnHeadings(wrapper)).toEqual(['Ticket agents', 'Orchestrator'])

    await selectLabelled(wrapper, 'Shell').setValue('headless')

    expect(preferences.value.autoRunDefaults).toEqual({ terminalId: 'headless' })
    expect(columnHeadings(wrapper)).toEqual(['Ticket agents', 'Orchestrator'])
  })

  it('offers an unset option on every control', () => {
    const wrapper = mount(AutoRunDefaultsSettings)
    const firstOptionTexts = wrapper.findAll('select').map((select) => select.find('option').text())
    expect(firstOptionTexts).toEqual(['App default', 'CLI default', 'This Mac', 'Open In terminal', 'Same as ticket agent', 'Same as ticket model', 'This Mac'])
  })

  it("clears the agent's models when the agent changes, and clears a key set back to unset", async () => {
    preferences.value = { ...preferences.value, autoRunDefaults: { agentId: 'claude-code', model: 'opus', orchestratorModel: 'sonnet' } }
    const wrapper = mount(AutoRunDefaultsSettings)

    await selectLabelled(wrapper, 'Agent').setValue('codex')
    expect(preferences.value.autoRunDefaults).toEqual({ agentId: 'codex' })

    await selectLabelled(wrapper, 'Agent').setValue('')
    expect(preferences.value.autoRunDefaults).toEqual({})
  })

  it("clears only the orchestrator's model when the orchestrator agent changes", async () => {
    preferences.value = { ...preferences.value, autoRunDefaults: { agentId: 'claude-code', model: 'opus', orchestratorModel: 'sonnet' } }
    const wrapper = mount(AutoRunDefaultsSettings)
    await selectLabelled(wrapper, 'Agent', 1).setValue('codex')
    expect(preferences.value.autoRunDefaults).toEqual({ agentId: 'claude-code', model: 'opus', orchestratorAgentId: 'codex' })
  })

  it('keeps both of two picks made before the first is saved (#377)', async () => {
    const queuedUpdates: BoardPreferencesUpdate[] = []
    savePreferences.mockImplementation((update) => void queuedUpdates.push(update))
    const wrapper = mount(AutoRunDefaultsSettings)

    await selectLabelled(wrapper, 'Shell').setValue('headless')
    await selectLabelled(wrapper, 'Agent', 1).setValue('codex')
    queuedUpdates.forEach(applyUpdate)

    expect(preferences.value.autoRunDefaults).toEqual({ terminalId: 'headless', orchestratorAgentId: 'codex' })
  })
})
