// @vitest-environment happy-dom
import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { isHeldEnterIgnored } from '@/heldEnterHarness'
import { selectedSettingsSection } from '@/uiDemo'

import UiSettingsPanel from './UiSettingsPanel.vue'

const stubBridge = (savedLimit = 3, renderingForcedOff = false) => {
  const bridge = {
    hardwareAccelerationStatus: vi.fn(async () => ({
      saved: true,
      launchedWith: !renderingForcedOff,
      forcedOff: renderingForcedOff,
      canRelaunch: true
    })),
    agentStartLimit: vi.fn(async () => savedLimit),
    setAgentStartLimit: vi.fn(async (limit: number) => limit)
  }
  Object.assign(window, { phase999: bridge })
  return bridge
}

const openUiSettings = async () => {
  selectedSettingsSection.value = 'ui'
  const panel = mount(UiSettingsPanel, { attachTo: document.body, global: { stubs: { MachineSettings: true } } })
  await flushPromises()
  return panel
}

type Panel = Awaited<ReturnType<typeof openUiSettings>>

const fieldOf = (panel: Panel) => panel.get<HTMLInputElement>('#agent-start-limit')
const shownLimit = (panel: Panel) => fieldOf(panel).element.value
const buttonOf = (panel: Panel, action: 'Decrease' | 'Increase') =>
  panel.get(`[aria-label="${action} agents starting at once"]`)
const press = async (panel: Panel, action: 'Decrease' | 'Increase') => {
  await buttonOf(panel, action).trigger('click')
  await flushPromises()
}
const type = async (panel: Panel, text: string) => {
  const field = fieldOf(panel)
  field.element.value = text
  await field.trigger('change')
  await flushPromises()
}

describe('agents starting at once setting (#435)', () => {
  afterEach(() => {
    document.body.innerHTML = ''
    Reflect.deleteProperty(window, 'phase999')
    selectedSettingsSection.value = 'display'
  })

  it('is hidden in the web build', async () => {
    const panel = await openUiSettings()
    expect(panel.find('.agent-start-limit').exists()).toBe(false)
  })

  it('stays when rendering is forced off', async () => {
    stubBridge(4, true)
    const panel = await openUiSettings()
    expect(panel.find('.hardware-acceleration').exists()).toBe(false)
    expect(shownLimit(panel)).toBe('4')
  })

  it('saves each step and typed number at once and reads it out', async () => {
    const bridge = stubBridge()
    const panel = await openUiSettings()
    await press(panel, 'Increase')
    expect(shownLimit(panel)).toBe('4')
    expect(panel.get('.agent-start-limit [aria-live]').text()).toBe('4 agents')
    await press(panel, 'Decrease')
    await type(panel, '1')
    expect(panel.get('.agent-start-limit [aria-live]').text()).toBe('1 agent')
    expect(bridge.setAgentStartLimit.mock.calls).toEqual([[4], [3], [1]])
  })

  it('keeps stepping while Enter is held (#459)', async () => {
    stubBridge()
    const panel = await openUiSettings()
    expect(isHeldEnterIgnored(buttonOf(panel, 'Decrease').element)).toBe(false)
    expect(isHeldEnterIgnored(buttonOf(panel, 'Increase').element)).toBe(false)
  })

  it.each([
    [1, 'Decrease'],
    [10, 'Increase']
  ] as const)('at %i, %s is off but keeps focus', async (limit, action) => {
    const bridge = stubBridge(limit)
    const panel = await openUiSettings()
    expect(buttonOf(panel, action).attributes('aria-disabled')).toBe('true')
    expect(buttonOf(panel, action).attributes('disabled')).toBeUndefined()
    await press(panel, action)
    expect(bridge.setAgentStartLimit).not.toHaveBeenCalled()
  })

  it.each(['', '0', '11', '2.5', '-1'])('goes back to the saved number for %j', async (text) => {
    const bridge = stubBridge()
    const panel = await openUiSettings()
    await type(panel, text)
    expect(shownLimit(panel)).toBe('3')
    expect(bridge.setAgentStartLimit).not.toHaveBeenCalled()
    expect(panel.find('[role="alert"]').exists()).toBe(false)
  })

  it('shows a failed save, goes back, and clears the error on the next change', async () => {
    const bridge = stubBridge()
    bridge.setAgentStartLimit.mockRejectedValueOnce(new Error('EACCES'))
    const panel = await openUiSettings()
    await type(panel, '7')
    expect(shownLimit(panel)).toBe('3')
    expect(panel.get('[role="alert"]').text()).toBe("Couldn't save: EACCES. The setting wasn't changed. Try again.")
    await press(panel, 'Increase')
    expect(shownLimit(panel)).toBe('4')
    expect(panel.find('[role="alert"]').exists()).toBe(false)
  })

  it('ignores changes while a save is running', async () => {
    const bridge = stubBridge()
    let finishSave: (limit: number) => void = () => undefined
    bridge.setAgentStartLimit.mockImplementationOnce(() => new Promise((resolve) => (finishSave = resolve)))
    const panel = await openUiSettings()
    await press(panel, 'Increase')
    await press(panel, 'Increase')
    await type(panel, '9')
    finishSave(4)
    await flushPromises()
    expect(bridge.setAgentStartLimit.mock.calls).toEqual([[4]])
    expect(shownLimit(panel)).toBe('4')
  })

  it('leaves the field on Esc without closing Settings', async () => {
    stubBridge()
    const closeSettings = vi.fn()
    window.addEventListener('keydown', closeSettings)
    const panel = await openUiSettings()
    fieldOf(panel).element.focus()
    await fieldOf(panel).trigger('keydown', { key: 'Escape' })
    window.removeEventListener('keydown', closeSettings)
    expect(document.activeElement).not.toBe(fieldOf(panel).element)
    expect(closeSettings).not.toHaveBeenCalled()
  })

  it('shows a number saved in another window when this one gets the focus', async () => {
    const bridge = stubBridge()
    const panel = await openUiSettings()
    bridge.agentStartLimit.mockResolvedValue(8)
    window.dispatchEvent(new Event('focus'))
    await flushPromises()
    expect(shownLimit(panel)).toBe('8')
    await press(panel, 'Increase')
    expect(bridge.setAgentStartLimit).toHaveBeenCalledWith(9)
  })

  it('is left alone by Reset appearance', async () => {
    const bridge = stubBridge(6)
    const panel = await openUiSettings()
    await panel.findAll('button').find((button) => button.text() === 'Reset appearance')!.trigger('click')
    expect(shownLimit(panel)).toBe('6')
    expect(bridge.setAgentStartLimit).not.toHaveBeenCalled()
  })
})
