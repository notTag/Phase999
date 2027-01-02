// @vitest-environment happy-dom
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import { createDefaultBoardPreferences, type BoardPreferences, type BoardPreferencesUpdate, type SwimLane } from '@/shared/projectTypes'
import type { PromptProposalFile } from '@/shared/promptProposals'
import { failEverySave } from '@/stores/failingSaves'
import { useProjectsStore } from '@/stores/projects'
import { usePromptProposalsStore } from '@/stores/promptProposals'
import PromptProposals from './PromptProposals.vue'

const preferences = ref<BoardPreferences>(createDefaultBoardPreferences())
const savePreferences = vi.fn(async (update: BoardPreferencesUpdate) => {
  preferences.value = update(preferences.value)
  return true
})
vi.mock('./boardContext', () => ({
  useBoardContext: () => ({
    projectPath: ref('/project'),
    board: ref({ lanes: [{ id: 'review', name: 'Review' }], tickets: [] }),
    preferences,
    savePreferences
  })
}))

const ONE = '@@\n-old\n+new'
const TWO = `${ONE}\n@@\n-second\n+changed`
const WITH_OUTDATED = `${TWO}\n@@\n-gone\n+never`

const proposalFile = (diff: string, { ticket = 342, prompt = 'agent', blobId = 'blob', lane = 'review' } = {}): PromptProposalFile => ({
  path: `docs/prompt-proposals/t${ticket}.md`,
  blobId,
  text: `---\nticket: ${ticket}\nlane: ${lane}\nprompt: ${prompt}\n---\nBecause <b>bold</b>.\n\`\`\`diff\n${diff}\n\`\`\`\n`
})
const reviewLane = { id: 'review', name: 'Review', agentPrompt: 'old', agentFilePath: '' } as SwimLane

const savePrompt = vi.fn(async (kind: 'agent' | 'orchestrator', prompt: string) => {
  await wrapper.setProps({ prompts: { ...shownPrompts, [kind]: prompt } })
  return true
})

let shownPrompts = { agent: '', orchestrator: '' }
let wrapper: VueWrapper
const mountWith = async (files: PromptProposalFile[], options: { agent?: string; orchestrator?: string; lane?: SwimLane; lockedReason?: string } = {}) => {
  usePromptProposalsStore().filesByProject['/project'] = files
  const { agent = 'old\nsecond', orchestrator = 'old', lane = reviewLane, lockedReason } = options
  shownPrompts = { agent, orchestrator }
  wrapper = mount(PromptProposals, {
    attachTo: document.body,
    props: {
      lane,
      prompts: shownPrompts,
      lockedReason,
      savePrompt
    }
  })
  await flushPromises()
}
const button = (label: string) => {
  const found = wrapper.findAll('button').find((candidate) => candidate.text() === label)
  if (!found) throw new Error(`No "${label}" button`)
  return found
}
const buttonLabels = () => wrapper.findAll('button').map((candidate) => candidate.text())
const click = async (label: string) => {
  await button(label).trigger('click', { detail: 1 })
  await flushPromises()
}
const resultText = () => wrapper.find('[role="status"]').text()
const stateLabels = () => wrapper.findAll('.prompt-change-heading > span').map((label) => label.text())

beforeEach(() => {
  setActivePinia(createPinia())
  preferences.value = createDefaultBoardPreferences()
  savePreferences.mockClear()
  savePrompt.mockClear()
})
afterEach(() => wrapper.unmount())

