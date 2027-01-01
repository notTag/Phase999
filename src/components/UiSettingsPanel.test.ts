// @vitest-environment happy-dom
import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { UI_DEMO_CONTROLS, defaultUiDemoValues, selectedSettingsSection, uiDemoValues } from '@/uiDemo'
import UiSettingsPanel from './UiSettingsPanel.vue'

const mountPanel = (slots: Record<string, string> = {}) =>
  mount(UiSettingsPanel, { slots, global: { stubs: { MachineSettings: true } } })

const groupHeadings = (wrapper: ReturnType<typeof mountPanel>) =>
  wrapper.findAll('.settings-sidebar-group-heading').map((heading) => heading.text())

const controlLabels = (wrapper: ReturnType<typeof mountPanel>) =>
  wrapper.findAll('.ui-demo-row > span').map((label) => label.text())

const selectedItem = (wrapper: ReturnType<typeof mountPanel>) => wrapper.find('.settings-sidebar-item.selected').text()

describe('UiSettingsPanel', () => {
  afterEach(() => {
    selectedSettingsSection.value = 'display'
  })

  it('hides Board Settings and falls back to UI Settings without board slots, keeping the shared selection', () => {
    selectedSettingsSection.value = 'display'
    const wrapper = mountPanel()

    expect(groupHeadings(wrapper)).toEqual(['UI Settings', 'App Settings'])
    expect(selectedItem(wrapper)).toContain('UI Settings')
    expect(controlLabels(wrapper)).toEqual(['Modal radius', 'Button radius', 'Modal opacity %'])
    expect(selectedSettingsSection.value).toBe('display')
  })

  it('preserves board values when resetting the dashboard and resets everything on the board', async () => {
    selectedSettingsSection.value = 'ui'
    const slots = { display: '<p>display</p>' }
    const board = mountPanel(slots)
    expect(controlLabels(board)).toEqual(
      UI_DEMO_CONTROLS.filter((control) => control.key !== 'activeSessionPulseRate').map((control) => control.label)
    )
    await board.get('[aria-label="Swimlane radius value"]').setValue('15')
    await board.get('[aria-label="Button radius value"]').setValue('12')
    board.unmount()

    const dashboard = mountPanel({ metrics: '<p>metrics</p>' })
    expect(uiDemoValues.buttonRadius).toBe(12)
    await dashboard.get('.ui-demo-body button.secondary').trigger('click')
    const stored = JSON.parse(localStorage.getItem('phase999-ui-demo') ?? '{}')
    expect(stored.values).toEqual({ ...defaultUiDemoValues(), laneRadius: 15 })
    dashboard.unmount()

    const reopened = mountPanel(slots)
    expect(uiDemoValues.laneRadius).toBe(15)
    await reopened.get('.ui-demo-body button.secondary').trigger('click')
    expect(uiDemoValues).toEqual(defaultUiDemoValues())
    reopened.unmount()
    localStorage.clear()
  })

  it('shows the pulse rate only with Glowing border, keeps its value, and resets it while hidden', async () => {
    selectedSettingsSection.value = 'ui'
    const wrapper = mountPanel({ display: '<p>display</p>' })
    const pulseRateBox = '[aria-label="Pulse rate (per min) value"]'
    const lookSelect = () => wrapper.findAll<HTMLSelectElement>('.ui-demo-row select').at(-1)!

    expect(lookSelect().element.value).toBe('dot')
    expect(wrapper.find(pulseRateBox).exists()).toBe(false)

    await lookSelect().setValue('glow')
    expect(controlLabels(wrapper).slice(-2)).toEqual(['Active session', 'Pulse rate (per min)'])
    await wrapper.get(pulseRateBox).setValue('90')
    expect(document.documentElement.style.getPropertyValue('--ui-active-session-pulse-rate')).toBe('90')
    const stored = JSON.parse(localStorage.getItem('phase999-ui-demo') ?? '{}')
    expect(stored.values).toMatchObject({ activeSession: 'glow', activeSessionPulseRate: 90 })

    await lookSelect().setValue('dot')
    expect(wrapper.find(pulseRateBox).exists()).toBe(false)
    expect(uiDemoValues.activeSessionPulseRate).toBe(90)

    await wrapper.get('.ui-demo-body button.secondary').trigger('click')
    expect(uiDemoValues).toEqual(defaultUiDemoValues())
    wrapper.unmount()
    localStorage.clear()
  })

  it.each([
    ['', 12],
    ['999', 24],
    ['-5', 0]
  ])('turns "%s" typed as a radius into %i', async (typed, savedRadius) => {
    selectedSettingsSection.value = 'ui'
    uiDemoValues.buttonRadius = 12
    const wrapper = mountPanel()
    const radius = wrapper.get<HTMLInputElement>('[aria-label="Button radius value"]')
    await radius.setValue(typed)
    expect(uiDemoValues.buttonRadius).toBe(savedRadius)
    expect(radius.element.value).toBe(String(savedRadius))
    wrapper.unmount()
    Object.assign(uiDemoValues, defaultUiDemoValues())
    localStorage.clear()
  })

  it('shows all three groups and the board selection when board slots are passed', () => {
    selectedSettingsSection.value = 'metrics'
    const wrapper = mountPanel({ display: '<p>display</p>', metrics: '<p class="metrics-slot">metrics</p>', autoRun: '<p>auto</p>' })

    expect(groupHeadings(wrapper)).toEqual(['Board Settings', 'UI Settings', 'App Settings'])
    expect(selectedItem(wrapper)).toContain('Metrics')
    expect(wrapper.find('.metrics-slot').exists()).toBe(true)
  })

  it('shows only Metrics under Dashboard Settings and app-wide knobs when metrics is the only slot', async () => {
    selectedSettingsSection.value = 'metrics'
    const wrapper = mountPanel({ metrics: '<p class="metrics-slot">metrics</p>' })
    const dashboardGroup = wrapper.get('[aria-labelledby="settings-group-dashboard"]')

    expect(groupHeadings(wrapper)).toEqual(['Dashboard Settings', 'UI Settings', 'App Settings'])
    expect(dashboardGroup.findAll('button')).toHaveLength(1)
    expect(selectedItem(wrapper)).toContain('Metrics')
    expect(wrapper.find('.metrics-slot').exists()).toBe(true)

    selectedSettingsSection.value = 'ui'
    await flushPromises()
    expect(controlLabels(wrapper)).toEqual(['Modal radius', 'Button radius', 'Modal opacity %'])
    expect(wrapper.find('.metrics-slot').exists()).toBe(false)
  })

  it('falls back to UI Settings on the Dashboard and keeps a board-only selection for the board', () => {
    selectedSettingsSection.value = 'workflows'
    const wrapper = mountPanel({ metrics: '<p>metrics</p>' })

    expect(selectedItem(wrapper)).toContain('UI Settings')
    expect(selectedSettingsSection.value).toBe('workflows')
  })

  it('reopens at a stored size that exactly fits the window minus the margin', async () => {
    const storedSize = { width: window.innerWidth - 32, height: window.innerHeight - 32 }
    localStorage.setItem('ui-settings-panel-size', JSON.stringify(storedSize))
    const wrapper = mountPanel()
    await flushPromises()

    const panelStyle = (wrapper.element as HTMLElement).style
    expect(panelStyle.width).toBe(`${storedSize.width}px`)
    expect(panelStyle.height).toBe(`${storedSize.height}px`)
    wrapper.unmount()
    localStorage.clear()
  })

  it.each([
    { axis: 'width', storedSize: { width: window.innerWidth - 31, height: 400 } },
    { axis: 'height', storedSize: { width: 600, height: window.innerHeight - 31 } }
  ])('opens at the CSS default when the stored $axis exceeds the margin, and restores it in a larger window', async ({ storedSize }) => {
    const serializedSize = JSON.stringify(storedSize)
    localStorage.setItem('ui-settings-panel-size', serializedSize)
    const originalWidth = window.innerWidth
    const originalHeight = window.innerHeight
    const resizeWindow = async (width: number, height: number) => {
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: width })
      Object.defineProperty(window, 'innerHeight', { configurable: true, value: height })
      window.dispatchEvent(new Event('resize'))
      await flushPromises()
    }
    const wrapper = mountPanel()
    await flushPromises()
    const panelStyle = (wrapper.element as HTMLElement).style
    expect(panelStyle.width).toBe('')
    expect(panelStyle.height).toBe('')

    await resizeWindow(originalWidth + 200, originalHeight + 200)
    expect(panelStyle.width).toBe('')
    expect(panelStyle.height).toBe('')
    expect(localStorage.getItem('ui-settings-panel-size')).toBe(serializedSize)
    wrapper.unmount()

    const reopened = mountPanel()
    await flushPromises()
    const reopenedStyle = (reopened.element as HTMLElement).style
    expect(reopenedStyle.width).toBe(`${storedSize.width}px`)
    expect(reopenedStyle.height).toBe(`${storedSize.height}px`)
    reopened.unmount()
    await resizeWindow(originalWidth, originalHeight)
    localStorage.clear()
  })

  it('keeps the CSS default size when nothing usable is stored', async () => {
    localStorage.setItem('ui-settings-panel-size', 'not json')
    const wrapper = mountPanel()
    await flushPromises()

    expect((wrapper.element as HTMLElement).style.width).toBe('')
    localStorage.clear()
  })

  it('renders a resize handle on every edge and corner', () => {
    const wrapper = mountPanel()

    expect(wrapper.findAll('.panel-resize-handle')).toHaveLength(8)
  })

  it('stops a top-left drag at the window edge and stores the new size', async () => {
    const wrapper = mountPanel()
    await flushPromises()
    const handle = wrapper.find('.resize-nw')

    await handle.trigger('pointerdown', { button: 0, clientX: 500, clientY: 300, pointerId: 1 })
    await handle.trigger('pointermove', { clientX: -5000, clientY: -5000, pointerId: 1 })
    await handle.trigger('pointerup', { pointerId: 1 })

    const panelStyle = (wrapper.element as HTMLElement).style
    expect(panelStyle.left).toBe('0px')
    expect(panelStyle.top).toBe('0px')
    const storedSize = JSON.parse(localStorage.getItem('ui-settings-panel-size') ?? 'null')
    expect(storedSize).toEqual({ width: parseFloat(panelStyle.width), height: parseFloat(panelStyle.height) })
    localStorage.clear()
  })

  it('keeps the minimum height when growing the bottom edge with little room below', async () => {
    const wrapper = mountPanel()
    await flushPromises()
    const titlebar = wrapper.find('.ui-demo-titlebar')
    const nearBottom = window.innerHeight - 100
    await titlebar.trigger('pointerdown', { button: 0, clientX: 0, clientY: 0, pointerId: 1 })
    await titlebar.trigger('pointermove', { clientX: 0, clientY: nearBottom, pointerId: 1 })
    await titlebar.trigger('pointerup', { pointerId: 1 })
    const handle = wrapper.find('.resize-s')

    await handle.trigger('pointerdown', { button: 0, clientX: 500, clientY: 300, pointerId: 2 })
    await handle.trigger('pointermove', { clientX: 500, clientY: 310, pointerId: 2 })
    await handle.trigger('pointerup', { pointerId: 2 })

    const panelStyle = (wrapper.element as HTMLElement).style
    expect(parseFloat(panelStyle.height)).toBeGreaterThanOrEqual(280)
    expect(parseFloat(panelStyle.top) + parseFloat(panelStyle.height)).toBeLessThanOrEqual(window.innerHeight)
    localStorage.clear()
  })

  it('restores the stored size after the window shrinks and grows back', async () => {
    const storedSize = { width: 600, height: 400 }
    localStorage.setItem('ui-settings-panel-size', JSON.stringify(storedSize))
    const wrapper = mountPanel()
    await flushPromises()
    const originalWidth = window.innerWidth

    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 500 })
    window.dispatchEvent(new Event('resize'))
    await flushPromises()
    const panelStyle = (wrapper.element as HTMLElement).style
    expect(panelStyle.width).toBe('500px')

    Object.defineProperty(window, 'innerWidth', { configurable: true, value: originalWidth })
    window.dispatchEvent(new Event('resize'))
    await flushPromises()
    expect(panelStyle.width).toBe('600px')
    localStorage.clear()
  })
})
