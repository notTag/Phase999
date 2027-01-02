// @vitest-environment happy-dom
import { flushPromises, shallowMount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { computed, ref } from 'vue'
import type { Ticket } from '@/shared/projectTypes'
import TicketModal from './TicketModal.vue'
import { formatDateTime } from './boardFormat'
import { NO_NEIGHBOURS } from './neighbourIds'
import { phase999Api } from '@/services/phase999Api'
import { ticketModalSectionsOpen } from '@/modalWidth'

const updateTicket = vi.fn(async () => undefined)
const preferences = ref({ hiddenModalFields: [] as string[] })
const buildLane = { id: 'build', name: 'Build', position: 0, agentPrompt: '', fullAuto: true }
const board = { lanes: [buildLane], tickets: [] }
const storeStub = new Proxy({ updateTicket } as Record<string, unknown>, {
  get: (target, key: string) => target[key] ?? (async () => undefined)
})

vi.mock('vue-router', () => ({ useRoute: () => ({ params: { projectPath: '/project' } }) }))
vi.mock('./boardContext', () => ({
  useBoardContext: () => ({
    store: storeStub,
    openInStore: { selectedId: 'terminal', selectedTarget: { id: 'terminal', label: 'Terminal' } },
    projectPath: computed(() => '/project'),
    project: computed(() => undefined),
    board: computed(() => board),
    users: computed(() => []),
    agents: computed(() => []),
    preferences,
    savePreferences: vi.fn(),
    laneName: () => 'Build',
    laneNextLaneId: () => undefined,
    nextLaneOptionsFor: () => [],
    pickableLanes: () => board.lanes,
    laneOfTicket: () => buildLane,
    promptContext: () => ({ lanes: board.lanes })
  })
}))

const ticketWith = (fullAuto: boolean): Ticket =>
  ({ id: 't1', number: 1, title: 'Ticket', description: '', laneId: 'build', createdAt: '2026-12-04T00:00:00.000Z', fullAuto }) as Ticket

const mountTicket = (ticket: Ticket) =>
  shallowMount(TicketModal, { props: { ticket, boardView: 'lanes', neighbours: NO_NEIGHBOURS }, global: { stubs: { FullAutoToggle: false } } })

describe('TicketModal Full auto', () => {
  beforeEach(() => {
    buildLane.fullAuto = true
    setActivePinia(createPinia())
    updateTicket.mockClear()
    preferences.value = { hiddenModalFields: [] }
  })

  it.each([false, true])('reflects fullAuto=%s in aria-pressed', (fullAuto) => {
    const toggle = mountTicket(ticketWith(fullAuto)).get('.ticket-modal-header .full-auto-toggle')
    expect(toggle.attributes('aria-pressed')).toBe(String(fullAuto))
  })

  it('flips fullAuto through editTicket on click', async () => {
    await mountTicket(ticketWith(true)).get('.full-auto-toggle').trigger('click')
    expect(updateTicket).toHaveBeenCalledWith('/project', 't1', { fullAuto: false })
  })

  it.each([
    [false, 'is OFF', 'Full auto: Off'],
    [true, 'is ON', 'Full auto: On'],
  ])('states fullAuto=%s in label and hover, explains itself to screen readers', (fullAuto, hoverState, label) => {
    const toggle = mountTicket(ticketWith(fullAuto)).get('.full-auto-toggle')
    const explanation = toggle.get(`#${toggle.attributes('aria-describedby')}`)
    expect(toggle.text()).toContain(label)
    expect(toggle.attributes('title')).toContain(hoverState)
    expect(toggle.attributes('title')).toContain("When an agent moves this ticket on, the next lane's agent starts on it.")
    expect(explanation.text()).toBe(
      "When an agent moves this ticket on, the next lane's agent starts on it. Only works in lanes that have Full auto on. A lane with it off holds the ticket without changing this setting."
    )
  })

  it('shows that its lane is off, and a click still turns off the ticket itself (#396)', async () => {
    buildLane.fullAuto = false
    const modal = mountTicket(ticketWith(true))
    const toggle = modal.get('.full-auto-toggle')
    const description = toggle.get(`#${toggle.attributes('aria-describedby')}`)
    expect(toggle.classes()).toContain('is-overridden')
    expect(toggle.attributes('aria-pressed')).toBe('true')
    expect(toggle.text()).toContain('Full auto: On · lane off')
    expect(toggle.attributes('title')).toMatch(/^Off here: Build has Full auto off\./)
    expect(description.text()).toMatch(/^Off here: Build has Full auto off\./)
    expect(modal.get('.next-lane-hint').text()).toBe(
      'Full auto is off in Build: this ticket waits here when the work in this lane is finished.'
    )

    await toggle.trigger('click')
    expect(updateTicket).toHaveBeenCalledWith('/project', 't1', { fullAuto: false })
  })

  it('looks the same as before for a ticket that is off in a lane that is off (#396)', () => {
    buildLane.fullAuto = false
    const modal = mountTicket(ticketWith(false))
    expect(modal.get('.full-auto-toggle').classes()).not.toContain('is-overridden')
    expect(modal.find('.next-lane-hint').exists()).toBe(false)
  })
})

describe('#438 TicketModal story points', () => {
  const sizedTicket: Ticket = { ...ticketWith(false), storyPoints: 5 }
  const pointsLabel = (modal: ReturnType<typeof mountTicket>) =>
    modal.findAll('label').find((label) => label.text().startsWith('Story points'))
  const pointsSelect = (modal: ReturnType<typeof mountTicket>) => pointsLabel(modal)!.get('select')

  beforeEach(() => {
    setActivePinia(createPinia())
    updateTicket.mockClear()
    preferences.value = { hiddenModalFields: [] }
  })

  it('offers Not set and the scale, right after Assignee', () => {
    const modal = mountTicket(ticketWith(false))
    const options = pointsSelect(modal).findAll('option').map((option) => option.text())
    expect(options).toEqual(['Not set', '1', '2', '3', '5', '8', '13'])
    expect((pointsSelect(modal).element as HTMLSelectElement).value).toBe('')
    const labels = modal.findAll('label')
    const pointsIndex = labels.findIndex((label) => label.text().startsWith('Story points'))
    expect(labels[pointsIndex - 1].text()).toMatch(/^Assignee/)
    expect(labels[pointsIndex + 1].text()).toMatch(/^Description/)
  })

  it('saves a picked value as a number and clears it with Not set', async () => {
    const select = pointsSelect(mountTicket(sizedTicket))
    expect((select.element as HTMLSelectElement).value).toBe('5')
    await select.setValue('13')
    expect(updateTicket).toHaveBeenLastCalledWith('/project', 't1', { storyPoints: 13 })
    await select.setValue('')
    expect(updateTicket).toHaveBeenLastCalledWith('/project', 't1', { storyPoints: undefined })
  })

  it('shows a value written from outside while open', async () => {
    const modal = mountTicket(sizedTicket)
    await modal.setProps({ ticket: { ...sizedTicket, storyPoints: 8 } })
    expect((pointsSelect(modal).element as HTMLSelectElement).value).toBe('8')
  })

  it('is absent when the field is hidden', () => {
    preferences.value = { hiddenModalFields: ['storyPoints'] }
    expect(pointsLabel(mountTicket(sizedTicket))).toBeUndefined()
  })
})

describe('TicketModal text fields while a refresh lands', () => {
  const savedTicket = { ...ticketWith(false), description: 'Saved description', title: 'Saved title' }
  const refreshedCopyOf = (ticket: Ticket, changes: Partial<Ticket> = {}) => ({ ...ticket, ...changes })

  beforeEach(() => {
    setActivePinia(createPinia())
    updateTicket.mockClear()
    preferences.value = { hiddenModalFields: [] }
  })

  it('keeps the typed description when the ticket refreshes mid-typing, then saves it', async () => {
    const modal = mountTicket(savedTicket)
    const description = modal.get('textarea')
    await description.trigger('focus')
    await description.setValue('Typed but not saved')

    await modal.setProps({ ticket: refreshedCopyOf(savedTicket) })

    expect((description.element as HTMLTextAreaElement).value).toBe('Typed but not saved')
    await description.trigger('change')
    expect(updateTicket).toHaveBeenCalledWith('/project', 't1', { description: 'Typed but not saved' })
  })

  it('keeps the typed draft over an outside write to the same field', async () => {
    const modal = mountTicket(savedTicket)
    const title = modal.get('.ticket-title-input')
    await title.trigger('focus')
    await title.setValue('My new title')

    await modal.setProps({ ticket: refreshedCopyOf(savedTicket, { title: 'Agent title' }) })

    expect((title.element as HTMLInputElement).value).toBe('My new title')
  })

  it('shows outside writes live in fields the user is not editing', async () => {
    const modal = mountTicket(savedTicket)
    await modal.get('.ticket-title-input').trigger('focus')

    await modal.setProps({ ticket: refreshedCopyOf(savedTicket, { description: 'Agent description' }) })

    expect((modal.get('textarea').element as HTMLTextAreaElement).value).toBe('Agent description')
  })

  it('shows the stored value again once the field is left without a change', async () => {
    const modal = mountTicket(savedTicket)
    const description = modal.get('textarea')
    await description.trigger('focus')
    await description.setValue('Abandoned draft')
    await modal.setProps({ ticket: refreshedCopyOf(savedTicket, { description: 'Agent description' }) })

    await description.trigger('blur')
    await flushPromises()

    expect((description.element as HTMLTextAreaElement).value).toBe('Agent description')
  })

  it('keeps a left field showing its draft until its save lands, even after focusing the next field', async () => {
    let finishSave = () => {}
    updateTicket.mockImplementationOnce(() => new Promise<undefined>((resolve) => (finishSave = () => resolve(undefined))))
    const modal = mountTicket(savedTicket)
    const title = modal.get('.ticket-title-input')
    await title.trigger('focus')
    await title.setValue('New title')
    await title.trigger('blur')

    await modal.get('textarea').trigger('focus')
    await modal.setProps({ ticket: refreshedCopyOf(savedTicket) })

    expect((title.element as HTMLInputElement).value).toBe('New title')
    finishSave()
  })

  it('keeps the draft when the window, not the field, loses focus', async () => {
    const modal = shallowMount(TicketModal, {
      props: { ticket: savedTicket, boardView: 'lanes', neighbours: NO_NEIGHBOURS },
      attachTo: document.body
    })
    const description = modal.get('textarea')
    ;(description.element as HTMLTextAreaElement).focus()
    await description.trigger('focus')
    await description.setValue('Typed before switching windows')

    await description.trigger('blur')
    await flushPromises()
    await modal.setProps({ ticket: refreshedCopyOf(savedTicket) })

    expect((description.element as HTMLTextAreaElement).value).toBe('Typed before switching windows')
    modal.unmount()
  })

  it('keeps invalid version text after moving to another field', async () => {
    const modal = mountTicket(savedTicket)
    const version = modal.get('input[placeholder="1.4.0"]')
    await version.trigger('focus')
    await version.setValue('not a version')
    await version.trigger('change')
    await version.trigger('blur')
    await flushPromises()

    await modal.get('textarea').trigger('focus')
    await modal.setProps({ ticket: refreshedCopyOf(savedTicket) })

    expect((version.element as HTMLInputElement).value).toBe('not a version')
  })
})

describe('TicketModal checked fields', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    updateTicket.mockClear()
    preferences.value = { hiddenModalFields: [] }
  })

  it('saves a version without its "v" and refuses one it cannot read', async () => {
    const modal = mountTicket(ticketWith(false))
    const version = modal.get<HTMLInputElement>('input[placeholder="1.4.0"]')
    await version.trigger('focus')
    await version.setValue('not a version')
    expect(modal.text()).toContain('Use MAJOR.MINOR.PATCH, like 1.4.0')
    expect(updateTicket).not.toHaveBeenCalled()
    await version.setValue('v1.4.0')
    expect(modal.text()).not.toContain('Use MAJOR.MINOR.PATCH, like 1.4.0')
    expect(version.element.value).toBe('1.4.0')
    expect(updateTicket.mock.calls).toEqual([['/project', 't1', { version: '1.4.0' }]])
  })

  const LISTED_LINK = 'https://example.com/listed'
  const addLink = async (typedLink: string) => {
    const ticket = { ...ticketWith(false), externalLinks: [LISTED_LINK] } as Ticket
    const updateBoard = vi.fn(async (_path: string, _change: (board: { tickets: Ticket[] }) => { tickets: Ticket[] }) => undefined)
    storeStub.updateBoard = updateBoard
    const modal = mountTicket(ticket)
    const input = modal.get<HTMLInputElement>('.ticket-links-add input')
    await input.setValue(typedLink)
    await input.trigger('keyup', { key: 'Enter' })
    const savedLinks = updateBoard.mock.calls.map(([, change]) => change({ tickets: [ticket] }).tickets[0].externalLinks)
    delete storeStub.updateBoard
    return { modal, input, savedLinks }
  }

  it.each([
    ['adds a web link', 'https://example.com/new', '', [[LISTED_LINK, 'https://example.com/new']]],
    ['clears a link already listed', LISTED_LINK, '', []],
    ['keeps text that is not a web link, to be fixed', 'javascript:alert(1)', 'javascript:alert(1)', []]
  ])('%s', async (_case, typedLink, textLeft, saved) => {
    const { modal, input, savedLinks } = await addLink(typedLink)
    expect(savedLinks).toEqual(saved)
    expect(input.element.value).toBe(textLeft)
    expect(modal.text().includes('Use an http(s) URL')).toBe(textLeft !== '')
  })
})

