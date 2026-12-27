import { createPinia, setActivePinia } from 'pinia'
import { expect, it } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'

import { PAGE_LOAD_ERROR, showNavigationErrors } from './navigationErrors'
import { useProjectsStore } from './stores/projects'

it('keeps the current page and shows an error when a page chunk fails to load', async () => {
  setActivePinia(createPinia())
  const missingChunk = new TypeError('Failed to fetch dynamically imported module')
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', component: { render: () => null } },
      { path: '/board/:projectPath', component: () => Promise.reject(missingChunk) }
    ]
  })
  showNavigationErrors(router)
  await router.push('/')
  expect(useProjectsStore().error).toBeNull()

  await expect(router.push('/board/one')).rejects.toBe(missingChunk)

  expect(router.currentRoute.value.path).toBe('/')
  expect(useProjectsStore().error).toBe(PAGE_LOAD_ERROR)
})
