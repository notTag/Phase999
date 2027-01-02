// @vitest-environment happy-dom
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { createDefaultBoardPreferences, type BoardPreferences, type BoardPreferencesUpdate } from '@/shared/preferences'
import { createSeedState } from '@/shared/projects'
import type { ProjectBoard, SwimLane, Ticket } from '@/shared/projectTypes'
import { failEverySave } from '@/stores/failingSaves'
import { useModelsStore } from '@/stores/models'
import { useProjectsStore } from '@/stores/projects'
import BoardFilters from './BoardFilters.vue'

const PROJECT_PATH = '/project'

vi.mock('vue-router', () => ({ useRoute: () => ({ params: { projectPath: '/project' } }) }))

const lane = (id: string, name: string) => ({ id, name, agentPrompt: '', agentFilePath: '' }) as SwimLane
const lanes = [lane('github-issues', 'GitHub Issues'), lane('idea', 'Idea'), lane('prd', 'PRD'), lane('qa', 'In QA')]
const ticketInPrd = { id: 'ticket-1', number: 1, title: 'One', laneId: 'prd', labels: [] } as unknown as Ticket

const mountFilters = (preferences: Partial<BoardPreferences>, options: { attachTo?: HTMLElement } = {}) => {
  const store = useProjectsStore()
  store.state = {
    ...createSeedState(),
    boards: { [PROJECT_PATH]: { lanes, tickets: [ticketInPrd] } as unknown as ProjectBoard },
    boardPreferences: { [PROJECT_PATH]: { ...createDefaultBoardPreferences(), ...preferences } }
  }
  vi.spyOn(store, 'saveBoardPreferences').mockImplementation(async (projectPath, update) => {
    const nextPreferences = update(store.boardPreferences(projectPath))
    store.state = { ...store.state, boardPreferences: { [projectPath]: nextPreferences } }
    return true
  })
  return mount(BoardFilters, {
    props: {
      shownLanes: lanes,
      activeFilterLaneIds: [],
      laneFilterNarrows: false,
      visibleTicketCount: 1,
      filtersActive: false,
      boardView: 'lanes',
      query: '',
      onlyMine: false,
      filterLaneIds: []
    },
    ...options
  })
}

const chips = (wrapper: ReturnType<typeof mountFilters>) =>
  wrapper.findAll('button.secondary').filter((button) => button.find('.lane-chip-name').exists())
const chipLabels = (wrapper: ReturnType<typeof mountFilters>) => chips(wrapper).map((chip) => chip.text())

describe('BoardFilters lane chips', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.spyOn(useModelsStore(), 'loadOnce').mockResolvedValue(undefined)
  })

  it('shows only No status and GitHub Issues by default', () => {
    expect(chipLabels(mountFilters({}))).toEqual(['No status (0)', 'GitHub Issues (0)'])
  })

  it('adds picked lanes in workflow order and skips unknown ids', () => {
    const wrapper = mountFilters({ laneFilterChipIds: ['qa', 'deleted-lane', 'prd'] })

    expect(chipLabels(wrapper)).toEqual(['No status (0)', 'GitHub Issues (0)', 'PRD (1)', 'In QA (0)'])
  })

  it('hides and shows the column of the clicked lane', async () => {
    const wrapper = mountFilters({ laneFilterChipIds: ['prd'] })
    const prdChip = chips(wrapper)[2]
    expect(prdChip.classes()).toContain('active')
    expect(prdChip.attributes('title')).toBe('Hide the PRD column')

    await prdChip.trigger('click')
    expect(useProjectsStore().boardPreferences(PROJECT_PATH).hiddenLaneIds).toEqual(['no-workflow', 'prd'])
    expect(prdChip.classes()).not.toContain('active')
    expect(prdChip.attributes('title')).toBe('Show the PRD column')

    await prdChip.trigger('click')
    expect(useProjectsStore().boardPreferences(PROJECT_PATH).hiddenLaneIds).toEqual(['no-workflow'])
  })

  it('keeps lane chips when the built-in chips are hidden', () => {
    const wrapper = mountFilters({
      laneFilterChipIds: ['prd'],
      hiddenFilterControls: ['noStatus', 'githubIssues']
    })

    expect(chipLabels(wrapper)).toEqual(['PRD (1)'])
  })
})

const mountAllShown = (preferences: Partial<BoardPreferences>, options: { attachTo?: HTMLElement } = {}) =>
  mountFilters({ hiddenFilterControls: [], ...preferences }, options)

const savedPreferences = () => useProjectsStore().boardPreferences(PROJECT_PATH)
const filterControl = (wrapper: ReturnType<typeof mountFilters>, key: string) => wrapper.get(`[data-filter-key="${key}"]`)
const menuText = (wrapper: ReturnType<typeof mountFilters>) => ({
  header: wrapper.get('[role="menu"] .context-menu-header').text(),
  items: wrapper.findAll('[role="menuitem"]').map((item) => item.text())
})