describe('TicketModal run controls', () => {
  const interruptedRun = {
    laneId: 'build',
    at: '2026-12-04T00:00:00.000Z',
    status: 'interrupted',
    output: '',
    sessionId: '0b6f1d2e-3c4a-4b5c-8d6e-7f8091a2b3c4'
  }
  const resumableTicket = { ...ticketWith(false), agentRun: interruptedRun } as Ticket
  const footerLabels = (ticket: Ticket) =>
    mountTicket(ticket)
      .findAll('.modal-actions .is-actions > button')
      .map((button) => button.text())
      .filter(Boolean)

  beforeEach(() => {
    setActivePinia(createPinia())
    preferences.value = { hiddenModalFields: [] }
  })

  it('shows only Cancel and Done in the footer when the ticket cannot resume', () => {
    expect(footerLabels(ticketWith(false))).toEqual(['Cancel', 'Done'])
  })

  it('puts Resume after Done when the ticket can resume', () => {
    expect(footerLabels(resumableTicket)).toEqual(['Cancel', 'Done', '⏯ Resume'])
  })

  it('closes on Done and keeps edits, sending no revert', async () => {
    updateTicket.mockClear()
    const modal = mountTicket(ticketWith(false))
    await modal.get('.ticket-title-input').setValue('Edited')
    await modal.get('.ticket-done').trigger('click')
    expect(modal.emitted('close')).toHaveLength(1)
    expect(updateTicket.mock.calls).toEqual([['/project', 't1', { title: 'Edited' }]])
  })

  it('puts back on Cancel only the fields edited here', async () => {
    updateTicket.mockClear()
    const modal = mountTicket(ticketWith(false))
    await modal.get('.ticket-title-input').setValue('Edited')
    const pointsSelect = modal.findAll('label').find((label) => label.text().startsWith('Story points'))!.get('select')
    await pointsSelect.setValue('5')
    await modal.setProps({ ticket: { ...ticketWith(false), title: 'Edited', storyPoints: 5, description: 'From an agent' } })
    await modal.get('.ticket-title-input').setValue('Edited twice')
    await modal.findAll('.modal-actions button').find((button) => button.text() === 'Cancel')!.trigger('click')
    expect(modal.emitted('close')).toHaveLength(1)
    expect(updateTicket.mock.calls.at(-1)).toStrictEqual(['/project', 't1', { title: 'Ticket', storyPoints: undefined }])
  })

  it('#368: puts back the next lane that a lane change cleared', async () => {
  updateTicket.mockClear()
  const nextLaneRules = [{ rule: '', laneId: 'build' }]
  const modal = mountTicket({ ...ticketWith(false), moveToLaneId: 'build', nextLaneRules })
  const laneSelect = modal.findAll('select').find((select) => (select.element as HTMLSelectElement).value === 'build')!
  await laneSelect.trigger('change')
  await modal.setProps({ ticket: ticketWith(false) })
  await modal.findAll('.modal-actions button').find((button) => button.text() === 'Cancel')!.trigger('click')
  expect(updateTicket.mock.calls.at(-1)).toStrictEqual(['/project', 't1', { laneId: 'build', moveToLaneId: 'build', nextLaneRules }])
})

it('closes on Cancel without saving when nothing was edited', async () => {
    updateTicket.mockClear()
    const modal = mountTicket(ticketWith(false))
    await modal.findAll('.modal-actions button').find((button) => button.text() === 'Cancel')!.trigger('click')
    expect(modal.emitted('close')).toHaveLength(1)
    expect(updateTicket).not.toHaveBeenCalled()
  })

  it('closes on Done from the graph-view side panel', async () => {
    const panel = shallowMount(TicketModal, { props: { ticket: ticketWith(false), boardView: 'graph', neighbours: NO_NEIGHBOURS } })
    await panel.get('.ticket-done').trigger('click')
    expect(panel.emitted('close')).toHaveLength(1)
  })

  it('keeps Done secondary and enabled while an agent runs', () => {
    storeStub.agentRunning = { t1: true }
    const modal = mountTicket(ticketWith(false))
    delete storeStub.agentRunning
    const done = modal.get('.ticket-done')
    expect(modal.get('.ticket-modal-header-group.is-actions').text()).toContain('Running…')
    expect(done.classes()).toContain('secondary')
    expect(done.attributes('disabled')).toBeUndefined()
  })
})

