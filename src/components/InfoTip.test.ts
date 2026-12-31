// @vitest-environment happy-dom
import { mount } from '@vue/test-utils'
import { createSSRApp, h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import InfoTip from './InfoTip.vue'

const renderTip = () => {
  const app = createSSRApp({ render: () => h(InfoTip, { text: 'Explains the field' }) })
  return renderToString(app)
}

describe('InfoTip', () => {
  it('renders the text in a tooltip the button describes itself with', async () => {
    const html = await renderTip()

    const describedBy = html.match(/aria-describedby="([^"]+)"/)?.[1]
    const tooltipId = html.match(/id="([^"]+)"[^>]*role="tooltip"/)?.[1]

    expect(html).toContain('Explains the field')
    expect(describedBy).toBeTruthy()
    expect(describedBy).toBe(tooltipId)
  })

  it('renders the bubble as a manual popover anchored to the button', async () => {
    const html = await renderTip()

    const buttonAnchor = html.match(/anchor-name:\s*([^;"]+)/)?.[1]
    const bubbleAnchor = html.match(/position-anchor:\s*([^;"]+)/)?.[1]

    const bubbleTag = html.match(/<span[^>]*role="tooltip"[^>]*>/)?.[0]

    expect(bubbleTag).toContain('popover="manual"')
    expect(buttonAnchor).toMatch(/^--tip-/)
    expect(bubbleAnchor).toBe(buttonAnchor)
  })
})

describe('InfoTip bubble', () => {
  let isBubbleShown = false
  const originalTogglePopover = HTMLElement.prototype.togglePopover

  beforeEach(() => {
    isBubbleShown = false
    HTMLElement.prototype.togglePopover = (force) => (isBubbleShown = Boolean(force))
  })

  afterEach(() => {
    HTMLElement.prototype.togglePopover = originalTogglePopover
  })

  const mountTip = () => mount(InfoTip, { props: { text: 'Explains the field' }, attachTo: document.body })
  const pressEscape = () => {
    const escape = new KeyboardEvent('keydown', { key: 'Escape' })
    const stopPropagation = vi.spyOn(escape, 'stopPropagation')
    window.dispatchEvent(escape)
    return stopPropagation
  }

  it('closes on Escape and stays closed until the pointer comes back', async () => {
    const tip = mountTip()
    await tip.trigger('mouseenter')
    expect(isBubbleShown).toBe(true)
    expect(pressEscape()).not.toHaveBeenCalled()
    expect(isBubbleShown).toBe(false)
    await tip.get('button').trigger('focus')
    expect(isBubbleShown).toBe(false)
    await tip.trigger('mouseleave')
    await tip.trigger('mouseenter')
    expect(isBubbleShown).toBe(true)
    tip.unmount()
  })

  it('keeps Escape to itself only while keyboard focus shows the bubble', async () => {
    const tip = mountTip()
    const button = tip.get('button')
    vi.spyOn(button.element, 'matches').mockReturnValue(true)
    await button.trigger('focus')
    expect(isBubbleShown).toBe(true)
    expect(pressEscape()).toHaveBeenCalledOnce()
    expect(isBubbleShown).toBe(false)
    expect(pressEscape()).not.toHaveBeenCalled()
    tip.unmount()
  })
})
