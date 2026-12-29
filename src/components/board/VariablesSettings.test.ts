// @vitest-environment happy-dom
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import type { BoardVariable } from '@/shared/projectTypes'
import VariablesSettings from './VariablesSettings.vue'

const openBoardPath = ref('/code/app')
const variablesByPath = ref<Record<string, BoardVariable[]>>({})
const setVariables = vi.fn(async (projectPath: string, variables: BoardVariable[]) => {
  variablesByPath.value = { ...variablesByPath.value, [projectPath]: variables }
})

vi.mock('./boardContext', () => ({
  useBoardContext: () => ({
    projectPath: openBoardPath,
    store: { board: (projectPath: string) => ({ variables: variablesByPath.value[projectPath] }), setVariables }
  })
}))

let wrapper: VueWrapper

const mountSection = () => {
  wrapper = mount(VariablesSettings, { attachTo: document.body })
}
const box = (label: string) => wrapper.get<HTMLTextAreaElement>(`textarea[aria-label="${label}"]`)
const leaveRow = async (label: string) => {
  box(label).element.focus()
  box(label).element.blur()
  await flushPromises()
}
const leaveRowIfShown = async (label: string) => {
  if (wrapper.find(`textarea[aria-label="${label}"]`).exists()) await leaveRow(label)
}
const startAdding = async () => {
  await wrapper.get('.graph-rule-add').trigger('click')
  await flushPromises()
}
const add = async (key: string, value: string) => {
  await startAdding()
  const position = wrapper.findAll('.next-lane-rule').length
  await box(`Key ${position}`).setValue(key)
  await box(`Value ${position}`).setValue(value)
  await leaveRowIfShown(`Value ${position}`)
}
const savedVariables = () => variablesByPath.value['/code/app']
const shownRows = () => wrapper.findAll('.next-lane-rule').map((row) => row.findAll('textarea').map((field) => field.element.value))
const A = { key: 'A', value: 'Apple' }
const B = { key: 'B', value: 'Banana' }