describe('TicketModal header actions', () => {
  const tabRun = { laneId: 'build', at: '2026-12-04T00:00:00.000Z', status: 'running', output: '', mode: 'terminal', terminalId: 'iterm2', tabTitle: 'Ticket 1' }
  const ticketWithTab = { ...ticketWith(false), agentRun: tabRun } as Ticket
  const labelsIn = (modal: ReturnType<typeof mountTicket>, selector: string) =>
    modal.findAll(`${selector} button`).map((button) => button.attributes('aria-label') ?? button.text())

  beforeEach(() => {
    setActivePinia(createPinia())
    preferences.value = { hiddenModalFields: [] }
    vi.spyOn(phase999Api, 'canFocusTerminalTab').mockReturnValue(true)
  })

  it('groups Full auto, Run and Go to tab on the right, with no footer copies', () => {
    const modal = mountTicket(ticketWithTab)
    const right = modal.get('.ticket-modal-header .is-actions')
    expect(right.element.firstElementChild?.matches('.full-auto-toggle')).toBe(true)
    expect(right.findAll('button').slice(1).map((button) => button.text())).toEqual(['▶ Run', '↗ Go to tab'])
    const footer = labelsIn(modal, '.modal-actions')
    expect(footer).not.toContain('▶ Run')
    expect(footer).not.toContain('↗ Go to tab')
  })

  it('starts the right group at Run when Full auto is hidden', () => {
    preferences.value = { hiddenModalFields: ['fullAuto'] }
    const modal = mountTicket(ticketWith(false))
    expect(modal.find('.full-auto-toggle').exists()).toBe(false)
    expect(modal.get('.ticket-modal-header .is-actions').element.firstElementChild?.textContent?.trim()).toBe('▶ Run')
  })

  it('emits delete from the only trash button, first in the footer', async () => {
    const modal = mountTicket(ticketWith(false))
    const trashButtons = modal.findAll('[aria-label="Delete ticket"]')
    expect(trashButtons).toHaveLength(1)
    expect(modal.get('.modal-actions').element.firstElementChild).toBe(trashButtons[0].element)
    await trashButtons[0].trigger('click')
    expect(modal.emitted('delete')).toEqual([[ticketWith(false)]])
  })

  it('right-aligns Cancel and Done after Delete and the timestamps', () => {
    const footer = mountTicket(ticketWith(false)).get('.modal-actions')
    expect(footer.element.lastElementChild?.matches('.is-actions')).toBe(true)
    expect(footer.findAll('.is-actions button').map((button) => button.text())).toEqual(['Cancel', 'Done'])
  })

  it('emits autoRun from the header Run button', async () => {
    const modal = mountTicket(ticketWith(false))
    const run = modal.findAll('.ticket-modal-header .is-actions button').find((button) => button.text() === '▶ Run')
    await run!.trigger('click')
    expect(modal.emitted('autoRun')).toEqual([[ticketWith(false)]])
  })

  it('puts the number first on the left, then Expand, Clone ticket and Ticket fields', () => {
    const left = mountTicket(ticketWith(false)).get('.ticket-modal-header-group:not(.is-actions)')
    const [number, expand, clone, fields] = Array.from(left.element.children)
    expect(number.textContent).toBe('#1')
    expect(expand.matches('expand-toggle-stub')).toBe(true)
    expect(clone.matches('[aria-label="Clone ticket"]')).toBe(true)
    expect(fields.querySelector('[aria-label="Ticket fields"]')).not.toBeNull()
    expect(left.element.children).toHaveLength(4)
  })

  it('leaves the fullscreen toggle out of the graph view', () => {
    const lanes = mountTicket(ticketWith(false))
    const graph = shallowMount(TicketModal, { props: { ticket: ticketWith(false), boardView: 'graph', neighbours: NO_NEIGHBOURS } })
    expect(lanes.find('.ticket-modal-header-group expand-toggle-stub').exists()).toBe(true)
    expect(graph.find('.ticket-modal-header-group expand-toggle-stub').exists()).toBe(false)
  })

  it('shows a Go to tab failure inside the header, after its controls', async () => {
    vi.spyOn(phase999Api, 'focusTerminalTab').mockRejectedValue(new Error('macOS refused control of iTerm2'))
    const modal = mountTicket(ticketWithTab)
    const goToTab = modal.findAll('.is-actions button').find((button) => button.text() === '↗ Go to tab')
    await goToTab!.trigger('click')
    await flushPromises()
    const error = modal.get('.ticket-modal-actions-header > .go-to-tab-error:last-child')
    expect(error.text()).toContain('macOS refused control of iTerm2')
    expect(goToTab!.attributes('aria-disabled')).toBe('false')
  })
})

