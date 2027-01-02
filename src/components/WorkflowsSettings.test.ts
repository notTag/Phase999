// @vitest-environment happy-dom
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'

import WorkflowsSettings from '@/components/WorkflowsSettings.vue'
import { createSeedState, getBoard, type WorkflowSummary } from '@/shared/projectTypes'
import { useProjectsStore } from '@/stores/projects'

const seed = createSeedState()
const projectPath = seed.snapshot.projects[0].path

const workflowSummary = (id: string, name: string): WorkflowSummary => ({
  id,
  name,
  lanes: [{ id: 'idea', name: 'Idea' }]
})

const devFlow = workflowSummary('default', 'dev flow')
const releaseFlow = workflowSummary('release', 'Release Flow')

const mountSettings = (defaultWorkflowId?: string, workflows = [devFlow, releaseFlow]) => {
  const pinia = createPinia()
  setActivePinia(pinia)
  const store = useProjectsStore()
  const board = getBoard(seed, projectPath)
  const workflowBoard = { ...board, workflows, activeWorkflowId: devFlow.id, defaultWorkflowId }
  store.state = { ...seed, boards: { [projectPath]: workflowBoard } }
  const renameWorkflow = vi.spyOn(store, 'renameWorkflow').mockResolvedValue(undefined as never)
  const setDefaultWorkflow = vi.spyOn(store, 'setDefaultWorkflow').mockResolvedValue(true)
  const settings = mount(WorkflowsSettings, {
    props: { projectPath },
    attachTo: document.body,
    global: { plugins: [pinia], stubs: { WorkflowStoreSection: true, SwimlaneStoreSection: true } }
  })
  const showWorkflows = async (shownWorkflows: WorkflowSummary[]) => {
    store.state = { ...seed, boards: { [projectPath]: { ...workflowBoard, workflows: shownWorkflows } } }
    await settings.vm.$nextTick()
  }
  return { settings, store, showWorkflows, renameWorkflow, setDefaultWorkflow }
}

const startRenaming = async (settings: ReturnType<typeof mountSettings>['settings'], workflowName: string) => {
  await settings.get(`button[aria-label="Rename ${workflowName}"]`).trigger('click')
  return settings.get(`input[aria-label="New name for ${workflowName}"]`)
}

const confirmButtonOf = (settings: ReturnType<typeof mountSettings>['settings'], workflowName: string) =>
  settings.get(`button[aria-label="Confirm rename ${workflowName}"]`)

afterEach(() => {
  document.body.innerHTML = ''
})

