// @vitest-environment happy-dom
import { mount } from '@vue/test-utils'
import { expect, it, vi } from 'vitest'
import { defineComponent, ref } from 'vue'
import { heldSaves } from './heldSaves.testHelper'
import { useSavedCopy } from './useSavedCopy'

const openCopy = () => {
  const stored = ref('original')
  const writeStored = vi.fn(async (text: string) => { stored.value = text })
  const saves = heldSaves(writeStored, 2)
  const editor = mount(defineComponent({
    setup: () => useSavedCopy({ readStored: () => stored.value, writeStored }),
    render: () => null
  }))
  return { copy: editor.vm, editor, saves, stored, writeStored }
}

it.each([
  ['fail', 'land', 'second'],
  ['land', 'fail', 'first'],
  ['fail', 'fail', 'original']
] as const)('first save %ss, second %ss: shows "%s"', async (firstOutcome, secondOutcome, shownText) => {
  const { copy, saves } = openCopy()
  void copy.save('first')
  void copy.save('second')

  await saves[0][firstOutcome]()
  expect(copy.shown).toBe('second')
  await saves[1][secondOutcome]()
  expect(copy.shown).toBe(shownText)
})

it('saves typed text when the editor closes during a save', async () => {
  const { copy, editor, saves, stored, writeStored } = openCopy()
  void copy.save('first')
  copy.holdTyped('second')
  editor.unmount()

  await saves[0].land()
  await saves[1].land()
  expect(writeStored.mock.calls).toEqual([['first'], ['second']])
  expect(stored.value).toBe('second')
})