describe('TicketModal timestamps', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    preferences.value = { hiddenModalFields: [] }
  })

  const timestampLines = (ticket: Ticket) => mountTicket(ticket).findAll('.ticket-timestamps')

  it('shows Created and Updated once, right after Delete ticket in the footer', () => {
    const updated = { ...ticketWith(false), updatedAt: '2026-12-05T13:42:00.000Z' } as Ticket
    const modal = mountTicket(updated)
    const lines = modal.findAll('.ticket-timestamps')
    expect(lines).toHaveLength(1)
    expect(lines[0].element.parentElement?.matches('.modal-actions')).toBe(true)
    expect(lines[0].element.previousElementSibling?.matches('.ticket-delete')).toBe(true)
    expect(lines[0].text()).toMatch(/^Created .+ · Updated .+/)
    expect(modal.get('.ticket-modal-header').text()).not.toContain('Created')
  })

  it('shows Created with its time to the second, in the same format as Updated', () => {
    const createdAt = '2026-12-05T13:42:17.000Z'
    const updatedAt = '2026-12-06T09:05:38.000Z'
    const [line] = timestampLines({ ...ticketWith(false), createdAt, updatedAt } as Ticket)
    expect(line.text()).toBe(`Created ${formatDateTime(createdAt)} · Updated ${formatDateTime(updatedAt)}`)
    expect(line.text()).toMatch(/^Created [^·]*\D17\b/)
  })

  it('omits Updated and its separator when the ticket has none', () => {
    const [line] = timestampLines(ticketWith(false))
    expect(line.text()).toMatch(/^Created [^·]+$/)
  })
})

