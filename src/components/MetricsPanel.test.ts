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

  const footerCells = (wrapper: ReturnType<typeof mountMetrics>) => wrapper.findAll('tfoot td').map((cell) => cell.text())

  it('adds up every project in the Total row', async () => {
    const wrapper = mountMetrics('dashboard', ['/code/alpha', '/code/beta'])
    await flushPromises()
    expect(footerCells(wrapper)).toEqual(['2', '4', '6', '8', '10', '12', '14', '16', '18', '2'])
  })

  it.each([
    ['a repository that failed to load', { prs: { error: 'Bad credentials' } }, ['2', '4', '6', '8', '—', '2'], 'Bad credentials'],
    ['a project without a repository', { prs: undefined }, ['2', '4', '6', '8', '5', '6', '7', '8', '9', '2'], 'No GitHub repo']
  ])('shows %s as a dash and totals only what is known', async (_case, changes, totals, reason) => {
    vi.mocked(phase999Api.getMetrics).mockResolvedValueOnce([metricsOf('/code/alpha'), { ...metricsOf('/code/beta'), ...changes }])
    const wrapper = mountMetrics('dashboard', ['/code/alpha', '/code/beta'])
    await flushPromises()
    expect(wrapper.get('tbody .metrics-unavailable').attributes('title')).toBe(reason)
    expect(footerCells(wrapper)).toEqual(totals)
  })

  it('shows why loading failed, until a reload works', async () => {
    vi.mocked(phase999Api.getMetrics).mockRejectedValueOnce(new Error('Database is locked'))
    const wrapper = mountMetrics('dashboard', ['/code/alpha'])
    await flushPromises()
    expect(wrapper.get('.metrics-error').text()).toBe('Database is locked')
    await wrapper.get('[title="Pull fresh numbers"]').trigger('click')
    await flushPromises()
    expect(wrapper.find('.metrics-error').exists()).toBe(false)
    expect(rowNames(wrapper)).toEqual(['alpha', 'Total'])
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

  const openReportForm = async () => {
    const board = mountMetrics('board', ['/code/alpha'])
    await flushPromises()
    await reportButton(board)!.trigger('click')
    const [start, end] = board.findAll('input[type="date"]')
    return { board, start, end }
  }

  it('asks for the picked file type and dates, then says where the report was saved', async () => {
    const generateReport = vi.spyOn(phase999Api, 'generateMetricsReport').mockResolvedValue({ path: '/tmp/alpha.csv' })
    const { board, start } = await openReportForm()
    await board.get('input[value="csv"]').setValue(true)
    await start.setValue('2026-01-02')
    await board.get('form').trigger('submit')
    await flushPromises()
    expect(generateReport.mock.calls).toEqual([[{ projectPath: '/code/alpha', format: 'csv', start: '2026-01-02', end: undefined }]])
    expect(board.text()).toContain('Saved to /tmp/alpha.csv')
    expect(board.find('form').exists()).toBe(false)
  })

  it('refuses a start date after the end date', async () => {
    const { board, start, end } = await openReportForm()
    await start.setValue('2026-02-01')
    await end.setValue('2026-01-01')
    expect(board.text()).toContain('Start date is after end date.')
    expect(board.get('button[type="submit"]').attributes('disabled')).toBeDefined()
    await end.setValue('2026-02-01')
    expect(board.get('button[type="submit"]').attributes('disabled')).toBeUndefined()
  })

  it('keeps the form open and says why when the report fails', async () => {
    vi.spyOn(phase999Api, 'generateMetricsReport').mockRejectedValue(new Error('Disk full'))
    const { board } = await openReportForm()
    await board.get('form').trigger('submit')
    await flushPromises()
    expect(board.get('.metrics-error').text()).toBe('Disk full')
    expect(board.find('form').exists()).toBe(true)
  })
})
