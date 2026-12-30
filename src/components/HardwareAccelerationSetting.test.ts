// @vitest-environment happy-dom
import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { HardwareAccelerationStatus } from '@/shared/launchSettings'
import { selectedSettingsSection } from '@/uiDemo'

import UiSettingsPanel from './UiSettingsPanel.vue'

const stubBridge = (initial: Partial<HardwareAccelerationStatus> = {}) => {
  let status: HardwareAccelerationStatus = { saved: true, launchedWith: true, forcedOff: false, canRelaunch: true, ...initial }
  const bridge = {
    hardwareAccelerationStatus: vi.fn(async () => status),
    setHardwareAcceleration: vi.fn(async (saved: boolean) => (status = { ...status, saved })),
    relaunchApp: vi.fn(async () => {})
  }
  Object.assign(window, { phase999: bridge })
  return bridge
}

const openUiSettings = async (slots: Record<string, string> = {}) => {
  selectedSettingsSection.value = 'ui'
  const wrapper = mount(UiSettingsPanel, { slots, global: { stubs: { MachineSettings: true } } })
  await flushPromises()
  return wrapper
}

type Panel = Awaited<ReturnType<typeof openUiSettings>>

const checkboxOf = (panel: Panel) => panel.get<HTMLInputElement>('.hardware-acceleration input')
const toggle = async (panel: Panel, checked: boolean) => {
  await checkboxOf(panel).setValue(checked)
  await flushPromises()
}
const buttonNamed = (panel: Panel, name: string) => panel.findAll('button').find((button) => button.text() === name)

describe('hardware acceleration setting', () => {
  afterEach(() => {
    Reflect.deleteProperty(window, 'phase999')
    selectedSettingsSection.value = 'display'
  })

  it('is hidden in the web build, which keeps the Appearance heading', async () => {
    const panel = await openUiSettings()
    expect(panel.find('.hardware-acceleration').exists()).toBe(false)
    expect(panel.get('.ui-demo-body .eyebrow').text()).toBe('Appearance')
  })

  it.each([['dashboard', {}], ['board', { display: '<p>display</p>' }]])(
    'on the %s, shows a restart note only while the saved value differs from the launched one',
    async (_view, slots) => {
      stubBridge()
      const panel = await openUiSettings(slots)
      expect(checkboxOf(panel).element.checked).toBe(true)
      expect(panel.find('[role="status"]').exists()).toBe(false)

      await toggle(panel, false)
      expect(panel.get('[role="status"]').text()).toContain('Restart Phase999 to apply')
      panel.unmount()

      const reopened = await openUiSettings(slots)
      expect(checkboxOf(reopened).element.checked).toBe(false)
      expect(reopened.find('[role="status"]').exists()).toBe(true)

      await toggle(reopened, true)
      expect(reopened.find('[role="status"]').exists()).toBe(false)
    }
  )

  it('restarts once and says so', async () => {
    const bridge = stubBridge({ saved: false })
    const panel = await openUiSettings()
    await buttonNamed(panel, 'Restart now')!.trigger('click')
    expect(bridge.relaunchApp).toHaveBeenCalledTimes(1)
    expect(buttonNamed(panel, 'Restarting…')!.attributes('disabled')).toBeDefined()
  })

  it('says why a restart failed and lets the user try again', async () => {
    const bridge = stubBridge({ saved: false })
    bridge.relaunchApp.mockRejectedValueOnce(new Error("Error invoking remote method 'app:relaunch': Error: app is busy"))
    const panel = await openUiSettings()
    await buttonNamed(panel, 'Restart now')!.trigger('click')
    await flushPromises()
    expect(panel.get('[role="alert"]').text()).toBe("Couldn't restart: app is busy")
    expect(buttonNamed(panel, 'Restart now')!.attributes('disabled')).toBeUndefined()
  })

  it('leaves out the restart button when the app cannot relaunch itself', async () => {
    stubBridge({ saved: false, canRelaunch: false })
    const panel = await openUiSettings()
    expect(panel.get('[role="status"]').text()).toBe('Restart Phase999 to apply')
    expect(buttonNamed(panel, 'Restart now')).toBeUndefined()
  })

  it.each([true, false])('is hidden when forced off at launch, whatever was saved (%s)', async (saved) => {
    stubBridge({ saved, launchedWith: false, forcedOff: true })
    const panel = await openUiSettings()
    expect(panel.find('.hardware-acceleration').exists()).toBe(false)
    expect(panel.get('.ui-demo-body .eyebrow').text()).toBe('Appearance')
  })

  it('reverts a failed save, keeps a pending restart note, and clears the error on the next change', async () => {
    const bridge = stubBridge({ saved: false })
    bridge.setHardwareAcceleration.mockRejectedValueOnce(
      new Error("Error invoking remote method 'launch-settings:set': Error: EACCES: permission denied")
    )
    const panel = await openUiSettings()
    await toggle(panel, true)
    expect(checkboxOf(panel).element.checked).toBe(false)
    expect(panel.get('[role="alert"]').text()).toBe(
      "Couldn't save: EACCES: permission denied. The setting wasn't changed. Try again."
    )
    expect(panel.find('[role="status"]').exists()).toBe(true)

    await toggle(panel, true)
    expect(panel.find('[role="alert"]').exists()).toBe(false)
    expect(checkboxOf(panel).element.checked).toBe(true)
  })

  it('is left alone by Reset appearance', async () => {
    const bridge = stubBridge({ saved: false })
    const panel = await openUiSettings()
    await buttonNamed(panel, 'Reset appearance')!.trigger('click')
    await flushPromises()
    expect(bridge.setHardwareAcceleration).not.toHaveBeenCalled()
    expect(checkboxOf(panel).element.checked).toBe(false)
  })
})
