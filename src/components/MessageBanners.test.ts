// @vitest-environment happy-dom
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { describe, expect, it } from 'vitest'
import { useProjectsStore } from '@/stores/projects'
import { PROJECT_PATH, stateWithTicketIn } from '@/stores/projectsStoreHarness'
import { getBoard } from '@/shared/projectTypes'
import MessageBanners from './MessageBanners.vue'

const [failedTicket] = getBoard(stateWithTicketIn('dev'), PROJECT_PATH).tickets

describe('MessageBanners', () => {
  it.each(['error', 'notice'] as const)('dismisses only the %s when its × is pressed', async (kind) => {
    setActivePinia(createPinia())
    const store = useProjectsStore()
    store.error = 'It failed'
    store.notice = 'It worked'
    const banners = mount(MessageBanners)
    await banners.get(`.message.${kind} .message-dismiss`).trigger('click')
    expect([store.error, store.notice]).toEqual(kind === 'error' ? [null, 'It worked'] : ['It failed', null])
  })
})

describe('MessageBanners failed starts (#403)', () => {
  it('adds each failure to one banner, and opens a new one after it was dismissed', async () => {
    setActivePinia(createPinia())
    const store = useProjectsStore()
    const banners = mount(MessageBanners, { global: { stubs: { Transition: false } } })
    store.state = stateWithTicketIn('dev')
    const noteFailedStart = (number: number, reason: string) =>
      store.noteFailedStart(PROJECT_PATH, 'dev', { ...failedTicket, id: `t${number}`, number }, { reason, canPass: false })
    noteFailedStart(391, 'No such terminal')
    noteFailedStart(395, 'Disk full')
    await banners.vm.$nextTick()
    expect(banners.findAll('[role="alert"]')).toHaveLength(1)
    expect(banners.get('[role="alert"] .message-text').text()).toBe(
      "Couldn't start 2 agents in In Development.\n#391: No such terminal\n#395: Disk full"
    )
    await banners.get('.message-dismiss').trigger('click')
    expect(store.startFailures).toEqual([])
    noteFailedStart(396, 'Disk full')
    await banners.vm.$nextTick()
    expect(banners.get('[role="alert"] .message-text').text()).toBe("Couldn't start 1 agent in In Development.\n#396: Disk full")
  })
})
