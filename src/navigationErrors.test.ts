import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'

import { PAGE_LOAD_ERROR, showNavigationErrors } from './navigationErrors'
import { useProjectsStore } from './stores/projects'

const emptyPage = { render: () => null }
const missingChunk = new TypeError('Failed to fetch dynamically imported module')

const routerWithBoard = (loadBoard: () => Promise<typeof emptyPage>) => {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', component: emptyPage },
      { path: '/board/:projectPath', component: loadBoard }
    ]
  })
  showNavigationErrors(router)
  return router
}

beforeEach(() => setActivePinia(createPinia()))

it('keeps the current page and shows an error when a page chunk fails to load', async () => {
  const router = routerWithBoard(() => Promise.reject(missingChunk))
  await router.push('/')
  expect(useProjectsStore().error).toBeNull()

  await expect(router.push('/board/one')).rejects.toBe(missingChunk)

  expect(router.currentRoute.value.path).toBe('/')
  expect(useProjectsStore().error).toBe(PAGE_LOAD_ERROR)
})

it('clears the page error once a retry opens the page', async () => {
  const loadBoard = vi.fn().mockRejectedValueOnce(missingChunk).mockResolvedValue(emptyPage)
  const router = routerWithBoard(loadBoard)
  await router.push('/')
  await expect(router.push('/board/one')).rejects.toBe(missingChunk)

  await router.push('/board/one')

  expect(router.currentRoute.value.path).toBe('/board/one')
  expect(useProjectsStore().error).toBeNull()
})

it('leaves other errors alone when a page opens', async () => {
  const router = routerWithBoard(() => Promise.resolve(emptyPage))
  useProjectsStore().error = 'Save failed'

  await router.push('/board/one')

  expect(useProjectsStore().error).toBe('Save failed')
})