describe('TicketModal sections', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    preferences.value = { hiddenModalFields: [] }
  })

  const summaries = (ticket: Ticket) =>
    mountTicket(ticket)
      .findAll('summary')
      .map((summary) => summary.text())

  it('shows the Action Item List only once the ticket has an item', () => {
    expect(summaries(ticketWith(false)).some((text) => text.startsWith('Action Item List'))).toBe(false)
    const withItem = { ...ticketWith(false), checklist: [{ text: 'ship it', done: false }] } as Ticket
    expect(summaries(withItem)).toContain('Action Item List 0/1')
  })

  it('saves edited Next Lane rules and drops the single lane they replace', () => {
    updateTicket.mockClear()
    const modal = mountTicket(ticketWith(false))
    const editedRules = [{ rule: "it's a bug", laneId: 'qa' }]
    modal.getComponent({ name: 'NextLaneRulesTable' }).vm.$emit('update:rules', editedRules)
    expect(updateTicket.mock.calls).toStrictEqual([['/project', 't1', { nextLaneRules: editedRules, moveToLaneId: undefined }]])
  })

  describe('Next Lane rules section (#447)', () => {
    const AGENT_FIELDS = ['agent', 'model', 'machine', 'waitsFor', 'lastAgentRun']
    const mountSections = () =>
      shallowMount(TicketModal, {
        props: { ticket: ticketWith(false), boardView: 'lanes', neighbours: NO_NEIGHBOURS },
        global: { stubs: { NextLaneRulesTable: false } }
      })
    const sectionTitled = (modal: ReturnType<typeof mountSections>, title: string) =>
      modal.findAll('details').find((section) => section.get('summary').text().startsWith(title))

    afterEach(() => {
      ticketModalSectionsOpen.nextLane = true
    })

    it('follows Agent completion, with the tip in its header', () => {
      const modal = mountSections()
      const titles = modal.findAll('summary').map((summary) => summary.text())
      expect(titles.indexOf('Next Lane rules')).toBe(titles.indexOf('Agent completion') + 1)
      const tip = sectionTitled(modal, 'Next Lane rules')!.get('summary').getComponent({ name: 'InfoTip' })
      expect(tip.props('text')).toContain('One rule with no text = always go there.')
    })

    it('shows its title once', () => {
      expect(mountSections().text().split('Next Lane rules')).toHaveLength(2)
    })

    it('is open by default and closes apart from Agent completion, for every ticket', async () => {
      const modal = mountSections()
      const section = sectionTitled(modal, 'Next Lane rules')!
      const details = section.element as HTMLDetailsElement
      expect(details.open).toBe(true)
      details.open = false
      await section.trigger('toggle')
      const reopened = mountSections()
      expect((sectionTitled(reopened, 'Next Lane rules')!.element as HTMLDetailsElement).open).toBe(false)
      expect((sectionTitled(reopened, 'Agent completion')!.element as HTMLDetailsElement).open).toBe(true)
    })

    it('goes away with the Next Lane field', () => {
      preferences.value = { hiddenModalFields: ['nextLane'] }
      const modal = mountSections()
      expect(sectionTitled(modal, 'Next Lane rules')).toBeUndefined()
      expect(sectionTitled(modal, 'Agent completion')).toBeDefined()
    })

    it('stays when every Agent completion field is hidden and that section goes away', () => {
      preferences.value = { hiddenModalFields: AGENT_FIELDS }
      const modal = mountSections()
      expect(sectionTitled(modal, 'Agent completion')).toBeUndefined()
      expect(sectionTitled(modal, 'Next Lane rules')).toBeDefined()
    })
  })

  describe('Full auto hint', () => {
    const routedWith = (fullAuto: boolean) =>
      ({ ...ticketWith(fullAuto), nextLaneRules: [{ rule: '', laneId: 'qa' }] }) as Ticket
    const hintOf = (ticket: Ticket) => mountTicket(ticket).find('.next-lane-hint')

    beforeEach(() => {
      buildLane.fullAuto = true
    })

    it('says the ticket moves when the ticket\'s Full auto is on', () => {
      expect(hintOf(routedWith(true)).text()).toMatch(/^Full auto is on: moves to Build when the work in this lane is finished\.$/)
    })

    it('is absent when only the lane\'s Full auto is on', () => {
      expect(hintOf(routedWith(false)).exists()).toBe(false)
    })

    it('is absent without a Next Lane', () => {
      expect(hintOf(ticketWith(true)).exists()).toBe(false)
    })
  })
})

