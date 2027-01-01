// @vitest-environment happy-dom
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent } from 'vue'
import DashboardOpenTabModal from '@/components/DashboardOpenTabModal.vue'
import MetricsPanel from '@/components/MetricsPanel.vue'
import { phase999Api } from '@/services/phase999Api'
import { createSeedState, type ProjectRecord } from '@/shared/projectTypes'
import { failEverySave } from '@/stores/failingSaves'
import { useProjectsStore } from '@/stores/projects'
import { selectedSettingsSection, uiDemoPanelOpen } from '@/uiDemo'
import DashboardView from './DashboardView.vue'

vi.mock('vue-router', () => ({ useRouter: () => ({ push: vi.fn() }) }))

const projectNamed = (name: string, changes: Partial<ProjectRecord> = {}): ProjectRecord => ({
  ...createSeedState().snapshot.projects[0],
  path: `/code/${name}`,
  name,
  status: 'active',
  priority: 'medium',
  ...changes
})

const projects = [
  projectNamed('alpha'),
  projectNamed('beta', { priority: 'high' }),
  projectNamed('gamma'),
  projectNamed('delta', { status: 'paused' })
]

const closeConfirmOnEscape = vi.fn()
const OpenTabModalStub = defineComponent({
  props: { projects: { type: Array, required: true } },
  setup: (_props, { expose }) => {
    expose({ closeConfirmOnEscape })
    return () => null
  }
})

const mountDashboard = async (stubs: Record<string, boolean> = {}) => {
  const dashboard = mount(DashboardView, {
    attachTo: document.body,
    global: { stubs: { DashboardOpenTabModal: OpenTabModalStub, UiSettingsPanel: true, MetricsPanel: true, OpenInPicker: true, ThemePicker: true, ...stubs } }
  })
  await flushPromises()
  return dashboard
}
type Dashboard = Awaited<ReturnType<typeof mountDashboard>>
const openTabButton = (dashboard: Dashboard) =>
  dashboard.findAll('button').find((button) => button.text().endsWith('Open Tab'))
const openModal = async (dashboard: Dashboard) => {
  await openTabButton(dashboard)!.trigger('click')
  return dashboard.getComponent(DashboardOpenTabModal)
}
const pressKey = async (key: string) => {
  window.dispatchEvent(new KeyboardEvent('keydown', { key, cancelable: true }))
  await flushPromises()
}

let mounted: Dashboard

beforeEach(() => {
  closeConfirmOnEscape.mockReset().mockReturnValue(false)
  setActivePinia(createPinia())
  const store = useProjectsStore()
  vi.spyOn(store, 'load').mockResolvedValue(undefined)
  store.loaded = true
  const seed = createSeedState()
  store.state = { ...seed, scanDirectories: ['/code'], snapshot: { ...seed.snapshot, projects } }
  vi.spyOn(phase999Api, 'canFocusTerminalTab').mockReturnValue(true)
  vi.spyOn(phase999Api, 'getMetrics').mockResolvedValue([])
})

afterEach(() => {
  mounted.unmount()
  uiDemoPanelOpen.value = false
  selectedSettingsSection.value = 'display'
  vi.restoreAllMocks()
})

describe('Dashboard Open Tab', () => {
  it('passes the filtered projects in sort order, even with a card expanded', async () => {
    mounted = await mountDashboard()
    await mounted.findAll('.project-card')[1].trigger('click')
    expect(mounted.findAll('.project-card h2').map((heading) => heading.text())).toEqual(['gamma', 'beta', 'alpha'])

    const modal = await openModal(mounted)
    expect(modal.props('projects').map(({ name }) => name)).toEqual(['beta', 'gamma', 'alpha'])
  })

  it('follows a filter change on the next open', async () => {
    mounted = await mountDashboard()
    const highPriority = mounted.findAll('.metric').find((tile) => tile.text().startsWith('High Priority'))
    await highPriority!.trigger('click')
    const modal = await openModal(mounted)
    expect(modal.props('projects')).toEqual([{ path: '/code/beta', name: 'beta' }])
  })

  it('closes only the modal on Escape and returns focus to the button', async () => {
    mounted = await mountDashboard()
    await mounted.findAll('.project-card')[0].trigger('click')
    uiDemoPanelOpen.value = true
    await openModal(mounted)
    await pressKey('Escape')

    expect(mounted.findComponent(DashboardOpenTabModal).exists()).toBe(false)
    expect(uiDemoPanelOpen.value).toBe(true)
    expect(mounted.find('.project-card.expanded').exists()).toBe(true)
    expect(document.activeElement).toBe(openTabButton(mounted)!.element)
  })

  it('lets Escape close a confirmation first and keeps the modal open', async () => {
    mounted = await mountDashboard()
    await openModal(mounted)
    closeConfirmOnEscape.mockReturnValueOnce(true)
    await pressKey('Escape')
    expect(mounted.findComponent(DashboardOpenTabModal).exists()).toBe(true)
    await pressKey('Escape')
    expect(mounted.findComponent(DashboardOpenTabModal).exists()).toBe(false)
  })

  it('leaves the cards alone on arrow keys while the modal is open', async () => {
    mounted = await mountDashboard()
    await openModal(mounted)
    const focusedBefore = document.activeElement
    await pressKey('ArrowDown')
    expect(document.activeElement).toBe(focusedBefore)
  })

  it('waits for the projects to load before it can be opened', async () => {
    const store = useProjectsStore()
    store.loaded = false
    mounted = await mountDashboard()
    expect(openTabButton(mounted)!.attributes('disabled')).toBeDefined()

    store.loaded = true
    await flushPromises()
    expect(openTabButton(mounted)!.attributes('disabled')).toBeUndefined()
  })

  it('hides the button when terminal tabs cannot be focused', async () => {
    vi.mocked(phase999Api.canFocusTerminalTab).mockReturnValue(false)
    mounted = await mountDashboard()
    expect(openTabButton(mounted)).toBeUndefined()
  })
})

