import { flushPromises } from '@vue/test-utils'
import type { Mock } from 'vitest'

type Save = (...args: any[]) => Promise<unknown>

export const heldSaves = (save: Mock<Save>, count: number) => {
  const store = save.getMockImplementation()
  return Array.from({ length: count }, () => {
    let finish = (_isStored: boolean) => {}
    const outcome = new Promise<boolean>((resolve) => { finish = resolve })
    save.mockImplementationOnce(async (...args) => {
      if (await outcome) await store?.(...args)
    })
    const finishWith = async (isStored: boolean) => {
      finish(isStored)
      await flushPromises()
    }
    return { land: () => finishWith(true), fail: () => finishWith(false) }
  })
}