describe('TicketModal launch problems (#389)', () => {
  const failedRun = { at: 'x', startedAt: '2026-12-29T10:00:00.000Z', laneId: 'build', output: 'No network', mode: 'terminal', status: 'failed', succeeded: false }
  const mountProblem = (ticket: Partial<Ticket>) =>
    shallowMount(TicketModal, {
      attachTo: document.body,
      props: { ticket: { ...ticketWith(true), ...ticket }, boardView: 'graph', neighbours: NO_NEIGHBOURS },
      global: { stubs: { LaunchProblemBlock: false } }
    })

  beforeEach(() => {
    setActivePinia(createPinia())
    preferences.value = { hiddenModalFields: [] }
    buildLane.agentPrompt = 'Build it.'
    buildLane.fullAuto = true
    storeStub.launching = {}
    storeStub.launchRetries = {}
  })
  afterEach(() => {
    buildLane.agentPrompt = ''
  })

  it('shows the whole reason and the retry number, and drops the repeated last run', () => {
    storeStub.launchRetries = { t1: { retryNumber: 2, retryAt: Date.parse('2026-12-29T15:42:00'), failedRunStartedAt: failedRun.startedAt } }
    const modal = mountProblem({ agentRun: failedRun as Ticket['agentRun'] })
    expect(modal.get('.launch-problem-reason').text()).toBe('No network')
    expect(modal.get('.launch-problem-next').text()).toMatch(/^Next try at 3:42\sPM \(retry 2 of 3\)$/)
    expect(modal.find('.ticket-agent-run').exists()).toBe(false)
    modal.unmount()
  })

  it('explains a missed start', () => {
    const modal = mountProblem({ laneVisits: [{ laneId: 'build', enteredAt: '2026-01-01T00:00:00.000Z' }] })
    expect(modal.get('.launch-problem').text()).toContain('This ticket is in Build with Full auto on, but no agent has started.')
    expect(modal.get('.launch-problem button').text()).toBe('Start')
    modal.unmount()
  })

  it('moves keyboard focus to Done when the block goes away', async () => {
    const modal = mountProblem({ agentRun: failedRun as Ticket['agentRun'] })
    modal.get<HTMLButtonElement>('.launch-problem button').element.focus()
    await modal.setProps({ ticket: { ...ticketWith(true) } })
    expect(document.activeElement).toBe(modal.get('.ticket-done').element)
    modal.unmount()
  })
})