describe('WorkflowsSettings rename', () => {
  it('opens a focused input prefilled with the current name', async () => {
    const { settings } = mountSettings()
    const renameInput = await startRenaming(settings, 'dev flow')
    const inputElement = renameInput.element as HTMLInputElement
    expect(inputElement.value).toBe('dev flow')
    expect(document.activeElement).toBe(inputElement)
  })

  it('commits a case-only rename on Enter', async () => {
    const { settings, renameWorkflow } = mountSettings()
    const renameInput = await startRenaming(settings, 'dev flow')
    await renameInput.setValue('Dev Flow')
    await settings.get('form.workflow-rename').trigger('submit')
    expect(renameWorkflow).toHaveBeenCalledWith(projectPath, 'default', 'Dev Flow')
  })

  it('makes no call when the name is unchanged', async () => {
    const { settings, renameWorkflow } = mountSettings()
    await startRenaming(settings, 'dev flow')
    await settings.get('form.workflow-rename').trigger('submit')
    expect(renameWorkflow).not.toHaveBeenCalled()
    expect(settings.find('form.workflow-rename').exists()).toBe(false)
  })

  it('cancels on Escape without letting it reach the settings panel', async () => {
    const { settings, renameWorkflow } = mountSettings()
    const documentEscapes = vi.fn()
    document.addEventListener('keydown', documentEscapes)
    const renameInput = await startRenaming(settings, 'dev flow')
    await renameInput.setValue('Something else')
    await renameInput.trigger('keydown', { key: 'Escape' })
    document.removeEventListener('keydown', documentEscapes)
    expect(documentEscapes).not.toHaveBeenCalled()
    expect(settings.find('form.workflow-rename').exists()).toBe(false)
    expect(settings.text()).toContain('dev flow')
    expect(renameWorkflow).not.toHaveBeenCalled()
  })

  it('cancels when focus leaves the row', async () => {
    const { settings } = mountSettings()
    await startRenaming(settings, 'dev flow')
    await settings.get('form.workflow-rename').trigger('focusout', { relatedTarget: document.body })
    expect(settings.find('form.workflow-rename').exists()).toBe(false)
  })

  it('keeps editing when focus moves to its own confirm button', async () => {
    const { settings } = mountSettings()
    await startRenaming(settings, 'dev flow')
    const confirmElement = confirmButtonOf(settings, 'dev flow').element
    await settings.get('form.workflow-rename').trigger('focusout', { relatedTarget: confirmElement })
    expect(settings.find('form.workflow-rename').exists()).toBe(true)
  })

  it('disables confirm with the problem as its title when the name is taken', async () => {
    const { settings, renameWorkflow } = mountSettings()
    const renameInput = await startRenaming(settings, 'dev flow')
    await renameInput.setValue('release flow')
    const confirmButton = confirmButtonOf(settings, 'dev flow')
    expect(confirmButton.attributes('disabled')).toBeDefined()
    expect(confirmButton.attributes('title')).toBe('A workflow with that name already exists.')
    await settings.get('form.workflow-rename').trigger('submit')
    expect(renameWorkflow).not.toHaveBeenCalled()
  })

  it('disables confirm for a blank name', async () => {
    const { settings } = mountSettings()
    const renameInput = await startRenaming(settings, 'dev flow')
    await renameInput.setValue('   ')
    expect(confirmButtonOf(settings, 'dev flow').attributes('title')).toBe('Name the workflow.')
  })
})

describe('WorkflowsSettings default workflow', () => {
  it('stars the default row solid and every other row hollow', () => {
    const { settings } = mountSettings(releaseFlow.id)

    const defaultToggle = settings.get('[aria-label="Clear default (Release Flow)"]')
    const otherToggle = settings.get('[aria-label="Set dev flow as default"]')
    expect(defaultToggle.attributes('aria-pressed')).toBe('true')
    expect(otherToggle.attributes('aria-pressed')).toBe('false')
    expect(settings.findAll('.default-workflow-star.filled')).toHaveLength(1)
    expect(defaultToggle.find('.default-workflow-star.filled').exists()).toBe(true)
    expect(otherToggle.find('.default-workflow-star.filled').exists()).toBe(false)
  })

  it('stars every row hollow when no default is set', () => {
    const { settings } = mountSettings()

    expect(settings.findAll('.default-workflow-star')).toHaveLength(2)
    expect(settings.findAll('.default-workflow-star.filled')).toHaveLength(0)
  })

  it('sets the default when a hollow star is clicked', async () => {
    const { settings, setDefaultWorkflow } = mountSettings()

    await settings.get('[aria-label="Set Release Flow as default"]').trigger('click')

    expect(setDefaultWorkflow).toHaveBeenCalledWith(projectPath, releaseFlow.id)
  })

  it('clears the default when its solid star is clicked', async () => {
    const { settings, setDefaultWorkflow } = mountSettings(releaseFlow.id)

    await settings.get('[aria-label="Clear default (Release Flow)"]').trigger('click')

    expect(setDefaultWorkflow).toHaveBeenCalledWith(projectPath, null)
  })
})

