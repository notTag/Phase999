// @vitest-environment happy-dom
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'

import ConfirmDeleteModal from '@/components/board/ConfirmDeleteModal.vue'
import OpenTabDialog from '@/components/OpenTabDialog.vue'
import { isHeldEnterIgnored } from '@/heldEnterHarness'

const mountDialog = () => mount(OpenTabDialog, { attachTo: document.body, props: { title: 'Scan directories' }, slots: { default: '<code>/Users/me/Code</code>' } })

enableAutoUnmount(afterEach)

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
    expect(isHeldEnterIgnored(mountDialog().get('button[aria-label="Close"]').element)).toBe(true)
  })

  it('ignores the held Enter that opened a confirmation', () => {
    const confirmation = mount(ConfirmDeleteModal, { attachTo: document.body, props: { eyebrow: 'Remove', questionId: 'question' } })
    expect(isHeldEnterIgnored(confirmation.get('button').element)).toBe(true)
  })
})
