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
  dashboard.findAll('button').find((button) => button.text().endsWith('Active Sessions'))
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

describe('Dashboard Active Sessions', () => {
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
    await mounted.get('button[aria-label="Add"]').trigger('click')
    await mounted.findAll('button').find((button) => button.text() === 'Add Project Path')!.trigger('click')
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

describe('#358 Dashboard archived projects', () => {
  const ticketStub = (id: string) => ({ id, laneId: 'idea', title: id })
  const archive = (...names: string[]) => {
    const store = useProjectsStore()
    const archivedProjects = names.map((name) => projectNamed(name, { archived: true }))
    store.state.snapshot.projects = [...projects, ...archivedProjects]
    store.state.boards = { '/code/old-web': { lanes: [], tickets: [ticketStub('t1')] } } as never
    return store
  }
  const mountWithDirs = async () => {
    mounted = await mountDashboard()
    await mounted.findAll('button').find((button) => button.text() === 'Dirs')!.trigger('click')
  }
  const rows = () => mounted.findAll('.archived-row')
  const restoreButton = (name: string) => mounted.get<HTMLButtonElement>(`button[aria-label="Restore ${name}"]`)
  const unarchive = (path: string) => {
    const project = useProjectsStore().state.snapshot.projects.find((entry) => entry.path === path)!
    project.archived = false
  }
  const clickRestore = async (name: string) => {
    restoreButton(name).element.focus()
    const restoring = restoreButton(name).trigger('click')
    restoreButton(name).element.blur()
    await restoring
    await flushPromises()
  }

  it('is left out when nothing is archived', async () => {
    await mountWithDirs()
    expect(mounted.find('.scan-directories-modal').exists()).toBe(true)
    expect(mounted.find('.archived-projects').exists()).toBe(false)
  })

  it('lists archived projects by name with path and ticket count', async () => {
    archive('old-web', 'old-api')
    await mountWithDirs()
    expect(rows().map((row) => row.get('.archived-row-text').text())).toEqual([
      'old-api 0 tickets/code/old-api',
      'old-web 1 ticket/code/old-web'
    ])
  })

  it('disables Restore while scanning', async () => {
    const store = archive('old-web')
    await mountWithDirs()
    expect(restoreButton('old-web').element.disabled).toBe(false)
    store.scanning = true
    await flushPromises()
    expect(restoreButton('old-web').element.disabled).toBe(true)
    expect(restoreButton('old-web').attributes('title')).toBe('Scanning…')
  })

  it('moves focus to the next row, then to the × of the modal when the list is gone', async () => {
    const store = archive('old-api', 'old-web')
    vi.spyOn(store, 'restoreProject').mockImplementation(async (path) => {
      unarchive(path)
      return true
    })
    await mountWithDirs()

    await clickRestore('old-api')
    expect(document.activeElement).toBe(rows()[0].element)
    expect(rows()[0].text()).toContain('old-web')

    await clickRestore('old-web')
    expect(mounted.find('.archived-projects').exists()).toBe(false)
    expect(document.activeElement).toBe(mounted.get('[aria-label="Close"]').element)
  })

  it('returns focus to the same Restore after a failure', async () => {
    const store = archive('old-api', 'old-web')
    vi.spyOn(store, 'restoreProject').mockResolvedValue(false)
    await mountWithDirs()
    await clickRestore('old-web')
    expect(document.activeElement).toBe(restoreButton('old-web').element)
    expect(restoreButton('old-web').text()).toBe('Restore')
  })

  it.each(['Restore old-web', 'Dirs', 'More actions'])('ignores a held Enter on %s, which can get focus after a restore', async (name) => {
    archive('old-web')
    await mountWithDirs()
    const button = mounted.findAll('button').find((entry) => [entry.text(), entry.attributes('aria-label')].includes(name))!
    const heldEnter = new KeyboardEvent('keydown', { key: 'Enter', repeat: true, cancelable: true })
    button.element.dispatchEvent(heldEnter)
    expect(heldEnter.defaultPrevented).toBe(true)
  })
})

describe('#374 first-launch modal', () => {
  const firstLaunchModal = () => mounted.find('.modal-backdrop .modal')
  const clickSkip = async () => {
    await mounted.findAll('button').find((button) => button.text() === 'Skip')!.trigger('click')
    await flushPromises()
  }

  beforeEach(() => {
    useProjectsStore().state = createSeedState()
  })

  it('shows on a fresh database and stays closed once Skip is saved', async () => {
    vi.spyOn(phase999Api, 'saveProjectState').mockImplementation(async (state) => state)
    mounted = await mountDashboard()
    expect(firstLaunchModal().exists()).toBe(true)
    await clickSkip()
    expect(firstLaunchModal().exists()).toBe(false)

    mounted.unmount()
    mounted = await mountDashboard()
    expect(firstLaunchModal().exists()).toBe(false)
  })

  it('closes for the session when saving Skip fails', async () => {
    const { expectTriedThriceAndLoggedOnce } = failEverySave()
    mounted = await mountDashboard()
    await clickSkip()
    expect(firstLaunchModal().exists()).toBe(false)
    expect(useProjectsStore().isFirstLaunch).toBe(true)
    expectTriedThriceAndLoggedOnce()
  })

  it('waits for the saved state to load', async () => {
    useProjectsStore().loaded = false
    mounted = await mountDashboard()
    expect(firstLaunchModal().exists()).toBe(false)
  })
})

describe('#470 Dirs modal', () => {
  const dirsButton = () => mounted.findAll('button').find((button) => button.text() === 'Dirs')!
  const removeButton = (directory: string) => mounted.get<HTMLButtonElement>(`button[aria-label="Remove ${directory}"]`)
  const dialogIsOpen = () => mounted.find('.scan-directories-modal').exists()
  const confirmIsOpen = () => mounted.find('[role="alertdialog"]').exists()
  const openDirs = async (...directories: string[]) => {
    useProjectsStore().state.scanDirectories = directories
    mounted = await mountDashboard()
    await dirsButton().trigger('click')
  }
  const removeDirectories = () =>
    vi.spyOn(useProjectsStore(), 'removeScanDirectory').mockImplementation(async (directory) => {
      const { state } = useProjectsStore()
      state.scanDirectories = state.scanDirectories.filter((entry) => entry !== directory)
    })
  const confirmRemoval = async (directory: string) => {
    await removeButton(directory).trigger('click')
    await mounted.get('[role="alertdialog"] .danger').trigger('click')
    await flushPromises()
  }

  it('closes the confirmation, then the modal, then Settings on Escape', async () => {
    await openDirs('/a', '/b')
    uiDemoPanelOpen.value = true
    await removeButton('/a').trigger('click')
    expect(document.activeElement?.textContent).toBe('Cancel')
    await pressKey('Escape')
    expect([confirmIsOpen(), dialogIsOpen()]).toEqual([false, true])
    expect(document.activeElement).toBe(removeButton('/a').element)
    await pressKey('Escape')
    expect([dialogIsOpen(), uiDemoPanelOpen.value]).toEqual([false, true])
    expect(document.activeElement).toBe(dirsButton().element)
    await pressKey('Escape')
    expect(uiDemoPanelOpen.value).toBe(false)
  })

  it('removes only the confirmed directory and moves focus to the next one, then to the modal ×', async () => {
    const removeScanDirectory = removeDirectories()
    await openDirs('/a', '/b')
    await confirmRemoval('/a')
    expect(removeScanDirectory.mock.calls).toEqual([['/a']])
    expect(document.activeElement).toBe(removeButton('/b').element)
    await confirmRemoval('/b')
    expect(mounted.text()).toContain('No scan directories selected.')
    expect(document.activeElement).toBe(mounted.get('[aria-label="Close"]').element)
  })

  it('closes on a click outside and leaves the cards alone on arrow keys', async () => {
    await openDirs('/a')
    const focusedBefore = document.activeElement
    await pressKey('ArrowDown')
    expect(document.activeElement).toBe(focusedBefore)
    await mounted.get('.scan-directories-modal').trigger('pointerdown')
    await mounted.get('.scan-directories-modal').trigger('click')
    expect(dialogIsOpen()).toBe(false)
  })

  it('shows the progress of a scan and cancels it', async () => {
    const store = useProjectsStore()
    const cancelScan = vi.spyOn(store, 'cancelScan').mockResolvedValue(undefined as never)
    await openDirs('/a')
    expect(mounted.find('.scan-directories-progress').exists()).toBe(false)
    store.scanning = true
    store.scanProgress = { directoriesSeen: 1, currentPath: '/a/app' } as never
    await flushPromises()
    const progress = mounted.get('.scan-directories-progress')
    expect(progress.text()).toContain('Scanned 1 folder')
    await progress.get('button').trigger('click')
    expect(cancelScan).toHaveBeenCalledTimes(1)
  })

  it('leaves focus alone when a restore ends after the modal closed', async () => {
    const store = useProjectsStore()
    store.state.snapshot.projects = [...projects, projectNamed('old-web', { archived: true })]
    let finishRestore = (_restored: boolean) => {}
    vi.spyOn(store, 'restoreProject').mockReturnValue(new Promise((resolve) => (finishRestore = resolve)))
    await openDirs('/a')
    await mounted.get('button[aria-label="Restore old-web"]').trigger('click')
    await pressKey('Escape')
    finishRestore(true)
    await flushPromises()
    expect(document.activeElement).toBe(dirsButton().element)
  })
})

describe('#470 Dashboard + menu', () => {
  const openAddMenu = async () => {
    mounted = await mountDashboard()
    await mounted.get('button[aria-label="Add"]').trigger('click')
    await flushPromises()
  }
  const reasons = () => mounted.findAll('.add-menu-reason').map((reason) => reason.text())

  it.each([
    ['with no scan directory', [], false, ['Add a scan directory first']],
    ['while scanning', ['/code'], true, ['Scanning…', 'Scanning…']],
    ['otherwise', ['/code'], false, []]
  ])('shows why items are disabled %s', async (_when, scanDirectories, scanning, expectedReasons) => {
    const store = useProjectsStore()
    store.state.scanDirectories = scanDirectories
    store.scanning = scanning
    await openAddMenu()
    expect(reasons()).toEqual(expectedReasons)
    expect(mounted.findAll('[data-menu-item][disabled]')).toHaveLength(expectedReasons.length)
  })

  it('closes only the menu on Escape while an expanded card and Settings stay open', async () => {
    await openAddMenu()
    await mounted.findAll('.project-card')[0].trigger('click')
    uiDemoPanelOpen.value = true
    document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
    await flushPromises()
    expect(mounted.find('.add-menu-popover').exists()).toBe(false)
    expect(mounted.find('.project-card.expanded').exists()).toBe(true)
    expect(uiDemoPanelOpen.value).toBe(true)
  })
})