describe('WorkflowsSettings create and clone while agents run', () => {
  const mountWithAgents = (runningItems: string[]) => {
    const mounted = mountSettings()
    const store = useProjectsStore()
    vi.spyOn(store, 'boardRunningItems').mockReturnValue(runningItems)
    const addHotfix = async () => {
      const board = store.board(projectPath)
      const workflows = [...(board.workflows ?? []), workflowSummary('hotfix', 'Hotfix')]
      store.state = { ...store.state, boards: { [projectPath]: { ...board, workflows } } }
      return true
    }
    const cloneWorkflow = vi.spyOn(store, 'cloneWorkflow').mockImplementation(addHotfix as never)
    const createEmptyWorkflow = vi.spyOn(store, 'createEmptyWorkflow').mockImplementation(addHotfix as never)
    return { ...mounted, cloneWorkflow, createEmptyWorkflow }
  }
  const mountWithAgentsRunning = () => mountWithAgents(['#7 Add the thing'])

  const addHotfixVia = async (settings: ReturnType<typeof mountSettings>['settings'], label: string) => {
    await tileNamed(settings, label).trigger('click')
    await settings.get('form.workflow-create input').setValue('Hotfix')
    await settings.get('form.workflow-create').trigger('submit')
    await flushPromises()
  }

  const tileNamed = (settings: ReturnType<typeof mountSettings>['settings'], label: string) =>
    settings.findAll('.create-tile').find((tile) => tile.text() === label)!

  it.each([
    ['Create', 'Make a new workflow with no lanes, without switching to it'],
    ['Clone', 'Copy the current lanes into a new workflow, without switching to it']
  ])('keeps %s enabled with its plain title', async (label, title) => {
    const { settings } = mountWithAgentsRunning()
    await settings.vm.$nextTick()
    const tile = tileNamed(settings, label)
    expect(tile.attributes('disabled')).toBeUndefined()
    expect(tile.attributes('title')).toBe(title)
  })

  it.each([
    ['Clone', 'cloneWorkflow'],
    ['Create', 'createEmptyWorkflow']
  ] as const)('%s adds the workflow and focuses its new row', async (label, action) => {
    const mounted = mountWithAgentsRunning()
    const { settings } = mounted
    await addHotfixVia(settings, label)

    expect(mounted[action]).toHaveBeenCalledWith(projectPath, 'Hotfix')
    const newRow = settings.get('.new-workflow')
    expect(newRow.text()).toContain('Hotfix')
    expect(newRow.find('.new-workflow-pill').text()).toBe('New')
    expect(document.activeElement).toBe(newRow.element)
  })

  it('keeps Switch enabled and switches while agents run', async () => {
    const { settings } = mountWithAgentsRunning()
    const store = useProjectsStore()
    const switchWorkflow = vi.spyOn(store, 'switchWorkflow').mockResolvedValue(true)
    const releaseRow = settings.findAll('.theme-option').find((row) => row.text().includes('Release Flow'))!

    expect(releaseRow.attributes('disabled')).toBeUndefined()
    expect(releaseRow.attributes('title')).toBe('Switch to this workflow')
    await releaseRow.trigger('click')
    expect(switchWorkflow).toHaveBeenCalledWith(projectPath, releaseFlow.id)
  })
})

