// @vitest-environment happy-dom
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, describe, expect, it, vi } from 'vitest'

import WorkflowPicker from '@/components/WorkflowPicker.vue'
import { createSeedState, getBoard, type WorkflowSummary } from '@/shared/projectTypes'
import { useProjectsStore } from '@/stores/projects'

const seed = createSeedState()
const projectPath = seed.snapshot.projects[0].path

const workflowSummary = (id: string, name: string): WorkflowSummary => ({
  id,
  name,
  lanes: [{ id: 'idea', name: 'Idea' }]
})

const mountPickerWithAgentsRunning = () => {
  const pinia = createPinia()
  setActivePinia(pinia)
  const store = useProjectsStore()
  const board = getBoard(seed, projectPath)
  const workflows = [workflowSummary('default', 'Dev Flow'), workflowSummary('review', 'Review Pipeline')]
  store.state = { ...seed, boards: { [projectPath]: { ...board, workflows, activeWorkflowId: 'default' } } }
  const runningItems = vi.spyOn(store, 'boardRunningItems').mockReturnValue(['#7 Add the thing'])
  const switchWorkflow = vi.spyOn(store, 'switchWorkflow').mockResolvedValue(true)
  const picker = mount(WorkflowPicker, { props: { projectPath }, attachTo: document.body, global: { plugins: [pinia] } })
  return { picker, store, runningItems, switchWorkflow }
}

afterEach(() => {
  document.body.innerHTML = ''
})

describe('WorkflowPicker while agents run', () => {
  it('keeps the trigger enabled with its plain title', () => {
    const { picker } = mountPickerWithAgentsRunning()
    const trigger = picker.get('button.filter-trigger')
    expect(trigger.attributes('disabled')).toBeUndefined()
    expect(trigger.attributes('title')).toBe('Dev Flow\nSwitch, clone or manage workflows')
  })

  it('switches to the picked workflow', async () => {
    const { picker, switchWorkflow } = mountPickerWithAgentsRunning()
    await picker.get('button.filter-trigger').trigger('click')
    const reviewOption = picker.findAll('[role="menuitemradio"]').find((option) => option.text().includes('Review Pipeline'))!
    await reviewOption.trigger('click')
    expect(switchWorkflow).toHaveBeenCalledWith(projectPath, 'review')
  })

  it('stays open when a run starts', async () => {
    const { picker, store, runningItems } = mountPickerWithAgentsRunning()
    runningItems.mockRestore()
    await picker.get('button.filter-trigger').trigger('click')
    store.autoRunning = { ...store.autoRunning, [`${projectPath}\nidea`]: true }
    await picker.vm.$nextTick()
    expect(store.boardAgentsRunning(projectPath)).toBe(true)
    expect(picker.find('.workflow-menu').exists()).toBe(true)
  })
})

describe('#470 WorkflowPicker menu', () => {
  const openMenu = async () => {
    const mounted = mountPickerWithAgentsRunning()
    await mounted.picker.get('button.filter-trigger').trigger('click')
    await mounted.picker.vm.$nextTick()
    return mounted
  }

  it('names the active workflow for screen readers', async () => {
    const { picker } = await openMenu()
    expect(picker.get('button.filter-trigger').attributes('aria-label')).toBe('Workflow: Dev Flow')
  })

  it('opens workflow management and returns focus to the button', async () => {
    const { picker } = await openMenu()
    const manageOption = picker.findAll('[role="menuitem"]').find((option) => option.text() === 'Manage workflows')!
    await manageOption.trigger('click')
    expect(picker.emitted('manage')).toHaveLength(1)
    expect(picker.find('.workflow-menu').exists()).toBe(false)
    expect(document.activeElement).toBe(picker.get('button.filter-trigger').element)
  })

  it('closes from the clone field on Escape, drops the draft and returns focus', async () => {
    const { picker } = await openMenu()
    await picker.findAll('[role="menuitem"]').find((option) => option.text() === 'Clone workflow')!.trigger('click')
    const nameInput = picker.get('[aria-label="Cloned workflow name"]')
    await nameInput.setValue('Hotfix')
    await nameInput.trigger('keydown', { key: 'Escape' })
    expect(picker.find('.workflow-menu').exists()).toBe(false)
    expect(document.activeElement).toBe(picker.get('button.filter-trigger').element)
    await picker.get('button.filter-trigger').trigger('click')
    expect(picker.find('form').exists()).toBe(false)
  })
})

describe('WorkflowPicker clone', () => {
  const nameClone = async (name: string) => {
    const { picker, store } = mountPickerWithAgentsRunning()
    const cloneWorkflow = vi.spyOn(store, 'cloneWorkflow').mockResolvedValue(true as never)
    await picker.get('button.filter-trigger').trigger('click')
    await picker.get('[role="menuitem"]').trigger('click')
    const nameInput = picker.get('[aria-label="Cloned workflow name"]')
    expect(document.activeElement).toBe(nameInput.element)
    await nameInput.setValue(name)
    return { picker, nameInput, cloneWorkflow }
  }

  it('clones under the typed name, trimmed, and closes', async () => {
    const { picker, cloneWorkflow } = await nameClone('  Hotfix ')
    await picker.get('form').trigger('submit')
    expect(cloneWorkflow.mock.calls).toEqual([[projectPath, 'Hotfix']])
    expect(picker.find('.workflow-menu').exists()).toBe(false)
  })

  it.each([
    ['review pipeline', 'A workflow with that name already exists.', 'true'],
    ['   ', 'Name the workflow.', 'false']
  ])('refuses the name "%s"', async (name, problem, isMarkedInvalid) => {
    const { picker, nameInput, cloneWorkflow } = await nameClone(name)
    expect(picker.get('button[type="submit"]').attributes()).toMatchObject({ disabled: '', title: problem })
    expect(nameInput.attributes('aria-invalid')).toBe(isMarkedInvalid)
    await picker.get('form').trigger('submit')
    expect(cloneWorkflow).not.toHaveBeenCalled()
  })
})