describe('Dashboard metrics', () => {
  const settingsStubs = { UiSettingsPanel: false, MachineSettings: true }

  it('passes the filtered project paths to Metrics in Settings and follows a filter change', async () => {
    selectedSettingsSection.value = 'metrics'
    mounted = await mountDashboard(settingsStubs)
    uiDemoPanelOpen.value = true
    await flushPromises()
    const metricsPanel = mounted.getComponent(MetricsPanel)
    expect(metricsPanel.props()).toMatchObject({
      scope: 'dashboard',
      projectPaths: ['/code/alpha', '/code/beta', '/code/gamma']
    })

    const highPriority = mounted.findAll('.metric').find((tile) => tile.text().startsWith('High Priority'))
    await highPriority!.trigger('click')
    expect(metricsPanel.props('projectPaths')).toEqual(['/code/beta'])
  })

  it('pulls no metrics while another Settings section shows', async () => {
    selectedSettingsSection.value = 'ui'
    mounted = await mountDashboard({ ...settingsStubs, MetricsPanel: false })
    uiDemoPanelOpen.value = true
    await flushPromises()
    expect(phase999Api.getMetrics).not.toHaveBeenCalled()

    selectedSettingsSection.value = 'metrics'
    await flushPromises()
    expect(phase999Api.getMetrics).toHaveBeenCalledTimes(1)
  })
})

describe('Dashboard cards', () => {
  it('closes Settings before the expanded card on Escape', async () => {
    mounted = await mountDashboard()
    await mounted.findAll('.project-card')[0].trigger('click')
    uiDemoPanelOpen.value = true
    await pressKey('Escape')
    expect(uiDemoPanelOpen.value).toBe(false)
    expect(mounted.find('.project-card.expanded').exists()).toBe(true)
    await pressKey('Escape')
    expect(mounted.find('.project-card.expanded').exists()).toBe(false)
  })

  it('shows HTML in a README as text and links only to web pages', async () => {
    const store = useProjectsStore()
    vi.spyOn(store, 'loadReadme').mockResolvedValue(undefined)
    const content = '# Hi <img src=x onerror=alert(1)>\n[site](https://example.com) [trap](javascript:alert(1))'
    store.readmes = { '/code/beta': { loading: false, error: null, fileName: 'README.md', content } }
    mounted = await mountDashboard()
    await mounted.findAll('.project-card')[0].trigger('click')
    await mounted.findAll('.tab-button').find((tab) => tab.text() === 'README')!.trigger('click')
    const readme = mounted.get('.markdown-body')
    expect(readme.text()).toContain('Hi <img src=x onerror=alert(1)>')
    expect(readme.find('img').exists()).toBe(false)
    expect(readme.findAll('a').map((link) => link.attributes('href'))).toEqual(['https://example.com'])
  })
})

describe('Dashboard scan folders', () => {
  const addFolder = async () => {
    vi.spyOn(useProjectsStore(), 'pickDirectory').mockResolvedValue('/new')
    mounted = await mountDashboard()
    await mounted.findAll('button').find((button) => button.text() === 'Add')!.trigger('click')
    await flushPromises()
  }

  const scanThat = (outcome: { error?: string; notice?: string }) => {
    const store = useProjectsStore()
    return vi.spyOn(store, 'scan').mockImplementation(async () => {
      store.error = outcome.error ?? null
      store.notice = outcome.notice ?? null
      return !outcome.error
    })
  }

  it.each(['Scan found 4 projects.', 'Scan cancelled.'])('keeps the error of an unsaved folder next to "%s" (#350)', async (notice) => {
    const scan = scanThat({ notice })
    const { expectTriedThriceAndLoggedOnce } = failEverySave()

    await addFolder()

    expect(scan).toHaveBeenCalledTimes(1)
    expect(useProjectsStore().notice).toBe(notice)
    expectTriedThriceAndLoggedOnce()
  })

  it("shows the scan's own error over that of an unsaved folder (#350)", async () => {
    scanThat({ error: 'disk gone' })
    failEverySave()

    await addFolder()

    expect(useProjectsStore().error).toBe('disk gone')
  })
})