describe('WorkflowsSettings republish choice', () => {
  const mountWithReleasePublished = async () => {
    const mounted = mountSettings()
    const store = useProjectsStore()
    const board = store.board(projectPath)
    const linkedRelease = { ...releaseFlow, storeEntryId: 'entry-1', publishedAt: '2026-12-01T00:00:00.000Z' }
    store.state = { ...store.state, boards: { [projectPath]: { ...board, workflows: [devFlow, linkedRelease], activeWorkflowId: linkedRelease.id } } }
    const publishWorkflow = vi.spyOn(store, 'publishWorkflow').mockResolvedValue(true)
    await mounted.settings.vm.$nextTick()
    return { ...mounted, publishWorkflow }
  }

  const dialogOf = () => document.querySelector<HTMLElement>('.republish-choice')

  const optionNamed = (label: string) =>
    [...document.querySelectorAll<HTMLButtonElement>('.republish-option')].find((option) =>
      option.textContent?.includes(label)
    )!

  it.each([
    ['Overwrite existing workflow?', 'overwrite'],
    ['Publish as a new workflow', 'new']
  ] as const)('Republish → "%s" publishes with mode %s', async (label, mode) => {
    const { settings, publishWorkflow } = await mountWithReleasePublished()
    await settings.get('button[aria-label="Republish Release Flow"]').trigger('click')
    expect(publishWorkflow).not.toHaveBeenCalled()
    expect(document.activeElement).toBe(optionNamed('Overwrite existing workflow?'))

    optionNamed(label).click()
    await flushPromises()
    expect(publishWorkflow.mock.calls).toEqual([[projectPath, releaseFlow.id, mode]])
    expect(dialogOf()).toBeNull()
  })

  it('warns that Overwrite replaces unpublished edits in linked projects (#472)', async () => {
    const { settings } = await mountWithReleasePublished()
    await settings.get('button[aria-label="Republish Release Flow"]').trigger('click')

    const overwriteOption = optionNamed('Overwrite existing workflow?')
    const optionLines = [...overwriteOption.querySelectorAll('span')].map((line) => line.textContent)
    expect(optionLines).toEqual([
      'Update the shared entry and every project linked to it.',
      'Unpublished edits to this workflow in those projects are lost.',
      'A project where this workflow is locked also keeps its current version, edits included, as a locked clone.'
    ])
    expect(overwriteOption.querySelector('.republish-warning')?.textContent).toBe(
      'Unpublished edits to this workflow in those projects are lost.'
    )
    document.querySelector<HTMLButtonElement>('.republish-choice .modal-actions button')!.click()
    await settings.vm.$nextTick()
    expect(dialogOf()).toBeNull()
  })

  it('Esc closes the dialog without publishing or reaching the settings panel', async () => {
    const { settings, publishWorkflow } = await mountWithReleasePublished()
    const settingsPanelEscapes = vi.fn()
    document.addEventListener('keydown', settingsPanelEscapes)
    await settings.get('button[aria-label="Republish Release Flow"]').trigger('click')

    document.activeElement?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await settings.vm.$nextTick()
    document.removeEventListener('keydown', settingsPanelEscapes)

    expect(settingsPanelEscapes).not.toHaveBeenCalled()
    expect(dialogOf()).toBeNull()
    expect(publishWorkflow).not.toHaveBeenCalled()
  })
})

describe('WorkflowsSettings publish tile', () => {
  it('publishes the active, unlinked workflow straight away, with no Save step or republish choice', async () => {
    const { settings } = mountSettings()
    const publishWorkflow = vi.spyOn(useProjectsStore(), 'publishWorkflow').mockResolvedValue(true as never)

    await settings.get('button[aria-label="Publish dev flow"]').trigger('click')

    expect(document.querySelector('.republish-choice')).toBeNull()
    expect(publishWorkflow).toHaveBeenCalledWith(projectPath, devFlow.id, 'overwrite')
    expect(settings.find('button[aria-label="Publish Release Flow"]').exists()).toBe(false)
  })
})