const openMenuOn = async (wrapper: ReturnType<typeof mountFilters>, key: string) => {
  await filterControl(wrapper, key).trigger('contextmenu', { clientX: 5, clientY: 5 })
  return menuText(wrapper)
}

const hideFromMenu = async (wrapper: ReturnType<typeof mountFilters>, key: string) => {
  await openMenuOn(wrapper, key)
  await wrapper.get('[role="menuitem"]').trigger('click')
  await flushPromises()
}

describe('BoardFilters right-click menu', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.spyOn(useModelsStore(), 'loadOnce').mockResolvedValue(undefined)
  })

  afterEach(() => {
    document.body.innerHTML = ''
  })

  it.each([
    ['query', 'Ticket filter box'],
    ['lanes', 'Swim lane filter'],
    ['mine', 'Assigned to me']
  ])('hides the %s control', async (control, label) => {
    const wrapper = mountAllShown({})

    expect(await openMenuOn(wrapper, control)).toEqual({ header: label, items: [`Hide ${label}`] })
    await hideFromMenu(wrapper, control)

    expect(savedPreferences().hiddenFilterControls).toEqual([control])
    expect(wrapper.find(`[data-filter-key="${control}"]`).exists()).toBe(false)
    expect(wrapper.emitted('filterControlHidden')).toEqual([[control]])
    expect(wrapper.find('[role="menu"]').exists()).toBe(false)
  })

  it.each([
    ['unassigned', 'noStatus', 'No status'],
    ['github-issues', 'githubIssues', 'GitHub Issues']
  ])('hides the built-in %s chip through its filter control', async (laneId, control, laneName) => {
    const wrapper = mountAllShown({})

    expect(await openMenuOn(wrapper, `chip:${laneId}`)).toEqual({ header: laneName, items: [`Hide ${laneName} chip`] })
    await hideFromMenu(wrapper, `chip:${laneId}`)

    expect(savedPreferences().hiddenFilterControls).toEqual([control])
    expect(savedPreferences().hiddenLaneIds).toEqual(['no-workflow'])
  })

  it('reports the hidden control once and keeps it shown when every save fails (#350)', async () => {
    const wrapper = mountAllShown({})
    vi.mocked(useProjectsStore().saveBoardPreferences).mockRestore()
    const { expectTriedThriceAndLoggedOnce } = failEverySave()

    await hideFromMenu(wrapper, 'mine')

    expect(wrapper.emitted('filterControlHidden')).toEqual([['mine']])
    expect(wrapper.find('[data-filter-key="mine"]').exists()).toBe(true)
    expectTriedThriceAndLoggedOnce()
  })

  it.each([
    ['filter control', 'mine', { hiddenFilterControls: ['mine'], laneFilterChipIds: ['prd'] }],
    ['picked lane chip', 'chip:prd', { hiddenFilterControls: [], laneFilterChipIds: [] }]
  ])('keeps a %s hidden when Hide is chosen twice before the first save lands (#377)', async (_kind, key, expected) => {
    const wrapper = mountAllShown({ laneFilterChipIds: ['prd'] })
    const queuedUpdates: BoardPreferencesUpdate[] = []
    vi.mocked(useProjectsStore().saveBoardPreferences).mockImplementation(async (_projectPath, update) => {
      queuedUpdates.push(update)
      return true
    })

    await hideFromMenu(wrapper, key)
    await hideFromMenu(wrapper, key)

    expect(queuedUpdates).toHaveLength(2)
    const preferencesAfterBoth = queuedUpdates.reduce((current, update) => update(current), savedPreferences())
    expect(preferencesAfterBoth).toMatchObject(expected)
  })

  it('does not open while a modal blocks context menus', async () => {
    const wrapper = mountAllShown({})
    await wrapper.setProps({ contextMenuBlocked: true })

    await filterControl(wrapper, 'mine').trigger('contextmenu', { clientX: 5, clientY: 5 })

    expect(wrapper.find('[role="menu"]').exists()).toBe(false)
    expect(wrapper.emitted('contextMenu')).toBeUndefined()
  })

  it('removes a picked lane chip and leaves its column shown', async () => {
    const wrapper = mountAllShown({ laneFilterChipIds: ['prd', 'qa'] })

    expect(await openMenuOn(wrapper, 'chip:prd')).toEqual({ header: 'PRD', items: ['Hide PRD chip'] })
    await hideFromMenu(wrapper, 'chip:prd')

    expect(savedPreferences().laneFilterChipIds).toEqual(['qa'])
    expect(wrapper.emitted('filterControlHidden')).toBeUndefined()
    expect(savedPreferences().hiddenLaneIds).toEqual(['no-workflow'])
    expect(chipLabels(wrapper)).toEqual(['No status (0)', 'GitHub Issues (0)', 'In QA (0)'])
  })

  it('focuses the next control after hiding, else the previous one', async () => {
    const wrapper = mountAllShown({ laneFilterChipIds: ['prd'] }, { attachTo: document.body })

    await hideFromMenu(wrapper, 'mine')
    expect(document.activeElement).toBe(filterControl(wrapper, 'chip:unassigned').element)

    await hideFromMenu(wrapper, 'chip:prd')
    expect(document.activeElement).toBe(filterControl(wrapper, 'chip:github-issues').element)
    wrapper.unmount()
  })

  it('opens on the context-menu key and announces it so other menus close', async () => {
    const wrapper = mountAllShown({})

    await filterControl(wrapper, 'mine').trigger('keydown', { key: 'F10', shiftKey: true })

    expect(menuText(wrapper).header).toBe('Assigned to me')
    expect(wrapper.emitted('contextMenu')).toHaveLength(1)
  })

  it('closes the open swim lane popover before showing the menu', async () => {
    const wrapper = mountAllShown({})
    await filterControl(wrapper, 'lanes').trigger('click')
    expect(wrapper.find('[aria-label="Swim lanes shown"]').exists()).toBe(true)

    await openMenuOn(wrapper, 'lanes')

    expect(wrapper.find('[aria-label="Swim lanes shown"]').exists()).toBe(false)
    expect(menuText(wrapper).header).toBe('Swim lane filter')
  })

  it('Escape closes the menu and returns focus to its control', async () => {
    const wrapper = mountAllShown({}, { attachTo: document.body })
    await openMenuOn(wrapper, 'mine')
    const filters = wrapper.vm as unknown as { closeMenuOnEscape: () => boolean; contextMenuOpen: () => boolean }

    expect(filters.contextMenuOpen()).toBe(true)
    expect(filters.closeMenuOnEscape()).toBe(true)
    await nextTick()

    expect(filters.contextMenuOpen()).toBe(false)
    expect(document.activeElement).toBe(filterControl(wrapper, 'mine').element)
    wrapper.unmount()
  })

  it('closes when its control is hidden elsewhere', async () => {
    const wrapper = mountAllShown({})
    await openMenuOn(wrapper, 'mine')
    const store = useProjectsStore()

    await store.saveBoardPreferences(PROJECT_PATH, (current) => ({ ...current, hiddenFilterControls: ['mine'] }))
    await nextTick()

    expect(wrapper.find('[role="menu"]').exists()).toBe(false)
  })
})

