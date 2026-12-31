// @vitest-environment happy-dom
import { mount } from '@vue/test-utils'
import { expect, it, vi } from 'vitest'

import SupportButton from './SupportButton.vue'

it('#379 is named "Support" and opens the payment link', async () => {
  const openWindow = vi.spyOn(window, 'open').mockReturnValue(null)
  const button = mount(SupportButton).get('button')

  const spokenLabel = button.element.cloneNode(true) as HTMLElement
  spokenLabel.querySelectorAll('[aria-hidden="true"]').forEach((hidden) => hidden.remove())
  expect(spokenLabel.textContent?.trim()).toBe('Support')

  await button.trigger('click')

  const paymentLink = 'https://buy.stripe.com/14A00j1dFcBv2FUdYcgjC02'
  expect(openWindow).toHaveBeenCalledExactlyOnceWith(paymentLink, '_blank', 'noreferrer')
})
