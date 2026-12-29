// @vitest-environment happy-dom
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent } from 'vue'
import DashboardOpenTabModal from '@/components/DashboardOpenTabModal.vue'
import { phase999Api } from '@/services/phase999Api'
import { createSeedState, type ProjectRecord } from '@/shared/projectTypes'
import { useProjectsStore } from '@/stores/projects'
import { uiDemoPanelOpen } from '@/uiDemo'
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

const mountDashboard = async () => {
  const dashboard = mount(DashboardView, {
    attachTo: document.body,
    global: { stubs: { DashboardOpenTabModal: OpenTabModalStub, UiSettingsPanel: true, MetricsPanel: true, OpenInPicker: true, ThemePicker: true } }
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