describe('BoardFilters swim lane popover', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.spyOn(useModelsStore(), 'loadOnce').mockResolvedValue(undefined)
  })

  const popover = (wrapper: ReturnType<typeof mountFilters>) => wrapper.find('[aria-label="Swim lanes shown"]')
  const openPopover = async (activeFilterLaneIds: string[] = []) => {
    const wrapper = mountAllShown({}, { attachTo: document.body })
    await wrapper.setProps({ activeFilterLaneIds })
    await filterControl(wrapper, 'lanes').trigger('click')
    const laneCheckbox = (name: string) => popover(wrapper).findAll('label').find((label) => label.text() === name)!.get('input')
    return { wrapper, laneCheckbox }
  }

  it.each([
    ['adds', [], ['prd']],
    ['removes', ['prd', 'qa'], ['qa']]
  ])('%s a toggled lane', async (_action, pickedBefore, pickedAfter) => {
    const { wrapper, laneCheckbox } = await openPopover(pickedBefore)
    expect(laneCheckbox('PRD').element.checked).toBe(pickedBefore.length > 0)
    await laneCheckbox('PRD').trigger('change')
    expect(wrapper.emitted('update:filterLaneIds')).toEqual([[pickedAfter]])
    wrapper.unmount()
  })

  it('closes on Escape once, and on a press outside it', async () => {
    const { wrapper, laneCheckbox } = await openPopover()
    const { closeMenuOnEscape } = wrapper.vm as unknown as { closeMenuOnEscape: () => boolean }
    laneCheckbox('PRD').element.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
    await nextTick()
    expect(popover(wrapper).exists()).toBe(true)
    expect(closeMenuOnEscape()).toBe(true)
    await nextTick()
    expect(popover(wrapper).exists()).toBe(false)
    expect(closeMenuOnEscape()).toBe(false)

    await filterControl(wrapper, 'lanes').trigger('click')
    document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
    await nextTick()
    expect(popover(wrapper).exists()).toBe(false)
    wrapper.unmount()
  })
})

describe('View switch (#463)', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.spyOn(useModelsStore(), 'loadOnce').mockResolvedValue(undefined)
  })

  it.each([
    ['graph', 'Graph view'],
    ['lanes', 'Swimlane view'],
    ['queue', 'Launch queue']
  ] as const)('presses only the button of the %s view and switches to it', async (boardView, label) => {
    const wrapper = mountFilters({})
    await wrapper.setProps({ boardView })
    const buttons = wrapper.findAll('.board-view-switch button')
    expect(buttons.map((button) => button.attributes('aria-label'))).toEqual(['Graph view', 'Swimlane view', 'Launch queue'])
    const pressed = buttons.filter((button) => button.attributes('aria-pressed') === 'true')
    expect(pressed.map((button) => button.attributes('title'))).toEqual([label])
    await pressed[0].trigger('click')
    expect(wrapper.emitted('switchView')).toEqual([[boardView]])
  })
})
