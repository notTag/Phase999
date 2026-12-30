// @vitest-environment happy-dom
import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { phase999Api } from '@/services/phase999Api'
import type { ProjectMetrics } from '@/shared/projectTypes'
import MetricsPanel from './MetricsPanel.vue'

const metricsOf = (projectPath: string): ProjectMetrics => ({
  projectPath,
  name: projectPath.replace('/code/', ''),
  closed: { today: 1, week: 2, month: 3, year: 4 },
  hasClosingLanes: true,
  prs: { open: 5, merged: { today: 6, week: 7, month: 8, year: 9 } },
  agentsRunning: 1
})

const mountMetrics = (scope: 'dashboard' | 'board', projectPaths: string[]) =>
  mount(MetricsPanel, { props: { scope, projectPaths } })

const rowNames = (wrapper: ReturnType<typeof mountMetrics>) =>
  wrapper.findAll('th[scope="row"]').map((name) => name.text())

const reportButton = (wrapper: ReturnType<typeof mountMetrics>) =>
  wrapper.findAll('button').find((button) => button.text() === 'Generate report')

describe('MetricsPanel', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.spyOn(phase999Api, 'getMetrics').mockImplementation(async (projectPaths) => projectPaths.map(metricsOf))
    vi.spyOn(phase999Api, 'canGenerateMetricsReport').mockReturnValue(true)
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('loads on mount and again on ↻, with a Total row on the Dashboard', async () => {
    const wrapper = mountMetrics('dashboard', ['/code/alpha', '/code/beta'])
    await flushPromises()
    expect(rowNames(wrapper)).toEqual(['alpha', 'beta', 'Total'])

    await wrapper.get('[title="Pull fresh numbers"]').trigger('click')
    expect(phase999Api.getMetrics).toHaveBeenCalledTimes(2)
  })

  it('clears old rows at once and reloads once after quick path changes', async () => {
    const wrapper = mountMetrics('dashboard', ['/code/alpha'])
    await flushPromises()

    await wrapper.setProps({ projectPaths: ['/code/beta'] })
    expect(rowNames(wrapper)).toEqual([])
    await wrapper.setProps({ projectPaths: ['/code/gamma'] })
    await vi.advanceTimersByTimeAsync(300)

    expect(phase999Api.getMetrics).toHaveBeenCalledTimes(2)
    expect(rowNames(wrapper)).toEqual(['gamma', 'Total'])
  })

  it('drops a pending reload when it unmounts', async () => {
    const wrapper = mountMetrics('dashboard', ['/code/alpha'])
    await wrapper.setProps({ projectPaths: ['/code/beta'] })
    wrapper.unmount()
    await vi.advanceTimersByTimeAsync(300)

    expect(phase999Api.getMetrics).toHaveBeenCalledTimes(1)
  })

  it('says so when no project matches the filters', async () => {
    const wrapper = mountMetrics('dashboard', [])
    await flushPromises()

    expect(wrapper.text()).toContain('No projects match the current filters.')
    expect(phase999Api.getMetrics).not.toHaveBeenCalled()
  })

  it('offers Generate report on a board but not on the Dashboard with one project', async () => {
    const board = mountMetrics('board', ['/code/alpha'])
    const dashboard = mountMetrics('dashboard', ['/code/alpha'])
    await flushPromises()

    expect(reportButton(board)).toBeDefined()
    expect(reportButton(dashboard)).toBeUndefined()
  })
})