describe('PromptProposals', () => {
  it("renders nothing without files, and ignores another project's", async () => {
    usePromptProposalsStore().filesByProject['/other'] = [proposalFile(ONE)]
    await mountWith([])
    expect(wrapper.find('.prompt-proposals').exists()).toBe(false)
  })

  it('shows the diff as plain text with signs and spoken words, and writes nothing by itself', async () => {
    await mountWith([proposalFile('@@\n-old\n+<img src=x> {{token}}')])
    expect(wrapper.get('.prompt-proposal-title').text()).toBe('Prompt change proposed by #342')
    expect(wrapper.get('.prompt-proposal-reason').text()).toBe('Because <b>bold</b>.')
    expect(wrapper.find('img, b').exists()).toBe(false)
    expect(wrapper.findAll('.prompt-diff-line').map((line) => [line.attributes('data-sign'), line.text()])).toEqual([
      ['−', 'Removed: old'],
      ['+', 'Added: <img src=x> {{token}}']
    ])
    expect(stateLabels()).toEqual(['Can be accepted'])
    expect(buttonLabels()).toEqual(['Accept', 'Dismiss'])
    expect(savePrompt).not.toHaveBeenCalled()
  })

  it('accepting one of several keeps the row, focuses its label and leaves the rest', async () => {
    await mountWith([proposalFile(TWO)])
    await click('Accept')
    expect(savePrompt.mock.calls).toEqual([['agent', 'new\nsecond']])
    expect(stateLabels()).toEqual(['Change 1 of 2 · ✓ Applied', 'Change 2 of 2 · Can be accepted'])
    expect(document.activeElement?.textContent).toBe('Change 1 of 2 · ✓ Applied')
  })

  it('ignores the second click of a double click', async () => {
    await mountWith([proposalFile(TWO)])
    await button('Accept').trigger('click', { detail: 2 })
    expect(savePrompt).not.toHaveBeenCalled()
  })

  it('accepting the last change removes the proposal and focuses the result', async () => {
    await mountWith([proposalFile(ONE)])
    await click('Accept')
    expect(wrapper.find('.prompt-proposal').exists()).toBe(false)
    expect(resultText()).toBe('Accepted the change from #342 in the Agent prompt. Cancel undoes it.')
    expect(document.activeElement).toBe(wrapper.get('[role="status"]').element)
  })

  it('accepts all that fit and says what stayed', async () => {
    await mountWith([proposalFile(WITH_OUTDATED)])
    await click('Accept all 2')
    expect(savePrompt.mock.calls).toEqual([['agent', 'new\nchanged']])
    expect(resultText()).toBe("Accepted 2 changes from #342 in the Agent prompt. Cancel undoes them. 1 was written for an older version and wasn't changed.")
    expect(stateLabels().at(-1)).toContain('Written for an older version of this prompt')
  })

  it('says why an outdated change cannot be accepted, and copies its text', async () => {
    const writeText = vi.fn().mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error('denied'))
    vi.stubGlobal('navigator', { clipboard: { writeText } })
    await mountWith([proposalFile(ONE)], { agent: 'old\nold' })
    expect(wrapper.text()).toContain("Its old lines appear 2 times in the prompt, so it isn't clear which to change.")
    expect(buttonLabels()).toEqual(['Copy new text', 'Dismiss'])
    await click('Copy new text')
    expect(writeText).toHaveBeenCalledWith('new')
    await click('Copied')
    expect(wrapper.get('[role="alert"]').text()).toBe("Couldn't copy. Select the text instead.")
    vi.unstubAllGlobals()
  })

  it('dismisses, brings back, and shows a changed file again', async () => {
    await mountWith([proposalFile(ONE)])
    await click('Dismiss')
    expect(preferences.value.dismissedPromptProposals).toEqual(['docs/prompt-proposals/t342.md@blob'])
    expect(wrapper.find('.prompt-proposal').exists()).toBe(false)
    expect(resultText()).toBe("Dismissed the change from #342. The prompt wasn't changed.")
    expect(savePrompt).not.toHaveBeenCalled()

    await click('Show 1 dismissed')
    expect(document.activeElement).toBe(wrapper.get('.prompt-proposal > summary').element)

    await click('Dismiss')
    wrapper.unmount()
    await mountWith([proposalFile(ONE, { blobId: 'edited' })])
    expect(wrapper.find('.prompt-proposal').exists()).toBe(true)
  })

  it('locks only accepting', async () => {
    await mountWith([proposalFile(WITH_OUTDATED)], { lockedReason: 'Locked.' })
    const disabledLabels = wrapper.findAll('button').filter((candidate) => candidate.attributes('disabled') !== undefined)
    expect(disabledLabels.map((candidate) => candidate.text())).toEqual(['Accept', 'Accept', 'Accept all 2'])
    expect(button('Accept').attributes('title')).toBe('Locked.')
    await click('Dismiss')
    expect(savePreferences).toHaveBeenCalledOnce()
  })

  it('warns about the app default and about a prompt nothing uses', async () => {
    const lane = { ...reviewLane, orchestratorRunner: 'none' } as SwimLane
    await mountWith([proposalFile(ONE, { prompt: 'orchestrator' })], { lane })
    expect(wrapper.findAll('.prompt-proposal-notes p').map((note) => note.text())).toEqual([
      'This lane uses the app default. Accepting gives it its own copy, which stops following the app default.',
      "This lane's Orchestrator is set to None, so nothing uses this prompt now."
    ])
    await click('Accept')
    expect(savePrompt.mock.calls).toEqual([['orchestrator', 'new']])
  })

  it('reports files it cannot use beside the good ones, and dismisses them for good', async () => {
    const files = [proposalFile(ONE, { ticket: 9, lane: 'gone' }), proposalFile(ONE)]
    await mountWith(files)
    expect(wrapper.findAll('.prompt-proposal')).toHaveLength(1)
    expect(wrapper.get('.prompt-proposals-unusable summary').text()).toBe("1 proposal file can't be used")
    expect(wrapper.get('.prompt-proposals-unusable p').text()).toBe('Names the lane "gone", which this workflow doesn\'t have.')
    await wrapper.get('[aria-label="Dismiss t9.md"]').trigger('click', { detail: 1 })
    await flushPromises()
    expect(wrapper.find('.prompt-proposals-unusable').exists()).toBe(false)
    expect(buttonLabels()).toEqual(['Accept', 'Dismiss'])
  })

  it('shows only this lane, by ticket number, and re-checks one after the other is accepted', async () => {
    await mountWith([proposalFile('@@\n-old\n+other', { ticket: 401 }), proposalFile(ONE)])
    expect(wrapper.findAll('.prompt-proposal-title').map((title) => title.text().split('#')[1])).toEqual(['342', '401'])
    await click('Accept')
    expect(wrapper.text()).toContain("Its old lines aren't in the prompt.")
  })

  it.each([
    [ONE, 'Accept'],
    [TWO, 'Accept all 2']
  ])('says so when the save fails, and keeps the proposal', async (diff, label) => {
    savePrompt.mockResolvedValueOnce(false)
    await mountWith([proposalFile(diff)])
    await click(label)
    expect(resultText()).toBe("Couldn't save the change from #342. The prompt wasn't changed.")
    expect(buttonLabels()).toContain(label)
  })

  const saveThroughFailingStore = () => {
    const store = useProjectsStore()
    savePreferences.mockImplementationOnce((update) => store.saveBoardPreferences('/project', update))
    return failEverySave()
  }

  it('says a proposal is dismissed and focuses that when every save fails (#350)', async () => {
    await mountWith([proposalFile(ONE)])
    const { expectTriedThriceAndLoggedOnce } = saveThroughFailingStore()
    await click('Dismiss')
    expect(resultText()).toBe("Dismissed the change from #342. The prompt wasn't changed.")
    expect(document.activeElement).toBe(wrapper.get('[role="status"]').element)
    expect(wrapper.find('.prompt-proposal').exists()).toBe(true)
    expectTriedThriceAndLoggedOnce()
  })

  it('clears the old message and leaves focus alone when showing dismissed proposals is never saved (#350)', async () => {
    await mountWith([proposalFile(ONE)])
    await click('Dismiss')
    const { expectTriedThriceAndLoggedOnce } = saveThroughFailingStore()
    const showButton = button('Show 1 dismissed').element as HTMLElement
    showButton.focus()
    await click('Show 1 dismissed')
    expect(wrapper.find('[role="status"]').exists()).toBe(false)
    expect(document.activeElement).toBe(showButton)
    expectTriedThriceAndLoggedOnce()
  })

  it('keeps both of two quick dismissals', async () => {
    await mountWith([proposalFile('broken', { ticket: 1 }), proposalFile('broken', { ticket: 2 })])
    const finishSaves: (() => void)[] = []
    const saveWhenTold = (update: BoardPreferencesUpdate) =>
      new Promise<true>((resolve) => {
        finishSaves.push(() => {
          preferences.value = update(preferences.value)
          resolve(true)
        })
      })
    savePreferences.mockImplementationOnce(saveWhenTold).mockImplementationOnce(saveWhenTold)
    const dismissals = ['t1.md', 't2.md'].map((name) => wrapper.get(`[aria-label="Dismiss ${name}"]`).trigger('click', { detail: 1 }))
    await Promise.all(dismissals)
    expect(resultText()).toBe("Dismissed t2.md. It's reported again if the file changes.")
    expect(finishSaves).toHaveLength(2)
    finishSaves[0]()
    await flushPromises()
    finishSaves[1]()
    await flushPromises()
    expect(preferences.value.dismissedPromptProposals).toEqual([
      'docs/prompt-proposals/t1.md@blob',
      'docs/prompt-proposals/t2.md@blob'
    ])
  })

  it('still shows a proposal whose lane was unknown when it was dismissed in another workflow', async () => {
    await mountWith([proposalFile(ONE, { lane: 'gone' })])
    await wrapper.get('[aria-label="Dismiss t342.md"]').trigger('click', { detail: 1 })
    await flushPromises()
    const [dismissedKey] = preferences.value.dismissedPromptProposals ?? []
    expect(dismissedKey).toBe('docs/prompt-proposals/t342.md@blob#unknown-lane')
    wrapper.unmount()
    await mountWith([proposalFile(ONE)])
    expect(wrapper.find('.prompt-proposal').exists()).toBe(true)
  })
})