describe('WorkflowsSettings delete and lock', () => {
  const lockedDevFlow = { ...devFlow, locked: true }
  const buttonNamed = (settings: ReturnType<typeof mountSettings>['settings'], label: string) =>
    settings.get<HTMLButtonElement>(`button[aria-label="${label}"]`)

  it('offers the trash on Development Workflow and names the workflow the board switches to', () => {
    const trash = buttonNamed(mountSettings().settings, 'Delete dev flow')
    expect(trash.element.disabled).toBe(false)
    expect(trash.find('svg').exists()).toBe(true)
    expect(trash.attributes('title')).toContain('The board switches to Release Flow first.')
  })

  it('names the starred workflow before the first one', () => {
    const hotfix = workflowSummary('hotfix', 'Hotfix')
    const { settings } = mountSettings(hotfix.id, [devFlow, releaseFlow, hotfix])
    expect(buttonNamed(settings, 'Delete dev flow').attributes('title')).toContain('The board switches to Hotfix first.')
  })

  it('keeps the last workflow, giving that reason before the lock', () => {
    const { settings } = mountSettings(undefined, [lockedDevFlow])
    const trash = buttonNamed(settings, 'Delete dev flow')
    expect(trash.element.disabled).toBe(true)
    expect(trash.attributes('title')).toBe('A board needs at least one workflow.')
  })

  it('toggles the lock and reflects it in aria-pressed', async () => {
    const { settings, store, showWorkflows } = mountSettings()
    const setWorkflowLocked = vi.spyOn(store, 'setWorkflowLocked').mockResolvedValue(undefined as never)
    const lock = buttonNamed(settings, 'Lock dev flow')
    expect(lock.attributes('aria-pressed')).toBe('false')
    await lock.trigger('click')
    expect(setWorkflowLocked).toHaveBeenLastCalledWith(projectPath, 'default', true)

    await showWorkflows([lockedDevFlow, releaseFlow])
    const unlock = buttonNamed(settings, 'Unlock dev flow')
    expect(unlock.attributes()).toMatchObject({ 'aria-pressed': 'true', title: 'Locked. Click to unlock.' })
    await unlock.trigger('click')
    expect(setWorkflowLocked).toHaveBeenLastCalledWith(projectPath, 'default', false)
  })

  it('disables the Rename tile, trash and Get update of a locked workflow only', () => {
    const { settings } = mountSettings(undefined, [{ ...lockedDevFlow, storeEntryId: 'entry', updatePending: true }, releaseFlow])
    const blocked = ['Rename', 'Delete', 'Get update for'].map((action) => buttonNamed(settings, `${action} dev flow`))
    expect(blocked.map((button) => button.element.disabled)).toEqual([true, true, true])
    expect(blocked.map((button) => button.attributes('title'))).toEqual([
      'Unlock this workflow to rename it',
      'Unlock this workflow to delete it',
      'dev flow is locked'
    ])
    expect(buttonNamed(settings, 'Delete Release Flow').element.disabled).toBe(false)
  })

  it.each([
    ['Delete Release Flow', 'Confirm delete Release Flow', 'deleteWorkflow'],
    ['Get update for Release Flow', 'Confirm get update for Release Flow', 'getWorkflowUpdate']
  ] as const)('"%s" acts only once it is confirmed', async (askLabel, confirmLabel, action) => {
    const { settings, store } = mountSettings(undefined, [devFlow, { ...releaseFlow, storeEntryId: 'entry', updatePending: true }])
    const runAction = vi.spyOn(store, action).mockResolvedValue(undefined as never)
    await buttonNamed(settings, askLabel).trigger('click')
    expect(runAction).not.toHaveBeenCalled()
    const confirm = buttonNamed(settings, confirmLabel)
    expect(document.activeElement).toBe(confirm.element)
    await confirm.trigger('click')
    expect(runAction.mock.calls).toEqual([[projectPath, releaseFlow.id]])
    expect(settings.find(`[aria-label="${confirmLabel}"]`).exists()).toBe(false)
  })

  it('closes an open rename and a pending delete when the row locks', async () => {
    const { settings, showWorkflows } = mountSettings()
    await startRenaming(settings, 'dev flow')
    await showWorkflows([lockedDevFlow, releaseFlow])
    expect(settings.find('form.workflow-rename').exists()).toBe(false)

    await buttonNamed(settings, 'Delete Release Flow').trigger('click')
    expect(settings.find('[aria-label="Confirm delete Release Flow"]').exists()).toBe(true)
    await showWorkflows([lockedDevFlow, { ...releaseFlow, locked: true }])
    expect(settings.find('[aria-label="Confirm delete Release Flow"]').exists()).toBe(false)
  })
})

