// @vitest-environment happy-dom
import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'

import ConfirmDeleteModal from '@/components/board/ConfirmDeleteModal.vue'
import OpenTabDialog from '@/components/OpenTabDialog.vue'

const mountDialog = () => mount(OpenTabDialog, { props: { title: 'Scan directories' }, slots: { default: '<code>/Users/me/Code</code>' } })
const heldEnterOn = (button: Element) => {
  const heldEnter = new KeyboardEvent('keydown', { key: 'Enter', repeat: true, cancelable: true })
  button.dispatchEvent(heldEnter)
  return heldEnter
}

describe('#470 OpenTabDialog', () => {
  it('closes on a press and click on the backdrop', async () => {
    const dialog = mountDialog()
    await dialog.trigger('pointerdown')
    await dialog.trigger('click')
    expect(dialog.emitted('close')).toHaveLength(1)
  })

  it('stays open when text selected inside is released over the backdrop', async () => {
    const dialog = mountDialog()
    await dialog.get('code').trigger('pointerdown')
    await dialog.trigger('click')
    expect(dialog.emitted('close')).toBeUndefined()
  })

  it('ignores the held Enter that opened it', () => {
    expect(heldEnterOn(mountDialog().get('button[aria-label="Close"]').element).defaultPrevented).toBe(true)
  })

  it('ignores the held Enter that opened a confirmation', () => {
    const confirmation = mount(ConfirmDeleteModal, { props: { eyebrow: 'Remove', questionId: 'question' } })
    expect(heldEnterOn(confirmation.get('button').element).defaultPrevented).toBe(true)
  })
})