describe('VariablesSettings (#397)', () => {
  beforeEach(() => {
    openBoardPath.value = '/code/app'
    variablesByPath.value = { '/code/app': [A, B] }
    setVariables.mockClear()
    mountSection()
  })

  afterEach(() => wrapper.unmount())

  it('adds, edits and deletes variables', async () => {
    await add(' C ', 'one\ntwo')
    expect(savedVariables()).toEqual([A, B, { key: 'C', value: 'one two' }])

    await box('Value 1').setValue('Avocado')
    await box('Value 1').trigger('keydown', { key: 'Enter' })
    await wrapper.get('[aria-label="Delete variable B"]').trigger('click')
    await flushPromises()

    expect(savedVariables()).toEqual([{ key: 'A', value: 'Avocado' }, { key: 'C', value: 'one two' }])
    expect(document.activeElement).toBe(wrapper.get('.graph-rule-add').element)
  })

  it('explains the syntax when empty and drops a row left blank', async () => {
    variablesByPath.value = {}
    await flushPromises()
    expect(wrapper.text()).toContain('{{A}} in a prompt or ticket reaches the agent as Apple')
    expect(wrapper.find('.next-lane-rules-header').exists()).toBe(false)

    await startAdding()
    expect(document.activeElement).toBe(box('Key 1').element)
    expect(wrapper.find('.graph-rule-add').exists()).toBe(false)
    await leaveRow('Key 1')

    expect(shownRows()).toEqual([])
    expect(setVariables).not.toHaveBeenCalled()
  })

  it('keeps a refused entry on screen, points at the box at fault and leaves the saved list alone', async () => {
    await add('a', 'Alex')

    expect(shownRows()).toEqual([['A', 'Apple'], ['B', 'Banana'], ['a', 'Alex']])
    const message = wrapper.get('[role="alert"]')
    expect(message.text()).toBe('Not saved: this board already has the key A. Case is ignored.')
    expect(box('Key 3').attributes('aria-invalid')).toBe('true')
    expect(box('Key 3').attributes('aria-describedby')).toBe(message.attributes('id'))
    expect(box('Value 3').attributes('aria-invalid')).toBe('false')
    expect(setVariables).not.toHaveBeenCalled()

    await box('Key 3').setValue('C')
    await leaveRow('Key 3')
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
    expect(savedVariables()).toEqual([A, B, { key: 'C', value: 'Alex' }])
  })

  it('discards a refused new row without saving', async () => {
    await add('next_lane', 'Done')
    await wrapper.get('[aria-label="Delete variable next_lane"]').trigger('click')

    expect(shownRows()).toEqual([['A', 'Apple'], ['B', 'Banana']])
    expect(setVariables).not.toHaveBeenCalled()
  })

  it('saves another row while a refused edit waits', async () => {
    await box('Value 1').setValue('')
    await leaveRow('Value 1')
    await box('Value 2').setValue('Blueberry')
    await leaveRow('Value 2')

    expect(savedVariables()).toEqual([A, { key: 'B', value: 'Blueberry' }])
    expect(shownRows()[0]).toEqual(['A', ''])
    expect(wrapper.get('[role="alert"]').text()).toBe('Not saved: enter a value.')
  })

  it('neither saves nor complains while moving inside a row', async () => {
    await box('Key 1').setValue('')
    await box('Key 1').trigger('focusout', { relatedTarget: box('Value 1').element })

    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
    expect(setVariables).not.toHaveBeenCalled()
  })

  it('does not complain about a half-typed row when the window loses focus', async () => {
    await startAdding()
    await box('Key 3').setValue('C')
    box('Key 3').element.focus()
    await box('Key 3').trigger('focusout')

    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
    expect(shownRows()[2]).toEqual(['C', ''])
  })

  it('on close saves a valid edit to the board it was typed on and drops a refused one', async () => {
    await box('Value 1').setValue('')
    await box('Value 2').setValue('Blueberry')
    openBoardPath.value = '/code/other'
    wrapper.unmount()

    expect(setVariables.mock.calls).toEqual([['/code/app', [A, { key: 'B', value: 'Blueberry' }]]])
  })

  it('shows the stored variables again when a save fails', async () => {
    setVariables.mockImplementationOnce(async () => {})
    await wrapper.get('[aria-label="Delete variable A"]').trigger('click')
    await flushPromises()

    expect(shownRows()).toEqual([['A', 'Apple'], ['B', 'Banana']])
  })

  it('keeps what was typed when its save fails, so it can be tried again', async () => {
    setVariables.mockImplementationOnce(async () => {})
    await add('C', 'Cherry')

    expect(shownRows()[2]).toEqual(['C', 'Cherry'])
    expect(wrapper.get('[role="alert"]').text()).toContain('Not saved: the board could not be updated.')

    await box('Value 3').trigger('keydown', { key: 'Enter' })
    await flushPromises()
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
    expect(savedVariables()).toEqual([A, B, { key: 'C', value: 'Cherry' }])
  })

  it('keeps a renamed key as an unsaved edit of the same row when its save fails', async () => {
    setVariables.mockImplementationOnce(async () => {})
    await box('Key 1').setValue('Fruit')
    await leaveRow('Key 1')

    expect(shownRows()).toEqual([['Fruit', 'Apple'], ['B', 'Banana']])
    await box('Key 1').trigger('keydown', { key: 'Enter' })
    await flushPromises()
    expect(savedVariables()).toEqual([{ key: 'Fruit', value: 'Apple' }, B])
  })

  it('takes changes from elsewhere without losing what is being typed', async () => {
    await box('Value 2').setValue('Blue')
    variablesByPath.value = { '/code/app': [{ key: 'A', value: 'Apricot' }, B, { key: 'C', value: 'Cherry' }] }
    await flushPromises()

    expect(shownRows()).toEqual([['A', 'Apricot'], ['B', 'Blue'], ['C', 'Cherry']])
  })
})
