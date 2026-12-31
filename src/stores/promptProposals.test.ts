import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { PromptProposalFile } from '@/shared/promptProposals'
import { usePromptProposalsStore } from './promptProposals'

const readFiles = vi.hoisted(() => vi.fn())
vi.mock('@/services/phase999Api', () => ({ phase999Api: { promptProposals: readFiles } }))

const fileNamed = (path: string): PromptProposalFile => ({ path, blobId: 'blob', text: '' })
const heldRead = () => {
  let finishRead = (_files: PromptProposalFile[]) => {}
  readFiles.mockReturnValueOnce(new Promise<PromptProposalFile[]>((resolve) => (finishRead = resolve)))
  return finishRead
}

beforeEach(() => {
  setActivePinia(createPinia())
  readFiles.mockReset()
})

describe('prompt proposals store', () => {
  it('keeps a slow read with the project it was started for', async () => {
    const store = usePromptProposalsStore()
    const finishFirstProject = heldRead()
    const firstProjectRead = store.load('/first')
    readFiles.mockResolvedValueOnce([fileNamed('second.md')])
    await store.load('/second')
    finishFirstProject([fileNamed('first.md')])
    await firstProjectRead
    expect(store.filesByProject).toEqual({ '/first': [fileNamed('first.md')], '/second': [fileNamed('second.md')] })
  })

  it('shows the read that started last, whichever ends last', async () => {
    const store = usePromptProposalsStore()
    const finishOlder = heldRead()
    const olderRead = store.load('/first')
    readFiles.mockResolvedValueOnce([fileNamed('newer.md')])
    await store.load('/first')
    finishOlder([fileNamed('older.md')])
    await olderRead
    expect(store.filesByProject['/first']).toEqual([fileNamed('newer.md')])
  })

  it('keeps the last files when a read fails', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const store = usePromptProposalsStore()
    readFiles.mockResolvedValueOnce([fileNamed('kept.md')]).mockRejectedValueOnce(new Error('no git'))
    await store.load('/first')
    await store.load('/first')
    expect(store.filesByProject['/first']).toEqual([fileNamed('kept.md')])
    expect(warn).toHaveBeenCalledOnce()
    warn.mockRestore()
  })
})