describe('WorkflowsSettings numbers', () => {
  const mountWith = (workflows: WorkflowSummary[] | undefined, loaded = true) => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const store = useProjectsStore()
    const board = { ...getBoard(seed, projectPath), workflows, activeWorkflowId: devFlow.id }
    store.state = { ...seed, boards: { [projectPath]: board } }
    store.loaded = loaded
    const ensureWorkflow = vi.spyOn(store, 'ensureWorkflow').mockResolvedValue(true)
    const settings = mount(WorkflowsSettings, {
      props: { projectPath },
      attachTo: document.body,
      global: { plugins: [pinia], stubs: { WorkflowStoreSection: true, SwimlaneStoreSection: true } }
    })
    return { settings, store, ensureWorkflow }
  }

  it('shows the number right after the name, and only the name in the rename input', async () => {
    const { settings, ensureWorkflow } = mountWith([{ ...devFlow, displayNumber: '08923482' }])

    expect(settings.get('.theme-name').element.textContent?.trim()).toBe('dev flow#08923482')
    expect(settings.get('.workflow-number').text()).toBe('#08923482')
    expect(ensureWorkflow).not.toHaveBeenCalled()
    const renameInput = await startRenaming(settings, 'dev flow')
    expect((renameInput.element as HTMLInputElement).value).toBe('dev flow')
  })

  it('stores the built-in workflow once when the board has none', () => {
    const { settings, ensureWorkflow } = mountWith(undefined)

    expect(ensureWorkflow).toHaveBeenCalledExactlyOnceWith(projectPath)
    expect(settings.find('.workflow-number').exists()).toBe(false)
  })

  it('waits for the saved state before storing the built-in workflow', async () => {
    const { store, ensureWorkflow } = mountWith(undefined, false)
    expect(ensureWorkflow).not.toHaveBeenCalled()

    store.loaded = true
    await nextTick()

    expect(ensureWorkflow).toHaveBeenCalledExactlyOnceWith(projectPath)
  })

  it('stores the built-in workflow of the next board when the project changes', async () => {
    const { settings, ensureWorkflow } = mountWith([devFlow])

    await settings.setProps({ projectPath: '/other/board' })

    expect(ensureWorkflow).toHaveBeenCalledExactlyOnceWith('/other/board')
  })
})

describe('WorkflowsSettings rename and history tiles', () => {
  const publishedDev = { ...devFlow, storeEntryId: 'entry-dev', publishedAt: '2026-12-01T00:00:00.000Z' }
  const publishedRelease = { ...releaseFlow, storeEntryId: 'entry-release', publishedAt: '2026-12-02T00:00:00.000Z' }

  const activate = async (settings: ReturnType<typeof mountSettings>['settings'], activeWorkflowId: string) => {
    const store = useProjectsStore()
    const workflowBoard = { ...store.board(projectPath), workflows: [publishedDev, publishedRelease], activeWorkflowId }
    store.state = { ...store.state, boards: { [projectPath]: workflowBoard } }
    await settings.vm.$nextTick()
  }

  it('act on the active workflow only, and switching workflow closes History', async () => {
    const { settings } = mountSettings()
    const listHistory = vi.spyOn(useProjectsStore(), 'listWorkflowStoreHistory').mockResolvedValue([])
    const scrollIntoView = vi.spyOn(Element.prototype, 'scrollIntoView').mockImplementation(() => {})
    await activate(settings, publishedDev.id)

    const tileLabels = settings.findAll('.create-tile').map((tile) => tile.text())
    expect(tileLabels).toEqual(['Create', 'Republish', 'Clone', 'Rename', 'History'])
    expect(settings.find('[aria-label="Rename Release Flow"]').exists()).toBe(false)
    expect(settings.find('[aria-label="History of Release Flow"]').exists()).toBe(false)

    await settings.get('[aria-label="History of dev flow"]').trigger('click')
    expect(listHistory).toHaveBeenCalledWith('entry-dev')
    expect(settings.get('[aria-label="History of dev flow"]').attributes('aria-expanded')).toBe('true')
    expect(settings.find('[aria-label="dev flow publish history"]').exists()).toBe(true)
    await flushPromises()
    expect(scrollIntoView).toHaveBeenCalledOnce()

    await activate(settings, publishedRelease.id)
    expect(settings.find('.workflow-history-row').exists()).toBe(false)
    expect(settings.find('[aria-label="Rename dev flow"]').exists()).toBe(false)
    expect(settings.get('[aria-label="History of Release Flow"]').attributes('aria-expanded')).toBe('false')

    const renameInput = await startRenaming(settings, 'Release Flow')
    expect((renameInput.element as HTMLInputElement).value).toBe('Release Flow')
    scrollIntoView.mockRestore()
  })
})
