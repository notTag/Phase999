// @vitest-environment happy-dom
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { computed } from 'vue'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createDefaultBoardPreferences, type BoardPreferencesUpdate } from '@/shared/projectTypes'
import { failEverySave } from '@/stores/failingSaves'
import { useProjectsStore } from '@/stores/projects'
import DisplaySettings from './DisplaySettings.vue'

const context = vi.hoisted(() => ({
  optionalChipLanes: [] as { id: string; name: string }[],
  filterControlShown: true,
  savePreferences: vi.fn<(update: BoardPreferencesUpdate) => Promise<boolean>>()
}))

const preferences = { ...createDefaultBoardPreferences(), cardFields: [], hiddenLaneModalFields: [], hiddenFilterControls: [] }
const savedPreferences = () => context.savePreferences.mock.calls.map(([update]) => update(preferences))

vi.mock('./boardContext', () => ({
  useBoardContext: () => ({
    laneColumns: computed(() => []),
    optionalChipLanes: computed(() => context.optionalChipLanes),
    preferences: computed(() => preferences),
    savePreferences: context.savePreferences,
    laneIsHidden: () => false,
    toggleLaneVisibility: vi.fn(),
    showsFilterControl: () => context.filterControlShown,
    laneTicketTotal: () => 0
  })
}))

const openStates = (wrapper: ReturnType<typeof mount>) =>
  wrapper.findAll('details').map((section) => (section.element as HTMLDetailsElement).open)

describe('DisplaySettings sections', () => {
  beforeEach(() => localStorage.clear())

  it('starts every section collapsed with nothing stored', () => {
    const wrapper = mount(DisplaySettings)

    expect(openStates(wrapper)).toEqual([false, false, false, false])
    expect(wrapper.findAll('select')).toHaveLength(0)
  })

  it('restores each section from its own stored state', () => {
    localStorage.setItem('display-settings-open:swimlane', '1')
    localStorage.setItem('display-settings-open:laneSettings', '1')

    const wrapper = mount(DisplaySettings)

    expect(openStates(wrapper)).toEqual([false, true, false, true])
  })

  it('stores a section state when it is toggled', async () => {
    const wrapper = mount(DisplaySettings)
    const ticketCard = wrapper.findAll('details')[2]

    ;(ticketCard.element as HTMLDetailsElement).open = true
    await ticketCard.trigger('toggle')
    expect(localStorage.getItem('display-settings-open:ticketCard')).toBe('1')

    ;(ticketCard.element as HTMLDetailsElement).open = false
    await ticketCard.trigger('toggle')
    expect(localStorage.getItem('display-settings-open:ticketCard')).toBe('0')
    expect(localStorage.getItem('display-settings-open:dashboard')).toBeNull()
  })
})

describe('Swim lane chips', () => {
  const chipList = (wrapper: ReturnType<typeof mount>) => wrapper.find('[aria-labelledby="lane-chips-heading"]')

  beforeEach(() => {
    context.savePreferences.mockClear()
    context.optionalChipLanes = [
      { id: 'idea', name: 'Idea' },
      { id: 'prd', name: 'PRD' }
    ]
  })

  it('lists the lanes in order, all unchecked', () => {
    const rows = chipList(mount(DisplaySettings)).findAll('li')
    const checkedStates = rows.map((row) => row.find('input').element.checked)

    expect(rows.map((row) => row.text())).toEqual(['Idea', 'PRD'])
    expect(checkedStates).toEqual([false, false])
  })

  it('saves the id of a checked lane', async () => {
    const prdCheckbox = chipList(mount(DisplaySettings)).findAll('input')[1]

    await prdCheckbox.trigger('change')

    expect(savedPreferences()).toEqual([expect.objectContaining({ laneFilterChipIds: ['prd'] })])
  })

  it('shows no heading or list without lanes', () => {
    context.optionalChipLanes = []
    const wrapper = mount(DisplaySettings)

    expect(chipList(wrapper).exists()).toBe(false)
    expect(wrapper.text()).not.toContain('Swim lane chips')
  })
})

describe('DisplaySettings checkboxes', () => {
  const checkboxLabelled = (wrapper: ReturnType<typeof mount>, sectionIndex: number, label: string) =>
    wrapper.findAll('details')[sectionIndex].findAll('label').find((candidate) => candidate.text() === label)!.get('input')

  beforeEach(() => {
    context.savePreferences.mockReset()
    context.filterControlShown = true
  })

  it.each([
    ['hidden', true, [['query']]],
    ['shown', false, undefined]
  ])('reports a filter control being %s without waiting for the save (#350)', async (_change, wasShown, reported) => {
    context.filterControlShown = wasShown
    context.savePreferences.mockReturnValue(new Promise(() => undefined))
    const wrapper = mount(DisplaySettings)
    await checkboxLabelled(wrapper, 0, 'Ticket filter box').trigger('change')
    expect(savedPreferences()).toEqual([expect.objectContaining({ hiddenFilterControls: ['query'] })])
    expect(wrapper.emitted('filterControlHidden')).toEqual(reported)
  })

  it('reports a hidden filter control once when every save fails (#350)', async () => {
    setActivePinia(createPinia())
    const store = useProjectsStore()
    context.savePreferences.mockImplementation((update: BoardPreferencesUpdate) => store.saveBoardPreferences('/project', update))
    const { expectTriedThriceAndLoggedOnce } = failEverySave()
    const wrapper = mount(DisplaySettings)
    await checkboxLabelled(wrapper, 0, 'Ticket filter box').trigger('change')
    await flushPromises()
    expect(wrapper.emitted('filterControlHidden')).toEqual([['query']])
    expectTriedThriceAndLoggedOnce()
  })

  it.each([
    ['ticket card', 2, 'Branch', { cardFields: ['branch'], hiddenLaneModalFields: [] }],
    ['lane settings', 3, 'Agent prompt', { cardFields: [], hiddenLaneModalFields: ['agentPrompt'] }]
  ])('saves a toggled %s field', async (_section, sectionIndex, label, saved) => {
    await checkboxLabelled(mount(DisplaySettings), sectionIndex, label).trigger('change')
    expect(savedPreferences()).toEqual([expect.objectContaining(saved)])
  })
})
